import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Waves,
  Radio,
  Activity,
  FolderArchive,
  Cpu,
  Layers,
  Settings,
  Plug,
  Unplug,
  StopCircle,
  Sun,
  Moon,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { DiagnosticsDrawer } from './components/DiagnosticsDrawer';
import { SettingsModal } from './components/SettingsModal';
import {
  ActivityEvent,
  AntennaTune,
  AppSettings,
  CommandTreeData,
  DiagnosticLogEntry,
  DictionaryInfo,
  HardwareInfo,
  NavTab,
  ScanResult,
  SerialDeviceInfo,
  VaultCard,
} from './types';
import { CommandExplorerView } from './views/CommandExplorerView';
import { DashboardView } from './views/DashboardView';
import { FirmwareScriptsView } from './views/FirmwareScriptsView';
import { HfWorkbenchView } from './views/HfWorkbenchView';
import { LfWorkbenchView } from './views/LfWorkbenchView';
import { SignalPlotterView } from './views/SignalPlotterView';
import { VaultView } from './views/VaultView';

const DEFAULT_HW: HardwareInfo = {
  connected: false,
  offlineMode: true,
  port: null,
  clientVersion: 'Iceman Portable',
  firmwareVersion: 'Not connected',
  platform: 'PM3GENERIC (Easy)',
  mcu: 'AT91SAM7S512',
  flashSizeKB: null,
  isRdv4: false,
  isEasy: true,
  fpgaLf: '',
  fpgaHf: '',
  smartcardPresent: false,
  flashMemPresent: false,
  btPresent: false,
};

const DEFAULT_SETTINGS: AppSettings = {
  vaultPath: '',
  runtimeMode: 'bundled',
  customRuntimePath: '',
  showRdv4Features: false,
  autoConnect: true,
  autoTuneOnConnect: true,
  tapRadarIntervalMs: 2200,
  theme: 'dark',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [devices, setDevices] = useState<SerialDeviceInfo[]>([]);
  const [selectedPort, setSelectedPort] = useState<string>('');
  const [hardware, setHardware] = useState<HardwareInfo>(DEFAULT_HW);
  const [tune, setTune] = useState<AntennaTune | null>(null);
  const [activity, setActivity] = useState<ActivityEvent>({ busy: false, operation: '', statusText: 'Ready' });
  const [logs, setLogs] = useState<DiagnosticLogEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [lastScan, setLastScan] = useState<ScanResult | null>(null);
  const [radarActive, setRadarActive] = useState(false);
  const [vaultCards, setVaultCards] = useState<VaultCard[]>([]);
  const [dictionaries, setDictionaries] = useState<DictionaryInfo[]>([]);
  const [commandTree, setCommandTree] = useState<CommandTreeData>({
    generatedAt: '',
    totalCommands: 0,
    categories: [],
    commands: [],
  });
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const radarTimerRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  busyRef.current = activity.busy;

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 3600);
  }, []);

  const refreshVault = useCallback(async () => {
    const [cards, dicts] = await Promise.all([
      window.proxlab.vaultListCards(),
      window.proxlab.listDictionaries(),
    ]);
    setVaultCards(cards);
    setDictionaries(dicts);
  }, []);

  // Apply theme class
  useEffect(() => {
    const html = document.documentElement;
    if (settings.theme === 'dark') html.classList.add('dark');
    else html.classList.remove('dark');
  }, [settings.theme]);

  // Initial bootstrap & IPC subscriptions
  useEffect(() => {
    Promise.all([
      window.proxlab.getSettings(),
      window.proxlab.getSerialDevices(),
      window.proxlab.getHardwareInfo(),
      window.proxlab.getCommandTree(),
      refreshVault(),
    ]).then(([s, devs, hw, tree]) => {
      setSettings(s);
      setDevices(devs);
      const pm3 = devs.find((d) => d.isProxmark) || devs[0];
      if (pm3) setSelectedPort(pm3.port);
      setHardware(hw);
      setCommandTree(tree);
    });

    const unsubDevices = window.proxlab.onDevices((devs) => {
      setDevices(devs);
      setSelectedPort((cur) => {
        if (cur && devs.some((d) => d.port === cur)) return cur;
        const pm3 = devs.find((d) => d.isProxmark) || devs[0];
        return pm3 ? pm3.port : '';
      });
    });
    const unsubHw = window.proxlab.onHardware((hw) => {
      setHardware(hw);
      if (!hw.connected) setRadarActive(false);
    });
    const unsubTune = window.proxlab.onTune(setTune);
    const unsubAct = window.proxlab.onActivity(setActivity);
    const unsubLog = window.proxlab.onLog((entry) => {
      setLogs((prev) => (prev.length > 400 ? [...prev.slice(-340), entry] : [...prev, entry]));
    });

    return () => {
      unsubDevices();
      unsubHw();
      unsubTune();
      unsubAct();
      unsubLog();
    };
  }, [refreshVault]);

  // Tap-to-Read continuous radar polling
  useEffect(() => {
    if (!radarActive || !hardware.connected) {
      if (radarTimerRef.current) {
        window.clearInterval(radarTimerRef.current);
        radarTimerRef.current = null;
      }
      return;
    }

    const tick = async () => {
      if (busyRef.current) return;
      try {
        const res = await window.proxlab.autoScan('auto');
        if (res.found) {
          setLastScan(res);
          showToast('ok', `Detected ${res.protocol} (${res.uid})`);
        }
      } catch {
        // ignore transient radar errors
      }
    };

    radarTimerRef.current = window.setInterval(tick, settings.tapRadarIntervalMs);
    return () => {
      if (radarTimerRef.current) {
        window.clearInterval(radarTimerRef.current);
        radarTimerRef.current = null;
      }
    };
  }, [radarActive, hardware.connected, settings.tapRadarIntervalMs, showToast]);

  const handleConnect = async (port?: string) => {
    const target = port || selectedPort || null;
    try {
      const hw = await window.proxlab.connect(target);
      setHardware(hw);
      if (hw.connected) showToast('ok', `Connected to ${hw.platform} on ${hw.port}`);
      else if (hw.bootloaderWarning) showToast('err', `Port ${target} found — needs Iceman firmware flash`);
    } catch (err: any) {
      showToast('err', err?.message || 'Connection failed');
    }
  };

  const handleDisconnect = async () => {
    setRadarActive(false);
    await window.proxlab.disconnect();
    showToast('ok', 'Disconnected — Offline tools remain active');
  };

  const handleScan = async (mode: 'auto' | 'lf' | 'hf') => {
    try {
      const res = await window.proxlab.autoScan(mode);
      setLastScan(res);
      if (res.found) showToast('ok', `Detected ${res.protocol} (${res.uid})`);
      else showToast('err', 'No card detected on antenna');
    } catch (err: any) {
      showToast('err', err?.message || 'Scan failed');
    }
  };

  const handleTune = async () => {
    try {
      const t = await window.proxlab.runAntennaTune();
      setTune(t);
      showToast('ok', 'Antenna tuning measurements updated');
    } catch (err: any) {
      showToast('err', err?.message || 'Tune failed');
    }
  };

  const handleRunCommand = async (cmd: string, label: string, timeoutMs?: number): Promise<string> => {
    try {
      const { raw } = await window.proxlab.runCommand(cmd, label, timeoutMs);
      return raw;
    } catch (err: any) {
      showToast('err', err?.message || `${label} failed`);
      return String(err?.message || err);
    }
  };

  const handleSaveScanToVault = async (scan: ScanResult, customName: string) => {
    await window.proxlab.vaultSaveCard({
      name: customName,
      frequency: scan.frequency === 'LF' ? 'LF' : 'HF',
      protocol: scan.protocol,
      uid: scan.uid,
      atqa: scan.atqa,
      sak: scan.sak,
      tags: [scan.frequency.toLowerCase(), scan.cardFamily],
      notes: `Scanned via ProxLab Studio`,
      extra: scan.extra,
    });
    await refreshVault();
    showToast('ok', `Saved "${customName}" to Card Vault`);
  };

  const handleQuickAction = async (action: string, scan: ScanResult) => {
    if (action === 'clone_t5577') {
      const cleanId = scan.uid.replace(/\s+/g, '');
      if (scan.cardFamily === 'em410x') {
        await handleRunCommand(`lf em 410x clone --id ${cleanId}`, 'Clone EM410x to T5577');
      } else if (scan.cardFamily === 'hid') {
        await handleRunCommand(`lf hid clone -r ${cleanId}`, 'Clone HID Prox to T5577');
      } else {
        setActiveTab('lf');
        return;
      }
      showToast('ok', 'Clone command finished — verify with LF Scan');
    } else if (action === 'autopwn') {
      setActiveTab('hf');
      showToast('ok', 'Switched to HF MIFARE Suite — click 1-Click Autopwn');
    } else if (action === 'mfu_dump') {
      await handleRunCommand('hf mfu dump', 'Dump NTAG / Ultralight');
      showToast('ok', 'NTAG / Ultralight dump finished');
    } else if (action === 'emulate') {
      const cleanId = scan.uid.replace(/\s+/g, '');
      if (scan.cardFamily === 'em410x') {
        await handleRunCommand(`lf em 410x sim --id ${cleanId}`, 'Simulate EM410x', 60000);
      } else if (scan.cardFamily === 'hid') {
        await handleRunCommand(`lf hid sim -r ${cleanId}`, 'Simulate HID Prox', 60000);
      } else {
        await handleRunCommand(`hf 14a sim -t 1 -u ${cleanId}`, 'Simulate ISO14443-A', 60000);
      }
    }
  };

  const handleSaveSettings = async (partial: Partial<AppSettings>) => {
    const next = await window.proxlab.saveSettings(partial);
    setSettings(next);
    await refreshVault();
    showToast('ok', 'Settings saved');
  };

  const navItems: { id: NavTab; label: string; badge?: string; icon: React.ComponentType<any> }[] = [
    { id: 'dashboard', label: 'Auto-Scan & Home', icon: LayoutDashboard },
    { id: 'lf', label: 'LF & T5577', icon: Waves },
    { id: 'hf', label: 'HF, MIFARE & Magic', icon: Radio },
    { id: 'signal', label: 'Oscilloscope & Sniff', icon: Activity },
    { id: 'vault', label: 'Card Vault & Keys', badge: String(vaultCards.length), icon: FolderArchive },
    { id: 'firmware', label: 'Flasher & Scripts', icon: Cpu },
    { id: 'explorer', label: 'All Iceman Tools', badge: String(commandTree.totalCommands || 696), icon: Layers },
  ];

  return (
    <div className="h-screen flex flex-col bg-slate-100 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 select-none">
      {/* Top Hardware Telemetry Bar */}
      <header className="h-14 px-4 border-b border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0c1220] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Radio className="w-4 h-4 text-slate-950 stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm tracking-tight">ProxLab Studio</span>
              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-500 border border-cyan-500/25">
                PM3 Easy
              </span>
            </div>
            <div className="text-[10px] text-slate-500 leading-none mt-0.5">Iceman Full Visual Workbench</div>
          </div>
        </div>

        {/* Center Live Status / Activity Pill */}
        <div className="hidden xl:flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 max-w-md">
          {activity.busy ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
              <span className="text-xs font-medium text-cyan-400 truncate">
                {activity.operation}: {activity.statusText}
              </span>
              <button
                onClick={() => window.proxlab.abortOperation()}
                className="flex items-center gap-1 ml-1 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 text-[11px] font-bold shrink-0"
              >
                <StopCircle className="w-3 h-3" /> Stop
              </button>
            </>
          ) : (
            <>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  hardware.connected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400'
                }`}
              />
              <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                {hardware.connected
                  ? `Connected • ${hardware.port}${tune?.lf125mV ? ` • LF ${(tune.lf125mV / 1000).toFixed(1)}V` : ''}${tune?.hf1356mV ? ` • HF ${(tune.hf1356mV / 1000).toFixed(1)}V` : ''}`
                  : 'Offline Mode — Plug in Proxmark3 Easy or use offline tools'}
              </span>
            </>
          )}
        </div>

        {/* Right Controls: COM Selector + Connect + Theme + Settings */}
        <div className="flex items-center gap-2">
          <select
            value={selectedPort}
            onChange={(e) => setSelectedPort(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 max-w-[190px]"
          >
            {devices.length === 0 ? (
              <option value="">No USB COM ports</option>
            ) : (
              devices.map((d) => (
                <option key={d.port} value={d.port}>
                  {d.port} {d.isProxmark ? '★ Proxmark3' : ''}
                </option>
              ))
            )}
          </select>

          {hardware.connected ? (
            <button
              onClick={handleDisconnect}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-rose-500/20 hover:text-rose-400 text-xs font-semibold transition"
            >
              <Unplug className="w-3.5 h-3.5" /> Disconnect
            </button>
          ) : (
            <button
              disabled={!selectedPort || activity.busy}
              onClick={() => handleConnect()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition"
            >
              <Plug className="w-3.5 h-3.5" /> Connect
            </button>
          )}

          <button
            onClick={() => handleSaveSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            className="p-2 rounded-xl border border-slate-300 dark:border-slate-800 hover:border-cyan-500 text-slate-500 dark:text-slate-300 transition"
            title="Toggle Dark / Light Theme"
          >
            {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setSettingsOpen(true)}
            className="p-2 rounded-xl border border-slate-300 dark:border-slate-800 hover:border-cyan-500 text-slate-500 dark:text-slate-300 transition"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Body: Left Navigation Rail + Active Workspace */}
      <div className="flex-1 flex min-h-0">
        <aside className="w-56 border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0c1220] p-3 flex flex-col justify-between shrink-0">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                    active
                      ? 'bg-gradient-to-r from-cyan-500/20 to-emerald-500/10 text-cyan-500 border border-cyan-500/30 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900/70 hover:text-slate-900 dark:hover:text-slate-100 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                        active ? 'bg-cyan-500/20 text-cyan-300' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Compact Hardware Footer Card */}
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Engine</span>
              <span className="font-mono text-emerald-400 font-semibold">Portable</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Mode</span>
              <span className="font-mono text-slate-700 dark:text-slate-300">
                {hardware.connected ? 'USB Live' : 'Offline Ready'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Vault Cards</span>
              <span className="font-mono text-cyan-400 font-semibold">{vaultCards.length}</span>
            </div>
          </div>
        </aside>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 overflow-y-auto p-6 lab-grid-bg relative">
          {/* Compact Activity Banner on smaller viewports */}
          {activity.busy && (
            <div className="xl:hidden mb-4 flex items-center justify-between px-4 py-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30">
              <div className="flex items-center gap-2 text-xs text-cyan-400 font-medium">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>
                  {activity.operation}: {activity.statusText}
                </span>
              </div>
              <button
                onClick={() => window.proxlab.abortOperation()}
                className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-400 text-xs font-bold"
              >
                Stop
              </button>
            </div>
          )}

          <div className="max-w-7xl mx-auto">
            {activeTab === 'dashboard' && (
              <DashboardView
                hardware={hardware}
                tune={tune}
                busy={activity.busy}
                radarActive={radarActive}
                onToggleRadar={() => setRadarActive((r) => !r)}
                lastScan={lastScan}
                onScan={handleScan}
                onTune={handleTune}
                onNavigate={setActiveTab}
                onSaveScanToVault={handleSaveScanToVault}
                onQuickAction={handleQuickAction}
              />
            )}

            {activeTab === 'lf' && (
              <LfWorkbenchView
                hardware={hardware}
                busy={activity.busy}
                onRunCommand={handleRunCommand}
              />
            )}

            {activeTab === 'hf' && (
              <HfWorkbenchView
                hardware={hardware}
                busy={activity.busy}
                dictionaries={dictionaries}
                vaultCards={vaultCards}
                onRunCommand={handleRunCommand}
                onVaultRefresh={refreshVault}
              />
            )}

            {activeTab === 'signal' && (
              <SignalPlotterView
                hardware={hardware}
                tune={tune}
                busy={activity.busy}
                onTune={handleTune}
                onRunCommand={handleRunCommand}
              />
            )}

            {activeTab === 'vault' && (
              <VaultView
                hardware={hardware}
                busy={activity.busy}
                cards={vaultCards}
                dictionaries={dictionaries}
                onRefresh={refreshVault}
                onRunCommand={handleRunCommand}
              />
            )}

            {activeTab === 'firmware' && (
              <FirmwareScriptsView
                hardware={hardware}
                devices={devices}
                busy={activity.busy}
                onRunCommand={handleRunCommand}
                onReconnect={handleConnect}
              />
            )}

            {activeTab === 'explorer' && (
              <CommandExplorerView
                tree={commandTree}
                hardware={hardware}
                showRdv4={settings.showRdv4Features}
                busy={activity.busy}
                onRunCommand={handleRunCommand}
              />
            )}
          </div>
        </main>
      </div>

      {/* Bottom Read-Only Collapsible Diagnostics Drawer (Collapsed by default, Zero CLI prompt) */}
      <DiagnosticsDrawer logs={logs} onClear={() => setLogs([])} />

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onSave={handleSaveSettings}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-12 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl border shadow-2xl text-xs font-semibold ${
            toast.type === 'ok'
              ? 'bg-slate-900 border-emerald-500/40 text-emerald-300'
              : 'bg-slate-900 border-rose-500/40 text-rose-300'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
