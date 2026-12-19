// Engine functions exposed to the LLM as tools. Every figure the agent states
// must come from one of these results (or from a dated memory).
import type { Db } from "../db.js";
import {
  AS_OF, OVERLAP_GROUPS, companyProfile, employees, recommendations, summary, toolEvents, toolFacts,
  type Recommendation, type ToolFacts,
} from "../engine.js";

export interface ChatMeta {
  table?: { headers: string[]; rows: string[][] };
  cards?: { label: string; value: string; tone?: "good" | "warn" | "bad" | "neutral" }[];
  bullets?: string[];
  actions?: string[];
}

export const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

// ---------------------------------------------------------------------------
// Compact views (keep tool results small: they go into the prompt)
// ---------------------------------------------------------------------------

export function toolView(t: ToolFacts, r?: Recommendation) {
  return {
    subscription_id: t.subscription_id, tool_name: t.tool_name, vendor: t.vendor, category: t.category, plan: t.plan,
    owner_department: t.owner_department, seats_purchased: t.seats_purchased, seats_assigned: t.seats_assigned,
    seats_active: t.seats_active, utilization_pct: t.utilization_pct, dormant_seats: t.dormant_seats,
    leaver_licenses: t.leaver_licenses, annual_cost: t.annual_cost, price_per_seat_month: t.price_per_seat_month,
    list_price_per_seat_month: t.list_price_per_seat_month, waste_annual: t.waste_annual, trend: t.trend,
    ramping: t.ramping, seasonal: t.seasonal, renewal_date: t.renewal_date, days_to_renewal: t.days_to_renewal,
    notice_deadline: t.notice_deadline, days_to_notice: t.days_to_notice, notice_passed: t.notice_passed,
    auto_renew: t.auto_renew, overlap_group: t.overlap_group,
    recommendation: r ? { category: r.category, seats_to_remove: r.seats_to_remove, annual_savings: r.annual_savings, priority: r.priority, confidence: r.confidence } : undefined,
  };
}

export function leavers(db: Db) {
  const rows = db.prepare(
    `SELECT e.employee_id, e.name, e.department, e.end_date, s.subscription_id, s.tool_name, COUNT(*) AS months_after_leaving
     FROM employee_tool_usage u
     JOIN employees e ON e.employee_id = u.employee_id
     JOIN subscriptions s ON s.subscription_id = u.subscription_id
     WHERE u.license_assigned = 1 AND e.end_date IS NOT NULL AND u.month > substr(e.end_date, 1, 7)
     GROUP BY e.employee_id, s.subscription_id ORDER BY e.end_date`,
  ).all() as { employee_id: string; name: string; department: string; end_date: string; subscription_id: string; tool_name: string; months_after_leaving: number }[];
  const people = new Map<string, { employee_id: string; name: string; department: string; end_date: string; tools: string[] }>();
  for (const r of rows) {
    const p = people.get(r.employee_id) ?? { employee_id: r.employee_id, name: r.name, department: r.department, end_date: r.end_date, tools: [] };
    p.tools.push(r.tool_name);
    people.set(r.employee_id, p);
  }
  const byTool = new Map<string, { subscription_id: string; tool_name: string; former_employees: number }>();
  for (const r of rows) {
    const t = byTool.get(r.subscription_id) ?? { subscription_id: r.subscription_id, tool_name: r.tool_name, former_employees: 0 };
    t.former_employees++;
    byTool.set(r.subscription_id, t);
  }
  return {
    former_employees_count: people.size,
    licenses_held_after_leaving: rows.length,
    by_tool: [...byTool.values()],
    former_employees: [...people.values()],
  };
}

export function overlapGroups(db: Db) {
  const tools = toolFacts(db);
  const recs = recommendations(db);
  return Object.entries(OVERLAP_GROUPS).map(([group, ids]) => {
    const members = tools.filter((t) => ids.includes(t.subscription_id)).sort((a, b) => b.seats_active - a.seats_active);
    const retire = members.filter((m) => ["consolidate", "cut"].includes(recs.find((r) => r.subscription_id === m.subscription_id)!.category));
    return {
      group,
      keep: members[0]?.tool_name,
      members: members.map((m) => ({ subscription_id: m.subscription_id, tool_name: m.tool_name, seats_active: m.seats_active, utilization_pct: m.utilization_pct, annual_cost: m.annual_cost })),
      retire: retire.map((m) => m.subscription_id),
      annual_savings: Math.round(retire.reduce((a, m) => a + recs.find((r) => r.subscription_id === m.subscription_id)!.annual_savings, 0) * 100) / 100,
    };
  }).filter((g) => g.retire.length > 0);
}

/** Totals computed by code, so the LLM never adds numbers itself. */
export function computeSavings(db: Db, ids: string[]) {
  const tools = toolFacts(db);
  const recs = recommendations(db);
  const items = ids.map((id) => {
    const t = tools.find((x) => x.subscription_id === id)!;
    const r = recs.find((x) => x.subscription_id === id)!;
    return {
      subscription_id: id, tool_name: t.tool_name, recommendation: r.category,
      annual_cost: t.annual_cost, annual_savings_if_recommendation_followed: r.annual_savings,
      annual_savings_if_cancelled_entirely: t.annual_cost, seats_to_remove: r.seats_to_remove,
    };
  });
  const sum = (k: "annual_cost" | "annual_savings_if_recommendation_followed" | "annual_savings_if_cancelled_entirely" | "seats_to_remove") =>
    Math.round(items.reduce((a, i) => a + i[k], 0) * 100) / 100;
  return {
    items,
    totals: {
      annual_cost: sum("annual_cost"),
      annual_savings_if_recommendations_followed: sum("annual_savings_if_recommendation_followed"),
      annual_savings_if_all_cancelled_entirely: sum("annual_savings_if_cancelled_entirely"),
      seats_to_remove: sum("seats_to_remove"),
    },
  };
}

// ---------------------------------------------------------------------------
// Tool schema + executor
// ---------------------------------------------------------------------------

const ID_ARRAY = { type: "array", items: { type: "string" }, description: "subscription_id values, e.g. [\"okta\", \"slack\"]" };

export const TOOL_SPECS = [
  { name: "get_overview", description: "Company-wide totals: annual spend, potential savings, waste, dormant seats, renewals in 60 days, leaver licenses, recommendation counts.", parameters: { type: "object", properties: {} } },
  {
    name: "find_tools",
    description: "List subscriptions with usage, cost, renewal and recommendation. Filter and sort as needed.",
    parameters: {
      type: "object",
      properties: {
        ids: ID_ARRAY,
        category: { type: "string", description: "Tool category, e.g. Communication, Security, Project Management" },
        recommendation: { type: "string", enum: ["keep", "downgrade", "cut", "consolidate", "renegotiate"] },
        max_utilization_pct: { type: "number" },
        min_utilization_pct: { type: "number" },
        renewing_within_days: { type: "number" },
        sort_by: { type: "string", enum: ["annual_cost", "utilization_pct", "days_to_renewal", "waste_annual", "annual_savings"] },
        limit: { type: "number" },
      },
    },
  },
  { name: "get_tool_details", description: "Full detail for one subscription: usage, cost, renewal/notice dates, recommendation with evidence, department usage, and dated history events.", parameters: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
  { name: "compute_savings", description: "Computed per-tool and combined savings/costs for a set of tools. Use this for any total; never add numbers yourself.", parameters: { type: "object", properties: { ids: ID_ARRAY }, required: ["ids"] } },
  { name: "list_leavers", description: "Former employees who still held software licenses after leaving, per person and per tool.", parameters: { type: "object", properties: {} } },
  {
    name: "find_employees",
    description: "Employees with their assigned tools, dormant tools and monthly license cost (latest month). Admin-only data.",
    parameters: { type: "object", properties: { department: { type: "string" }, status: { type: "string", enum: ["active", "left"] }, dormant_only: { type: "boolean" }, limit: { type: "number" } } },
  },
  { name: "list_departments", description: "Departments with headcount (active/left), tools owned and annual cost owned.", parameters: { type: "object", properties: {} } },
  { name: "overlap_groups", description: "Groups of tools that do the same job, which one to keep, which to retire, and the savings.", parameters: { type: "object", properties: {} } },
  { name: "search_memory", description: "Search long-term company history (past negotiations, discounts, decisions, migrations, contract events). Results are dated.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } },
] as const;

export type ToolName = (typeof TOOL_SPECS)[number]["name"];

export interface ToolCallRecord { name: ToolName; args: any; result: any }

export function validIds(db: Db): string[] {
  return toolFacts(db).map((t) => t.subscription_id);
}

/** Runs a data tool (everything except search_memory, which chat.ts handles). */
export function runDataTool(db: Db, name: string, args: any): any {
  const tools = toolFacts(db);
  const recs = recommendations(db);
  const rec = (id: string) => recs.find((r) => r.subscription_id === id);
  const ids = validIds(db);
  const checkIds = (list: unknown): string[] | { error: string; valid_ids: string[] } => {
    const arr = Array.isArray(list) ? list.map(String) : [];
    const bad = arr.filter((i) => !ids.includes(i));
    return bad.length ? { error: `unknown subscription_id: ${bad.join(", ")}`, valid_ids: ids } : arr;
  };

  switch (name) {
    case "get_overview":
      return summary(db);
    case "find_tools": {
      let list = tools;
      if (args.ids?.length) {
        const c = checkIds(args.ids);
        if (!Array.isArray(c)) return c;
        list = list.filter((t) => c.includes(t.subscription_id));
      }
      if (args.category) list = list.filter((t) => t.category.toLowerCase() === String(args.category).toLowerCase());
      if (args.recommendation) list = list.filter((t) => rec(t.subscription_id)?.category === args.recommendation);
      if (typeof args.max_utilization_pct === "number") list = list.filter((t) => t.utilization_pct <= args.max_utilization_pct);
      if (typeof args.min_utilization_pct === "number") list = list.filter((t) => t.utilization_pct >= args.min_utilization_pct);
      if (typeof args.renewing_within_days === "number") list = list.filter((t) => t.days_to_renewal >= 0 && t.days_to_renewal <= args.renewing_within_days);
      const key = args.sort_by as string | undefined;
      if (key) {
        const val = (t: ToolFacts) => key === "annual_savings" ? rec(t.subscription_id)!.annual_savings : (t as any)[key] as number;
        const asc = key === "utilization_pct" || key === "days_to_renewal";
        list = [...list].sort((a, b) => (asc ? val(a) - val(b) : val(b) - val(a)));
      }
      const limit = Math.min(29, Math.max(1, Number(args.limit) || 29));
      const out = list.slice(0, limit);
      return { count: out.length, total_matching: list.length, tools: out.map((t) => toolView(t, rec(t.subscription_id))) };
    }
    case "get_tool_details": {
      const t = tools.find((x) => x.subscription_id === String(args.id));
      if (!t) return { error: `unknown subscription_id: ${args.id}`, valid_ids: ids };
      const r = rec(t.subscription_id)!;
      return {
        ...toolView(t, r),
        notes_undated: t.notes,
        evidence: r.evidence,
        departments_latest_month: t.departments,
        active_seats_by_month: t.monthly.map((m) => ({ month: m.month, active: m.active })),
        history_events: toolEvents(db, t.subscription_id).map((e) => ({ date: e.date, type: e.type, summary: e.summary })),
      };
    }
    case "compute_savings": {
      const c = checkIds(args.ids);
      if (!Array.isArray(c)) return c;
      if (!c.length) return { error: "ids is required" };
      return computeSavings(db, c);
    }
    case "list_leavers":
      return leavers(db);
    case "find_employees": {
      let list = employees(db) as any[];
      if (args.department) list = list.filter((e) => e.department.toLowerCase() === String(args.department).toLowerCase());
      if (args.status) list = list.filter((e) => e.status === args.status);
      if (args.dormant_only) list = list.filter((e) => Number(e.dormant_tools) > 0);
      list = [...list].sort((a, b) => Number(b.dormant_tools) - Number(a.dormant_tools) || Number(b.monthly_cost) - Number(a.monthly_cost));
      const limit = Math.min(50, Math.max(1, Number(args.limit) || 25));
      return {
        total_matching: list.length,
        dormant_tool_licenses_total: list.reduce((a, e) => a + Number(e.dormant_tools), 0),
        employees: list.slice(0, limit).map((e) => ({ employee_id: e.employee_id, name: e.name, department: e.department, role: e.role, status: e.status, tools_assigned: Number(e.tools_assigned), dormant_tools: Number(e.dormant_tools), monthly_cost: Number(e.monthly_cost) })),
      };
    }
    case "list_departments": {
      const c = companyProfile(db);
      return { company: c.name, departments: c.departments };
    }
    case "overlap_groups":
      return { groups: overlapGroups(db) };
    default:
      return { error: `unknown tool ${name}` };
  }
}

// ---------------------------------------------------------------------------
// Deterministic presentation: tables/cards come from tool results, not the LLM
// ---------------------------------------------------------------------------

export function presentation(calls: ToolCallRecord[]): { meta: ChatMeta; referenced: string[] } {
  const data = calls.filter((c) => c.name !== "search_memory" && !c.result?.error);
  const details = data.filter((c) => c.name === "get_tool_details");
  const pick = (n: ToolName) => [...data].reverse().find((c) => c.name === n);

  const savings = pick("compute_savings");
  if (savings) {
    const r = savings.result;
    return {
      referenced: r.items.map((i: any) => i.subscription_id),
      meta: {
        cards: [
          { label: "Annual cost", value: money(r.totals.annual_cost), tone: "neutral" },
          { label: "Savings (recommended)", value: money(r.totals.annual_savings_if_recommendations_followed), tone: "good" },
          { label: "Savings (cancel all)", value: money(r.totals.annual_savings_if_all_cancelled_entirely), tone: "warn" },
        ],
        table: {
          headers: ["Tool", "Recommendation", "Annual cost", "Savings (recommended)", "Seats to remove"],
          rows: r.items.map((i: any) => [i.tool_name, i.recommendation, money(i.annual_cost), money(i.annual_savings_if_recommendation_followed), String(i.seats_to_remove)]),
        },
      },
    };
  }
  if (details.length >= 2) {
    const ts = details.map((d) => d.result);
    return {
      referenced: ts.map((t) => t.subscription_id),
      meta: {
        table: {
          headers: ["", ...ts.map((t) => t.tool_name)],
          rows: [
            ["Utilization", ...ts.map((t) => `${t.utilization_pct}%`)],
            ["Active / purchased", ...ts.map((t) => `${t.seats_active}/${t.seats_purchased}`)],
            ["Annual cost", ...ts.map((t) => money(t.annual_cost))],
            ["Price / seat / mo", ...ts.map((t) => `$${t.price_per_seat_month} (list $${t.list_price_per_seat_month})`)],
            ["Renewal", ...ts.map((t) => `${t.renewal_date}${t.notice_passed ? " · notice passed" : ""}`)],
            ["Recommendation", ...ts.map((t) => t.recommendation.category)],
          ],
        },
      },
    };
  }
  const find = pick("find_tools");
  if (find && find.result.tools.length) {
    const list = find.result.tools;
    const renewals = find.args?.renewing_within_days !== undefined || find.args?.sort_by === "days_to_renewal";
    return {
      referenced: list.map((t: any) => t.subscription_id),
      meta: {
        table: renewals
          ? {
              headers: ["Tool", "Renewal", "Days left", "Notice deadline", "Annual cost", "Recommendation"],
              rows: list.map((t: any) => [t.tool_name, t.renewal_date, String(t.days_to_renewal), t.notice_passed ? `${t.notice_deadline} (passed)` : t.notice_deadline, money(t.annual_cost), t.recommendation.category]),
            }
          : {
              headers: ["Tool", "Active / Purchased", "Utilization", "Annual cost", "Annual waste", "Recommendation"],
              rows: list.map((t: any) => [t.tool_name, `${t.seats_active}/${t.seats_purchased}`, `${t.utilization_pct}%`, money(t.annual_cost), money(t.waste_annual), t.recommendation.category]),
            },
      },
    };
  }
  const lv = pick("list_leavers");
  if (lv) {
    const r = lv.result;
    return {
      referenced: r.by_tool.map((t: any) => t.subscription_id),
      meta: {
        cards: [
          { label: "Former employees", value: String(r.former_employees_count), tone: "warn" },
          { label: "Licenses held after leaving", value: String(r.licenses_held_after_leaving), tone: "bad" },
        ],
        table: { headers: ["Former employee", "Department", "Left on", "Tools still licensed"], rows: r.former_employees.map((p: any) => [p.name, p.department, p.end_date, p.tools.join(", ")]) },
      },
    };
  }
  const emp = pick("find_employees");
  if (emp) {
    const r = emp.result;
    return {
      referenced: [],
      meta: { table: { headers: ["Employee", "Department", "Status", "Tools", "Dormant tools", "Monthly cost"], rows: r.employees.map((e: any) => [e.name, e.department, e.status, String(e.tools_assigned), String(e.dormant_tools), money(e.monthly_cost)]) } },
    };
  }
  const dep = pick("list_departments");
  if (dep) {
    return {
      referenced: [],
      meta: { table: { headers: ["Department", "Active", "Left", "Tools owned", "Annual cost owned"], rows: dep.result.departments.map((d: any) => [d.name, String(d.active), String(d.employees - d.active), String(d.tools_owned), money(d.annual_cost_owned)]) } },
    };
  }
  const ov = pick("overlap_groups");
  if (ov) {
    return {
      referenced: ov.result.groups.flatMap((g: any) => g.retire),
      meta: { table: { headers: ["Group", "Keep", "Retire", "Annual savings"], rows: ov.result.groups.map((g: any) => [g.group, g.keep, g.members.filter((m: any) => g.retire.includes(m.subscription_id)).map((m: any) => `${m.tool_name} (${m.utilization_pct}%)`).join(", "), money(g.annual_savings)]) } },
    };
  }
  if (details.length === 1) {
    const t = details[0].result;
    return { referenced: [t.subscription_id], meta: { bullets: t.evidence } };
  }
  const o = pick("get_overview");
  if (o) {
    const s = o.result;
    return {
      referenced: [],
      meta: {
        cards: [
          { label: "Annual spend", value: money(s.total_annual_cost), tone: "neutral" },
          { label: "Potential savings", value: money(s.potential_savings_annual), tone: "good" },
          { label: "Renewals ≤60 days", value: String(s.renewals_next_60d), tone: "warn" },
        ],
      },
    };
  }
  return { referenced: [], meta: {} };
}

export const DATASET_AS_OF = AS_OF;
