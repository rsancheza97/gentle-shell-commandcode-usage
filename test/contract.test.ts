import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { stripTypeScriptTypes } from "node:module";
import register, { EVENT } from "../src/index.ts";

const upstream = process.env.GENTLE_CONTRACT_DIR;
const between = (source: string, start: string, end: string) => {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, "upstream contract changed; inspect the source");
  return source.slice(from, to);
};

test("published Gentle Shell parses both registrations and projects real desktop wire snapshots", { skip: !upstream }, async () => {
  // Execute the upstream pure functions directly from the official npm tarball.
  // No application startup, credentials, or external network requests.
  const shell = readFileSync(join(upstream!, "lib/shell-usage.ts"), "utf8");
  const desktop = readFileSync(join(upstream!, "lib/desktop-rpc-usage.ts"), "utf8");
  const code = [
    between(shell, "export const USAGE_SOURCE_EVENT", "// One source per provider"),
    between(shell, "function isFiniteNumber", "export function windowLabel"),
    between(desktop, "export function projectUsageEntry", "\n/**"),
  ].join("\n");
  const js = stripTypeScriptTypes(code);
  const contract = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
  const registered: any[] = [];
  register({
    events: { emit(event, value) { assert.equal(event, EVENT); registered.push(contract.parseUsageSource(value)); } },
    on(_event, callback) { callback(); },
  }, { CMD_API_KEY: "fixture-token" });
  assert.equal(registered.length, 2);
  const fetchFixture: typeof fetch = async (url) => Response.json(String(url).endsWith("/credits")
    ? { windowLimits: { fiveHour: { used: 2, cap: 10 }, weekly: { used: 1, cap: 10 } } }
    : { data: { planId: "individual-goat" } });
  for (const source of registered) {
    assert.ok(source);
    const result = await source.fetch(undefined, fetchFixture, 1800000000000);
    const parsed = contract.parseProviderUsage(result, source.provider);
    assert.ok(parsed);
    const wire = contract.projectUsageEntry(source.provider, "ok", parsed);
    assert.equal(wire.provider, source.provider);
    assert.equal(wire.status, "ok");
    assert.deepEqual(wire.limits[0].windows.map((w: { usedPercent: number }) => w.usedPercent), [20, 10]);
  }
});
