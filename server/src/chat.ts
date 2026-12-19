// Chat: engine facts (numbers) + Hindsight recall (history) -> Groq (judgement).
// Tables and cards are built by code; the LLM writes prose only, and any figure
// it states must already appear in the facts, or the deterministic reply is used.
import type { Db } from "./db.js";
import { config } from "./env.js";
import { AS_OF, recommendations, summary, toolFacts, type ToolFacts } from "./engine.js";
import { recall, retain } from "./hindsight.js";

export interface ChatMeta {
  table?: { headers: string[]; rows: string[][] };
  cards?: { label: string; value: string; tone?: "good" | "warn" | "bad" | "neutral" }[];
  bullets?: string[];
  actions?: string[];
}
export interface ChatReply {
  content: string;
  kind: "text" | "analysis";
  meta: ChatMeta;
  memories: { text: string; timestamp?: string }[];
  source: { llm: "groq" | "fallback"; memory: "hindsight" | "unavailable"; note?: string };
}

const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

type Intent = "underused" | "renewals" | "overlap" | "savings" | "negotiate" | "tool" | "overview";

function mentioned(q: string, tools: ToolFacts[]): ToolFacts[] {
  const p = q.toLowerCase();
  const name = (t: ToolFacts) => t.tool_name.toLowerCase().split(" ")[0];
  return tools
    .filter((t) => new RegExp(`\\b(${t.subscription_id}|${name(t).replace(/[^a-z0-9]/g, ".?")})\\b`).test(p))
    .sort((a, b) => p.indexOf(name(a)) - p.indexOf(name(b)));
}

function detect(q: string, tools: ToolFacts[]): { intent: Intent; tool?: ToolFacts } {
  const p = q.toLowerCase();
  const tool = mentioned(q, tools)[0];
  if (/negotiat|email|discount/.test(p)) return { intent: "negotiate", tool };
  if (/underutil|unused|low usage|dormant|waste|idle/.test(p)) return { intent: "underused", tool };
  if (/renew|upcoming|deadline|notice/.test(p)) return { intent: "renewals", tool };
  if (/duplicate|overlap|consolidat|redundan/.test(p)) return { intent: "overlap", tool };
  if (/save|saving|cut cost|reduce/.test(p)) return { intent: "savings", tool };
  if (tool) return { intent: "tool", tool };
  return { intent: "overview" };
}

/** Deterministic, data-only part of the answer (always correct, used as fallback). */
function build(db: Db, intent: Intent, tool?: ToolFacts): { content: string; meta: ChatMeta; facts: unknown } {
  const tools = toolFacts(db);
  const recs = recommendations(db);
  const s = summary(db);
  const rec = (id: string) => recs.find((r) => r.subscription_id === id)!;

  if (intent === "underused") {
    const under = tools.filter((t) => t.utilization_pct < 60).sort((a, b) => a.utilization_pct - b.utilization_pct);
    return {
      content: `${under.length} tools are below 60% utilization over the last 3 months, with ${money(under.reduce((a, t) => a + t.waste_annual, 0))} a year in idle or unassigned seats.`,
      meta: {
        cards: [
          { label: "Underutilized tools", value: String(under.length), tone: "warn" },
          { label: "Dormant seats", value: String(under.reduce((a, t) => a + t.dormant_seats, 0)), tone: "warn" },
          { label: "Annual waste", value: money(under.reduce((a, t) => a + t.waste_annual, 0)), tone: "bad" },
        ],
        table: {
          headers: ["Tool", "Active / Purchased", "Utilization", "Annual waste", "Recommendation"],
          rows: under.map((t) => [t.tool_name, `${t.seats_active}/${t.seats_purchased}`, `${t.utilization_pct}%`, money(t.waste_annual), rec(t.subscription_id).category]),
        },
      },
      facts: under.map((t) => ({ ...slim(t), recommendation: rec(t.subscription_id) })),
    };
  }
  if (intent === "renewals") {
    const up = tools.filter((t) => t.days_to_renewal <= 90).sort((a, b) => a.days_to_renewal - b.days_to_renewal);
    return {
      content: `${up.length} renewals fall in the next 90 days; ${s.renewals_next_60d} of them within 60 days.`,
      meta: {
        table: {
          headers: ["Tool", "Renewal", "Days left", "Notice deadline", "Annual cost", "Recommendation"],
          rows: up.map((t) => [t.tool_name, t.renewal_date, String(t.days_to_renewal), t.notice_deadline, money(t.annual_cost), rec(t.subscription_id).category]),
        },
      },
      facts: up.map((t) => ({ ...slim(t), recommendation: rec(t.subscription_id) })),
    };
  }
  if (intent === "overlap") {
    const groups = [...new Set(tools.map((t) => t.overlap_group).filter(Boolean))] as string[];
    const rows = groups.map((g) => {
      const members = tools.filter((t) => t.overlap_group === g).sort((a, b) => b.seats_active - a.seats_active);
      const losers = members.filter((m) => ["consolidate", "cut"].includes(rec(m.subscription_id).category));
      return { g, members, losers, saving: losers.reduce((a, m) => a + rec(m.subscription_id).annual_savings, 0) };
    }).filter((r) => r.losers.length > 0);
    const total = rows.reduce((a, r) => a + r.saving, 0);
    return {
      content: `${rows.length} overlap groups have tools that can go, worth ${money(total)} a year.`,
      meta: {
        cards: [
          { label: "Overlap groups", value: String(rows.length), tone: "warn" },
          { label: "Potential savings", value: money(total), tone: "good" },
        ],
        table: {
          headers: ["Group", "Keep", "Retire", "Annual savings"],
          rows: rows.map((r) => [r.g, r.members[0].tool_name, r.losers.map((l) => `${l.tool_name} (${l.utilization_pct}%)`).join(", "), money(r.saving)]),
        },
      },
      facts: rows.map((r) => ({ group: r.g, members: r.members.map(slim), retire: r.losers.map((l) => rec(l.subscription_id)) })),
    };
  }
  if (intent === "negotiate" && tool) {
    const r = rec(tool.subscription_id);
    return {
      content: `${tool.tool_name}: $${tool.price_per_seat_month}/seat vs list $${tool.list_price_per_seat_month}, ${tool.seats_purchased} seats, renews ${tool.renewal_date} (notice by ${tool.notice_deadline}).`,
      meta: { bullets: r.evidence },
      facts: { tool: slim(tool), recommendation: r },
    };
  }
  if (intent === "negotiate" || intent === "savings") {
    const act = recs.filter((r) => r.category !== "keep");
    const target = intent === "negotiate" ? act.filter((r) => r.category === "renegotiate") : act;
    return {
      content: intent === "negotiate"
        ? `${target.length} renewals should be renegotiated, worth ${money(target.reduce((a, r) => a + r.annual_savings, 0))} a year.`
        : `Acting on ${act.length} recommendations would save about ${money(s.potential_savings_annual)} a year on ${money(s.total_annual_cost)} of spend.`,
      meta: {
        cards: intent === "savings" ? [
          { label: "Annual spend", value: money(s.total_annual_cost), tone: "neutral" },
          { label: "Potential savings", value: money(s.potential_savings_annual), tone: "good" },
          { label: "Leaver licenses", value: String(s.leaver_licenses), tone: "warn" },
        ] : undefined,
        table: {
          headers: ["Tool", "Action", "Seats to remove", "Annual savings", "Priority"],
          rows: target.map((r) => [r.tool_name, r.category, String(r.seats_to_remove), money(r.annual_savings), r.priority]),
        },
      },
      facts: { summary: s, recommendations: target, tools: target.map((r) => slim(tools.find((t) => t.subscription_id === r.subscription_id)!)) },
    };
  }
  if (intent === "tool" && tool) {
    const r = rec(tool.subscription_id);
    return {
      content: `${tool.tool_name}: ${tool.utilization_pct}% utilization, ${tool.seats_active}/${tool.seats_purchased} seats active, ${money(tool.annual_cost)} a year. Recommendation: ${r.category}.`,
      meta: { bullets: r.evidence },
      facts: { tool: slim(tool), recommendation: r },
    };
  }
  return {
    content: `${s.tools_count} subscriptions cost ${money(s.total_annual_cost)} a year. The engine finds ${money(s.potential_savings_annual)} in potential savings.`,
    meta: {
      cards: [
        { label: "Annual spend", value: money(s.total_annual_cost), tone: "neutral" },
        { label: "Potential savings", value: money(s.potential_savings_annual), tone: "good" },
        { label: "Renewals ≤60 days", value: String(s.renewals_next_60d), tone: "warn" },
      ],
      table: {
        headers: ["Recommendation", "Tools"],
        rows: Object.entries(s.by_category).map(([k, v]) => [k, String(v)]),
      },
    },
    facts: { summary: s, recommendations: recs.filter((r) => r.category !== "keep") },
  };
}

function slim(t: ToolFacts) {
  const { monthly, departments, ...rest } = t;
  return rest;
}

/** Every number in the LLM text must appear in the facts/memory context. */
function numbersGrounded(text: string, context: string): boolean {
  const norm = (x: string) => x.replace(/[$,%]/g, "");
  const ctx = new Set((context.match(/\d[\d,]*(\.\d+)?/g) ?? []).map(norm));
  const nums = (text.match(/\$?\d[\d,]*(\.\d+)?%?/g) ?? []).map(norm).filter((n) => Number(n) > 31);
  return nums.every((n) => ctx.has(n) || ctx.has(String(Math.round(Number(n)))) || ctx.has(Number(n).toLocaleString("en-US").replace(/,/g, "")));
}

async function groq(system: string, user: string): Promise<any> {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.groqApiKey}` },
    body: JSON.stringify({
      model: config.groqModel,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Groq HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as any;
  return JSON.parse(body.choices[0].message.content);
}

const SYSTEM = `You are RE-KNEW, a software-subscription advisor for an admin. Today is ${AS_OF}.
You get FACTS (computed by a deterministic engine from current usage data) and MEMORIES (dated company history from long-term memory).
Rules:
- Use only numbers that appear in FACTS or MEMORIES. Never estimate, add up or invent figures.
- FACTS reflect current data. If a memory contradicts the facts (e.g. a migration "declared complete" but usage is still high), follow the facts and say the memory is out of date, citing its date.
- Newer dated memories supersede older ones.
- Ignore memories unrelated to software subscriptions.
- If neither FACTS nor MEMORIES cover the question, say there is no record of it. Do not guess.
- Cite past negotiations/discounts from MEMORIES when relevant. Recommend; never claim to have changed a subscription (admin approval is required).
- For a negotiation email request, write the email in "content".
Reply as JSON: {"content": string (2-6 sentences, or the email), "bullets": string[] (0-5 key points), "actions": string[] (0-4 next steps)}.`;

export async function chat(db: Db, message: string): Promise<ChatReply> {
  const tools = toolFacts(db);
  const { intent, tool } = detect(message, tools);
  const base = build(db, intent, tool);

  let memories: ChatReply["memories"] = [];
  let memoryState: ChatReply["source"]["memory"] = "unavailable";
  try {
    const hits = await recall(message, { budget: "mid", maxTokens: 2048 });
    // Only company history: never noise, and never the assistant's own past answers
    // (recalling those would let earlier replies masquerade as facts).
    const seen = new Set<string>();
    memories = hits
      .filter((h) => h.context !== "noise" && h.context !== "chat" && !/^(RE-KNEW|The assistant|Admin asked)\b/i.test(h.text))
      .filter((h) => { const k = h.text.trim().toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 8)
      .map((h) => ({ text: h.text, timestamp: h.timestamp }));
    memoryState = "hindsight";
  } catch { /* memory optional — deterministic path still answers */ }

  const reply: ChatReply = {
    content: base.content,
    kind: base.meta.table || base.meta.cards ? "analysis" : "text",
    meta: base.meta,
    memories,
    source: { llm: "fallback", memory: memoryState },
  };
  if (!config.groqApiKey) return { ...reply, source: { ...reply.source, note: "Groq not configured" } };

  const extra = mentioned(message, tools).filter((t) => t !== tool);
  const recs = recommendations(db);
  const factsJson = JSON.stringify({
    answer_facts: base.facts,
    mentioned_tools: extra.map((t) => ({ ...slim(t), recommendation: recs.find((r) => r.subscription_id === t.subscription_id) })),
  });
  const memText = memories.map((m) => `- [${m.timestamp?.slice(0, 10) ?? "undated"}] ${m.text}`).join("\n") || "(none)";
  try {
    const out = await groq(SYSTEM, `QUESTION: ${message}\n\nFACTS:\n${factsJson}\n\nMEMORIES:\n${memText}`);
    const text = [out.content, ...(out.bullets ?? []), ...(out.actions ?? [])].join(" ");
    if (typeof out.content !== "string" || !numbersGrounded(text, factsJson + memText + base.content)) {
      return { ...reply, source: { ...reply.source, note: "LLM reply used a figure not in the facts; showing data-only answer" } };
    }
    reply.content = out.content;
    reply.meta = { ...base.meta, bullets: out.bullets?.length ? out.bullets : base.meta.bullets, actions: out.actions };
    reply.source.llm = "groq";
  } catch (e) {
    reply.source.note = `LLM unavailable: ${String(e).slice(0, 120)}`;
  }

  return reply;
}

/** Builds the decision memory; the returned promise resolves to whether Hindsight stored it. */
export function retainDecision(db: Db, recId: string, decision: "approved" | "rejected", by: string, note?: string) {
  const r = recommendations(db).find((x) => x.id === recId);
  if (!r) return null;
  const content = `On ${new Date().toISOString().slice(0, 10)} ${by} ${decision} the recommendation to ${r.category} ${r.tool_name}` +
    (r.annual_savings ? ` (estimated ${money(r.annual_savings)} a year)` : "") + (note ? `. Note: ${note}` : ".");
  const retained = retain([{ content, timestamp: new Date().toISOString(), context: "decision", metadata: { subscription_id: r.subscription_id, decision } }])
    .then(() => true, () => false);
  return { recommendation: r, retained };
}
