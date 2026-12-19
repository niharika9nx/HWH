# RE-KNEW — Plan

## What we're building

An AI tool that helps businesses manage software subscriptions: measure tool
usage and productivity, and decide per tool whether to **keep**, **downgrade**
(right-size seats), **cut**, **consolidate**, or **renegotiate**. An LLM agents
with long-term memory (Hindsight) so recommendations use the company's history
— past negotiations, decisions, migrations — validated against current usage
data. No subscription change is made without admin approval.

## Locked decisions

- **Memory:** Hindsight Cloud, one bank per company (`bank_id = companyId`).
  No self-hosting/Docker.
- **LLM:** Groq, used only by our backend for chat/reasoning. Key lives
  server-side in `.env` (already gitignored), never in the browser.
  Model IDs are env-configured, never hardcoded in components
  (`openai/gpt-oss-120b` is the starting candidate).
- **Data:** a synthetic dataset supplied by the team (pending) becomes the
  single source of truth, replacing `src/data/sampleData.ts`.
- **Source of truth for numbers:** structured store (SQLite for MVP).
  Hindsight is never the system of record for figures — only for narrative
  history (negotiations, decisions, migrations, contract terms).

## Data model

Current state: only aggregates exist (`Company.employees` is a count,
usage is per-department). Target:

- `Company` — profile, departments (exists).
- `Employee` — id, name, email (unique key), department, role, status.
- `Subscription` / tool — vendor, plan, cost, seats total, renewal and
  cancellation dates, notes, negotiation history (exists).
- `EmployeeToolUsage` — employeeId × subscriptionId × month: license
  assigned?, active days/logins, last active date.
- `Recommendation` — category (`keep | downgrade | cut | consolidate |
  renegotiate`), evidence, memory context, estimated impact, confidence,
  status (exists).
- Events — onboarding facts, negotiation outcomes, approve/reject decisions,
  uploads. Retained in Hindsight as dated narrative facts.

Rules:

- **Grain:** monthly snapshots per employee×tool (matches existing
  `monthlyUsageTrend`), not raw daily events.
- **Tool stats** (`/tools`, `/analytics`) are derived by aggregation from
  usage rows (seats used, utilization %, waste $, department breakdown),
  not stored separately.
- **Personal metrics:** utilization per employee×tool (active days ÷ working
  days), dormant-seat flag (assigned but rarely/never active → reclaim
  candidate), cost per employee. Admin-only visibility — individual data is
  sensitive.
- **Hindsight retain scope:** company/tool facts + decisions + documents;
  employee-level facts only when notable (dormant seats, anomalies), not
  every usage row.

Dependency: the Employees features need the synthetic dataset to contain
employee×tool rows; department aggregates alone ship a limited page.

## Architecture

```
React frontend (existing)
        │  HTTPS — API keys never in the browser
        ▼
Backend API (new, Node/TS)
  ├── Dataset store (SQLite) — company, employees, tools, usage, recommendations
  ├── Analysis engine — DETERMINISTIC math, no LLM:
  │     utilization %, waste $, usage trends, renewal urgency, overlap groups,
  │     dormant seats, cost per employee
  ├── Groq LLM — reasoning over computed facts + recalled memories,
  │     structured output matching the existing ChatMessage meta shape
  └── Hindsight Cloud client — retain / recall per company bank
```

Core principle: **numbers from code, judgement from LLM + memory.** The LLM
never invents savings figures; the engine computes them.

Chat flow: user asks → backend computes current facts → Hindsight `recall` →
Groq reasons over facts + memories → structured reply (cards/table/actions)
→ `retain` the turn. Deterministic fallback if LLM/Hindsight is unavailable,
so the demo never dies.

## Pages

Existing: Landing, Login, Signup, Dashboard, AI Assistant, Company Profile,
Software Tools, Tool Detail, Analytics & Insights, Renewals & Alerts,
AI Recommendations, Reports, Settings.

New:

- **Employees** (`/app/employees`): employee list → drill-down (tools used,
  utilization, unused/dormant seats, cost per employee). Sidebar entry in
  `src/layouts/AppLayout.tsx` nav array (after Company Profile, `Users` icon),
  route in `src/App.tsx` under the protected `/app` layout.

## Build order

1. **Ingest dataset** — parse into the data model above; SQLite schema + seed.
2. **Backend skeleton** — Node/TS API, `.env` (Groq key, Hindsight Cloud key),
   health check; dataset query endpoints.
3. **Seed Hindsight Cloud** — retain company profile, per-tool facts (cost,
   seats, usage trend, last negotiation/discount, notes), notable history.
   Verify one `recall` round-trip returns a known fact.
4. **Analysis engine** — replace hardcoded numbers with computed facts;
   generate draft recommendations.
5. **Real chat** — replace `buildResponse()`/fake timers in `AssistantPage`
   with the API flow above; memory panel shows live recalled facts.
6. **Employees page + sidebar** — list and drill-down over the new model;
   tool/analytics stats switch to aggregated usage.
7. **Learning loop** — approve/reject, tool add/remove, contract uploads
   retained as events; Settings page shows real memory status.
8. **Verify** — golden questions from the existing suggested prompts:
   right tools cited, no invented numbers, memory facts actually retrieved.

Out of scope for MVP: real SaaS/SSO/billing integrations, alerting,
multi-company accounts (single seeded company first).
