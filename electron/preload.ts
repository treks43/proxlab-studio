import { contextBridge, ipcRenderer } from 'electron';
import {
  ActivityEvent,
  AntennaTune,
  AppSettings,
  CommandTreeData,
  DiagnosticLogEntry,
  DictionaryInfo,
  HardwareInfo,
  MifareAttackResult,
  ScanResult,
  ScriptInfo,
  SerialDeviceInfo,
  T55xxInfo,
  TraceFrame,
  VaultCard,
} from './types';

const api = {
  // Connection & Hardware
  getSerialDevices: (): Promise<SerialDeviceInfo[]> => ipcRenderer.invoke('pm3:devices'),
  connect: (port: string | null): Promise<HardwareInfo> => ipcRenderer.invoke('pm3:connect', port),
  disconnect: (): Promise<void> => ipcRenderer.invoke('pm3:disconnect'),
  getHardwareInfo: (): Promise<HardwareInfo> => ipcRenderer.invoke('pm3:hardware'),
  runAntennaTune: (): Promise<AntennaTune> => ipcRenderer.invoke('pm3:tune'),
  abortOperation: (): Promise<void> => ipcRenderer.invoke('pm3:abort'),

  // Smart Scan & Workflows
  autoScan: (mode: 'auto' | 'lf' | 'hf'): Promise<ScanResult> => ipcRenderer.invoke('pm3:scan', mode),
  runCommand: (command: string, operation?: string, timeoutMs?: number): Promise<{ raw: string }> =>
    ipcRenderer.invoke('pm3:run', command, operation, timeoutMs),

  // MIFARE / HF Structured Helpers
  runMifareAttack: (opts: {
    attack: 'autopwn' | 'chk' | 'fchk' | 'darkside' | 'nested' | 'hardnested' | 'staticnested' | 'mfkey32';
    cardSize?: '1k' | '2k' | '4k' | 'mini';
    dictName?: string;
    knownKey?: string;
    knownSector?: number;
    knownKeyType?: 'A' | 'B';
    targetSector?: number;
    targetKeyType?: 'A' | 'B';
    customFilePrefix?: string;
  }): Promise<MifareAttackResult> => ipcRenderer.invoke('pm3:mifare-attack', opts),

  // LF / T55xx Structured Helpers
  runT55xxDetect: (): Promise<T55xxInfo> => ipcRenderer.invoke('pm3:t55xx-detect'),
  runT55xxDump: (password?: string): Promise<T55xxInfo> => ipcRenderer.invoke('pm3:t55xx-dump', password),

  // Signal Plotter & Trace Sniffer
  captureWaveform: (samples?: number): Promise<{ samples: number[]; raw: string }> =>
    ipcRenderer.invoke('pm3:waveform', samples),
  getTraceList: (protocol: string): Promise<{ frames: TraceFrame[]; raw: string }> =>
    ipcRenderer.invoke('pm3:trace-list', protocol),

  // Command Explorer & Scripts
  getCommandTree: (): Promise<CommandTreeData> => ipcRenderer.invoke('pm3:command-tree'),
  listScripts: (): Promise<ScriptInfo[]> => ipcRenderer.invoke('pm3:scripts'),

  // Firmware Flasher
  getBundledFirmware: (): Promise<{
    bootrom: { path: string; sizeKB: number } | null;
    fullimage: { path: string; sizeKB: number } | null;
  }> => ipcRenderer.invoke('pm3:bundled-firmware'),
  flashFirmware: (opts: {
    port: string;
    bootromPath?: string;
    fullimagePath?: string;
    unlockBootloader?: boolean;
  }): Promise<{ success: boolean; output: string }> => ipcRenderer.invoke('pm3:flash', opts),

  // Vault & Dictionaries
  vaultListCards: (): Promise<VaultCard[]> => ipcRenderer.invoke('vault:list'),
  vaultSaveCard: (card: any): Promise<VaultCard> => ipcRenderer.invoke('vault:save', card),
  vaultDeleteCard: (id: string): Promise<boolean> => ipcRenderer.invoke('vault:delete', id),
  vaultImportFile: (filePath?: string): Promise<VaultCard | null> => ipcRenderer.invoke('vault:import', filePath),
  vaultReadDump: (filePath: string): Promise<{ blocks: string[]; sizeBytes: number; format: string; fullPath: string }> =>
    ipcRenderer.invoke('vault:read-dump', filePath),
  vaultSaveDump: (filePath: string, blocks: string[]): Promise<{ fullPath: string; sizeBytes: number }> =>
    ipcRenderer.invoke('vault:save-dump', filePath, blocks),
  vaultOpenFolder: (): Promise<void> => ipcRenderer.invoke('vault:open-folder'),
  listDictionaries: (): Promise<DictionaryInfo[]> => ipcRenderer.invoke('vault:dictionaries'),
  readDictionary: (filePath: string): Promise<string[]> => ipcRenderer.invoke('vault:read-dict', filePath),
  saveCustomDictionary: (name: string, lines: string[]): Promise<DictionaryInfo> =>
    ipcRenderer.invoke('vault:save-dict', name, lines),

  // Dialogs & Settings
  pickFile: (filters?: { name: string; extensions: string[] }[]): Promise<string | null> =>
    ipcRenderer.invoke('dialog:open-file', filters),
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:open-folder'),
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  saveSettings: (partial: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:save', partial),

  // Event Subscriptions
  onDevices: (cb: (devices: SerialDeviceInfo[]) => void) => {
    const fn = (_: any, d: SerialDeviceInfo[]) => cb(d);
    ipcRenderer.on('pm3:devices', fn);
    return () => ipcRenderer.removeListener('pm3:devices', fn);
  },
  onHardware: (cb: (hw: HardwareInfo) => void) => {
    const fn = (_: any, hw: HardwareInfo) => cb(hw);
    ipcRenderer.on('pm3:hardware', fn);
    return () => ipcRenderer.removeListener('pm3:hardware', fn);
  },
  onTune: (cb: (tune: AntennaTune) => void) => {
    const fn = (_: any, t: AntennaTune) => cb(t);
    ipcRenderer.on('pm3:tune', fn);
    return () => ipcRenderer.removeListener('pm3:tune', fn);
  },
  onActivity: (cb: (act: ActivityEvent) => void) => {
    const fn = (_: any, a: ActivityEvent) => cb(a);
    ipcRenderer.on('pm3:activity', fn);
    return () => ipcRenderer.removeListener('pm3:activity', fn);
  },
  onLog: (cb: (entry: DiagnosticLogEntry) => void) => {
    const fn = (_: any, e: DiagnosticLogEntry) => cb(e);
    ipcRenderer.on('pm3:log', fn);
    return () => ipcRenderer.removeListener('pm3:log', fn);
  },
};

contextBridge.exposeInMainWorld('proxlab', api);

export type ProxLabApi = typeof api;
