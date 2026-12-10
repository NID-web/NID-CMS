# Deploying the NID CMS on Vercel

The CMS is a Next.js app with no database. Everything it shows comes from the NID backend, which it calls from its own server. Deploying it means a Vercel project, three settings, a DNS record from NID IT, and two settings on the backend.

The Payload-era plan, which needed Postgres, Blob and email, is in `docs/archive/DEPLOYMENT.md`. None of that applies now.

## Before launch: what the backend must fix first

These are on Sharmila's list in `claude/BUILD-PROMPTS.md` ("For Sharmila"). The backend fixed #1 (rate limit), #2 (refresh grace) and #9 (`#token=` links) in `e136da3`; what's left:

- **#8, `users.manage` holders granting themselves more.** Still open, and on hold until NID confirms its roles and who manages users (backend doc §11 item 4). The CMS hides your own roles from you unless you're a Super Admin, and only a Super Admin can tick `users.manage` or `roles.manage` in the role editor (`docs/SPEC-CHECK.md`), but that is display only. The backend still accepts the change, and the same person can invite a second account with any role but Super Admin and receive its link. Until it's decided, give `users.manage` only to Super Admins.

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

### The backend's rate limit

The backend allows 100 requests a minute (`THROTTLE_LIMIT` per `THROTTLE_TTL_SECONDS`). Calls with a valid access token are counted **per user**, so editors no longer share one limit even though every CMS request reaches the backend from Vercel's servers. Calls without one (login, refresh, invite links) are counted per address, and for the CMS that address is Vercel's, so those are shared; they are few. The CMS shows "Too many requests. Wait a minute and try again." on a 429.

### Uploads larger than 4.5 MB (decide before launch)

Uploads go through the CMS's own server like every other call, because the browser never holds a token. Vercel Functions accept request bodies up to **4.5 MB** by default (Vercel docs, "Functions limitations", checked 10 Dec 2026), and a bigger body is refused with 413 `FUNCTION_PAYLOAD_TOO_LARGE` before it reaches the CMS. The backend takes images up to 5 MB, PDFs up to 10 MB and videos up to 20 MB (`media-storage-implementation.md` §1). So on a default Vercel project, an image between 4.5 and 5 MB, a PDF over 4.5 MB, or almost any video can't be uploaded. The CMS then says "This file is too large for the CMS server to pass on. Try a smaller file."

Locally there is no such limit: the proxy forwards the whole body (checked with a 12 MB file, stored byte for byte, and a 21 MB one, which got the backend's own 413).

The ways out, to choose before launch:

1. **Vercel's large request bodies (Public Beta): up to 20 MiB.** Needs a Pro or Enterprise plan, fluid compute, function memory set to Performance (4 GB) and `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1`, then a redeploy. 20 MiB covers the backend's limits, though a 20 MB video plus the form around it is close to the edge. No code change.
2. **Direct uploads to the backend with a one-time upload ticket.** The CMS's server would ask the backend for a short-lived ticket that allows one upload, and the browser would send the file straight to the backend with it. That needs a new backend API, and a decision that a single-use upload ticket in the browser is acceptable under the no-token rule (CLAUDE.md).
3. **Host the CMS somewhere without the limit**, e.g. next to the backend.

### Refreshing after a reload

The backend rotates the refresh token on every refresh and treats an old one coming back as theft, ending all of that user's sessions. A page reload at the wrong moment can lose the reply. The backend forgives that: a just-used refresh token gets a new pair for 10 seconds, unless a session of the user ended meanwhile (logout, password change). That lives in the backend, so it works whichever Vercel instance the retry reaches. The browser still runs one refresh at a time, across tabs too, and logout waits for a running refresh, as the backend asks (§3 E).

### Invite and reset tokens stay out of request logs

Links are `…/set-password#token=…`. Browsers never send what follows `#` to a server, so the token can't land in Vercel's request logs or the backend's nginx log. The page reads it, removes it from the address bar at once, and sends no Referer. It still accepts `?token=` for links sent before the change; those expire within 3 days (invite) or 1 hour (reset).

## 6. Check after the first deploy

1. `https://admin.nid.edu` redirects to `/login`.
2. Log in. If it fails with "APP_URL is not set" or "Cross-origin request refused", `APP_URL` is missing or doesn't match the address in the browser exactly (scheme, host, no path).
3. Users → Get invite link: the link starts with `https://admin.nid.edu/set-password#token=`. If not, fix the backend's `CMS_BASE_URL`.
4. Open the link in a private window and set a password, then log in as that user.
5. In the browser's dev tools, Application → Cookies: `nid_at` and `nid_rt` are HttpOnly and Secure, and `nid_rt`'s path is `/api/auth`.
6. Media → Upload a small image with alt text, then delete it. Try one just over 4.5 MB to see which upload limit applies (section 5).
