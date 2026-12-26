# Security Policy

## Intended Use
ProxLab Studio is an open-source GUI wrapper for authorized RFID/NFC hardware research, testing, and educational use with Proxmark3 devices.

## Reporting a Vulnerability
If you discover a security issue in ProxLab Studio itself (for example: command injection through unsanitized UI fields passed to `proxmark3.exe`, unsafe IPC exposure in `preload.ts`, or path traversal in the Card Vault), please report it responsibly:

1. Use GitHub's **Private Vulnerability Reporting** (Security Advisories) on this repository if enabled, or contact the repository maintainer directly.
2. Include a clear description of the issue, reproduction steps, and potential impact.
3. Please do not open a public issue with exploit details before a fix is available.

For vulnerabilities in the Proxmark3 / Iceman client or firmware itself, please report them upstream to [RfidResearchGroup/proxmark3](https://github.com/RfidResearchGroup/proxmark3).
