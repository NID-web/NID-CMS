# CMS Guide — How Content Gets In, and What the CMS Must Let Editors Do

This guide is for developers building the **CMS** (the admin side where editors add and edit content). It explains how content is structured, what each setting does on the public website, and what the CMS needs to support.

- **Status (Dec 2026):** CMS login, roles, departments and the admin APIs for them are **built**. The content-editing and media upload APIs are **not built yet**; the website reads content through the public, read-only APIs (see [`frontend-api-guide.md`](./frontend-api-guide.md)).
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
| Status | `status` | `DRAFT` / `PUBLISHED` / `UNPUBLISHED` / `ARCHIVED`. **Only `PUBLISHED` appears on the website.** A save goes live straight away, or waits for approval when the site-wide approval switch is on (off at launch; see [`cms-access-and-workflow.md`](./cms-access-and-workflow.md), section 5) |
| Owner department | `department_id` *(planned)* | Not shown on the website. Decides which roles can edit the item |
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
- **Several (slider):** `hero_section_configs` (mode `STATIC` / `CAROUSEL` / `AUTO_ROTATE`, rotation interval) + ordered `hero_section_media` rows. When present, this wins over the single banner.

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
| Themes + active theme | `themes` |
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
- [ ] Hindi (translations) in the CMS and public APIs
- [ ] Versions: last 5 per item, view and restore
- [ ] Approval flow with pending changes + site-wide switch (off at launch), approval lists and badges
- [ ] Activity log screen (last)
- [ ] Media upload + library
- [ ] Item list per content type (all statuses, search, filter)
- [ ] Item create/edit: common fields + featured + order + dates + status
- [ ] Type-specific fields and relationship pickers
- [ ] Tag picker on the item form
- [ ] Manage tag groups and tags
- [ ] Sections editor (SPECIFIC blocks; STRUCTURED curated/dynamic)
- [ ] Hero images (single / slider)
- [ ] SEO panel
- [ ] Page contacts
- [ ] Menus editor
- [ ] Site settings, themes, sitewide contacts
- [ ] Soft delete, `created_by`/`updated_by`, change log
- [ ] Preview of drafts (needs the non-public visibility rule)
