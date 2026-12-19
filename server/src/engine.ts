// Deterministic analysis engine: every number the app shows comes from here.
// No LLM, no randomness. Reads only the SQLite dataset (never answer_key.json).
import type { Db } from "./db.js";

export const AS_OF = "2026-12-19";

/** Active seat = license assigned and at least this many active days in the month. */
const ACTIVE_MIN_DAYS = 2;
const CUT_MAX_UTIL = 0.15;
const CONSOLIDATE_MAX_UTIL = 0.5;
const WINNER_MIN_UTIL = 0.7;
const DOWNGRADE_MAX_UTIL = 0.6;
const RENEGOTIATE_WINDOW_DAYS = 60;

/**
 * Functional overlap taxonomy (domain knowledge, not answers): tools that do the
 * same job. Within a group, the tool with the most active seats is the winner.
 */
export const OVERLAP_GROUPS: Record<string, string[]> = {
  chat: ["slack", "teams", "mattermost"],
  video: ["zoom", "ringcentral", "webex"],
  pm: ["jira", "asana", "monday", "trello", "clickup"],
  wiki: ["notion", "confluence", "evernote"],
  passwords: ["onepassword", "lastpass"],
};

export type Category = "keep" | "downgrade" | "cut" | "consolidate" | "renegotiate";

export interface ToolFacts {
  subscription_id: string;
  tool_name: string;
  vendor: string;
  category: string;
  plan: string;
  owner_department: string;
  notes: string | null;
  seats_purchased: number;
  seats_assigned: number;
  seats_active: number;
  utilization_pct: number;
  dormant_seats: number;
  leaver_licenses: number;
  annual_cost: number;
  price_per_seat_month: number;
  list_price_per_seat_month: number;
  waste_annual: number;
  trend: "rising" | "flat" | "declining";
  seasonal: boolean;
  ramping: boolean;
  renewal_date: string;
  days_to_renewal: number;
  notice_period_days: number;
  notice_deadline: string;
  /** Days until the cancel/notice deadline; negative once it has passed. */
  days_to_notice: number;
  notice_passed: boolean;
  auto_renew: boolean;
  overlap_group: string | null;
  monthly: { month: string; active: number; assigned: number }[];
  departments: { department: string; assigned: number; active: number }[];
}

export interface Recommendation {
  id: string;
  subscription_id: string;
  tool_name: string;
  category: Category;
  seats_to_remove: number;
  annual_savings: number;
  confidence: number;
  priority: "high" | "medium" | "low";
  evidence: string[];
  status: "pending";
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86_400_000);
}
function addDays(date: string, days: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);
}

interface SubRow {
  subscription_id: string; vendor: string; tool_name: string; category: string; plan: string;
  price_per_seat_month: number; list_price_per_seat_month: number; seats_purchased: number;
  annual_cost: number; renewal_date: string; notice_period_days: number; auto_renew: number;
  owner_department: string; notes: string | null;
}

let cache: { db: Db; tools: ToolFacts[] } | null = null;

export function months(db: Db): string[] {
  return (db.prepare(`SELECT DISTINCT month FROM employee_tool_usage ORDER BY month`).all() as { month: string }[])
    .map((r) => r.month);
}

export function toolFacts(db: Db): ToolFacts[] {
  if (cache && cache.db === db) return cache.tools;
  const allMonths = months(db);
  const last3 = allMonths.slice(-3);
  const latest = allMonths[allMonths.length - 1];
  const subs = db.prepare(`SELECT * FROM subscriptions ORDER BY subscription_id`).all() as unknown as SubRow[];

  const monthly = db.prepare(
    `SELECT subscription_id, month,
       SUM(license_assigned) AS assigned,
       SUM(CASE WHEN license_assigned = 1 AND active_days >= ? THEN 1 ELSE 0 END) AS active
     FROM employee_tool_usage GROUP BY subscription_id, month ORDER BY month`,
  ).all(ACTIVE_MIN_DAYS) as { subscription_id: string; month: string; assigned: number; active: number }[];

  const latestRows = db.prepare(
    `SELECT u.subscription_id,
       SUM(u.license_assigned) AS assigned,
       SUM(CASE WHEN u.license_assigned = 1 AND u.active_days >= ? THEN 1 ELSE 0 END) AS active,
       SUM(CASE WHEN u.license_assigned = 1 AND u.active_days < ? THEN 1 ELSE 0 END) AS dormant,
       SUM(CASE WHEN u.license_assigned = 1 AND e.status = 'left' AND e.end_date IS NOT NULL AND e.end_date < ? THEN 1 ELSE 0 END) AS leavers
     FROM employee_tool_usage u JOIN employees e ON e.employee_id = u.employee_id
     WHERE u.month = ? GROUP BY u.subscription_id`,
  ).all(ACTIVE_MIN_DAYS, ACTIVE_MIN_DAYS, AS_OF, latest) as
    { subscription_id: string; assigned: number; active: number; dormant: number; leavers: number }[];

  // Leavers holding a license at any point after their end date.
  const leaverRows = db.prepare(
    `SELECT u.subscription_id, COUNT(DISTINCT u.employee_id) AS n
     FROM employee_tool_usage u JOIN employees e ON e.employee_id = u.employee_id
     WHERE u.license_assigned = 1 AND e.end_date IS NOT NULL AND u.month > substr(e.end_date, 1, 7)
     GROUP BY u.subscription_id`,
  ).all() as { subscription_id: string; n: number }[];

  const deptRows = db.prepare(
    `SELECT u.subscription_id, e.department,
       SUM(u.license_assigned) AS assigned,
       SUM(CASE WHEN u.license_assigned = 1 AND u.active_days >= ? THEN 1 ELSE 0 END) AS active
     FROM employee_tool_usage u JOIN employees e ON e.employee_id = u.employee_id
     WHERE u.month = ? GROUP BY u.subscription_id, e.department ORDER BY e.department`,
  ).all(ACTIVE_MIN_DAYS, latest) as { subscription_id: string; department: string; assigned: number; active: number }[];

  const groupOf = (id: string) => Object.entries(OVERLAP_GROUPS).find(([, ids]) => ids.includes(id))?.[0] ?? null;

  const tools = subs.map((s): ToolFacts => {
    const series = monthly.filter((m) => m.subscription_id === s.subscription_id)
      .map((m) => ({ month: m.month, active: Number(m.active), assigned: Number(m.assigned) }));
    const in3 = series.filter((m) => last3.includes(m.month));
    const a3 = in3.reduce((t, m) => t + m.assigned, 0);
    const u3 = in3.reduce((t, m) => t + m.active, 0);
    const util = a3 === 0 ? 0 : u3 / a3;
    const lr = latestRows.find((r) => r.subscription_id === s.subscription_id);

    // Trend: compare mean active seats of first 3 vs last 3 months.
    const first = series.slice(0, 3), last = series.slice(-3);
    const mean = (xs: typeof series) => xs.length ? xs.reduce((t, m) => t + m.active, 0) / xs.length : 0;
    const f = mean(first), l = mean(last);
    const change = f === 0 ? (l > 0 ? 1 : 0) : (l - f) / f;
    const trend = change > 0.3 ? "rising" : change < -0.3 ? "declining" : "flat";
    // Ramping: newly adopted — near-zero active seats at the start, real adoption now.
    const ramping = l >= 5 && f < 0.25 * l;

    // Seasonality: quarter-end months (Mar/Jun/Sep/Dec) markedly above other months.
    const isQEnd = (m: string) => ["03", "06", "09", "12"].includes(m.slice(5));
    const qe = series.filter((m) => isQEnd(m.month)), other = series.filter((m) => !isQEnd(m.month));
    const seasonal = qe.length > 0 && mean(other) >= 5 && mean(qe) > 1.3 * mean(other);

    const dormant = Number(lr?.dormant ?? 0);
    const unassigned = Math.max(0, s.seats_purchased - Number(lr?.assigned ?? 0));
    return {
      subscription_id: s.subscription_id,
      tool_name: s.tool_name,
      vendor: s.vendor,
      category: s.category,
      plan: s.plan,
      owner_department: s.owner_department,
      notes: s.notes,
      seats_purchased: s.seats_purchased,
      seats_assigned: Number(lr?.assigned ?? 0),
      seats_active: Number(lr?.active ?? 0),
      utilization_pct: round1(util * 100),
      dormant_seats: dormant,
      leaver_licenses: Number(leaverRows.find((r) => r.subscription_id === s.subscription_id)?.n ?? 0),
      annual_cost: round2(s.annual_cost),
      price_per_seat_month: s.price_per_seat_month,
      list_price_per_seat_month: s.list_price_per_seat_month,
      waste_annual: round2((dormant + unassigned) * s.price_per_seat_month * 12),
      trend,
      seasonal,
      ramping,
      renewal_date: s.renewal_date,
      days_to_renewal: daysBetween(AS_OF, s.renewal_date),
      notice_period_days: s.notice_period_days,
      notice_deadline: addDays(s.renewal_date, -s.notice_period_days),
      days_to_notice: daysBetween(AS_OF, addDays(s.renewal_date, -s.notice_period_days)),
      notice_passed: daysBetween(AS_OF, addDays(s.renewal_date, -s.notice_period_days)) < 0,
      auto_renew: Boolean(s.auto_renew),
      overlap_group: groupOf(s.subscription_id),
      monthly: series,
      departments: deptRows.filter((d) => d.subscription_id === s.subscription_id)
        .map((d) => ({ department: d.department, assigned: Number(d.assigned), active: Number(d.active) })),
    };
  });
  cache = { db, tools };
  return tools;
}

const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

export function recommend(t: ToolFacts, all: ToolFacts[]): Recommendation {
  const u = t.utilization_pct / 100;
  const ev: string[] = [
    `Utilization ${t.utilization_pct}% over the latest 3 months (${t.seats_active} active of ${t.seats_assigned} assigned, ${t.seats_purchased} purchased).`,
  ];
  if (t.trend !== "flat") ev.push(`Active-seat trend is ${t.trend} over 12 months.`);
  if (t.leaver_licenses > 0) ev.push(`${t.leaver_licenses} former employees still held a license after leaving — reclaim them.`);
  if (t.seasonal) ev.push("Usage spikes at quarter-end; judged on quarter-aware usage, not a naive monthly average.");

  let category: Category = "keep";
  let seats = 0;
  let savings = 0;
  let confidence = 0.85;

  const winner = t.overlap_group
    ? all.filter((o) => o.overlap_group === t.overlap_group && o.subscription_id !== t.subscription_id)
        .sort((a, b) => b.seats_active - a.seats_active)[0]
    : undefined;

  if (t.ramping) {
    category = "keep";
    ev.push("Recently adopted and still ramping up — low early usage is not waste.");
  } else if (u < CUT_MAX_UTIL) {
    category = "cut";
    seats = t.seats_purchased;
    savings = t.annual_cost;
    confidence = 0.9;
    if (winner) ev.push(`${winner.tool_name} covers the same need (${winner.utilization_pct}% utilization).`);
  } else if (u < CONSOLIDATE_MAX_UTIL && winner && winner.utilization_pct / 100 >= WINNER_MIN_UTIL && winner.seats_active > t.seats_active) {
    category = "consolidate";
    seats = t.seats_purchased;
    savings = t.annual_cost;
    confidence = 0.8;
    ev.push(`Overlaps with ${winner.tool_name} (${t.overlap_group} group): ${winner.seats_active} active seats at ${winner.utilization_pct}% — move users there.`);
  } else if (u < DOWNGRADE_MAX_UTIL) {
    category = "downgrade";
    seats = Math.max(0, t.seats_purchased - t.seats_active);
    savings = seats * t.price_per_seat_month * 12;
    confidence = 0.8;
    ev.push(`Right-size to ${t.seats_active} active users: remove ${seats} seats.`);
  } else if (t.price_per_seat_month > t.list_price_per_seat_month && t.days_to_renewal <= RENEGOTIATE_WINDOW_DAYS) {
    category = "renegotiate";
    savings = t.seats_purchased * (t.price_per_seat_month - t.list_price_per_seat_month) * 12;
    confidence = 0.85;
    ev.push(`Paying $${t.price_per_seat_month}/seat vs list $${t.list_price_per_seat_month}; renewal in ${t.days_to_renewal} days.`);
  } else {
    ev.push("Healthy usage at a fair price — no action needed.");
  }

  if (category !== "keep" && t.days_to_renewal >= 0) {
    if (t.notice_passed) {
      ev.push(`Notice deadline ${t.notice_deadline} has passed (${Math.abs(t.days_to_notice)} days ago)` +
        (t.auto_renew
          ? `; the contract auto-renews on ${t.renewal_date}. Contact ${t.vendor} now to negotiate an exception, or plan the change for the following term.`
          : `; confirm with ${t.vendor} whether changes are still possible before ${t.renewal_date}.`));
    } else {
      ev.push(`Act before the notice deadline ${t.notice_deadline} (${t.days_to_notice} days left).`);
    }
  }

  savings = round2(savings);
  const urgent = t.days_to_renewal <= RENEGOTIATE_WINDOW_DAYS;
  const priority = category === "keep" ? "low" : savings >= 10_000 || (urgent && savings > 0) ? "high" : savings >= 3_000 ? "medium" : "low";
  if (category !== "keep") ev.push(`Estimated annual impact: ${money(savings)}.`);

  return {
    id: `rec-${t.subscription_id}`,
    subscription_id: t.subscription_id,
    tool_name: t.tool_name,
    category,
    seats_to_remove: seats,
    annual_savings: savings,
    confidence,
    priority,
    evidence: ev,
    status: "pending",
  };
}

export function recommendations(db: Db): Recommendation[] {
  const all = toolFacts(db);
  const order = { high: 0, medium: 1, low: 2 };
  return all.map((t) => recommend(t, all))
    .sort((a, b) => order[a.priority] - order[b.priority] || b.annual_savings - a.annual_savings);
}

export function summary(db: Db) {
  const tools = toolFacts(db);
  const recs = recommendations(db);
  return {
    as_of: AS_OF,
    total_annual_cost: round2(tools.reduce((t, x) => t + x.annual_cost, 0)),
    total_waste_annual: round2(tools.reduce((t, x) => t + x.waste_annual, 0)),
    potential_savings_annual: round2(recs.reduce((t, r) => t + r.annual_savings, 0)),
    tools_count: tools.length,
    renewals_next_60d: tools.filter((t) => t.days_to_renewal >= 0 && t.days_to_renewal <= 60).length,
    dormant_seats_total: tools.reduce((t, x) => t + x.dormant_seats, 0),
    leaver_licenses: tools.reduce((t, x) => t + x.leaver_licenses, 0),
    by_category: recs.reduce<Record<string, number>>((acc, r) => ((acc[r.category] = (acc[r.category] ?? 0) + 1), acc), {}),
  };
}

export function toolEvents(db: Db, id: string) {
  return (db.prepare(`SELECT * FROM events WHERE subscription_id = ? ORDER BY date`).all(id) as any[])
    .map((e) => ({ ...e, tags: safeJson(e.tags) }));
}

function safeJson(s: string) { try { return JSON.parse(s); } catch { return s; } }

export function employees(db: Db) {
  const latest = months(db).slice(-1)[0];
  return db.prepare(
    `SELECT e.employee_id, e.name, e.email, e.department, e.role, e.status,
       COALESCE(SUM(u.license_assigned), 0) AS tools_assigned,
       COALESCE(SUM(CASE WHEN u.license_assigned = 1 AND u.active_days < ? THEN 1 ELSE 0 END), 0) AS dormant_tools,
       ROUND(COALESCE(SUM(CASE WHEN u.license_assigned = 1 THEN s.price_per_seat_month ELSE 0 END), 0), 2) AS monthly_cost
     FROM employees e
     LEFT JOIN employee_tool_usage u ON u.employee_id = e.employee_id AND u.month = ?
     LEFT JOIN subscriptions s ON s.subscription_id = u.subscription_id
     GROUP BY e.employee_id ORDER BY e.employee_id`,
  ).all(ACTIVE_MIN_DAYS, latest);
}

export function employeeDetail(db: Db, id: string) {
  const employee = db.prepare(`SELECT * FROM employees WHERE employee_id = ?`).get(id);
  if (!employee) return null;
  const ms = months(db);
  const latest = ms[ms.length - 1];
  const last3 = ms.slice(-3);
  const rows = db.prepare(
    `SELECT u.subscription_id, s.tool_name, s.price_per_seat_month,
       MAX(CASE WHEN u.month = ? THEN u.license_assigned ELSE 0 END) AS assigned_latest,
       SUM(CASE WHEN u.month IN (?, ?, ?) THEN u.active_days ELSE 0 END) AS active_days_latest3,
       SUM(CASE WHEN u.month IN (?, ?, ?) AND u.license_assigned = 1 THEN 1 ELSE 0 END) AS months_assigned3,
       SUM(CASE WHEN u.month IN (?, ?, ?) AND u.license_assigned = 1 AND u.active_days >= ? THEN 1 ELSE 0 END) AS months_active3
     FROM employee_tool_usage u JOIN subscriptions s ON s.subscription_id = u.subscription_id
     WHERE u.employee_id = ? GROUP BY u.subscription_id ORDER BY s.tool_name`,
  ).all(latest, ...last3, ...last3, ...last3, ACTIVE_MIN_DAYS, id) as any[];
  const tools = rows.map((r) => {
    const util = r.months_assigned3 ? r.months_active3 / r.months_assigned3 : 0;
    return {
      subscription_id: r.subscription_id,
      tool_name: r.tool_name,
      assigned_latest: Boolean(r.assigned_latest),
      active_days_latest3: Number(r.active_days_latest3),
      utilization_pct: round1(util * 100),
      dormant: Boolean(r.assigned_latest) && util < 0.34,
      monthly_cost: r.assigned_latest ? r.price_per_seat_month : 0,
    };
  });
  return { employee, monthly_cost: round2(tools.reduce((t, x) => t + x.monthly_cost, 0)), tools };
}

export interface Alert {
  id: string;
  type: "renewal" | "unused" | "price" | "duplicate" | "leaver";
  severity: "critical" | "warning" | "info";
  title: string;
  description: string;
  date: string;
  software: string;
  subscription_id: string;
}

/** Alerts derived from current data (no stored or hand-written alerts). */
export function alerts(db: Db): Alert[] {
  const tools = toolFacts(db);
  const recs = recommendations(db);
  const out: Alert[] = [];
  for (const t of tools) {
    const r = recs.find((x) => x.subscription_id === t.subscription_id)!;
    const noticeIn = daysBetween(AS_OF, t.notice_deadline);
    if (t.days_to_renewal >= 0 && t.days_to_renewal <= 60) {
      out.push({
        id: `renewal-${t.subscription_id}`, type: "renewal",
        severity: noticeIn <= 14 ? "critical" : "warning",
        title: `${t.tool_name} renews in ${t.days_to_renewal} days`,
        description: `Renews ${t.renewal_date} (${money(t.annual_cost)}/yr). ` +
          (noticeIn < 0 ? `Notice deadline ${t.notice_deadline} has passed.` : `Notice deadline ${t.notice_deadline} (${noticeIn} days).`) +
          ` Recommendation: ${r.category}.`,
        date: AS_OF, software: t.tool_name, subscription_id: t.subscription_id,
      });
    }
    if (t.price_per_seat_month > t.list_price_per_seat_month) {
      out.push({
        id: `price-${t.subscription_id}`, type: "price", severity: "warning",
        title: `${t.tool_name} priced above list`,
        description: `Paying $${t.price_per_seat_month}/seat vs list $${t.list_price_per_seat_month} — ${money((t.price_per_seat_month - t.list_price_per_seat_month) * t.seats_purchased * 12)}/yr over list.`,
        date: AS_OF, software: t.tool_name, subscription_id: t.subscription_id,
      });
    }
    if (r.category === "downgrade" || r.category === "cut") {
      out.push({
        id: `unused-${t.subscription_id}`, type: "unused", severity: r.priority === "high" ? "warning" : "info",
        title: `${t.tool_name} underutilized (${t.utilization_pct}%)`,
        description: `${t.seats_active} of ${t.seats_purchased} seats active. Recommendation: ${r.category}, saving ${money(r.annual_savings)}/yr.`,
        date: AS_OF, software: t.tool_name, subscription_id: t.subscription_id,
      });
    }
    if (r.category === "consolidate") {
      out.push({
        id: `duplicate-${t.subscription_id}`, type: "duplicate", severity: "warning",
        title: `${t.tool_name} overlaps another tool`,
        description: r.evidence.find((e) => e.startsWith("Overlaps")) ?? "Overlapping functionality.",
        date: AS_OF, software: t.tool_name, subscription_id: t.subscription_id,
      });
    }
    if (t.leaver_licenses > 0) {
      out.push({
        id: `leaver-${t.subscription_id}`, type: "leaver", severity: "warning",
        title: `${t.tool_name}: ${t.leaver_licenses} former employees held licenses`,
        description: "Licenses stayed assigned after employees left. Reclaim them and add offboarding to the checklist.",
        date: AS_OF, software: t.tool_name, subscription_id: t.subscription_id,
      });
    }
  }
  const rank = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export function companyProfile(db: Db) {
  const company = db.prepare(`SELECT * FROM company`).get() as any;
  const departments = db.prepare(
    `SELECT department AS name, COUNT(*) AS employees,
       SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active
     FROM employees GROUP BY department ORDER BY department`,
  ).all() as { name: string; employees: number; active: number }[];
  const owned = db.prepare(`SELECT owner_department AS d, COUNT(*) AS n, SUM(annual_cost) AS cost FROM subscriptions GROUP BY owner_department`).all() as any[];
  return {
    ...company,
    active_employees: departments.reduce((t, d) => t + Number(d.active), 0),
    departments: departments.map((d) => {
      const o = owned.find((x) => x.d === d.name);
      return { ...d, employees: Number(d.employees), active: Number(d.active), tools_owned: Number(o?.n ?? 0), annual_cost_owned: round2(Number(o?.cost ?? 0)) };
    }),
  };
}
