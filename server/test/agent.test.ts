// Offline agent tests: routing, follow-ups, fallback answers and number grounding.
import "./offline.js";

import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.js";
import { toolFacts, recommendations } from "../src/engine.js";
import { mentionedTools, resolveFollowUp, routeIntent, fallbackAnswer, OFF_TOPIC_REPLY } from "../src/agent/router.js";
import { ungroundedFigures, extractFigures } from "../src/agent/grounding.js";
import { presentation, runDataTool } from "../src/agent/tools.js";
import { chat, parseFinal } from "../src/chat.js";

const db = openDb()!;
const tools = toolFacts(db);
const ids = (q: string) => mentionedTools(q, tools).map((t) => t.subscription_id);

test("everyday words are not tool names", () => {
  assert.deepEqual(ids("Which teams use the most software?"), []);
  assert.deepEqual(ids("We could slack on this, any notion of savings?"), []);
  assert.deepEqual(ids("Teams use the most software, right?"), [], "sentence-start capital without tool context");
  assert.deepEqual(ids("Let's zoom in on renewals"), []);
});

test("tool names are found, in order, including multi-tool questions", () => {
  assert.deepEqual(ids("Compare Slack and Microsoft Teams"), ["slack", "teams"]);
  assert.deepEqual(ids("Should we cut Zoom?"), ["zoom"]);
  assert.deepEqual(ids("Teams renewal date?"), ["teams"]);
  assert.deepEqual(ids("What about 1Password vs LastPass"), ["onepassword", "lastpass"]);
  assert.deepEqual(ids("Is Notion worth it?"), ["notion"]);
});

test("routing covers leavers, employees, departments, comparisons, off-topic", () => {
  const r = (q: string) => routeIntent(q, mentionedTools(q, tools));
  assert.equal(r("How many former employees still have licenses?"), "leavers");
  assert.equal(r("Which employees have dormant seats?"), "employees");
  assert.equal(r("Which teams use the most software?"), "departments");
  assert.equal(r("Compare Slack and Microsoft Teams"), "compare");
  assert.equal(r("How much would we save by cutting both Webex and RingCentral?"), "savings");
  assert.equal(r("Draft a negotiation email for our Okta renewal"), "negotiate");
  assert.equal(r("What is the weather today?"), "off_topic");
  assert.equal(r("Which renewals are coming up?"), "renewals");
});

test("follow-ups resolve against the previous answer's tools", () => {
  const history = [
    { role: "user" as const, content: "Which renewals are coming up?" },
    { role: "assistant" as const, content: "…", tools: ["notion", "datadog", "figma"] },
  ];
  assert.deepEqual(resolveFollowUp("What about the second one?", history, tools).map((t) => t.subscription_id), ["datadog"]);
  assert.deepEqual(resolveFollowUp("and the last one?", history, tools).map((t) => t.subscription_id), ["figma"]);
  assert.deepEqual(resolveFollowUp("Should we cut it?", history, tools).map((t) => t.subscription_id), ["notion"]);
  assert.deepEqual(resolveFollowUp("compare all of them", history, tools).length, 3);
  const f = fallbackAnswer(db, "What about the second one?", history);
  assert.match(f.content, /^Datadog:/);
});

test("fallback answers the questions it used to miss", () => {
  assert.equal(fallbackAnswer(db, "What is the weather today?", []).content, OFF_TOPIC_REPLY);
  assert.match(fallbackAnswer(db, "How many former employees still have licenses?", []).content, /former employees still held licenses/);
  const cmp = fallbackAnswer(db, "Compare Slack and Microsoft Teams", []);
  const p = presentation(cmp.calls);
  assert.deepEqual(p.meta.table!.headers, ["", "Slack", "Microsoft Teams"]);
  const sav = fallbackAnswer(db, "How much would we save by cutting both Webex and RingCentral?", []);
  assert.match(sav.content, /\$11,100/, "combined cancel-all total is computed by code");
});

test("negotiation email states a passed notice deadline", () => {
  const f = fallbackAnswer(db, "Draft a negotiation email for our Okta renewal", []);
  assert.match(f.content, /notice date \(2026-11-16\) has passed/);
  assert.doesNotMatch(f.content, /before our notice date/);
});

test("engine flags passed notice deadlines in recommendations", () => {
  const okta = recommendations(db).find((r) => r.subscription_id === "okta")!;
  assert.ok(okta.evidence.some((e) => e.includes("has passed")));
  assert.ok(!okta.evidence.some((e) => /before the notice deadline/.test(e)));
});

test("grounding checks money, percentages, small numbers; exempts dates and list counts", () => {
  const ctx = JSON.stringify({ annual_cost: 39600, utilization_pct: 90.5, days_to_notice: -33, confidence: 0.85, price: 22 });
  assert.deepEqual(ungroundedFigures("Okta costs $39,600 a year at 90.5% utilization.", ctx), []);
  assert.deepEqual(ungroundedFigures("Utilization is about 91%, confidence 85%.", ctx), []);
  assert.deepEqual(ungroundedFigures("The notice deadline passed 33 days ago, renewal on 2027-01-15.", ctx), []);
  assert.deepEqual(ungroundedFigures("Okta gave us a 15% discount.", ctx), ["15%"], "small invented percentage is caught");
  assert.deepEqual(ungroundedFigures("Together that saves $11,100.", ctx), ["$11,100"], "uncomputed total is caught");
  assert.deepEqual(ungroundedFigures("Here are 3 options for 2027.", ctx), []);
  assert.equal(extractFigures("$12k").at(0)!.value, 12000);
});

test("compute_savings totals and id validation", () => {
  const r = runDataTool(db, "compute_savings", { ids: ["webex", "ringcentral"] });
  assert.equal(r.totals.annual_savings_if_all_cancelled_entirely, 11100);
  const bad = runDataTool(db, "compute_savings", { ids: ["nope"] });
  assert.match(bad.error, /unknown subscription_id/);
});

test("chat without an LLM labels the data-only answer and returns referenced tools", async () => {
  const r = await chat(db, "Which renewals are coming up?", []);
  assert.equal(r.source.llm, "fallback");
  assert.match(r.source.note ?? "", /data-only/);
  assert.ok(r.referenced_tools.length > 0);
  assert.equal(r.referenced_tools[0], "notion", "ordered as in the table (soonest renewal first)");
  const off = await chat(db, "What is the weather today?", []);
  assert.equal(off.content, OFF_TOPIC_REPLY);
  assert.deepEqual(off.meta, {});
});

test("decision questions, history, vendor names and unknown products route correctly", () => {
  const ask = (q: string) => fallbackAnswer(db, q, []);
  const zoom = ask("IT says the Zoom to Teams migration is complete. Should we cancel Zoom?");
  assert.equal(zoom.intent, "tool");
  assert.match(zoom.content, /^Zoom/);
  const okta = ask("What is the most recent negotiation outcome with Okta, and when was it?");
  assert.equal(okta.intent, "history");
  assert.match(okta.content, /2026-07-15/);
  assert.equal(ask("What are the terms of our Tableau contract?").intent, "unknown_product");
  assert.equal(ask("Draft a negotiation email for our Okta renewal.").intent, "negotiate");
  assert.match(ask("Which renewals are coming up in the next 30 days?").content, /next 30 days/);
});

test("final-answer parser unwraps a pseudo json tool call", () => {
  const wrapped = parseFinal('{"name": "json", "arguments": {"content": "Hi", "bullets": ["a"], "actions": []}}');
  assert.deepEqual(wrapped, { content: "Hi", bullets: ["a"], actions: [] });
  assert.equal(parseFinal("plain text").content, "plain text");
});

test("off-topic and unknown products are answered by rules, without the model", async () => {
  const r = await chat(db, "What are the terms of our Tableau contract?");
  assert.equal(r.source.llm, "rules");
  assert.match(r.content, /no record of a Tableau/);
});

test("grounding exempts dates written in words", () => {
  assert.deepEqual(ungroundedFigures("The migration was declared complete on March 15, 2026 and reviewed 30 June.", "nothing"), []);
  assert.deepEqual(ungroundedFigures("It costs $999.", "nothing"), ["$999"]);
});
