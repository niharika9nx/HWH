// End-to-end API tests against the real dataset, with an in-memory app store.
// External services are disabled so tests are deterministic and offline.
process.env.GROQ_API_KEY = "";
process.env.HINDSIGHT_API_KEY = "";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "net";
import type { Server } from "http";

let base = "";
let server: Server;
let cookie = "";

async function call(method: string, path: string, body?: unknown, auth = true) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(auth && cookie ? { Cookie: cookie } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
}

before(async () => {
  const { openDb } = await import("../src/db.js");
  const { openStore } = await import("../src/store.js");
  const { createApp } = await import("../src/app.js");
  const db = openDb();
  assert.ok(db, "dataset DB missing — run `npm run load` at the repo root");
  server = createApp({ db, store: openStore(":memory:"), serveStatic: false, log: false });
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

test("health is public", async () => {
  const r = await call("GET", "/health", undefined, false);
  assert.equal(r.status, 200);
  assert.equal(r.json.db, "connected");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
});

test("data endpoints require a session", async () => {
  for (const p of ["/api/engine/summary", "/api/engine/tools", "/api/company", "/api/engine/employees"]) {
    assert.equal((await call("GET", p, undefined, false)).status, 401, p);
  }
  assert.equal((await call("POST", "/api/chat", { message: "hi" }, false)).status, 401);
});

test("signup is open before the first account", async () => {
  assert.equal((await call("GET", "/api/auth/config", undefined, false)).json.signup_open, true);
});

test("signup validates input", async () => {
  assert.equal((await call("POST", "/api/auth/signup", { email: "bad", name: "A B", password: "longenough" }, false)).status, 400);
  assert.equal((await call("POST", "/api/auth/signup", { email: "a@b.co", name: "A B", password: "short" }, false)).status, 400);
});

test("signup, session, login, logout", async () => {
  const s = await call("POST", "/api/auth/signup", { email: "Admin@Example.com", name: "Test Admin", password: "correct horse", title: "IT Admin" }, false);
  assert.equal(s.status, 201);
  assert.equal(s.json.user.email, "admin@example.com");
  assert.equal(s.json.user.password_hash, undefined, "never return the hash");
  const setCookie = s.headers.get("set-cookie")!;
  assert.match(setCookie, /HttpOnly/);
  cookie = setCookie.split(";")[0];

  assert.equal((await call("GET", "/api/auth/me")).json.user.name, "Test Admin");
  const second = await call("POST", "/api/auth/signup", { email: "other@example.com", name: "Other", password: "correct horse" }, false);
  assert.equal(second.status, 403, "registration closes once the first admin exists");
  assert.equal((await call("GET", "/api/auth/config", undefined, false)).json.signup_open, false);
  assert.equal((await call("POST", "/api/auth/login", { email: "admin@example.com", password: "wrong pass" }, false)).status, 401);

  const l = await call("POST", "/api/auth/login", { email: "ADMIN@example.com", password: "correct horse" }, false);
  assert.equal(l.status, 200);
  const old = cookie;
  cookie = l.headers.get("set-cookie")!.split(";")[0];
  await fetch(base + "/api/auth/logout", { method: "POST", headers: { Cookie: old } });
  assert.equal((await call("GET", "/api/auth/me", undefined, false).then(() => fetch(base + "/api/auth/me", { headers: { Cookie: old } }))).status, 401, "logged-out session is dead");
  assert.equal((await call("GET", "/api/auth/me")).status, 200, "other session still valid");
});

test("profile update and password change", async () => {
  const r = await call("PATCH", "/api/me", { name: "Test Admin 2", phone: "+1 555 0100" });
  assert.equal(r.status, 200);
  assert.equal(r.json.user.name, "Test Admin 2");
  assert.equal((await call("PATCH", "/api/me", { new_password: "another pass", current_password: "nope" })).status, 400);
  assert.equal((await call("PATCH", "/api/me", { new_password: "another pass", current_password: "correct horse" })).status, 200);
  assert.equal((await call("POST", "/api/auth/login", { email: "admin@example.com", password: "another pass" }, false)).status, 200);
});

test("engine summary matches dataset", async () => {
  const r = await call("GET", "/api/engine/summary");
  assert.equal(r.status, 200);
  assert.equal(r.json.tools_count, 29);
  assert.equal(r.json.as_of, "2026-12-19");
  assert.ok(r.json.potential_savings_annual > 0);
  const cats = r.json.by_category;
  assert.equal(Object.values(cats).reduce((a: number, b) => a + (b as number), 0), 29);
});

test("engine handles the planted traps", async () => {
  const recs = (await call("GET", "/api/engine/recommendations")).json.recommendations as any[];
  const cat = (id: string) => recs.find((r) => r.subscription_id === id).category;
  assert.equal(cat("zoom"), "keep", "trap 4: follow usage data, not the migration claim");
  assert.equal(cat("clickup"), "keep", "trap 2: ramping tool is not waste");
  assert.equal(cat("quickbooks"), "keep", "trap 3: seasonal tool");
  for (const id of ["okta", "servicenow", "datadog", "workday"]) assert.equal(cat(id), "renegotiate", id);
  for (const id of ["mattermost", "ringcentral", "webex", "asana", "monday"]) assert.equal(cat(id), "consolidate", id);
  const tools = (await call("GET", "/api/engine/tools")).json.tools as any[];
  assert.ok(tools.find((t) => t.subscription_id === "slack").leaver_licenses > 0, "trap 1: leavers detected");
});

test("tool detail, 404s, employees", async () => {
  const t = await call("GET", "/api/engine/tools/okta");
  assert.equal(t.status, 200);
  assert.ok(Array.isArray(t.json.events) && t.json.events.length > 0);
  assert.equal((await call("GET", "/api/engine/tools/nope")).status, 404);
  const list = (await call("GET", "/api/engine/employees")).json.employees;
  assert.equal(list.length, 150);
  const e = await call("GET", `/api/engine/employees/${list[0].employee_id}`);
  assert.equal(e.status, 200);
  assert.ok(Array.isArray(e.json.tools));
  assert.equal((await call("GET", "/api/engine/employees/X999")).status, 404);
});

test("alerts are derived from data", async () => {
  const a = (await call("GET", "/api/engine/alerts")).json.alerts as any[];
  assert.ok(a.length > 0);
  assert.ok(a.some((x) => x.type === "renewal" && x.subscription_id === "okta"));
  assert.ok(a.every((x) => ["critical", "warning", "info"].includes(x.severity)));
});

test("company profile is real and editable", async () => {
  const c = await call("GET", "/api/company");
  assert.equal(c.json.name, "Northwind Technologies");
  assert.equal(c.json.departments.reduce((t: number, d: any) => t + d.employees, 0), 150);
  assert.equal((await call("PATCH", "/api/company", { website: "not a url" })).status, 400);
  const u = await call("PATCH", "/api/company", { website: "https://northwind.test", phone: "+1 555 0101" });
  assert.equal(u.json.contact.website, "https://northwind.test");
});

test("decisions persist", async () => {
  assert.equal((await call("POST", "/api/recommendations/rec-notion/decision", { decision: "maybe" })).status, 400);
  assert.equal((await call("POST", "/api/recommendations/rec-nope/decision", { decision: "approved" })).status, 404);
  const r = await call("POST", "/api/recommendations/rec-notion/decision", { decision: "approved", note: "test" });
  assert.equal(r.status, 200);
  const rec = (await call("GET", "/api/engine/recommendations")).json.recommendations.find((x: any) => x.id === "rec-notion");
  assert.equal(rec.status, "approved");
  assert.equal(rec.decided_by, "Test Admin 2");
});

test("chat falls back to data-only answers without LLM/memory", async () => {
  const r = await call("POST", "/api/chat", { message: "Which tools are underutilized?" });
  assert.equal(r.status, 200);
  assert.equal(r.json.source.llm, "fallback");
  assert.ok(r.json.meta.table.rows.length > 0);
  assert.equal((await call("POST", "/api/chat", { message: "" })).status, 400);
});

test("demo account seeding is idempotent and logs in", async () => {
  const { openStore } = await import("../src/store.js");
  const { seedDemoAccount, verifyPassword, DEMO_EMAIL, DEMO_PASSWORD } = await import("../src/auth.js");
  const s = openStore(":memory:");
  assert.equal(seedDemoAccount(s), true);
  assert.equal(seedDemoAccount(s), false, "second run must not duplicate or reset it");
  const row = s.prepare(`SELECT * FROM users WHERE email = ?`).get(DEMO_EMAIL) as any;
  assert.ok(verifyPassword(DEMO_PASSWORD, row.password_hash));
});

test("rejects bad bodies", async () => {
  const res = await fetch(base + "/api/chat", { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: "{bad" });
  assert.equal(res.status, 400);
  const res2 = await fetch(base + "/api/chat", { method: "POST", headers: { "Content-Type": "text/plain", Cookie: cookie }, body: "hi" });
  assert.equal(res2.status, 415);
});
