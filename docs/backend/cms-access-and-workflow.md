# CMS Access & Workflow — Login, Roles, Departments, Approval, Hindi

This is the **single place** that explains how the CMS decides **who can log in, who can do what, and how content goes live**. Other docs link here instead of repeating it.

- **Status (Dec 2026):** Phase 1 (setup, login, roles, departments, languages, admin APIs) and content saving with versions and approval (behind a site-wide switch, off at launch) are **built**. Hindi text, document categories and the activity log are **planned**. Each section says *Built* or *Planned*; update it as parts get built.
- The CMS content APIs use the access rule in section 1. Reading, saving, creating, publishing, unpublishing, deleting and restoring content, versions and approval are built in the CMS APIs ([`cms-guide.md`](./cms-guide.md), sections 6 to 9); the approval switch (section 5.3) is off at launch, so saves go live straight away until a Super Admin turns it on.
- Every permission explained (what it allows, which are created automatically, example roles): [`cms-permissions.md`](./cms-permissions.md).
- Content model (items, sections, tags…): [`cms-guide.md`](./cms-guide.md). Table reference: [`database-schema.md`](./database-schema.md) (new tables are added there once they exist).

---

## 1. The big picture

```
User ──has many──▶ Roles ──each role has──▶ Permissions   (what: edit news, approve…)
                         └──each role covers──▶ Departments (whose content: RTI, Admin, Web… or All)
                         └──each role covers──▶ Languages   (English, Hindi… or All)

Content item ──owned by exactly one──▶ Department
```

**The one rule.** A user may do an action on an item only if **at least one of their roles**:
1. has that permission (e.g. `content.regulatory_document.edit`), **and**
2. covers the item's owner department (or "All departments"), **and**
3. covers the language being edited (or "All languages").

Super Admin skips the check. That's the whole access model.

---

## 2. First setup (Built)

There is **no default user and no known password** in the code or seed.

One command per environment (local or server):

```
scripts/dev-setup.sh --email <your email> --name "<your name>"
```

It does, in order:

1. **Creates `.env`** with random secrets (DB password, JWT secrets). **Never overwrites** a value that already exists, because changing them on a live server would break the database connection or log everyone out.
2. Builds and starts Docker, runs migrations. (Sample content is not seeded here; see README.)
3. **Seeds the access data** (`prisma/seed-access.ts`): permission catalog, Super Admin role, languages, the "Web" department. Safe to re-run; it never touches users or content. **Re-run it after adding a content type** so that type's permissions exist.
4. **Creates the first Super Admin** with that email:
   - email not in the DB → creates the user with the Super Admin role, prints a **temporary password once**; first CMS login forces a new password.
   - email already in the DB → **does nothing** (no password or role change).

Script: [`scripts/dev-setup.sh`](../scripts/dev-setup.sh); the user part is [`prisma/create-super-admin.ts`](../prisma/create-super-admin.ts).

**`create-super-admin --reset`** (`docker compose exec app npx tsx prisma/create-super-admin.ts --email <email> --reset`) is the emergency key: use it on the server **only** when the only Super Admin has lost their password. Otherwise another Super Admin uses "Get reset link" in the CMS (section 3).

The person who built the CMS is a **normal, named Super Admin** — no hidden higher account. At handover NID gets its own Super Admin; after support ends NID can remove or downgrade the developer's account.

---

## 3. Login & accounts (Built)

| Topic | Rule |
|---|---|
| Signup | **None.** Only admins add users. |
| Login | Email + password → short-lived access token (15 min) + refresh token (7 days, rotated on use). |
| Logout | Revokes the refresh token. |
| Deactivate a user | Logs them out everywhere immediately (all refresh tokens revoked). |
| Lockout after wrong passwords | **Not used** (decided). The global API rate limit still applies. |
| Rate limit | `THROTTLE_LIMIT` requests per `THROTTLE_TTL_SECONDS` (default 100 per minute). Counted **per user** for calls with a valid access token (the CMS calls from one server, so editors would otherwise share one limit), else **per visitor address** (the real address from nginx: `trust proxy` is on). Over the limit → 429. |
| Who am I | `GET /auth/me` returns the user, their roles and effective permissions, for the CMS to show/hide buttons. |
| Refresh token reuse | Each refresh token works once. If an already-used one comes back (possible theft), **all** that user's sessions end. **Grace:** if it comes back within **10 seconds** of being used (the reply was lost: page reload, two tabs), a new pair is returned instead — unless a session of the user was ended in the meantime (logout, password change). |
| Temporary password | Login (and refresh) return `mustChangePassword: true`, and so does `/auth/me`. While it's true, every CMS route except `/auth/me` and `/auth/change-password` returns 403 with `"reason": "PASSWORD_CHANGE_REQUIRED"`. |
| Change password | Ends all other sessions; returns a fresh token pair for this one. |
| Passwords | 8–72 characters (bcrypt limit), stored as bcrypt hashes. |

### Invite and password reset — "copy link"

There's no email service yet, so:

1. Admin clicks **"Get invite link"** (new user) or **"Get reset link"** (existing user).
2. Backend creates a one-time link, e.g. `https://<cms>/set-password#token=…` (the same page for invite and reset)
3. Admin shares it (WhatsApp, Teams, in person). The person opens it and sets their own password.

Safety: the link works **once**, **expires** (reset ≈ 1 hour, invite ≈ 3 days), a new link **cancels** the old one, only a **hash** of the token is stored, and the log records **who created it**.

The link is `<CMS_BASE_URL>/set-password#token=…` (env `CMS_BASE_URL`). The token is after `#`, so the browser never sends it to any server (it can't end up in server logs); the CMS page reads it in the browser. Without it the API returns only the token. The CMS page calls `POST /auth/link-info` (shows name/email) and `POST /auth/set-password`.

When email is added later, the backend emails **the same link** instead of showing it. Nothing else changes.

Until then: no self-service "Forgot password?" — the login page says "Contact your admin".

### CMS screens (for the frontend team)

Full request/response shapes are in Swagger (`/api/docs`, groups **cms-auth** and **cms-admin**).

**A. Login page**
1. `POST /auth/login` with `{ email, password }`.
   - 200 → keep `accessToken` and `refreshToken`.
     - If `mustChangePassword` is **true** → go straight to the **Change password** screen (C).
     - Otherwise → go to step B.
   - 401 → show "Invalid email or password" (or "This account is deactivated").
2. Show a note instead of "Forgot password?": *"Forgot your password? Contact your admin."*

**B. After login, and when the CMS is reopened while already logged in**
1. `GET /auth/me` with `Authorization: Bearer <accessToken>`.
2. If `mustChangePassword` is **true** → go to the **Change password** screen (C). Don't show anything else: every other CMS API returns 403 until the password is changed. (After a fresh login the login response already told you this; `/auth/me` covers the reopened-CMS case, where there is no login call.)
3. Otherwise → open the CMS. Use `permissions`, `isSuperAdmin`, `departments` and `languages` to show/hide menus and buttons (e.g. show "Users" only with `users.manage`). The backend still checks every action, so this is only for display.

**C. Change password screen** (forced after a temporary password; also reachable from the user menu)
- Fields: current password, new password, confirm new password (8–72 characters).
- `POST /auth/change-password` with `{ currentPassword, newPassword }`.
  - 200 → returns a **new token pair** (with `mustChangePassword: false`): replace the stored tokens, then open the CMS.
  - 400 → "Current password is incorrect", or the new password is too short/long (see `message`). 401 here only means the login expired (refresh as in E).
- This applies to the **first Super Admin** created by the setup script and to anyone reset with `--reset`.

**D. Set password page** — `/set-password#token=…` (the link from an invite or a reset)
1. Read `token` from the URL fragment (after `#`; also accept `?token=` for older links). `POST /auth/link-info` with `{ token }`.
   - 200 → show "Hello {name} ({email}), set your password". `purpose` is `INVITE` or `RESET` (only the wording differs).
   - 404 → "This link is not valid." 400 → "This link has expired / was already used. Ask your admin for a new one."
2. Fields: new password + confirm. `POST /auth/set-password` with `{ token, newPassword }`.
   - 204 → "Password set." Send them to the **Login page**.
   - 400 → link expired/used meanwhile (same message as above).

**E. Staying logged in**
- The access token lasts **15 minutes**. When an API returns **401**, call `POST /auth/refresh` with `{ refreshToken }` once, store the **new pair** (the old refresh token stops working), and retry the request. The refresh response carries the same `mustChangePassword` flag as login.
- If refresh also returns 401 → go to the Login page.
- Don't send the same refresh token twice: reusing an old one logs the user out everywhere (theft protection). The only exception is a **10-second grace** for a reply that was lost (page reload, two tabs refreshing at once): then a new pair is returned. Still, with several tabs, let only one refresh run at a time.

**F. Logout**
- `POST /auth/logout` with `{ refreshToken }` (204), then clear the stored tokens.

**G. Errors in short**

| Code | Meaning | CMS should |
|---|---|---|
| 401 | Not logged in, token expired, or user deactivated | Try refresh once (E), else Login page |
| 403 | Logged in but not allowed, **or** password change required | If the body has `"reason": "PASSWORD_CHANGE_REQUIRED"`, go to C; else show "You don't have permission" |
| 429 | Too many requests (rate limit) | Wait a moment and retry |

**H. Admin screens** (users, roles, departments): endpoints are listed under "APIs" in section 4. Adding a user returns an `inviteLink` (`url`, or `token` if `CMS_BASE_URL` isn't set): show it with a **Copy** button, since it's shown only once.

---

## 4. Roles, permissions, departments, languages (Built)

### Permissions (fixed, from code)

Generated for **every content type**: `content.<type>.view / create / edit / submit / approve / delete` (e.g. `content.news.approve`).

Plus system areas: media (upload, delete), tags, menus, site settings, users, roles, departments, activity log.

Media: `media.upload` lets a user upload files and edit their details (alt text, caption, focal point); `media.delete` lets them delete unused files. Browsing the media library needs only a CMS login (every editor has to pick images). Details: [`media-storage-implementation.md`](./media-storage-implementation.md) §7.

`approve` decides whether a change goes live directly or waits for approval when the approval switch is on (section 5). `submit` is not needed: `edit` is enough to send a change.

Permissions are a **fixed list from code** — admins can't invent new ones, because a permission does nothing unless code checks it.

The full list with what each permission allows, and the code rules for what `edit` covers, are in [`cms-permissions.md`](./cms-permissions.md).

### Roles (made by admins in the CMS)

A role = a set of permissions + the departments it covers (or All) + the languages it covers (or All).

| Example role | Permissions | Departments | Languages |
|---|---|---|---|
| RTI Editor | create, edit, submit | RTI | English |
| RTI Approver | + approve | RTI | English |
| Tender Editor | regulatory documents: create, edit, submit | Admin | English |
| Hindi Editor | edit, submit (all types) | All | Hindi |
| Hindi Approver | + approve | All | Hindi |
| Web Content Editor | create, edit, submit | Web | English |
| Web Content Admin | + approve, menus, site settings | **All** (safety net) | All |
| Super Admin | everything | All | All |

Rules:

- A user can have **many roles**; their permissions are all their roles **combined**.
- **Roles only** — no extra permissions given directly to a user, and no "deny".
- "All departments" / "All languages" are **explicit switches**, not "every box ticked", so a new department or language is covered automatically, and a forgotten pick gives *no* access rather than *full* access.
- **Super Admin** is a protected system role; the **last Super Admin can't be removed**.
- Role changes apply **immediately** (checked on every request).
- There is **no "RTI Admin"**-style department admin: managing users and roles is for top admins only.
- **Only a Super Admin** can give or remove the Super Admin role, or manage (edit, deactivate, create a reset link for) a Super Admin's account. A reset link is a key to the account.
- **Nobody can deactivate themselves,** and the last active Super Admin can't be deactivated or lose the role.
- **A non-Super Admin can't change a role they hold** (no granting themselves more). Treat `roles.manage` as a top-admin permission.
- A role can be deleted only when no user has it.

### Departments

- Managed by admins in the CMS (e.g. Web, Admin, Academic, RTI). The `key` (e.g. `rti`) is fixed once created (imports use it); the name can change.
- A department that still owns items can't be deleted; "Web" (the default) can't be deleted at all. Inactive departments are hidden from pickers.
- Every content item has **exactly one owner department**.
- **Web Content Admin and Super Admin can edit every department's content**, so shared items are never stuck.
- Departments are used **only for access**. Campus links in content (event schedules, programmes…) are unrelated and unchanged.

### Hindi officer = language, not department

The Hindi Editor/Approver edits **the Hindi version of any item**, never the English text.

### APIs (Swagger groups `cms-auth`, `cms-admin`)

| Endpoint | Who |
|---|---|
| `POST /auth/login`, `/auth/refresh`, `/auth/logout` | Anyone |
| `GET /auth/me`, `POST /auth/change-password` | Logged in |
| `POST /auth/link-info`, `/auth/set-password` | Anyone with a link |
| `GET/POST /cms/users`, `GET/PATCH /cms/users/{id}`, `PUT /cms/users/{id}/roles`, `POST /cms/users/{id}/deactivate`, `/activate`, `/links` | `users.manage` |
| `GET /cms/roles`, `GET /cms/roles/{id}` | `roles.manage` or `users.manage` |
| `POST /cms/roles`, `PATCH/DELETE /cms/roles/{id}` | `roles.manage` |
| `GET /cms/departments`, `GET /cms/languages` | Logged in |
| `POST /cms/departments`, `PATCH/DELETE /cms/departments/{id}` | `departments.manage` |
| `GET /cms/permissions` | `roles.manage` |

In code: protect a route with `@CmsAuth('<permission>', …)` (any one of them); check a specific item with `AccessService.can(user, code, { departmentId, languageCode })`. Permission list: [`prisma/permission-catalog.ts`](../prisma/permission-catalog.ts).

---

## 5. Saving, versions and approval (Built)

Built (Dec 2026); the APIs, tables and exact rules are in [`cms-guide.md`](./cms-guide.md), section 9. Approval is built into the first CMS release, behind a **site-wide switch**. While the switch is **off**, every save goes live straight away; when a Super Admin turns it **on**, changes from users without approve permission wait for an approver. The CMS screens are the same in both modes.

### 5.1 Saving

- **No separate "submit" step.** New pages start as drafts ([`cms-guide.md`](./cms-guide.md), section 8), and saving a page that isn't on the website never needs approval: approval guards only what goes live. The editor fills in the form and clicks one button. With approval on it reads **"Send for approval"**; for a user who can approve (or while approval is off) it reads **"Publish"**.
- **Who may save:** a role with `content.<type>.edit` (`create` for a new item, `delete` to delete) for the item's department and the language.
- **What `edit` covers (agreed 2026-12-09):** the whole page, including sections, links to other pages, featured and dates. Moving a page to another department needs `edit` with "All departments". Any CMS user can search page titles in link pickers. Hindi-only editors change only Hindi text. Details: [`cms-permissions.md`](./cms-permissions.md) §5.
- **What happens on save:**

| Approval switch | User can approve (`content.<type>.approve`, same department + language)? | Result |
|---|---|---|
| Off | — | Goes live now |
| On | Yes | Goes live now |
| On | No | Waits as a **pending change**; the live page stays as it is |

- The save response says which happened (`PUBLISHED` or `PENDING`), so the CMS shows the right message.
- **Unpublish, republish and delete** follow the same rule (with approval on, the request says "unpublish" or "delete" instead of "edit").
- **Approve is a permission**, per department and language like every other one. Giving it to an editor's role lets that editor's changes go live directly.

### 5.2 Versions

- Every change that goes live becomes a new **version** of the item. The **last 5 versions** of each item are kept; older ones are dropped.
- The CMS can list them, show any one in full, and restore one. Restoring saves that old copy as a new change (through approval if it's on); it doesn't rewind the history.
- **Two people editing the same item:** the save sends the `updatedAt` it started from (`expectedUpdatedAt`). If someone else's change went live in between, the save is refused (409) and the CMS asks the editor to reload.

### 5.3 The approval switch

- One site setting, **off at launch**. Only a **Super Admin** can change it. It takes effect immediately, without a restart.
- **Off:** saves go live directly for anyone with edit permission. Versions and the activity log work as usual.
- **On:** changes from users without approve permission wait for approval (5.4).

### 5.4 Approval (when the switch is on)

```
Editor "Send for approval" ──▶ [Pending]   (the live page stays as it is)
      ├─ Approver approves ──▶ goes live as a new version
      ├─ Approver rejects (comment required) ──▶ back to the editor, who can change it and send it again
      └─ Editor withdraws ──▶ cancelled
```

- **One pending change per item** at a time. The editor who sent it can update it until it's reviewed; others see that a change is pending and can't send a second one.
- **No approval** for: menus, site settings, themes, sitewide contacts (edited directly by Web Content Admin / Super Admin), and users, roles, departments, tags (admin screens).
- **English and Hindi are approved separately.** E.g. the RTI Approver approves the RTI page's English; the Hindi Approver approves its Hindi.
- `content.<type>.submit` is not needed to send a change: `edit` is enough. (It stays in the catalog.)

### 5.5 How people find out, inside the CMS

No email yet; when email is added it sends the same events.

| Who | Where in the CMS | API |
|---|---|---|
| Approvers | "Waiting for my approval" list | `GET /cms/approvals?view=to-approve` |
| Editors | "My changes": each change as pending, approved, rejected (with the comment) or withdrawn. Opening the list marks results as seen | `GET /cms/approvals?view=mine` |
| Everyone | Count badges in the CMS menu (to approve; my unseen results) | `GET /cms/approvals/counts` |
| On an item's edit screen | Banner: "Change sent by X on <date>" or the rejection comment | Part of `GET /cms/content-items/:id` (`pendingChange`, `lastRejection`) |
| Approvers | Review one change against the live page; approve / reject / editor withdraws | `GET /cms/approvals/:id`, `POST /cms/approvals/:id/approve`, `/reject`, `/withdraw` |

---

## 6. Hindi (Built)

- **English and Hindi only** (decided 2026-12-10); no other language will be added.
- Every content item can have Hindi text, **stored in the database**: a **Hindi column next to each English text column** (e.g. `title` / `title_hi`). Design and the full column list: [`cms-guide.md`](./cms-guide.md), section 11.
- Shared, not translated: slug, dates, status, images/files, links between items, tags, featured, order.
- Translated: titles, summaries, section text, link labels, alt text, SEO, type-specific text fields, tag names, text site settings. Menu items show the page title, so they show the Hindi title.
- **Website:** asks with `?lang=hi`; an empty Hindi text **falls back to English**.
- **CMS:** the edit form shows a Hindi box under each English text; each person changes only the language their role allows.
- There is **no "Hindi may be out of date" flag** (dropped 2026-12-11 as out of scope): saving English stores English, saving Hindi stores Hindi, and NID keeps them in step themselves, using the page versions to see what changed. The page list can filter on "Hindi missing".
- **Approval:** a change waits for an approver of every language it changes (a Hindi-only change: a Hindi approver).
- NID's Hindi documents are imported with `prisma/import-hindi.ts` (one file per page in `prisma/content/hi/`).

---

## 7. Document categories (Planned)

Tenders, the NID Act and RTI disclosures are **Regulatory Documents**. Their category is moving from free text to an **admin-managed tag group "Document Category"** (Tender, NID Act, RTI…), exactly one per document.

The website can then list them with the existing API: `GET /public/content-items?contentType=regulatory_document&taxonomyTermSlug=tender`.

(RTI is today only the static page `right-to-information`; RTI documents will be added as Regulatory Documents.)

---

## 8. Activity log (Planned — last priority)

Every action is recorded: who, what, when (login, create, submit, approve, reject, role change…), and for edits the before/after values (existing `change_log` table). Admins can view it in the CMS. Built **after** login, roles, content saving and Hindi.

---

## 9. Rollout: who fills what

| When | Who | What |
|---|---|---|
| Development | Developers | Every existing item is owned by **"Web"** until NID's answers arrive, so nothing is stuck. |
| At rollout | Developers | Run a one-time import of NID's list: departments, roles, first users, and the owner department of each item (spreadsheet: Content Type, Title, Slug, Owner Department). **Data only, no code change.** |
| After rollout | NID admins, in the CMS | Add/change departments, roles, users; move items between departments. |

---

## 10. What needs code vs. what's done in the CMS

| Done in the CMS (no developer) | Needs a developer |
|---|---|
| New role, new department, new document category | A new **content type** (its permissions are then generated automatically) |
| Tick/untick a role's permissions | A new **kind of action** (e.g. "export to Excel") |
| Give/remove roles | A new **kind of limit** (e.g. by campus, or "only items I created") |
| Move an item to another department | — |
| Turn on a new language (once the language list exists) | — |

---

## 11. Still open

1. Who supplies the Hindi text for existing content (NID or translated in the CMS after launch).
2. NID's final list of departments and roles, and the filled owner-department spreadsheet.
3. Email provider (for later).
4. **To confirm with NID, then implement — users giving themselves more access (security).** Today someone with `users.manage` who isn't a Super Admin can: give **their own account** any role except Super Admin; create a new account with any such role (they get its invite link); and create a **reset link for any non-Super-Admin user**, then log in as them. Options: (a) a "no more than you have" rule — a non-Super Admin can only give roles whose permissions, departments and languages they hold themselves, and can't edit, reset or deactivate a user who has more than they do; or (b) only Super Admins manage users. Decide once NID confirms its roles and who manages users (item 2). Code: `src/cms-admin/users.service.ts` (`assertRolesAssignable`, `assertCanManage`). Until then, give `users.manage` only to Super Admins.
