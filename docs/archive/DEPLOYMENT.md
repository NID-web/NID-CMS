> Superseded on 5 Dec 2026, because the NestJS backend owns all data.
> The Payload code is at commit `85584c4`.

# Deploying NID-CMS (plan, 28 Nov 2026)

How the CMS goes live and the website switches to it. Nothing here has been done yet. The steps marked **[account]** need someone with access to the Vercel account that hosts x-website (today, only the team member who owns it). Each step says how to check it before moving on, and the switch-over can be undone with one environment variable.

## What is ready in the code

- **Production build passes** (`npm run build`).
- **The database schema arrives as a migration** (`src/migrations/`). A production server applies pending migrations when it starts (`prodMigrations`, `payload.config.ts`). This was tested on an empty Postgres: 40 tables, the same as development. Development keeps pushing schema directly; production never does.
- **Uploads go to Vercel Blob** as soon as `BLOB_READ_WRITE_TOKEN` is set. Files are served straight from Blob URLs, which answer the HEAD requests x-website's build uses to check files.

## 1. Accounts and costs (decide first)

| Piece          | What                                                                | Cost to check before creating                                                                                 |
| -------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Vercel project | `nid-cms`, from `NID-web/NID-CMS`, on the same account as x-website | Hobby is non-commercial; if the account is Hobby, the plan may need to change for a production institute site |
| Postgres       | Neon, through the Vercel Marketplace                                | The free tier is likely enough: the whole dataset is a few MB of rows                                         |
| File storage   | Vercel Blob                                                         | The import uploads **529 MB** (296 originals plus three resized copies each); check the plan's Blob quota     |
| Email          | Resend or Postmark, for password resets                             | Free tiers exist; needs a sending domain (an `nid.edu` subdomain needs NID IT)                                |

Nothing is created until these are agreed.

## 2. Create the project **[account]**

1. **Import `NID-web/NID-CMS` into Vercel.** The Vercel GitHub app needs access to the `NID-web` org; an org admin approves that. Framework: Next.js. Build command: `npm run build` (the default). Node: 24.x.
2. **Add Neon** from the project's Storage tab. It sets the database URL variables. Use the **pooled** connection string for `DATABASE_URL`, because each serverless function opens its own connections.
3. **Add a Blob store** from the same tab. It sets `BLOB_READ_WRITE_TOKEN`.
4. **Set the other variables**, for Production and Preview:

| Variable               | Value                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `PAYLOAD_SECRET`       | a new long random string (`openssl rand -hex 32`); never the local one                                  |
| `PUBLIC_SERVER_URL`    | the project's production URL, e.g. `https://nid-cms.vercel.app` (later the real domain)                 |
| `SITE_DEPLOY_HOOK_URL` | **leave unset until step 6**, or publishing would rebuild the live site from a CMS it does not read yet |

5. **Deploy.** First start runs the migration.

**Check:** `GET /health` answers `{"status":"ok"}`, and `/admin` shows "Create your first user". Create the first account: it becomes the admin.

## 3. Load the content (from a laptop)

The importer runs locally against the production database and Blob store:

```bash
rm -rf .legacy-cache      # read the current CMS afresh
DATABASE_URL='<Neon pooled URL>' BLOB_READ_WRITE_TOKEN='<token>' npm run import:legacy
npm run parity -- https://nid-cms.vercel.app
```

**Check:** parity reports every response matching. It takes about 10 minutes, mostly waiting on the current CMS's rate limit.

## 4. Try the website against it, on a preview **[account]**

In **x-website**'s Vercel project, set `CMS_API_URL=https://nid-cms.vercel.app` for **Preview only**, and push any branch.

**Check:** the preview build's summary box says `MODE LIVE`, `DOCUMENTS n fetched, 0 failed`, `FLOORS n checked, 0 short`. Then click through the preview: home, a campus, a faculty page, news, the regulatory documents. Production is untouched throughout.

## 5. Switch over

1. **Content freeze.** Nobody edits in the current CMS from here on.
2. **Final import**, from a fresh cache (step 3 again), then parity.
3. **[account]** In x-website, set `CMS_API_URL` for **Production** to the new CMS, and redeploy.

**Check:** the production build summary as in step 4, then the live site.

**Rollback:** set `CMS_API_URL` back to `https://nidapi.smartdiner.co` and redeploy. Keep the old CMS running, read-only, for a few weeks.

## 6. After the switch

- **[account]** Create a deploy hook in x-website (Settings → Git → Deploy Hooks, branch `main`), and set it as `SITE_DEPLOY_HOOK_URL` in nid-cms. From then on, publishing rebuilds the site.
- **Never run the importer again** against production: it would overwrite editors' changes with the old CMS's content.
- **Email adapter** for password resets (step 1's choice).
- **Domain:** `cms.nid.edu`, or similar, via NID IT's DNS. Then update `PUBLIC_SERVER_URL` and x-website's `CMS_API_URL` together.
- **Editors' accounts and roles** (the open decision in `PROPOSAL.md` §6.2).
