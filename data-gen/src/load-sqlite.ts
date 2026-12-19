import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_GEN_ROOT = path.resolve(SRC_DIR, "..");
const OUT_DIR = path.join(DATA_GEN_ROOT, "out");
const DB_PATH = path.join(OUT_DIR, "reknew.db");

// ---------------------------------------------------------------------------
// CSV helpers (no extra dependency)
// ---------------------------------------------------------------------------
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

function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec(`PRAGMA foreign_keys = ON;`);

  // Drop existing tables for idempotent reloads.
  db.exec(`
    DROP TABLE IF EXISTS employee_tool_usage;
    DROP TABLE IF EXISTS events;
    DROP TABLE IF EXISTS subscriptions;
    DROP TABLE IF EXISTS employees;
    DROP TABLE IF EXISTS company;

    CREATE TABLE company (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      industry TEXT NOT NULL,
      size INTEGER NOT NULL,
      fiscal_year_start TEXT NOT NULL
    );

    CREATE TABLE employees (
      employee_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('active','left')),
      start_date TEXT NOT NULL,
      end_date TEXT
    );

    CREATE TABLE subscriptions (
      subscription_id TEXT PRIMARY KEY,
      vendor TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      category TEXT NOT NULL,
      plan TEXT NOT NULL,
      price_per_seat_month REAL NOT NULL,
      list_price_per_seat_month REAL NOT NULL,
      seats_purchased INTEGER NOT NULL,
      annual_cost REAL NOT NULL,
      billing_cycle TEXT NOT NULL,
      contract_start TEXT NOT NULL,
      renewal_date TEXT NOT NULL,
      notice_period_days INTEGER NOT NULL,
      auto_renew INTEGER NOT NULL,
      owner_department TEXT NOT NULL,
      notes TEXT
    );

    CREATE TABLE employee_tool_usage (
      employee_id TEXT NOT NULL,
      subscription_id TEXT NOT NULL,
      month TEXT NOT NULL,
      license_assigned INTEGER NOT NULL CHECK (license_assigned IN (0,1)),
      active_days INTEGER NOT NULL,
      logins INTEGER NOT NULL,
      last_active_date TEXT,
      PRIMARY KEY (employee_id, subscription_id, month),
      FOREIGN KEY (employee_id) REFERENCES employees(employee_id),
      FOREIGN KEY (subscription_id) REFERENCES subscriptions(subscription_id)
    );

    CREATE TABLE events (
      event_id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      type TEXT NOT NULL,
      subscription_id TEXT,
      summary TEXT NOT NULL,
      tags TEXT NOT NULL,
      FOREIGN KEY (subscription_id) REFERENCES subscriptions(subscription_id)
    );

    CREATE INDEX idx_usage_sub_month ON employee_tool_usage(subscription_id, month);
    CREATE INDEX idx_usage_emp_month ON employee_tool_usage(employee_id, month);
    CREATE INDEX idx_events_sub ON events(subscription_id);
    CREATE INDEX idx_emp_dept ON employees(department);
  `);

  const tx = (fn: () => void) => {
    db.exec("BEGIN");
    try { fn(); db.exec("COMMIT"); }
    catch (e) { db.exec("ROLLBACK"); throw e; }
  };

  // --- company ---
  const company = JSON.parse(readFileSync(path.join(OUT_DIR, "company.json"), "utf8"));
  db.prepare(`INSERT INTO company (id, name, industry, size, fiscal_year_start) VALUES (?, ?, ?, ?, ?)`)
    .run(company.id, company.name, company.industry, company.size, company.fiscal_year_start);

  // --- employees ---
  const empRows = readCsv(path.join(OUT_DIR, "employees.csv"));
  const empH = empRows[0];
  const insEmp = db.prepare(`INSERT INTO employees (employee_id, name, email, department, role, status, start_date, end_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  tx(() => {
    for (let r = 1; r < empRows.length; r++) {
      const row = empRows[r];
      const g = (h: string) => row[empH.indexOf(h)];
      insEmp.run(g("employee_id"), g("name"), g("email"), g("department"), g("role"), g("status"), g("start_date"), g("end_date") || null);
    }
  });

  // --- subscriptions ---
  const subRows = readCsv(path.join(OUT_DIR, "subscriptions.csv"));
  const subH = subRows[0];
  const insSub = db.prepare(`INSERT INTO subscriptions (subscription_id, vendor, tool_name, category, plan, price_per_seat_month, list_price_per_seat_month, seats_purchased, annual_cost, billing_cycle, contract_start, renewal_date, notice_period_days, auto_renew, owner_department, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  tx(() => {
    for (let r = 1; r < subRows.length; r++) {
      const row = subRows[r];
      const g = (h: string) => row[subH.indexOf(h)];
      insSub.run(
        g("subscription_id"), g("vendor"), g("tool_name"), g("category"), g("plan"),
        Number(g("price_per_seat_month")), Number(g("list_price_per_seat_month")), Number(g("seats_purchased")),
        Number(g("annual_cost")), g("billing_cycle"), g("contract_start"), g("renewal_date"),
        Number(g("notice_period_days")), g("auto_renew") === "true" ? 1 : 0,
        g("owner_department"), g("notes"),
      );
    }
  });

  // --- usage ---
  const usageRows = readCsv(path.join(OUT_DIR, "usage_monthly.csv"));
  const usageH = usageRows[0];
  const insUsage = db.prepare(`INSERT INTO employee_tool_usage (employee_id, subscription_id, month, license_assigned, active_days, logins, last_active_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  tx(() => {
    for (let r = 1; r < usageRows.length; r++) {
      const row = usageRows[r];
      const g = (h: string) => row[usageH.indexOf(h)];
      insUsage.run(
        g("employee_id"), g("subscription_id"), g("month"), Number(g("license_assigned")),
        Number(g("active_days")), Number(g("logins")), g("last_active_date") || null,
      );
    }
  });

  // --- events (answer_key intentionally NOT loaded) ---
  const eventsText = readFileSync(path.join(OUT_DIR, "events.jsonl"), "utf8");
  const eventLines = eventsText.split("\n").filter((l) => l.length > 0);
  const insEvent = db.prepare(`INSERT INTO events (event_id, date, type, subscription_id, summary, tags)
    VALUES (?, ?, ?, ?, ?, ?)`);
  tx(() => {
    for (const line of eventLines) {
      const ev = JSON.parse(line);
      insEvent.run(ev.event_id, ev.date, ev.type, ev.subscription_id ?? null, ev.summary, JSON.stringify(ev.tags));
    }
  });

  // --- integrity checks ---
  const integrity = db.prepare(`PRAGMA integrity_check`).get() as { integrity_check: string };
  const fkCheck = db.prepare(`PRAGMA foreign_key_check`).all();
  console.log(`SQLite DB written to ${DB_PATH}`);
  console.log(`  integrity_check: ${integrity.integrity_check}`);
  console.log(`  foreign_key_check violations: ${fkCheck.length}`);
  for (const t of ["company", "employees", "subscriptions", "employee_tool_usage", "events"]) {
    const n = db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number };
    console.log(`  table ${t}: ${n.n} rows`);
  }

  db.close();
}

main();
