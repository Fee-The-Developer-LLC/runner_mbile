import test from "node:test";
import assert from "node:assert/strict";
import { d1, site } from "./helpers.js";

const profile = { organization: "Alpha", contact_name: "Ann", email: "ann@example.test", buyer_type: "Business" };
const quote = { amount: "$1,250.50", included: "10 x phone <b>", version: "1" };

async function setup() {
  const { sqlite, DB } = d1();
  const env = { DB, STAFF_USER_ID: "user_fee" };
  const buyer = site("user_a");
  await buyer.post("/account/setup", profile, env);
  const reference = new URL((await buyer.post("/quote", { devices: "10 x phone", quantity: "10", condition: "New" }, env)).headers.get("location"), "https://x.test").searchParams.get("sent");
  return { sqlite, env, buyer, staff: site("user_fee"), reference, path: `/admin/requests/${reference}` };
}

test("only the configured staff user can open or post to admin", async () => {
  const { sqlite, env, buyer, staff, path } = await setup();
  assert.equal((await staff.get("/admin", env)).status, 200);
  for (const p of ["/admin", path]) {
    assert.equal((await buyer.get(p, env)).status, 404);
    assert.match((await site().get(p, env)).headers.get("location"), /^\/sign-in/);
    assert.equal((await staff.get(p, { DB: env.DB })).status, 404, "closed when STAFF_USER_ID is unset");
  }
  assert.equal((await buyer.post(path + "/quote", { ...quote, intent: "send" }, env)).status, 404);
  assert.equal((await buyer.post(path + "/status", { status: "closed" }, env)).status, 404);
  assert.equal((await staff.post(path + "/quote", { ...quote, intent: "send" }, env, { origin: "https://evil.test" })).status, 403);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM quotes").get().n, 0);
});

test("a draft stays private; approving sends it to that buyer only", async () => {
  const { sqlite, env, buyer, staff, path } = await setup();
  assert.equal((await staff.post(path + "/quote", { ...quote, intent: "draft" }, env)).status, 303);
  assert.doesNotMatch(await (await buyer.get("/account", env)).text(), /Your quote|1,250\.50/);
  assert.match(await (await staff.get(path, env)).text(), /value="1250\.50"/);

  assert.equal((await staff.post(path + "/quote", { ...quote, intent: "send" }, env)).status, 303);
  const body = await (await buyer.get("/account", env)).text();
  assert.match(body, /Your quote: \$1,250\.50/);
  assert.match(body, /10 x phone &lt;b&gt;/);
  assert.match(body, /Quoted/);
  const row = sqlite.prepare("SELECT * FROM quotes").get();
  assert.equal(row.amount_cents, 125050);
  assert.equal(row.approved_by, "user_fee");

  const other = site("user_b");
  await other.post("/account/setup", profile, env);
  assert.doesNotMatch(await (await other.get("/account", env)).text(), /1,250\.50/);
});

test("sending twice does not duplicate, and a revision keeps the sent version", async () => {
  const { sqlite, env, buyer, staff, path } = await setup();
  await staff.post(path + "/quote", { ...quote, intent: "send" }, env);
  assert.equal((await staff.post(path + "/quote", { ...quote, intent: "send" }, env)).status, 409);
  await staff.post(path + "/quote", { ...quote, amount: "900", version: "2", intent: "draft" }, env);
  assert.match(await (await buyer.get("/account", env)).text(), /\$1,250\.50/);
  await staff.post(path + "/quote", { ...quote, amount: "900", version: "2", intent: "send" }, env);
  assert.match(await (await buyer.get("/account", env)).text(), /\$900\.00/);
  assert.deepEqual(sqlite.prepare("SELECT amount_cents FROM quotes ORDER BY version").all().map((r) => r.amount_cents), [125050, 90000]);
});

test("bad amounts and unknown statuses are rejected", async () => {
  const { sqlite, env, staff, path } = await setup();
  for (const bad of [{ amount: "0" }, { amount: "12,50" }, { amount: "-5" }, { amount: "1.999" }, { included: "" }, { intent: "other" }]) {
    assert.equal((await staff.post(path + "/quote", { ...quote, intent: "send", ...bad }, env)).status, 422, JSON.stringify(bad));
  }
  assert.equal((await staff.post(path + "/status", { status: "quoted" }, env)).status, 422);
  assert.equal((await staff.post(path + "/status", { status: "closed" }, env)).status, 303);
  assert.equal(sqlite.prepare("SELECT status FROM requests").get().status, "closed");
  assert.equal(sqlite.prepare("SELECT count(*) n FROM quotes").get().n, 0);
});

test("buyback requests show in admin without a quote form", async () => {
  const { sqlite, env, staff } = await setup();
  await site().post("/buyback/request", { organization: "Org", contact_name: "B", email: "b@example.test", devices: "x", quantity: "15", condition: "Mixed", location: "Dallas, TX" }, env);
  const { reference } = sqlite.prepare("SELECT reference FROM requests WHERE kind = 'buyback'").get();
  assert.match(await (await staff.get("/admin", env)).text(), new RegExp(reference));
  assert.doesNotMatch(await (await staff.get(`/admin/requests/${reference}`, env)).text(), /Approve and send/);
  assert.equal((await staff.post(`/admin/requests/${reference}/quote`, { ...quote, intent: "send" }, env)).status, 404);
});

test("a quote expires 48 hours after sending, and can be sent again", async () => {
  const { sqlite, env, buyer, staff, path } = await setup();
  await staff.post(path + "/quote", { ...quote, intent: "send" }, env);
  const { sent_at, expires_at } = sqlite.prepare("SELECT * FROM quotes").get();
  assert.equal(Date.parse(expires_at) - Date.parse(sent_at), 48 * 3600000);

  const setExpiry = (offset) => sqlite.prepare("UPDATE quotes SET expires_at = ? WHERE version = 1").run(new Date(Date.now() + offset).toISOString());
  setExpiry(60000);
  assert.match(await (await buyer.get("/account", env)).text(), /1,250\.50/);
  setExpiry(-1);
  const body = await (await buyer.get("/account", env)).text();
  assert.match(body, /This quote has expired/);
  assert.doesNotMatch(body, /1,250\.50|phone &lt;b&gt;/);

  assert.match(await (await staff.get(path, env)).text(), /value="1250\.50"/);
  assert.equal((await staff.post(path + "/quote", { ...quote, version: "2", intent: "send" }, env)).status, 303);
  assert.match(await (await buyer.get("/account", env)).text(), /1,250\.50/);
});
