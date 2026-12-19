// Browser end-to-end test against a running RE-KNEW server (production build).
// Usage: BASE_URL=http://localhost:3001 node e2e/app.e2e.mjs [--shots <dir>]
// Uses the locally installed Chrome (or Edge) via playwright-core: no browser download.
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";
import path from "path";

const BASE = process.env.BASE_URL || "http://localhost:3001";
const shotsIdx = process.argv.indexOf("--shots");
const SHOTS = shotsIdx > -1 ? process.argv[shotsIdx + 1] : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const results = [];
let failed = 0;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push(`  ✔ ${name} (${Date.now() - t}ms)`); }
  catch (e) { failed++; results.push(`  ✘ ${name}\n      ${String(e.message || e).split("\n").slice(0, 4).join("\n      ")}`); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome", headless: true })
  .catch(() => chromium.launch({ channel: "msedge", headless: true }));
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(`${page.url()}: ${m.text()}`); });
page.on("pageerror", (e) => consoleErrors.push(`${page.url()}: ${e.message}`));

const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }); };
const bodyText = () => page.locator("body").innerText();
async function noErrorBanner() {
  const t = await bodyText();
  for (const bad of ["Request failed", "Can't reach the RE-KNEW server", "internal server error", "Not signed in", "undefined", "NaN"]) {
    assert(!t.includes(bad), `page shows "${bad}"`);
  }
}
async function visit(p, mustContain, name) {
  await page.goto(BASE + p, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !document.body.innerText.includes("Loading…"), null, { timeout: 10_000 }).catch(() => {});
  const t = (await bodyText()).toLowerCase();
  for (const s of mustContain) assert(t.includes(s.toLowerCase()), `${p}: expected text "${s}"`);
  await noErrorBanner();
  await shot(name);
}

const email = `e2e+${Date.now()}@example.com`;
const password = "e2e-password-123";

await step("landing page renders, no fabricated claims", async () => {
  await visit("/", ["RE-KNEW", "Analyzes the tools you already pay for", "$148,394"], "01-landing");
});

await step("protected routes redirect to login when signed out", async () => {
  await page.goto(BASE + "/app/dashboard", { waitUntil: "networkidle" });
  assert(page.url().endsWith("/login"), `expected /login, got ${page.url()}`);
  const t = await bodyText();
  assert(!t.includes("Continue with Google"), "fake Google sign-in still shown");
  assert((await page.locator('input[type="email"]').inputValue()) === "", "login email is prefilled");
});

await step("login rejects wrong credentials", async () => {
  await page.fill('input[type="email"]', "nobody@example.com");
  await page.fill('input[type="password"]', "wrong-password");
  await page.click('button[type="submit"]');
  await page.getByText("Incorrect email or password").waitFor({ timeout: 5000 });
});

await step("signup creates an account and opens the dashboard", async () => {
  await page.goto(BASE + "/signup", { waitUntil: "networkidle" });
  const inputs = page.locator("form input");
  await inputs.nth(0).fill("E2E Admin");
  await inputs.nth(1).fill("QA Lead");
  await page.fill('input[type="email"]', email);
  await page.locator('input[autocomplete="new-password"]').nth(0).fill(password);
  await page.locator('input[autocomplete="new-password"]').nth(1).fill(password);
  await page.check('input[type="checkbox"]');
  await page.click('button[type="submit"]');
  await page.waitForURL("**/app/dashboard", { timeout: 10_000 });
  await page.waitForLoadState("networkidle");
  await noErrorBanner();
  await page.getByText("E2E Admin").first().waitFor({ timeout: 5000 });
  const t = await bodyText();
  assert(t.includes("Welcome back, E2E"), "header does not greet the signed-in user");
  assert(!t.includes("Alex Morgan"), "sample admin still shown");
  await shot("02-dashboard");
});

await step("session survives a reload", async () => {
  await page.reload({ waitUntil: "networkidle" });
  assert(page.url().includes("/app/dashboard"), "lost session on reload");
});

await step("authenticated user can view the landing page, CTA opens the dashboard", async () => {
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  assert(new URL(page.url()).pathname === "/", `expected to stay on /, got ${page.url()}`);
  const t = await bodyText();
  assert(t.includes("Go to Dashboard"), "landing does not offer the dashboard to a signed-in user");
  assert(!t.includes("Get Started"), "signed-in user still sees anonymous Get Started CTAs");
  await page.getByRole("button", { name: "Go to Dashboard" }).first().click();
  await page.waitForURL("**/app/dashboard", { timeout: 10_000 });
});

await step("authenticated user visiting /login is redirected to the dashboard", async () => {
  await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
  await page.waitForURL("**/app/dashboard", { timeout: 5_000 });
});

await step("authenticated user visiting /signup is redirected to the dashboard", async () => {
  await page.goto(BASE + "/signup", { waitUntil: "domcontentloaded" });
  await page.waitForURL("**/app/dashboard", { timeout: 5_000 });
});

const pages = [
  ["/app/dashboard", [], "03-dashboard"],
  ["/app/tools", ["Okta", "Slack"], "04-tools"],
  ["/app/tools/okta", ["Okta"], "05-tool-okta"],
  ["/app/renewals", ["Okta"], "06-renewals"],
  ["/app/recommendations", ["renegotiate", "Okta"], "07-recommendations"],
  ["/app/employees", ["Engineering"], "08-employees"],
  ["/app/company", ["Northwind Technologies", "Departments", "Engineering"], "09-company"],
  ["/app/reports", ["Upcoming Renewals Report", "Export CSV"], "10-reports"],
  ["/app/settings", ["System status", "Usage dataset", "Change password"], "11-settings"],
  ["/app/assistant", ["Hi E2E"], "12-assistant"],
];
for (const [p, must, name] of pages) await step(`page ${p} loads real data`, () => visit(p, must, name));

await step("employee drill-down", async () => {
  await page.goto(BASE + "/app/employees", { waitUntil: "networkidle" });
  await page.locator("tbody tr").first().click();
  await page.waitForURL(/\/app\/employees\/E\d+/);
  await page.waitForLoadState("networkidle");
  await noErrorBanner();
  await shot("13-employee-detail");
});

await step("approving a recommendation persists across reload", async () => {
  await page.goto(BASE + "/app/recommendations", { waitUntil: "networkidle" });
  const approve = page.locator("button:not([disabled])", { hasText: /^\s*approve/i }).first();
  const pendingBefore = (await page.evaluate(async () => (await (await fetch("/api/engine/recommendations")).json()).recommendations))
    .filter((r) => r.status === "approved").length;
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/decision"), { timeout: 15_000 }),
    approve.click(),
  ]);
  assert(resp.status() === 200, `decision POST returned ${resp.status()}`);
  await page.waitForTimeout(500);
  const before = (await bodyText()).match(/Approved\s*\n?\s*(\d+)/i);
  await page.reload({ waitUntil: "networkidle" });
  const recs = await page.evaluate(async () => (await (await fetch("/api/engine/recommendations")).json()).recommendations);
  assert(recs.filter((r) => r.status === "approved").length === pendingBefore + 1, "approval was not stored on the server");
  assert(recs.some((r) => r.status === "approved" && r.decided_by === "E2E Admin"), "decision not attributed to the signed-in user");
  void before;
});

await step("assistant answers from the backend", async () => {
  await page.goto(BASE + "/app/assistant", { waitUntil: "networkidle" });
  const box = page.locator("textarea, input[type='text']").last();
  await box.fill("Which renewals are coming up?");
  await box.press("Enter");
  await page.waitForResponse((r) => r.url().endsWith("/api/chat") && r.status() === 200, { timeout: 45_000 });
  await page.waitForTimeout(800);
  const t = await bodyText();
  assert(t.includes("Okta"), "assistant answer missing expected renewal (Okta)");
  assert(!t.includes("can't reach"), "assistant shows backend error");
  await shot("14-assistant-answer");
});

await step("assistant follow-up uses the previous answer's tools", async () => {
  const box = page.locator("textarea, input[type='text']").last();
  await box.fill("What about the second one?");
  const [req, res] = await Promise.all([
    page.waitForRequest((r) => r.url().endsWith("/api/chat") && r.method() === "POST", { timeout: 10_000 }),
    page.waitForResponse((r) => r.url().endsWith("/api/chat") && r.status() === 200, { timeout: 45_000 }),
    box.press("Enter"),
  ]);
  const sent = JSON.parse(req.postData() || "{}");
  assert(Array.isArray(sent.history) && sent.history.length >= 2, "follow-up did not send conversation history");
  assert(sent.history.some((h) => h.role === "assistant" && h.tools?.length), "history is missing the previous answer's tools");
  const second = sent.history.filter((h) => h.role === "assistant").at(-1).tools[1];
  const body = await res.json();
  assert(body.referenced_tools?.[0] === second, `follow-up answered about ${body.referenced_tools?.[0]}, expected ${second}`);
});

await step("assistant action chips send a new question", async () => {
  await page.waitForTimeout(500);
  const chips = page.locator("[data-testid='action-chip']:not([disabled])");
  if ((await chips.count()) === 0) return; // data-only answers may carry no suggestions
  const label = (await chips.last().innerText()).trim();
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/chat") && r.status() === 200, { timeout: 45_000 }),
    chips.last().click(),
  ]);
  assert((await bodyText()).toLowerCase().includes(label.toLowerCase()), "chip text was not sent as a message");
});

await step("company contact edit persists", async () => {
  await page.goto(BASE + "/app/company", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /edit contact details/i }).click();
  const dialog = page.locator("form").last();
  await dialog.locator("input").nth(2).fill("https://northwind.example.org");
  await dialog.getByRole("button", { name: /save changes/i }).click();
  await page.getByText("https://northwind.example.org").waitFor({ timeout: 5000 });
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("https://northwind.example.org").waitFor({ timeout: 5000 });
});

await step("logout ends the session, login works again", async () => {
  await page.evaluate(() => fetch("/api/auth/logout", { method: "POST" }));
  await page.goto(BASE + "/app/tools", { waitUntil: "networkidle" });
  assert(page.url().endsWith("/login"), "still inside the app after logout");
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL("**/app/dashboard", { timeout: 10_000 });
});

await step("expired session: landing Get Started goes to login", async () => {
  await page.evaluate(() => fetch("/api/auth/logout", { method: "POST" }));
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  assert(new URL(page.url()).pathname === "/", `expected to stay on /, got ${page.url()}`);
  const t = await bodyText();
  assert(t.includes("Get Started"), "anonymous landing is missing Get Started");
  await page.getByRole("button", { name: /Get Started/ }).first().click();
  await page.waitForURL("**/login", { timeout: 10_000 });
});

await step("no browser console errors", async () => {
  const real = consoleErrors.filter((e) => !/401 \(Unauthorized\)/.test(e) && !e.includes("status of 401"));
  assert(real.length === 0, real.slice(0, 5).join("\n"));
});

await browser.close();
console.log(`RE-KNEW e2e against ${BASE}\n${results.join("\n")}\n\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
