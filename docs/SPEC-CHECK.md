# Spec check: Phase 1 against the backend's rules

Checked on 7 Dec 2026 against `docs/backend/cms-access-and-workflow.md` §3 and §4 (backend commit in `docs/backend/README.md`), at the end of BUILD-PROMPTS.md prompt 6.

**Status:** ✅ implemented · 🛠 fixed in prompt 6 · ⚠️ partly done, with the reason · ➖ backend only, nothing for the CMS to do

The CMS's checks are for display only. The backend checks every call, and when it refuses, the CMS shows the backend's message (`src/server/respond.ts` `relayError`, `src/lib/errors.ts` `describeError`).

## §3 Login and accounts

| Rule | Status | Where |
|---|---|---|
| No signup; only admins add users | ✅ | No signup page or route. Users are added in `src/app/(app)/users/add-user-dialog.tsx` |
| Login: email + password → access token (15 min) + refresh token (7 days) | ✅ | `src/app/api/auth/login/route.ts`. The tokens go into httpOnly cookies, each expiring with its token (`src/server/session.ts`, `src/server/tokens.ts`) |
| Logout revokes the refresh token | ✅ | `src/app/api/auth/logout/route.ts`. The cookies are cleared even if the backend can't be reached |
| Deactivating logs the user out everywhere, immediately | ✅ | Done by the backend. The CMS says so in the confirm dialog (`users/[id]/screen.tsx` `StatusPanel`). Checked by hand: the open session's next call got a 401, its one refresh got a 401, and it went to `/login` |
| No lockout | ➖ | The backend's rate limit applies; see `docs/DEPLOYMENT.md` |
| Who am I: `GET /auth/me` decides what to show | ✅ | `src/components/session.tsx` `SessionProvider`, `src/lib/access.ts` `can` |
| Each refresh token works once; reuse ends every session | ✅ | The browser runs one refresh at a time, across tabs too (`src/lib/api/client.ts` `refreshOnce`, Web Lock `nid-refresh`). The server answers a lost refresh from memory for 30 s (`src/server/refresh-grace.ts`); only a partial fix on Vercel (see `docs/DEPLOYMENT.md`) |
| Temporary password: `mustChangePassword` on login, refresh and `/auth/me`; every other route returns 403 until it's changed | ✅ | Login goes straight to C (`src/app/login/login-form.tsx`). `SessionProvider` shows only `/change-password` while it's true. A 403 checks `/auth/me` and goes there (`client.ts` `forbidden`). The refresh response's flag isn't read: the 403 check covers it |
| Changing the password ends other sessions and returns a new pair | ✅ | `src/app/api/auth/change-password/route.ts` swaps the cookies |
| Passwords 8–72 characters | ✅ | `src/lib/passwords.ts`, checked before sending; the backend checks again |

### Invite and reset links

| Rule | Status | Where |
|---|---|---|
| "Get invite link" / "Get reset link"; the admin shares it | ✅ | `users/[id]/screen.tsx` `LinksPanel`, and after adding a user (`add-user-dialog.tsx`) |
| Shown once, with Copy | ✅ | `src/app/(app)/users/link-dialog.tsx`: only Done closes it |
| Works once, expires (reset 1 h, invite 3 days), a new link cancels the old one | ➖ ✅ | The backend enforces it; the CMS states the lifetimes and that a new link cancels the old (`src/lib/invite-link.ts` `LINK_LIFETIME`) |
| Link is `<CMS_BASE_URL>/set-password?token=…`, or only the token without it | ✅ | `src/lib/invite-link.ts` `inviteLinkUrl` builds this app's link from the token when `url` is null |
| No "Forgot password?"; the login page says "Contact your admin" | ✅ | `login-form.tsx` |

## §3 CMS screens

| Screen | Status | Where |
|---|---|---|
| **A. Login.** 200 → B, or C if `mustChangePassword`. 401 → "Invalid email or password" or "This account is deactivated". "Forgot your password? Contact your admin." | ✅ | `src/app/login/login-form.tsx`. The backend's own 401 message wins, so a deactivated account says so (seen by hand). `next` accepts only same-origin paths (`src/lib/next-path.ts`) |
| **B. After login, and on reopening.** `/auth/me` first; C if `mustChangePassword`; otherwise show and hide menus by permission | ✅ | `src/components/session.tsx`, `src/components/shell/nav.ts`, `requirePermission` on every guarded screen |
| **C. Change password.** Current, new and confirm (8–72). 200 → new pair. 401 → "Current password is incorrect". 400 → too short or long. Also in the user menu | ✅ | `src/app/(app)/change-password/change-password-form.tsx`, user menu in `src/components/shell/AppShell.tsx` |
| **D. Set password.** `link-info` → "Hello {name} ({email}), set your password"; 404 "This link is not valid."; 400 expired or used. `set-password` 204 → "Password set" and to Login | ✅ | `src/app/set-password/set-password-form.tsx`. The token is taken out of the address bar at once, kept out of the dev server's log and sent with no Referer (`next.config.ts`) |
| **E. Staying logged in.** On 401, refresh once and retry; refresh 401 → Login; never two refreshes at once, across tabs too | ✅ | `src/lib/api/client.ts`, with tests for five parallel 401s, two tabs, a late 401 and a logout during a refresh (`client.test.ts`). The client also refreshes a minute before expiry |
| **F. Logout.** `POST /auth/logout`, then clear the tokens | ✅ | `AppShell.tsx` `logOut` waits for any refresh in another tab first (`api.whenNotRefreshing`), then calls the logout route |
| **G. Errors.** 401 → refresh, else Login. 403 → C if `mustChangePassword`, else "You don't have permission" | ✅ | `client.ts` `forbidden`, `src/lib/errors.ts` (adds the backend's reason when it gives one) |
| **H. Admin screens.** Users, roles, departments; adding a user shows `inviteLink` once with Copy | ✅ | `src/app/(app)/users`, `roles`, `departments` |

## §4 Roles, permissions, departments, languages

| Rule | Status | Where |
|---|---|---|
| Permissions are a fixed list from code: `content.<type>.<action>` plus system areas | ✅ | The role editor shows `GET /cms/permissions` as a matrix and a checklist (`src/lib/permissions.ts`, `roles/permission-matrix.tsx`). There is no way to invent one |
| A role = permissions + departments (or All) + languages (or All) | ✅ | `src/app/(app)/roles/role-editor.tsx` |
| A user can have many roles; permissions combine | ✅ | `users/role-checkboxes.tsx`; `can()` reads the combined list from `/auth/me` |
| Roles only: no permissions given directly, no "deny" | ✅ | The CMS offers nothing else |
| "All departments" / "All languages" are explicit switches; a new role starts with none | ✅ | `role-editor.tsx`, `src/lib/roles.ts` `EMPTY_ROLE_FORM`, `roleBody` |
| Super Admin is a protected system role | ✅ | System roles are read-only (`roles.ts` `roleReadOnlyReason`) |
| The last Super Admin can't be removed | ➖ ✅ | Left to the backend; its refusal shows next to the control |
| Role changes apply immediately | ✅ | After a role change the CMS refetches roles, users and `/auth/me` (`roles/queries.ts`) |
| No department admin: users and roles are for top admins | ✅ | Users and Roles depend on global permissions only (`nav.ts`). The matrix marks `users.manage` and `roles.manage` as top-admin (`permission-matrix.tsx`) |
| Only a Super Admin gives or removes the Super Admin role, or manages a Super Admin's account (edit, deactivate, reset link) | ✅ | `src/lib/users.ts` `assignableRoles`, `canManageAccount`; a Super Admin's account is read-only for others |
| Nobody can deactivate themselves; the last active Super Admin can't be deactivated | ✅ ➖ | `users.ts` `canDeactivate` hides the button on your own account; the last-Super-Admin case is the backend's |
| A non-Super Admin can't change a role they hold ("no granting themselves more") | ✅ 🛠 | Roles: `roles.ts` `roleReadOnlyReason`. **Fixed in prompt 6:** a non-Super Admin with `users.manage` could still tick extra roles on their own account. Now their own roles are read-only, with "You can't change your own roles. Ask a Super Admin." (`users.ts` `canChangeRoles`, e2e `users.spec.ts`). Display only: the backend still allows it, and the same person can invite a second account with any role but Super Admin. BUILD-PROMPTS.md "For Sharmila" #8 is still needed before launch |
| A role can be deleted only when no user has it | ✅ | `roles.ts` `roleDeleteBlockedReason`, `roles/delete-role-button.tsx` |
| Departments: the key is fixed once created; the name can change | ✅ | `departments/department-dialog.tsx` (key only when creating) |
| A department that owns items can't be deleted; "web" never | ✅ | `src/lib/departments.ts` `departmentDeleteBlockedReason` |
| Inactive departments are hidden from pickers | ✅ | `role-editor.tsx` lists active ones, plus any inactive one the role already has, marked "(inactive)" |
| Every content item has exactly one owner department; Web Content Admin and Super Admin edit every department's content | ⚠️ | Phase 2: no content screens yet |
| Departments are only for access | ✅ | Nothing else uses them |
| Hindi officer = language, not department | ✅ | Roles pick languages separately (`role-editor.tsx`). Editing the Hindi version is Phase 2 |
| APIs and who may call them | ✅ | Every call goes through this app's server: `/auth` through its own handlers, `/cms` through the proxy, which forwards only `/cms/*` (`src/server/backend-path.ts`). The screens ask only for what the user may read (e.g. `GET /cms/permissions` only with `roles.manage`) |

## Security review (prompt 6, step 2)

| Check | Result |
|---|---|
| No token ever reaches the browser | ✅ Login, refresh and change-password answer only `{ mustChangePassword }`. The tokens are in httpOnly cookies; the browser can read only `nid_at_exp`, a time (seen by hand: `document.cookie` shows only it, and `localStorage` is empty). The proxy forwards no cookies or `Set-Cookie` either way. The one token the browser does see is an invite or reset link's, which the admin has to share |
| Cookie flags in production | ✅ `nid_at`: httpOnly, Secure, SameSite=Lax, path `/`. `nid_rt`: httpOnly, Secure, SameSite=Strict, path `/api/auth` only. `nid_at_exp`: Secure, Lax, not httpOnly by design (no secret). Secure is off only in development (`src/server/session.ts`) |
| The proxy allowlist holds | ✅ Only `cms/…`; empty, `.`, `..` and slash-bearing segments are refused, each segment re-encoded (`backend-path.ts`, tested) |
| The Origin check covers every mutating route | ✅ Every route handler is wrapped in `apiHandler`. New test `src/app/api/origin-check.test.ts` finds every `route.ts` and checks that each POST/PUT/PATCH/DELETE refuses another origin without calling the backend (a deliberately unwrapped route made it fail) |
| The Origin check in production | 🛠 Now locked to `APP_URL` in production: only that exact origin passes, and Host / X-Forwarded-Host are ignored. Without `APP_URL` a production server refuses every mutation (500) instead of falling back to headers. Development is unchanged (`src/server/csrf.ts`, tested) |
| `next` redirects accept only relative same-origin paths | ✅ `src/lib/next-path.ts`, tested with `//`, `/\`, tab tricks, `javascript:` and absolute URLs |
| The set-password token is not logged | ✅ in this app: no `console` calls anywhere in `src`, the dev request log skips `/set-password`, the page removes the token from the address bar and sends no Referer. ⚠️ Outside it: Vercel's request logs and the backend's nginx log record the query string of the page request. See `docs/DEPLOYMENT.md` and "For Sharmila" #9 |
| Refresh can't run twice in parallel | ✅ The two-tab test already exists (`client.test.ts` "refreshes once across two tabs"), with five-parallel, late-401 and logout-during-refresh tests |
| The refresh safety net still holds | ✅ `refresh-grace.test.ts` and `refresh/route.test.ts` pass; logout drops a remembered pair. Partial on Vercel (see `docs/DEPLOYMENT.md`) |

## Hand test (prompt 6, step 3)

7 Dec 2026, local backend, Chrome. The Super Admin's session was on `localhost:3001`; the test user's on `127.0.0.1:3001`.

1. Users list as Super Admin ✅
2. Added "Prompt6 Test" (News Editor). The invite link was shown once, with Copy ✅
3. Opened the link on 127.0.0.1: "Hello Prompt6 Test (…), set your password", token gone from the address bar ✅. Set the password → "Password set" ✅
4. Logged in as the test user: dashboard with its roles; menu shows only Dashboard and Departments; `/cms/users` gives 403 ✅
5. Deactivated it as Super Admin ✅. Its open session's next call: `GET /cms/departments` 401 → one `POST /api/auth/refresh` 401 → `/login?next=/departments` ✅. Logging in again: "This account is deactivated" ✅
6. Reactivated it; it could log in with its existing password ✅ (deactivated and reactivated a second time to record the network calls above)
7. Afterwards, compared with a snapshot taken before starting: departments and roles unchanged (apart from News Editor's user count, 2 → 3), every existing user unchanged, the Super Admin's account untouched. The one difference is the test user itself, active with News Editor: the backend has no way to delete a user
