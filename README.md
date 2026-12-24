# Runner Mobile Exchange site

B2B site for device supply, wholesale lots, bulk buyback and government procurement. Cloudflare Worker with server-rendered pages, one runtime dependency (`@clerk/backend`, session verification). Browser JavaScript loads only on account pages. Built from the FTD Local Service Starter.

**Status: v0.2.0 foundation, not deployed.** Pages, forms, business accounts and D1 storage are built. Not wired: production database, rate limiting on the buyback form, Stripe.

## Routes
| Route | Purpose |
|---|---|
| `/` | Home |
| `/devices`, `/devices/{phones,tablets,computers,accessories}` | Device categories |
| `/industries`, `/industries/{businesses,schools,fleets,public-agencies,resellers}` | Buyer types |
| `/buyback`, `/buyback/request` | Buyback overview and request form |
| `/government` | Company, NAICS and registration details |
| `/sign-up`, `/sign-in` | Business accounts, through Clerk |
| `/account`, `/account/setup` | Quote history and company details (signed in) |
| `/admin`, `/admin/requests/{reference}` | Staff only: read requests, set status, draft and send quotes |
| `/quote` | Quote request form (signed in; visitors are asked to open an account) |
| `/services`, `/terms`, `/contact`, `/privacy` | Supporting pages |
| `/received` | Form confirmation |
| `/api/health`, `/api/config` | Status and public config |

## Run
```bash
npm ci
npm test
npx wrangler d1 migrations apply DB --local
npm run dev
```

## Accounts
Clerk owns sign-up, passwords and sessions. `src/auth.js` verifies the session on every account request, and D1 rows are always read by the signed-in user ID. Put `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in `.env.local`. Live keys only work on runnermobilex.com; use the Clerk app's development keys on localhost.

`/admin` opens only for the Clerk user ID in `STAFF_USER_ID`; everyone else gets a 404. Buyers see a quote only after "Approve and send". Sent versions are kept and cannot be edited. A quote expires `quotes.validHours` after it is sent (48); after that the buyer no longer sees the price.

## Email
`src/email.js` sends through Cloudflare Email Service (`EMAIL` binding). New quote and buyback requests alert `email.alertsTo` in `site.config.json`. Sending a quote emails the buyer a sign-in link with no price in it. A failed email never blocks a request or quote; it is logged as `email_failed`. `npm run dev` only simulates sending.

## Content switches (`site.config.json`)
- `launch.indexable`: `false` sends noindex and blocks crawlers. Set to `true` only when copy is approved.
- `claims`: each wording stays off the site until the process behind it is confirmed.
- `claims.grades`: grade scale text, for example the tiers you approve.
- `terms`: `groups` is the `/terms` page; `highlights` are the short facts on the home page. Keep the two in step.
- `orders.minimumUnits`: smallest quantity the quote and buyback forms accept. Update the wording in `terms` with it.
- `procurement`: add UEI, CAGE and `registrations` (`{ "name", "value" }`) only once issued.

## Layout
`src/worker.js` routing | `src/pages.js` content | `src/forms.js` form fields and validation | `src/auth.js` sessions | `src/account.js` account pages | `src/admin.js` staff pages | `src/email.js` alerts | `src/requests.js`, `src/quotes.js` storage | `src/html.js` shared layout | `public/styles.css` design tokens and styles | `public/img/`, `public/fonts/` web copies of brand images and OFL fonts | `migrations/` D1 schema

Deploy steps: [docs/DEPLOY.md](docs/DEPLOY.md).
