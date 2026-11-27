# What NID-CMS can reuse from Ragya's admin (27 Nov 2026)

Read from `~/code/ragya-web` (main checkout, last commit 14 Nov 2026): `components/Admin` (20 files), `pages/admin` (39 screens), `components/Editorial` and `components/Sites/studio`. About 25,000 lines of admin screens and components in total.

**The port:** Ragya is on Next 12 (Pages Router), React 17, MUI 5 and TipTap 2. NID-CMS would use Next 16 (App Router), React 19, MUI 9 (with `@mui/material-nextjs` for Emotion under the App Router) and TipTap 3. The components move over; expect API renames across four MUI majors and two TipTap majors, and `'use client'` on everything interactive.

## 1. Reuse as is: the frame and the building blocks

The design kit zip is this layer with Ragya's API, sign-in and router taken out.

| Piece | File | NID use |
|---|---|---|
| Frame, side navigation, page header, action band | `AdminLayout.tsx`, `SidePane.tsx`, `ui.tsx` (`AdminFrame`, `PageHeader`, `ActionBand`, `BandSlot`) | the shell of every screen |
| Panels, facts, pills, notices, hints, loading, errors | `ui.tsx` | every screen |
| Lists, pager, day dividers, choices, check lines | `ui.tsx` (`RowList`, `Pager`, `DayDivider`, `Choices`, `CheckLine`) | the list screen of each of the 22 content types |
| Confirm dialog | `ui.tsx` (`ConfirmDialog`) | delete, unpublish |
| Buttons, fields, read-only mode | `buttons.tsx`, `Field.tsx` | every form |
| Data hooks | `ui.tsx` (`useAdminData`, `useAction`, `useLookups`, `useDebounced`) | given a fetcher for NID-CMS's own API |
| Formatting | `ui.tsx` (`formatDate`, `timeAgo`, `formatBytes`, `plural` …) | as is |

## 2. Reuse with changes: the high-value pieces

| Piece | File | What it does in Ragya | What NID needs changed |
|---|---|---|---|
| **Block editor** | `Editorial/PostEditor.tsx` (801), `Editorial/extensions.tsx` (389), `content.ts` | TipTap writing ProseMirror JSON. References (song, artiste, gharana, raga) and images (with alt and caption) are atom blocks inside the text. | The block kinds become NID's TEXT, IMAGE, VIDEO and CONTENT_REFERENCE, with references to any NID record. The wire format sends TEXT as **HTML**, so serialise with TipTap's `generateHTML` on save or on serve. Refuse an arrow in a link label (§8.5). |
| **Page builder** | `Sites/studio/BlocksPanel.tsx` (1,320), `Sites/types.ts` | An ordered list of blocks per page (text, images, embed, file, music), plus pages in a site. | The closest thing to a NID page's `sections[]`. Kinds become SPECIFIC (blocks) and STRUCTURED (content type, CURATED or DYNAMIC), and each section needs a title (§8.5). |
| **Ordered list with search-to-add** | `PlaylistRenditions.tsx` (339) | Drag or arrows to reorder, remove, add from a search. | Exactly a CURATED structured section's items, and navigation menus. |
| **Pickers** | `pickers.tsx` (`OptionPicker`, `PeopleField`) | Choose options, people. | Record pickers by content type (faculty to discipline, campus, a CONTENT_REFERENCE). |
| **Uploads** | `ui.tsx` (`FilePicker`, `UploadProgress`) | Upload with progress. | Becomes the media library: required alt at upload (§8.1), credit and caption. **New:** a focal-point picker (§8.6), and width and height read on upload. |
| **Roles and permissions** | `roles.tsx` (`PermissionsForm`, `permissionsOf`), `useCan`, `pages/admin/roles`, `pages/admin/admins.tsx` | Role editor, per-permission checks, admin list. | Permissions redefined for NID (edit, publish, manage people, manage settings). |
| **History and changes** | `ui.tsx` (`History`, `ChangeList`), `pages/admin/activity.tsx` | Shows who changed what. | Needs a backend that records each change. It is only a display. |
| **Status** | `statusPill`, the draft and publish flow in `posts`, `playlists`, `campaigns` | Draft, scheduled, published. | Draft and published pages. Drafts never reach `/public`. |

## 3. Not relevant to NID

Payouts, coupons, campaigns and emails, listeners, listening history, audio sources, lyrics, prahar, premium benefits, beta testers, apps, studio requests, shares. `charts.tsx` could later serve a dashboard, but nothing needs it now.

## 4. The backend is not portable

Ragya's API (`~/code/ragya-api`) is Rails 6 with Devise, JWT, S3 (ActiveStorage) and Postgres. The admin signs in through a GraphQL mutation (`mutations/auth/admin_login.rb`). None of that code can run in a TypeScript CMS; it is a reference for behaviour only. Also, the main `ragya-api` checkout is at 17 Oct 2026, and the roles work is on a newer branch (`~/code/ragya-api-roles`, 23 Oct), so read that one for roles.

## 5. What this means for the stack (decision 5 in PROPOSAL.md)

Ragya covers the hardest **screens**: the block editor, the page builder, ordered lists, pickers, roles, history. It does not cover the plumbing behind them in TypeScript: sign-in, permission checks on the server, version storage, media storage and image sizes, validation and the `/public` API.

**Decided, 27 Nov 2026: everything in Payload, its own admin included.** Ragya's look is not a requirement, and Payload generates the list and edit screens for all 22 content types from config. A hybrid would mean writing and maintaining each of those screens.

Ragya's pieces stay a resource. If one Payload screen proves hard for editors, replace that screen with a custom component inside Payload's admin. The likeliest candidates are the block editor (section 2) and the ordered list with search-to-add.
