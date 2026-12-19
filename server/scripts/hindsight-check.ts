/**
 * Smoke-check Hindsight recall against the seeded "northwind" bank.
 *
 *   npx tsx scripts/hindsight-check.ts
 *
 * Prints the top recalled memories for a few known-fact queries so a human
 * can confirm the facts landed (Okta renewal, Slack owner, Zoom migration).
 */
import { config } from "../src/env.js";
import { AS_OF, recall } from "../src/hindsight.js";

const QUERIES: string[] = [
  "Okta renewal date",
  "who owns Slack",
  "Zoom Teams migration",
  "What is ServiceNow's price per seat compared to its list price?",
  "How many employees are in the Engineering department at Northwind?",
  "What are the domain rules about where numbers come from?",
];

async function main(): Promise<void> {
  console.log(
    `Hindsight recall check — bank "${config.hindsightBank}" at ${config.hindsightBaseUrl} (as of ${AS_OF})`,
  );
  let failures = 0;
  for (const query of QUERIES) {
    console.log(`\nQ: ${query}`);
    try {
      const results = await recall(query, { budget: "mid", maxTokens: 2000, queryTimestamp: AS_OF });
      if (!results.length) {
        console.log("  (no results)");
        failures++;
        continue;
      }
      for (const r of results.slice(0, 5)) {
        const when = r.timestamp ?? r.mentionedAt ?? "no date";
        const ctx = r.context ? ` | context=${r.context}` : "";
        const score = typeof r.score === "number" ? ` | score=${r.score.toFixed(3)}` : "";
        console.log(`  - [${when}${ctx}${score}] ${r.text}`);
      }
    } catch (err) {
      failures++;
      console.log(`  ERROR: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (failures) {
    console.error(`\n${failures} quer${failures === 1 ? "y" : "ies"} returned nothing or errored.`);
    process.exit(1);
  }
  console.log("\nAll queries returned results.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
