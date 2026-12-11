# Media — Upload Rules

How images, videos and documents get into the media library. Agreed with NID (Dec 2026).

- **Status:** built (Dec 2026): the media library APIs in section 7 (`src/media/`). Files from the page import (`prisma/import-page.ts`, copied into `uploads/`) follow the same rules for type and width/height.
- Table reference: `media_assets` and `media_variants` in [`database-schema.md`](./database-schema.md).

---

## 1. No processing on the server

The backend **stores each file exactly as uploaded**. It does not resize, convert or compress images, and it does not convert videos into other sizes or formats.

NID uploads files that are already the right size, within these limits:

| File | Limit |
|---|---|
| Image | up to **5 MB** |
| Video | up to **20 MB** |
| Document (PDF) | up to **10 MB** (provisional, to confirm with NID) |

The upload API refuses a file over the limit or of a type it doesn't accept.

## 2. What the editor fills in at upload

| Field | Rule |
|---|---|
| Alt text | **Required** for images and videos (also required in the frontend contract, `Media.alt`). Not used for PDFs |
| Title | **Required** for PDFs (provisional): it's the link text the website shows, e.g. "Tender notice: Hostel renovation 2026" instead of the file name. Optional for images and videos |
| Focal point | `focal_point_x` / `focal_point_y`: where the main subject is, as fractions of the image width and height (0–1). **Default 0.5 / 0.5** (centre) if the editor skips it |
| Caption, credit | Optional |

**Focal point in the CMS:** after upload the CMS shows the full image; the editor clicks or drags a marker onto the main subject. Nice to have: small previews of the image cropped square, 16:9 and 2:1, so the editor sees how it will look. The website uses the focal point to crop the image for each layout.

## 3. How the upload fits with a page save

1. The editor picks a file → `POST /cms/media` stores it and returns its `id`.
2. The page form keeps that `id` (hero, thumbnail, image/video block, document).
3. Saving the page sends the ids, never the file.

To change an image or video on a page, upload the new file and save the page with the new `id`. A file is never overwritten in place, because other pages (and older versions of a page) may still use it.

## 4. Image width and height

At upload the backend **reads** an image's width and height from the file (it doesn't change the file) and stores them in `media_assets.width_px` / `height_px`. The public API returns them with each image (`width`, `height`, and `focal: { x, y } | null`, null = centre), so the website can reserve the right space before the image loads and crop correctly around the focal point.

- Videos and PDFs: not read (left empty).
- Images imported before this: empty until a one-time script fills them in.

## 5. Columns that stay in the schema but are not used

The schema was first designed for server-side processing. Those parts stay in the database as they are, unused:

- **`media_variants`** — would have held resized copies. No new rows are written. The 135 files migrated in v10 each have one `ORIGINAL` row, which stays.
- **`media_assets.status`** — every upload is stored as `READY` (the column's default is `PROCESSING`, so the upload code must set it). `PROCESSING` and `FAILED`, and `error_message`, are not used.
- **`media_assets.duration_ms`**, **`metadata`** — not filled.

## 6. Still open

1. PDF size limit (10 MB provisional) and whether a PDF title is required (provisional: yes): to confirm with NID.

## 7. Media library APIs (CMS)

All need a CMS login (`Authorization: Bearer <access token>`). Swagger tag: `cms-media`.

| API | Permission | What it does |
|---|---|---|
| `POST /cms/media` | `media.upload` | Upload one file. Multipart form: `file`, plus `altText`, `title`, `caption`, `credit`, `focalX`, `focalY`. Returns the media item; its `id` is what a page save sends |
| `GET /cms/media` | any CMS user | The library, newest first. `search` (title, alt text, original file name), `type` (`IMAGE` / `VIDEO` / `DOCUMENT`), `page`, `limit` (default 24, max 100). Deleted files are left out |
| `GET /cms/media/:id` | any CMS user | One file, plus `usages`: every page (not deleted) using it: id, slug, title, status and how (`THUMBNAIL`, `HERO`, `GALLERY`, `DOCUMENT`, `HERO_CAROUSEL`, `SECTION_BLOCK`, `SEO_IMAGE`, `COLLABORATION_LOGO`) |
| `PATCH /cms/media/:id` | `media.upload` | Edit alt text, title, caption, credit, focal point. Fields left out stay as they are; an empty string clears an optional field. The file itself can't be replaced (section 3) |
| `DELETE /cms/media/:id` | `media.delete` | Soft delete (`deleted_at`); the file stays on disk. **409** with the `usages` list while any page that isn't deleted uses it (unpublished pages included, since they can be republished). Once page versions exist, files used by a kept version will be refused too |

**What the upload checks and stores**

- **Type**, from the file's first bytes (not its name or the type the browser sends): JPEG, PNG, WebP, GIF → `IMAGE`; MP4 → `VIDEO`; PDF → `DOCUMENT`. Anything else is refused (**400**). SVG is not accepted: it can carry scripts.
- **Size** per type (section 1): over the limit → **413**.
- **Required fields** (section 2): alt text for images and videos, title for PDFs → **400** if missing.
- Stored with a generated file name (`<uuid>.<ext>`; the original name is kept in `original_filename`), `status` `READY`, `created_by` = the uploader, the focal point (default 0.5 / 0.5), a SHA-256 `checksum` (for spotting duplicate uploads later) and, for images, `width_px` / `height_px` (section 4, read with the `image-size` library; photos rotated by their EXIF orientation get the displayed width and height).

**Server setup:** the app runs as user `nid` (uid 100, group `nodejs` gid 101) and writes uploads into `uploads/` on the host. Make that folder writable for it once: `sudo chown -R 100:101 uploads`. nginx only reads the folder, so this doesn't affect it.

**Existing images:** `prisma/fill-media-dimensions.ts` fills `width_px` / `height_px` once for images imported before (`--dry-run` to preview). Images whose file isn't in `uploads/` (e.g. seed sample files) are listed and left empty.
