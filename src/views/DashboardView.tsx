import React, { useState } from 'react';
import {
  Radio,
  Radar,
  Waves,
  Cpu,
  BookmarkPlus,
  Copy,
  Play,
  ShieldAlert,
  Sparkles,
  RefreshCw,
  ArrowRight,
  CheckCircle2,
  Zap,
  Wrench,
} from 'lucide-react';
import { AntennaTune, HardwareInfo, NavTab, ScanResult } from '../types';

interface DashboardViewProps {
  hardware: HardwareInfo;
  tune: AntennaTune | null;
  busy: boolean;
  radarActive: boolean;
  onToggleRadar: () => void;
  lastScan: ScanResult | null;
  onScan: (mode: 'auto' | 'lf' | 'hf') => Promise<void>;
  onTune: () => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  onSaveScanToVault: (scan: ScanResult, customName: string) => Promise<void>;
  onQuickAction: (action: string, scan: ScanResult) => Promise<void>;
}

function VoltageBar({
  label,
  valueMv,
  maxMv = 45000,
  status,
  sub,
}: {
  label: string;
  valueMv: number | null;
  maxMv?: number;
  status: string;
  sub?: string;
}) {
  const pct = valueMv ? Math.min(100, Math.round((valueMv / maxMv) * 100)) : 0;
  const barColor =
    status === 'optimal'
      ? 'from-emerald-500 to-cyan-400'
      : status === 'weak'
        ? 'from-amber-500 to-yellow-400'
        : status === 'unusable'
          ? 'from-rose-600 to-rose-400'
          : 'from-slate-600 to-slate-500';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
        <div className="flex items-center gap-2">
          {sub && <span className="text-[11px] text-slate-500">{sub}</span>}
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
            {valueMv !== null ? `${(valueMv / 1000).toFixed(2)} V` : '—'}
          </span>
        </div>
      </div>
      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${barColor} transition-all duration-500`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  hardware,
  tune,
  busy,
  radarActive,
  onToggleRadar,
  lastScan,
  onScan,
  onTune,
  onNavigate,
  onSaveScanToVault,
  onQuickAction,
}) => {
  const [saveName, setSaveName] = useState('');
  const [savedFlag, setSavedFlag] = useState(false);

  const handleSave = async () => {
    if (!lastScan || !lastScan.found) return;
    await onSaveScanToVault(lastScan, saveName.trim() || `${lastScan.protocol} (${lastScan.uid})`);
    setSaveName('');
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 2200);
  };

  return (
    <div className="space-y-6">
      {/* Bootloader / Firmware Recovery Warning if COM port detected but Iceman handshake failed */}
      {hardware.bootloaderWarning && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 max-w-3xl">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-semibold text-amber-300">
                {hardware.connected
                  ? `Firmware Feature Notice (${hardware.port})`
                  : `Proxmark3 USB Port Detected (${hardware.port}) — Iceman Handshake Needed`}
              </div>
              <p className="text-xs text-amber-200/80 leading-relaxed">{hardware.bootloaderWarning}</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('firmware')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition shrink-0"
          >
            <Wrench className="w-4 h-4" />
            <span>Open Firmware Flasher</span>
          </button>
        </div>
      )}

      {/* Top Row: Auto-Scan Hero + Hardware / Antenna Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Smart Auto-Scan Control Center */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-6 relative overflow-hidden">
          <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-cyan-500">
                  Smart Card Detector
                </span>
                {radarActive && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Tap-to-Read Active
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                Place any LF or HF card on your Proxmark3 Easy
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Automatically identifies MIFARE, NTAG, DESFire, iCLASS, ISO15693, FeliCa, EM410x, HID Prox, Indala, AWID, T5577 & more.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <button
              disabled={!hardware.connected || busy}
              onClick={() => onScan('auto')}
              className="sm:col-span-2 flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold text-sm shadow-lg shadow-cyan-500/20 transition"
            >
              <Sparkles className="w-4 h-4" />
              <span>Smart Auto-Scan</span>
            </button>

            <button
              disabled={!hardware.connected || busy}
              onClick={() => onScan('lf')}
              className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-cyan-500 disabled:opacity-40 text-slate-800 dark:text-slate-100 text-xs font-semibold bg-slate-50 dark:bg-slate-900/60 transition"
            >
              <Waves className="w-4 h-4 text-cyan-500" />
              <span>LF 125 kHz</span>
            </button>

            <button
              disabled={!hardware.connected || busy}
              onClick={() => onScan('hf')}
              className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500 disabled:opacity-40 text-slate-800 dark:text-slate-100 text-xs font-semibold bg-slate-50 dark:bg-slate-900/60 transition"
            >
              <Radio className="w-4 h-4 text-emerald-500" />
              <span>HF 13.56 MHz</span>
            </button>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <button
              disabled={!hardware.connected}
              onClick={onToggleRadar}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition disabled:opacity-40 ${
                radarActive
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-cyan-500'
              }`}
            >
              <div className="relative flex items-center justify-center">
                {radarActive && <span className="absolute inset-0 rounded-full bg-emerald-400 animate-radar" />}
                <Radar className="w-4 h-4 relative" />
              </div>
              <span>{radarActive ? 'Stop Tap-to-Read Radar' : 'Enable Tap-to-Read Live Radar'}</span>
            </button>

            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span>LF Antenna: bottom coil</span>
              <span>•</span>
              <span>HF Antenna: top flat coil</span>
            </div>
          </div>
        </div>

        {/* Proxmark3 Easy Telemetry & Antenna Health */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-500">
                <Cpu className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {hardware.connected ? hardware.platform : 'Proxmark3 Easy (Offline)'}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  {hardware.connected
                    ? `${hardware.port} • ${hardware.mcu}${hardware.flashSizeKB ? ` (${hardware.flashSizeKB} KB)` : ''}`
                    : 'Plug in PM3 Easy via side USB port'}
                </div>
              </div>
            </div>
            <button
              disabled={!hardware.connected || busy}
              onClick={onTune}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:border-cyan-500 disabled:opacity-40 transition"
              title="Run Antenna Health Tune"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-500 ${busy ? 'animate-spin' : ''}`} />
              <span>Tune</span>
            </button>
          </div>

          <div className="space-y-3">
            <VoltageBar
              label="LF Antenna (125 kHz)"
              valueMv={tune?.lf125mV ?? null}
              status={tune?.lfStatus || 'unknown'}
              sub={tune?.lfPeakFreqKhz ? `Peak @ ${tune.lfPeakFreqKhz} kHz` : undefined}
            />
            <VoltageBar
              label="HF Antenna (13.56 MHz)"
              valueMv={tune?.hf1356mV ?? null}
              status={tune?.hfStatus || 'unknown'}
              sub={tune?.hfStatus === 'optimal' ? 'Optimal' : undefined}
            />
          </div>

          <div className="text-[11px] text-slate-500 font-mono truncate pt-2 border-t border-slate-200 dark:border-slate-800/70">
            Client: {hardware.clientVersion}
          </div>
        </div>
      </div>

      {/* Detected Card Result + 1-Click Clone / Crack / Save Wizard */}
      {lastScan ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/50">
            <div className="flex items-center gap-3">
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider ${
                  !lastScan.found
                    ? 'bg-slate-500/15 text-slate-400'
                    : lastScan.frequency === 'HF'
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                }`}
              >
                {lastScan.found ? `${lastScan.frequency} Card Detected` : 'No Tag Found'}
              </span>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{lastScan.protocol}</h3>
              {lastScan.magicType && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-violet-500/15 text-violet-400 border border-violet-500/30">
                  Magic: {lastScan.magicType}
                </span>
              )}
            </div>
            <span className="text-xs text-slate-500 font-mono">
              Scanned at {new Date(lastScan.timestamp).toLocaleTimeString()}
            </span>
          </div>

          {lastScan.found ? (
            <div className="p-6 space-y-5">
              {/* Primary Identifiers Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] uppercase tracking-wider text-slate-500">UID / Tag ID</div>
                  <div className="text-base font-mono font-bold text-cyan-500 mt-1 select-all">{lastScan.uid}</div>
                </div>
                {lastScan.atqa && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] uppercase tracking-wider text-slate-500">ATQA</div>
                    <div className="text-base font-mono font-semibold text-slate-900 dark:text-slate-100 mt-1">
                      {lastScan.atqa}
                    </div>
                  </div>
                )}
                {lastScan.sak && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] uppercase tracking-wider text-slate-500">SAK</div>
                    <div className="text-base font-mono font-semibold text-slate-900 dark:text-slate-100 mt-1">
                      {lastScan.sak}
                    </div>
                  </div>
                )}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] uppercase tracking-wider text-slate-500">Clone Compatibility</div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {lastScan.cloneTargets.map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[11px] font-medium"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* 1-Click Action Wizard */}
              <div className="p-4 rounded-xl border border-cyan-500/25 bg-cyan-500/5 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" /> 1-Click Next Steps
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {lastScan.frequency === 'LF' && (
                    <button
                      disabled={busy}
                      onClick={() => onQuickAction('clone_t5577', lastScan)}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition"
                    >
                      <Copy className="w-3.5 h-3.5" /> Clone to T5577 Blank
                    </button>
                  )}
                  {lastScan.cardFamily.startsWith('mifare_classic') && (
                    <button
                      disabled={busy}
                      onClick={() => onQuickAction('autopwn', lastScan)}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Run MIFARE Autopwn & Dump
                    </button>
                  )}
                  {lastScan.cardFamily === 'mifare_ultralight' && (
                    <button
                      disabled={busy}
                      onClick={() => onQuickAction('mfu_dump', lastScan)}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Dump NTAG / Ultralight
                    </button>
                  )}
                  <button
                    disabled={busy}
                    onClick={() => onQuickAction('emulate', lastScan)}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-slate-800 dark:text-slate-100 text-xs font-semibold transition"
                  >
                    <Play className="w-3.5 h-3.5 text-cyan-400" /> Emulate / Simulate Card
                  </button>
                  <button
                    onClick={() => onNavigate(lastScan.frequency === 'LF' ? 'lf' : 'hf')}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-slate-500 text-slate-700 dark:text-slate-300 text-xs font-semibold transition"
                  >
                    <span>Open in {lastScan.frequency} Workbench</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Quick Save to Vault inline bar */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-cyan-500/15">
                  <input
                    type="text"
                    value={saveName}
                    onChange={(e) => setSaveName(e.target.value)}
                    placeholder={`Name this card (e.g. Office Badge — ${lastScan.uid})`}
                    className="flex-1 min-w-[220px] px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    onClick={handleSave}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700 transition"
                  >
                    {savedFlag ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <BookmarkPlus className="w-3.5 h-3.5 text-cyan-400" />
                    )}
                    <span>{savedFlag ? 'Saved to Vault!' : 'Save to Card Vault'}</span>
                  </button>
                </div>
              </div>

              {/* Extra Parsed Card Metadata */}
              {Object.keys(lastScan.extra).length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  {Object.entries(lastScan.extra)
                    .slice(0, 10)
                    .map(([k, v]) => (
                      <div
                        key={k}
                        className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800/70"
                      >
                        <span className="text-slate-500">{k}</span>
                        <span className="font-mono text-slate-800 dark:text-slate-200 truncate max-w-[260px]" title={v}>
                          {v}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          ) : (
            <div className="p-6 text-center text-sm text-slate-500">
              No card responded on either antenna. Center the tag over the top (HF) or bottom (LF) coil and try again.
            </div>
          )}
        </div>
      ) : (
        /* Quick Workspace Launchers when no scan yet */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              tab: 'lf' as NavTab,
              title: 'LF & T5577 Workbench',
              desc: 'Read, clone, wipe & password-recover EM410x, HID Prox, Indala, AWID, FDX-B, and T5577 chips.',
              accent: 'text-cyan-400 border-cyan-500/20',
            },
            {
              tab: 'hf' as NavTab,
              title: 'HF, MIFARE & Magic Toolkit',
              desc: 'Autopwn, Darkside, Nested, Hardnested, visual sector/access-bit hex editor & Magic Gen1–Gen4 UID tools.',
              accent: 'text-emerald-400 border-emerald-500/20',
            },
            {
              tab: 'signal' as NavTab,
              title: 'Oscilloscope & Trace Decoder',
              desc: 'Interactive LF waveform plotter with cursors & demodulation, antenna tuning lab, and live protocol sniffer.',
              accent: 'text-violet-400 border-violet-500/20',
            },
            {
              tab: 'vault' as NavTab,
              title: 'Card Vault & Key Dictionaries',
              desc: 'Organize saved dumps in Documents\\ProxmarkVault, diff binary files visually, and manage custom .dic lists.',
              accent: 'text-amber-400 border-amber-500/20',
            },
            {
              tab: 'firmware' as NavTab,
              title: 'Firmware Flasher & Scripts',
              desc: 'PM3 Easy-safe prebuilt .elf flasher with 256/512 KB verification plus visual runner for Iceman Lua/Python scripts.',
              accent: 'text-rose-400 border-rose-500/20',
            },
            {
              tab: 'explorer' as NavTab,
              title: 'All 696 Iceman Commands (Visual)',
              desc: 'Search and run literally every Iceman capability through auto-generated forms, toggles, and inputs — zero CLI.',
              accent: 'text-sky-400 border-sky-500/20',
            },
          ].map((item) => (
            <button
              key={item.tab}
              onClick={() => onNavigate(item.tab)}
              className={`text-left p-5 rounded-2xl border bg-white dark:bg-[#0f1624] hover:border-cyan-500/50 transition group ${item.accent}`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-cyan-400 transition">
                  {item.title}
                </h3>
                <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 group-hover:translate-x-0.5 transition" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">{item.desc}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
