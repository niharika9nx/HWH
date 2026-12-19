# RE-KNEW

RE-KNEW is an intelligent, memory-powered subscription management AI agent that
helps businesses understand software usage, track subscription expenses,
remember historical vendor negotiations, identify unnecessary costs, and make
smarter renewal decisions.

> **Note:** This is currently a frontend prototype. All data comes from
> `src/data/sampleData.ts`, and authentication is a local `localStorage` flag
> (see `src/context/AppContext.tsx`) — there is no backend yet.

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
| `npm run lint`    | Type-check only (`tsc --noEmit`)             |

## Project structure

```
src/
  components/   Shared UI components (Logo, ui primitives)
  context/      AppContext — global state persisted to localStorage
  data/         Types and mock/sample data
  layouts/      AppLayout (authenticated shell)
  pages/        Route pages: Landing, Login, Signup, Dashboard, Assistant,
                Company, Tools, ToolDetail, Analytics, Renewals,
                Recommendations, Reports, Settings
  App.tsx       Route definitions and auth guards
  main.tsx      Entry point (BrowserRouter + AppProvider)
  index.css     Tailwind v4 theme and global styles
```

## Routes

- Public: `/`, `/login`, `/signup`
- Protected (redirects to `/login` when unauthenticated): `/app/dashboard`,
  `/app/assistant`, `/app/company`, `/app/tools`, `/app/tools/:id`,
  `/app/analytics`, `/app/renewals`, `/app/recommendations`, `/app/reports`,
  `/app/settings`
