import test from "node:test";
import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import { authenticate } from "../src/auth.js";
import worker from "../src/worker.js";
import { clerkEnv, d1, origin, site } from "./helpers.js";

const profile = { organization: "Alpha <Org>", contact_name: "Ann", email: "ann@example.test", buyer_type: "Business" };
const quote = { devices: "10 x phone", quantity: "10", condition: "New" };

test("signed-out visitors cannot reach accounts or send quotes", async () => {
  const { get, post } = site();
  const { sqlite, DB } = d1();
  assert.equal((await get("/account", { DB })).headers.get("location"), "/sign-in");
  assert.equal((await get("/account/setup", { DB })).headers.get("location"), "/sign-in");
  assert.match(await (await get("/quote", { DB })).text(), /href="\/sign-up"/);
  const res = await post("/quote", quote, { DB });
  assert.equal(res.status, 401);
  assert.match(await res.text(), /10 x phone/);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM requests").get().n, 0);
});

test("a business sets up its company, requests a quote and sees it", async () => {
  const { get, post } = site("user_a");
  const { sqlite, DB } = d1();
  for (const path of ["/account", "/quote"]) assert.equal((await get(path, { DB })).headers.get("location"), "/account/setup");
  assert.equal((await post("/account/setup", { ...profile, buyer_type: "Person" }, { DB })).status, 422);
  assert.equal((await post("/account/setup", profile, { DB })).headers.get("location"), "/account");
  assert.equal((await post("/quote", { ...quote, quantity: "9" }, { DB })).status, 422, "below the 10-unit minimum");
  assert.equal((await post("/quote", { ...quote, needed_by: "2026-02-31" }, { DB })).status, 422);
  const sent = await post("/quote", quote, { DB });
  assert.equal(sent.status, 303);
  const body = await (await get(sent.headers.get("location"), { DB })).text();
  assert.match(body, /was received/);
  assert.match(body, /Alpha &lt;Org&gt;/);
  assert.match(body, /10 x phone/);
  const row = sqlite.prepare("SELECT * FROM requests").get();
  assert.equal(row.user_id, "user_a");
  assert.equal(row.organization, profile.organization);
  assert.equal(JSON.parse(row.details).buyer_type, "Business");
});

test("one business never sees another's requests", async () => {
  const { DB } = d1();
  const a = site("user_a");
  const b = site("user_b");
  await a.post("/account/setup", profile, { DB });
  const location = (await a.post("/quote", quote, { DB })).headers.get("location");
  await b.post("/account/setup", { ...profile, organization: "Beta" }, { DB });
  const body = await (await b.get(location, { DB })).text();
  assert.doesNotMatch(body, /10 x phone|was received|Alpha/);
});

test("account forms refuse cross-origin posts and report failed saves", async () => {
  const { post, get } = site("user_a");
  const { DB } = d1();
  assert.equal((await post("/account/setup", profile, { DB }, { origin: "https://evil.test" })).status, 403);
  assert.equal((await post("/quote", quote)).status, 503);
  assert.equal((await get("/account")).status, 503);
});

test("without Clerk keys, account pages say so instead of opening", async () => {
  for (const path of ["/account", "/quote", "/sign-in", "/sign-up"]) {
    assert.equal((await worker.fetch(new Request(origin + path), {})).status, 503, path);
  }
});

test("sign-in pages load Clerk under a matching policy, and other pages do not", async () => {
  const { get } = site();
  const res = await get("/sign-up");
  assert.match(res.headers.get("content-security-policy"), /script-src 'self' https:\/\/clerk\.example\.test/);
  const body = await res.text();
  assert.match(body, /clerk\.browser\.js/);
  assert.ok(!body.includes(clerkEnv.CLERK_SECRET_KEY));
  const home = await get("/");
  assert.doesNotMatch(home.headers.get("content-security-policy"), /script-src/);
  assert.doesNotMatch(await home.text(), /clerk\.browser\.js/);
});

test("sessions are verified: valid passes; forged, expired and wrong-site tokens fail", async () => {
  const domain = "example.test";
  const real = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const fake = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const env = {
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_" + btoa("clerk.example.test$"),
    CLERK_SECRET_KEY: "test-only",
    CLERK_JWT_KEY: real.publicKey.export({ type: "spki", format: "pem" }),
  };
  const now = Math.floor(Date.now() / 1000);
  const b64 = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const attempt = (claims = {}, key = real.privateKey) => {
    const data = `${b64({ alg: "RS256", typ: "JWT", kid: "ins_test", cat: "cl_B7d4PD111AAA" })}.${b64({ iss: "https://clerk.example.test", sub: "user_a", sid: "sess_a", azp: origin, iat: now - 5, nbf: now - 10, exp: now + 60, ...claims })}`;
    const token = `${data}.${createSign("RSA-SHA256").update(data).sign(key, "base64url")}`;
    return authenticate(new Request(origin + "/account", { headers: { cookie: `__session=${token}; __client_uat=${now - 100}`, accept: "text/html" } }), env, domain);
  };
  const ok = await attempt();
  assert.equal(ok.state, "signed-in");
  assert.equal(ok.userId, "user_a");
  assert.notEqual((await attempt({}, fake.privateKey)).state, "signed-in");
  assert.notEqual((await attempt({ azp: "https://evil.test" })).state, "signed-in");
  assert.equal((await attempt({ iat: now - 200, nbf: now - 200, exp: now - 100 })).state, "redirect");
});
