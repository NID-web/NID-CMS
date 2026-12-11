# CMS Permissions: what each one means

A reference for every permission in the CMS: what it allows, where it comes from, and which ones are created automatically. How roles, departments and languages work together, and the approval flow, are in [`cms-access-and-workflow.md`](./cms-access-and-workflow.md).

---

## 1. What a permission is

A permission is a named "tick box", for example `content.news.edit`. It does something only because the **code checks it**: when someone saves a news page, the backend asks "does this user have `content.news.edit` for this page's department and language?"

- Permissions are a **fixed list that comes from the code**. Nobody creates them in the CMS. A permission that no code checks would appear in the list, but ticking it would protect nothing.
- **Roles** are made in the CMS by admins. A role is a set of permissions, the departments it covers (or All) and the languages it covers (or All).
- **Users** get one or more roles. Their permissions are all their roles combined. There is no "deny".

| Who does it | What |
|---|---|
| **NID admins, in the CMS, at any time** | Create, edit and delete roles. Tick a role's permissions, departments and languages. Create departments. Create users and give them roles. |
| **Developers, in code** | Add new permissions (they come with a new feature or content type). Decide what each permission allows (the code rules in section 5). |

---

## 2. Which permissions are created automatically

The list is built by [`prisma/permission-catalog.ts`](../prisma/permission-catalog.ts) and saved into the `permissions` table by `prisma/seed-access.ts`.

| Kind | Created how | Count today |
|---|---|---|
| **Content permissions** | 6 per content type: `content.<type>.<action>`, generated from the `content_types` table | 23 types × 6 = **138** |
| **System permissions** | A fixed list in the code | **9** |
| **Total** | | **147** |

- **New content type:** after adding it, re-run `npx tsx prisma/seed-access.ts` (on the server: `docker compose exec -T app npx tsx prisma/seed-access.ts`). Its 6 permissions are created and **Super Admin gets them automatically**. Other roles get them only when an admin ticks them.
- **Content type removed, or a permission dropped from the code:** the same script deletes the old permission and removes it from every role.
- The script is safe to re-run. It never touches users or content.

---

## 3. Content permissions: `content.<type>.<action>`

### The 6 actions

| Action | Allows | Status |
|---|---|---|
| `view` | See this content type in the CMS, list its pages and open one. Any of the other 5 actions also gives this, so you don't need to tick `view` separately. | Built |
| `edit` | Change an existing page and save it. Covers the whole page (see rule 1 in section 5). | Built (Phase B) |
| `create` | Add a new page of this type (empty or a copy of one it can see). | Built (Phase C) |
| `delete` | Unpublish, republish, delete and restore a page. (Publishing a **draft** the first time needs `edit`.) | Built (Phase C) |
| `approve` | Publish directly without waiting, and approve or reject other people's changes, when the approval switch is on. With the switch off, every save goes live anyway. | Built (Phase D) |
| `submit` | **Does nothing today.** `edit` is already enough to send a change for approval. Kept in the list for now; it may be removed later. | — |

Every content permission works **only for the departments and languages of the same role**. For example, a role with `content.news.edit` + department "RTI" + English can edit RTI's English news, not Web's.

### The content types (23)

| Type key | Name | Type key | Name |
|---|---|---|---|
| `academic_faculty` | Faculty | `news` | News |
| `book` | Book | `notification` | Notification |
| `campus` | Campus | `partner` | Partner |
| `collaboration` | Collaboration | `person` | Person |
| `convocation` | Convocation | `programme` | Programme |
| `discipline` | Discipline | `regulatory_document` | Regulatory Document |
| `event` | Event | `research_center` | Research Center |
| `event_theme` | Event Theme | `service_centre` | Service & Centre |
| `faq` | FAQ | `static` | Static Page (Home, About, RTI…) |
| `job` | Job | `student_award` | Student Award |
| `lab_and_facilities` | Workshop, Lab & Facility | `student_work` | Student Work |
| `library_resource` | Library Resource | `workshop` | Workshop |

---

## 4. System permissions (not tied to a content type)

These ignore departments and languages. A role either has them or not.

| Permission | Allows | Status |
|---|---|---|
| `media.upload` | Upload files to the media library; edit a file's alt text, caption and focal point | Built |
| `media.delete` | Delete files that no page uses | Built |
| `users.manage` | Add, edit, activate and deactivate CMS users; give them roles; create invite and reset links. Also shows the roles list (to pick from). | Built. **Give it only to Super Admins for now** (see [`cms-access-and-workflow.md`](./cms-access-and-workflow.md) §11 item 4). |
| `roles.manage` | Create, edit and delete roles; see the full permission list | Built |
| `departments.manage` | Create, rename, turn on/off and delete departments | Built |
| `navigation.manage` | Edit the header and footer menus | Built |
| `site.manage` | Edit site settings, themes and sitewide contacts | Built |
| `taxonomies.manage` | Manage tag groups and tags | Built |
| `audit.view` | See the activity log | Phase G |

**Needs only a CMS login** (no permission): browse and pick from the media library, list departments and languages, see your own access (`/auth/me`), change your own password.

**Super Admin only** (not a permission; it's the Super Admin role): give or remove the Super Admin role, manage a Super Admin's account, and (Phase D) turn the approval switch on or off. Super Admin has every permission, department and language.

---

## 5. Code rules: what `edit` covers (agreed 2026-12-09)

These are decided in code, so NID can't change them from the CMS. Rules 1–3 are built (Phase B); rule 4 is built (Phase F).

1. **One `edit` permission covers the whole page.** That includes text, hero, thumbnail, the type's own fields, facts, contacts, SEO, tags, **adding, reordering, switching off and removing sections**, **links to other pages** (programme → disciplines, person → faculty…), featured, order, and publish and expiry dates. It is not split into "text only" and "structure". Approval (Phase D) is the safety net for bigger changes.
2. **Moving a page to another department** needs `edit` for that type with **"All departments"** (in practice: Web Content Admin and Super Admin). Department editors can't give a page away or pull one into their own department.
3. **Pickers for linking:** any logged-in CMS user can search page **titles** of any type to pick them as links (read-only, like browsing the media library). The link is saved on the page the user is allowed to edit. Opening the full page still needs that type's permission.
4. **Language editors:** `edit` for English covers the page itself (English text and the structure: sections, links, images, featured, dates, tags, department); `edit` for Hindi covers its Hindi text. The backend compares each save with the page as it is now: changing a part the user's languages don't cover gives 403. So a Hindi-only editor changes only Hindi text, and an English-only editor can't change Hindi. Approving works the same way: a waiting change needs `approve` for every language it touches. Built (Phase F, [`cms-guide.md`](./cms-guide.md) section 11).
5. **Slug (URL) changes:** not allowed for anyone yet. Still to decide (redirect or warning).

---

## 6. Who normally gets what (example roles)

A starting point for testing and for NID's own list. **NID's admins decide the real roles in the CMS**, and they can change them at any time without code.

| Short | Role | Departments | Language |
|---|---|---|---|
| **WE** | Web Content Editor | Web | English |
| **DE** | Department Editor (e.g. RTI Editor, Tender Editor) | their own | English |
| **DA** | Department Approver (e.g. RTI Approver) | their own | English |
| **HE / HA** | Hindi Editor / Hindi Approver | All | Hindi |
| **WA** | Web Content Admin | All | All |
| **SA** | Super Admin | All | All |

✅ = yes · ❌ = no · "own" = only pages of their departments and language

### Pages

| Function | Permission | WE | DE | DA | HE | HA | WA | SA |
|---|---|---|---|---|---|---|---|---|
| See the page list and open a page | any `content.<type>.*` | own | own | own | ✅ | ✅ | ✅ | ✅ |
| Edit the page: text, hero, fields, sections, links, featured, dates… (rule 1) | `edit` | own | own | own | Hindi text only | Hindi text only | ✅ | ✅ |
| Move a page to another department (rule 2) | `edit` + All departments | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Create a new page | `create` | own | own | own | ❌ | ❌ | ✅ | ✅ |
| Unpublish or delete a page | `delete` | ❌ | ❌ | own | ❌ | ❌ | ✅ | ✅ |
| Publish directly; approve others' changes | `approve` | ❌ | ❌ | own | ❌ | Hindi | ✅ | ✅ |
| See old versions and restore one | `edit` | own | own | own | Hindi | Hindi | ✅ | ✅ |

### Media, site-wide and admin

| Function | Permission | WE | DE | DA | HE | HA | WA | SA |
|---|---|---|---|---|---|---|---|---|
| Browse and pick media | login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Upload media; edit alt text | `media.upload` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Delete unused media | `media.delete` | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Menus | `navigation.manage` | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Site settings | `site.manage` | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Tags | `taxonomies.manage` | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Activity log | `audit.view` | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Approval switch | Super Admin role | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Users | `users.manage` | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Roles | `roles.manage` | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Departments | `departments.manage` | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

Example: Home, About and other web pages belong to the **Web** department, so WE and WA edit them. Today all pages are in Web. Department roles (RTI, Tender…) become useful once NID gives its department list and pages are assigned to departments.
