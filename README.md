# Runner Mobile Exchange site

B2B site for device supply, wholesale lots, bulk buyback and government procurement. Cloudflare Worker with server-rendered pages, no client-side JavaScript and no runtime dependencies. Built from the FTD Local Service Starter.

**Status: v0.2.0 foundation, not deployed.** Pages, forms and D1 storage code work locally. Not wired: production database, email alerts for new requests, rate limiting or bot challenge, Clerk, Stripe.

## Routes
| Route | Purpose |
|---|---|
| `/` | Home |
| `/devices`, `/devices/{phones,tablets,computers,accessories}` | Device categories |
| `/industries`, `/industries/{businesses,schools,fleets,public-agencies,resellers}` | Buyer types |
| `/buyback`, `/buyback/request` | Buyback overview and request form |
| `/government` | Company, NAICS and registration details |
| `/quote` | Quote request form |
| `/services`, `/terms`, `/contact`, `/privacy` | Supporting pages |
| `/received` | Form confirmation |
| `/api/health`, `/api/config` | Status and public config |

## Run
```bash
npm test
npx wrangler d1 migrations apply DB --local
npm run dev
```

## Content switches (`site.config.json`)
- `launch.indexable`: `false` sends noindex and blocks crawlers. Set to `true` only when copy is approved.
- `claims`: each wording stays off the site until the process behind it is confirmed.
- `claims.grades`: grade scale text, for example the tiers you approve.
- `terms`: a `null` term is not shown. Fill in approved values to publish them on `/terms`.
- `procurement`: add UEI, CAGE and `registrations` (`{ "name", "value" }`) only once issued.

## Layout
`src/worker.js` routing | `src/pages.js` content | `src/forms.js` form fields and validation | `src/requests.js` storage | `src/html.js` shared layout | `public/styles.css` design tokens and styles | `public/img/`, `public/fonts/` web copies of brand images and OFL fonts | `migrations/` D1 schema

Deploy steps: [docs/DEPLOY.md](docs/DEPLOY.md).
