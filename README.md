# NID CMS

The content management system for the National Institute of Design website. Editors use it at `/admin`. The website, [NID-web/x-website](https://github.com/NID-web/x-website), reads it at build time through the `/public` API.

**Stack:** Payload 3 · Next.js 16 · React 19 · Postgres · TypeScript. Uploads go to Vercel Blob when deployed and to `./media` locally.

Why it is built this way: [docs/PROPOSAL.md](docs/PROPOSAL.md). How it goes live: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). What could be taken from Ragya's admin: [docs/RAGYA-REUSE.md](docs/RAGYA-REUSE.md).

## Setup

Needs Node 24.22.3 or newer (`.nvmrc`) and Postgres 16.

```bash
createdb nid_cms
cp .env.example .env        # then set PAYLOAD_SECRET to a long random string
npm install
npm run dev                 # http://localhost:3000/admin: the first account you create is the admin
```

In development Payload creates and alters the tables itself. Production schema changes go through migrations (`npm run payload migrate:create`), never through that automatic push.

Create migrations with `BLOB_READ_WRITE_TOKEN` set (any well-formed value, e.g. `vercel_blob_rw_schemaonly_placeholder`). The Blob storage plugin is only switched on when the token is set, and it adds a `_objectkey` column to `media`. A migration generated without it leaves production missing that column, and every media query fails (`column "_objectkey" does not exist`), as the first deploy did on 28 Nov 2026.

## Copying the content from the current CMS

```bash
npm run import:legacy       # reads nidapi.smartdiner.co, writes into this database
npm run parity              # compares every /public response with the old CMS's
```

The import is idempotent. It matches rows on their old ids, so it can run again until the switch-over. It caches what it reads in `.legacy-cache/`; delete that folder to read the live CMS afresh, which the final import must do. `parity` needs this server running, and takes a URL to check a deployment instead: `npm run parity -- https://…`.

## The API the website reads

| Route | Returns |
|---|---|
| `GET /public/content/{slug}` | one document: sections, blocks, detail, contacts, SEO, menus |
| `GET /public/content-items?contentType=…` | a list of cards (`page`, `limit` ≤ 50, `sort`, `isFeatured`, `taxonomyTermSlug`) |
| `GET /public/site-config` | settings and the active theme |
| `GET /public/contact-details` · `/public/content-types` · `/public/taxonomies` · `/public/collaborators` · `/public/themes` · `/public/navigation/{header,footer}` | as named |
| `GET /health` | 200 when the database answers |

The shapes are in [src/wire/dto.ts](src/wire/dto.ts), copied from the old CMS's OpenAPI document. They are the contract with x-website: change them only together with it.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | dev server |
| `npm run build` | production build |
| `npm test` | serialiser and validation tests (no database) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run generate:types` | rewrites `src/payload-types.ts` after a collection changes |
| `npm run generate:importmap` | after adding a custom admin component |
| `npm run content:apply -- <dir>` | applies content patches as drafts ([content/README.md](content/README.md)) |

## Environment

See [.env.example](.env.example). On Vercel: `DATABASE_URL` (Neon), `PAYLOAD_SECRET`, `PUBLIC_SERVER_URL`, `BLOB_READ_WRITE_TOKEN` (Vercel Blob) and `SITE_DEPLOY_HOOK_URL` (x-website's deploy hook, so that publishing rebuilds the site).
