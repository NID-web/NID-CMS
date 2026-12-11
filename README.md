# NID CMS

The admin app where National Institute of Design staff edit the website's content. It is a front end only. Content, users, roles and every permission check live in the NID backend (NestJS; test server https://nidapi.smartdiner.co, API docs at [/api/docs](https://nidapi.smartdiner.co/api/docs)). This app calls the backend's `/auth` and `/cms` APIs from its own server, so the browser never holds a token. The website, [NID-web/x-website](https://github.com/NID-web/x-website), reads the same backend.

**Stack:** Next.js 16 (App Router) · React 19 · MUI 9 · TanStack Query · openapi-fetch · TypeScript.

**Status (11 Dec 2026):** Phases 1 and 2 are done, checked against the backend's docs in [`docs/SPEC-CHECK.md`](docs/SPEC-CHECK.md).

- **Phase 1:** login, sessions, the set-password page, and the users, roles and departments screens.
- **Phase 2:** content. A list per type, the edit screen (its own fields from the backend's `/form`, links, sections, hero, facts, contacts, tags, SEO, Hindi), create, publish, unpublish, delete and restore, versions and approvals, the media library, menus, site settings, themes, sitewide contacts and tags.

Not built yet, because the backend doesn't have them: the activity log, the change log and draft previews. What the backend should still add or change is in [`docs/FOR-SHARMILA.md`](docs/FOR-SHARMILA.md). Deploying: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Setup

Needs Node 24.15 or newer.

```bash
cp .env.example .env     # NID_API_URL: the test server by default, http://localhost:3000 for a local backend
npm install
npm run dev              # http://localhost:3001
```

The app runs on port 3001 because the backend uses 3000 locally.

## Commands

| Command                           | What it does                                                                                                                                                                                        |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                     | dev server on port 3001                                                                                                                                                                             |
| `npm run build` / `npm start`     | production build, and serve it                                                                                                                                                                      |
| `npm run lint`                    | ESLint                                                                                                                                                                                              |
| `npm run typecheck`               | `tsc --noEmit`                                                                                                                                                                                      |
| `npm run format` / `format:check` | Prettier                                                                                                                                                                                            |
| `npm test`                        | unit tests (Vitest)                                                                                                                                                                                 |
| `npm run test:e2e`                | end-to-end tests (Playwright; run `npx playwright install chromium` once first). They mock this app's `/api` routes in the browser, so no backend is needed; a dev server already on 3001 is reused |
| `npm run api:types`               | regenerates `src/lib/api/schema.d.ts` from `${NID_API_URL}/api/docs-json`                                                                                                                           |

Run `npm run api:types` whenever the backend's API changes, then fix the type errors it shows. Commit the generated file.

## Environment

| Variable      | What                                                                                                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NID_API_URL` | The backend. Server-only. Default `https://nidapi.smartdiner.co`.                                                                                                                                                         |
| `APP_URL`     | Production only: the CMS's own address (`https://admin.nid.edu`). The Origin check accepts mutating requests only from it; without it a production server refuses them. Ignored in development. See `docs/DEPLOYMENT.md`. |

## Where things are

| Path                                                             | What                                                                                                                                                      |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`                                                       | pages; route handlers that call the backend go under `src/app/api/`                                                                                       |
| `src/app/(app)/`                                                 | the logged-in screens, inside the app shell                                                                                                               |
| `src/app/(app)/content/`                                         | the content lists and the edit screen (`[type]/[id]/`)                                                                                                    |
| `src/app/(app)/media/`, `menus/`, `site/`, `tags/`, `approvals/` | the other Phase 2 screens                                                                                                                                 |
| `src/components/editor/`                                         | the editor's parts: rich text, media fields, Hindi boxes, drag to reorder, the unsaved-changes guard                                                      |
| `src/lib/`                                                       | the rules without UI, unit-tested: the save body (`content-form.ts`), the CMS's checks (`save-errors.ts`, `sections.ts`, `featured.ts`), rich text, menus |
| `src/components/ui/`                                             | the building blocks every screen reuses (page header, panels, notices, confirm dialog, lists, pager)                                                      |
| `src/components/session.tsx`                                     | who is logged in (`useMe`), and the `Can` / `requirePermission` display guards                                                                            |
| `src/lib/api/client.ts`                                          | the browser's only way to `/api`: refresh on 401, one refresh at a time across tabs                                                                       |
| `src/server/`                                                    | server-only: the backend client, session cookies, the Origin check                                                                                        |
| `e2e/`                                                           | Playwright tests against a mocked `/api`                                                                                                                  |
| `src/lib/api/schema.d.ts`                                        | the backend's types, generated                                                                                                                            |
| `src/theme.ts`                                                   | the MUI theme                                                                                                                                             |
| `docs/backend/`                                                  | copies of the backend's docs: the flows, roles and screens this app implements                                                                            |
| `docs/SPEC-CHECK.md`                                             | where each rule of those docs is implemented, the security review and the hand tests                                                                      |
| `docs/PHASE2-NOTES.md`                                           | what the content editor learned from the backend and the real content                                                                                     |
| `docs/FOR-SHARMILA.md`                                           | what the backend should still add or change                                                                                                               |
| `docs/DEPLOYMENT.md`                                             | deploying on Vercel at admin.nid.edu                                                                                                                      |
| `docs/RAGYA-REUSE.md`                                            | admin components that can be ported from Ragya                                                                                                            |
| `docs/archive/`                                                  | the Payload-era proposal and deployment plan, and the rules learned then that still hold                                                                  |
| `content/`                                                       | the content team's copy patches (see `content/README.md`)                                                                                                 |

The Payload version of this repo is at commit `85584c4`.
