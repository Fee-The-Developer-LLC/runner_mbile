import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker, { PUBLIC_PATHS } from "../src/worker.js";
import config from "../site.config.json" with { type: "json" };
import { buildPages } from "../src/pages.js";

const origin = "https://example.test";
const get = (path, env = {}, init) => worker.fetch(new Request(origin + path, init), env);

function d1() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../migrations/0001_requests.sql", import.meta.url), "utf8"));
  return { sqlite, DB: { prepare: (sql) => ({ bind: (...args) => ({ run: async () => sqlite.prepare(sql).run(...args) }) }) } };
}

const quote = { organization: "Test Org", contact_name: "Test Person", email: "test@example.test", buyer_type: "Business", devices: "10 x phone", quantity: "10", condition: "New" };
const buyback = { organization: "Test Org", contact_name: "Test Person", email: "test@example.test", devices: "25 x tablet", quantity: "25", condition: "Mixed", location: "Dallas, TX" };
const post = (path, data, env = {}, headers = { origin }) =>
  get(path, env, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(data).toString() });

test("every public page renders with one h1, unique title and noindex before launch", async () => {
  const titles = new Set();
  for (const path of PUBLIC_PATHS) {
    const res = await get(path);
    const body = await res.text();
    assert.equal(res.status, 200, path);
    assert.equal(body.match(/<h1>/g).length, 1, path);
    assert.doesNotMatch(body, /undefined|\[object Object\]|>null</, path);
    assert.equal(res.headers.get("x-robots-tag"), "noindex", path);
    titles.add(body.match(/<title>(.*?)<\/title>/)[1]);
  }
  assert.equal(titles.size, PUBLIC_PATHS.length);
});

test("every internal link resolves", async () => {
  for (const path of PUBLIC_PATHS) {
    for (const [, href] of (await (await get(path)).text()).matchAll(/(?:href|src)="(\/[^"#]*)"/g)) {
      if (/\.\w+$/.test(href)) assert.ok(existsSync(new URL("../public" + href, import.meta.url)), href);
      else assert.ok(PUBLIC_PATHS.includes(href), `${path} -> ${href}`);
    }
  }
});

test("unconfirmed claims stay off the site", async () => {
  for (const path of PUBLIC_PATHS) {
    assert.doesNotMatch(await (await get(path)).text(), /certified pre-owned|provenance|wip(ed|ing)|\bgraded\b|condition grade|NIST|veteran|VOSB|SAM\.gov/i, path);
  }
});

test("approved claims and terms appear once switched on", () => {
  const c = structuredClone(config);
  c.claims.certifiedPreOwned = true;
  c.terms.quoteValidity = "TEST VALUE";
  const pages = buildPages(c);
  assert.match(pages["/"].body, /certified pre-owned/);
  assert.match(pages["/terms"].body, /TEST VALUE/);
});

test("valid quote and buyback requests are stored, then redirected", async () => {
  const { sqlite, DB } = d1();
  for (const [path, data, kind] of [["/quote", quote, "quote"], ["/buyback/request", buyback, "buyback"]]) {
    const res = await post(path, data, { DB });
    assert.equal(res.status, 303);
    const reference = new URL(res.headers.get("location"), origin).searchParams.get("ref");
    const row = sqlite.prepare("SELECT * FROM requests WHERE reference = ?").get(reference);
    assert.equal(row.kind, kind);
    assert.equal(JSON.parse(row.details).quantity, data.quantity);
    assert.equal((await get(res.headers.get("location"))).status, 200);
  }
});

test("invalid input is rejected, escaped and not stored", async () => {
  const { sqlite, DB } = d1();
  const res = await post("/quote", { ...quote, organization: '"><script>x</script>', email: "nope", quantity: "0", condition: "Bogus" }, { DB });
  const body = await res.text();
  assert.equal(res.status, 422);
  assert.ok(!body.includes("<script>x"));
  for (const f of ["email", "quantity", "condition"]) assert.ok(body.includes(`id="${f}-error"`), f);
  assert.equal((await post("/quote", { ...quote, needed_by: "2026-02-31" }, { DB })).status, 422);
  assert.equal((await post("/quote", { ...quote, devices: "phone 490154203237518" }, { DB })).status, 422);
  assert.equal((await post("/quote", { ...quote, company_url: "spam" }, { DB })).status, 422);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM requests").get().n, 0);
});

test("a request that cannot be saved is never reported as received", async () => {
  const res = await post("/quote", quote);
  assert.equal(res.status, 503);
  const body = await res.text();
  assert.match(body, /was not saved/);
  assert.match(body, /Test Org/);
});

test("cross-origin, oversized and wrong-type posts are refused", async () => {
  assert.equal((await post("/quote", quote, {}, { origin: "https://evil.test" })).status, 403);
  assert.equal((await post("/quote", quote, {}, {})).status, 403);
  assert.equal((await post("/quote", { ...quote, devices: "x".repeat(40000) })).status, 413);
  assert.equal((await post("/quote", quote, {}, { origin, "content-type": "text/plain" })).status, 415);
});

test("routing: 404, 405, trailing slash, HEAD and robots", async () => {
  assert.equal((await get("/nope")).status, 404);
  assert.equal((await get("/received")).status, 404);
  assert.equal((await get("/devices", {}, { method: "POST" })).status, 405);
  assert.equal((await get("/devices/")).headers.get("location"), "/devices");
  const head = await get("/", {}, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  assert.match(await (await get("/robots.txt")).text(), /Disallow: \//);
});
