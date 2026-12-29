# Security

Report vulnerabilities privately to the repository maintainer using GitHub's
private vulnerability reporting, if enabled. Do not include API keys, session
cookies, raw billing responses or personal account details in public issues.

The extension performs read-only HTTPS requests against api.commandcode.ai.
It rejects redirects and never writes, logs or collects credentials. It does
not read CLI credential files or browser cookies, modify configuration, invoke
inference, or install a provider. Its upstream billing endpoints are not a
documented stable public API and may change. Use only an authorized API key.
