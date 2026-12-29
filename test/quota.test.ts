import assert from "node:assert/strict";
import { test } from "node:test";
import { BILLING_ORIGIN, fetchUsage, parsePlan, parseResetAt, parseWindows, resolveApiKey } from "../src/quota.ts";
import extension, { EVENT, SCHEMA } from "../src/index.ts";

const key = "test-token-not-real";
const now = 1_800_000_000_000;
const credits = { windowLimits: { fiveHour: { used: 3, cap: 14, resetAt: 1_800_001_000 }, weekly: { used: 7, cap: 35, resetAt: "2027-01-15T00:00:00Z" } } };
const subscription = { data: { planId: "individual-goat" } };
const mockFetch = (credit: unknown = credits, plan: unknown = subscription): typeof fetch =>
  async (url) => Response.json(String(url).endsWith("/credits") ? credit : plan);

test("two rolling windows, percentages, and durations", () => {
  const w = parseWindows(credits)!;
  assert.equal(w.length, 2);
  assert.equal(w[0].usedPercent, 3 / 14 * 100);
  assert.equal(w[0].windowSeconds, 18000);
  assert.equal(w[1].usedPercent, 20);
  assert.equal(w[1].windowSeconds, 604800);
});
test("resets normalize seconds, milliseconds, ISO, invalid and missing", () => {
  assert.equal(parseResetAt(1800001000), 1800001000000);
  assert.equal(parseResetAt("1800001000000"), 1800001000000);
  assert.equal(parseResetAt("2027-01-15T00:00:00Z"), Date.parse("2027-01-15T00:00:00Z"));
  for (const x of [null, 0, -1, "", "garbage", Infinity, {}]) assert.equal(parseResetAt(x), null);
});
test("zero use is real; missing window is not fabricated", () => {
  assert.deepEqual(parseWindows({ windowLimits: { fiveHour: { used: 0, cap: 14 } } }), [
    { label: "5h", usedPercent: 0, windowSeconds: 18000, resetAt: null },
  ]);
});
test("missing, malformed and zero cap don't produce false readings", () => {
  for (const x of [{}, null, { windowLimits: {} }, { windowLimits: { fiveHour: { cap: 14 } } },
    { windowLimits: { weekly: { used: 1, cap: 0 } } }, { windowLimits: { weekly: { used: -1, cap: 2 } } },
    { windowLimits: { weekly: { used: 0, cap: 0 } } }]) assert.equal(parseWindows(x), undefined);
});
test("malformed reported secondary window invalidates partial snapshot", () => {
  assert.equal(parseWindows({ windowLimits: { ...credits.windowLimits, weekly: { used: "7", cap: 35 } } }), undefined);
});
test("over-cap percentage is accurate and not clamped", () => {
  assert.equal(parseWindows({ windowLimits: { fiveHour: { used: 15, cap: 10 } } })![0].usedPercent, 150);
});
test("credentials: prefer host key, explicitly configured fallback, refuse placeholders", () => {
  assert.equal(resolveApiKey(key, { CMD_API_KEY: "other-key-test" }), key);
  assert.equal(resolveApiKey("not-used", { CMD_API_KEY: key }), key);
  assert.equal(resolveApiKey("COMMAND_CODE_API_KEY", {}), undefined);
  assert.equal(resolveApiKey("$COMMAND_CODE_API_KEY", {}), undefined);
  assert.equal(resolveApiKey("bad\nheader", {}), undefined);
});
test("reject arbitrary plan metadata", () => {
  assert.equal(parsePlan(subscription), "individual-goat");
  assert.equal(parsePlan({ data: { planId: "secret\nvalue" } }), undefined);
});
test("no credentials means no network", async () => {
  const fail: typeof fetch = async () => { assert.fail("unexpected fetch"); };
  assert.equal(await fetchUsage("commandcode", "not-used", fail, now, {}), undefined);
});
test("only read-only requests, fixed origin, no redirects or cache", async () => {
  const urls: string[] = [];
  const f: typeof fetch = async (url, options) => {
    urls.push(String(url));
    assert.equal(options?.method, "GET");
    assert.equal(options?.redirect, "error");
    assert.equal(options?.cache, "no-store");
    assert.equal(new Headers(options?.headers).get("authorization"), "Bearer " + key);
    return mockFetch()(url, options);
  };
  const u = await fetchUsage("command-code", key, f, now, {});
  assert.equal(u?.provider, "command-code");
  assert.equal(u?.plan, "individual-goat");
  assert.equal(u?.fetchedAt, now);
  assert.deepEqual(urls.sort(), [BILLING_ORIGIN + "/alpha/billing/credits", BILLING_ORIGIN + "/alpha/billing/subscriptions"]);
  assert.ok(!JSON.stringify(u).includes(key));
});
test("network, non-2xx, and malformed response fail closed", async () => {
  for (const f of [async () => { throw new Error(key); }, async () => new Response("", { status: 403 }), async () => new Response("invalid")]) {
    assert.equal(await fetchUsage("commandcode", key, f, now, {}), undefined);
  }
});
test("optional plan lookup failure does not fake or discard quota", async () => {
  const f: typeof fetch = async (url) => String(url).endsWith("/credits") ? Response.json(credits) : new Response("", { status: 503 });
  const u = await fetchUsage("commandcode", key, f, now, {});
  assert.equal(u?.plan, undefined);
  assert.equal(u?.limits[0].windows.length, 2);
});
test("Go plan is not supported", async () => {
  assert.equal(await fetchUsage("commandcode", key, mockFetch(credits, { data: { planId: "individual-go" } }), now, {}), undefined);
});
test("register both exact provider IDs at session start; repeat safely", async () => {
  const seen = new Map<string, any>();
  let start: () => void = () => assert.fail("no handler");
  extension({ events: { emit(name, payload: any) { assert.equal(name, EVENT); assert.equal(payload.schema, SCHEMA); seen.set(payload.provider, payload); } },
    on(event, handler) { assert.equal(event, "session_start"); start = handler; } }, { COMMAND_CODE_API_KEY: key });
  start(); start();
  assert.deepEqual([...seen.keys()], ["commandcode", "command-code"]);
  for (const [provider, source] of seen) {
    const result = await source.fetch("not-used", mockFetch(), now);
    assert.equal(result.provider, provider);
    assert.equal(result.limits[0].windows.length, 2);
  }
});
