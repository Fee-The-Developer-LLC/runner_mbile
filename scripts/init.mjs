#!/usr/bin/env node
// Usage: node scripts/init.mjs --name "Brand Name" --domain example.com --email hi@example.com
import { readFileSync, writeFileSync } from "node:fs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, all) => {
    if (cur.startsWith("--")) acc.push([cur.slice(2), all[i + 1]]);
    return acc;
  }, [])
);
if (!args.name) {
  console.error('Missing --name. Example: node scripts/init.mjs --name "Acme Barber" --domain acme.com --email hi@acme.com');
  process.exit(1);
}
const slug = args.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const cfgPath = new URL("../site.config.json", import.meta.url);
const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
cfg.public.brand = args.name;
if (args.domain) cfg.public.domain = args.domain;
if (args.email) cfg.public.contactEmail = args.email;
writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n");

const wranglerPath = new URL("../wrangler.jsonc", import.meta.url);
writeFileSync(wranglerPath, readFileSync(wranglerPath, "utf8").replace(/"name": "[^"]+"/, `"name": "${slug}"`));

const pkgPath = new URL("../package.json", import.meta.url);
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
pkg.name = slug;
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

console.log(`Initialized ${args.name} (worker name: ${slug}). Next: fill .env from .env.example, then npm test and deploy per docs/DEPLOY.md.`);
