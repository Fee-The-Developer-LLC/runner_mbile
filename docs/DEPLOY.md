# Deploy

Deploys, DNS and custom domains need King Fee's approval.

## Before the first deploy
1. `npm test`
2. `npx wrangler login`
3. `npx wrangler d1 create runner-mobile-exchange`, then add the returned `database_id` to `wrangler.jsonc`.
4. `npx wrangler d1 migrations apply DB --remote`
5. Decide who checks new requests. They appear at `/admin`. There are no email alerts yet.
6. Add the Clerk keys: `npx wrangler secret put CLERK_SECRET_KEY`, then the same for `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`. After you sign up on the site, copy your user ID from Clerk (Users) and set it as `STAFF_USER_ID` the same way.
7. Add rate limiting or Turnstile to the buyback form, which is open to visitors.

## Deploy
- Manual: `npm run deploy`.
- Automatic: set repository variable `DEPLOY_ENABLED=true` and secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`; pushes to `main` then deploy.

## Launch
Approve the copy, colors and logo, then set `launch.indexable` to `true`.
