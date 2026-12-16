# For Sharmila: what the backend could still add or change

From the CMS's Phase 2 check (11 Dec 2026, backend `9cead7d`). The details and how each was found are in `docs/PHASE2-NOTES.md` §4 (the "notes" number), and the CMS side is in `docs/SPEC-CHECK.md` Phase 2. Most important first.

## Rules the CMS checks and the backend doesn't

Any other client of the save API (or a CMS bug) gets past these today.

1. **TEXT tags.** The save keeps `<p> <br> <a href>`, but x-website shows only `<strong> <em> <ul> <ol> <li>` and drops the rest, links included. Could `cleanRichText` keep only those five? (notes 22)
2. **At most 3 featured news items.** Nothing stops a fourth. The CMS checks on save and publish, but it can count only the items the user can see, so an editor limited to one department can go past 3. A 400 on save and publish ("3 news items are already featured. Unfeature one first.") would make it a real rule.
3. **Every section needs a title, and no arrows in LINK labels** (`→ ← ↑ ↓ ➔ ➜ ⟶ ⟵ » « › ‹`). The old CMS refused both on publish, with content already stored left alone. (notes 22)
4. **Pages read blocks by position:** campuses About has 5 blocks, directors-message Message has 8. If the count changes, the website falls back to its built-in copy without a word. Either refuse the save or serve the list (in `/form` or site settings) so it lives in one place, not in x-website and the CMS. (notes 22)

## Missing from the API

5. **Which departments a user can create in, or move a page to, for each type.** `/auth/me` gives the departments of all the user's roles together, so "New page" can offer a department the backend then refuses with 403. A `createDepartments` per type (or departments on each `can`) would fix it. (notes 23)
6. **Media usages leave out deleted pages.** In the hand test, an image used only by a deleted page showed "Not used on any page" and could be deleted. Restoring that page would bring it back with a missing thumbnail and hero. Could usages list deleted pages (marked as deleted), or could restore say what's missing?
7. **`/form` gives no limits or help text.** There's no `maxLength` (title 300, slug 200…), help text or placeholder, so the CMS learns a limit only from a 400 or by copying it. (notes 6)
8. **`MediaUsageDto` has no `contentTypeKey`.** The CMS's edit screen is at `/content/<type>/<id>`, so "Used on" can't link to the page. (notes 13)
9. **`GET /cms/media` takes one `type`.** The hero takes images and videos, so it shows two tabs instead of one list. (notes 14)
10. **`CreateTagGroupDto` has no `nameHi`**, though tags have one.
11. **The footer is flat and Home has no list sections:** both are rules the API doesn't describe. A `maxDepth` on `GET /cms/menus/{key}`, and the allowed section kinds in `/form`, would let the CMS read them.
12. **No hard delete.** Test pages stay in the Deleted lists for good (news #2717 and #2718 on the local database are the CMS's hand tests). A Super Admin purge would let them go.
13. **A photo's position for each page.** The position (`focal_point_x` / `focal_point_y`) belongs to the media file, so moving a square crop to someone's face on one page moves it on every page using the photo. Since 16 Dec the CMS sets it with `PATCH /cms/media/:id` and says so before saving. Could a page set its own, optional, with the file's as the default?
    - **Saving** (`SaveCmsContentItemDto`, all optional so older CMS builds keep working): `thumbnailFocal?: MediaFocalDto | null` beside `thumbnailMediaId`; `SaveHeroDto.focals?: (MediaFocalDto | null)[]`, the same length and order as `mediaIds` (400 if not); `SaveBlockDto.focal?: MediaFocalDto | null` on IMAGE blocks only. `null` = use the file's.
    - **Stored** where the use is: nullable `focal_x`, `focal_y` on the `content_item_media` row and the section block row. In page versions (Restore brings them back) and in approvals (a position change waits like any other page change).
    - **CMS read** (`GET /cms/content-items/:id`): each thumbnail, hero and IMAGE block ref gains `pageFocal?: MediaFocalDto | null`; `focal` stays the file's, so the CMS can offer "Reset to the photo's default".
    - **Public API** (every image ref the website reads, lists and home included): `focal` = the page's position if set, else the file's. No new field: the website already crops around `focal`, so it needs no change.
    - If cheap, `hasPageFocal` on each media usage. No variants, no resizing, no zoom: a position only slides the crop.

## To confirm or decide

14. **Reordering facts or contacts that have Hindi may count as a Hindi change**, because `languageChanges` compares Hindi by position. An English-only editor reordering them could get 403. This comes from reading the code; it hasn't been tried. (notes 20)
15. **Rate limit:** is it per user or per IP? Every CMS user reaches the backend from the CMS's server. (notes 11)
16. **Tag groups aren't linked to types**, so the picker offers person tags on a news item. (notes 7)
17. **`event_theme` vs site themes:** is `event_theme` still used, and should its motifs also allow an image? (notes 9)
18. **notification `notificationType` is free text.** An enum or a tag would stop "Circular", "circular" and "Circulars". (notes 10)
19. **Slugs can't be changed** after a page is created. That's fine for launch, but a typo means delete and recreate. (notes 12)
20. **Does a change to a photo reach the website at once?** When `PATCH /cms/media/:id` changes them, does the backend call the website's `/api/revalidate`? If not, please send one `update` for each published page that uses the photo. Then position changes show at once, not after the website's timer (the CMS tells editors "within about 10 minutes").
