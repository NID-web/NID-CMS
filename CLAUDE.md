# NID CMS

Payload 3 on Next.js 16, Postgres. It serves the `/public` API that the NID website ([NID-web/x-website](https://github.com/NID-web/x-website)) reads at build time. Read `README.md` for setup and `docs/PROPOSAL.md` for why it is built this way.

Node 24 on this Mac is keg-only Homebrew: prefix commands with `PATH=/opt/homebrew/opt/node@24/bin:$PATH`.

## The contract

- **`src/wire/dto.ts` is the contract with x-website.** It mirrors the old CMS's OpenAPI document field for field, and x-website's `src/lib/api/types.ts` guards those fields. Never rename, drop or retype a field on our side alone. Adding an optional field is safe: the front end ignores unknown fields.
- **x-website's `design/tokens/content-model.ts` is NOT what this CMS sends.** x-website's page adapter maps the wire format onto it. Don't serve content-model.ts shapes from `/public`.
- **Nulls are sent, not omitted.** The legacy API sends every nullable key, and `npm run parity` compares key for key.
- **Wire ids are numbers, kept from the old CMS** (`legacyId`). New rows get ids from `src/wire/ids.ts`, offset above every legacy id. Media ids are strings (the old cuids), and x-website refuses some images by id, so `media.legacyId` must survive every import.
- **`contentType` and `template` are closed sets** (`src/content/types.ts`), not collections. x-website branches on the keys. A new key is a change agreed with the front end.
- **One spec drives both the admin and the serialiser** for each type's `detail` (`src/content/detail.ts`). Add a detail field there, never in only one of the two places.

## Rules that fail silently

- **`/public` responses are `Cache-Control: no-store`.** A publish rebuilds the site, and the build must read the row just published. A CDN-cached response ships the old content with a green build.
- **The `/public` routes read with `overrideAccess` and a published-only filter** (`src/wire/read.ts`). Payload's own REST API stays closed to anyone not signed in. Anything new that is public goes through `src/wire`, never by opening a collection's `read` access.
- **Editors' saves are validated, the importer's are not** (`req.context.legacyImport`, `src/content/validation.ts`). Legacy content predates the rules (an image with no alt, a page with no sections), and refusing it would drop live pages. Don't set that flag anywhere else.
- **TEXT blocks are stored as Lexical and sent as inline HTML: `<strong>`, `<em>`, no `<p>`, paragraphs split by a blank line** (`src/content/richtext.ts`, both directions). That is all x-website's `richText` keeps; it strips every other tag. So the editor offers bold and italic only (`payload.config.ts`). Adding a feature (links, lists, headings) lets editors write formatting that vanishes from the site without a word.
- **`orderIndex` is the position** (1-based) for sections, blocks and menu items. The legacy values had gaps and ties, and `npm run parity` ignores them by design.

## Content from documents

Copy that arrives as documents becomes patch files in `content/<batch>/` and is applied by `npm run content:apply`. That script saves drafts only, built from the published version, and checks every change first: section titles, tags, guards, arrows. See `content/README.md`. Run it after the final legacy import, never before: the importer overwrites records. Never publish from a script; a publisher reviews each draft in the admin.

## Workspace hygiene

- `src/payload-types.ts` and `src/app/(payload)/` are generated. Regenerate them (`npm run generate:types`, `generate:importmap`); never hand-edit them.
- Comments say why, not what. Cite `docs/PROPOSAL.md` or x-website's `NID-CONTEXT.md §n`, not a tool's node ids.
- `.legacy-cache/` and `media/` are local only (gitignored).
