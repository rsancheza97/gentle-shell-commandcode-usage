import { fetchUsage, PROVIDERS, type Provider, type Fetch } from "./quota.ts";

export const EVENT = "gentle-pi:usage-source/v1";
export const SCHEMA = "gentle-pi.usage-source/v1";

// Structural subset of Pi's host API: no runtime dependency or conflicting provider.
interface ExtensionHost {
  events: { emit(name: string, payload: unknown): void };
  on(event: "session_start", handler: () => void): void;
}

export default function extension(pi: ExtensionHost, env = process.env): void {
  const register = () => {
    for (const provider of PROVIDERS) {
      pi.events.emit(EVENT, {
        schema: SCHEMA,
        provider,
        pendingNote: "Command Code plan quota · API key required",
        fetch: (apiKey: string | undefined, fetchFn: Fetch, now: number) =>
          fetchUsage(provider as Provider, apiKey, fetchFn, now, env),
      });
    }
  };
  // Session-start registration works regardless of extension initialization order.
  pi.on("session_start", register);
}
