# RE-KNEW synthetic dataset generator

Deterministic synthetic dataset for RE-KNEW (AI software-subscription management tool).
This replaces `src/data/sampleData.ts` as the single source of truth. All numbers come from
seeded code — nothing is invented by hand or by an LLM.

## Layout
```
data-gen/
  config/archetypes.json     # per-tool story definitions (editable)
  config/company.json        # company profile, departments, headcount weights
  src/generate.ts            # main generator, seeded (mulberry32)
  src/validate.ts            # invariant checks
  src/load-sqlite.ts         # loads CSV/JSON into SQLite
  src/events.ts              # narrative event generation (template-based)
  src/rng.ts                 # seeded mulberry32 PRNG
  src/types.ts               # shared TS types
  out/                       # generated files (committed)
  README.md
```

## npm scripts (run from `data-gen/`)
- `npm run gen` — generate `out/*.csv`, `out/*.json`, `out/events.jsonl`.
  Default seed `42`; override with `npm run gen -- --seed 123`.
- `npm run validate` — run invariant checks; prints an archetype table; exits non-zero on failure.
- `npm run load` — load CSV/JSON into `out/reknew.db` (Node built-in `node:sqlite`).
- The same three scripts also work from the repo root (`npm run gen` etc.), where they delegate to this folder.

Byte-identical output is guaranteed for the same seed: no `Math.random` is used anywhere.

## How to run
```
# from data-gen/
npm install
npm run gen          # seed 42
npm run validate
npm run load
npm run gen -- --seed 7   # different seed, fully deterministic
```

## Output schema (CSV unless noted; snake_case columns)

| File | Contents |
|------|----------|
| `out/company.json` | id, name, industry, size, fiscal_year_start, departments[] |
| `out/employees.csv` | employee_id, name, email, department, role, status (active\|left), start_date, end_date |
| `out/subscriptions.csv` | subscription_id, vendor, tool_name, category, plan, price_per_seat_month, list_price_per_seat_month, seats_purchased, annual_cost, billing_cycle, contract_start, renewal_date, notice_period_days, auto_renew, owner_department, notes |
| `out/usage_monthly.csv` | employee_id, subscription_id, month (YYYY-MM), license_assigned (0/1), active_days, logins, last_active_date. Grain = employee × tool × month. Rows where a license is assigned or the person used the tool. |
| `out/events.jsonl` | One JSON per line: event_id, date, type, subscription_id (nullable), summary, tags[]. 40–60 events. |
| `out/answer_key.json` | Per subscription: expected_category, expected_seats_to_remove, expected_annual_savings, rationale, archetype, traps[]. Testing only. |
| `out/reknew.db` | SQLite (from `npm run load`). tables: company, employees, subscriptions, employee_tool_usage, events. `answer_key.json` is NOT loaded. |

### month format
The frontend `monthlyUsageTrend` shape (`{month, active}`) is produced by aggregating `usage_monthly.csv` grouped by `subscription_id` + `month` (count of employees with `active_days > 0`), so no separate trend file is needed.

## Archetypes (each tool gets exactly one)
- **keep** (~8): 80%+ utilisation, stable trend, fair price.
- **downgrade** (~5): enterprise plan, ~35–45% of seats actively used, small power-user group.
- **cut** (~4): under 15% utilisation, declining, a replacement exists.
- **consolidate** (~3 groups of 2–3 tools): one wins, others can go (chat, video, PM).
- **renegotiate** (~4): high usage, renewal <60 days, price rose at last renewal, prior discount on file.

## Traps (listed in `answer_key.traps`)
1. Leavers still holding licenses (≥3 tools: Slack, Notion, Dropbox).
2. Newly adopted ramping tool — low utilisation is **not** waste → keep/wait (ClickUp).
3. Seasonal finance tool with quarter-end spikes — naive monthly average misleads (QuickBooks).
4. Memory-vs-data conflict: event claims "migration Zoom → Teams completed" but Zoom still widely used → follow the data (Zoom stays keep).
5. Low-cost, low-utilisation tool — savings too small to matter → keep / low priority (Evernote).
6. Price/seat far above what list-price discount history justifies → renegotiate evidence (Okta, ServiceNow, Datadog, Workday).

Every renegotiate and consolidate archetype has at least one supporting event; trap 4 has its conflicting event.

## ⚠️ answer_key.json
This file is for testing only. The application must **never** read `answer_key.json` at runtime. It is not loaded into `reknew.db`.

## How to add a new tool
1. Add a tool object to `config/archetypes.json` (id, vendor, name, category, prices, seats, dates, archetype, trend, affinity per department).
2. Add its expected answer to `buildAnswerKey` in `src/generate.ts` if it needs a custom rule (or it follows its archetype default).
3. Run `npm run gen && npm run validate && npm run load`.
4. Update this README's archetype/trap counts if you change the mix.

## Generation notes
- Per-tool `affinity` in `archetypes.json` gives each department a `license_prob` (chance an
  employee is assigned a seat that month). Utilisation is driven by the tool's `pUtil`
  (per archetype), modified by its trend (flat/declining/ramping) and seasonality.
- Dormant seats are not a separate parameter: they emerge from `(1 - pUtil)` — assigned
  employees who are inactive in a month get 0–1 active days.
- Trap 1 (leavers holding licenses) is planted explicitly for Slack, Notion, and Dropbox:
  license-only rows (0 active days) for 1–2 months after `end_date`. The validator allows
  those rows but rejects any *active* use after `end_date` or before `start_date`.

## Determinism
`src/rng.ts` implements mulberry32. All random draws flow through a single seeded PRNG passed through the pipeline. Same seed → byte-identical files. `Math.random` is banned (enforced by convention; none is used).

## Dependencies
`tsx`, `typescript` only (devDependencies). CSV is written/parsed without extra dependencies.
The SQLite loader uses Node's built-in `node:sqlite` (`DatabaseSync`, Node ≥ 22.5) instead of
`better-sqlite3`, which cannot build in some environments (no Visual C++ toolchain / prebuilds).
It produces the same database (tables, primary keys, foreign keys, indexes).
