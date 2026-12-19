# RE-KNEW — Operations Log

Last updated: 2026-12-19 · Branch: `main` · Working tree: clean at time of writing
(`ops.md` itself is the only new file from this update)

## 1. What we're building

RE-KNEW is an AI tool that helps a business manage its software subscriptions:
measure tool usage and employee productivity, and decide per tool whether to
**keep**, **downgrade** (right-size seats), **cut**, **consolidate**, or
**renegotiate**. Numbers come from deterministic code; judgement comes from an
LLM (Groq) plus long-term memory (Hindsight Cloud). No subscription change is
made without admin approval.

## 2. Locked architecture decisions

- **Memory:** Hindsight Cloud, base URL `https://api.hindsight.ai`, one bank per
  company (`bank_id = companyId`, demo company: `northwind`). No self-hosting.
  Operations used: `retain` (store), `recall` (retrieve, no LLM), `reflect` (optional).
- **LLM:** Groq (OpenAI-compatible), backend only. Model ID from `.env`
  (`GROQ_MODEL`, currently `openai/gpt-oss-120b`) — never hardcoded in code
  (Groq deprecated its Llama developer models in 2026; model IDs must stay swappable).
- **Source of truth for numbers:** SQLite (`data-gen/out/reknew.db`), loaded from the
  synthetic dataset. Hindsight is never the system of record for figures — only for
  narrative history (negotiations, decisions, migrations, contracts).
- **Core principle:** numbers from code, judgement from LLM + memory. The LLM never
  invents savings; the analysis engine computes them.
- **Keys:** server-side only, in root `.env` (gitignored). `.env.example` documents the
  variable names. As of 2026-12-19: `GROQ_API_KEY` ✅ set, `HINDSIGHT_API_KEY` ✅ set,
  `GROQ_MODEL` ✅ set, `PORT` ✅ set. Values are never committed or logged.
- **Data grain:** monthly snapshots per employee × tool. Tool stats are derived by
  aggregation, not stored. Employee-level visibility is admin-only (sensitive data).

## 3. Core methodology (design blueprint)

Instead of dumping the whole dataset into context at once, knowledge is fed to the
agent in sequential chunks across spaced sessions:

1. **Fact Injection (Chunk 1)** — baseline entities, rules, core facts.
2. **Distractor Noise (Chunk 2)** — unrelated logs after a time gap; tests noise filtering.
3. **State Mutation (Chunk 3)** — updates/contradictions; newer dated facts supersede
   older ones, temporal order preserved.
4. **Cold Recall Evaluation (Session 4)** — fresh session, empty short-term context.
   Multi-hop recall, conflict resolution, temporal reasoning, and abstention tests
   (unknown → "no record", never hallucinate). This is the proof of persistent memory.

## 4. Repository layout

```
src/            React frontend (Vite + TS + Tailwind v4 + React Router + Recharts)
data-gen/       Deterministic synthetic dataset generator (seeded, see §6)
server/         Backend API skeleton (Node/TS, built-in node:sqlite)
plan.md         Original product/architecture plan
ops.md          This file — status log and remaining work
.env            Local secrets (gitignored — never commit)
.env.example    Key names and defaults
```

## 5. Done — frontend (`src/`)

- Routes: public `/`, `/login`, `/signup`; protected `/app/*` — dashboard, assistant,
  company, tools, tools/:id, analytics, renewals, recommendations, reports, settings
  (`src/App.tsx`). Guards are a `localStorage` flag — **fake auth, prototype only**.
- Assistant page currently answers via a hardcoded keyword matcher (`buildResponse()`
  in `src/pages/AssistantPage.tsx`) and fake `setTimeout` — **to be replaced by the real API (Phase 7)**.
- All data displayed comes from `src/data/sampleData.ts` mocks — **to be replaced by backend data (Phase 7)**.
- A teammate restyled the UI (botanical mist/tangerine theme, commit `bbab514`); do not
  fight their styling work when wiring the frontend.

## 6. Done — dataset generator (`data-gen/`)

Deterministic (mulberry32, seed `42`, `Math.random` never used; `--seed` overridable).
Run from `data-gen/` or repo root (root scripts delegate):

```
npm run gen       # writes out/company.json, employees.csv, subscriptions.csv,
                  #        usage_monthly.csv, events.jsonl, answer_key.json
npm run validate  # invariant checks + archetype table; exits non-zero on failure
npm run load      # loads into out/reknew.db (gitignored — regenerable)
```

- **Scale:** 1 company (Northwind Technologies, B2B SaaS, 150 employees: 135 active,
  15 leavers), 7 departments, 29 tools, 12 monthly snapshots (2025-12 → 2026-11;
  "today" = 2026-12-19), 13,859 employee×tool×month usage rows, 60 events.
- **Archetypes (one per tool, known correct answer in `answer_key.json`):**
  keep 11, downgrade 5, cut 4, consolidate 5 (3 overlap groups: chat/video/PM),
  renegotiate 4. Validation: **0 failures** — every tool's measured latest-3-month
  utilization lands in its target range.
- **Planted traps:** (1) leavers still holding licenses (13 rows: Slack/Notion/Dropbox),
  (2) ramping tool ClickUp — low early usage is not waste, (3) seasonal QuickBooks
  with quarter-end spikes, (4) Zoom→Teams migration claimed complete while Zoom usage
  stays high (follow the data), (5) low-cost Evernote — savings too small to act on,
  (6) 4 renegotiate tools priced above list (Okta, ServiceNow, Datadog, Workday).
- **Loader:** uses Node's built-in `node:sqlite` (`DatabaseSync`, needs Node ≥ 22.5)
  because `better-sqlite3` cannot build on this machine. Tables: `company`,
  `employees`, `subscriptions`, `employee_tool_usage`, `events` — PKs, FKs, indexes on
  `(subscription_id, month)` and `(employee_id, month)`. `answer_key.json` is **never**
  loaded into the app database and must never be read by the app at runtime.
- **Determinism verified:** two consecutive `gen` runs produce byte-identical outputs.
- Known limitations: licenses are re-drawn monthly (individual assignment flickers;
  tool aggregates unaffected); Slack/Teams `seats_purchased` (250) exceed headcount;
  contract-type events are thin (2 of 60).

## 7. Done — backend skeleton (`server/`)

Node/TypeScript, no framework/native dependencies (`tsx` dev only). Reads the root
`.env` (values never logged) and opens `data-gen/out/reknew.db` read-only via
`node:sqlite`. Verified live, then stopped:

- `GET /health` → `{ ok, db, groqConfigured, groqModel, hindsightConfigured }`
- `GET /api/dataset/summary` → company, counts (150 / 135 / 15 / 29 / 13,859 / 60),
  per-tool latest-3 utilization
- `GET /api/subscriptions` · `GET /api/employees?limit=&offset=` (limit capped at 200)

Run: `cd server && npm install && npm run dev` (port from `.env`, default 3001).
`npm run typecheck` is clean.

## 8. Git state

Remote: `origin` = `github.com/niharika9nx/HWH`. Recent history:

```
bbab514 Apply botanical mist and tangerine theme
f23bd3e Add backend skeleton reading the synthetic dataset
99fb06e Add deterministic synthetic dataset generator
b2445ff Clean up UI text and fix encoding issues
b6649b3 Added .env.example
1159781 UI updates
d2379c4 Added plan.md
c11b01c Remove duplicate my-app Vite scaffold
```

Note: commits land from multiple people/agents. **Fetch/rebase before pushing**
(push was rejected once mid-session and integrated cleanly). Never commit `.env`
or `data-gen/out/*.db` (both gitignored).

## 8b. Progress 2026-12-19 (uncommitted)

- **Phase 1/3/4 done:** `server/src/hindsight.ts` (official `@vectorize-io/hindsight-client`),
  `npm run seed:hindsight -- --chunk 1|3|4|all [--dry-run]` (43 facts, 30 noise, 60 events — all
  retained to bank `northwind`), `npm run hindsight:check` (recall returns known facts).
- **Phase 2 done:** `server/src/engine.ts` + `/api/engine/{summary,tools,tools/:id,recommendations,employees,employees/:id}`.
  `npm run eval:engine` → **28/29** categories and savings match. Only miss: Evernote — the answer key
  hand-codes it as keep, while Trello (cheaper) and LastPass are cut; no data rule satisfies both.
- **Phase 5 done:** `POST /api/chat` (`server/src/chat.ts`): engine facts + recall → Groq JSON; tables/cards
  built by code; replies whose figures aren't in the facts are rejected → deterministic fallback (also on
  Groq 429). Turns and approve/reject decisions (`POST /api/recommendations/:id/decision`) are retained.
  Spot checks pass: Zoom conflict → keep (follows data), unknown tool → "no record", noise never surfaces.
- **Phase 7 mostly done:** Vite proxy; Dashboard, Tools, ToolDetail, Renewals, Recommendations, Assistant
  read the API; new Employees list + drill-down (`/app/employees`). Still on sampleData: Reports, Company.
- Not done: Phase 6 eval harness (formal multi-hop/temporal/abstention sets), Phase 8 hardening.
  Decision status is in-memory on the server (resets on restart).

## 8c. Production pass 2026-12-19 (uncommitted)

- No sample data left: `src/data/sampleData.ts` deleted; every page reads the API. Landing hero shows
  the demo dataset's real computed figures, labelled as an example.
- Real auth (scrypt + HttpOnly cookie sessions), all data routes protected, signup closes after the
  first admin (`ALLOW_SIGNUP=true` to keep open). App state in `server/data/app.db`.
- Decisions persisted with who/when; memory write is async. Chat answers are no longer retained
  (they were being recalled as "facts"); decisions still are.
- `npm start` serves the built frontend from the API server. Rate limits, security headers, same-origin CORS.
- Tests: `npm test` (14 API tests + engine eval 28/29), `npm run test:e2e` (21 browser steps). All green.

## 8d. Agent fix 2026-12-20

- Tool-calling agent (`server/src/agent/`): deterministic router and pre-fetch, nine data tools, compute_savings for every
  total, a grounding check with one repair round, then a labelled data-only fallback. Follow-up resolution uses the tools
  of the previous answer. Off-topic and unknown products are answered by rules.
- Engine evidence states passed notice deadlines; the negotiation email no longer says "act before" a passed date.
- gpt-oss quirk: it sometimes "calls" a `json` tool for its final answer. Groq returns 400 `tool_use_failed`, and the answer is recovered from `failed_generation`.
- Fresh memory bank `northwind-v2`, seeded with `--chunk all`. Chat turns are no longer retained.
- UI: history sent with each question, clickable suggestion chips, "Data-only answer" badge, attachment UI removed.
- Tests: `npm test` 29 (API 15 + agent 14) with the engine eval at 28/29, e2e 23/23, and `eval:agent` (live).
  Last live runs: all categories passed when not rate-limited. The only failures were 8k TPM rate limits on the free tier.

## 9. Remaining work (phase plan)

- **Phase 1 — Fact Injection.** Hindsight seed script: retain Chunk 1 to bank
  `northwind` — company + departments, all 29 tools (cost/seats/renewal/plan/notes),
  department-level employee aggregates, domain rules. Do **not** retain all 13,859 usage
  rows (engine serves numbers from SQLite). *Gate: recall returns known facts
  (e.g. a tool's last negotiation discount, its owner department).*
- **Phase 2 — Analysis engine.** Deterministic SQL/TS over SQLite: utilization
  (latest-3), waste $, dormancy, trends, renewal urgency, overlap groups, dormant
  seats per employee, cost per employee → typed facts + draft recommendations.
  *Gate: engine output matches `answer_key.json` archetypes/traps.*
- **Phase 3 — Distractor Noise.** Templated unrelated logs retained as a separate
  later batch. *Gate: noise never surfaces in subscription answers (recall precision).*
- **Phase 4 — State Mutation.** Retain `events.jsonl` (60 events) chronologically as
  dated updates superseding baseline facts. *Gate: conflict queries (Trap 4) resolve
  to the data-backed, correctly-dated answer.*
- **Phase 5 — Chat endpoint.** `POST /api/chat`: engine facts + Hindsight `recall` →
  Groq structured reply in the existing `ChatMessage.meta` shape (cards/table/bullets/
  actions) → `retain` the turn. Deterministic fallback when Groq/Hindsight is down.
  Keys stay server-side. *Gate: suggested prompts cite facts, invent no numbers.*
- **Phase 6 — Cold Recall Evaluation.** Eval harness, fresh session per test, zero
  chat history: multi-hop, conflict-resolution, temporal, and abstention sets built
  from `answer_key.json`. *Gate: pass thresholds per category, reported as a table.*
- **Phase 7 — Frontend wiring.** AssistantPage: replace `buildResponse()`/fake timers
  with the API; memory panel shows live recalled facts. New **Employees page**
  (`/app/employees`) with sidebar entry in `src/layouts/AppLayout.tsx` (after Company
  Profile, `Users` icon): employee list → drill-down (tools, utilization, dormant
  seats, cost). Recommendations page reads engine output; approve/reject retained
  back to Hindsight (learning loop). *Gate: full demo path works in the browser.*
- **Phase 8 — Demo hardening.** Rate-limit/error handling, one scripted end-to-end
  run of Chunks 1→4 as the demo narrative.

Prerequisites all met (keys present, dataset validated, backend skeleton live) —
**Phase 1/2 can start immediately.**

## 10. How to run everything

```
# Frontend (repo root)
npm install && npm run dev        # Vite dev server
npm run build                     # tsc -b && vite build
npm run lint                      # tsc --noEmit

# Dataset (repo root or data-gen/)
npm run gen && npm run validate && npm run load

# Backend (server/)
npm install && npm run dev        # http://localhost:3001 (PORT in .env)
```

Requires Node ≥ 22.5 (built-in `node:sqlite`). Frontend `dist/` and
`tsconfig.tsbuildinfo` are build artifacts and gitignored.
