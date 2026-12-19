import { DatabaseSync } from "node:sqlite";
import { existsSync } from "fs";
import { config } from "./env.js";

export type Db = DatabaseSync;

export function openDb(): Db | null {
  if (!existsSync(config.dbPath)) return null;
  return new DatabaseSync(config.dbPath, { readOnly: true });
}

export function datasetSummary(db: Db) {
  const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  const tools = db
    .prepare(
      `WITH last3 AS (SELECT DISTINCT month FROM employee_tool_usage ORDER BY month DESC LIMIT 3),
       latest AS (SELECT MAX(month) AS m FROM employee_tool_usage)
       SELECT s.subscription_id, s.tool_name, s.category, s.seats_purchased, s.annual_cost,
         ROUND(100.0 * SUM(CASE WHEN u.license_assigned = 1 AND u.active_days >= 2 THEN 1 ELSE 0 END)
               / NULLIF(SUM(CASE WHEN u.license_assigned = 1 THEN 1 ELSE 0 END), 0), 1) AS util_latest3_pct
       FROM subscriptions s
       JOIN employee_tool_usage u ON u.subscription_id = s.subscription_id
       JOIN last3 l ON u.month = l.month
       GROUP BY s.subscription_id
       ORDER BY s.subscription_id`,
    )
    .all();
  return {
    company: db.prepare(`SELECT * FROM company`).get(),
    counts: {
      employees: count(`SELECT COUNT(*) AS n FROM employees`),
      employees_active: count(`SELECT COUNT(*) AS n FROM employees WHERE status = 'active'`),
      employees_left: count(`SELECT COUNT(*) AS n FROM employees WHERE status = 'left'`),
      subscriptions: count(`SELECT COUNT(*) AS n FROM subscriptions`),
      usage_rows: count(`SELECT COUNT(*) AS n FROM employee_tool_usage`),
      events: count(`SELECT COUNT(*) AS n FROM events`),
    },
    tools_latest3_utilisation: tools,
  };
}
