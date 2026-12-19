// RE-KNEW agent: Groq tool-calling over the analysis engine + Hindsight memory.
// Numbers come only from engine tool results; tables/cards are built by code;
// the LLM writes the prose. Falls back to a deterministic answer when needed.
import type { Db } from "./db.js";
import { config } from "./env.js";
import { AS_OF, recommendations, toolFacts } from "./engine.js";
import { recall, retain, type RecallResultItem } from "./hindsight.js";
import { TOOL_SPECS, money, presentation, runDataTool, type ChatMeta, type ToolCallRecord } from "./agent/tools.js";
import { fallbackAnswer, OFF_TOPIC_REPLY, type HistoryItem } from "./agent/router.js";
import { ungroundedFigures } from "./agent/grounding.js";

export type { ChatMeta } from "./agent/tools.js";
export type { HistoryItem } from "./agent/router.js";

export interface Memory { text: string; timestamp?: string; context?: string | null }
export interface ChatReply {
  content: string;
  kind: "text" | "analysis";
  meta: ChatMeta;
  memories: { text: string; timestamp?: string }[];
  /** Tools the answer is about, in display order (lets the UI resolve "the second one"). */
  referenced_tools: string[];
  source: { llm: "groq" | "fallback" | "rules"; memory: "hindsight" | "unavailable"; note?: string };
}

const MAX_ROUNDS = 6;
const TOTAL_BUDGET_MS = 45_000;
const GROQ_TIMEOUT_MS = 20_000;
const RECALL_TIMEOUT_MS = 8_000;

// ---------------------------------------------------------------------------
// Memory
// ---------------------------------------------------------------------------

const BAD_CONTEXTS = new Set(["noise", "chat"]);
const ASSISTANT_TEXT = /^(re-knew|the assistant|admin asked|assistant:)/i;

function cleanMemories(hits: RecallResultItem[]): Memory[] {
  const seen = new Set<string>();
  const out: Memory[] = [];
  for (const h of hits) {
    if (h.context && BAD_CONTEXTS.has(h.context)) continue;
    if (ASSISTANT_TEXT.test(h.text.trim())) continue;
    const key = h.text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 90);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ text: h.text, timestamp: h.timestamp, context: h.context });
  }
  return out;
}

async function searchMemory(query: string): Promise<Memory[]> {
  return cleanMemories(await recall(query, { budget: "mid", maxTokens: 2048, timeoutMs: RECALL_TIMEOUT_MS })).slice(0, 8);
}

/** Dated, oldest-first, labelled — so the model can apply "newer supersedes older". */
function formatMemories(ms: Memory[]): string {
  if (!ms.length) return "(no relevant memories)";
  return [...ms]
    .sort((a, b) => (a.timestamp ?? "9999").localeCompare(b.timestamp ?? "9999"))
    .map((m) => `- [${m.timestamp ? m.timestamp.slice(0, 10) : "undated"}${m.context ? " · " + m.context : ""}] ${m.text}`)
    .join("\n");
}

// ---------------------------------------------------------------------------
// Groq
// ---------------------------------------------------------------------------

class LlmError extends Error {
  constructor(message: string, public kind: "rate_limit" | "timeout" | "http" | "bad_output") { super(message); }
}

function retryAfterMs(res: Response): number | null {
  const ra = res.headers.get("retry-after");
  if (ra && !Number.isNaN(Number(ra))) return Number(ra) * 1000;
  const reset = res.headers.get("x-ratelimit-reset-tokens"); // e.g. "7.66s", "1m2.5s", "350ms"
  if (!reset) return null;
  const m = /^(?:(\d+)m)?(?:([\d.]+)s)?(?:([\d.]+)ms)?$/.exec(reset);
  return m ? (Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 1000 + Number(m[3] ?? 0) : null;
}

/** Tool results go back to the model compactly; the full result stays in `calls` for grounding and tables. */
function forModel(result: unknown): string {
  const json = JSON.stringify(result);
  return json.length <= 6000 ? json : json.slice(0, 6000) + '…"(truncated — narrow the query for more)"';
}

async function groqChat(messages: any[], withTools: boolean, deadline: number, retried = false): Promise<any> {
  const remaining = deadline - Date.now();
  if (remaining < 2_000) throw new LlmError("time budget exhausted", "timeout");
  let res: Response;
  try {
    res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.groqApiKey}` },
      body: JSON.stringify({
        model: config.groqModel,
        temperature: 0.2,
        max_completion_tokens: 1200,
        ...(/gpt-oss/.test(config.groqModel) ? { reasoning_effort: "low" } : {}),
        messages,
        ...(withTools ? { tools: TOOL_SPECS.map((t) => ({ type: "function", function: t })), tool_choice: "auto" } : {}),
      }),
      signal: AbortSignal.timeout(Math.min(GROQ_TIMEOUT_MS, remaining)),
    });
  } catch (e) {
    throw new LlmError(String(e), (e as Error).name === "TimeoutError" ? "timeout" : "http");
  }
  if (res.status === 429 || res.status === 413) {
    // Per-minute token limits reset in seconds: wait once if the budget allows.
    const wait = retryAfterMs(res);
    if (!retried && res.status === 429 && wait !== null && wait <= 20_000 && deadline - Date.now() > wait + 8_000) {
      await new Promise((r) => setTimeout(r, wait + 250));
      return groqChat(messages, withTools, deadline, true);
    }
    throw new LlmError(`rate limited (HTTP ${res.status})`, "rate_limit");
  }
  if (!res.ok) {
    const text = await res.text();
    // gpt-oss sometimes "calls" a tool named json/final with the answer as its arguments.
    // Groq rejects it but returns the generation; recover it as the final message.
    if (res.status === 400) {
      try {
        const err = JSON.parse(text)?.error;
        if (err?.code === "tool_use_failed" && typeof err.failed_generation === "string") {
          const gen = err.failed_generation;
          const m = /"arguments"\s*:\s*(\{[\s\S]*\})\s*\}?\s*\]?\s*$/.exec(gen);
          let content = gen;
          if (m) { try { JSON.parse(m[1]); content = m[1]; } catch { /* keep raw */ } }
          if (/"content"\s*:/.test(content)) return { role: "assistant", content };
        }
      } catch { /* not JSON */ }
    }
    throw new LlmError(`HTTP ${res.status}: ${text.slice(0, 200)}`, "http");
  }
  const body = (await res.json()) as any;
  const msg = body.choices?.[0]?.message;
  if (!msg) throw new LlmError("empty completion", "bad_output");
  return msg;
}

/** Final message is asked to be JSON; accept plain text too. */
export function parseFinal(text: string): { content: string; bullets: string[]; actions: string[] } {
  const raw = (text ?? "").trim();
  const start = raw.indexOf("{"), end = raw.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      const outer = JSON.parse(raw.slice(start, end + 1));
      // Unwrap a pseudo tool call: {"name":"json","arguments":{...}} (arguments may be a JSON string).
      const j = outer && typeof outer.content !== "string" && outer.arguments
        ? (typeof outer.arguments === "string" ? JSON.parse(outer.arguments) : outer.arguments)
        : outer;
      if (typeof j.content === "string" && j.content.trim()) {
        const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).slice(0, 5) : []);
        return { content: j.content.trim(), bullets: strs(j.bullets), actions: strs(j.actions).slice(0, 4) };
      }
    } catch { /* fall through */ }
  }
  if (!raw) throw new LlmError("empty answer", "bad_output");
  return { content: raw, bullets: [], actions: [] };
}

function systemPrompt(db: Db): string {
  const ids = toolFacts(db).map((t) => `${t.subscription_id} (${t.tool_name})`).join(", ");
  return `You are RE-KNEW, a software-subscription advisor for the company's IT/operations admin. Today is ${AS_OF}.

Use the tools to get facts before answering. Valid subscription ids: ${ids}.

Rules:
1. Every number you state (money, %, seats, days, counts) must come from a tool result or a memory. Never estimate or do arithmetic yourself — call compute_savings for any total or combined figure.
2. Tool results are current data and outrank memories. If a memory contradicts the data (e.g. a migration "declared complete" while usage is still high), follow the data and say the memory is out of date, citing its date.
3. Memories are dated; a newer dated memory supersedes an older one. Fields named notes_undated are undated summaries: a dated memory beats them. When you mention a past discount, negotiation or decision, give its date, or say it is undated. Never say a discount was "secured" unless a dated memory says so.
4. If notice_passed is true, say the notice deadline has passed and whether the contract auto-renews. Never tell the admin to act "before" a deadline that has passed.
5. If the tools and memories do not answer the question, say there is no record of it. If the question is not about the company's software, subscriptions, vendors, spend or employees' licenses, say you can only help with those.
6. Ignore memories unrelated to software subscriptions. Recommend only; never claim to have changed a subscription — the admin approves every action.
7. Write plain text: no markdown headings, tables or code blocks ("- " bullets and **bold** are fine). For a negotiation email, put the full email in "content". Otherwise keep "content" to 2–6 sentences; the app shows a data table separately.

Final answer: write it as your normal message text — not a tool call; there is no "json" tool — containing only JSON {"content": string, "bullets": string[] (0–5), "actions": string[] (0–4 short next steps the admin could ask you)}.`;
}

function historyMessages(history: HistoryItem[]): any[] {
  return history.slice(-8).map((h) => ({
    role: h.role,
    content: h.role === "assistant" && h.tools?.length ? `${h.content}\n(Tools in that answer, in order: ${h.tools.join(", ")})` : h.content,
  }));
}

// ---------------------------------------------------------------------------
// Agent
// ---------------------------------------------------------------------------

export async function chat(db: Db, message: string, history: HistoryItem[] = []): Promise<ChatReply> {
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  const memoryPromise: Promise<Memory[] | null> = config.hindsightApiKey ? searchMemory(message).catch(() => null) : Promise.resolve(null);

  const fallback = async (note?: string): Promise<ChatReply> => {
    const f = fallbackAnswer(db, message, history);
    const mem = f.intent === "off_topic" ? [] : (await memoryPromise) ?? [];
    const p = presentation(f.calls);
    return finish(f.content, p.meta, p.referenced, mem, { llm: "fallback", memory: (await memoryPromise) === null ? "unavailable" : "hindsight", note });
  };

  // Off-topic questions and products with no record get a fixed answer: no model call needed.
  const routed = fallbackAnswer(db, message, history);
  if (routed.intent === "off_topic" || routed.intent === "unknown_product") {
    const f = await fallback();
    return { ...f, source: { ...f.source, llm: "rules", note: undefined } };
  }

  if (!config.groqApiKey) return fallback("AI model not configured — data-only answer");

  const calls: ToolCallRecord[] = [...routed.calls];
  const memories: Memory[] = [];
  const addMemories = (ms: Memory[]) => { for (const m of ms) if (!memories.some((x) => x.text === m.text)) memories.push(m); };
  let memoryState: ChatReply["source"]["memory"] = "unavailable";

  try {
    const pre = await memoryPromise;
    if (pre) { memoryState = "hindsight"; addMemories(pre); }

    const messages: any[] = [
      { role: "system", content: systemPrompt(db) },
      ...historyMessages(history),
      { role: "user", content: `${message}\n\n[Memories recalled for this question, oldest first]\n${formatMemories(memories)}` +
        (routed.calls.length ? `\n\n[Data already fetched for this question — call more tools only if it is not enough]\n` +
          routed.calls.map((c) => `${c.name}(${JSON.stringify(c.args ?? {})}) → ${forModel(c.result)}`).join("\n") : "") },
    ];

    let final: ReturnType<typeof parseFinal> | null = null;
    let repaired = false;
    for (let round = 0; round < MAX_ROUNDS && !final; round++) {
      const msg = await groqChat(messages, true, deadline);
      if (msg.tool_calls?.length) {
        messages.push({ role: "assistant", content: msg.content ?? "", tool_calls: msg.tool_calls });
        for (const tc of msg.tool_calls) {
          let args: any = {};
          try { args = JSON.parse(tc.function?.arguments || "{}"); } catch { /* empty args */ }
          let result: any;
          if (tc.function?.name === "search_memory") {
            try {
              const found = await searchMemory(String(args.query ?? message));
              memoryState = "hindsight";
              addMemories(found);
              result = { memories: formatMemories(found) };
            } catch { result = { error: "memory unavailable" }; }
          } else {
            result = runDataTool(db, tc.function?.name, args);
          }
          calls.push({ name: tc.function?.name, args, result });
          messages.push({ role: "tool", tool_call_id: tc.id, content: forModel(result) });
        }
        continue;
      }
      const parsed = parseFinal(msg.content);
      const context = JSON.stringify(calls.map((c) => c.result)) + formatMemories(memories) + history.map((h) => h.content).join(" ") + " " + message;
      const bad = ungroundedFigures([parsed.content, ...parsed.bullets, ...parsed.actions].join("\n"), context);
      if (bad.length && !repaired) {
        repaired = true;
        messages.push({ role: "assistant", content: msg.content });
        messages.push({ role: "user", content: `These figures are not in any tool result or memory: ${bad.join(", ")}. Call the tools you need (compute_savings for totals) and rewrite the answer using only figures from tool results. Reply with the JSON format.` });
        continue;
      }
      if (bad.length) console.warn(`[chat] ungrounded figures ${bad.join(", ")} in: ${parsed.content.slice(0, 400)}`);
      if (bad.length) return fallback(`AI answer used figures not in the data (${bad.slice(0, 3).join(", ")}) — data-only answer`);
      final = parsed;
    }
    if (!final) return fallback("AI did not finish in time — data-only answer");

    const p = presentation(calls);
    const offTopic = calls.length === 0 && final.content.length < 400 && /only help|no record/i.test(final.content);
    return finish(final.content, offTopic ? {} : { ...p.meta, bullets: final.bullets.length ? final.bullets : p.meta.bullets, actions: final.actions },
      p.referenced, offTopic ? [] : memories, { llm: "groq", memory: memoryState });
  } catch (e) {
    const kind = e instanceof LlmError ? e.kind : "http";
    const note = kind === "rate_limit" ? "AI service is busy (rate limit)" : kind === "timeout" ? "AI service timed out" : kind === "bad_output" ? "AI returned an unusable answer" : "AI service unavailable";
    if (!(e instanceof LlmError)) console.error("[chat] agent error:", e);
    else if (kind !== "rate_limit") console.warn(`[chat] ${kind}: ${e.message}`);
    return fallback(`${note} — data-only answer`);
  }
}

function finish(content: string, meta: ChatMeta, referenced: string[], memories: Memory[], source: ChatReply["source"]): ChatReply {
  return {
    content,
    kind: meta.table || meta.cards ? "analysis" : "text",
    meta,
    memories: memories.slice(0, 8).map((m) => ({ text: m.text, timestamp: m.timestamp })),
    referenced_tools: referenced,
    source,
  };
}

export { OFF_TOPIC_REPLY };

// ---------------------------------------------------------------------------
// Decisions (learning loop)
// ---------------------------------------------------------------------------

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
