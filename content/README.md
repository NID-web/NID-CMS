# Content patches

> **Note, 5 Dec 2026.** The apply script (`npm run content:apply`) was Payload-only and was removed with Payload. It is at commit `85584c4`. These patches will be applied through the backend's content APIs once they exist (Phase 2). Until then, the commands, the draft behaviour and the `src/content/detail.ts` reference below describe the old script. The format, the paragraph rules and the guards still hold (see also `docs/archive/payload-knowledge.md`).

Copy changes that arrive as documents (from the content team, not typed into the admin) are turned into patch files here, then applied by a script:

```bash
npm run content:apply -- content/2026-11-content-docs            # check, then save drafts
npm run content:apply -- content/2026-11-content-docs --dry-run  # check and report only
```

The script saves **drafts**: nothing reaches the website until a publisher publishes each one in the admin. Each draft is built from the **published** version plus the patch, so a re-run gives the same draft again, never a draft of a draft. Run it **after** the final legacy import (`docs/DEPLOYMENT.md` §5): the importer overwrites records with the old CMS's content.

## Format

One JSON file per source document:

```json
{
  "source": "Life at NID_Nyadav_.docx",
  "changes": [
    {
      "op": "replaceSectionText",
      "slug": "life-at-nid",
      "section": "Hostels",
      "paragraphs": ["…", "…"],
      "note": "…"
    }
  ]
}
```

`note` (optional, on any change) records a judgement made in extracting it, for the reviewer.

| op                   | Fields                                                                                  | What it does                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `replaceSectionText` | `slug`, `section` (exact existing title), `paragraphs`                                  | Replaces the section's TEXT blocks with one TEXT block per entry. LINK, IMAGE, VIDEO and reference blocks stay, after the text, in their order. |
| `replaceTextBlock`   | `slug`, `section`, `index` (1-based, counting TEXT blocks only), `text`                 | One TEXT block, where a page reads blocks by position (e.g. `bdes` About block 2 is the Apply text).                                            |
| `setHeroText`        | `slug`, `value`                                                                         | The summary line.                                                                                                                               |
| `setLinkUrl`         | `slug`, `section`, `label` (the LINK block's current label), `url`, optional `newLabel` | One LINK block.                                                                                                                                 |
| `setContacts`        | `slug`, `contacts`: `[{ label, type: "EMAIL"\|"PHONE", value, personName? }]`           | Replaces the page's contacts.                                                                                                                   |
| `setDetail`          | `slug`, `fields`: `{ name: value }`                                                     | Scalar detail fields of the record's type (`src/content/detail.ts`), e.g. a campus `address`.                                                   |
| `setPerson`          | `slug`, `bio` (paragraphs), `quote`, `responsibilities`, `membership`, `expertise`      | A faculty profile. See below.                                                                                                                   |

**Paragraph text** (`paragraphs`) is inline HTML: plain text, with `<strong>` and `<em>` only. That is all the website renders. One entry is one TEXT block; to keep several paragraphs in one block, separate them with a blank line (`"\n\n"`). A list is consecutive entries starting with `"- "`. No arrows (→ ← » ›) in link labels.

**`setPerson`** keeps undecided parts apart, so they can be switched on later without re-extracting:

- `bio`: paragraphs of plain text (no HTML). Written to `detail.bio`, joined by blank lines.
- `responsibilities`: posts, one per entry. They replace the "Responsibilities" section's text, which is created if missing.
- `quote` (string or null): the profile's pull quote. Prepended to the bio only with `--with-quotes`. There is no quote field yet.
- `membership`: "Faculty of …" lines. Held back by default, because the faculty page already shows membership. The exception is a line the person's Responsibilities show today, which is kept: holding it back would delete live text. `--with-membership` adds them all.
- `expertise`: "Areas of expertise" bullets. Stored here only, because there is no field for them yet.

Names, designations and emails are not changed by a patch: they are open questions for the content owner.

## Guards

Some pages slice a section by block position and silently fall back to built-in copy when the count differs (x-website `getPage.ts` PAGE_CONFIG, `of:`). The script refuses a patch that breaks one:

| Page                | Section | Blocks    |
| ------------------- | ------- | --------- |
| `campuses`          | About   | exactly 5 |
| `directors-message` | Message | exactly 8 |

Also by position, without a count: on most pages the **first TEXT block of the first section is the standfirst** (the summary under the title), and the rest are body. Keep the new copy's opening summary as entry 1.
