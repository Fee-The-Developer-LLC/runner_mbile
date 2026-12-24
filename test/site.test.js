import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { PUBLIC_PATHS } from "../src/worker.js";
import config from "../site.config.json" with { type: "json" };
import { buildPages } from "../src/pages.js";
import { d1, origin, site } from "./helpers.js";

const { get, post } = site();
const PATH = "/buyback/request";
const buyback = { organization: "Test Org", contact_name: "Test Person", email: "test@example.test", devices: "25 x tablet", quantity: "25", condition: "Mixed", location: "Dallas, TX" };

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
      else assert.ok([...PUBLIC_PATHS, "/account"].includes(href), `${path} -> ${href}`);
    }
  }
});

test("unconfirmed claims stay off the site", async () => {
  for (const path of PUBLIC_PATHS) {
    assert.doesNotMatch(await (await get(path)).text(), /provenance|phonecheck|ADISA|IEEE|MSRP|35-point|NIST|certified (data|wip)|certificate of|veteran|VOSB|SAM\.gov/i, path);
  }
});

test("approved claims and terms appear once switched on", () => {
  const c = structuredClone(config);
  c.claims.provenanceChecked = true;
  c.terms.groups.Buying["Minimum order"] = "TEST VALUE";
  const pages = buildPages(c);
  assert.match(pages["/"].body, /provenance/i);
  assert.match(pages["/terms"].body, /TEST VALUE/);
  assert.match(pages["/terms"].body, /48 hours from the time we send it/);
});

test("a valid buyback request is stored, then redirected", async () => {
  const { sqlite, DB } = d1();
  const res = await post(PATH, buyback, { DB });
  assert.equal(res.status, 303);
  const reference = new URL(res.headers.get("location"), origin).searchParams.get("ref");
  const row = sqlite.prepare("SELECT * FROM requests WHERE reference = ?").get(reference);
  assert.equal(row.kind, "buyback");
  assert.equal(JSON.parse(row.details).quantity, "25");
  assert.equal((await get(res.headers.get("location"))).status, 200);
});

test("invalid input is rejected, escaped and not stored", async () => {
  const { sqlite, DB } = d1();
  const res = await post(PATH, { ...buyback, organization: '"><script>x</script>', email: "nope", quantity: "0", condition: "Bogus" }, { DB });
  const body = await res.text();
  assert.equal(res.status, 422);
  assert.ok(!body.includes("<script>x"));
  for (const f of ["email", "quantity", "condition"]) assert.ok(body.includes(`id="${f}-error"`), f);
  assert.equal((await post(PATH, { ...buyback, devices: "phone 490154203237518" }, { DB })).status, 422);
  assert.equal((await post(PATH, { ...buyback, company_url: "spam" }, { DB })).status, 422);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM requests").get().n, 0);
});

test("a request that cannot be saved is never reported as received", async () => {
  const res = await post(PATH, buyback);
  assert.equal(res.status, 503);
  const body = await res.text();
  assert.match(body, /was not saved/);
  assert.match(body, /Test Org/);
});

test("cross-origin, oversized and wrong-type posts are refused", async () => {
  assert.equal((await post(PATH, buyback, {}, { origin: "https://evil.test" })).status, 403);
  assert.equal((await post(PATH, buyback, {}, {})).status, 403);
  assert.equal((await post(PATH, { ...buyback, devices: "x".repeat(40000) })).status, 413);
  assert.equal((await post(PATH, buyback, {}, { origin, "content-type": "text/plain" })).status, 415);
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

test("confirmed claims show, and each can be switched off", () => {
  const on = buildPages(config);
  assert.match(on["/"].body, /certified pre-owned/);
  assert.match(on["/buyback"].body, /wiped before resale/);
  const c = structuredClone(config);
  c.claims.certifiedPreOwned = false;
  c.claims.dataWiping = false;
  for (const page of Object.values(buildPages(c))) assert.doesNotMatch(page.body + page.description, /certified pre-owned|wip(ed|ing)/i, page.path);
});
