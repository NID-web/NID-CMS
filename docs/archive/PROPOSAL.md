> Superseded on 5 Dec 2026, because the NestJS backend owns all data.
> The Payload code is at commit `85584c4`.

# NID-CMS: proposal (draft, 27 Nov 2026)

What the new CMS should be, grounded in what x-website reads today. Status: **draft, not yet agreed.** Section 6 lists the open decisions.

## 1. What the front end actually consumes

The thing to stay compatible with is the **current CMS's wire format**, not `content-model.ts`. The site never receives `content-model.ts` shapes. It receives the current backend's generic document model (`src/lib/api/types.ts`), and `page-adapter.ts` (974 lines) plus `PAGE_CONFIG` in `getPage.ts` map that into `content-model.ts` on the front-end side. To keep the front end unchanged, the new CMS has to serve that wire format.

The current backend is "NID Backend API" v0.1. It is NestJS (class-validator errors, Swagger at `/api/docs-json`) behind nginx at `nidapi.smartdiner.co`, rate-limited to 100 requests a minute. The site calls these endpoints:

| Endpoint                                                                                    | Used by                                               | Shape (types.ts)                                                                                                                                 |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /public/content/{slug}` (+ `?locale=en` on home)                                       | every page, every record                              | `PublicContentResponse`: `slug, title, heroText, thumbnail, hero[], publishedAt, seo, contacts[], sections[], detail, navigation{header,footer}` |
| `GET /public/content-items?contentType=&page=&limit≤50&isFeatured=&sort=&taxonomyTermSlug=` | news feed, archive, disciplines, home, collaborations | `{ items: CardRef[], pagination }`                                                                                                               |
| `GET /public/site-config`                                                                   | chrome                                                | `{ settings[], theme{…} }`                                                                                                                       |
| `GET /public/contact-details`                                                               | footer                                                | `ContactDetail[]`                                                                                                                                |

The API also serves these, which the site does not call today: `/public/content-types`, `/taxonomies`, `/collaborators`, `/navigation/{menuKey}`, `/themes` and `/health`.

- **Sections** are `SPECIFIC` (ordered `blocks`: TEXT with HTML, IMAGE, VIDEO, CONTENT_REFERENCE) or `STRUCTURED` (`items: CardRef[]` of one `structuredContentType`, `CURATED` or `DYNAMIC`).
- **`detail`** is a per-content-type typed record. The site reads it for campus, person, discipline, student_work and student_award.
- **Inventory on 27 Nov 2026:** 22 content types and about 350 records. The largest are person 95, student_work 62, static 44, event 33, discipline 30 and lab_and_facilities 20. Media is served from `nidapi.smartdiner.co/media/…`.

## 2. Recommendation: Payload CMS 3

**Payload 3** (currently 3.94; supports Next ≥16.4.5) running as its own Next.js app in this repo, with Postgres behind it.

Why Payload rather than the alternatives:

- **Same stack as x-website.** Payload is TypeScript and Next.js, so one developer can own both repos. The admin UI, auth, roles, drafts, version history and media handling come with it, including focal points and image sizes, which §8.6 needs.
- **Validation lives in field and collection hooks.** Every §8.5 "must refuse to save" rule becomes a `validate` or `beforeChange` check. That covers: no sections, a section with no title, an arrow in a link label, alt text missing at upload, a fourth featured article, a duplicate sibling slug, and faculty with no discipline.
- **Custom endpoints** let it serve the legacy `/public/*` shapes exactly, independent of Payload's own REST/GraphQL API.

The alternatives:

| Option                                      | Why not first choice                                                                                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strapi 5                                    | It needs an always-on Node host rather than serverless, and its TypeScript and custom-endpoint story is weaker. It is a viable second choice.                             |
| Rebuild or fork the existing NestJS backend | The source is available from the team member who wrote it, so this is a real option. We would still have to write an admin UI. Worth a look at the repo before deciding.  |
| Git-based (Keystatic/Tina)                  | It is cheap and suits a static site. But relations across 22 types and about 350 records are weak, media lives in git, and editors who are not developers get a worse UI. |

## 3. Data model (Payload collections)

The model mirrors the wire format so the `/public` endpoints are a straight serialisation:

- **`content`**: one collection for every document and record (as today). Fields: `slug` (globally unique, as today), `contentType` (relation), `template`, `title`, `heroText`, `thumbnail`, `hero[]`, `publishedAt`, `seo` group, `contacts[]` (EMAIL/PHONE), `isFeatured`, `sections[]` and `detail`.
  - **`sections[]`** is a Payload _blocks_ field with two block kinds:
    - `specific`: title, plus an ordered `blocks[]` of text (rich text serialised to HTML), image, video or reference.
    - `structured`: title, `contentType`, `mode` CURATED (an ordered relation list) or DYNAMIC (a query).
  - **`detail`** is a conditional group per content type: campus, person, discipline, student_work, student_award, and the others as they are needed.
- **`content-types`**, **`taxonomies`/`terms`**, **`navigation`** (header/footer trees), **`contact-details`**, **`site-settings`**, **`themes`**, **`collaborators`**.
- **`media`**: upload collection. `alt` is **required at upload** (§8.1). It also holds credit, focal point (built in), and width/height captured on upload. That fills the `widthPx`/`heightPx`/`focalPoint` fields `types.ts` already anticipates.

How this maps to `content-model.ts`:

| content-model.ts                     | Wire format                                           |
| ------------------------------------ | ----------------------------------------------------- |
| Page                                 | a `content` doc                                       |
| `Section.type` text / links / files  | SPECIFIC blocks                                       |
| `Section.type` cards / rail / mosaic | STRUCTURED items                                      |
| Link                                 | a TEXT/LINK block or a reference                      |
| MediaAsset                           | `media`                                               |
| Person                               | `content` with `contentType=person` + person `detail` |

The adapter keeps doing that mapping on the front end, so `content-model.ts` stays untouched.

## 4. API compatibility and publishing

- `src/app/public/*` reproduces the four consumed endpoints, and the unused ones, **field for field**, including nulls. `orderIndex` is the position now; the legacy values had gaps and ties. No rate limit yet: an in-memory limit means nothing on serverless, and the site's client already handles a 429 if one is added at the edge later.
- **Parity test:** for every slug and list query, diff the new CMS's JSON against `nidapi.smartdiner.co`. Then run an x-website LIVE build with `CMS_API_URL` pointed at the new CMS. The floors in `cms-floors.ts` are the acceptance gate.
- **Publishing:** x-website is static, so publishing content must rebuild it. A Payload `afterChange` hook on published docs calls a Vercel **deploy hook** for x-website. Not debounced yet: a burst of edits queues a build each, and the last one carries every edit. Drafts never reach `/public`.
- The front-end switch is one env var: `CMS_API_URL` → the new host. `next.config.ts` derives media hosts from the API's own media URLs, so a new media host follows automatically.
- **Later, optional:** a `/v2/pages/{path}` endpoint that serves `content-model.ts` directly, already grouped (§8.4, "one request per page"). This would be agreed with the front end before anyone builds it, never unilaterally.

**Status, 28 Nov 2026 (scaffold).** On a local copy, all 513 legacy responses the importer read match field for field (`npm run parity`). An x-website LIVE build against it passes: 155 pages, 225 documents, 0 failed, 67 floors checked and 0 short. The deliberate differences are listed at the top of `scripts/parity.mjs`.

## 5. Migration

1. `scripts/import-legacy.ts` crawls the live API:
   - `content-types`, then `content-items` for every type (50 per page)
   - `content/{slug}` for each item, plus the 44 static docs
   - navigation, site-config, contact-details
   - every `/media/…` file

   It writes everything into Payload and keeps the legacy numeric ids so references resolve. It is idempotent, so it can be re-run until cut-over.

2. Run the parity test until the diff is empty, apart from deliberate fields such as media URLs on the new host.
3. Content freeze on the old CMS, a final import, then flip `CMS_API_URL` in the x-website Vercel project.
4. Keep the old API readable for a while, as a rollback.

## 6. Open decisions (yours)

1. **Hosting: decided, 27 Nov 2026.** The same Vercel account as x-website, run by a trusted team member: a second project beside x-website, with Postgres (Neon) and media storage (Vercel Blob) attached there. Still to settle with him: whether he creates the project or adds you as a member (members need Pro). Also check whether the account's plan covers a production site.
2. **Editors:** who edits (NID comms staff, department coordinators, only you)? How many? Do they need roles such as editor/publisher, or approval before publish?
3. **Stack:** Payload as recommended, or do you want to see whether the previous developer's NestJS source is obtainable first?
4. **Domain:** the CMS's final home, for example `cms.nid.edu` for the admin and `api.nid.edu` for the public API. This needs NID IT for DNS.
5. **Editing screens: decided, 27 Nov 2026.** Everything in Payload, including its own admin. Ragya's look is not a requirement. If editors struggle with a particular screen, replace that one screen with a custom component inside Payload's admin, using Ragya's pieces where they help (see `RAGYA-REUSE.md`).
