# ProxLab Studio

[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](LICENSE)
[![Platform: Windows x64](https://img.shields.io/badge/Platform-Windows%20x64-blue.svg)](#setup-from-source)
[![Built with Electron + React + TypeScript](https://img.shields.io/badge/Stack-Electron%20%7C%20React%20%7C%20TypeScript-emerald.svg)](#architecture)
[![AI-Assisted Project](https://img.shields.io/badge/Development-Heavy%20AI%20Usage-amber.svg)](#ai-development-disclaimer)

**ProxLab Studio** is an open-source, standalone Windows desktop GUI for **Proxmark3 Easy** and **RRG / Iceman firmware** — designed to make the full power of Proxmark3 accessible through a modern visual workbench with **zero CLI required**.

---

> ### ⚠️ AI Development Disclaimer
> **This project was created with heavy usage of AI.**  
> The vast majority of the architecture, Electron/Node backend, Iceman output parsers, React/TypeScript user interface, and build tooling in this repository was generated and iterated using AI coding assistants under human direction and hardware testing.
>
> **What this means for users and contributors:**
> - While core workflows have been verified against live Proxmark3 Easy (`AT91SAM7S512`) hardware, **edge cases, parser mismatches across newer/older Iceman versions, and untested protocol flows may exist**.
> - Always double-check destructive operations (such as **T5577 wipes**, **Magic Card Gen2/CUID Block 0 writes**, and **`.elf` firmware flashing**) before confirming.
> - Community code reviews, bug reports, parser fixes, and human-authored improvements are strongly encouraged!

> ### 🛡️ Legal & Hardware Safety Notice
> ProxLab Studio is intended **strictly for authorized security research, education, hardware diagnostics, and testing on RFID/NFC cards and readers that you own or have explicit permission to test**. You are solely responsible for complying with applicable laws and regulations. Always verify your Proxmark3 Easy's flash capacity (`256 KB` vs `512 KB`) before flashing firmware.

---

## Features

- **Plug-and-Play Hardware Workbench (`Dashboard`)**
  - Automatic USB COM port detection for Proxmark3 (`VID_9AC4` / `VID_2D2D`).
  - Live LF (`125 kHz` / `134 kHz` / peak resonance) and HF (`13.56 MHz`) antenna voltage health gauges (`hw tune`).
  - 1-click **Smart Auto-Scan**, dedicated LF/HF search, and toggleable **Tap-to-Read Live Radar**.
  - Automatic detection of stripped `SKIP_LF=1` firmware builds with one-click navigation to the Flasher.
- **LF & T5577 Deep Workbench**
  - Visual Read, Clone to T5577, and Simulate panels for **EM410x, HID Prox, Indala, AWID, Viking, Paradox, FDX-B, ioProx, Pyramid, and Hitag**.
  - Full **T5577 Chip Manager**: chip detection, block dump viewer, **Visual Block 0 Configurator** (modulation/bitrate/max-block/password mode), dictionary password recovery, and safety-guarded Wipe.
- **HF, MIFARE, Magic Card & Sector/Hex Suite**
  - 1-click **MIFARE Classic Autopwn**, Fast Dictionary Check, Darkside, Nested, Hardnested, StaticNested, and MFKey32 with a color-coded **16/40-Sector Key Matrix**.
  - **Magic Card Toolkit** (Gen1a, Gen2/CUID, Gen4/GTU): detect magic capabilities, change UID, clone Vault dumps, and wipe/reset Gen1a.
  - Dedicated action panels for **NTAG / Ultralight, DESFire, HID iCLASS, ISO15693, FeliCa, Legic, ISO14443-B, and EMV**.
  - Interactive **Hex / Sector & Access Bits Editor** with live **Block 0 UID BCC validation/auto-fix** and MIFARE Access Condition presets.
- **Interactive Signal Oscilloscope & Sniff Trace Decoder**
  - Zoomable, pannable HTML5 Canvas LF waveform oscilloscope (`lf read`) with `Shift + Click` A/B sample cursors and visual ASK/FSK/PSK/NRZ demodulator triggers.
  - Visual **Antenna Tuning Lab** and decoded **Reader ↔ Tag Protocol Trace Timeline** (`trace list`).
- **Card Vault & Key Dictionary Manager**
  - Stores saved cards, dumps (`.bin`, `.json`, `.eml`), and custom `.dic` keylists in `Documents\ProxmarkVault` (configurable in Settings).
  - Drag-and-drop dump import, side-by-side **Visual Byte-by-Byte Dump Diff**, and bundled + custom dictionary editor.
- **PM3 Easy Prebuilt `.elf` Flasher & Script Runner**
  - Flash `fullimage.elf` / `bootrom.elf` with 256 KB vs 512 KB flash checks and confirmation guardrails.
  - Searchable visual runner for bundled Iceman Lua & Python scripts.
- **All 696 Iceman Tools (Visual Command Explorer)**
  - Searchable, categorized visual form generator built from Iceman's command tree (`pm3-runtime/command-tree.json`) — renders every option as native checkboxes, hex/number inputs, and file pickers with **zero CLI typing**.
  - RDV4-only sections (`mem`, `smart`, `usart`) are hidden by default for Proxmark3 Easy and can be enabled in Settings.
- **Collapsed Read-Only Diagnostics Drawer**
  - Clean activity progress banner with instant **Stop / Abort** control, plus an optional collapsed read-only Diagnostics Log for troubleshooting.

---

## Architecture

```text
ProxLab Studio (Electron Desktop App)
├── electron/
│   ├── main.ts              # Window lifecycle, IPC handlers, auto-connect
│   ├── preload.ts           # Typed window.proxlab contextBridge
│   ├── settings.ts          # Persistent user settings
│   ├── pm3/
│   │   ├── engine.ts        # Persistent proxmark3.exe worker, queue & flasher
│   │   ├── parsers.ts       # Structured parsers (hw, tune, scan, MF, T55xx, trace)
│   │   └── usbWatcher.ts    # Windows USB COM watcher (VID_9AC4 / VID_2D2D)
│   └── vault/
│       └── vaultManager.ts  # Documents\ProxmarkVault catalog, dumps & .dic manager
├── src/
│   ├── App.tsx              # Lab Dark/Light shell, telemetry bar, Tap-to-Read radar
│   ├── components/          # HexSectorEditor, ConfirmModal, DiagnosticsDrawer, SettingsModal
│   └── views/               # Dashboard, LF, HF, Oscilloscope, Vault, Flasher, Command Explorer
└── pm3-runtime/
    └── command-tree.json    # Indexed 696-command Iceman schema (binaries excluded from git)
```

---

## Setup from Source

### Prerequisites
- **Windows 10 / 11 (x64)**
- **Node.js 20+**
- **Compiled RRG / Iceman Proxmark3 client** (e.g., via [ProxSpace](https://github.com/Gator96100/ProxSpace))

### 1. Clone & Install Dependencies
```powershell
git clone https://github.com/treks43/proxlab-studio.git
cd proxlab-studio
npm install
```

### 2. Bundle Your Local Iceman Runtime
Proxmark3 binaries, DLLs, and firmware `.elf` files are excluded from Git. Run the included helper script pointing at your local ProxSpace folder to populate `pm3-runtime/`:

```powershell
.\scripts\bundle-runtime.ps1 -ProxSpacePath "C:\ProxSpace\ProxSpace"
```

> *(Optional)* If you want to regenerate `pm3-runtime/command-tree.json` from a newer Iceman release, copy `doc/commands.json` from your Proxmark3 repo to `scripts/iceman-commands.json` and run `node scripts/build-command-tree.mjs`.

### 3. Run in Development Mode
```powershell
npm run dev
```

### 4. Build a Portable Windows `.exe`
```powershell
npm run dist:portable
```
Outputs are created in `release/`:
- `release/ProxLab Studio-1.0.0-Portable.exe` (single-file portable executable)
- `release/win-unpacked/ProxLab Studio.exe` (unpacked instant-launch folder)

---

## Credits & Licensing

- **ProxLab Studio UI & Electron Wrapper:** Licensed under the [MIT License](LICENSE).
- **Proxmark3 / RRG Iceman Firmware & Client:** Powered by [RfidResearchGroup/proxmark3](https://github.com/RfidResearchGroup/proxmark3) (GPL-3.0). All RF protocol implementations, cryptanalysis engines, dictionaries, and scripts belong to the Proxmark3 & Iceman community.
- **Note on Redistribution:** If you publish pre-built GitHub Release binaries that bundle `proxmark3.exe`, MinGW DLLs, Qt5 libraries, or firmware `.elf` files, ensure you comply with the **GPL-3.0 / LGPL-3.0** license obligations of those bundled components.
