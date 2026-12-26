import React, { useEffect, useMemo, useState } from 'react';
import {
  Cpu,
  FileUp,
  ShieldCheck,
  AlertTriangle,
  Play,
  Search,
  Code2,
  CheckCircle2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { HardwareInfo, ScriptInfo, SerialDeviceInfo } from '../types';

interface FirmwareScriptsViewProps {
  hardware: HardwareInfo;
  devices: SerialDeviceInfo[];
  busy: boolean;
  onRunCommand: (cmd: string, label: string, timeoutMs?: number) => Promise<string>;
  onReconnect: (port: string) => Promise<void>;
}

export const FirmwareScriptsView: React.FC<FirmwareScriptsViewProps> = ({
  hardware,
  devices,
  busy,
  onRunCommand,
  onReconnect,
}) => {
  const [subTab, setSubTab] = useState<'flasher' | 'scripts'>('flasher');

  // Flasher state
  const [selectedPort, setSelectedPort] = useState(hardware.port || '');
  const [bootromPath, setBootromPath] = useState('');
  const [bootromKB, setBootromKB] = useState<number | null>(null);
  const [fullimagePath, setFullimagePath] = useState('');
  const [fullimageKB, setFullimageKB] = useState<number | null>(null);
  const [flashBootrom, setFlashBootrom] = useState(false);
  const [flashFullimage, setFlashFullimage] = useState(true);
  const [unlockBootloader, setUnlockBootloader] = useState(false);
  const [confirmFlashOpen, setConfirmFlashOpen] = useState(false);
  const [flashOutput, setFlashOutput] = useState('');
  const [flashSuccess, setFlashSuccess] = useState<boolean | null>(null);

  // Scripts state
  const [scripts, setScripts] = useState<ScriptInfo[]>([]);
  const [scriptSearch, setScriptSearch] = useState('');
  const [selectedScript, setSelectedScript] = useState<ScriptInfo | null>(null);
  const [scriptArgs, setScriptArgs] = useState('');
  const [scriptOutput, setScriptOutput] = useState('');

  useEffect(() => {
    window.proxlab.getBundledFirmware().then((fw) => {
      if (fw.bootrom) {
        setBootromPath(fw.bootrom.path);
        setBootromKB(fw.bootrom.sizeKB);
      }
      if (fw.fullimage) {
        setFullimagePath(fw.fullimage.path);
        setFullimageKB(fw.fullimage.sizeKB);
      }
    });
    window.proxlab.listScripts().then(setScripts);
  }, []);

  useEffect(() => {
    if (!selectedPort) {
      const pm3 = devices.find((d) => d.isProxmark) || devices[0];
      if (pm3) setSelectedPort(pm3.port);
    }
  }, [devices, selectedPort]);

  const filteredScripts = useMemo(() => {
    const q = scriptSearch.trim().toLowerCase();
    if (!q) return scripts;
    return scripts.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    );
  }, [scripts, scriptSearch]);

  const sizeSafeFor256 = fullimageKB !== null ? fullimageKB <= 252 : true;
  const flashSizeMismatch = hardware.flashSizeKB === 256 && fullimageKB !== null && fullimageKB > 252;

  const pickElf = async (target: 'bootrom' | 'fullimage') => {
    const fp = await window.proxlab.pickFile([{ name: 'Firmware ELF', extensions: ['elf'] }]);
    if (!fp) return;
    if (target === 'bootrom') setBootromPath(fp);
    else setFullimagePath(fp);
  };

  const executeFlash = async () => {
    setConfirmFlashOpen(false);
    setFlashSuccess(null);
    const res = await window.proxlab.flashFirmware({
      port: selectedPort,
      bootromPath: flashBootrom ? bootromPath : undefined,
      fullimagePath: flashFullimage ? fullimagePath : undefined,
      unlockBootloader,
    });
    setFlashSuccess(res.success);
    setFlashOutput(res.output);
    if (res.success && selectedPort) {
      setTimeout(() => onReconnect(selectedPort), 1800);
    }
  };

  const executeScript = async () => {
    if (!selectedScript) return;
    const cmd = `script run ${selectedScript.name}${scriptArgs.trim() ? ' ' + scriptArgs.trim() : ''}`;
    const out = await onRunCommand(cmd, `Script: ${selectedScript.name}`, 120000);
    setScriptOutput(out);
  };

  return (
    <div className="space-y-5">
      <div className="flex gap-1.5 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 w-fit">
        <button
          onClick={() => setSubTab('flasher')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            subTab === 'flasher'
              ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" /> PM3 Easy Firmware Flasher (.elf)
        </button>
        <button
          onClick={() => setSubTab('scripts')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            subTab === 'scripts'
              ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Code2 className="w-3.5 h-3.5" /> Lua & Python Script Runner ({scripts.length})
        </button>
      </div>

      {/* SUBTAB 1: PM3 Easy Safe Prebuilt .elf Flasher */}
      {subTab === 'flasher' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Proxmark3 Easy Prebuilt Firmware Flasher
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Flash the bundled Iceman firmware or any custom `.elf` image with automatic PM3 Easy flash-size safety checks.
                </p>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>
                  Target Flash: {hardware.flashSizeKB ? `${hardware.flashSizeKB} KB` : 'PM3 Easy (256/512 KB)'}
                </span>
              </div>
            </div>

            {flashSizeMismatch && (
              <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 flex items-start gap-3 text-xs text-rose-300">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
                <div>
                  <strong>256 KB Flash Warning:</strong> Your fullimage ({fullimageKB} KB) may exceed a 256 KB AT91SAM7S256 chip. Verify your PM3 Easy has 512 KB flash before flashing!
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Target Proxmark3 USB Port
                </label>
                <select
                  value={selectedPort}
                  onChange={(e) => setSelectedPort(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">Select COM port...</option>
                  {devices.map((d) => (
                    <option key={d.port} value={d.port}>
                      {d.port} — {d.isProxmark ? 'Proxmark3 Device' : d.name} {d.isBootloaderHint ? '(VID_9AC4)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 w-full cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={unlockBootloader}
                    onChange={(e) => setUnlockBootloader(e.target.checked)}
                    className="accent-rose-500 w-4 h-4"
                  />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">Unlock Bootloader Region</div>
                    <div className="text-[11px] text-slate-500">Required when upgrading from factory firmware or updating bootrom</div>
                  </div>
                </label>
              </div>
            </div>

            {/* Bootrom & Fullimage Pickers */}
            <div className="space-y-3">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={flashBootrom}
                      onChange={(e) => setFlashBootrom(e.target.checked)}
                      className="accent-cyan-500 w-4 h-4"
                    />
                    <span>Bootrom Image (`bootrom.elf`) — only needed for factory / non-Iceman upgrade</span>
                  </label>
                  {bootromKB !== null && <span className="text-[11px] font-mono text-emerald-400">{bootromKB} KB</span>}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={bootromPath}
                    onChange={(e) => setBootromPath(e.target.value)}
                    disabled={!flashBootrom}
                    className="flex-1 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40"
                  />
                  <button
                    disabled={!flashBootrom}
                    onClick={() => pickElf('bootrom')}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-cyan-500 disabled:opacity-40"
                  >
                    <FileUp className="w-3.5 h-3.5" /> Browse .elf
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={flashFullimage}
                      onChange={(e) => setFlashFullimage(e.target.checked)}
                      className="accent-cyan-500 w-4 h-4"
                    />
                    <span>Main Firmware Image (`fullimage.elf`)</span>
                  </label>
                  {fullimageKB !== null && (
                    <span className={`text-[11px] font-mono ${sizeSafeFor256 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {fullimageKB} KB {sizeSafeFor256 ? '(Fits 256 KB & 512 KB)' : '(Requires 512 KB)'}
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={fullimagePath}
                    onChange={(e) => setFullimagePath(e.target.value)}
                    disabled={!flashFullimage}
                    className="flex-1 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40"
                  />
                  <button
                    disabled={!flashFullimage}
                    onClick={() => pickElf('fullimage')}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-cyan-500 disabled:opacity-40"
                  >
                    <FileUp className="w-3.5 h-3.5" /> Browse .elf
                  </button>
                </div>
              </div>
            </div>

            <button
              disabled={busy || !selectedPort || (!flashBootrom && !flashFullimage)}
              onClick={() => setConfirmFlashOpen(true)}
              className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-sm font-bold shadow-lg shadow-rose-600/20 transition"
            >
              Flash Firmware to {selectedPort || 'Proxmark3'}
            </button>
          </div>

          {flashOutput && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-4 space-y-2">
              <div className={`flex items-center gap-2 text-xs font-bold ${flashSuccess ? 'text-emerald-400' : 'text-amber-400'}`}>
                <CheckCircle2 className="w-4 h-4" />
                <span>{flashSuccess ? 'Firmware Flashed Successfully!' : 'Flash Result'}</span>
              </div>
              <pre className="text-xs font-mono text-slate-300 bg-slate-950 p-3.5 rounded-xl max-h-60 overflow-y-auto whitespace-pre-wrap">
                {flashOutput}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: Visual Lua / Python Script Runner */}
      {subTab === 'scripts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-4 space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={scriptSearch}
                onChange={(e) => setScriptSearch(e.target.value)}
                placeholder="Search bundled Lua & Python scripts..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
              {filteredScripts.map((s) => (
                <div
                  key={s.path}
                  onClick={() => {
                    setSelectedScript(s);
                    setScriptArgs('');
                  }}
                  className={`p-3 rounded-xl border cursor-pointer transition ${
                    selectedScript?.path === s.path
                      ? 'border-cyan-500 bg-cyan-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">{s.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-400 text-[10px] font-bold uppercase">
                      {s.type}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{s.description}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
            {selectedScript ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-cyan-500">
                      {selectedScript.category} • {selectedScript.type.toUpperCase()} Script
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {selectedScript.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">{selectedScript.description}</p>
                  </div>
                  <button
                    disabled={busy}
                    onClick={async () => setScriptOutput(await onRunCommand(`script run ${selectedScript.name} -h`, 'Script Help'))}
                    className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs hover:border-cyan-500 shrink-0"
                  >
                    View Options
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Optional Script Parameters
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={scriptArgs}
                      onChange={(e) => setScriptArgs(e.target.value)}
                      placeholder="Optional parameters (or leave blank for defaults)..."
                      className="flex-1 px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      disabled={busy}
                      onClick={executeScript}
                      className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition"
                    >
                      <Play className="w-3.5 h-3.5" /> Run Script
                    </button>
                  </div>
                </div>

                {scriptOutput && (
                  <pre className="text-xs font-mono text-slate-300 bg-slate-950 p-4 rounded-xl max-h-80 overflow-y-auto whitespace-pre-wrap">
                    {scriptOutput.trim()}
                  </pre>
                )}
              </>
            ) : (
              <div className="py-20 text-center text-sm text-slate-500">
                Select any bundled Iceman Lua or Python script on the left to inspect its options and run it visually.
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmFlashOpen}
        title={`Flash Firmware to Proxmark3 on ${selectedPort}?`}
        description="Flashing overwrites the Proxmark3 Easy's internal flash memory. Do NOT unplug the USB cable while flashing is in progress."
        checklist={[
          `Selected Port: ${selectedPort}`,
          flashBootrom ? `Bootrom: ${bootromPath}` : 'Bootrom: Skipped',
          flashFullimage ? `Fullimage: ${fullimagePath}` : 'Fullimage: Skipped',
          'If flashing fails midway, hold the physical button while plugging in USB to enter recovery bootloader mode.',
        ]}
        confirmLabel="Start Flash"
        danger
        onConfirm={executeFlash}
        onCancel={() => setConfirmFlashOpen(false)}
      />
    </div>
  );
};
