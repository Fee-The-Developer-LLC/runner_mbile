# FTD Local Service Starter

Local business site: services, quote or booking request, hours, and Google Business Profile links.

For: food trucks, detailers, trades, mobile services. Part of the Fee The Developer template library.

**Status: scaffold v0.1.0.** Working now: Cloudflare Worker serving a static site, `/api/health`, `/api/config`, init script, tests, CI, release-zip and deploy workflows. Not wired yet: google-business-profile.

## Quick start
```bash
npm test
node scripts/init.mjs --name "Client Name" --domain client.com --email hi@client.com
npm run dev
```
Deploy steps: [docs/DEPLOY.md](docs/DEPLOY.md). Environment variable names: `.env.example`.

## Layout
`src/worker.js` API and asset routing | `public/` static site | `site.config.json` content and integration list | `.github/workflows/` CI, release zip, deploy.
