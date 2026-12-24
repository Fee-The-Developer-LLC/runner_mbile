# Deploy (FTD Local Service Starter)

## One-time per client
1. Click **Use this template** (or download the release zip from Releases) and create the client repo.
2. `node scripts/init.mjs --name "Client Name" --domain client.com --email hi@client.com`
3. Copy `.env.example` to `.dev.vars` for local work and fill values. Production secrets go in Cloudflare (`npx wrangler secret put NAME`).
4. `npm test`

## Deploy
- Manual: `npx wrangler login` then `npm run deploy`.
- Automatic: in the client repo set variable `DEPLOY_ENABLED=true` and secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`; pushes to `main` then deploy.

## Release zip
Tag `v0.1.0` (or any `v*` tag) on this template repo; the Release workflow attaches `ftd-template-local-service-<tag>.zip` to the GitHub Release.

## Not yet wired
google-business-profile are named in `site.config.json` only. Wiring is per-client work.
