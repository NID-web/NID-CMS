# NID CMS

The admin app where National Institute of Design staff edit the website's content. It is a front end only. Content, users, roles and every permission check live in the NID backend (NestJS; test server https://nidapi.smartdiner.co, API docs at [/api/docs](https://nidapi.smartdiner.co/api/docs)). This app calls the backend's `/auth` and `/cms` APIs from its own server, so the browser never holds a token. The website, [NID-web/x-website](https://github.com/NID-web/x-website), reads the same backend.

**Stack:** Next.js 16 (App Router) · React 19 · MUI 9 · TanStack Query · openapi-fetch · TypeScript.

**Status (6 Dec 2026):** Phase 1 in progress. Login, sessions, the set-password page and the app shell work; the users, roles and departments screens are placeholders. Phase 2 adds content editing, once the backend's content APIs exist.

## Setup

Needs Node 24.15 or newer.

```bash
cp .env.example .env     # NID_API_URL: the test server by default, http://localhost:3000 for a local backend
npm install
npm run dev              # http://localhost:3001
```

The app runs on port 3001 because the backend uses 3000 locally.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | dev server on port 3001 |
| `npm run build` / `npm start` | production build, and serve it |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run format` / `format:check` | Prettier |
| `npm test` | unit tests (Vitest) |
| `npm run test:e2e` | end-to-end tests (Playwright; run `npx playwright install chromium` once first). They mock this app's `/api` routes in the browser, so no backend is needed; a dev server already on 3001 is reused |
| `npm run api:types` | regenerates `src/lib/api/schema.d.ts` from `${NID_API_URL}/api/docs-json` |

Run `npm run api:types` whenever the backend's API changes, then fix the type errors it shows. Commit the generated file.

## Environment

| Variable | What |
|---|---|
| `NID_API_URL` | The backend. Server-only. Default `https://nidapi.smartdiner.co`. |

## Where things are

| Path | What |
|---|---|
| `src/app/` | pages; route handlers that call the backend go under `src/app/api/` |
| `src/app/(app)/` | the logged-in screens, inside the app shell |
| `src/components/ui/` | the building blocks every screen reuses (page header, panels, notices, confirm dialog, lists, pager) |
| `src/components/session.tsx` | who is logged in (`useMe`), and the `Can` / `requirePermission` display guards |
| `src/lib/api/client.ts` | the browser's only way to `/api`: refresh on 401, one refresh at a time across tabs |
| `src/server/` | server-only: the backend client, session cookies, the Origin check |
| `e2e/` | Playwright tests against a mocked `/api` |
| `src/lib/api/schema.d.ts` | the backend's types, generated |
| `src/theme.ts` | the MUI theme |
| `docs/backend/` | copies of the backend's docs: the flows, roles and screens this app implements |
| `docs/RAGYA-REUSE.md` | admin components that can be ported from Ragya |
| `docs/archive/` | the Payload-era proposal and deployment plan, and the rules learned then that still hold |
| `content/` | the content team's copy patches, waiting for the backend's content APIs |

The Payload version of this repo is at commit `85584c4`.
