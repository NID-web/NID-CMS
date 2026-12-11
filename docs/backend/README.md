# Backend docs (copies)

Exact copies of docs from Sharmila's backend repo (NID-backend), so the CMS can be built without access to that repo:

- `cms-access-and-workflow.md`: login, tokens, roles, departments, languages, approval, and the CMS screens A–H
- `cms-guide.md`: the content model, and the CMS content APIs (§6–10: reading, saving, create/publish/delete, versions and approval, menus, site settings and tags)
- `cms-permissions.md`: every permission and what it allows
- `media-storage-implementation.md`: media uploads, storage and variants
- `frontend-api-guide.md`: the public API the website reads (for reference: what the CMS's changes look like on the site)

Copied from NID-backend at commit `1de1b77 2026-12-11`. **Don't edit them here.** When the backend docs change, copy them again and update this commit line. Questions and corrections go to Sharmila.

The live API is described by Swagger: https://nidapi.smartdiner.co/api/docs (JSON: /api/docs-json).

Links inside the copies that point at backend code (`../scripts/…`, `../prisma/…`, `../src/…`) refer to the backend repo and won't open from here. Links between these docs work.
