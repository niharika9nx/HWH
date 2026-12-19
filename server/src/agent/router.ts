// Deterministic routing: used when the LLM is unavailable, and to resolve tool
// mentions and follow-ups ("the second one") for both paths.
import type { Db } from "../db.js";
import { toolFacts, type ToolFacts } from "../engine.js";
import { money, runDataTool, type ToolCallRecord } from "./tools.js";

export interface HistoryItem { role: "user" | "assistant"; content: string; tools?: string[] }

/** Tool names that are also everyday words: only count them when written like a name. */
const AMBIGUOUS = new Set(["teams", "slack", "notion", "zoom", "monday", "workday", "confluence"]);
const TOOLISH_NEXT = /^\s*(renewal|usage|seats?|licen[cs]e|contract|cost|price|plan|subscription|utili[sz]ation|spend|account|vs\.?|versus|and|or|,|\?|$)/i;

function aliases(t: ToolFacts): string[] {
  const name = t.tool_name.toLowerCase();
  const first = name.split(/[\s.]/)[0];
  const out = new Set([name, t.subscription_id]);
  if (first.length >= 4 && first !== "microsoft" && first !== "google") out.add(first);
  if (t.subscription_id === "teams") out.add("ms teams");
  if (t.subscription_id === "onepassword") out.add("1password");
  return [...out];
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Tools named in the message, in the order they appear. */
export function mentionedTools(message: string, tools: ToolFacts[]): ToolFacts[] {
  const found: { t: ToolFacts; at: number }[] = [];
  for (const t of tools) {
    let best = -1;
    for (const a of aliases(t)) {
      for (const m of message.matchAll(new RegExp(`(?<![\\w-])${esc(a)}(?![\\w-])`, "gi"))) {
        const at = m.index!;
        if (AMBIGUOUS.has(a)) {
          const word = m[0];
          if (word[0] !== word[0].toUpperCase()) continue; // "our teams", "slack off"
          const before = message.slice(0, at).trimEnd();
          const sentenceStart = before === "" || /[.!?]$/.test(before);
          if (sentenceStart && !TOOLISH_NEXT.test(message.slice(at + word.length))) continue; // "Teams use the most…"
        }
        if (best === -1 || at < best) best = at;
      }
    }
    if (best >= 0) found.push({ t, at: best });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.t);
}

/** Vendor names map to their tools ("our Salesforce contract" -> Slack). */
export function vendorTools(message: string, tools: ToolFacts[]): ToolFacts[] {
  const out: ToolFacts[] = [];
  for (const t of tools) {
    const v = t.vendor.replace(/\s*(Inc\.?|Corp\.?|Ltd\.?|Communications|Video Communications)$/i, "").trim();
    if (v.length >= 4 && v.toLowerCase() !== t.tool_name.toLowerCase() && new RegExp(`(?<![\\w-])${esc(v)}(?![\\w-])`, "i").test(message)) out.push(t);
  }
  return out;
}

const NOT_PRODUCTS = new Set([
  "I", "We", "Our", "IT", "SaaS", "AI", "RE-KNEW", "Northwind", "Technologies", "CEO", "CFO", "CTO", "HR", "Q1", "Q2", "Q3", "Q4",
  "Engineering", "Sales", "Marketing", "Design", "Operations", "Finance", "Customer", "Success", "Support",
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "San", "Francisco", "New", "York",
]);

/** A capitalised product-like name we have no subscription for (e.g. "Tableau"). */
export function unknownProduct(message: string, tools: ToolFacts[]): string | null {
  if (!/contract|subscription|licen[cs]|seats?|plan|renew|vendor|terms|pricing|price|cost|usage/i.test(message)) return null;
  const known = new Set(tools.flatMap((t) => [...aliases(t), t.vendor.toLowerCase(), ...t.vendor.toLowerCase().split(/\s+/)]));
  for (const m of message.matchAll(/(?<=\s|^)([A-Z][A-Za-z0-9.+-]{2,})/g)) {
    const word = m[1].replace(/[.?!,]+$/, "");
    const before = message.slice(0, m.index).trimEnd();
    if (before === "" || /[.!?]$/.test(before)) continue; // sentence start
    if (NOT_PRODUCTS.has(word) || known.has(word.toLowerCase())) continue;
    return word;
  }
  return null;
}

const ORDINALS: Record<string, number> = { first: 0, "1st": 0, second: 1, "2nd": 1, third: 2, "3rd": 2, fourth: 3, "4th": 3, fifth: 4, "5th": 4, last: -1 };

/** Resolves "the second one" / "it" / "those" against the tools the previous answer referenced. */
export function resolveFollowUp(message: string, history: HistoryItem[], tools: ToolFacts[]): ToolFacts[] {
  const prev = [...history].reverse().find((h) => h.role === "assistant" && h.tools?.length)?.tools ?? [];
  if (!prev.length) return [];
  const byId = (id: string) => tools.find((t) => t.subscription_id === id);
  const p = message.toLowerCase();
  const ord = p.match(/\b(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|last)\b/);
  if (ord) {
    const i = ORDINALS[ord[1]];
    const id = i === -1 ? prev[prev.length - 1] : prev[i];
    const t = id ? byId(id) : undefined;
    return t ? [t] : [];
  }
  if (/\b(them|those|these|all of them|both)\b/.test(p)) return prev.map(byId).filter(Boolean) as ToolFacts[];
  if (/\b(it|that one|this one|that tool|this tool)\b/.test(p)) { const t = byId(prev[0]); return t ? [t] : []; }
  return [];
}

export type Intent =
  | "negotiate" | "history" | "unknown_product" | "leavers" | "employees" | "departments" | "compare" | "underused"
  | "renewals" | "overlap" | "savings" | "tool" | "overview" | "off_topic";

const ON_TOPIC = /subscri|software|\btools?\b|\bapps?\b|spend|cost|licen[cs]|seat|saas|contract|vendor|renew|sav(e|ing)|budget|usage|utili[sz]|employee|staff|department|\bteams?\b|recommend|\bplans?\b|price|pricing|negotiat|waste|overlap|duplicate|consolidat|downgrade|\bcut\b|cancel|dormant|unused|leaver|offboard|memory|history|decision|discount/i;

const DECISION = /\b(should we|cancel|cut|drop|get rid of|keep|retire|downgrade|switch off)\b/i;

/** For "Should we cancel Zoom now that Teams…", the subject is the tool right after the decision verb. */
export function decisionSubject(message: string, mentioned: ToolFacts[]): ToolFacts[] {
  const m = DECISION.exec(message);
  if (!m || mentioned.length < 2) return mentioned;
  const after = message.slice(m.index + m[0].length);
  const sub = mentionedTools(after, mentioned)[0];
  return sub ? [sub, ...mentioned.filter((t) => t !== sub)] : mentioned;
}

export function routeIntent(message: string, mentioned: ToolFacts[]): Intent {
  const p = message.toLowerCase();
  if (/\b(email|draft|write|letter)\b/.test(p) && /negotiat|renewal|vendor|discount|price/.test(p)) return "negotiate";
  if (mentioned.length && /(last|latest|most recent|previous|past|prior|history|when did|what happened)\b.*\b(negotiat|discount|decision|deal|migration|contract|renewal)|\b(negotiat\w*|discount|deal) (history|outcome|result)s?\b/.test(p)) return "history";
  if (/negotiat|discount|\buplift/.test(p)) return "negotiate";
  if (/leaver|former employee|ex-employee|left the company|who left|departed|offboard|after leaving|still (have|hold)s? licen/.test(p)) return "leavers";
  if (/\b(employees?|staff|people|person|who (has|have|uses?))\b/.test(p) && !mentioned.length) return "employees";
  if (/\bdepartments?\b/.test(p) || (/\bteams?\b/.test(p) && !mentioned.some((t) => t.subscription_id === "teams"))) return "departments";
  if (DECISION.test(message) && mentioned.length) return "tool";
  if (mentioned.length >= 2 && !/sav(e|ing)|cost|total/.test(p)) return "compare";
  if (/compare|\bvs\.?\b|versus|difference between/.test(p) && mentioned.length >= 2) return "compare";
  if (/underutil|unused|low usage|dormant|waste|idle|inactive/.test(p)) return "underused";
  if (/renew|upcoming|deadline|notice|expir/.test(p)) return "renewals";
  if (/duplicate|overlap|consolidat|redundan/.test(p)) return "overlap";
  if (/sav(e|ing)|cut cost|reduce|total|how much/.test(p)) return "savings";
  if (mentioned.length) return "tool";
  if (!ON_TOPIC.test(p)) return "off_topic";
  return "overview";
}

export const OFF_TOPIC_REPLY =
  "I can only help with your company's software subscriptions — spend, usage, renewals, employees' licenses and past vendor history. I have no record that answers that question.";

function call(db: Db, name: ToolCallRecord["name"], args: any = {}): ToolCallRecord {
  return { name, args, result: runDataTool(db, name, args) };
}

/** Data-only answer: deterministic tool calls + template text. */
export function fallbackAnswer(db: Db, message: string, history: HistoryItem[]): { content: string; calls: ToolCallRecord[]; intent: Intent } {
  const tools = toolFacts(db);
  let mentioned = mentionedTools(message, tools);
  if (!mentioned.length) mentioned = vendorTools(message, tools);
  if (!mentioned.length) mentioned = resolveFollowUp(message, history, tools);
  mentioned = decisionSubject(message, mentioned);
  const unknown = mentioned.length ? null : unknownProduct(message, tools);
  const intent: Intent = unknown ? "unknown_product" : routeIntent(message, mentioned);
  const ids = mentioned.map((t) => t.subscription_id);

  switch (intent) {
    case "off_topic":
      return { intent, calls: [], content: OFF_TOPIC_REPLY };
    case "unknown_product":
      return { intent, calls: [], content: `I have no record of a ${unknown} subscription. It is not one of the ${tools.length} tools in your subscription data, so I can't tell you its terms.` };
    case "history": {
      if (!mentioned.length) {
        const c = call(db, "find_tools", { recommendation: "renegotiate", sort_by: "days_to_renewal" });
        return { intent, calls: [c], content: "Name a tool or vendor and I'll list its dated negotiation and decision history." };
      }
      const c = call(db, "get_tool_details", { id: ids[0] });
      const ev = [...c.result.history_events].reverse();
      const kind = /discount|negotiat|deal/i.test(message) ? ev.find((e: any) => e.type === "negotiation") : ev[0];
      return { intent, calls: [c], content: kind
        ? `Most recent ${kind.type} for ${c.result.tool_name} (${kind.date}): ${kind.summary}`
        : `There is no dated ${/negotiat/i.test(message) ? "negotiation" : "history"} on record for ${c.result.tool_name}.` };
    }
    case "leavers": {
      const c = call(db, "list_leavers");
      const r = c.result;
      return { intent, calls: [c], content: `${r.former_employees_count} former employees still held licenses after leaving — ${r.licenses_held_after_leaving} licenses across ${r.by_tool.map((t: any) => t.tool_name).join(", ")}. Reclaim them and add license removal to offboarding.` };
    }
    case "employees": {
      const dormant = /dormant|unused|idle|inactive|waste/.test(message.toLowerCase());
      const c = call(db, "find_employees", { dormant_only: dormant, limit: 25 });
      const r = c.result;
      return { intent, calls: [c], content: dormant
        ? `${r.total_matching} employees hold at least one dormant license (${r.dormant_tool_licenses_total} dormant licenses in total). The table lists the top 25.`
        : `${r.total_matching} employees on record. The table lists the 25 with the most dormant licenses.` };
    }
    case "departments": {
      const c = call(db, "list_departments");
      const top = [...c.result.departments].sort((a: any, b: any) => b.annual_cost_owned - a.annual_cost_owned)[0];
      return { intent, calls: [c], content: `${c.result.departments.length} departments. ${top.name} owns the most software spend (${top.tools_owned} tools, ${money(top.annual_cost_owned)} a year).` };
    }
    case "compare": {
      const calls = ids.map((id) => call(db, "get_tool_details", { id }));
      return { intent, calls, content: `Side-by-side comparison of ${mentioned.map((t) => t.tool_name).join(" and ")}, from current usage and contract data.` };
    }
    case "negotiate": {
      if (mentioned.length) {
        const c = call(db, "get_tool_details", { id: ids[0] });
        return { intent, calls: [c], content: negotiationEmail(c.result) };
      }
      const c = call(db, "find_tools", { recommendation: "renegotiate", sort_by: "days_to_renewal" });
      const s = call(db, "compute_savings", { ids: c.result.tools.map((t: any) => t.subscription_id) });
      return { intent, calls: [c, s], content: `${c.result.count} renewals should be renegotiated, worth ${money(s.result.totals.annual_savings_if_recommendations_followed)} a year. Ask me to draft an email for any of them.` };
    }
    case "underused": {
      const c = call(db, "find_tools", { ids: ids.length ? ids : undefined, max_utilization_pct: ids.length ? undefined : 60, sort_by: "utilization_pct" });
      const waste = c.result.tools.reduce((a: number, t: any) => a + t.waste_annual, 0);
      return { intent, calls: [c], content: `${c.result.count} tools are below 60% utilization over the last 3 months, with ${money(waste)} a year in idle or unassigned seats.` };
    }
    case "renewals": {
      const w = /(\d+)\s*days?/i.exec(message)?.[1] ?? (/\bmonth\b/i.test(message) ? "30" : /\bquarter\b/i.test(message) ? "90" : /\bweek\b/i.test(message) ? "7" : "90");
      const days = Math.min(Math.max(Number(w), 1), 730);
      const c = call(db, "find_tools", { ids: ids.length ? ids : undefined, renewing_within_days: days, sort_by: "days_to_renewal" });
      const passed = c.result.tools.filter((t: any) => t.notice_passed).length;
      return { intent, calls: [c], content: `${c.result.count} renewals fall in the next ${days} days.` + (passed ? ` ${passed} of them are already past their notice deadline and will auto-renew unless the vendor agrees otherwise.` : "") };
    }
    case "overlap": {
      const c = call(db, "overlap_groups");
      const total = c.result.groups.reduce((a: number, g: any) => a + g.annual_savings, 0);
      return { intent, calls: [c], content: `${c.result.groups.length} groups of overlapping tools; retiring the losers saves ${money(total)} a year.` };
    }
    case "savings": {
      const target = ids.length ? ids : (runDataTool(db, "find_tools", {}).tools as any[]).filter((t) => t.recommendation.category !== "keep").map((t) => t.subscription_id);
      const c = call(db, "compute_savings", { ids: target });
      const t = c.result.totals;
      return { intent, calls: [c], content: ids.length
        ? `Following the recommendations for ${mentioned.map((m) => m.tool_name).join(" and ")} saves ${money(t.annual_savings_if_recommendations_followed)} a year; cancelling them outright saves ${money(t.annual_savings_if_all_cancelled_entirely)}.`
        : `Acting on all ${target.length} recommendations saves about ${money(t.annual_savings_if_recommendations_followed)} a year.` };
    }
    case "tool": {
      const c = call(db, "get_tool_details", { id: ids[0] });
      const t = c.result;
      return { intent, calls: [c], content: `${t.tool_name}: ${t.utilization_pct}% utilization, ${t.seats_active}/${t.seats_purchased} seats active, ${money(t.annual_cost)} a year. Recommendation: ${t.recommendation.category}.` };
    }
    default: {
      const c = call(db, "get_overview");
      const s = c.result;
      return { intent, calls: [c], content: `${s.tools_count} subscriptions cost ${money(s.total_annual_cost)} a year. The engine finds ${money(s.potential_savings_annual)} in potential savings.` };
    }
  }
}

function negotiationEmail(t: any): string {
  const deadline = t.notice_passed
    ? `Although our notice date (${t.notice_deadline}) has passed, we would like to agree revised terms before the ${t.renewal_date} renewal.`
    : `We would like to agree terms before our notice date of ${t.notice_deadline}.`;
  const price = t.price_per_seat_month > t.list_price_per_seat_month
    ? `Our current rate of $${t.price_per_seat_month}/seat/month is above your list price of $${t.list_price_per_seat_month}. We are asking to renew at or below list price.`
    : `We are asking for a rate that reflects our usage: ${t.seats_active} of ${t.seats_purchased} seats are actively used.`;
  return `Subject: ${t.tool_name} renewal — ${t.renewal_date}\n\nHello ${t.vendor} team,\n\nOur ${t.tool_name} subscription (${t.plan}, ${t.seats_purchased} seats) renews on ${t.renewal_date}. ${price} ${deadline}\n\nPlease send a revised proposal at your earliest convenience.\n\nBest regards`;
}
