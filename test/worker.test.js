import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";
import config from "../site.config.json" with { type: "json" };

const call = (path, env = {}) => worker.fetch(new Request("https://example.test" + path), env);

test("health endpoint reports template and version", async () => {
  const res = await call("/api/health");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.template, config.template);
});

test("config endpoint returns public config only", async () => {
  const body = await (await call("/api/config")).json();
  assert.equal(body.brand, config.public.brand);
  assert.equal(body.integrations, undefined);
});

test("unknown api route is 404", async () => {
  assert.equal((await call("/api/nope")).status, 404);
});

test("non-api routes fall through to static assets", async () => {
  const env = { ASSETS: { fetch: async () => new Response("asset", { status: 200 }) } };
  const res = await call("/styles.css", env);
  assert.equal(await res.text(), "asset");
});

test("site config has no secret-looking values", () => {
  const text = JSON.stringify(config);
  assert.ok(!/sk_(live|test)_|whsec_|eyJ[A-Za-z0-9]/.test(text));
});
