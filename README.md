# RE-KNEW

RE-KNEW is an intelligent, memory-powered subscription management AI agent that
helps businesses understand software usage, track subscription expenses,
remember historical vendor negotiations, identify unnecessary costs, and make
smarter renewal decisions.

All figures come from a deterministic analysis engine over the company's usage
data (SQLite). The assistant uses Groq for wording and Hindsight Cloud for
long-term memory, and falls back to data-only answers if either is unavailable.
Nothing is changed without an administrator's approval.

## Quick start

Requires Node ≥ 22.5 (built-in `node:sqlite`). Copy `.env.example` to `.env` and fill in the keys.

```bash
npm install && npm --prefix server install && npm --prefix data-gen install
npm run load                 # build the dataset DB (data-gen/out/reknew.db)
npm --prefix server run seed:hindsight -- --chunk all   # one-time: seed long-term memory

# Development: API on :3001, Vite on :5173 (proxies /api)
npm run server               # terminal 1
npm run dev                  # terminal 2

# Production: build the frontend and serve everything from the API server on $PORT
npm start
```

**Testing account:** `admin@gmail.com` / `admin123` is created on server start. These credentials are
**hardcoded on purpose** (`DEMO_EMAIL`/`DEMO_PASSWORD` in `server/src/auth.ts`) so anyone can log in
immediately for testing/demo — they are test-only and must never be used in a real deployment
(set `DEMO_ACCOUNT=false` to disable the account entirely).

Or **sign up**: the first account becomes the workspace admin, and registration then closes (set `ALLOW_SIGNUP=true` to keep it open, for example for e2e runs).

## Testing

| Command | What it checks |
| --- | --- |
| `npm run lint` | Type-checks frontend and server |
| `npm test` | API tests (auth, sessions, validation, engine traps, decisions, chat fallback) + engine eval vs. answer key |
| `npm run test:e2e` | Browser run-through against a running server (`BASE_URL`, default `http://localhost:3001`); uses installed Chrome/Edge |
| `npm --prefix server run eval:agent` | Live agent eval (needs `GROQ_API_KEY`): multi-hop, conflict, temporal, abstention, noise, numbers, routing, follow-up. `EVAL_ONLY=routing,numbers` runs a subset |

The engine eval scores 28/29. The only miss is Evernote, which the answer key
hand-codes as "keep" even though cheaper tools with the same profile are "cut".

## Assistant (agent)

- `server/src/chat.ts` runs a Groq tool-calling loop over nine data tools (`server/src/agent/tools.ts`):
  overview, find_tools, tool details, compute_savings, leavers, employees, departments, overlap groups, memory search.
- `server/src/agent/router.ts` routes every question deterministically first. Its tool results are pre-fetched
  into the prompt, so most answers take one model call. It also produces the data-only answer when the model is
  unavailable or rate-limited. That answer carries a "Data-only answer" badge with the reason.
- Off-topic questions and products with no record (e.g. "our Tableau contract") get a fixed reply and never reach the model.
- Every figure in a model answer must appear in a tool result, a memory or the question
  (`server/src/agent/grounding.ts`). Otherwise the model gets one repair round, and after that the data-only answer is used.
- Follow-ups ("the second one", "both of them") resolve against the tools of the previous answer. The client sends the last 8 turns.
- Memory bank: `northwind-v2` (`HINDSIGHT_BANK`). Chat turns are not retained; decisions are.
- On the Groq free tier, `openai/gpt-oss-120b` allows 8k tokens a minute, so a burst of questions falls back to data-only answers.
  `npx tsx server/scripts/groq-limits.ts` prints the remaining quota.

## Production notes

- Auth: email + password (scrypt), HttpOnly SameSite cookie sessions (7 days), Secure in production.
- All `/api/*` routes except `/api/auth/*` and `/health` require a session. Login/signup are rate-limited (10/min/IP), chat 20/min/user.
- App state (users, sessions, decisions, company contact details) lives in `server/data/app.db` (gitignored); the dataset DB is read-only.
- Security headers on every response; same-origin by default (`CORS_ORIGINS` to allow others).
- The app never reads `data-gen/out/answer_key.json`; only the eval does.

## Tech stack

- React 18 + TypeScript + Vite 6
- Tailwind CSS v4 (`@tailwindcss/vite`)
- React Router (`react-router-dom`)
- Recharts, Lucide React

## Getting started

```bash
npm install
npm run dev
```

## Scripts

| Script            | Description                                  |
| ----------------- | -------------------------------------------- |
| `npm run dev`     | Start the Vite dev server                    |
| `npm run build`   | Type-check (`tsc -b`) and build for production |
| `npm run preview` | Preview the production build locally         |
| `npm run lint`    | Type-check frontend and server               |
| `npm start`       | Build and serve the app in production mode   |
| `npm test`        | API tests + engine eval                      |
| `npm run test:e2e`| Browser end-to-end test                      |

## Project structure

```
src/
  components/   Shared UI components (Logo, ui primitives)
  context/      AppContext — session, signed-in admin, company profile
  data/         Shared TypeScript types
  lib/          API client and formatting helpers
  layouts/      AppLayout (authenticated shell)
  pages/        Route pages: Landing, Login, Signup, Dashboard, Assistant,
                Company, Employees, EmployeeDetail, Tools, ToolDetail,
                Analytics, Renewals, Recommendations, Reports, Settings
server/         API: engine.ts (analysis), chat.ts (Groq + memory), app.ts (routes),
                auth.ts, store.ts (app DB), hindsight.ts; test/ and scripts/
data-gen/       Deterministic synthetic dataset (see data-gen/README.md)
e2e/            Browser end-to-end test
  App.tsx       Route definitions and auth guards
  main.tsx      Entry point (BrowserRouter + AppProvider)
  index.css     Tailwind v4 theme and global styles
```

## Routes

- Public: `/`, `/login`, `/signup`
- Protected (redirects to `/login` when unauthenticated): `/app/dashboard`,
  `/app/assistant`, `/app/company`, `/app/employees`, `/app/employees/:id`, `/app/tools`, `/app/tools/:id`,
  `/app/analytics`, `/app/renewals`, `/app/recommendations`, `/app/reports`,
  `/app/settings`
