# CMS Guide — How Content Gets In, and What the CMS Must Let Editors Do

This guide is for developers building the **CMS** (the admin side where editors add and edit content). It explains how content is structured, what each setting does on the public website, and what the CMS needs to support.

- **Status (Dec 2026):** CMS login, roles, departments, the admin APIs, the media library, **reading content in the CMS** (section 6), **saving an existing item** (section 7) **creating, publishing, unpublishing, deleting and restoring items** (section 8) and **versions and approval** (section 9) and **menus, site settings, themes and tags** (section 10) are **built**. Hindi is next; the website reads content through the public, read-only APIs (see [`frontend-api-guide.md`](./frontend-api-guide.md)).
- Table-by-table reference: [`database-schema.md`](./database-schema.md).
- Login, roles, departments, approval and Hindi: [`cms-access-and-workflow.md`](./cms-access-and-workflow.md).

---

## 1. How content gets in today (without a CMS)

Until the CMS exists, only developers can add content, in two ways:

| Way | File(s) | Used for |
|---|---|---|
| **Seed** | [`prisma/seed.ts`](../prisma/seed.ts) | Fixed setup data (content types, tag groups and tags, positions, the menus themselves and the original footer entries) and a few sample items |
| **Page import** | One JSON file per page in [`prisma/content/`](../prisma/content/), loaded by [`prisma/import-page.ts`](../prisma/import-page.ts) (batches: `prisma/import-batch-*.sh`) | Real migrated content: pages, people, events, news… |

Run one import inside Docker:

```
docker compose exec app npx tsx prisma/import-page.ts prisma/content/<slug>.json
```

The importer **replaces** a page's sections, hero images and tags as a whole each time it runs. The JSON file is the source of truth for that page.

**Menus.** A page's place in the header/footer menus is set by the optional `navigation` field in its JSON file: `[{ "menu": "header", "parentSlug": "study-at-nid", "orderIndex": 5 }]` (leave `parentSlug` out for a top-level item). It replaces that page's menu entries on every import, `[]` removes the page from all menus, and leaving the field out keeps its current entries. The menu label is the page's title. The header menu (the Figma main menu) is loaded by `prisma/import-batch-9.sh`. Menu items whose page isn't decided yet are title-only placeholder pages with slugs starting `yet-to-confirm-`; rename them with `renameFromSlug` once the real slug is known. Contact and Placements have no content file yet, so `prisma/fix-header-menu.ts` sets their header entries.

**The CMS will replace both of these for day-to-day editing.** `import-page.ts` is a useful reference: it already does most of what a "save item" endpoint will need (create the item, its type detail row, sections, hero images, tags, contacts, SEO).

---

## 2. The core idea: everything is a content item

Every piece of content (Home page, History page, a news article, an event, a person, a campus) is one row in **`content_items`**, plus:

- a **content type** (`static`, `news`, `event`, `person`, `campus`, … 22 types, listed in `content_types`),
- an optional **type detail** row with fields specific to that type (e.g. `events.registration_link`, `people.designation`),
- its own **sections** (the page body),
- its own **hero images**, **SEO**, **contacts**, **facts** and **tags**.

Every content item gets its own public page at its slug. So in the CMS, **"add a news article"** and **"add a page"** are the same action with a different content type.

---

## 3. What the CMS must support

### 3.1 The item form: common fields (every content type)

| Field | Column | What it does on the website |
|---|---|---|
| Title | `title` | Page title and card title |
| Slug | `slug` | The page's URL / API key. **Must be unique.** Changing it breaks old links, so warn the editor |
| Summary | `summary` | Intro text under the hero; also the card's `heroText` |
| Thumbnail | `thumbnail_media_id` | Image on the card when the item is listed elsewhere |
| Status | `status` | `DRAFT` / `PUBLISHED` / `UNPUBLISHED`. **Only `PUBLISHED` appears on the website.** A save goes live straight away, or waits for approval when the site-wide approval switch is on (off at launch; see [`cms-access-and-workflow.md`](./cms-access-and-workflow.md), section 5) |
| Owner department | `department_id` | Not shown on the website. Decides which roles can edit the item |
| Publish date | `published_at` | Shown as the date; default "latest first" sort uses it |
| Expiry date | `expiry_at` | Optional. After this date the item **disappears from the website automatically** (e.g. a notification) |
| **Featured** | `is_featured` | Checkbox. Featured items appear in "featured" tiles, e.g. featured news on Home (`isFeatured=true`) |
| Display order | `order_index` | Optional number. Used when a list is sorted by "editor order" (e.g. the academic calendar) |
| **Tags** | `content_item_taxonomy_terms` | See 3.3 |
| Template | `template_id` | Optional; template behaviour is still undecided (see schema doc, section 3) |

**Website visibility rule** (already in code: [`content-visibility.util.ts`](../src/content/content-visibility.util.ts)): an item is public only if it is `PUBLISHED`, not deleted, and not past its expiry date. CMS screens must use a **different** rule that also shows drafts. That's why this is one shared function.

Deleting should be a **soft delete** (set `deleted_at`), not removing the row.

### 3.2 Type-specific fields

Below the common fields, the form shows the fields for the item's content type. They come from its detail table (e.g. `events`, `people`, `campuses`). Some types also have **links to other items** that the form needs pickers for:

| Type | Extra pickers |
|---|---|
| event | Schedules: one row per campus + venue + start/end date (`event_campus_schedule`) |
| discipline | Faculty, campuses, programmes, faculty members, student works |
| campus | Service centres, labs & facilities |
| research_center | Campuses (`research_center_campuses`) |
| programme | Campuses, disciplines, people |
| person | Positions, disciplines |
| student award | Recipient (a person) |
| book | Author, discipline. No pickers. The KMC's recommended books; the title is the book's title. The KMC page shows them in two sections: "Recommended Books" (random picks; change the section's result limit to show more or fewer) and "Books List" (all, in `orderIndex` order) |
| partner | Region (Asia / Africa / Australia / Europe / America), city, country, website. No pickers. Partners are the International partner directory; sponsors and footer logos are `collaboration` items instead |

These links show up automatically on the item's public page. No sections are needed for them.

### 3.3 Tags (taxonomies)

**What they are:** labels that pick out a subset of items within a type. A **tag group** (taxonomy) holds **tags** (terms):

| Tag group | Tags | Used on |
|---|---|---|
| Person Recognition | Pride of NID, Notable Alumni, Faculty Stalwart | persons |
| Event Category | Academic Calendar | events |
| Notification Type | Circular | notifications |

**Tags are never added automatically.** Whether a person is a "Notable Alumnus" is an editor's decision. Once tagged, the item **automatically** appears in every list filtered by that tag (e.g. the Home "Notable alumni" tile). The tagging is manual; the listing is automatic.

The CMS needs:

1. **A tag picker on the item form.** Saves rows in `content_item_taxonomy_terms` (one per item + tag). Same logic as `taxonomyTermSlugs` in `import-page.ts`.
2. **A "Manage tags" screen** to add, rename or reorder tag groups and tags, so a new tag (e.g. "Event Category → Workshop Week") doesn't need a developer.
   - A tag's **slug is used by the frontend** in API calls (`taxonomyTermSlug=pride-of-nid`). Renaming the *name* is safe; changing the *slug* breaks frontend calls, so warn or block it.
3. **Only relevant tags on each form.** When editing a person, show person tags only. Today the database has **no link** between a tag group and a content type (see Open decisions).

### 3.4 Featured vs Tags vs Sections: which one to use

| Editor wants… | Use |
|---|---|
| "This item is a highlight" (anywhere it's listed) | **Featured** checkbox |
| "This item belongs to a sub-group" (alumni, calendar, circular) | **Tag** |
| "On *this specific page*, show these exact items in this order" | A **section** on that page (3.5) |

### 3.5 Page sections (the page body)

A page's body is an ordered list of **sections**. Each section has a title, an order, an on/off switch (`is_enabled`), and one of two types:

**SPECIFIC: content written for this page.** A list of **blocks**:

| Block | Editor fills in |
|---|---|
| TEXT | Text |
| IMAGE / VIDEO | Upload or choose media |
| LINK | Label + one target: another page, a document, or an external URL |
| CONTENT_REFERENCE | Pick another item (shown as a card) |

**STRUCTURED: show cards of another content type on this page.** The editor chooses:

- the **content type** (e.g. student work), and
- the **mode**:
  - **CURATED**: hand-pick items and their order (`structured_section_items`), optional max count.
  - **DYNAMIC**: a saved rule: filter (`isFeatured` and/or a tag), sort, max count (`result_limit`). The backend runs it every time the page is opened.

A section belongs to **one page only**, so the same item can be hand-picked onto two pages with different orders. Full explanation: schema doc, "Sections & Curation, explained simply".

**Decision already made for Home:** Home has **no** structured sections. Its tiles (news, calendar, alumni…) are fetched by the frontend with `GET /public/content-items`. So editors control those tiles through **featured** and **tags**, not through Home's sections. Don't add structured sections to Home in the CMS unless this decision is revisited.

### 3.6 Hero images

- **One hero image:** a `content_item_media` row with usage `BANNER`.
- **Several (slider):** `hero_section_configs` (mode `CAROUSEL`) + ordered `hero_section_media` rows. When present, this wins over the single banner. How a slider moves (speed, auto-play) is up to the website; the editor doesn't set it (decided 2026-12-11), so `rotation_interval_ms` and the `AUTO_ROTATE` mode stay in the database unused.

### 3.7 SEO

One `seo_meta` row per item: meta title, description, keywords, canonical URL, OG title/description/image, index/follow switches. Optional; good to prefill from title/summary.

### 3.8 Page contacts

`content_item_contacts`: emails/phones shown on a specific page (label, type, value, optional person name). Sitewide contacts are separate (`contact_details`).

**Page facts** (`content_item_facts`): the short facts beside a page, e.g. "Established" / "1961", "Seats" / "19", "Campus" / "Ahmedabad". An ordered list of label + value rows; both are plain text the editor can change. Any page can have them.

### 3.9 Media library

Uploads go to `media_assets`, stored exactly as uploaded (no resizing or video conversion; images up to 5 MB, videos up to 20 MB). Alt text is required at upload, and the editor sets a focal point (default centre). Every image/video/document field in the CMS picks from here. See [`media-storage-implementation.md`](./media-storage-implementation.md).

### 3.10 Sitewide settings

| Screen | Table |
|---|---|
| Menus (header/footer): pick pages, nest, reorder, hide | `navigation_menus`, `navigation_items` |
| Site settings | `site_settings` |
| Themes: add, edit, delete, switch on/off; a motif is a name or an image (the website gets the ones that are on and decides how to use them) | `themes` |
| Sitewide contacts | `contact_details` |
| Footer partner logos | Collaboration items marked **Featured** |

### 3.11 Users, roles, approval, Hindi, history

All of this is described in one place: [`cms-access-and-workflow.md`](./cms-access-and-workflow.md) (login, invite/reset links, roles, departments, languages, approval flow, Hindi, activity log, rollout).

Also: `content_items.created_by` / `updated_by` are set on every save, and `change_log` keeps one row per changed field (before/after value).

---

## 4. Open decisions (settle these while building the CMS)

1. **Link tag groups to content types?** Today any tag can be put on any item. A link (e.g. Person Recognition → `person`) would let the CMS show only relevant tags and let the API say which tags go with which type. Needs a schema change.
2. **Notification type is stored twice:** `notifications.notification_type` (a text field) **and** the "Notification Type → Circular" tag. Pick one as the source of truth so editors don't fill in both.
3. **Featured events include calendar items.** Some academic-calendar events are marked featured, so they also appear in "featured events". Decide whether calendar items should ever be featured, and clean up the data.
4. **Card fields for persons.** Cards don't carry type-specific fields (e.g. designation, batch year). If an alumni tile needs them, the card or list API must be extended.
5. **Templates:** `templates` / `template_items` exist but their behaviour is undecided.
6. **Slug changes:** decide whether changing a slug should keep a redirect from the old one.

---

## 5. Build checklist

- [x] Setup script + first Super Admin (no seeded users)
- [x] Admin login (JWT), invite/reset links
- [x] Roles, departments, languages + permission guard
- [x] Hindi in the CMS and public APIs (section 11)
- [x] Versions: last 5 per item, view and restore (section 9)
- [x] Approval flow with pending changes + site-wide switch (off at launch), approval lists and badges (section 9)
- [ ] Activity log screen (last)
- [x] Media upload + library
- [x] Item list per content type (all statuses, search, filter) and one item for the edit screen (section 6)
- [x] Item edit: common fields + featured + order + dates (section 7)
- [x] Create (empty or copy), publish, unpublish (section 8)
- [x] Type-specific fields and relationship pickers (section 7)
- [x] Tag picker on the item form (`GET /cms/tags`)
- [x] Manage tag groups and tags (section 10)
- [x] Sections editor (SPECIFIC blocks; STRUCTURED curated/dynamic): save API (section 7)
- [x] Hero images (single / slider): save API
- [x] SEO panel: save API
- [x] Page contacts: save API
- [x] Menus editor (section 10)
- [x] Site settings, themes, sitewide contacts (section 10)
- [x] Soft delete + restore, `created_by`/`updated_by` (section 8)
- [ ] Change log
- [ ] Preview of drafts (needs the non-public visibility rule)

---

## 6. CMS content APIs: reading (Built)

Swagger group **cms-content**. All three need a CMS login; what each user sees follows the access rule ([`cms-access-and-workflow.md`](./cms-access-and-workflow.md), section 1): **any** permission on a type (view, create, edit, approve, delete…) lets a user see that type's items **of the departments their roles cover**. Items without a department are seen only by "All departments" roles.

| API | What it returns |
|---|---|
| `GET /cms/content-types` | The types the user can work on: `key`, `displayName`, `itemCount` (items they can see) and `can` (`create`, `edit`, `delete`, `approve` for at least one department). Use it for the CMS menu. |
| `GET /cms/content-items?type=news` | Items of one type, **every status**, not deleted. Filters: `search` (title or slug), `status`, `departmentId`, `isFeatured`. `sort`: `updatedAt:desc` (default), `title:asc`, `publishedAt:desc`, `orderIndex:asc`. `page` / `limit` (default 24, max 100). Each row has `canEdit`. (Pickers use `GET /cms/content-picker`, section 7.) |
| `GET /cms/content-items/{id}` | One item with everything the edit screen shows (below). 403 if it's outside the user's departments, 404 if it doesn't exist or was deleted. |

**The item (`GET /cms/content-items/{id}`):**

| Part | Holds |
|---|---|
| Common | `title`, `slug` (shown, **not editable** for now), `summary`, `status`, `publishedAt`, `expiryAt`, `isFeatured`, `orderIndex`, `department`, `thumbnail` |
| `hero` | `mode` (read only, from the number of files: `STATIC` = one banner, `CAROUSEL` = slider), `media` in order (images and videos can be mixed; see each `mimeType`). Null = no hero |
| `fields` | The type's own fields, e.g. programme `duration`, `eligibility`; person `designation`, `bio`; event `registrationLink`. Null for static pages |
| `links` | Links to other items, by type (below). Every linked item is `{ id, slug, title, contentTypeKey, status, deleted }`, **any status**, so the CMS can warn about links to unpublished items |
| `sections` | **Every** section in order, switched-off ones too (`isEnabled`). Written sections have `blocks` (`TEXT`: `text`; `IMAGE`/`VIDEO`: `media`; `CONTENT_REFERENCE`: `item`; `LINK`: `text` = label + one of `item`, `media` (a document) or `url`). List sections have `structured`: `contentType`, `mode` (`CURATED`: `items` in order; `DYNAMIC`: `filter`, `sort`, `resultLimit`) |
| `facts`, `contacts`, `tags`, `seo` | As on the website, plus ids |
| `createdAt` / `createdBy`, `updatedAt` / `updatedBy` | Who and when. **Keep `updatedAt`:** the save will send it back, and is refused if someone else saved in between |
| `can` | What this user may do with this item: `edit`, `delete`, `approve` |

**`links` per type:**

| Type | `links` |
|---|---|
| programme | `disciplines`, `campuses`, `people` (`{ person, roleLabel }`), `studentWorks` |
| discipline | `faculty`, `campuses`, `facultyMembers`, `programmes`, `studentWorks` |
| person | `positions` (`{ positionId, title, startDate, endDate }`), `disciplines`, `programmes` (`{ programme, roleLabel }`), `awards` |
| campus | `disciplines`, `programmes`, `serviceCentres`, `labAndFacilities`, `researchCentres` |
| academic_faculty | `disciplines` |
| event | `schedules` (`{ id, campus, venue, startDate, endDate }`) |
| research_center, service_centre, lab_and_facilities | `campuses` |
| student_award | `recipient` |
| student_work | `programme`, `discipline` |
| job | `campus` |
| collaboration | `logo` (media) |
| others | `{}` |

Saving, the form description and the picker are in section 7.


---

## 7. CMS content APIs: saving a page (Built)

Swagger group **cms-content**. Who may do what is in [`cms-permissions.md`](./cms-permissions.md); the code rules there (section 5) apply here. **Checked on real data:** every one of the 515 existing items, loaded and saved back unchanged, gives the same CMS item and the same public page.

Phase B lets an editor change an **existing** page and save it. Creating, publishing, unpublishing and deleting pages are in section 8 (Phase C); versions and approval in Phase D; Hindi in Phase F.

### 7.1 New APIs

| API | Who | What it does |
|---|---|---|
| `GET /cms/content-types/{key}/form` | CMS login + any permission on the type | Describes the edit form of one type: its own fields (name, label, kind, required, options) and its links (which other type, one or many, editable or shown only). The CMS builds the form from this. The same definitions check the save, so the form and the backend always agree. |
| `GET /cms/content-picker?type=discipline&search=…&limit=20` | **Any CMS login** (rule 3) | For link pickers. Returns `{ id, title, slug, contentTypeKey, status, deleted }` of any type, by title, max 50, not deleted. Titles only, never the full page. Use this, not `GET /cms/content-items`, for pickers. |
| `GET /cms/tags` | Any CMS login | Tag groups with their tags (`id`, `name`, `slug`), for the tag picker. Managing tags: section 10. |
| `PUT /cms/content-items/{id}` | `content.<type>.edit` for the page's department, English | **Saves the whole page** (below). Returns the saved page in the same shape as `GET /cms/content-items/{id}`. |

Already built and used by the edit screen: `GET /cms/content-items/{id}` (load the page), the media library (`/cms/media`: upload first, then send the media `id`), `GET /cms/departments`.

### 7.2 How saving works

- **One save for the whole page.** The CMS loads the page, the editor changes anything, and one `PUT` sends **every part** back. The backend replaces the page with what was sent, in one database transaction: either all of it is saved or nothing is.
- **Every part must be sent** (`fields`, `links`, `sections`, `facts`, `contacts`, `tagIds`, `seo`, `hero`…). To clear a part, send `[]` or `null`. A missing part is an error (400), so a bug in the CMS can't silently wipe sections.
- **Order = array order.** The backend sets the order numbers; there are no `orderIndex` fields in sections, blocks, facts, contacts or hero.
- **Media and linked pages are sent as ids** (`mediaId`, `itemId`, `[14, 15]`), not as the objects the GET returns.
- **"Someone else saved first" check:** the save sends `expectedUpdatedAt` (the `updatedAt` it loaded). If the page changed since, the save is refused with **409** and `reason: "CONTENT_CHANGED"`, plus who saved it and when. The CMS should say "This page was changed by X at Y. Reload to see their changes." (Phase D replaces this with version numbers.)
- **Status doesn't change.** A published page stays published and the change is **live straight away** (the approval switch comes in Phase D and is off at launch). A draft stays a draft. Publishing and unpublishing have their own APIs (section 8).
- **Not editable:** `slug` (to-do), `status` (section 8), `createdBy` / `createdAt`. The backend sets `updatedBy` and `updatedAt`.
- **Section and block ids change on every save** (sections are rebuilt). Don't store them; use your own keys in the form.

### 7.3 The request: example (a programme)

```json
PUT /cms/content-items/8
{
  "expectedUpdatedAt": "2026-12-09T10:15:22.120Z",

  "title": "Bachelor of Design (B.Des.)",
  "summary": "A four-year programme…",
  "publishedAt": "2026-12-02T07:47:00.000Z",
  "expiryAt": null,
  "isFeatured": false,
  "orderIndex": 1,
  "departmentId": 1,
  "thumbnailMediaId": "8f1c…",

  "hero": { "mediaIds": ["a1…", "b2…"] },

  "fields": {
    "programmeType": "BDES",
    "duration": "4 years",
    "eligibility": "…",
    "curriculumOverview": "…",
    "partnerInstitution": null,
    "collaborationCountry": null
  },

  "links": {
    "disciplines": [14, 15, 16],
    "campuses": [3, 4],
    "people": [{ "personId": 40, "roleLabel": "Programme coordinator" }]
  },

  "sections": [
    {
      "sectionType": "SPECIFIC",
      "title": "About the programme",
      "isEnabled": true,
      "blocks": [
        { "blockType": "TEXT", "text": "The <strong>B.Des.</strong> programme…" },
        { "blockType": "IMAGE", "mediaId": "c3…" },
        { "blockType": "LINK", "text": "Download brochure", "mediaId": "d4…" },
        { "blockType": "LINK", "text": "Apply", "url": "https://admissions.nid.edu" },
        { "blockType": "CONTENT_REFERENCE", "itemId": 120 }
      ]
    },
    {
      "sectionType": "STRUCTURED",
      "title": "Disciplines",
      "isEnabled": true,
      "structured": { "contentTypeKey": "discipline", "mode": "CURATED", "itemIds": [14, 15], "resultLimit": null }
    },
    {
      "sectionType": "STRUCTURED",
      "title": "Latest news",
      "isEnabled": false,
      "structured": { "contentTypeKey": "news", "mode": "DYNAMIC", "filter": { "isFeatured": true }, "sort": "publishedAt:desc", "resultLimit": 6 }
    }
  ],

  "facts": [{ "label": "Duration", "value": "4 years" }],
  "contacts": [{ "label": "Admissions", "type": "EMAIL", "value": "admissions@nid.edu", "personName": null }],
  "tagIds": [3, 9],
  "seo": {
    "metaTitle": "B.Des. | NID", "metaDescription": "…", "keywords": null, "canonicalUrl": null,
    "ogTitle": null, "ogDescription": null, "ogImageMediaId": null, "isIndexed": true, "isFollowed": true
  }
}
```

**From GET to PUT:** take the loaded item and replace objects with ids: `thumbnail` → `thumbnailMediaId`, `hero.media` → `hero.mediaIds`, block `media`/`item` → `mediaId`/`itemId`, `structured.contentType` → `contentTypeKey`, `structured.items` → `itemIds`, `tags` → `tagIds`, `seo.ogImage` → `ogImageMediaId`, `department` → `departmentId`, `updatedAt` → `expectedUpdatedAt`. Drop `id`s and `orderIndex` inside lists. `links`: only the **editable** links from `/form`, each as its `kind` says (`items` → `[ids]`, `people` → `[{ personId, roleLabel }]`, `positions` → `[{ title, startDate, endDate }]`, `schedules` → `[{ campusId, venue, startDate, endDate }]`).

### 7.4 What each part allows (checked on save)

| Part | Rules |
|---|---|
| Common | `title` required (max 300). `summary` optional. `expiryAt` must be after `publishedAt`. `orderIndex` whole number or null. |
| `departmentId` | Must be an active department. **Changing it** needs `edit` on this type with "All departments" (rule 2); otherwise send the current one. |
| `thumbnailMediaId` | An image from the media library, or null. |
| `hero` | `null` = no hero. Otherwise `mediaIds`: 1–20 images and/or videos in order. One = a single banner; more = a slider, in this order. The hero is rewritten from this list on every save. There is no slider speed: how a slider moves is up to the website (sending `rotationIntervalMs` gives 400). |
| `fields` | Exactly the fields listed by `/form` for this type: right kind, required ones filled, enums from the listed options. Unknown fields are an error. `null` for types without fields. When the form lists **no** fields (service centres, labs & facilities), `null` and `{}` are both accepted (GET shows `{}`). `null` is also accepted for an item that has no row of its own fields yet (GET shows `fields: null`, e.g. some research centres) if the type has no required field. |
| `links` | Only the **editable** links of this type (7.5). Each id must be a page of the right type, not deleted (any status allowed; the CMS can warn about unpublished ones). No duplicates. |
| `sections` | Max 50. `SPECIFIC`: 1–100 `blocks`, no `structured`. `STRUCTURED`: a `structured` part, no `blocks`. `title` optional, `isEnabled` required. |
| Blocks | `TEXT`: `text` required. `IMAGE`: `mediaId` of an image. `VIDEO`: `mediaId` of a video. `CONTENT_REFERENCE`: `itemId` of a page. `LINK`: `text` (label) required + **exactly one** of `itemId` (a page), `mediaId` (a document) or `url` (`https://…`, `http://…` or `mailto:`). |
| Structured | `contentTypeKey` required: for `DYNAMIC` the type the list shows; for `CURATED` only a label of the list's main type. `CURATED`: `itemIds` (1–100 pages, in order; **any type**, since a hand-picked list may mix types, e.g. the Programmes page lists programmes and static pages), `resultLimit` optional. `DYNAMIC`: `filter` (only `isFeatured` and/or `taxonomyTermSlug`, as today), `sort` (one of the website list sorts: `publishedAt`, `title` or `orderIndex`, each `:asc` or `:desc`), `resultLimit` 1–200 or null (the website then shows 12). |
| Text with formatting | `TEXT` blocks and long-text fields (e.g. `bio`, `eligibility`) may contain simple HTML: `<p> <br> <strong> <em> <ul> <ol> <li> <a href>`. Anything else is **removed** on save (safety: the website shows this HTML as is). Today's content only uses `strong`, `em`, `ul`, `li`. |
| `facts` | Max 50; `label` and `value` required. |
| `contacts` | Max 50; `label`, `type` (`EMAIL` / `PHONE`), `value` required; email must look like an email. `personName` optional. |
| `tagIds` | Existing tags, max 50. |
| `seo` | `null` = none. URLs must be valid; `ogImageMediaId` an image. |

Errors: **400** with a list of messages that say where (e.g. `sections[2].blocks[0].mediaId must be an image`), **403** (no `edit` for this page, or department change without "All departments"), **404** (page doesn't exist or deleted), **409** (`CONTENT_CHANGED`).

### 7.5 Which links are edited where

Each link between two pages is edited on **one** of the two pages only, so two editors can't undo each other's changes from different sides. The other page still **shows** it (as in `GET`), marked "shown only" in `/form`, with the page where it's edited.

| Type | Edited here (send in `links`) | Shown only (edit on the other page) |
|---|---|---|
| programme | `disciplines` `[ids]`, `campuses` `[ids]`, `people` `[{ personId, roleLabel }]` | `studentWorks` (on student work) |
| discipline | `faculty` (one id, required), `campuses` `[ids]` | `facultyMembers` (on person), `programmes` (on programme), `studentWorks` (on student work) |
| person | `positions` `[{ title, startDate, endDate }]`, `disciplines` `[ids]` | `programmes` (on programme), `awards` (on student award) |
| campus | — | everything (edited on the programme, discipline, centre, lab… pages) |
| academic_faculty | — | `disciplines` (on discipline) |
| event | `schedules` `[{ campusId, venue, startDate, endDate }]` (`startDate` required) | — |
| research_center, service_centre, lab_and_facilities | `campuses` `[ids]` | — |
| student_award | `recipient` (person id or null) | — |
| student_work | `programme`, `discipline` (id or null) | — |
| job | `campus` (id or null) | — |
| collaboration | `logo` (media id or null) | — |
| others | `{}` | — |

Person `positions`: `title` is free text (e.g. "Director"). The backend reuses an existing position with the same title, or adds it.

### 7.6 Not in Phase B

Creating pages, changing status, unpublish and delete (section 8); versions, approval and restore (Phase D); Hindi (Phase F); slug changes (to-do); managing tags (Phase E); the activity log (Phase G). The test screen at `/admin` (local/testing only) gets an edit form for trying the save.

---

## 8. CMS content APIs: create, publish, unpublish, delete (Built)

Phase C. Decisions (2026-12-09): a new page is made by **copying an existing page** of the same type (or empty); the slug is **suggested from the title and editable while creating**; new pages start as **drafts**; delete **hides the page and can be undone**.

### 8.1 New APIs

| API | Permission | What it does |
|---|---|---|
| `GET /cms/slug-suggestion?title=…` | CMS login | A free slug made from the title: `Master of Design` → `master-of-design` (`-2`, `-3`… if taken). |
| `POST /cms/content-items` | `create` for the chosen department | Creates a **draft**: `{ type, title, slug, departmentId, copyFromId }`. Returns the new item (same shape as GET), ready for the edit screen. |
| `POST /cms/content-items/{id}/publish` | see 8.3 | Makes it live: status `PUBLISHED`; sets `publishedAt` to now if empty. |
| `POST /cms/content-items/{id}/unpublish` | `delete` | Takes it off the website (status `UNPUBLISHED`); it stays in the CMS. |
| `GET /cms/content-items/{id}/usage` | view the item | Where the page is used, for the "are you sure?" step: menus, other pages that link to it (blocks, hand-picked lists, programme ↔ discipline etc.). |
| `DELETE /cms/content-items/{id}` | `delete` | Hides the page (soft delete). |
| `GET /cms/content-items?type=news&deleted=true` | `delete` | The "Deleted" list of a type, to restore from (only departments where the user has `delete`). Each row has `deletedAt` and `canDelete`. |
| `POST /cms/content-items/{id}/restore` | `delete` | Brings a deleted page back. A published page comes back **unpublished**, so someone checks it before it goes live again; a draft stays a draft. |

### 8.2 Creating a page

- **`type`**, **`title`** required. **`departmentId`**: one of the departments the user can `create` in.
- **`slug`**: `a-z`, `0-9` and hyphens, max 200, not used by any page (deleted pages too, since they can be restored). The CMS fills it from `/cms/slug-suggestion` and lets the editor change it. **Fixed after creation** (slug changes stay on the to-do list).
- **`copyFromId`** (optional): a page **of the same type** the user can see. Copied: summary, thumbnail, hero, the type's own fields, the links this page edits (e.g. a programme's disciplines, campuses, people), sections with all blocks, facts, contacts, tags and SEO. **Not copied:** title, slug, status (draft), publish/expiry dates, featured, order, the SEO canonical URL (it pointed at the copied page), and the links edited on other pages (e.g. a discipline's programmes: they belong to those pages). The copy is checked with the same rules as a save; if the copied page breaks one (e.g. it links to a deleted page), the 400 list says what.
- Without `copyFromId` the page starts empty (only the common fields). Types with required fields (e.g. news `body`, programme `programmeType`) get them on the first save; it can't be published before that (8.3).
- The new item is owned by `departmentId`; `createdBy` / `updatedBy` = the user.

### 8.3 Publish and unpublish

| Change | Permission | Why |
|---|---|---|
| Draft → published (first time) | `edit` | While approval is off every save goes live anyway, so whoever builds the page can publish it. With approval on (Phase D) it becomes a request. |
| Unpublished → published again | `delete` | Bringing back a page someone took down is the same decision as taking it down. |
| Published → unpublished | `delete` | |

- **Publishing checks the page is complete** with the save rules (required fields and links filled, e.g. a discipline's faculty). If not: 400 with the list, e.g. `fields is required for news items` (an empty news page) or `fields.body is required`.
- Already in that status: nothing changes (200).

### 8.4 Delete and restore

- **Delete** sets `deletedAt`; the page is hidden from the website and from CMS lists, but nothing else is removed. The website already ignores hidden pages everywhere (menus, lists, cards, links from other pages), so nothing breaks; `/usage` lets the CMS warn the editor first.
- **Restore** clears `deletedAt`; a published page becomes `UNPUBLISHED`, a draft stays `DRAFT`.
- **Usage** lists menus (also when the page is a menu heading) and pages that aren't deleted and use it: page cards and links in sections, hand-picked lists, and links kept on the other page (e.g. the programmes listing a discipline), each with where, e.g. `Section "Our programmes": hand-picked list`.
- Deleting a page doesn't delete its media files.

### 8.5 Test screen (`/admin`, local and testing only)

A **New page** button on each type's list (type, title, slug from the suggestion, department, "copy from" picker), and **Publish / Unpublish / Delete** buttons on the page view with the usage list; a **Deleted** tab with **Restore**.

## 9. CMS content APIs: versions and approval (Built)

Phase D (design approved 2026-12-09). The rules were agreed earlier ([`cms-access-and-workflow.md`](./cms-access-and-workflow.md), section 5): approval sits behind a site-wide switch that is **off at launch**; every change that goes live becomes a **version**, and the **last 5** are kept. This section turns them into APIs and tables, and settles how they fit with what Phases B and C built.

### 9.1 Points to confirm

| # | Proposal | Why |
|---|---|---|
| 1 | **Approval only guards what is on the website.** Saving a page that isn't live (a draft, or an unpublished page) never needs approval. Going live does: saving a published page, publishing, unpublishing, deleting a published page, restoring a version of a published page. | Phase C added drafts. A draft can be built up over several saves; the approver checks it once, at publish. |
| 2 | **Every save makes a version, not only live ones** (drafts too). Status changes (publish, unpublish, delete) don't. The **first** save of an existing page also keeps the page **as it was before**, (`BEFORE_CMS`), so the first CMS edit can be undone. A page created in the CMS starts with version 1 (`CREATED`). | Simple rule, and nothing is lost on the first edit of the 520 imported pages. |
| 3 | **Restoring a version brings back the content only.** The slug, status and department stay as they are now. It is checked like a save and goes through approval like one. | Restoring shouldn't publish, unpublish or move a page. |
| 4 | **While a change is waiting, nobody else can change that page**, approvers included: no saves, publish or unpublish (409 `CHANGE_PENDING`). Only the person who sent it can update or withdraw it; approvers approve or reject it first. A **direct delete** is the one exception: it cancels the waiting change. The sender of a **publish request** may keep saving the draft (it isn't live; the approver approves the draft as it is then). | The approved change never overwrites someone else's work. |
| 5 | **Two editors at once: keep `expectedUpdatedAt`** (built in Phase B) instead of the version number section 5.2 mentions. | Same protection, already built; the CMS doesn't change. |

### 9.2 What happens on each action

`can.publishDirectly` (new, on every item) = the switch is off, **or** the user has `approve` for the item's department and English.

| Action | Page live? | `publishDirectly` | Result |
|---|---|---|---|
| Save (PUT) | No (draft / unpublished) | — | Saved now (200) |
| Save (PUT) | Yes | Yes | Live now (200) |
| Save (PUT) | Yes | No | **Waits for approval** (202, the pending change) |
| Publish | — | Yes | Live now (200) |
| Publish | — | No | Waits (202) |
| Unpublish / delete a published page | — | Yes / No | Now (200 / 204) / waits (202) |
| Delete a page that isn't live, restore a deleted page | — | — | Now (they don't change the website) |
| Restore a version | Same as Save | | |

- The **permission to ask** is the same as in Phases B and C (`edit` to save, `edit`/`delete` to publish, `delete` to unpublish or delete). **Approving** needs `approve` for the item's department and English.
- A change is **checked when it is sent** (400 with the list, like a save) and **again when it is approved** (the page it links to may have been deleted in between).
- **Deleting** a page cancels its waiting change (the sender sees "cancelled").
- **Turning the switch off** doesn't touch changes already waiting: approvers still approve or reject them. New saves go live.

### 9.3 New APIs

**Versions**

| API | Permission | What it does |
|---|---|---|
| `GET /cms/content-items/{id}/versions` | view | The kept versions, newest first: number, title, who, when, why (`BEFORE_CMS`, `CREATED`, `SAVE`, `APPROVED`, `RESTORED` from n). |
| `GET /cms/content-items/{id}/versions/{n}` | view | That version in full (the same shape as GET item), plus which parts differ from the page now, e.g. `["title", "fields.body", "sections"]`. |
| `POST /cms/content-items/{id}/versions/{n}/restore` | edit | `{ expectedUpdatedAt }`. Saves that version's content as a new change (9.1 point 3). |

**Approval switch**

| API | Permission | What it does |
|---|---|---|
| `GET /cms/settings/approval` | CMS login | `{ required: false }` |
| `PUT /cms/settings/approval` | Super Admin | `{ required: true }`. Takes effect at once. |

**Approvals** (as planned in `cms-access-and-workflow.md` 5.5)

| API | Who | What it does |
|---|---|---|
| `GET /cms/approvals?view=to-approve` | approvers | Changes waiting that the user may approve. |
| `GET /cms/approvals?view=mine` | everyone | The user's own changes: waiting, approved, rejected (with the comment), withdrawn, cancelled. Opening it marks the results as seen. |
| `GET /cms/approvals/counts` | everyone | `{ toApprove, myUnseenResults }` for the menu badges. |
| `GET /cms/approvals/{id}` | sender, approvers | The change: what it does (`EDIT`, `PUBLISH`, `UNPUBLISH`, `DELETE`), the live page, the proposed page, which parts differ, and the titles of the pages and files it refers to. |
| `POST /cms/approvals/{id}/approve` | approvers | Applies it (a new version, `APPROVED`). |
| `POST /cms/approvals/{id}/reject` | approvers | `{ comment }` (required). Back to the sender, who can change it and send again. |
| `POST /cms/approvals/{id}/withdraw` | sender | Cancels it while it's still waiting. |

The **sender updates** a waiting change by saving the page again (PUT): the same change is updated, not a second one sent.

**Added to existing responses**

- `GET /cms/content-items/{id}`: `can.publishDirectly`; `pendingChange` (who sent it, when, what, whether it's mine) or null; `lastRejection` (comment, who, when) when the latest change was rejected and nothing newer was sent. The edit screen shows the banner from these; the sender's edit screen loads the proposed page from `GET /cms/approvals/{id}`.
- **PUT, publish, unpublish, DELETE**: **202** with the pending change when it waits for approval; otherwise as now.
- **409** `reason: CHANGE_PENDING` (with `changeId`) when someone else tries to change a page that has a waiting change ("X sent a change for this page on <date>. It must be approved, rejected or withdrawn first."), or when the sender asks for something else while their own change waits ("You already sent a change for this page. Withdraw it first.").
- A change that waits is checked against the save rules **again when it is approved**: if it fails (e.g. a linked page was deleted meanwhile), approve returns 400 with the list and the approver rejects it with a comment.

### 9.4 Database (new tables; a migration)

| Table | Columns |
|---|---|
| `content_versions` | id, content item, number (1, 2, 3… per item, keeps counting), the page as GET item shows it (JSON), why (`BEFORE_CMS` / `SAVE` / `APPROVED` / `RESTORED`), restored from (number), created by, created at. After each new one, all but the newest 5 of that item are deleted. |
| `content_changes` | id, content item, action (`EDIT` / `PUBLISH` / `UNPUBLISH` / `DELETE`), language (`en` for now; Hindi in Phase F is approved separately), the proposed page (save body JSON, for `EDIT`), `updatedAt` of the page when sent, status (`PENDING` / `APPROVED` / `REJECTED` / `WITHDRAWN` / `CANCELLED`), sent by / at, reviewed by / at, comment, seen by the sender at. **At most one `PENDING` per item and language** (database rule). Kept after they finish, for "My changes". |
| `site_settings` | One row `cms.approval_required` (`BOOLEAN`). No row = off. |

`content_items.updatedBy` stays the person whose change it is (also when an approver applied it); the approver is on the change and the version.

### 9.5 Test screen (`/admin`, local and testing only)

Versions list on the page view (open one, restore it); an **Approvals** screen (to approve / mine, with approve, reject with comment, withdraw) and count badges; the approval switch for Super Admins; the 202 / `CHANGE_PENDING` messages on save.

### 9.6 Not in Phase D

Hindi and its separate approval (Phase F), email (later), the activity log (Phase G), approvers editing a change before approving (they reject it with a comment instead).

---

## 10. CMS APIs: menus, site settings and tags (Built)

Phase E (design approved 2026-12-10). These screens edit things that are **not pages**: the header and footer menus, sitewide settings (settings, themes and sitewide contacts) and the tags. The permissions already exist (`navigation.manage`, `site.manage`, `taxonomies.manage`; see [`cms-permissions.md`](./cms-permissions.md) section 4). They aren't tied to a department or language; today only Web Admin and Super Admin have them.

### 10.1 Agreed points

| # | Rule | Why |
|---|---|---|
| 1 | **Changes here go live at once.** No approval and no versions. The activity log (Phase G) will record who changed what. | Only admins can make them, and the approval flow (section 9) is built around pages. |
| 2 | **A menu item shows the page's title.** There is no separate menu label. Renaming a page renames its menu item too. | The table has no label column. A separate label (e.g. footer "Right to Information" vs the page title "Right To Information") would need a schema change; we can add it later if NID asks. |
| 3 | **Menus have at most two levels** (a top item and the pages under it), like the header in Figma. The footer stays flat. Menus only link to CMS pages, not to outside websites. | Matches the design. The table only links to pages. |
| 4 | **A tag's slug can't be changed once the tag is created**; its name can. Slugs must be unique across all tags (checked by the API, with a database rule added). | The website and saved page sections (dynamic lists) look tags up by slug, so changing it breaks them. Today nothing stops two tags sharing a slug. |
| 5 | **A tag can only be deleted when nothing uses it**: no page has it and no dynamic list filters by it. The CMS shows where it's used. A tag group can only be deleted when it has no tags. | Avoids silently changing lists on the website. Editors remove the tag from pages first. |
| 6 | **Site settings: the CMS edits the values of settings that exist; it doesn't add or remove them.** A new setting only does something once the website reads it, so a developer adds it. | Today there is one: `default_seo_title_suffix`. |
| 7 | **Themes: the CMS adds, edits and deletes themes** (name, description, the 5 colours, the 3 motifs) and **switches each one on or off** (`isActive`; any number can be on). Colours must be `#RRGGBB`. **The website API sends only the themes that are on**; how the website uses them is the website's call. **A motif is a name** (e.g. `peacock`, artwork in the website code) **or an image** from the media library. | Decided 2026-12-10. Nothing else links to a theme, so deleting one is safe. An image used as a motif can't be deleted from the media library (its usage shows the theme). |

### 10.2 New APIs

**Menus** (`navigation.manage`)

| API | What it does |
|---|---|
| `GET /cms/menus` | The menus (`header`, `footer`) with the number of items. |
| `GET /cms/menus/{key}` | The whole menu as a tree, **including hidden items and pages that aren't live** (each item: page id, title, slug, status, shown/hidden, children). Also a `revision` code. |
| `PUT /cms/menus/{key}` | Saves the whole menu: `{ revision, items: [{ contentItemId, visible, children: [...] }] }`. The order in the list is the order on the site. |

- The menu is saved **as a whole**, like a page's sections: the CMS sends the tree, the API replaces the rows.
- **Checks (400 with the list):** the page exists and isn't deleted; at most two levels (point 3); a page that has items under it appears only once in that menu (the table stores the parent as a page, so it must be unambiguous). A page with nothing under it may appear more than once (the header has one today: "Shifting Paradigms" under Events and under Industry Connect).
- Pages that aren't live may be in the menu; the website leaves them out until they're published (as now). The CMS marks them "not live".
- **Two admins at once:** `revision` changes whenever the menu changes; a PUT with an old one gets 409 `reason: MENU_CHANGED` ("Someone else changed this menu. Reload it.").
- Deleting a page doesn't remove it from menus (the website just stops showing it); its usage list (section 8) already shows the menus it's in.

**Site settings, themes, sitewide contacts** (`site.manage`)

| API | What it does |
|---|---|
| `GET /cms/site-settings` | The settings: key, group, type, value. |
| `PUT /cms/site-settings/{key}` | `{ value }`. Checked against the setting's type (text, number, true/false, JSON). 404 for an unknown key. |
| `GET /cms/themes` | All themes. |
| `POST /cms/themes` | `{ name, description, isActive, colour1…colour5: "#RRGGBB", motif1…motif3: { name } or { mediaId } }`. Colours are stored in capitals. A motif image must be an image from the media library. |
| `PUT /cms/themes/{id}` | The same fields; replaces the theme. |
| `DELETE /cms/themes/{id}` | Deletes it. |
| `GET /cms/contact-details` | The sitewide contacts, in order. |
| `PUT /cms/contact-details` | Saves the whole list: `{ items: [{ label, type: EMAIL \| PHONE, value }] }` in order. Emails are checked; phone numbers are free text (e.g. "+91 79 2662 9500 / 2662 9600"). |

- **Changed website APIs (themes), tell the frontend team:** `GET /public/themes` returns **only the themes that are on** (it used to return all), and `motif1`…`motif3` are now objects `{ name, image }` (`image` is a media object with URL and alt text when the motif is an image, else null; `name` is null then). `GET /public/site-config` sends **`themes`** (all themes that are on, the same list) instead of the single `theme`.
- The **approval switch** (`cms.approval_required`) stays on its own Super Admin screen (section 9) and isn't in this list.
- **Fix to an existing API:** `GET /public/site-config` used to return every row of `site_settings`, including the approval switch. It now leaves out the `cms` group.

**Tags** (`taxonomies.manage`)

| API | What it does |
|---|---|
| `GET /cms/tag-groups` | Groups with their tags, in order, each tag with the number of pages that have it. |
| `POST /cms/tag-groups` | `{ key, name }`. The key (e.g. `person_recognition`) is fixed once created: the website uses it. |
| `PATCH /cms/tag-groups/{id}` | `{ name }` |
| `DELETE /cms/tag-groups/{id}` | Only when it has no tags (point 5). |
| `POST /cms/tag-groups/{id}/tags` | `{ name, slug }`. The slug is suggested from the name; lowercase letters, numbers and hyphens; unique across all tags. |
| `PATCH /cms/tags/{id}` | `{ name }` (point 4). |
| `PUT /cms/tag-groups/{id}/order` | `{ tagIds: [...] }` the new order. |
| `GET /cms/tags/{id}/usage` | Pages (not deleted) that have it and pages whose dynamic lists filter by it. |
| `DELETE /cms/tags/{id}` | Only when unused (point 5); otherwise 409 with the usage. Deleted pages that had it lose it. |

The tag picker on the page form keeps using `GET /cms/tags` (any CMS login).

### 10.3 Database

No new tables. One migration (`20261212090000_tag_slugs_and_theme_motif_images`): a database rule that tag slugs are unique (point 4; today's six are unique), and on `themes` an optional image for each motif (`motif_1_media_id`… linking to `media_assets`, with the motif name becoming optional; each motif has a name or an image). The same migration **switches on all 11 existing themes** (only Peacock and Default were on), so the website keeps getting all of them. On the testing server it runs with `prisma migrate deploy`.

### 10.4 Test screen (`/admin`, local and testing only)

A **Menus** screen (tree with move up/down, indent/outdent, show/hide, add a page, remove), a **Site** screen (settings, contacts, themes with an add/edit form) and a **Tags** screen (groups, tags, rename, reorder, usage, delete).

### 10.5 Not in Phase E

Separate menu labels and links to outside websites (point 2–3), adding new site settings from the CMS, linking tag groups to content types (open decision 1), Hindi (Phase F), the activity log (Phase G).

---

## 11. Hindi: CMS and website APIs (Built)

Phase F. The rules agreed earlier are in [`cms-access-and-workflow.md`](./cms-access-and-workflow.md), section 6: Hindi is stored in the database, the website asks with `?lang=hi`, an empty Hindi text falls back to English, and Hindi has its own approvers. (A "Hindi may be out of date" flag was built and then dropped on 2026-12-11 as out of scope; see point 6.) This section turns them into columns and APIs.

**Decided 2026-12-10: the site supports English and Hindi only**, and no other language will be added. So each English text column gets a **Hindi column next to it** (e.g. `title` and `title_hi`, `bio` and `bio_hi`), instead of a separate translations table.

### 11.1 Rules (confirmed 2026-12-10)

| # | Proposal | Why |
|---|---|---|
| 1 | **A `_hi` column next to every English text column the website shows** (list in 11.4). Empty (`null`) = no Hindi yet. | Easy to see and query. A section's or block's Hindi is on the same row as its English, so it stays with it when the page is saved and the rows are rebuilt (section 7.2). |
| 2 | **What is translated:** text shown to visitors as words, names included: title, summary, the type's text fields (e.g. `bio`, `eligibility`, `answer`), section titles, `TEXT` block text, `LINK` labels, fact labels and values, contact labels and person names, SEO text, image alt text and captions, tag and tag group names, position titles (e.g. "Director"), programme role labels, text site settings, sitewide contact labels. **Not translated:** slugs, URLs, emails, phone numbers, numbers, dates, options, codes (e.g. short names, reference numbers, theme motif names), theme names, department and role names. | The website shows the first group; the second is the same in both languages, or only the CMS shows it. |
| 3 | **The page save carries both languages.** `GET /cms/content-items/{id}` returns each text with its Hindi beside it (`title` and `titleHi`, block `text` and `textHi`, `fields.bio` and `fields.bioHi`…); the save (PUT) sends both back. The `Hi` parts are **required** like every other part (send `null` for "no Hindi"), so a CMS bug can't wipe the Hindi. | One form, one save, one version. Nothing has to be matched up afterwards. |
| 4 | **Each person changes only the language they may edit.** The backend compares the save with the page as it is now: someone without `edit` for English who changes English text gets **403**, and the same for Hindi. A Hindi editor can't change the structure, images, links, dates or tags either: those belong to English. | Hindi editors translate only (agreed in `cms-permissions.md` §5); English editors don't overwrite Hindi by accident. |
| 5 | **Hindi goes live when saved**, with the same approval rules as English. With the approval switch on and the page live, a change waits unless the user can approve **every language it changes**: a Hindi-only change needs a Hindi approver, an English-only one an English approver, a change to both needs both. **One waiting change per page** (not one per language). No separate "Hindi ready" switch: text without Hindi shows English. | Both languages are in one save, so two waiting changes for the same page couldn't be applied separately. The switch is off at launch, so this rarely matters. |
| 6 | **No "Hindi may be out of date" flag** (dropped 2026-12-11). Saving English stores English and saving Hindi stores Hindi; NID keeps the two in step, using the page versions to see what changed in English. The page only remembers when its Hindi was last saved (`hindi_text_updated_at`; null = no Hindi). | Making the flag reliable needed a stored copy of the English per Hindi save, an old/new comparison screen and a "Hindi checked" action (even a spelling fix would flag the page): out of scope. |
| 7 | **Page-wide actions stay English-side:** creating, publishing, unpublishing, deleting, restoring, slug, department. Versions hold both languages (the last 5 saves of the page). | Hindi editors only change Hindi text. |
| 8 | **Importing NID's Hindi:** a separate Hindi file per page, `prisma/content/hi/<slug>.json`, with the same layout as the English file but only the text. A new script fills in the `_hi` columns only and never touches English, so it also works on pages edited in the CMS. It matches sections and blocks by position against the page as it is now, and refuses if they don't line up. | NID's 19 Hindi documents follow the English ones. If one doesn't line up with our page, I tell you instead of guessing. |

### 11.2 Website APIs

- Every public API that returns text takes **`?lang=hi`**: `GET /public/content/{slug}`, `/public/content-items`, `/public/navigation/{menuKey}`, `/public/taxonomies`, `/public/site-config`, `/public/contact-details`, `/public/collaborators`. `lang` is optional (`en` is the default); anything other than `en` or `hi` gives 400. Themes and content types don't change.
- **Same response shape in both languages.** With `lang=hi`, each text is the Hindi when there is one, otherwise the English. This covers the page, its sections, its cards (`title`, `heroText`), linked pages in `detail`, alt text, tag names and menu items (a menu item shows its page's title).
- The page response adds **`language`** (`"en"` or `"hi"`) and **`hasTranslation`** (true when the page has any Hindi text), so the website can, for example, show "This page is not yet available in Hindi". `GET /public/site-config` adds **`languages`** (`["en", "hi"]`) for a language switch.
- **No `…Hi` key ever appears in a website response**, in either language.
- **Slugs are the same in both languages.** How the website shows the language in its own URLs (e.g. `/hi/...`) is the website's choice.

### 11.3 CMS APIs

No new page APIs: the existing ones carry Hindi (point 3).

| API | Change |
|---|---|
| `GET /cms/content-items/{id}` | Every translatable text has its `Hi` partner. New: `hindi` = `{ hasTranslation, hindiTextUpdatedAt }`. `can.edit` and `can.approve` are for English; new `can.editHindi` and `can.approveHindi` are for Hindi. The form (`GET /cms/content-types/{key}/form`) marks each field that has Hindi with `hindi: true`; its partner is `fields.<name>Hi`. |
| `PUT /cms/content-items/{id}` | Sends the `Hi` partners too (required, `null` = none). 403 when the user changed a language they can't edit (point 4). 202 when it waits for approval (point 5). |
| `POST /cms/content-items` (create) | An empty page has no Hindi. Copying a page copies its Hindi too. |
| `GET /cms/content-items` (list) | New filter `hindi=missing`: pages with no Hindi text. Each row has `hasHindi`. |
| Versions, approvals | Unchanged APIs. Versions and waiting changes include both languages; each change has `languages` (e.g. `["hi"]`), the languages it touches. Restoring a version from before Phase F clears the page's Hindi (those versions have none), so it needs Hindi edit too. |
| `PATCH /cms/tags/{id}`, `PATCH /cms/tag-groups/{id}` | Also `nameHi` (left out = unchanged, `null` or `""` = none). The lists return `nameHi`. |
| `PATCH /cms/media/{id}` (and upload) | Also `altTextHi`, `captionHi`. |
| `PUT /cms/site-settings/{key}` | Also `valueHi` (text settings only). |
| `PUT /cms/contact-details` | Each item also `labelHi`. `GET /cms/contact-details` returns it. |

**Who can do what:** changing Hindi text needs `content.<type>.edit` for the page's department **and Hindi**; changing English text needs it for English, as now. So a Hindi Editor role (edit, all departments, Hindi only) can't change English, and an English editor can't change Hindi unless their role includes it. Tags, media, settings and contacts keep their own permissions (`taxonomies.manage`, `media.upload`, `site.manage`).

**Links:** programme `people` entries take `roleLabelHi`, person `positions` entries `titleHi` (both required in the save, `null` = none). A position (e.g. "Director") is one row shared by everyone who holds it, so its Hindi is set when a page sends one and is never cleared by one person's page.

**Errors:** a missing Hindi part gives 400 (`titleHi is required (send null for no Hindi)`). Changing English without English edit gives 403 "You can only change the Hindi text of this page…"; changing Hindi without Hindi edit gives 403 "You can't change the Hindi text of this page…".

### 11.4 Database (one migration)

New nullable `_hi` columns, next to their English column:

| Table | Hindi columns |
|---|---|
| `content_items` | `title_hi`, `summary_hi`; plus `hindi_text_updated_at` (point 6) |
| `sections` | `title_hi` |
| `section_content_blocks` | `text_value_hi` (`TEXT` text and `LINK` label) |
| `content_item_facts` | `label_hi`, `value_hi` |
| `content_item_contacts` | `label_hi`, `person_name_hi` |
| `seo_meta` | `meta_title_hi`, `meta_description_hi`, `keywords_hi`, `og_title_hi`, `og_description_hi` |
| `media_assets` | `alt_text_hi`, `caption_hi` |
| `content_item_media` | `alt_text_override_hi` |
| `taxonomies`, `taxonomy_terms` | `name_hi` |
| `positions` | `title_hi` |
| `programme_people` | `role_label_hi` |
| `site_settings` | `value_hi` |
| `contact_details` | `label_hi` |
| Type tables | `campuses`: `address_hi`, `campus_size_hi`. `disciplines`: `student_work_description_hi`. `people`: `designation_hi`, `department_hi`, `bio_hi`, `current_role_hi`. `programmes`: `duration_hi`, `eligibility_hi`, `curriculum_overview_hi`, `partner_institution_hi`, `collaboration_country_hi`. `news`: `body_hi`. `notifications`: `notification_type_hi`. `student_works`: `student_name_hi`. `convocations`: `message_hi`. `event_themes`: `description_hi`. `research_centers`: `about_hi`. `student_awards`: `award_name_hi`. `library_resources`: `publisher_hi`. `jobs`: `position_title_hi`, `department_hi`. `regulatory_documents`: `document_category_hi`, `issuing_authority_hi`. `faqs`: `question_hi`, `answer_hi`. `collaborations`: `partner_name_hi`, `country_hi`, `collaboration_type_hi`, `description_hi`. `partners`: `city_hi`, `country_hi`. `books`: `author_hi`, `discipline_hi`. |

`content_changes`: the one-waiting-change rule becomes per page, and the change records which languages it touches. No English data changes. The `languages` table stays: roles use it to say English, Hindi or both.

**Rule for later:** a new text column the website shows gets its `_hi` partner in the same migration.

### 11.5 Test screen (`/admin`, local and testing only)

The edit screen is the save body as JSON, so each `…Hi` key is the Hindi box beside its English; a note says which language the user may change. The page list has a "Hindi" column and the "Hindi missing" filter; the page view shows the Hindi title, summary and status. Tags (rename asks for the Hindi name), settings and sitewide contacts have Hindi inputs. Media Hindi is set through the API (the test screen has no media edit form).

### 11.6 After the build: NID's Hindi documents

NID's 19 Hindi documents go into `prisma/content/hi/` and are imported with the new script (point 8). I check each one against its English page first and list any that don't line up, or any Hindi text with no English page yet (for example "President of India", which has no page).

**The Hindi file** (`prisma/content/hi/<slug>.json`): the English file's layout, text only. Every part is optional; a part left out keeps its Hindi.

```json
{
  "slug": "nid-press",
  "title": "एनआईडी प्रेस",
  "summary": "…",
  "sections": [
    { "title": "परिचय", "blocks": [{ "type": "text", "text": "<p>…</p>" }, { "type": "image" }] },
    {},
    { "title": "सूची", "blocks": [{ "type": "link", "label": "कैटलॉग" }] }
  ],
  "facts": [{ "label": "…", "value": "…" }],
  "contacts": [{ "label": "…", "personName": "…" }],
  "seo": { "title": "…", "description": "…" },
  "detail": { "bio": "…" },
  "positions": ["निदेशक"]
}
```

- `sections`, when given, lists **every** section of the page in order (`{}` for one with nothing to translate). A section's `blocks`, when given, lists every block in order; `image`, `video` and `reference` blocks only hold their place.
- `facts` and `contacts`, when given, list every one in order. `detail` takes the type's fields that have Hindi (e.g. a person's `bio`). `positions` is the Hindi of a person's positions in order; a position (e.g. "Director") is shared by everyone who holds it.
- Run: `npx tsx prisma/import-hindi.ts prisma/content/hi/<slug>.json` (in the app container, like `import-page.ts`). If anything doesn't line up, nothing is written and the problems are listed.
- **Re-importing the English file** (`import-page.ts`) rebuilds sections, facts and contacts, so their Hindi is lost: the script warns, and the Hindi file must be imported again afterwards.

### 11.7 Not in Phase F

Hindi slugs or URLs, publishing a page in only one language, automatic translation, Hindi in search, a third language.
