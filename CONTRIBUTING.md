# Contributing to ProxLab Studio

Thank you for your interest in contributing to **ProxLab Studio**!

## Transparency About AI Usage
As noted in our [README](README.md#ai-development-disclaimer), this repository was originally built with **heavy AI assistance**. Because of that, human code review, real-hardware testing across different Proxmark3 revisions and Iceman firmware versions, and parser hardening are especially valuable.

- **AI-assisted PRs are welcome**, provided you **disclose AI usage** in your pull request description and have personally reviewed and tested the changes.
- Please do **not** submit untested speculative changes to destructive hardware paths (T55xx writes/wipes, Magic Card Block 0 writes, or `.elf` flashing).

## Development Setup
1. Fork and clone the repository.
2. Install dependencies with `npm install`.
3. Populate `pm3-runtime/` using `.\scripts\bundle-runtime.ps1 -ProxSpacePath "C:\ProxSpace\ProxSpace"`.
4. Run `npm run dev` to launch Vite + Electron with hot reload.
5. Before opening a PR, ensure both checks pass:
   ```powershell
   npx tsc --noEmit
   npm run build
   ```

## High-Impact Areas to Help
- Testing & expanding output parsers in `electron/pm3/parsers.ts` across newer Iceman builds
- Adding dedicated visual decoders for additional LF/HF protocols (DESFire file trees, NDEF records, iCLASS legacy/SE, Hitag)
- Linux & macOS USB serial watcher support (`electron/pm3/usbWatcher.ts`)
- Custom application icon (`build/icon.ico`) and accessibility polish
- Automated unit tests for Iceman output parsers and MIFARE hex/access-bit helpers
