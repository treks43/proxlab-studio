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
  dumpFile?: string; // relative path inside vault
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
  rdv4Only?: boolean;
  usage?: string;
  longDescription?: string;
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
