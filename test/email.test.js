import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import config from "../site.config.json" with { type: "json" };
import { d1, site } from "./helpers.js";

const profile = { organization: "Alpha", contact_name: "Ann", email: "ann@example.test", buyer_type: "Business" };
const request = { devices: "10 x phone", quantity: "10", condition: "New" };
const quote = { amount: "1250.50", included: "10 x phone", version: "1" };
const refOf = (res, key) => new URL(res.headers.get("location"), "https://x.test").searchParams.get(key);

function setup(send) {
  const sent = [];
  const EMAIL = { send: send || (async (m) => (sent.push(m), { messageId: "1" })) };
  return { sent, env: { DB: d1().DB, EMAIL, STAFF_USER_ID: "user_fee" }, buyer: site("user_a"), staff: site("user_fee") };
}

test("quote and buyback requests alert the company, once each", async () => {
  const { sent, env, buyer } = setup();
  await buyer.post("/account/setup", { ...profile, organization: "Alpha\r\nBcc: x@evil.test" }, env);
  await buyer.post("/quote", { ...request, quantity: "0" }, env);
  assert.equal(sent.length, 0);
  const reference = refOf(await buyer.post("/quote", request, env), "sent");
  await site().post("/buyback/request", { ...profile, ...request, condition: "Mixed", location: "Dallas, TX" }, env);
  assert.deepEqual(sent.map((m) => m.to), ["contact@runnermobilex.com", "contact@runnermobilex.com"]);
  assert.ok(sent[0].text.includes(`/admin/requests/${reference}`));
  assert.doesNotMatch(sent[0].subject, /[\r\n]/);
  assert.match(sent[1].subject, /buyback/);
});

test("the buyer is emailed only when a quote is sent, without the price", async () => {
  const { sent, env, buyer, staff } = setup();
  await buyer.post("/account/setup", profile, env);
  const reference = refOf(await buyer.post("/quote", request, env), "sent");
  const path = `/admin/requests/${reference}/quote`;
  sent.length = 0;
  await staff.post(path, { ...quote, intent: "draft" }, env);
  assert.equal(sent.length, 0);
  assert.equal(refOf(await staff.post(path, { ...quote, intent: "send" }, env), "done"), "sent");
  await staff.post(path, { ...quote, intent: "send" }, env);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, profile.email);
  assert.match(sent[0].text, /good until .* Central time/);
  assert.doesNotMatch(sent[0].text + sent[0].subject, /1,?250/);
});

test("a mail failure never loses a request or quote, and staff are told", async () => {
  const { env, buyer, staff } = setup(async () => { throw Object.assign(new Error("ann@example.test"), { code: "E_DELIVERY_FAILED" }); });
  const logs = [];
  const original = console.error;
  console.error = (line) => logs.push(line);
  try {
    await buyer.post("/account/setup", profile, env);
    const reference = refOf(await buyer.post("/quote", request, env), "sent");
    assert.match(await (await buyer.get("/account", env)).text(), new RegExp(reference));
    const res = await staff.post(`/admin/requests/${reference}/quote`, { ...quote, intent: "send" }, env);
    assert.match(await (await staff.get(res.headers.get("location"), env)).text(), /email did not go out/);
    assert.match(await (await buyer.get("/account", env)).text(), /Your quote/);
  } finally {
    console.error = original;
  }
  assert.ok(logs.some((l) => l.includes("E_DELIVERY_FAILED")));
  assert.ok(logs.every((l) => !l.includes("ann@example.test")));
});

test("the sender matches the address allowed in wrangler.jsonc", () => {
  assert.ok(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").includes(`"allowed_sender_addresses": ["${config.email.from}"]`));
});
