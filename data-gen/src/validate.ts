import type { ToolDef } from "./types.js";
import { readFileSync } from "fs";
import { mulberry32 } from "./rng.js";
import path from "path";
import { fileURLToPath } from "url";

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_GEN_ROOT = path.resolve(SRC_DIR, "..");
const OUT_DIR = path.join(DATA_GEN_ROOT, "out");
const CONFIG_DIR = path.join(DATA_GEN_ROOT, "config");
const TODAY = "2026-12-19";

function readJson<T>(rel: string): T {
  return JSON.parse(readFileSync(path.join(CONFIG_DIR, rel), "utf8")) as T;
}
function readCsv(file: string): string[][] {
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n").filter((l) => l.length > 0);
  return lines.map((l) => parseCsvLine(l));
}
function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] === '"') {
      i++;
      let cur = "";
      while (i < line.length) {
        if (line[i] === '"') {
          if (i + 1 < line.length && line[i + 1] === '"') { cur += '"'; i += 2; continue; }
          i++; break;
        }
        cur += line[i++];
      }
      fields.push(cur);
      if (i < line.length && line[i] === ",") i++;
    } else {
      const j = line.indexOf(",", i);
      if (j === -1) { fields.push(line.slice(i)); i = line.length; }
      else { fields.push(line.slice(i, j)); i = j + 1; }
    }
  }
  return fields;
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate();
}
function weekDay(y: number, m: number, d: number): number {
  return new Date(y, m - 1, d).getDay();
}
function workingDaysInMonth(y: number, m: number): number {
  let n = 0;
  for (let d = 1; d <= daysInMonth(y, m); d++) {
    const wd = weekDay(y, m, d);
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
}
function parseYmd(s: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}
function isValidDate(s: string): boolean {
  const p = parseYmd(s);
  if (!p) return false;
  const { y, m, d } = p;
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return false;
  return true;
}
function monthOf(s: string): string | null {
  const p = parseYmd(s);
  if (!p) return null;
  return `${p.y}-${String(p.m).padStart(2, "0")}`;
}

let failures = 0;
function fail(msg: string) {
  console.error("VALIDATION FAIL: " + msg);
  failures++;
}
function check(cond: boolean, msg: string) {
  if (!cond) fail(msg);
}

// Archetype target ranges
const TARGETS: Record<string, { min?: number; max?: number }> = {
  keep: { min: 0.80 },
  downgrade: { min: 0.35, max: 0.45 },
  cut: { max: 0.15 },
  consolidate: { min: 0.20, max: 0.40 },
  renegotiate: { min: 0.80 },
};

function main() {
  const tools: ToolDef[] = readJson<{ tools: ToolDef[] }>("archetypes.json").tools;

  const empRows = readCsv(`${OUT_DIR}/employees.csv`);
  const subRows = readCsv(`${OUT_DIR}/subscriptions.csv`);
  const usageRows = readCsv(`${OUT_DIR}/usage_monthly.csv`);
  const companyText = readFileSync(`${OUT_DIR}/company.json`, "utf8");
  const eventsText = readFileSync(`${OUT_DIR}/events.jsonl`, "utf8");
  const answerKey = JSON.parse(readFileSync(`${OUT_DIR}/answer_key.json`, "utf8"));

  // Header indexes
  const empH = empRows[0];
  const subH = subRows[0];
  const usageH = usageRows[0];
  const col = (h: string[], row: string[], name: string) => row[h.indexOf(name)];

  // ---- employees ----
  const emails = new Set<string>();
  const empById = new Map<string, { id: string; department: string; start_date: string; end_date: string }>();
  for (let r = 1; r < empRows.length; r++) {
    const row = empRows[r];
    const id = col(empH, row, "employee_id");
    const email = col(empH, row, "email");
    const dept = col(empH, row, "department");
    const start = col(empH, row, "start_date");
    const end = col(empH, row, "end_date");
    const status = col(empH, row, "status");
    check(!emails.has(email), `duplicate email ${email}`);
    emails.add(email);
    check(isValidDate(start), `employee ${id} invalid start_date ${start}`);
    if (end) check(isValidDate(end), `employee ${id} invalid end_date ${end}`);
    if (start && end) {
      const ps = parseYmd(start)!, pe = parseYmd(end)!;
      check(pe.y > ps.y || (pe.y === ps.y && (pe.m > ps.m || (pe.m === ps.m && pe.d > ps.d))),
        `employee ${id} end_date before start_date`);
    }
    check(status === "active" || status === "left", `employee ${id} invalid status ${status}`);
    empById.set(id, { id, department: dept, start_date: start, end_date: end });
  }
  check(empRows.length - 1 > 0, "no employees");

  // ---- subscriptions ----
  const subById = new Map<string, any>();
  let futureRenewals = 0;
  let totalRenewals = 0;
  for (let r = 1; r < subRows.length; r++) {
    const row = subRows[r];
    const id = col(subH, row, "subscription_id");
    const vendor = col(subH, row, "vendor");
    const toolName = col(subH, row, "tool_name");
    const category = col(subH, row, "category");
    const price = Number(col(subH, row, "price_per_seat_month"));
    const listPrice = Number(col(subH, row, "list_price_per_seat_month"));
    const seats = Number(col(subH, row, "seats_purchased"));
    const annualCost = Number(col(subH, row, "annual_cost"));
    const contractStart = col(subH, row, "contract_start");
    const renewalDate = col(subH, row, "renewal_date");
    const autoRenew = col(subH, row, "auto_renew");
    check(isValidDate(contractStart), `sub ${id} invalid contract_start`);
    check(isValidDate(renewalDate), `sub ${id} invalid renewal_date`);
    check(Number.isFinite(price) && price >= 0, `sub ${id} invalid price`);
    check(Number.isFinite(seats) && seats >= 0, `sub ${id} invalid seats`);
    check(Math.abs(annualCost - seats * price * 12) < 0.01,
      `sub ${id} annual_cost ${annualCost} != seats*price*12 = ${seats * price * 12}`);
    totalRenewals++;
    if (renewalDate > TODAY) futureRenewals++;
    subById.set(id, { id, vendor, tool_name: toolName, category, price, list_price_per_seat_month: listPrice, seats_purchased: seats, annual_cost: annualCost, renewal_date: renewalDate, auto_renew: autoRenew });
  }
  check(totalRenewals === 0 || futureRenewals / totalRenewals >= 0.90,
    `only ${fmtPct(futureRenewals / totalRenewals)} of renewals are in the future (need >=90%)`);

  // department list from company.json
  const company = JSON.parse(companyText);
  const deptNames = new Set(company.departments);

  // ---- usage ----
  const workingDaysCache: Record<string, number> = {};
  const assignedBySubMonth = new Map<string, Map<string, number>>(); // sub -> month -> assigned count
  const usageBySubMonth = new Map<string, Map<string, any[]>>();
  for (let r = 1; r < usageRows.length; r++) {
    const row = usageRows[r];
    const empId = col(usageH, row, "employee_id");
    const subId = col(usageH, row, "subscription_id");
    const month = col(usageH, row, "month");
    const licenseAssigned = Number(col(usageH, row, "license_assigned"));
    const activeDays = Number(col(usageH, row, "active_days"));
    const logins = Number(col(usageH, row, "logins"));
    const lastActive = col(usageH, row, "last_active_date");

    check(empById.has(empId), `usage row ${r}: unknown employee ${empId}`);
    check(subById.has(subId), `usage row ${r}: unknown subscription ${subId}`);
    check(licenseAssigned === 0 || licenseAssigned === 1, `usage row ${r}: license_assigned not 0/1`);
    check(/^\d{4}-\d{2}$/.test(month), `usage row ${r}: invalid month ${month}`);
    check(isValidDate(month + "-01"), `usage row ${r}: invalid month ${month}`);

    // working days
    if (!workingDaysCache[month]) {
      const [y, m] = month.split("-").map(Number);
      workingDaysCache[month] = workingDaysInMonth(y, m);
    }
    const wd = workingDaysCache[month]!;
    check(activeDays >= 0 && activeDays <= wd,
      `usage row ${r}: active_days ${activeDays} > working days ${wd} in ${month}`);
    check(logins >= activeDays, `usage row ${r}: logins ${logins} < active_days ${activeDays}`);

    // no usage after end_date (trap-1 waste rows: license only, zero activity, are allowed)
    const e = empById.get(empId)!;
    const isWasteRow = licenseAssigned === 1 && activeDays === 0 && logins === 0;
    if (e.end_date && !isWasteRow) {
      const endMi = `${parseYmd(e.end_date)!.y}-${String(parseYmd(e.end_date)!.m).padStart(2,"0")}`;
      check(month <= endMi,
        `usage row ${r}: employee ${empId} used ${subId} in ${month} after end_date ${e.end_date}`);
    }

    check(month >= e.start_date.slice(0, 7),
      `usage row ${r}: employee ${empId} used ${subId} in ${month} before start_date ${e.start_date}`);

    // last_active_date within month if present
    if (lastActive) {
      check(isValidDate(lastActive), `usage row ${r}: invalid last_active_date ${lastActive}`);
      check(monthOf(lastActive) === month, `usage row ${r}: last_active_date ${lastActive} not in month ${month}`);
    }

    // track assigned
    if (licenseAssigned === 1) {
      let m = assignedBySubMonth.get(subId);
      if (!m) { m = new Map(); assignedBySubMonth.set(subId, m); }
      m.set(month, (m.get(month) || 0) + 1);
    }
    let u = usageBySubMonth.get(subId);
    if (!u) { u = new Map(); usageBySubMonth.set(subId, u); }
    let arr = u.get(month);
    if (!arr) { arr = []; u.set(month, arr); }
    arr.push({ empId, activeDays, licenseAssigned });
  }

  // assigned seats <= seats_purchased per tool-month
  for (const [subId, monthMap] of assignedBySubMonth) {
    const sub = subById.get(subId)!;
    for (const [month, cnt] of monthMap) {
      check(cnt <= sub.seats_purchased,
        `sub ${subId}: assigned ${cnt} > seats_purchased ${sub.seats_purchased} in ${month}`);
    }
  }

  // ---- answer key covers every subscription exactly once ----
  const subIds = new Set(subById.keys());
  const keyIds = new Set(answerKey.map((e: any) => e.subscription_id));
  for (const id of subIds) check(keyIds.has(id), `answer_key missing subscription ${id}`);
  for (const id of keyIds) check(subIds.has(id), `answer_key has unknown subscription ${id}`);
  check(answerKey.length === subIds.size, `answer_key count ${answerKey.length} != subscriptions ${subIds.size}`);

  // ---- events ----
  const eventLines = eventsText.split("\n").filter((l) => l.length > 0);
  let eventCount = 0;
  for (const line of eventLines) {
    const ev = JSON.parse(line);
    eventCount++;
    check(typeof ev.event_id === "string", "event missing event_id");
    check(isValidDate(ev.date), `event ${ev.event_id} invalid date`);
    check(["negotiation","decision","migration","onboarding","contract","approval","rejection","incident"].includes(ev.type),
      `event ${ev.event_id} invalid type ${ev.type}`);
    check(Array.isArray(ev.tags), `event ${ev.event_id} tags not array`);
    check(typeof ev.summary === "string" && ev.summary.length > 0, `event ${ev.event_id} missing summary`);
    if (ev.subscription_id !== null && ev.subscription_id !== undefined) {
      check(subById.has(ev.subscription_id), `event ${ev.event_id} unknown subscription ${ev.subscription_id}`);
    }
    // event within last ~24 months of today
    const evDate = new Date(ev.date);
    const todayDate = new Date(TODAY);
    const diffDays = (todayDate.getTime() - evDate.getTime()) / (1000 * 60 * 60 * 24);
    check(diffDays >= 0 && diffDays <= 730, `event ${ev.event_id} date ${ev.date} outside ~24 months`);
  }
  check(eventCount >= 40 && eventCount <= 60, `event count ${eventCount} not in 40-60`);

  // ---- archetype target ranges ----
  console.log("\nArchetype validation table:");
  console.log("tool            archetype     util(latest)%  util(latest3)%  dormant_seats  annual_cost   est_waste$   status");
  console.log("------------------------------------------------------------------------------------------------------------------");
  let allInRange = true;
  for (const t of tools) {
    const sub = subById.get(t.id)!;
    const monthMap = usageBySubMonth.get(t.id) || new Map();
    // latest month
    const latest = monthMap.get(latestMonthKey()) || [];
    const assignedLatest = latest.filter((x: any) => x.licenseAssigned === 1).length;
    const usedLatest = latest.filter((x: any) => x.licenseAssigned === 1 && x.activeDays >= 2).length;
    const dormantLatest = latest.filter((x: any) => x.licenseAssigned === 1 && x.activeDays <= 1).length;
    const utilLatest = assignedLatest === 0 ? 0 : usedLatest / assignedLatest;

    // latest 3 months
    const last3 = monthsLast3();
    let used3 = 0, assigned3 = 0;
    for (const mk of last3) {
      const arr = monthMap.get(mk) || [];
      assigned3 += arr.filter((x: any) => x.licenseAssigned === 1).length;
      used3 += arr.filter((x: any) => x.licenseAssigned === 1 && x.activeDays >= 2).length;
    }
    const util3 = assigned3 === 0 ? 0 : used3 / assigned3;

    const estWaste = dormantLatest * sub.price * 12;

    const target = TARGETS[t.archetype];
    let inRange = true;
    if (target.min !== undefined && util3 < target.min) inRange = false;
    if (target.max !== undefined && util3 > target.max) inRange = false;
    if (!inRange) {
      fail(`archetype ${t.archetype} for ${t.id}: util3 ${fmtPct(util3)} outside target`);
      allInRange = false;
    }
    const status = inRange ? "OK" : "OUT OF RANGE";
    console.log(`${pad(t.id, 15)} ${pad(t.archetype, 13)} ${pad(fmtPct(utilLatest), 15)} ${pad(fmtPct(util3), 16)} ${pad(String(dormantLatest), 13)} ${pad(fmtMoney(sub.annual_cost), 11)} ${pad(fmtMoney(estWaste), 10)} ${status}`);
  }
  check(allInRange, "one or more archetypes out of target range");

  console.log(`\nValidation: ${failures} failure(s).`);
  process.exit(failures === 0 ? 0 : 1);
}

function latestMonthKey(): string { return "2026-11"; }
function monthsLast3(): string[] { return ["2026-09", "2026-10", "2026-11"]; }
function pad(s: string, len: number): string {
  return s + " ".repeat(Math.max(0, len - s.length));
}
function fmtPct(x: number): string { return `${Math.round(x * 100)}%`; }
function fmtMoney(x: number): string { return `$${Math.round(x).toLocaleString()}`; }

main();
