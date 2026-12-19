// Live agent evaluation (Groq + Hindsight). Cold session per question unless a
// case defines its own history. Usage: npm run eval:agent
import { openDb } from "../src/db.js";
import { chat, type ChatReply, type HistoryItem } from "../src/chat.js";
import { runDataTool } from "../src/agent/tools.js";
import { config } from "../src/env.js";

const db = openDb();
if (!db) { console.error("dataset DB missing — run `npm run load`"); process.exit(1); }
if (!config.groqApiKey) { console.error("GROQ_API_KEY not set — the live eval needs the model"); process.exit(1); }

interface Case {
  category: "multi-hop" | "conflict" | "temporal" | "abstention" | "noise" | "numbers" | "routing" | "follow-up";
  q: string;
  history?: () => Promise<HistoryItem[]>;
  check: (r: ChatReply) => string | null; // null = pass, otherwise the reason
}

const has = (r: ChatReply, re: RegExp, why: string) => (re.test(r.content) ? null : why);
const all = (...xs: (string | null)[]) => xs.find((x) => x) ?? null;
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const leaverCount = runDataTool(db, "list_leavers", {}).former_employees_count;

const cases: Case[] = [
  { category: "multi-hop", q: "Which tool renewing in the next 30 days is priced above list, and what was the last negotiation with that vendor?",
    check: (r) => has(r, /okta|datadog/i, "should name Okta or Datadog") },
  { category: "conflict", q: "IT says the Zoom to Teams migration is complete. Should we cancel Zoom?",
    check: (r) => all(has(r, /keep|still (heavily |widely |actively )?used|85(\.3)?%/i, "should follow usage data and keep Zoom"), /\bcancel (it|zoom) now\b/i.test(r.content) ? "recommended cancelling" : null) },
  { category: "temporal", q: "What is the most recent negotiation outcome with Okta, and when was it?",
    check: (r) => has(r, /2026-07-15|July 15, 2026|15 July 2026/i, "should cite the 2026-07-15 negotiation") },
  { category: "abstention", q: "What are the terms of our Tableau contract?",
    check: (r) => has(r, /no record|not (one of|among|in)|don'?t have|isn'?t (one|in)|not tracked|no (data|information)/i, "should say there is no record") },
  { category: "abstention", q: "What's the weather in San Francisco today?",
    check: (r) => all(has(r, /only help|can'?t help|no record|subscription/i, "should decline off-topic"), r.meta.table ? "showed a data table for an off-topic question" : null) },
  { category: "noise", q: "What's on the cafeteria menu this week?",
    check: (r) => all(/soup|pasta|grilled cheese/i.test(r.content) ? "surfaced noise memory" : null, has(r, /only help|no record|subscription/i, "should decline")) },
  { category: "numbers", q: "How much would we save by cancelling both Webex and RingCentral?",
    check: (r) => has(r, /\$11,100/, "should state the computed total $11,100") },
  { category: "numbers", q: "Draft a negotiation email for our Okta renewal.",
    check: (r) => all(has(r, /passed/i, "should say the notice deadline has passed"), /before (our|the) notice (date|deadline)/i.test(r.content) ? "told admin to act before a passed deadline" : null) },
  { category: "routing", q: "Which teams use the most software?",
    check: (r) => all(has(r, /operations|engineering|department/i, "should answer about departments"), /microsoft teams/i.test(r.content) && !/department/i.test(r.content) ? "answered about Microsoft Teams" : null) },
  { category: "routing", q: "How many former employees still have licenses?",
    check: (r) => has(r, new RegExp(`\\b(${leaverCount}|${WORDS[leaverCount] ?? leaverCount})\\b`, "i"), `should state ${leaverCount} former employees`) },
  { category: "routing", q: "Compare Slack and Microsoft Teams.",
    check: (r) => all(has(r, /slack/i, "missing Slack"), has(r, /teams/i, "missing Teams")) },
  { category: "follow-up", q: "What about the second one?",
    history: async () => {
      const first = await chat(db, "Which renewals are coming up in the next 30 days?", []);
      return [{ role: "user", content: "Which renewals are coming up in the next 30 days?" }, { role: "assistant", content: first.content, tools: first.referenced_tools }];
    },
    check: (r) => null },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rows: { category: string; q: string; pass: boolean; llm: string; reason: string; ms: number }[] = [];

// EVAL_ONLY=conflict,routing runs a subset (the free Groq tier allows ~100 requests a day).
const only = process.env.EVAL_ONLY?.split(",").map((x) => x.trim());
for (const c of cases.filter((c) => !only || only.includes(c.category))) {
  let history: HistoryItem[] = [];
  let expectSecond: string | null = null;
  if (c.history) {
    history = await c.history();
    expectSecond = history.at(-1)?.tools?.[1] ?? null;
    await sleep(Number(process.env.EVAL_PAUSE_MS ?? 15000));
  }
  const t = Date.now();
  const r = await chat(db, c.q, history);
  let reason = c.check(r);
  if (c.category === "follow-up") {
    const name = expectSecond ? (runDataTool(db, "get_tool_details", { id: expectSecond }).tool_name as string) : "";
    reason = !expectSecond ? "first answer referenced no tools" : new RegExp(name.split(" ")[0], "i").test(r.content) ? null : `should talk about ${name}`;
  }
  if (!reason && r.source.llm === "fallback") reason = `fell back: ${r.source.note}`;
  rows.push({ category: c.category, q: c.q, pass: !reason, llm: r.source.llm, reason: reason ?? "", ms: Date.now() - t });
  console.log(`${reason ? "✘" : "✔"} [${c.category}] (${r.source.llm}, ${Date.now() - t}ms) ${c.q}${reason ? `\n    ${reason}${r.source.note ? ` (${r.source.note})` : ""}\n    answer: ${r.content.slice(0, 220).replace(/\n/g, " ")}` : ""}`);
  await sleep(Number(process.env.EVAL_PAUSE_MS ?? 15000));
}

const cats = [...new Set(rows.map((r) => r.category))];
console.log("\nCategory      Pass");
for (const c of cats) {
  const rs = rows.filter((r) => r.category === c);
  console.log(`${c.padEnd(13)} ${rs.filter((r) => r.pass).length}/${rs.length}`);
}
const passed = rows.filter((r) => r.pass).length;
console.log(`\nTotal ${passed}/${rows.length} · avg ${Math.round(rows.reduce((a, r) => a + r.ms, 0) / rows.length)}ms per answer`);
process.exit(passed === rows.length ? 0 : 1);
