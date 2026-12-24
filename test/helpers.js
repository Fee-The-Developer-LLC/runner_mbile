import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createWorker } from "../src/worker.js";

export const origin = "https://example.test";
export const clerkEnv = { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_" + btoa("clerk.example.test$"), CLERK_SECRET_KEY: "test-only" };

export function d1() {
  const sqlite = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const file of readdirSync(dir).sort()) sqlite.exec(readFileSync(new URL(file, dir), "utf8"));
  const DB = {
    prepare: (sql) => ({
      bind: (...args) => ({
        run: async () => sqlite.prepare(sql).run(...args),
        all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
        first: async () => sqlite.prepare(sql).get(...args) ?? null,
      }),
    }),
  };
  return { sqlite, DB };
}

export function site(userId) {
  const worker = createWorker(async () => (userId ? { state: "signed-in", userId } : { state: "signed-out" }));
  const get = (path, env = {}, init) => worker.fetch(new Request(origin + path, init), { ...clerkEnv, ...env });
  const post = (path, data, env = {}, headers = { origin }) =>
    get(path, env, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(data).toString() });
  return { get, post };
}
