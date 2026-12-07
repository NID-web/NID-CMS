# Deploying the NID CMS on Vercel

The CMS is a Next.js app with no database. Everything it shows comes from the NID backend, which it calls from its own server. Deploying it means a Vercel project, three settings, a DNS record from NID IT, and two settings on the backend.

The Payload-era plan, which needed Postgres, Blob and email, is in `docs/archive/DEPLOYMENT.md`. None of that applies now.

## Before launch: what the backend must fix first

These are on Sharmila's list in `claude/BUILD-PROMPTS.md` ("For Sharmila"):

- **#2, a grace period on refresh-token reuse.** Needed before launch; see "The refresh safety net" below.
- **#8, `users.manage` holders granting themselves more.** The CMS now hides your own roles from you unless you're a Super Admin (`docs/SPEC-CHECK.md`), but that is display only. The backend still accepts the change, and the same person can invite a second account with any role but Super Admin and receive its link.
- **#1, the rate limit,** below. Not strictly blocking, but editors will hit it.

## 1. The Vercel project

1. Import `NID-web/NID-CMS` into Vercel (the Vercel GitHub app needs access to the `NID-web` org; an org admin approves that).
2. Framework: Next.js. Build command: `npm run build` (the default). Install: `npm ci`. Node: **24.x** (`package.json` needs 24.15 or newer).
3. **Function region:** pick the region closest to the backend's server. Every screen makes at least one call from Vercel to the backend, so that distance is added to every request.
4. Set the environment variables (section 2) **before the first deploy**. Without `APP_URL` a production deployment refuses every login.

## 2. Environment variables

| Variable      | Production                                         | Preview                                                            | What                                                                                                                                                                                                                                                                                                                 |
| ------------- | -------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NID_API_URL` | the production backend, e.g. `https://api.nid.edu` | the test backend, `https://nidapi.smartdiner.co`                   | Where the backend is. **Server-only:** never give it a `NEXT_PUBLIC_` name, or it would be built into the browser's code (CLAUDE.md)                                                                                                                                                                                 |
| `APP_URL`     | `https://admin.nid.edu`                            | the preview's stable branch URL, if previews must work (see below) | The CMS's own address. In production the Origin check accepts mutating requests (login, logout, every save) only from exactly this origin and ignores the Host and X-Forwarded-Host headers (`src/server/csrf.ts`). If it is missing, every mutation is refused with "The CMS is misconfigured: APP_URL is not set." |

Vercel builds previews in production mode too, so `APP_URL` applies to them. Each preview deployment gets its own URL, which won't match. If previews must be usable, set the Preview `APP_URL` to the branch's stable URL (`https://nid-cms-git-<branch>-<team>.vercel.app`); otherwise previews can show pages but can't log in. Don't relax the check for previews.

No other secrets: the app keeps no keys of its own. Tokens live only in the users' httpOnly cookies, which are Secure in production.

Running a production build locally (`npm run build && npm start`) needs `APP_URL=http://localhost:3001` in `.env` for the same reason.

## 3. The domain: admin.nid.edu (needs NID IT)

1. In the Vercel project, Settings → Domains → add `admin.nid.edu`. Vercel shows the record it needs, normally a **CNAME** from `admin` to `cname.vercel-dns.com` (use the exact value Vercel shows).
2. **NID IT** adds that record in the `nid.edu` DNS. Vercel issues the HTTPS certificate on its own once the record resolves.
3. Make `admin.nid.edu` the production domain, and set `APP_URL` to it (section 2).

## 4. Backend settings that must match

| Backend setting | Value                                                                         | Why                                                                                                                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CMS_BASE_URL`  | `https://admin.nid.edu`                                                       | Invite and reset links are built from it (`cms-access-and-workflow.md` §3). If it is wrong, links point somewhere else. If it is unset, the backend returns only the token and the CMS builds the link from its own address |
| `CORS_ORIGIN`   | not needed for this app (list `https://admin.nid.edu` if a value is required) | Only the CMS's server calls the backend, never the browser, so CORS never applies. The backend's default, `http://localhost:3001`, is for local development                                                                 |

The backend must also be reachable over HTTPS from Vercel's servers.

## 5. Things to know

### The backend's rate limit is shared by every editor

Every CMS request reaches the backend from Vercel's servers, not from the editor's browser. The backend's per-IP limit (100 requests a minute) is therefore shared by all editors, and a busy morning with several people saving and opening lists can hit it. The CMS shows "Too many requests. Wait a minute and try again." when it does. **To raise with the backend** ("For Sharmila" #1): key the limit by user for authenticated `/cms` calls. Also check `trust proxy` behind nginx, or every visitor may already share one bucket.

### The refresh safety net is only partial on Vercel

The backend rotates the refresh token on every refresh and treats an old one coming back as theft, ending all of that user's sessions. The browser never sends two refreshes at once, but a page reload at the wrong moment can lose the reply. The CMS's server remembers each refresh for 30 seconds and hands the same new pair back if the old token returns (`src/server/refresh-grace.ts`). That memory lives in one server instance. On Vercel the retry may reach a different instance that never saw the first refresh, and the user is logged out everywhere. **The backend's grace period ("For Sharmila" #2) is needed before launch.**

### Invite and reset tokens in request logs

The CMS keeps the set-password token out of its own logs and removes it from the address bar as soon as the page reads it. But the link is `…/set-password?token=…`, so the browser sends the token with the page request, and Vercel's request logs and the backend's nginx may record it. A link is single-use and short-lived, but anyone who can read those logs during that window could use it. The page also accepts the token after `#` (`/set-password#token=…`), which browsers never send to a server. The backend can switch its links to that form with no CMS change ("For Sharmila" #9). Until then, limit who can read the project's logs.

## 6. Check after the first deploy

1. `https://admin.nid.edu` redirects to `/login`.
2. Log in. If it fails with "APP_URL is not set" or "Cross-origin request refused", `APP_URL` is missing or doesn't match the address in the browser exactly (scheme, host, no path).
3. Users → Get invite link: the link starts with `https://admin.nid.edu/set-password`. If not, fix the backend's `CMS_BASE_URL`.
4. Open the link in a private window and set a password, then log in as that user.
5. In the browser's dev tools, Application → Cookies: `nid_at` and `nid_rt` are HttpOnly and Secure, and `nid_rt`'s path is `/api/auth`.
