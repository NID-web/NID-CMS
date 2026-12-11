# Frontend API Guide — How to Fetch Content for the Website

This guide is for frontend developers building the NID website. It explains **which API to call for what**, and how the responses fit together.

- Every endpoint listed here is public: no login, read-only.
- Full request/response details, with a "Try it out" button, are in Swagger at **`/api/docs`** (local: http://localhost:3001/api/docs), under the **public-content** and **public-site** groups.
- The database behind all this is described in [`database-schema.md`](./database-schema.md). You don't need it to use the APIs.
- **Hindi:** add `?lang=hi` to any call. See section 2.10.

---

## 1. The big picture

Everything on the site is a **content item**: the Home page, the History page, each news article, each event, each person, each campus.

- Every content item has a **content type** (`static`, `news`, `event`, `person`, `campus`, …) and a unique **slug** (`home`, `history`, `drawing-dialogues`, …).
- Every content item has **its own page**, fetched by its slug.

So the website only ever needs two kinds of call:

| You want… | Call | Example |
|---|---|---|
| **One page** (any page: home, a news article, a person) | `GET /public/content/{slug}` | `/public/content/home` |
| **A list of items** of one type (news list, alumni list, a "top 3" tile) | `GET /public/content-items?contentType=…` | `/public/content-items?contentType=news&isFeatured=true&limit=3` |

Plus a few **sitewide** calls (menus, footer, theme). See section 6.

---

## 2. Key concepts

Read this once. Every API in this guide uses these ideas.

### 2.1 Content type

**What it is:** the *kind* of an item: `static` (plain pages like Home, History), `news`, `event`, `person`, `campus`, `programme`, `notification`, `student_work`, … (22 in total).

**How to use it:**
- A page response tells you its type in `contentType.key`. Use it to pick the right layout (an event page looks different from a person page).
- The list API **requires** it: `contentType=news`.
- Get the full list from `GET /public/content-types`.

### 2.2 Slug

**What it is:** the unique, URL-friendly name of an item, e.g. `home`, `history`, `drawing-dialogues`. No two items share a slug, even across types.

**How to use it:**
- Fetch any page with `GET /public/content/{slug}`.
- Build website links from it (e.g. `/events/drawing-dialogues`). Every card carries `slug`.
- Use the slug, never the numeric `id`, for links and routing.

### 2.3 Status and visibility (you never need to filter)

**What it is:** editors can keep an item as a draft, publish it, set an **expiry date**, or delete it.

**How it affects you:** the public APIs return **only** items that are published, not deleted, and not past their expiry date. Drafts and expired items simply don't exist for the website: a page returns `404`, and lists leave them out. There is no parameter for this, and you don't need one.

Example: a notification with an expiry date of 31 March disappears from every list and its own page on 1 April, with no frontend change.

### 2.4 Featured (`isFeatured`)

**What it is:** a yes/no checkbox an editor ticks on an item to mark it as a **highlight**. Any content type can be featured.

- It belongs to the **item**, not to a page. A featured news item is featured everywhere.
- Editors decide what's featured (developers set it today, until the CMS exists). Featuring or un-featuring an item changes the website immediately, with no code change.

**How to use it:** add `isFeatured=true` to a list call.

```
Featured news for the home tile:
GET /public/content-items?contentType=news&isFeatured=true&limit=3

Featured events:
GET /public/content-items?contentType=event&isFeatured=true&limit=3
```

Leave `isFeatured` out to get **all** items (featured and not). `isFeatured=false` returns only the non-featured ones (rarely needed).

**Special case:** for `collaboration` items, featured means "show this partner's logo in the footer". `GET /public/collaborators` returns exactly those.

### 2.5 Tags (taxonomies)

**What they are:** labels that pick out a **sub-group** of items within a content type. For example, out of all `person` items, some are tagged *Notable Alumni*.

They come in two levels:

- **Tag group** (called a *taxonomy* in the API): a family of related tags, e.g. *Person Recognition*.
- **Tag** (called a *term*): one label in that group, e.g. *Notable Alumni*, with a **slug** like `notable-alumni`.

Current tags (a snapshot, check the API for the live list):

| Tag group (`key`) | Tags (`slug`) | Used with `contentType` |
|---|---|---|
| Person Recognition (`person_recognition`) | `pride-of-nid`, `notable-alumni`, `faculty-stalwart` | `person` |
| Event Category (`event_category`) | `academic-calendar` | `event` |
| Notification Type (`notification_type`) | `circular` | `notification` |

**Facts to know:**
- Editors put tags on items by hand. Once tagged, the item shows up in every list filtered by that tag automatically.
- An item can have **several** tags (a person can be both `pride-of-nid` and `notable-alumni`).
- New tags can be added at any time without code changes (by developers today, by editors once the CMS exists), so **don't hardcode the list**. Read it from `GET /public/taxonomies`:

  ```json
  [
    {
      "key": "person_recognition",
      "name": "Person Recognition",
      "terms": [
        { "slug": "pride-of-nid", "name": "Pride of NID" },
        { "slug": "notable-alumni", "name": "Notable Alumni" }
      ]
    }
  ]
  ```
  Use a term's `slug` in API calls, and its `name` as the label on screen (e.g. as a filter button).
- Tags are **not formally tied to a content type**. The "Used with" column above is the convention the content follows. Asking for `contentType=news&taxonomyTermSlug=notable-alumni` just returns an empty list.

**How to use them:** add `taxonomyTermSlug=<tag slug>` to a list call.

```
Notable alumni:     GET /public/content-items?contentType=person&taxonomyTermSlug=notable-alumni&limit=5
Pride of NID:       GET /public/content-items?contentType=person&taxonomyTermSlug=pride-of-nid&limit=5
Academic calendar:  GET /public/content-items?contentType=event&taxonomyTermSlug=academic-calendar&sort=orderIndex:asc
Circulars:          GET /public/content-items?contentType=notification&taxonomyTermSlug=circular
```

A misspelled tag returns `404 Unknown taxonomy term`, not an empty list.

**Example: filter buttons on a People page.** Call `GET /public/taxonomies`, take the `person_recognition` group, show one button per term (`name`), and on click call the list API with that term's `slug`.

### 2.6 Display order (`orderIndex`) and publish date (`publishedAt`)

Two ways to order a list, chosen with `sort`:

| `sort` | Order | Use for |
|---|---|---|
| `publishedAt:desc` (default) | Newest first | News, notifications, "latest" tiles |
| `orderIndex:asc` | The order **editors** set by number (1, 2, 3…) | Lists with a fixed order, e.g. the academic calendar |
| `title:asc` | A–Z | Directories, e.g. people or campuses |
| `random` | A different random pick of `limit` items on every request (`page` is ignored) | "Recommended books" cards |

Event lists can't be sorted by the event's own start date yet. Use `orderIndex:asc` (editors number calendar rows in calendar order), or sort `eventDates` on the frontend.

### 2.7 Combining options

Options are combined with **AND**:

```
Featured items that are also academic-calendar events:
GET /public/content-items?contentType=event&taxonomyTermSlug=academic-calendar&isFeatured=true

Top 3 featured news, oldest first:
GET /public/content-items?contentType=news&isFeatured=true&sort=publishedAt:asc&limit=3
```

Only **one** tag per call. For two tags, make two calls.

### 2.8 Sections (what you'll see in a page's body)

A page's body comes as `sections`, in order. Each is one of:

- **`SPECIFIC`**: content written for that page (text, images, video, links). Render its `blocks`.
- **`STRUCTURED`**: a box of **cards** from another content type that an editor placed on that page (e.g. "Student Work" on a discipline page). Render its `items`.

A STRUCTURED section also has a `structuredMode`, which is **CURATED** (editor hand-picked the items) or **DYNAMIC** (picked by a rule such as "latest 3 featured"). This only tells you how the backend chose the items. **Render both the same way.** Details in section 3.

### 2.9 Which one should I use?

| The design shows… | Use |
|---|---|
| "Highlights" / "Featured …" | `isFeatured=true` |
| A named sub-group (alumni, calendar, circulars) | `taxonomyTermSlug=…` |
| "Latest N …" | default sort + `limit=N` |
| A list in a fixed editorial order | `sort=orderIndex:asc` |
| A full listing page with pages | `page` + `limit`, read `pagination` |
| Cards inside one specific page's body | Nothing extra: they come in that page's `sections` |

### 2.10 Language: English and Hindi (`?lang=hi`)

The site has two languages, English and Hindi. Add **`lang=hi`** to a call to get Hindi:

```
GET /public/content/history?lang=hi
GET /public/content-items?contentType=news&limit=3&lang=hi
GET /public/navigation/header?lang=hi
```

- **Works on:** `/public/content/{slug}`, `/public/content-items`, `/public/navigation/{menuKey}`, `/public/taxonomies`, `/public/site-config`, `/public/contact-details`, `/public/collaborators`. `lang` is optional: no `lang` (or `lang=en`) is English. Any other value gives **400**.
- **The response looks exactly the same in both languages.** Only the text changes: `title`, `heroText`, section titles, block text and link labels, `detail` fields (e.g. a person's `bio`), facts, contact labels, SEO text, image alt text, card titles, tag names and menu labels.
- **Text without a Hindi version comes in English,** so nothing is ever blank. Hindi is added page by page, so expect a mix while it's being translated.
- **The same in both languages:** slugs, links, emails, phone numbers, numbers, dates, images, and theme names. Use the same slug for the Hindi page; how the website puts the language in its own URLs (e.g. `/hi/history`) is your choice.
- A page response has **`language`** (`"en"` or `"hi"`, what you asked for) and **`hasTranslation`** (`true` when the page has any Hindi text). With `lang=hi` and `hasTranslation: false`, the whole page is English: you could show "This page is not yet available in Hindi".
- `GET /public/site-config` has **`languages`**: `["en", "hi"]`, for building a language switch.
- **Ask for every call in the same language:** the menus inside a page response already come in the page's language.

---

## 3. Getting a page — `GET /public/content/{slug}`

Returns **one page, fully assembled**: everything that belongs to that page, in one response.

```
GET /public/content/home
GET /public/content/history
GET /public/content/drawing-dialogues      ← an event's own page
GET /public/content/ahmedabad-campus       ← a campus's own page
```

### What's in the response

| Field | What it is |
|---|---|
| `id`, `slug`, `title` | Basic identity |
| `language`, `hasTranslation` | The language asked for (`en` / `hi`), and whether the page has any Hindi text (section 2.10) |
| `heroText` | The short intro/summary text shown with the hero |
| `hero` | Array of hero images. **0** = show nothing, **1** = a static hero, **more than 1** = a slider |
| `thumbnail` | Small image used when this page is shown as a card elsewhere |
| `contentType` | `{ key, displayName }`, e.g. `{ "key": "event", "displayName": "Event" }` |
| `publishedAt` | Publish date |
| `detail` | Fields specific to this content type (see below). `null` for static pages like Home |
| `sections` | The page body, in display order (see below) |
| `contacts` | Page-specific emails/phones (e.g. a department's contact) |
| `facts` | The short facts beside the page, in display order, e.g. `[{ "label": "Established", "value": "1961" }, { "label": "Seats", "value": "19" }]`. Both are editable text. Empty list when the page has none |
| `seo` | Meta title, description, OG image etc. for the `<head>` |
| `navigation` | `{ header, footer }` menus, already included so you don't need a separate call |
| `template` | Page template reference, if any |

### `detail`: type-specific fields

Each content type has its own extra fields, returned in `detail`:

- **event**: `registrationLink`, `liveStreamLink`, plus `schedules` (campus, venue, start/end date)
- **discipline**: `seats`, … plus linked `faculty`, `campuses`, `programmes` (e.g. Bachelor of Design), `facultyMembers`, `studentWorks`. The facts beside a discipline page (Faculty, Programme, Seats, Campus) come from these, not from the page's `facts` list, so they always match the discipline cards
- **campus**: `address`, `mapEmbedUrl`, … plus linked `disciplines`, `serviceCentres`, `labAndFacilities`, `researchCentres` (the facts beside a campus page are in the page's top-level `facts`)
- **research_center**: plus linked `campuses` (e.g. ICNF → Gandhinagar Campus)
- **programme**: plus linked `campuses`
- **book**: `author`, `discipline`. The book's title is the page `title`
- **partner**: `region` (`ASIA`, `AFRICA`, `AUSTRALIA`, `EUROPE`, `AMERICA`; `AUSTRALIA` includes New Zealand), `city`, `country`, `websiteUrl`. The institution name is the page `title`
- **person**, **news**, **notification**, … : their own columns (designation, etc.)

These linked lists (e.g. a campus's disciplines) are fixed relationships, so they always come with the page. You don't fetch them separately.

### `sections`: the page body

A page's body is a list of **sections** (think "boxes"), in order. Each section has a `type`:

**`SPECIFIC`**: content written for this page only. Render its `blocks`, in order:

| `blockType` | Use |
|---|---|
| `TEXT` | `text` |
| `IMAGE` / `VIDEO` | `media` (has `url`, `altText`, `mimeType`, `width`, `height`, `focal`…, see below) |
| `LINK` | `text` = label; link target is `referencedItem.slug` (internal page), `media.url` (document), or `url` (external) |
| `CONTENT_REFERENCE` | `referencedItem`, a card pointing to another page |

**The media object** (images, videos and documents, wherever they appear: `thumbnail`, `hero`, blocks, `ogImage`, logos): `id`, `url`, `altText`, `title`, `caption`, `mimeType`, plus:

- **`width`** / **`height`**: the image's size in pixels, so you can reserve the space before it loads. `null` for videos, PDFs and the few images not measured.
- **`focal`**: `{ "x": 0.5, "y": 0.3 }`, where the main subject is, as fractions of the width and height (0–1, from the top-left corner). Crop around it when a layout needs a different shape (square, 16:9, 2:1), e.g. CSS `object-position: 50% 30%`. **`null` = not set: crop around the centre** (most imported images).

**`STRUCTURED`**: a box showing cards of another content type that an editor placed on this page (e.g. "Student Work" on a discipline page). Render `items` (an array of cards, see section 5). `structuredContentType` tells you what kind of cards they are.

> **Home page note:** Home's response contains only Home's **own** content (hero, statement, film). The home tiles for news, events, alumni, calendar etc. are **not** inside `/public/content/home`. Fetch each with the list API in section 4. See the recipes in section 7.

### Errors

- `404`: no **published** page has this slug (it doesn't exist, is a draft, expired, or deleted).

---

## 4. Getting a list — `GET /public/content-items`

Returns a **list of cards** of one content type, with filtering, sorting and paging. Use it for:
- home page tiles ("top 3 featured news", "notable alumni"),
- full listing pages ("All news", "All events") with pagination.

### Options

| Param | Required | Meaning |
|---|---|---|
| `contentType` | **yes** | Which type to list: `news`, `event`, `person`, `notification`, … Valid values: `GET /public/content-types` |
| `isFeatured` | no | `true` = only items an editor marked **featured** |
| `taxonomyTermSlug` | no | Only items with this **tag**, e.g. `pride-of-nid`. Valid values: `GET /public/taxonomies` |
| `sort` | no | `publishedAt:desc` (default, latest first), `publishedAt:asc`, `title:asc`/`desc`, `orderIndex:asc`/`desc` (order set by editors), `random` (`limit` random items, new on every request; `page` is ignored) |
| `limit` | no | Items per page. Default 12, max 50 |
| `page` | no | Page number, starting at 1. Default 1 |
| `lang` | no | `en` (default) or `hi`: the cards' language (section 2.10) |

### Response

```json
{
  "items": [ /* cards, see section 5 */ ],
  "pagination": { "page": 1, "limit": 3, "total": 2, "totalPages": 1 }
}
```

### Errors

- `400`: `contentType` missing, or a bad value (e.g. `limit=500`).
- `404`: unknown `contentType`, or unknown `taxonomyTermSlug`. A typo returns an error, not a silently empty list.

### Choosing items: featured, tags, order

`isFeatured`, `taxonomyTermSlug` and `sort` are explained in **section 2 (Key concepts)**, with examples of combining them.

---|---|---|
  | Person Recognition | `pride-of-nid`, `notable-alumni`, `faculty-stalwart` | `person` |
  | Event Category | `academic-calendar` | `event` |
  | Notification Type | `circular` | `notification` |

  This table is a snapshot. **Always use `GET /public/taxonomies` for the current list.** New tags can be added without code changes.

  Tags are not formally tied to a content type. The "Used with" column is the convention the content follows.

---

## 5. The card — one shape everywhere

Wherever an item appears **inside** something else (list results, a section's `items`, a `referencedItem`), it comes as the same small **card**:

```json
{
  "id": 1346,
  "slug": "calendar-01-placement-week",
  "title": "Placement Week",
  "heroText": "Short summary text…",
  "thumbnail": { "url": "…", "altText": "…", "mimeType": "image/jpeg", "…": "…" },
  "contentType": { "key": "event", "displayName": "Event" },
  "publishedAt": "2026-01-01T00:00:00.000Z",
  "eventDates": [
    { "startDate": "2026-06-01T00:00:00.000Z", "endDate": "2026-06-05T00:00:00.000Z", "venue": null }
  ]
}
```

- **Linking:** a card's full page is always `GET /public/content/{card.slug}`.
- **`eventDates`**: only on **event** cards (when the event runs, earliest first; can have several entries). `null` for every other type.
- **`positions`**: only on **person** cards: formal positions with their dates, earliest first, e.g. `[{ "title": "Director", "startDate": "1970-10-01", "endDate": "1972-07-31" }]` (a past director's tenure; show it as "October 1970 – July 1972"). `startDate`/`endDate` can be `null`. `null` for every other type. A person's own page has the same list in `detail.positions`.
- **`seats`**, **`faculty`** and **`campuses`**: only on **discipline** cards: the number of seats (text, e.g. `"19"`), its faculty, e.g. `{ "slug": "communication-design-faculty", "title": "Communication Design" }` (to group cards by faculty, as on the B.Des/M.Des pages), and the campus(es) it's offered at, e.g. `[{ "slug": "ahmedabad-campus", "title": "Ahmedabad Campus" }]`, for cards like "Ahmedabad / 19 seats". `null` for every other type.
- **`location`**: only on **partner** cards: `{ "region": "EUROPE", "city": "Milan", "country": "Italy" }` (`city`/`country` can be `null`). Use `region` for the directory tabs (Asia, Africa, Australia, Europe, America) on the International & Collaborative Programmes page; its "Partner Directory" section already returns every partner, in the order NID lists them. `null` for every other type.
- **`book`**: only on **book** cards: `{ "author": "Susannah Shaw", "discipline": "Animation & Film" }` (either can be `null`). The book's title is the card's `title`.
- `thumbnail` and `heroText` can be `null`, so handle missing values.
- Apart from `eventDates`, `positions`, `seats`, `faculty`, `campuses`, `location` and `book`, a card does **not** carry type-specific fields (e.g. a person's designation). If a design needs them, raise it with the backend team rather than calling every item's page.

---

## 6. Sitewide APIs

| Call | Use |
|---|---|
| `GET /public/navigation/{menuKey}` | A menu as a tree (`header`, `footer`). Already included in every page response, so only needed outside a page |
| `GET /public/site-config` | Sitewide settings + `themes`: the themes that are switched on (the same list as `GET /public/themes`) + `languages` (`["en", "hi"]`) |
| `GET /public/themes` | The themes that are switched on in the CMS (any number; e.g. for the "Our Themes" page). Which one to use where is the website's choice |
| `GET /public/contact-details` | Sitewide contact emails/phones (header/footer) |
| `GET /public/collaborators` | Partner logos for the footer strip (name, logo, website link) |
| `GET /public/content-types` | List of all content type keys (for `contentType=`) |
| `GET /public/taxonomies` | List of all tag groups and tags (for `taxonomyTermSlug=`) |

**Themes** (changed 2026-12-10): each theme has `name`, `description`, `colour1`…`colour5` (`#RRGGBB`) and `motif1`…`motif3`. A motif is an object: `{ "name": "peacock", "image": null }` when it is artwork in the website code, or `{ "name": null, "image": { url, altText, width, height, … } }` when it is an image uploaded in the CMS. Only themes switched on in the CMS are returned. `site-config` now has `themes` (a list) instead of `theme`.

**Header menu:** it follows the Figma main menu (9 sections, 45 sub-items, in order). The section headings are pages too (`about-nid`, `programmes`, …). A menu item whose slug starts with `yet-to-confirm-` is a placeholder: its page has only a title and no content yet, and its slug will change once confirmed. One page can appear twice: Shifting Paradigms is under both Events and Industry Connect.

---

## 7. Recipes

### Home page

```
1. GET /public/content/home
     → hero, intro text, Position Statement, NID Film, SEO, header/footer menus

2. One call per tile:
   Featured news (3)      GET /public/content-items?contentType=news&isFeatured=true&limit=3
   Academic calendar      GET /public/content-items?contentType=event&taxonomyTermSlug=academic-calendar&sort=orderIndex:asc
   Featured events        GET /public/content-items?contentType=event&isFeatured=true&limit=3
   Notable alumni         GET /public/content-items?contentType=person&taxonomyTermSlug=notable-alumni&limit=5
   Pride of NID           GET /public/content-items?contentType=person&taxonomyTermSlug=pride-of-nid&limit=5
   Latest notifications   GET /public/content-items?contentType=notification&limit=5

3. Footer partner logos:  GET /public/collaborators
```

These calls don't depend on each other, so make them **in parallel**.

### "All news" listing page with pagination

```
GET /public/content-items?contentType=news&page=1&limit=12
GET /public/content-items?contentType=news&page=2&limit=12
```

Use `pagination.totalPages` to build the pager. Each card links to `/public/content/{slug}`.

### A detail page (news article, event, person, campus…)

```
GET /public/content/{slug}
```

Render `hero`, `title`, `heroText`, then `detail` (type-specific), then `sections` in order.

### Static page (History, About, Charter…)

```
GET /public/content/history
```

Same as any page. `detail` is `null`; the content is in `sections`.

### KMC books: the full list and the random "Recommended Books" cards

Each book is a `book` item. Its card carries the title in `title`, plus `book: { "author": "…", "discipline": "…" }` (either can be `null`).

**Option 1 (recommended): use the KMC page's own sections.**

```
GET /public/content/knowledge-management-centre
```

Two sections in `sections` list books in their `items`:

| Section title | `items` |
|---|---|
| **Recommended Books** | Books picked at random, a different set on every call. How many (10 now) is set in the CMS: the section's result limit, e.g. change 10 to 8. |
| **Books List** | All books, in the KMC's list order (up to 200). |

With this option the CMS controls the number of cards, and the website never needs to change.

**Option 2: call the listing API directly.**

```
Full list:  GET /public/content-items?contentType=book&sort=orderIndex:asc&limit=50&page=1
            (then page=2, and so on, until page = pagination.totalPages; at most 50 per call)
10 random:  GET /public/content-items?contentType=book&sort=random&limit=10
```

Here the website sets the number itself (`limit=10`), so the CMS can't change it. That's why option 1 is the better choice.

**Caching:** if the website caches the response, the random books only change when the cache refreshes, not on every visit.

---

## 8. Rules to remember

1. **Only published content is ever returned.** Drafts, expired items and deleted items never appear, either as pages or inside lists. You don't need to filter.
2. **Use the slug for links,** never the numeric `id`.
3. **Don't hardcode type keys or tag slugs you haven't checked.** Take them from `/public/content-types` and `/public/taxonomies`.
4. **Dates are ISO strings in UTC.** Format them on the frontend.
5. **Image/video URLs are ready to use** (`media.url`).
6. **For Hindi, add `lang=hi` to every call** (section 2.10). Text without Hindi comes in English.
