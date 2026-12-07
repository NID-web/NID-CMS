# What the Payload CMS knew that the new CMS still needs

> Written on 5 Dec 2026, when Payload was dropped because the NestJS backend owns all data.
> The Payload code is at commit `85584c4` (main). The files cited here are there, not in this tree.

The Payload version encoded rules in `src/content/richtext.ts`, `src/content/validation.ts`, `src/content/detail.ts`, `src/collections/Content.ts`, `src/collections/Media.ts`, `src/hooks/rebuildSite.ts` and `scripts/apply-content.ts`. None of them came from Payload itself: they come from what x-website renders and from NID-CONTEXT §8. So they still hold, and they become **requirements for the Phase 2 editor and for the backend**. The backend should refuse what breaks them, because it owns the data. The CMS repeats the checks so it can show clear messages.

## 1. The TEXT block format

A TEXT block's text goes to x-website as **inline HTML**:

- **`<strong>` and `<em>` only.** x-website's `richText` (`format.ts`) keeps those two tags and strips every other one: links, underline, lists, headings. Anything else an editor writes vanishes from the site without a warning. So the editor offers **bold and italic only**, nothing more.
- **No `<p>` wrapper.** Every one of the legacy CMS's 610 TEXT blocks was a single run of inline text (counted 27 Nov 2026).
- **Paragraphs are split by a blank line** (`"\n\n"`). The site splits on that. A line break inside a paragraph is a single `"\n"`, as in the legacy data.
- **Text is sent raw except `<` and `>`**, which are escaped to `&lt;` and `&gt;`. The legacy data has no other entities, and the site decodes and escapes the text itself.
- **No words means `null`**, not an empty string.

Reading HTML in from elsewhere (a paste, an import) followed these rules:

- `</p><p>`, or two or more `<br>`s, starts a new paragraph. A single `<br>` is a line break.
- `<b>` counts as `<strong>`, and `<i>` as `<em>`.
- Any other tag keeps its text and loses the tag, and the importer reported which tags it dropped.

**For the Phase 2 editor.** If it uses TipTap, as `docs/RAGYA-REUSE.md` §2 suggests, enable only paragraph, hard break, bold and italic. Write the HTML with a custom serialiser. TipTap's `generateHTML` wraps each paragraph in `<p>`, which is not this format. A round trip (load, save without edits) must give back exactly what went in.

**For the backend.** Refuse, or at least report, any tag other than `<strong>` and `<em>` in a TEXT block. Never wrap the text in `<p>`.

The content patches in `content/` use the same format, plus one convention for lists: a list is consecutive entries that start with `"- "`.

## 2. Editor rules

In Payload these were checked when a document was **published**: a draft could break them. They applied to editors' saves only. The legacy importer was exempt, because legacy content predates the rules (an image with no alt text, the `our-themes` page with no sections) and refusing it would have dropped live pages. The backend needs the same exemption for existing rows: apply the rules to new saves, never to reading or migrating what is already there.

| Rule                                                                                                                                                                     | Why                                                                                                                                                                               | Message used                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **Every section needs a title.**                                                                                                                                         | NID-CONTEXT §8.5.                                                                                                                                                                 | "Every section needs a title."                                                                  |
| **No arrows in a link label.** The characters are `→ ← ↑ ↓ ➔ ➜ ⟶ ⟵ » « › ‹` (regex `/[→←↑↓➔➜⟶⟵»«›‹]/u`), the same set as x-website's `ARROW_CHARS` (`content-model.ts`). | The site draws arrows as icons in their own slot. In a label, a screen reader reads them aloud.                                                                                   | `"<label>" contains an arrow. Arrows are drawn by the site as icons; remove it from the label.` |
| **A link needs a target:** a URL, a file or a page.                                                                                                                      | Otherwise it renders as a link to nowhere.                                                                                                                                        | "A link needs an address, a file or a page."                                                    |
| **At most 3 featured news items.** Count the published featured news items, excluding the one being saved.                                                               | NID-CONTEXT §8.2: the news mosaic leads with at most three featured items.                                                                                                        | "3 news items are already featured. Unfeature one first."                                       |
| **Alt text is required at upload**, not when the image is used.                                                                                                          | NID-CONTEXT §8.1: if it is not asked for at upload, it never gets written. Legacy images without alt send `altText: null`, and x-website falls back to the card's title for them. | "What the image shows. Required." (field help)                                                  |
| **A static page needs at least one section** before it is published. Records (people, news…) keep their content in `detail` and may have none.                           | NID-CONTEXT §8.5: a page with no sections reads as neglect.                                                                                                                       | "A page needs at least one section before it can be published."                                 |
| **Only one theme is active.** Activating one deactivates the others.                                                                                                     | `/public/site-config` sends one theme. The legacy data had two active.                                                                                                            | none (automatic)                                                                                |

The proposal also listed these, but Payload never enforced them because the wire model had no field for them:

- `groupBy` on rail and mosaic sections (the front end groups by its own page config)
- "faculty with no discipline" (people carry no role field)
- duplicate sibling slugs (slugs are globally unique in the backend anyway)

## 3. Rules that depend on a block's position

Some x-website pages read a section's blocks **by position**. When the count differs, they silently fall back to the copy built into the site (`getPage.ts` `PAGE_CONFIG`, `of:`). Nothing fails, and the CMS edit just doesn't show. The content script refused patches that broke these:

| Page                | Section | Blocks    |
| ------------------- | ------- | --------- |
| `campuses`          | About   | exactly 5 |
| `directors-message` | Message | exactly 8 |

Also by position, without a fixed count:

- On most pages, the **first TEXT block of the first section is the standfirst** (the summary under the title). The rest of the blocks are body text.
- On `bdes`, About's **second TEXT block is the Apply text**.

`orderIndex` is the position (1-based) of sections, blocks and menu items. The legacy values had gaps and ties, so treat them as an order, never as an identity.

**For the Phase 2 editor.** On a guarded page, warn before a save that changes a guarded section's block count, and label the standfirst block. The guard list is x-website's knowledge. Ideally it comes from there, or from the backend, rather than being copied into a third place. That is still to be decided.

## 4. Type-specific `detail` fields

`detail.ts` kept one spec per content type and generated both the admin form and the API output from it, so the two could not drift. The new CMS needs the same property. Its forms should be generated from a description the backend provides (Swagger or an endpoint), not retyped by hand. This is to agree with Sharmila before Phase 2.

The fields were read from one live record of each type on 27 Nov 2026. Dates were kept as text, because the legacy API sends them in more than one format. The full list is in `src/content/detail.ts` at `85584c4`. It is a useful check against the backend's types when Phase 2 starts.

## 5. Publishing has to rebuild the website

x-website is static, so a publish only reaches the site when the site rebuilds. Payload called x-website's Vercel deploy hook in these cases:

- every publish, unpublish or delete of published content
- every change to a site-wide record: menus, settings, themes, contacts

The call was made **after the transaction committed**, so the build could not read the old row. It was not debounced. In a burst of publishes the last build carries every edit, and the earlier builds only waste minutes.

Related: the API the site reads was served with `Cache-Control: no-store`. A CDN-cached response would ship the old content with a green build.

Both are now the backend's job.
