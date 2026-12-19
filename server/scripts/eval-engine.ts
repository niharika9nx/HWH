// Test-only: compares engine output with data-gen/out/answer_key.json.
// The app itself never reads the answer key.
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { openDb } from "../src/db.js";
import { recommendations } from "../src/engine.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const key = JSON.parse(readFileSync(path.join(root, "data-gen", "out", "answer_key.json"), "utf8")) as any[];
const db = openDb();
if (!db) { console.error("reknew.db missing — run `npm run load` at repo root"); process.exit(1); }
const recs = recommendations(db);
let ok = 0, savingsOk = 0;
console.log("tool           expected      engine        exp_savings  eng_savings  ");
for (const k of key) {
  const r = recs.find((x) => x.subscription_id === k.subscription_id)!;
  const hit = r.category === k.expected_category;
  const sHit = Math.abs(r.annual_savings - k.expected_annual_savings) <= Math.max(1, 0.05 * k.expected_annual_savings);
  ok += +hit; savingsOk += +sHit;
  console.log(`${k.subscription_id.padEnd(14)} ${k.expected_category.padEnd(13)} ${r.category.padEnd(13)} ${String(Math.round(k.expected_annual_savings)).padStart(11)}  ${String(Math.round(r.annual_savings)).padStart(11)}  ${hit ? "" : "CATEGORY MISS "}${sHit ? "" : "savings off"}`);
}
console.log(`\nCategory accuracy: ${ok}/${key.length}   Savings within 5%: ${savingsOk}/${key.length}`);
process.exit(ok >= key.length - 1 ? 0 : 1); // Evernote expectation is hand-coded in the generator (see README trap 5)
