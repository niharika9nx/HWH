import { mulberry32 } from "./rng.js";
import type { ToolDef, Employee, SubscriptionRow, UsageRow, Event } from "./types.js";

// Narrative events generated from templates filled with facts from the data.
// All numbers (dates, prices, percentages, vendors) come from the generated data,
// so they always match. No free-form LLM text.

const TYPES: Event["type"][] = [
  "negotiation","decision","migration","onboarding","contract","approval","rejection","incident",
];

function pick<T>(prng: ReturnType<typeof mulberry32>, arr: T[]): T {
  return arr[Math.floor(prng.next() * arr.length)];
}
function bool(prng: ReturnType<typeof mulberry32>, p: number): boolean {
  return prng.next() < p;
}

function monthName(iso: string): string {
  const m = Number(iso.slice(5, 7));
  const names = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return names[m - 1];
}
function fmtPct(x: number): string {
  return `${Math.round(x * 100)}%`;
}
function fmtMoney(x: number): string {
  return `$${x.toLocaleString()}`;
}

function withinWindow(date: string): string {
  const { y, m, d } = parseYmdT(date);
  let yy = y;
  const day = Math.min(d, 28);
  while (ymdT(yy, m, day) < "2024-12-20") yy++;
  return ymdT(yy, m, day);
}

export function generateEvents(
  prng: ReturnType<typeof mulberry32>,
  employees: Employee[],
  tools: ToolDef[],
  subscriptions: SubscriptionRow[],
  rows: UsageRow[],
  months: string[],
  today: string,
): Event[] {
  const events: Event[] = [];
  let counter = 0;
  const nextId = () => `evt-${String(++counter).padStart(4, "0")}`;

  const subById = new Map(subscriptions.map((s) => [s.subscription_id, s]));
  const toolById = new Map(tools.map((t) => [t.id, t]));

  // utilisation per tool in latest month (active_days>=2 / assigned)
  const latestMonth = months[months.length - 1];
  const bySubMonth = new Map<string, Map<string, UsageRow[]>>();
  for (const r of rows) {
    let m = bySubMonth.get(r.subscription_id);
    if (!m) { m = new Map(); bySubMonth.set(r.subscription_id, m); }
    let arr = m.get(r.month);
    if (!arr) { arr = []; m.set(r.month, arr); }
    arr.push(r);
  }
  const utilLatest: Record<string, number> = {};
  for (const t of tools) {
    const r3 = bySubMonth.get(t.id)?.get(latestMonth) || [];
    const assigned = r3.filter((r) => r.license_assigned === 1).length;
    const used = r3.filter((r) => r.license_assigned === 1 && r.active_days >= 2).length;
    utilLatest[t.id] = assigned === 0 ? 0 : used / assigned;
  }

  const add = (date: string, type: Event["type"], subId: string | null, summary: string, tags: string[]) => {
    events.push({ event_id: nextId(), date, type, subscription_id: subId, summary, tags });
  };

  const activeDepts = employees.filter((e) => e.status === "active").length;

  // --- Contract / onboarding events for each tool (deterministic subset) ---
  for (const t of tools) {
    const sub = subById.get(t.id)!;
    // contract terms event
    if (bool(prng, 0.6)) {
      const date = withinWindow(t.contract_start);
      add(date, "contract", t.id,
        `${t.tool_name} (${t.vendor}) on ${t.billing_cycle.toLowerCase()} billing: ${sub.seats_purchased} seats purchased, ` +
        `notice period ${sub.notice_period_days} days, auto-renew ${sub.auto_renew}.`,
        ["contract", t.category]);
    }
    // onboarding
    if (bool(prng, 0.5)) {
      const date = withinWindow(t.contract_start);
      const dept = t.owner_department;
      const deptHeadcount = employees.filter((e) => e.department === dept).length;
      add(date, "onboarding", t.id,
        `Initial rollout of ${t.tool_name} to ${dept} (${deptHeadcount} employees). ` +
        `Owner department: ${dept}.`,
        ["onboarding", t.category]);
    }
  }

  // --- Negotiations (price/discount/term) ---
  for (const t of tools) {
    const sub = subById.get(t.id)!;
    if (!bool(prng, 0.4)) continue;
    // pick a date before renewal
    const { y: ry, m: rm } = parseYmdT(sub.renewal_date + "-01");
    let ny = ry, nm = rm - 6;
    while (nm <= 0) { nm += 12; ny--; }
    let date = ymdT(ny, nm, 15);
    while (date > "2026-12-19") { ny--; date = ymdT(ny, nm, 15); }
    const discount = sub.list_price_per_seat_month > 0 ? Math.max(0, Math.round((1 - sub.price_per_seat_month / sub.list_price_per_seat_month) * 100)) : 0;
    const term = prng.pick(["1-year","2-year","3-year"]);
    add(date, "negotiation", t.id,
      `Negotiated ${t.tool_name} renewal with ${t.vendor}: ${discount > 0 ? discount + "% discount" : "list price (no discount)"} on a ${term} term. ` +
      `Current price ${fmtMoney(sub.price_per_seat_month)}/seat/mo (list ${fmtMoney(sub.list_price_per_seat_month)}).`,
      ["negotiation", "pricing", t.category]);
  }

  // --- Decisions (adopt/reject) ---
  const decisions: Array<{ tool: ToolDef; date: string; kind: "adopt" | "reject"; summary: string }> = [];
  for (const t of tools) {
    if (!bool(prng, 0.35)) continue;
    const date = withinWindow(t.contract_start);
    const kind = bool(prng, 0.8) ? "adopt" : "reject";
    if (kind === "adopt") {
      decisions.push({ tool: t, date, kind,
        summary: `Adopted ${t.tool_name} (${t.vendor}) for ${t.owner_department}; plan ${t.plan} at ${fmtMoney(t.price_per_seat_month)}/seat/mo.` });
    } else {
      decisions.push({ tool: t, date, kind,
        summary: `Rejected enterprise upgrade for ${t.tool_name}; insufficient utilisation to justify the uplift.` });
    }
  }
  for (const d of decisions) {
    add(d.date, "decision", d.tool.id, d.summary, ["decision", d.tool.category]);
  }

  // --- Migrations ---
  // Trap 4: conflicting migration event for zoom -> Teams claimed complete but Zoom still used.
  const zoom = toolById.get("zoom");
  const teams = toolById.get("teams");
  if (zoom && teams) {
    add("2026-06-15", "migration", zoom.id,
      `Migration from Zoom to Microsoft Teams declared complete by IT; internal meetings moved to Teams.`,
      ["migration", "communication"]);
    // supporting decision for Teams as winner
    add("2026-05-01", "decision", teams.id,
      `Decision: standardise internal meetings on Microsoft Teams; Zoom retained for external calls only.`,
      ["decision", "communication"]);
  }
  // Dropbox -> Google Drive migration (dropbox is downgrade/cut-ish)
  const dropbox = toolById.get("dropbox");
  if (dropbox) {
    add("2026-05-10", "migration", dropbox.id,
      `Primary file storage migrated from Dropbox Business to Google Workspace Drive; Dropbox retained for legacy archives.`,
      ["migration", "storage"]);
  }
  // Confluence -> Notion migration (supports cut of Confluence)
  const confluence = toolById.get("confluence");
  const notion = toolById.get("notion");
  if (confluence && notion) {
    add("2025-09-30", "migration", confluence.id,
      `Engineering wiki migrated from Confluence to Notion; Confluence retained for read-only legacy archives.`,
      ["migration", "project_management"]);
  }
  // LastPass -> 1Password migration
  const lastpass = toolById.get("lastpass");
  const onepassword = toolById.get("onepassword");
  if (lastpass && onepassword) {
    add("2025-11-15", "migration", lastpass.id,
      `Credential store migrated from LastPass to 1Password; LastPass licences retained for departing employees only.`,
      ["migration", "security"]);
  }
  // Trello -> Jira migration
  const trello = toolById.get("trello");
  const jira = toolById.get("jira");
  if (trello && jira) {
    add("2026-03-31", "migration", trello.id,
      `Marketing Kanban boards migrated from Trello to Jira; Trello sunset.`,
      ["migration", "project_management"]);
  }
  // Evernote -> Notion migration
  const evernote = toolById.get("evernote");
  if (evernote && notion) {
    add("2026-01-31", "migration", evernote.id,
      `Legacy notes migrated from Evernote to Notion; Evernote kept for a few long-tenured users.`,
      ["migration", "productivity"]);
  }

  // --- Approvals / rejections ---
  for (const t of tools) {
    if (!bool(prng, 0.25)) continue;
    const kind = bool(prng, 0.7) ? "approval" : "rejection";
    const date = withinWindow(t.contract_start);
    if (kind === "approval") {
      add(date, "approval", t.id,
        `Approved ${t.seats_purchased} seats of ${t.tool_name} (${t.vendor}) for ${t.owner_department}; annual cost ${fmtMoney(t.seats_purchased * t.price_per_seat_month * 12)}.`,
        ["approval", t.category]);
    } else {
      add(date, "rejection", t.id,
        `Rejected additional seats for ${t.tool_name}; current utilisation does not justify expansion.`,
        ["rejection", t.category]);
    }
  }

  // --- Incidents ---
  for (const t of tools.slice(0, 8)) {
    if (!bool(prng, 0.3)) continue;
    const date = ymdT(2026, prng.range(1, 11), prng.range(1, 28));
    add(date, "incident", t.id,
      `${t.tool_name} service incident on ${date} affected ${prng.range(5, 40)} users; no data loss.`,
      ["incident", t.category]);
  }

  // --- Renegotiate supporting events (each renegotiate needs >=1 supporting event) ---
  const renegotiateTools = tools.filter((t) => t.archetype === "renegotiate");
  for (const t of renegotiateTools) {
    const sub = subById.get(t.id)!;
    // prior discount event
    const { y: ry, m: rm } = parseYmdT(sub.renewal_date + "-01");
    let by = ry, bm = rm - 18;
    while (bm <= 0) { bm += 12; by--; }
    const priorDisc = prng.range(8, 18);
    const priorTerm = prng.pick(["2-year","3-year"]);
    add(ymdT(by, bm, 10), "negotiation", t.id,
      `Prior ${t.vendor} negotiation for ${t.tool_name} secured a ${priorDisc}% multi-year discount (${priorTerm} term).`,
      ["negotiation", "pricing", "renegotiate_evidence", t.category]);
    // price uplift event at last renewal
    add(ymdT(ry - 1, rm, 10), "negotiation", t.id,
      `${t.vendor} proposed a price uplift at the last renewal before ${sub.renewal_date} for ${t.tool_name}; ` +
      `current seat price ${fmtMoney(sub.price_per_seat_month)} vs list ${fmtMoney(sub.list_price_per_seat_month)}.`,
      ["negotiation", "uplift", "renegotiate_evidence", t.category]);
  }

  // --- Consolidate supporting events (each consolidate tool needs >=1 supporting event) ---
  const consolidateTools = tools.filter((t) => t.archetype === "consolidate");
  for (const t of consolidateTools) {
    const winner = toolById.get(t.winner ?? "") || null;
    add("2026-04-01", "decision", t.id,
      `Consolidation review: ${t.tool_name} overlaps with ${winner?.tool_name} (${winner?.category}). ` +
      `Utilisation of ${t.tool_name} is ${fmtPct(utilLatest[t.id] || 0)}; ${winner?.tool_name} is the standard.`,
      ["decision", "consolidation", t.category]);
  }

  // --- Shuffle deterministically for variety but keep stable order ---
  // We already inserted in a deterministic order; keep as-is.

  // Trim to 40-60 events: if too many, drop a deterministic subset; if too few, add general company events.
  if (events.length > 60) {
    const isFiller = (e: Event) =>
      !e.tags.includes("renegotiate_evidence") &&
      !e.tags.includes("consolidation") &&
      e.type !== "migration" &&
      (e.type === "contract" || e.type === "onboarding" || e.type === "approval" || e.type === "incident");
    const dropOrder: Array<Event["type"]> = ["contract", "onboarding", "approval", "incident"];
    let progressed = true;
    while (events.length > 60 && progressed) {
      progressed = false;
      for (const dt of dropOrder) {
        if (events.length <= 60) break;
        const floor = dt === "incident" ? 1 : 2;
        if (events.filter((e) => e.type === dt).length <= floor) continue;
        for (let i = events.length - 1; i >= 0; i--) {
          if (events[i].type === dt && isFiller(events[i])) { events.splice(i, 1); progressed = true; break; }
        }
      }
    }
    if (events.length > 60) events.length = 60;
  }
  while (events.length < 40) {
    const t = pick(prng, tools);
    const date = ymdT(2026, prng.range(1, 11), prng.range(1, 28));
    add(date, "approval", t.id,
      `Quarterly licence true-up reviewed for ${t.tool_name}; no change to seat count.`,
      ["approval", t.category]);
  }

  return events;
}

// ---- small local date helpers (avoid clashing with generate.ts names) ----
function parseYmdT(s: string): { y: number; m: number; d: number } {
  const [y, m, d] = s.split("-").map(Number);
  return { y: y!, m: m!, d: d! };
}
function ymdT(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
