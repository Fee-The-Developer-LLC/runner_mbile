# Deploy

Deploys, DNS and custom domains need King Fee's approval.

## Before the first deploy
1. `npm test`
2. `npx wrangler login`
3. `npx wrangler d1 create runner-mobile-exchange`, then add the returned `database_id` to `wrangler.jsonc`.
4. `npx wrangler d1 migrations apply DB --remote`
5. Decide who checks new requests. There are no email alerts yet; read them with:
   `npx wrangler d1 execute DB --remote --command "SELECT * FROM requests WHERE status='new' ORDER BY created_at"`
6. Add rate limiting or Turnstile to the two forms.

## Deploy
- Manual: `npm run deploy`.
- Automatic: set repository variable `DEPLOY_ENABLED=true` and secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`; pushes to `main` then deploy.

## Launch
Approve the copy, colors and logo, then set `launch.indexable` to `true`.
