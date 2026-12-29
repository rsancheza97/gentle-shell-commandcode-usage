/** Read-only adapter: no inference, login, filesystem credentials, or UI. */
export const PROVIDERS = ["commandcode", "command-code"] as const;
export type Provider = typeof PROVIDERS[number];
export const BILLING_ORIGIN = "https://api.commandcode.ai";
export type Fetch = typeof fetch;

export interface UsageWindow {
  label: string;
  usedPercent: number;
  windowSeconds: number;
  resetAt: number | null;
}
export interface ProviderUsage {
  provider: Provider;
  plan?: string;
  fetchedAt: number;
  limits: { name: string; limitReached: boolean; windows: UsageWindow[] }[];
}

type Env = Record<string, string | undefined>;
type RecordValue = Record<string, unknown>;
const record = (x: unknown): x is RecordValue =>
  x !== null && typeof x === "object" && !Array.isArray(x);
const nonnegative = (x: unknown): x is number =>
  typeof x === "number" && Number.isFinite(x) && x >= 0;

/** Never send a bridge placeholder, unresolved environment name, or invalid header. */
export function resolveApiKey(hostKey: string | undefined, env: Env): string | undefined {
  for (const input of [hostKey, env.COMMAND_CODE_API_KEY, env.CMD_API_KEY, env.COMMANDCODE_API_KEY]) {
    if (typeof input !== "string") continue;
    const key = input.trim();
    if (key.length < 9 || /\s/.test(key) ||
        /^(?:not-used|placeholder|none|undefined|null)$/i.test(key) ||
        /^\$?\{?(?:COMMAND_CODE_API_KEY|CMD_API_KEY|COMMANDCODE_API_KEY)\}?$/.test(key)) continue;
    return key;
  }
}

export function parseResetAt(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const s = typeof value === "string" ? value.trim() : "";
  if (typeof value === "string" && !s) return null;
  const stamp = typeof value === "number" ? value : /^\d+(?:\.\d+)?$/.test(s) ? Number(s) : Date.parse(s);
  if (!Number.isFinite(stamp) || stamp <= 0) return null;
  const millis = stamp < 1e12 ? stamp * 1000 : stamp;
  return Number.isSafeInteger(Math.round(millis)) && millis <= 8.64e15 ? Math.round(millis) : null;
}

/** Missing windows are omitted; malformed reported windows fail the snapshot. */
export function parseWindows(payload: unknown): UsageWindow[] | undefined {
  if (!record(payload) || !record(payload.windowLimits)) return undefined;
  const windows: UsageWindow[] = [];
  for (const [field, label, seconds] of [
    ["fiveHour", "5h", 18_000], ["weekly", "week", 604_800],
  ] as const) {
    const raw = payload.windowLimits[field];
    if (raw === undefined || raw === null) continue;
    if (!record(raw) || !nonnegative(raw.used) || !nonnegative(raw.cap)) return undefined;
    if (raw.cap === 0 && raw.used === 0) continue;
    if (raw.cap <= 0) return undefined;
    const usedPercent = raw.used / raw.cap * 100;
    if (!Number.isFinite(usedPercent)) return undefined;
    windows.push({ label, usedPercent, windowSeconds: seconds, resetAt: parseResetAt(raw.resetAt) });
  }
  return windows.length ? windows : undefined;
}

export function parsePlan(payload: unknown): string | undefined {
  if (!record(payload) || !record(payload.data)) return undefined;
  const plan = payload.data.planId;
  // Plan IDs are short public identifiers, never arbitrary response content.
  return typeof plan === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(plan) ? plan : undefined;
}

async function getJson(path: "/alpha/billing/credits" | "/alpha/billing/subscriptions", apiKey: string, fetchFn: Fetch): Promise<unknown> {
  try {
    const response = await fetchFn(BILLING_ORIGIN + path, {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      headers: { Accept: "application/json", Authorization: "Bearer " + apiKey },
    });
    return response.ok ? await response.json() : undefined;
  } catch {
    return undefined;
  }
}

export async function fetchUsage(provider: Provider, key: string | undefined, fetchFn: Fetch, now: number, env: Env): Promise<ProviderUsage | undefined> {
  const apiKey = resolveApiKey(key, env);
  if (!apiKey || !Number.isFinite(now)) return undefined;
  // Parallel read-only requests; Gentle Shell supplies the bounded/abortable fetch.
  const [credits, subscription] = await Promise.all([
    getJson("/alpha/billing/credits", apiKey, fetchFn),
    getJson("/alpha/billing/subscriptions", apiKey, fetchFn),
  ]);
  const windows = parseWindows(credits);
  if (!windows) return undefined;
  const plan = parsePlan(subscription);
  // Go credentials are restricted to the official CLI. Do not advertise support.
  if (plan && /^(?:individual[-_])?go$/i.test(plan)) return undefined;
  return {
    provider, fetchedAt: now, ...(plan ? { plan } : {}),
    // The endpoint reports included-credit windows, not an explicit inference block.
    // Shell may still apply its own cooldown when a percentage reaches 100%.
    limits: [{ name: "commandcode", limitReached: false, windows }],
  };
}
