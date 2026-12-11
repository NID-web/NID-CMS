# NID CMS

The admin app where NID staff edit the website's content: Next.js 16 (App Router), React 19, MUI 9, TanStack Query, TypeScript strict. It has **no database of its own and serves no public API.** All data lives in the NID backend, Sharmila's NestJS app (test server https://nidapi.smartdiner.co, Swagger at `/api/docs`). The website, [NID-web/x-website](https://github.com/NID-web/x-website), reads that backend too, never this app. Read `README.md` for setup.

This repo used to be a Payload CMS. That version is at commit `85584c4`. What it learned that still holds is in `docs/archive/payload-knowledge.md`.

Node 24 on this Mac is keg-only Homebrew: prefix commands with `PATH=/opt/homebrew/opt/node@24/bin:$PATH`.

## The backend owns everything

- **The backend owns all data and every access rule.** The CMS hides what a user cannot do, for display only. The backend checks every call. A hidden button is not protection. When the backend refuses something, show its message rather than guessing why.
- **The browser never talks to the backend directly and never sees a token.** Every backend call goes through this app's own server: route handlers under `src/app/api`. Tokens live in httpOnly cookies set by those handlers, never in a response body, `localStorage` or a non-httpOnly cookie. `NID_API_URL` is server-only: never give it a `NEXT_PUBLIC_` name.
- **`src/lib/api/schema.d.ts` is generated from the backend's Swagger** (`npm run api:types`). When the backend changes, regenerate it and fix the type errors. Never retype backend shapes by hand, and never hand-edit the file.

## The backend's docs

- **`docs/backend/` holds verbatim copies of the backend's docs.** Never edit them. When the backend changes, copy them again and update the source commit in `docs/backend/README.md`. Corrections go to Sharmila.
- **The backend docs are the source of truth for flows and messages:**
  - `docs/backend/cms-access-and-workflow.md`: login, tokens, roles, departments, approval, and screens A–H
  - `docs/backend/cms-guide.md`: the content model and what the CMS must support; §6–10 are the content APIs (reading, saving, create/publish/delete, versions and approval, menus, site settings and tags)
  - `docs/backend/cms-permissions.md`: every permission, what it allows, and the code rules for what `edit` covers
  - `docs/backend/media-storage-implementation.md`: media uploads, storage and variants
  - `docs/backend/frontend-api-guide.md`: the public API the website reads (reference only: what the CMS's changes look like on the site)
- **Cite their section when you implement a rule**, e.g. `// cms-access-and-workflow.md §3 E: one refresh at a time`. Use the wording they give for user-facing messages.

## Requirements carried over from the Payload CMS

These come from what x-website renders, not from Payload, so they bind the Phase 2 content editor (details and reasons in `docs/archive/payload-knowledge.md`):

- **TEXT blocks and long-text fields are HTML with `<strong>`, `<em>`, `<ul>`, `<ol>` and `<li>` only, no `<p>`, paragraphs split by a blank line.** x-website keeps exactly those tags and drops every other one, links included. An editor that offers links, headings or anything else lets people write formatting that vanishes from the site without a word. (This replaces the archive's "`<strong>` and `<em>` only": the real content and x-website both use lists. The format is in `docs/PHASE2-NOTES.md` §7.)
- **Editor rules:** every section needs a title, no arrows in link labels, at most 3 featured news items, alt text required at upload.
- **Some pages read blocks by position** (`campuses` About: 5 blocks, `directors-message` Message: 8, the first TEXT block is the standfirst). Changing the count makes the site fall back to built-in copy, silently.

`content/` holds the content team's copy patches. They wait for the backend's content APIs (Phase 2); see `content/README.md`.

## Workspace hygiene

- The dev server runs on **port 3001** (`npm run dev`). The backend runs on 3000 locally, and its default `CORS_ORIGIN` is `http://localhost:3001`.
- `src/lib/api/schema.d.ts` and `next-env.d.ts` are generated; never hand-edit them.
- Comments say why, not what. Cite the backend docs' sections or x-website's `NID-CONTEXT.md §n`.

@AGENTS.md
