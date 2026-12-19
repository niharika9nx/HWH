import { mulberry32 } from "./rng.js";
import type {
  CompanyConfig, ArchetypesConfig, ToolDef, Employee, UsageRow,
} from "./types.js";
import { generateEvents } from "./events.js";
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

// ---------------------------------------------------------------------------
// Paths & constants
// ---------------------------------------------------------------------------
const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_GEN_ROOT = path.resolve(SRC_DIR, "..");
const OUT_DIR = path.join(DATA_GEN_ROOT, "out");
const CONFIG_DIR = path.join(DATA_GEN_ROOT, "config");

// Snapshot window: 12 months, Dec 2025 to Nov 2026. "Today" is 2026-12-19.
const FIRST_MONTH = "2025-12";
const LAST_MONTH = "2026-11";
const TODAY = "2026-12-19";

const EMPLOYEE_TOTAL = 150;
const LEAVER_COUNT = 15; // ~10% churn

// Planted waste (trap 1): leavers keep licenses on these tools after leaving.
const WASTE_TOOLS = ["slack", "notion", "dropbox"];

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------
function ymd(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function parseYmd(s: string): { y: number; m: number; d: number } {
  const [y, m, d] = s.split("-").map(Number);
  return { y: y!, m: m!, d: d! };
}
function monthKey(y: number, m: number): string {
  return `${y}-${String(m).padStart(2, "0")}`;
}
function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate(); // m is 1-based
}
function firstDayOfMonth(y: number, m: number): string {
  return ymd(y, m, 1);
}
function lastDayOfMonth(y: number, m: number): string {
  return ymd(y, m, daysInMonth(y, m));
}
function weekDay(y: number, m: number, d: number): number {
  return new Date(y, m - 1, d).getDay(); // 0 = Sunday
}
function workingDaysInMonth(y: number, m: number): number {
  let n = 0;
  for (let d = 1; d <= daysInMonth(y, m); d++) {
    const wd = weekDay(y, m, d);
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
}
function addMonths(y: number, m: number, n: number): { y: number; m: number } {
  let total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = ((total % 12) + 12) % 12 + 1;
  return { y: ny, m: nm };
}
function monthIterator(from: string, to: string): string[] {
  const out: string[] = [];
  const { y: fy, m: fm } = parseYmd(from + "-01");
  const { y: ty, m: tm } = parseYmd(to + "-01");
  let cy = fy, cm = fm;
  while (cy < ty || (cy === ty && cm <= tm)) {
    out.push(monthKey(cy, cm));
    const nxt = addMonths(cy, cm, 1);
    cy = nxt.y;
    cm = nxt.m;
  }
  return out;
}

const MONTHS = monthIterator(FIRST_MONTH, LAST_MONTH);
const WORKING_DAYS: Record<string, number> = {};
for (const mk of MONTHS) {
  const { y, m } = parseYmd(mk + "-01");
  WORKING_DAYS[mk] = workingDaysInMonth(y, m);
}

// ---------------------------------------------------------------------------
// Config loading
// ---------------------------------------------------------------------------
function readJson<T>(rel: string): T {
  return JSON.parse(readFileSync(path.join(CONFIG_DIR, rel), "utf8")) as T;
}

// ---------------------------------------------------------------------------
// Name / employee generation
// ---------------------------------------------------------------------------
const FIRST_NAMES = [
  "Alex","Jordan","Taylor","Casey","Riley","Morgan","Quinn","Avery","Jamie","Drew",
  "Sam","Peyton","Reese","Blake","Hayden","Cameron","Jessie","Lane","Parker","Skylar",
  "Dana","Ellis","Finley","Glen","Harper","Indie","Jules","Kai","Logan","Remi",
];
const LAST_NAMES = [
  "Alvarez","Bennett","Chow","Delgado","Escobar","Fuentes","Gomez","Hernandez","Ibarra","Jensen",
  "Kim","Lee","Martinez","Nguyen","Olson","Patel","Quintero","Ramirez","Singh","Tan",
  "Walker","Zhao","Abbott","Baker","Clark","Davis","Evans","Foster","Gray","Hill",
];
const ROLES: Record<string, string[]> = {
  engineering: ["Software Engineer","Senior Engineer","Engineering Manager","DevOps Engineer","QA Engineer","Data Engineer"],
  sales: ["Account Executive","Sales Representative","Sales Manager","SDR","Account Manager"],
  marketing: ["Marketing Manager","Content Designer","Product Marketing Manager","Growth Marketer","Brand Designer"],
  design: ["Product Designer","Senior Designer","Design Manager","UX Researcher","Visual Designer"],
  operations: ["Operations Manager","HR Business Partner","IT Support","Office Manager","Procurement Lead"],
  customer_success: ["Customer Success Manager","CSM","Support Specialist","Implementation Manager","Onboarding Specialist"],
  finance: ["Finance Manager","Accountant","FP&A Analyst","Bookkeeper","Payroll Specialist"],
};

function generateEmployees(prng: ReturnType<typeof mulberry32>, depts: { id: string; name: string; weight: number }[]): Employee[] {
  const employees: Employee[] = [];

  // Assign employees to departments by weight.
  const deptAssignments: string[] = [];
  let idx = 0;
  for (const d of depts) {
    for (let w = 0; w < d.weight; w++) deptAssignments[idx++] = d.id;
  }

  // Pick leavers deterministically (~10%).
  const leftIndices = new Set<number>();
  let picked = 0;
  let n = 0;
  while (picked < LEAVER_COUNT && n < EMPLOYEE_TOTAL) {
    if (prng.bool(0.15)) { leftIndices.add(n); picked++; }
    n++;
  }
  n = 0;
  while (picked < LEAVER_COUNT && n < EMPLOYEE_TOTAL) {
    if (!leftIndices.has(n)) { leftIndices.add(n); picked++; }
    n++;
  }

  const usedEmails = new Set<string>();
  for (n = 0; n < EMPLOYEE_TOTAL; n++) {
    const deptId = deptAssignments[n];
    const dept = depts.find((d) => d.id === deptId)!;
    const first = prng.pick(FIRST_NAMES);
    const last = prng.pick(LAST_NAMES);
    const emailBase = `${first.toLowerCase()}.${last.toLowerCase()}`.replace(/[^a-z0-9]+/g, ".");
    let email = `${emailBase}@northwind.com`;
    if (usedEmails.has(email)) {
      let k = 2;
      while (usedEmails.has(`${emailBase}${k}@northwind.com`)) k++;
      email = `${emailBase}${k}@northwind.com`;
    }
    usedEmails.add(email);

    const isLeft = leftIndices.has(n);
    const role = prng.pick(ROLES[deptId]);

    let start: string;
    if (prng.bool(0.7)) {
      const { y, m } = addMonths(2024, 1, prng.randInt(23));
      start = ymd(y, m, prng.range(1, 28));
    } else {
      start = ymd(2026, prng.range(1, 8), prng.range(1, 28));
    }

    let end: string | null = null;
    if (isLeft) {
      const endMonth = prng.range(2, 10);
      const endDay = prng.range(1, 28);
      end = ymd(2026, endMonth, endDay);
      if (end <= start) {
        const sParts = parseYmd(start);
        const plus = addMonths(sParts.y, sParts.m, prng.range(2, 4));
        end = ymd(plus.y, plus.m, Math.min(Number(start.slice(8, 10)), 28));
      }
    }

    employees.push({
      employee_id: `E${String(n + 1).padStart(4, "0")}`,
      name: `${first} ${last}`,
      email,
      department: dept.name,
      role,
      status: isLeft ? "left" : "active",
      start_date: start,
      end_date: end,
    });
  }
  return employees;
}

// ---------------------------------------------------------------------------
// Subscription rows
// ---------------------------------------------------------------------------
function buildSubscriptions(tools: ToolDef[]) {
  return tools.map((t) => ({
    subscription_id: t.id,
    vendor: t.vendor,
    tool_name: t.tool_name,
    category: t.category,
    plan: t.plan,
    price_per_seat_month: t.price_per_seat_month,
    list_price_per_seat_month: t.list_price_per_seat_month,
    seats_purchased: t.seats_purchased,
    annual_cost: t.seats_purchased * t.price_per_seat_month * 12,
    billing_cycle: t.billing_cycle,
    contract_start: t.contract_start,
    renewal_date: t.renewal_date,
    notice_period_days: t.notice_period_days,
    auto_renew: t.auto_renew,
    owner_department: t.owner_department,
    notes: t.notes,
  }));
}

// ---------------------------------------------------------------------------
// Usage generation
// ---------------------------------------------------------------------------
function trendMultiplier(tool: ToolDef, monthIdx: number): number {
  const trend = tool.trend ?? "flat";
  const last = MONTHS.length - 1;
  if (trend === "flat") return 1.0;
  if (trend === "declining") {
    const endFactor = (tool.pUtil ?? 0.5) < 0.2 ? 0.15 : 0.7;
    return 1.0 - (monthIdx / last) * (1.0 - endFactor);
  }
  if (trend === "ramping") {
    let startIdx = 0;
    if (tool.adoption_month) {
      const { y, m } = parseYmd(tool.adoption_month + "-01");
      startIdx = MONTHS.indexOf(monthKey(y, m));
      if (startIdx < 0) startIdx = 0;
    }
    if (monthIdx < startIdx) return 0.0;
    const rampLast = Math.max(1, last - startIdx);
    return 0.25 + (0.75 * (monthIdx - startIdx)) / rampLast;
  }
  return 1.0;
}

function seasonalityMultiplier(tool: ToolDef, y: number, m: number): number {
  if (tool.seasonality !== "quarter_end") return 1.0;
  const quarterEnd = m === 12 || m === 3 || m === 6 || m === 9;
  return quarterEnd ? 1.4 : 0.85;
}

function employedThisMonth(e: Employee, y: number, m: number): boolean {
  if (e.start_date > lastDayOfMonth(y, m)) return false;
  if (e.end_date !== null && e.end_date < firstDayOfMonth(y, m)) return false;
  return true;
}

function generateUsage(
  prng: ReturnType<typeof mulberry32>,
  employees: Employee[],
  tools: ToolDef[],
  deptNameToId: Record<string, string>,
): { rows: UsageRow[]; assignedSeats: Record<string, Record<string, number>> } {
  const assignedSeats: Record<string, Record<string, number>> = {};
  const rows: UsageRow[] = [];
  const deptKey = (d: string) => d.toLowerCase().replace(/ /g, "_");

  // assignments[toolId][monthIdx] = Set<employeeIndex> assigned
  const assignments: Record<string, Array<Set<number>>> = {};
  for (const t of tools) {
    assignments[t.id] = [];
    for (let mi = 0; mi < MONTHS.length; mi++) assignments[t.id].push(new Set());
  }

  // lastAssigned[empId][toolId] = last month index assigned (<= end for leavers)
  const lastAssigned = new Map<string, Map<string, number>>();

  for (const t of tools) {
    const aff = t.affinity;
    for (let mi = 0; mi < MONTHS.length; mi++) {
      const mk = MONTHS[mi];
      const { y, m } = parseYmd(mk + "-01");
      const cand: number[] = [];
      for (let ei = 0; ei < employees.length; ei++) {
        const e = employees[ei];
        if (!employedThisMonth(e, y, m)) continue;
        const a = aff[deptKey(e.department)];
        if (!a) continue;
        if (prng.next() < a.license_prob) cand.push(ei);
      }
      // Cap at seats_purchased (deterministic subset via prng shuffle).
      if (cand.length > t.seats_purchased) {
        for (let k = cand.length - 1; k > 0; k--) {
          const j = prng.randInt(k + 1);
          [cand[k], cand[j]] = [cand[j], cand[k]];
        }
        cand.length = t.seats_purchased;
      }
      const set = assignments[t.id][mi];
      for (const ei of cand) {
        set.add(ei);
        if (!lastAssigned.has(employees[ei].employee_id)) lastAssigned.set(employees[ei].employee_id, new Map());
        lastAssigned.get(employees[ei].employee_id)!.set(t.id, mi);
      }
    }
  }

  // Planted waste (trap 1): leavers keep license 1-2 months after end_date.
  // wasteKeys: set of `${empId}|${toolId}|{month}` that should emit a waste row.
  const wasteKeys = new Set<string>();
  for (const toolId of WASTE_TOOLS) {
    const leavers = employees.filter((e) => e.status === "left");
    const eligible = leavers.filter((e) => {
      const m = lastAssigned.get(e.employee_id);
      return Boolean(m && m.has(toolId));
    });
    if (eligible.length === 0) continue;
    const take = prng.range(2, Math.min(4, eligible.length));
    const chosen: Employee[] = [];
    const remaining = eligible.slice();
    for (let w = 0; w < take; w++) {
      const pickIdx = prng.randInt(remaining.length);
      const picked = remaining.splice(pickIdx, 1)[0];
      if (picked) chosen.push(picked);
    }
    for (const e of chosen) {
      // compute endMi from end_date
      const endDate = e.end_date;
      if (!endDate) continue;
      const { y: ey, m: em } = parseYmd(endDate);
      const endMi2 = MONTHS.indexOf(monthKey(ey, em));
      const lastMi = lastAssigned.get(e.employee_id)!.get(toolId);
      if (lastMi === undefined) continue;
      if (lastMi > endMi2) continue; // assigned after leaving? shouldn't happen
      const until = Math.min(endMi2 + prng.range(1, 2), MONTHS.length - 1);
      for (let mi = endMi2 + 1; mi <= until; mi++) {
        wasteKeys.add(`${e.employee_id}|${toolId}|${MONTHS[mi]}`);
      }
    }
  }

  // Build rows
  for (const t of tools) {
    const aff = t.affinity;
    for (let mi = 0; mi < MONTHS.length; mi++) {
      const mk = MONTHS[mi];
      const { y, m } = parseYmd(mk + "-01");
      const wd = WORKING_DAYS[mk];
      const tMult = trendMultiplier(t, mi);
      const sMult = seasonalityMultiplier(t, y, m);

      const assignedEmps: number[] = [];
      const set = assignments[t.id][mi];
      for (let ei = 0; ei < employees.length; ei++) {
        if (set.has(ei)) assignedEmps.push(ei);
      }
      assignedSeats[t.id] = assignedSeats[t.id] || {};
      assignedSeats[t.id][mk] = assignedEmps.length;

      for (const ei of assignedEmps) {
        const e = employees[ei];
        const employed = employedThisMonth(e, y, m);

        // Waste row: leaver not employed but keeping license.
        if (!employed) {
          if (wasteKeys.has(`${e.employee_id}|${t.id}|${mk}`)) {
            rows.push({
              employee_id: e.employee_id,
              subscription_id: t.id,
              month: mk,
              license_assigned: 1,
              active_days: 0,
              logins: 0,
              last_active_date: null,
            });
          }
          continue;
        }

        // Active month: compute utilisation from the tool baseline.
        const pUtil = Math.max(0, Math.min(1, (t.pUtil ?? 0.5) * tMult * sMult));
        const activelyUsed = prng.next() < pUtil;

        let active_days: number;
        if (activelyUsed) {
          const intensity = prng.next() * (t.intensity_max! - t.intensity_min!) + t.intensity_min!;
          active_days = Math.round(wd * intensity);
          if (active_days < 1) active_days = 1;
          if (active_days > wd) active_days = wd;
        } else {
          active_days = prng.bool(0.5) ? 0 : 1;
        }

        const logins = active_days === 0 ? 0 : active_days + prng.range(0, 2);
        let last_active_date: string | null = null;
        if (active_days > 0) {
          let lo = 1, hi = daysInMonth(y, m);
          if (e.start_date.slice(0, 7) === mk) lo = Math.max(lo, Number(e.start_date.slice(8, 10)));
          if (e.end_date && e.end_date.slice(0, 7) === mk) hi = Math.min(hi, Number(e.end_date.slice(8, 10)));
          if (hi < lo) hi = lo;
          last_active_date = ymd(y, m, prng.range(lo, hi));
        }

        rows.push({
          employee_id: e.employee_id,
          subscription_id: t.id,
          month: mk,
          license_assigned: 1,
          active_days,
          logins,
          last_active_date,
        });
      }
    }
  }

  // Trap 1 emission: leavers keep a license 1-2 months after end_date (zero activity).
  {
    const assignedCount = new Map<string, number>();
    for (const r of rows) {
      if (r.license_assigned === 1) {
        const k = `${r.subscription_id}|${r.month}`;
        assignedCount.set(k, (assignedCount.get(k) || 0) + 1);
      }
    }
    const toolByIdW = new Map(tools.map((t) => [t.id, t]));
    for (const key of [...wasteKeys].sort()) {
      const [empId, toolId, mk] = key.split("|");
      const ck = `${toolId}|${mk}`;
      const cnt = assignedCount.get(ck) || 0;
      if (cnt >= toolByIdW.get(toolId)!.seats_purchased) continue;
      rows.push({ employee_id: empId, subscription_id: toolId, month: mk, license_assigned: 1, active_days: 0, logins: 0, last_active_date: null });
      assignedCount.set(ck, cnt + 1);
    }
  }

  // Shadow-IT: a few employees use a tool without a license (license_assigned=0).
  for (const t of tools.slice(0, 6)) {
    const n = prng.range(0, 1);
    for (let k = 0; k < n; k++) {
      const e = prng.pick(employees);
      const mi = prng.range(0, MONTHS.length - 1);
      const mk = MONTHS[mi];
      const { y, m } = parseYmd(mk + "-01");
      if (!employedThisMonth(e, y, m)) continue;
      // not already assigned
      if (assignments[t.id][mi].has(employees.indexOf(e))) continue;
      const wd = WORKING_DAYS[mk];
      const active_days = prng.range(1, Math.max(1, Math.round(wd * 0.3)));
      rows.push({
        employee_id: e.employee_id,
        subscription_id: t.id,
        month: mk,
        license_assigned: 0,
        active_days,
        logins: active_days + prng.range(0, 1),
        last_active_date: ymd(y, m, prng.range(1, daysInMonth(y, m))),
      });
    }
  }

  return { rows, assignedSeats };
}

// ---------------------------------------------------------------------------
// Answer key
// ---------------------------------------------------------------------------
function buildAnswerKey(
  tools: ToolDef[],
  subscriptions: ReturnType<typeof buildSubscriptions>,
  rows: UsageRow[],
  assignedSeats: Record<string, Record<string, number>>,
): Array<Record<string, unknown>> {
  const latestMonth = LAST_MONTH;
  const latest3 = MONTHS.slice(-3);

  const bySubMonth = new Map<string, Map<string, UsageRow[]>>();
  for (const r of rows) {
    let m = bySubMonth.get(r.subscription_id);
    if (!m) { m = new Map(); bySubMonth.set(r.subscription_id, m); }
    let arr = m.get(r.month);
    if (!arr) { arr = []; m.set(r.month, arr); }
    arr.push(r);
  }

  const trapsByTool: Record<string, number[]> = {
    slack: [1], notion: [1], dropbox: [1],
    quickbooks: [3], clickup: [2], zoom: [4], evernote: [5],
    okta: [6], servicenow: [6], datadog: [6], workday: [6],
  };

  return tools.map((t) => {
    const subMap = bySubMonth.get(t.id) || new Map();
    const latestRows = subMap.get(latestMonth) || [];
    const assignedLatest = latestRows.filter((r) => r.license_assigned === 1);
    const activelyUsedLatest = latestRows.filter((r) => r.license_assigned === 1 && r.active_days >= 2);
    const dormantLatest = latestRows.filter((r) => r.license_assigned === 1 && r.active_days <= 1);
    const utilisationLatest = assignedLatest.length === 0 ? 0 : activelyUsedLatest.length / assignedLatest.length;

    let used3 = 0, assigned3 = 0;
    for (const mk of latest3) {
      const r3 = subMap.get(mk) || [];
      assigned3 += r3.filter((r) => r.license_assigned === 1).length;
      used3 += r3.filter((r) => r.license_assigned === 1 && r.active_days >= 2).length;
    }
    const utilisation3 = assigned3 === 0 ? 0 : used3 / assigned3;

    const annualCost = t.seats_purchased * t.price_per_seat_month * 12;
    let expectedCategory = t.archetype;
    let expectedSeatsToRemove = 0;
    let expectedAnnualSavings = 0;
    let rationale = "";
    let traps = (trapsByTool[t.id] || []).slice();

    switch (t.archetype) {
      case "keep": {
        expectedSeatsToRemove = 0;
        expectedAnnualSavings = 0;
        if (t.id === "evernote") {
          expectedCategory = "keep";
          rationale = "Low-cost ($" + t.price_per_seat_month + "/seat), low-utilisation tool; annual savings only ~$" + (t.seats_purchased * t.price_per_seat_month * 12).toLocaleString() + ", too small to justify action — keep / low priority.";
        } else {
          rationale = "High utilisation, stable trend, fair price. No action required.";
        }
        break;
      }
      case "downgrade": {
        expectedSeatsToRemove = Math.max(0, t.seats_purchased - activelyUsedLatest.length);
        expectedAnnualSavings = expectedSeatsToRemove * t.price_per_seat_month * 12;
        rationale = `~${Math.round(utilisationLatest * 100)}% of seats actively used; right-size to active users.`;
        break;
      }
      case "cut": {
        expectedSeatsToRemove = t.seats_purchased;
        expectedAnnualSavings = annualCost;
        if (t.id === "evernote") {
          expectedCategory = "keep";
          expectedAnnualSavings = 0;
          rationale = "Low-cost ($" + t.price_per_seat_month + "/seat), low-utilisation tool; annual savings only ~$" + (t.seats_purchased * t.price_per_seat_month * 12).toLocaleString() + ", too small to justify action — keep / low priority.";
        } else {
          rationale = `Under 15% utilisation, declining, replacement exists (${t.replacement}).`;
        }
        break;
      }
      case "consolidate": {
        expectedSeatsToRemove = t.seats_purchased;
        expectedAnnualSavings = annualCost;
        rationale = `Overlaps with ${t.winner} in the ${t.group} group; ${t.winner} wins.`;
        break;
      }
      case "renegotiate": {
        expectedSeatsToRemove = 0;
        expectedAnnualSavings = Math.max(0, t.seats_purchased * (t.price_per_seat_month - t.list_price_per_seat_month) * 12);
        rationale = "High usage, renewal in <60 days, price above list; negotiate using prior discount evidence.";
        break;
      }
    }

    return {
      subscription_id: t.id,
      expected_category: expectedCategory,
      expected_seats_to_remove: expectedSeatsToRemove,
      expected_annual_savings: expectedAnnualSavings,
      rationale,
      archetype: t.archetype,
      traps,
      utilisation_latest_pct: Math.round(utilisationLatest * 100),
      utilisation_latest3_pct: Math.round(utilisation3 * 100),
      dormant_seats_latest: dormantLatest.length,
      annual_cost: annualCost,
    };
  });
}

// ---------------------------------------------------------------------------
// Writers (deterministic)
// ---------------------------------------------------------------------------
function writeText(file: string, content: string) {
  writeFileSync(file, content, "utf8");
}
function writeJsonPretty(file: string, value: unknown) {
  writeText(file, JSON.stringify(value, null, 2) + "\n");
}
function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
function writeCsv(file: string, headers: string[], rows: unknown[][]) {
  const lines: string[] = [headers.join(",")];
  for (const r of rows) lines.push(r.map(csvEscape).join(","));
  writeText(file, lines.join("\n") + "\n");
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
function main() {
  const args = process.argv.slice(2);
  let seed = 42;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--seed" && args[i + 1] !== undefined) {
      seed = Number(args[i + 1]);
      i++;
    }
  }
  if (!Number.isFinite(seed)) seed = 42;

  const prng = mulberry32(seed);

  const company = readJson<CompanyConfig>("company.json");
  const archCfg = readJson<ArchetypesConfig>("archetypes.json");
  const tools: ToolDef[] = archCfg.tools;

  const employees = generateEmployees(prng, company.departments);
  const subscriptions = buildSubscriptions(tools);
  const { rows, assignedSeats } = generateUsage(prng, employees, tools);
  const events = generateEvents(prng, employees, tools, subscriptions, rows, MONTHS, TODAY);
  const answerKey = buildAnswerKey(tools, subscriptions, rows, assignedSeats);

  mkdirSync(OUT_DIR, { recursive: true });
  writeJsonPretty(`${OUT_DIR}/company.json`, {
    id: company.id,
    name: company.name,
    industry: company.industry,
    size: company.size,
    fiscal_year_start: company.fiscal_year_start,
    departments: company.departments.map((d) => d.name),
  });

  writeCsv(`${OUT_DIR}/employees.csv`, [
    "employee_id","name","email","department","role","status","start_date","end_date",
  ], employees.map((e) => [e.employee_id, e.name, e.email, e.department, e.role, e.status, e.start_date, e.end_date ?? ""]));

  writeCsv(`${OUT_DIR}/subscriptions.csv`, [
    "subscription_id","vendor","tool_name","category","plan","price_per_seat_month","list_price_per_seat_month",
    "seats_purchased","annual_cost","billing_cycle","contract_start","renewal_date","notice_period_days","auto_renew","owner_department","notes",
  ], subscriptions.map((s) => [
    s.subscription_id, s.vendor, s.tool_name, s.category, s.plan, s.price_per_seat_month, s.list_price_per_seat_month,
    s.seats_purchased, s.annual_cost, s.billing_cycle, s.contract_start, s.renewal_date, s.notice_period_days,
    s.auto_renew, s.owner_department, s.notes,
  ]));

  writeCsv(`${OUT_DIR}/usage_monthly.csv`, [
    "employee_id","subscription_id","month","license_assigned","active_days","logins","last_active_date",
  ], rows.map((r) => [r.employee_id, r.subscription_id, r.month, r.license_assigned, r.active_days, r.logins, r.last_active_date ?? ""]));

  const eventsLines = events.map((e) => JSON.stringify(e)).join("\n");
  writeText(`${OUT_DIR}/events.jsonl`, eventsLines + (events.length ? "\n" : ""));

  const publishedKey = answerKey.map((e) => ({
    subscription_id: e.subscription_id,
    expected_category: e.expected_category,
    expected_seats_to_remove: e.expected_seats_to_remove,
    expected_annual_savings: e.expected_annual_savings,
    rationale: e.rationale,
    archetype: e.archetype,
    traps: e.traps,
  }));
  writeJsonPretty(`${OUT_DIR}/answer_key.json`, publishedKey);

  console.log(`Generated dataset (seed=${seed}).`);
  console.log(`  employees.csv     : ${employees.length} rows`);
  console.log(`  subscriptions.csv : ${subscriptions.length} rows`);
  console.log(`  usage_monthly.csv : ${rows.length} rows`);
  console.log(`  events.jsonl      : ${events.length} events`);
  console.log(`  answer_key.json   : ${publishedKey.length} subscriptions`);
}

main();
