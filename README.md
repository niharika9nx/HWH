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

**Testing account:** `admin@gmail.com` / `admin123` is created on server start (set `DEMO_ACCOUNT=false` to disable it for a real deployment).

Or **sign up**: the first account becomes the workspace admin, and registration then closes (set `ALLOW_SIGNUP=true` to keep it open, for example for e2e runs).

## Testing

| Command | What it checks |
| --- | --- |
| `npm run lint` | Type-checks frontend and server |
| `npm test` | API tests (auth, sessions, validation, engine traps, decisions, chat fallback) + engine eval vs. answer key |
| `npm run test:e2e` | Browser run-through against a running server (`BASE_URL`, default `http://localhost:3001`); uses installed Chrome/Edge |

The engine eval scores 28/29. The only miss is Evernote, which the answer key
hand-codes as "keep" even though cheaper tools with the same profile are "cut".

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
