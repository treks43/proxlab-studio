export interface SerialDeviceInfo {
  port: string;
  name: string;
  deviceId: string;
  vid?: string;
  pid?: string;
  isProxmark: boolean;
  isBootloaderHint: boolean;
}

export interface HardwareInfo {
  connected: boolean;
  offlineMode: boolean;
  port: string | null;
  clientVersion: string;
  firmwareVersion: string;
  platform: string;
  mcu: string;
  flashSizeKB: number | null;
  isRdv4: boolean;
  isEasy: boolean;
  fpgaLf: string;
  fpgaHf: string;
  smartcardPresent: boolean;
  flashMemPresent: boolean;
  btPresent: boolean;
  bootloaderWarning?: string;
}

export interface AntennaTune {
  lf125mV: number | null;
  lf134mV: number | null;
  lfPeakFreqKhz: number | null;
  lfPeakmV: number | null;
  hf1356mV: number | null;
  lfStatus: 'optimal' | 'weak' | 'unusable' | 'unknown';
  hfStatus: 'optimal' | 'weak' | 'unusable' | 'unknown';
  timestamp: string;
  raw?: string;
}

export interface ScanResult {
  found: boolean;
  frequency: 'LF' | 'HF' | 'UNKNOWN';
  protocol: string;
  cardFamily: string;
  uid: string;
  atqa?: string;
  sak?: string;
  ats?: string;
  chip?: string;
  magicType?: string;
  extra: Record<string, string>;
  cloneTargets: string[];
  recommendedActions: string[];
  raw: string;
  timestamp: string;
}

export interface MifareSectorKey {
  sector: number;
  keyA: string | null;
  keyB: string | null;
  foundA: boolean;
  foundB: boolean;
}

export interface MifareAttackResult {
  success: boolean;
  uid?: string;
  cardType?: string;
  sectors: MifareSectorKey[];
  dumpBinPath?: string;
  dumpJsonPath?: string;
  keysFilePath?: string;
  summary: string;
  raw: string;
}

export interface T55xxInfo {
  detected: boolean;
  chipType: string;
  modulation: string;
  bitrate: string;
  passwordMode: boolean;
  inverted: boolean;
  blocks: { block: number; hex: string; ascii: string; page: number }[];
  raw: string;
}

export interface TraceFrame {
  index: number;
  start: string;
  end: string;
  src: 'Rdr' | 'Tag' | 'Info';
  data: string;
  crcOk: boolean | null;
  annotation: string;
}

export interface VaultCard {
  id: string;
  name: string;
  frequency: 'LF' | 'HF';
  protocol: string;
  uid: string;
  atqa?: string;
  sak?: string;
  tags: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  dumpFile?: string;
  keysFile?: string;
  sizeBytes?: number;
  extra?: Record<string, string>;
}

export interface DictionaryInfo {
  name: string;
  path: string;
  source: 'bundled' | 'custom';
  keyCount: number;
  sizeBytes: number;
}

export interface ScriptInfo {
  name: string;
  type: 'lua' | 'py' | 'cmd';
  path: string;
  description: string;
  category: string;
}

export interface CommandOptionDef {
  short: string;
  long: string;
  flag: string;
  argSpec: string;
  inputType: 'boolean' | 'text' | 'hex' | 'number' | 'file';
  description: string;
}

export interface CommandDef {
  category: string;
  categoryLabel: string;
  group: string;
  command: string;
  description: string;
  offline?: boolean;
  rdv4Only?: boolean;
  usage?: string;
  options: CommandOptionDef[];
  examples?: string[];
}

export interface CommandTreeData {
  generatedAt: string;
  totalCommands: number;
  categories: { id: string; label: string; rdv4Only?: boolean }[];
  commands: CommandDef[];
}

export interface AppSettings {
  vaultPath: string;
  runtimeMode: 'bundled' | 'custom';
  customRuntimePath: string;
  showRdv4Features: boolean;
  autoConnect: boolean;
  autoTuneOnConnect: boolean;
  tapRadarIntervalMs: number;
  theme: 'dark' | 'light';
}

export interface DiagnosticLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'success' | 'warn' | 'error' | 'stream';
  operation: string;
  message: string;
}

export interface ActivityEvent {
  busy: boolean;
  operation: string;
  statusText: string;
  progress?: number;
}

export type NavTab =
  | 'dashboard'
  | 'lf'
  | 'hf'
  | 'signal'
  | 'vault'
  | 'firmware'
  | 'explorer';

declare global {
  interface Window {
    proxlab: {
      getSerialDevices: () => Promise<SerialDeviceInfo[]>;
      connect: (port: string | null) => Promise<HardwareInfo>;
      disconnect: () => Promise<void>;
      getHardwareInfo: () => Promise<HardwareInfo>;
      runAntennaTune: () => Promise<AntennaTune>;
      abortOperation: () => Promise<void>;
      autoScan: (mode: 'auto' | 'lf' | 'hf') => Promise<ScanResult>;
      runCommand: (command: string, operation?: string, timeoutMs?: number) => Promise<{ raw: string }>;
      runMifareAttack: (opts: {
        attack: 'autopwn' | 'chk' | 'fchk' | 'darkside' | 'nested' | 'hardnested' | 'staticnested' | 'mfkey32';
        cardSize?: '1k' | '2k' | '4k' | 'mini';
        dictName?: string;
        knownKey?: string;
        knownSector?: number;
        knownKeyType?: 'A' | 'B';
        targetSector?: number;
        targetKeyType?: 'A' | 'B';
      }) => Promise<MifareAttackResult>;
      runT55xxDetect: () => Promise<T55xxInfo>;
      runT55xxDump: (password?: string) => Promise<T55xxInfo>;
      captureWaveform: (samples?: number) => Promise<{ samples: number[]; raw: string }>;
      getTraceList: (protocol: string) => Promise<{ frames: TraceFrame[]; raw: string }>;
      getCommandTree: () => Promise<CommandTreeData>;
      listScripts: () => Promise<ScriptInfo[]>;
      getBundledFirmware: () => Promise<{
        bootrom: { path: string; sizeKB: number } | null;
        fullimage: { path: string; sizeKB: number } | null;
      }>;
      flashFirmware: (opts: {
        port: string;
        bootromPath?: string;
        fullimagePath?: string;
        unlockBootloader?: boolean;
      }) => Promise<{ success: boolean; output: string }>;
      vaultListCards: () => Promise<VaultCard[]>;
      vaultSaveCard: (card: any) => Promise<VaultCard>;
      vaultDeleteCard: (id: string) => Promise<boolean>;
      vaultImportFile: (filePath?: string) => Promise<VaultCard | null>;
      vaultReadDump: (filePath: string) => Promise<{ blocks: string[]; sizeBytes: number; format: string; fullPath: string }>;
      vaultSaveDump: (filePath: string, blocks: string[]) => Promise<{ fullPath: string; sizeBytes: number }>;
      vaultOpenFolder: () => Promise<void>;
      listDictionaries: () => Promise<DictionaryInfo[]>;
      readDictionary: (filePath: string) => Promise<string[]>;
      saveCustomDictionary: (name: string, lines: string[]) => Promise<DictionaryInfo>;
      pickFile: (filters?: { name: string; extensions: string[] }[]) => Promise<string | null>;
      pickFolder: () => Promise<string | null>;
      getSettings: () => Promise<AppSettings>;
      saveSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
      onDevices: (cb: (devices: SerialDeviceInfo[]) => void) => () => void;
      onHardware: (cb: (hw: HardwareInfo) => void) => () => void;
      onTune: (cb: (tune: AntennaTune) => void) => () => void;
      onActivity: (cb: (act: ActivityEvent) => void) => () => void;
      onLog: (cb: (entry: DiagnosticLogEntry) => void) => () => void;
    };
  }
}
