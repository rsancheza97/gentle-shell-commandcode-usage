# Gentle Shell Command Code Usage

[Español](README.es.md)

An independent, read-only extension that supplies Command Code's 5-hour and weekly included-credit quotas to **Gentle Shell's native usage system**. No custom footer, no patched Shell, no replacement provider, and no inference calls.

## Install

Requirements: Gentle Shell 5.6.1 (contract checked against that release), Node.js 22.19+, an existing Command Code provider and an authorized Command Code API key for a plan with API access (GOAT or higher).

```sh
gentle-shell install git:github.com/rsancheza97/gentle-shell-commandcode-usage
```

Restart Gentle Shell or restart the GPUI backend session. Select a Command Code model and open `/gentle:usage`; press `r` to refresh. In GPUI, look for the plan-limits popover near the model/effort picker and the Usage & stats screen. The UI is drawn by Gentle Shell/GPUI, not this extension.

This extension does not install models. You can use the [official provider](https://github.com/CommandCodeAI/pi-commandcode-provider) (`command-code`) or a compatible existing provider with ID `commandcode`. The CLI bridge uses the latter ID and a dummy API key, so it requires a separate authorized API key for this extension.

## Credentials

Use the API key already resolved by the selected Pi provider. If it is missing or a placeholder, the extension accepts `COMMAND_CODE_API_KEY`, `CMD_API_KEY`, or `COMMANDCODE_API_KEY` in the **backend process environment**, in that order. Set just one. Use your existing secret manager to inject the variable; never put your key in a repository, screenshot, or issue. If GPUI runs against a remote backend, configure the environment there.

The Go plan is CLI-only and is not supported by this extension. No subscription restrictions are bypassed.

## What is shown

- Actual percentage consumed in each of the 5-hour and weekly windows, including genuine zero usage.
- Reset timestamps when the service supplies them.
- The plan identifier when available.

No monthly percentage is invented: the billing response may omit a reliable monthly denominator. No remaining-credit balance, cookies, account names or API keys are included in the usage snapshot. If there is no valid reading, the extension returns no new snapshot rather than showing a misleading zero.

## Architecture

```text
Command Code billing endpoints (read only)
  -> parse and normalize windows
  -> gentle-pi:usage-source/v1 (commandcode / command-code)
  -> Gentle Shell UsageStore
  -> /gentle:usage and GPUI desktop usage RPC
```

Shell owns the refresh schedule (five minutes, plus explicit refreshes) and supplies its time-bounded fetch. Requests are fixed-origin HTTPS GETs to the credits and subscriptions endpoints with redirects disabled. The dependency-free runtime does not read local credential files, access browser sessions, install providers, or execute shell commands.

The billing endpoints are used by existing community usage integrations but are not documented as a stable public API. A change or authorization failure can stop readings. This is not an official Command Code or Gentleman Programming product.

**Cooldown note:** Gentle Shell 5.6.1 interprets a window at or above 100% as exhausted for model fallback routing. Command Code may still allow extra paid credits beyond included-credit windows. This extension preserves real percentages and cannot change Shell's fallback policy. If you depend on extra credits, be aware of that native behavior.

## Development

```sh
npm ci --ignore-scripts
npm run check
npm pack --dry-run --ignore-scripts
```

Unit tests use synthetic fixtures, not customer credentials. The source registration and snapshot shapes are checked against the published 5.6.1 contract; a real authenticated account and live GPUI visual test are still needed before declaring production compatibility. See [SECURITY.md](SECURITY.md) for reporting.

## References

- [Gentle Shell source and usage contract](https://github.com/Gentleman-Programming/gentle-shell)
- [GPUI usage features](https://github.com/Gentleman-Programming/gentle-shell-gpui/blob/main/docs/features.md)
- [Command Code usage limits](https://commandcode.ai/docs/resources/usage-limits)
- [Community Command Code provider](https://www.npmjs.com/package/pi-commandcode-provider) — public reference for billing response shape
- [MiniMax usage extension](https://github.com/DonatoSilva/gentle-shell-minimax-usage) — example of a native usage source

MIT · Community project.
