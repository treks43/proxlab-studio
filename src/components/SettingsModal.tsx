import React, { useEffect, useState } from 'react';
import { FolderOpen, Settings as SettingsIcon, X, Sun, Moon, Cpu, ShieldCheck } from 'lucide-react';
import { AppSettings } from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onSave: (next: Partial<AppSettings>) => Promise<void>;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, settings, onSave, onClose }) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings, open]);

  if (!open) return null;

  const pickVaultFolder = async () => {
    const dir = await window.proxlab.pickFolder();
    if (dir) setDraft((d) => ({ ...d, vaultPath: dir }));
  };

  const pickRuntimeFolder = async () => {
    const dir = await window.proxlab.pickFolder();
    if (dir) setDraft((d) => ({ ...d, customRuntimePath: dir, runtimeMode: 'custom' }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0f1624] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <SettingsIcon className="w-5 h-5 text-cyan-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">ProxLab Studio Settings</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800/60">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[72vh] overflow-y-auto">
          {/* Theme */}
          <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">Interface Theme</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Sleek Hardware Lab Dark or Clean Light mode
              </div>
            </div>
            <div className="flex gap-1.5 p-1 rounded-xl bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800">
              <button
                onClick={() => setDraft((d) => ({ ...d, theme: 'dark' }))}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  draft.theme === 'dark'
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <Moon className="w-3.5 h-3.5" /> Dark
              </button>
              <button
                onClick={() => setDraft((d) => ({ ...d, theme: 'light' }))}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  draft.theme === 'light'
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <Sun className="w-3.5 h-3.5" /> Light
              </button>
            </div>
          </div>

          {/* Vault Folder */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Card Vault Folder
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={draft.vaultPath}
                onChange={(e) => setDraft((d) => ({ ...d, vaultPath: e.target.value }))}
                className="flex-1 px-3 py-2 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                onClick={pickVaultFolder}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-slate-700 dark:text-slate-200 transition"
              >
                <FolderOpen className="w-4 h-4 text-cyan-500" /> Browse
              </button>
            </div>
          </div>

          {/* Runtime Source */}
          <div className="space-y-2.5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
              <Cpu className="w-4 h-4 text-cyan-500" />
              Iceman Backend Engine
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setDraft((d) => ({ ...d, runtimeMode: 'bundled' }))}
                className={`p-3 rounded-xl border text-left transition ${
                  draft.runtimeMode === 'bundled'
                    ? 'border-cyan-500 bg-cyan-500/10'
                    : 'border-slate-300 dark:border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Portable Bundled Runtime
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Self-contained Iceman + DLLs + Dictionaries (no ProxSpace needed)
                </div>
              </button>
              <button
                onClick={() => setDraft((d) => ({ ...d, runtimeMode: 'custom' }))}
                className={`p-3 rounded-xl border text-left transition ${
                  draft.runtimeMode === 'custom'
                    ? 'border-cyan-500 bg-cyan-500/10'
                    : 'border-slate-300 dark:border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Custom Client Folder
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Point to a newer custom-built proxmark3.exe folder later
                </div>
              </button>
            </div>
            {draft.runtimeMode === 'custom' && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Folder containing proxmark3.exe..."
                  value={draft.customRuntimePath}
                  onChange={(e) => setDraft((d) => ({ ...d, customRuntimePath: e.target.value }))}
                  className="flex-1 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  onClick={pickRuntimeFolder}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-700 hover:border-cyan-500"
                >
                  Browse
                </button>
              </div>
            )}
          </div>

          {/* Hardware & Behavior Toggles */}
          <div className="space-y-3">
            <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">Auto-Connect on USB Plug-In</div>
                <div className="text-xs text-slate-500">Automatically attach when a Proxmark3 Easy is detected</div>
              </div>
              <input
                type="checkbox"
                checked={draft.autoConnect}
                onChange={(e) => setDraft((d) => ({ ...d, autoConnect: e.target.checked }))}
                className="w-4 h-4 accent-cyan-500"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">Auto-Run Antenna Tune on Connect</div>
                <div className="text-xs text-slate-500">Measures LF 125/134 kHz and HF 13.56 MHz voltage health</div>
              </div>
              <input
                type="checkbox"
                checked={draft.autoTuneOnConnect}
                onChange={(e) => setDraft((d) => ({ ...d, autoTuneOnConnect: e.target.checked }))}
                className="w-4 h-4 accent-cyan-500"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  Show RDV4-Only Modules (Smart Card / External Flash / BlueShark)
                </div>
                <div className="text-xs text-slate-500">
                  Hidden by default for Proxmark3 Easy — enable only if you connect an RDV4
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.showRdv4Features}
                onChange={(e) => setDraft((d) => ({ ...d, showRdv4Features: e.target.checked }))}
                className="w-4 h-4 accent-cyan-500"
              />
            </label>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Tap-to-Read Radar Poll Interval
                </span>
                <span className="text-xs font-mono text-cyan-500">
                  {(draft.tapRadarIntervalMs / 1000).toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={1200}
                max={5000}
                step={200}
                value={draft.tapRadarIntervalMs}
                onChange={(e) => setDraft((d) => ({ ...d, tapRadarIntervalMs: Number(e.target.value) }))}
                className="w-full accent-cyan-500"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 text-sm font-semibold rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition shadow-lg shadow-cyan-500/20"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
};
