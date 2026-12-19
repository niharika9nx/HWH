/**
 * Seed Hindsight Cloud (bank: config.hindsightBank, default "northwind") from
 * the synthetic dataset in data-gen/out/reknew.db (read-only via openDb).
 *
 *   Chunk 1  Fact injection    company + departments, one fact per subscription,
 *                              department headcounts, domain rules. No raw usage rows.
 *   Chunk 3  Distractor noise  ~30 templated unrelated office/IT logs (context "noise").
 *   Chunk 4  State mutation    the 60 dated events, retained chronologically.
 *
 * Usage:
 *   npx tsx scripts/seed-hindsight.ts --chunk 1|3|4|all [--dry-run]
 */
import { config } from "../src/env.js";
import { openDb, type Db } from "../src/db.js";
import { AS_OF, ensureBank, retain, type RetainItem } from "../src/hindsight.js";

/** Bulk rows arrive as RetainItem[] batches; synchronous fact extraction on the
 *  server takes longer than the default 10s request timeout, so seeding uses a
 *  longer explicit per-batch timeout. */
const RETAIN_TIMEOUT_MS = 120_000;
const BATCH_SIZE = 8;

interface CompanyRow {
  id: string;
  name: string;
  industry: string;
  size: number;
  fiscal_year_start: string;
}

interface SubscriptionRow {
  subscription_id: string;
  vendor: string;
  tool_name: string;
  category: string;
  plan: string;
  price_per_seat_month: number;
  list_price_per_seat_month: number;
  seats_purchased: number;
  annual_cost: number;
  billing_cycle: string;
  contract_start: string;
  renewal_date: string;
  notice_period_days: number;
  auto_renew: number;
  owner_department: string;
  notes: string;
}

interface DepartmentRow {
  department: string;
  total: number;
  active: number;
  left: number;
}

interface EventRow {
  event_id: string;
  date: string;
  type: string;
  subscription_id: string | null;
  summary: string;
  tags: string | null;
}

function isoDate(date: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00.000Z` : date;
}

function money(n: number): string {
  const r = Math.round(n * 100) / 100;
  return `$${r.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(r) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const leftPhrase = (n: number) => (n === 1 ? "1 employee has left" : `${n} employees have left`);

// ---------------------------------------------------------------------------
// Chunk 1 — Fact injection
// ---------------------------------------------------------------------------
function buildChunk1(db: Db): RetainItem[] {
  const company = db.prepare(`SELECT * FROM company`).get() as unknown as CompanyRow;
  const totals = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
              SUM(CASE WHEN status = 'left' THEN 1 ELSE 0 END) AS left
       FROM employees`,
    )
    .get() as unknown as { total: number; active: number; left: number };
  const departments = db
    .prepare(
      `SELECT department,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
              SUM(CASE WHEN status = 'left' THEN 1 ELSE 0 END) AS left
       FROM employees
       GROUP BY department
       ORDER BY department`,
    )
    .all() as unknown as DepartmentRow[];
  const subscriptions = db
    .prepare(`SELECT * FROM subscriptions ORDER BY subscription_id`)
    .all() as unknown as SubscriptionRow[];

  const toolsByDepartment = new Map<string, string[]>();
  for (const s of subscriptions) {
    const list = toolsByDepartment.get(s.owner_department) ?? [];
    list.push(s.tool_name);
    toolsByDepartment.set(s.owner_department, list);
  }

  const items: RetainItem[] = [];

  items.push({
    content:
      `${company.name} (company id: ${company.id}) is a ${company.industry} company with ` +
      `${plural(company.size, "employee")} (size: ${company.size}) and a fiscal year starting ${company.fiscal_year_start}. ` +
      `As of ${AS_OF}, it has ${plural(totals.active, "active employee")} and ${leftPhrase(totals.left)} the company, ` +
      `${plural(totals.total, "employee")} in total across ${plural(departments.length, "department")}: ` +
      `${departments.map((d) => d.department).join(", ")}. ` +
      `It pays for ${plural(subscriptions.length, "software subscription")}.`,
    timestamp: AS_OF,
    context: "company-profile",
    tags: ["fact-injection", "company"],
    metadata: { source: "reknew.db:company", company_id: company.id, as_of: AS_OF },
  });

  for (const dept of departments) {
    const owned = toolsByDepartment.get(dept.department) ?? [];
    items.push({
      content:
        `The ${dept.department} department at ${company.name} has ${plural(dept.total, "employee")} in total: ` +
        `${plural(dept.active, "active employee")} and ${leftPhrase(dept.left)}. ` +
        (owned.length
          ? `${dept.department} owns these subscriptions: ${owned.join(", ")}.`
          : `${dept.department} owns no software subscriptions.`),
      timestamp: AS_OF,
      context: "department-headcount",
      tags: ["fact-injection", "department"],
      metadata: { source: "reknew.db:employees", department: dept.department, as_of: AS_OF },
    });
  }

  for (const s of subscriptions) {
    items.push({
      content:
        `${s.tool_name} is a ${s.category} subscription at ${company.name}, provided by ${s.vendor} on the ${s.plan} plan. ` +
        `${s.tool_name} costs ${money(s.price_per_seat_month)} per seat per month (list price ${money(s.list_price_per_seat_month)} per seat per month) ` +
        `for ${plural(s.seats_purchased, "seat")} purchased, totalling ${money(s.annual_cost)} per year on ${s.billing_cycle.toLowerCase()} billing. ` +
        `The contract started ${s.contract_start} and renews on ${s.renewal_date}, with a ${plural(s.notice_period_days, "day")} notice period; ` +
        `it ${s.auto_renew ? "auto-renews" : "does not auto-renew"}. ` +
        `${s.tool_name} is owned by the ${s.owner_department} department. Notes: ${s.notes}`,
      timestamp: isoDate(s.contract_start),
      context: "subscription-facts",
      tags: ["fact-injection", "subscription"],
      metadata: {
        source: "reknew.db:subscriptions",
        subscription_id: s.subscription_id,
        vendor: s.vendor,
        tool_name: s.tool_name,
        owner_department: s.owner_department,
        renewal_date: s.renewal_date,
      },
    });
  }

  const rules: string[] = [
    `Domain rule for ${company.name}: numbers come from the analysis engine. ` +
      `Hindsight memory is never the system of record for figures — utilisation, waste and savings are computed deterministically from the SQLite usage data, and memory only supplies narrative history such as negotiations, decisions, migrations and contract terms.`,
    `Domain rule: no subscription change (keep, downgrade, cut, consolidate or renegotiate) is made without admin approval. Recommendations are advisory until an admin approves them.`,
    `Domain rule: when a newer dated fact or event contradicts an older fact, the newer dated fact supersedes the older one. Always follow the data and the dated record over older baseline statements, product notes, or claims that a migration or decision is already complete.`,
    `Domain rule: compare each subscription's price per seat per month against its list price. A price below list reflects a negotiated discount on file; a price above list means the price was uplifted at the last renewal and is a renegotiation candidate.`,
    `Domain rule: a subscription only renews or cancels safely inside its notice period — any cancellation or renegotiation decision must be raised before the notice deadline that falls ahead of its renewal date, especially where auto-renew is on.`,
    `Domain rule: individual employee-level usage data is sensitive and admin-only. Department-level aggregates are the shareable grain; never treat a dormant seat for one person as a company-wide conclusion.`,
  ];
  for (const rule of rules) {
    items.push({
      content: rule,
      timestamp: AS_OF,
      context: "domain-rules",
      tags: ["fact-injection", "domain-rule"],
      metadata: { source: "reknew:domain-rules", as_of: AS_OF },
    });
  }

  return items;
}

// ---------------------------------------------------------------------------
// Chunk 3 — Distractor noise (unrelated logs; must never answer subscription Qs)
// ---------------------------------------------------------------------------
const NOISE_TEMPLATES: string[] = [
  "Cafeteria menu update: Thursday lunch is tomato soup with grilled cheese, plus a vegetarian pasta option in the second-floor canteen.",
  "Office event: the annual summer picnic sign-up sheet is pinned by the kitchen noticeboard; volleyball teams form at noon on Friday.",
  "IT helpdesk ticket: the colour printer on floor 2 reports a paper jam; a technician is scheduled to visit at 3pm.",
  "Facilities log: the coffee machine on floor 3 was refilled with beans and descaled this morning.",
  "Office event: yoga classes in the roof terrace move to Tuesdays at 7:30am for the winter season.",
  "IT helpdesk ticket: an employee monitor in meeting room B flickers intermittently; a replacement cable has been ordered.",
  "Facilities log: elevator B is out of service for scheduled maintenance until Friday; use the east staircase.",
  "Cafeteria menu update: the bakery cart now stocks oat-milk lattes and almond croissants on the ground floor.",
  "Office event: lost-property umbrella found near reception; claim it from facilities within two weeks.",
  "IT helpdesk ticket: VPN drops for remote staff in the northern time zone; network team is investigating the gateway.",
  "Facilities log: the bike rack by the loading bay was pressure-washed; please lock bikes inside the marked bays only.",
  "Office event: the book club polls for this month's read; voting closes at the end of the week in the kitchen.",
  "IT helpdesk ticket: a desk phone handset has a faulty mouthpiece on floor 1; a spare handset was delivered.",
  "Facilities log: window cleaning for the south facade is booked for Monday morning; blinds stay down until noon.",
  "Cafeteria menu update: salad bar pricing drops by 10% after 1pm for the rest of the month.",
  "Office event: parking permits for the basement garage renew next month; forms are at the front desk.",
  "IT helpdesk ticket: conference room screen in room 4C shows no signal; the HDMI adapter was swapped.",
  "Facilities log: the water cooler on floor 2 was replaced after a drip was reported by the design studio.",
  "Office event: the charity bake sale raised funds for the food bank; leftover cakes are in the staff kitchen.",
  "IT helpdesk ticket: keyboard tray wobbles at the reception workstation; facilities will tighten it tomorrow.",
  "Facilities log: recycling bins were moved beside the printer alcove after bins overflowed during the office party.",
  "Cafeteria menu update: spicy noodle Friday returns; the chef asks for pre-orders by Thursday evening.",
  "Office event: photographer visits Thursday for updated staff portraits; the sign-up rota is on the intranet noticeboard.",
  "IT helpdesk ticket: badge reader at the side entrance reads slowly; security will recalibrate it this weekend.",
  "Facilities log: HVAC filter change on floor 3 caused a brief warm afternoon; vents reopen by evening.",
  "Office event: tomato seedlings from the rooftop garden are free for staff to take home from reception.",
  "IT helpdesk ticket: an employee's desk lamp stopped working; a low-energy replacement is in the supply cupboard.",
  "Cafeteria menu update: the soup of the day rotates to lentil on Wednesdays for the next six weeks.",
  "Facilities log: package deliveries must now be collected from the mail room within 48 hours.",
  "Office event: the chess ladder in the break room restarts this month; the reigning champion defends on Fridays.",
];

function buildChunk3(): RetainItem[] {
  const start = Date.UTC(2026, 8, 1); // 2026-09-01
  return NOISE_TEMPLATES.map((content, i) => {
    const date = new Date(start + i * 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return {
      content,
      timestamp: isoDate(date),
      context: "noise",
      tags: ["noise", "distractor-noise"],
      metadata: { source: "seed-hindsight:chunk3", noise_index: i, kind: "unrelated-log" },
    };
  });
}

// ---------------------------------------------------------------------------
// Chunk 4 — State mutation (dated events, chronological)
// ---------------------------------------------------------------------------
function buildChunk4(db: Db): RetainItem[] {
  const events = db
    .prepare(`SELECT * FROM events ORDER BY date ASC, event_id ASC`)
    .all() as unknown as EventRow[];
  return events.map((e) => {
    let parsedTags: string[] = [];
    if (e.tags) {
      try {
        const parsed: unknown = JSON.parse(e.tags);
        if (Array.isArray(parsed)) parsedTags = parsed.filter((t): t is string => typeof t === "string");
      } catch {
        parsedTags = [];
      }
    }
    return {
      content: e.summary,
      timestamp: isoDate(e.date),
      context: `event:${e.type}`,
      tags: [...new Set(["state-mutation", e.type, ...parsedTags])],
      metadata: {
        source: "reknew.db:events",
        event_id: e.event_id,
        event_type: e.type,
        subscription_id: e.subscription_id ?? "",
        event_date: e.date,
      },
    };
  });
}

// ---------------------------------------------------------------------------
async function retainInBatches(items: RetainItem[], label: string): Promise<void> {
  const batches = Math.ceil(items.length / BATCH_SIZE);
  for (let b = 0; b < batches; b++) {
    const slice = items.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);
    const res = await retain(slice, { timeoutMs: RETAIN_TIMEOUT_MS });
    console.log(
      `  [${label}] batch ${b + 1}/${batches}: retained ${res.items_count} item(s)` +
        (res.operation_id ? ` (operation ${res.operation_id})` : ""),
    );
  }
}

function usage(): never {
  console.error("Usage: seed-hindsight.ts --chunk 1|3|4|all [--dry-run]");
  process.exit(2);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  let chunk = "all";
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--chunk") chunk = argv[++i] ?? usage();
    else if (arg.startsWith("--chunk=")) chunk = arg.slice("--chunk=".length);
    else usage();
  }
  if (!["1", "3", "4", "all"].includes(chunk)) usage();

  const db = openDb();
  if (!db) {
    console.error(`Database not found at ${config.dbPath} — run: npm run load (in data-gen/)`);
    process.exit(1);
  }

  const builders: Record<string, { label: string; build: () => RetainItem[] }> = {
    "1": { label: "chunk 1 (fact injection)", build: () => buildChunk1(db) },
    "3": { label: "chunk 3 (distractor noise)", build: buildChunk3 },
    "4": { label: "chunk 4 (state mutation)", build: () => buildChunk4(db) },
  };
  const selected = chunk === "all" ? ["1", "3", "4"] : [chunk];

  console.log(
    `Seeding Hindsight bank "${config.hindsightBank}" at ${config.hindsightBaseUrl} ` +
      `(chunk ${chunk}${dryRun ? ", dry-run" : ""}, as of ${AS_OF})`,
  );

  if (!dryRun) {
    await ensureBank({ timeoutMs: RETAIN_TIMEOUT_MS });
    console.log(`  ensured bank "${config.hindsightBank}"`);
  }

  for (const key of selected) {
    const { label, build } = builders[key]!;
    const items = build();
    if (dryRun) {
      console.log(`\n[${label}] ${items.length} item(s) would be retained:`);
      for (const item of items.slice(0, 3)) {
        const ts = item.timestamp instanceof Date ? item.timestamp.toISOString() : item.timestamp;
        console.log(`  - (${ts ?? "no timestamp"} | ${item.context ?? "-"}) ${item.content.slice(0, 220)}`);
      }
      if (items.length > 3) console.log(`  ... and ${items.length - 3} more`);
    } else {
      console.log(`\n[${label}] retaining ${items.length} item(s) in batches of ${BATCH_SIZE}...`);
      await retainInBatches(items, label);
    }
  }
  console.log(dryRun ? "\nDry-run complete — nothing was sent to Hindsight." : "\nSeeding complete.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
