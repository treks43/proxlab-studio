import { app } from 'electron';
import { ChildProcessWithoutNullStreams, spawn } from 'child_process';
import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';
import {
  ActivityEvent,
  AntennaTune,
  CommandTreeData,
  DiagnosticLogEntry,
  HardwareInfo,
  ScriptInfo,
} from '../types';
import {
  parseAntennaTune,
  parseHardwareVersion,
  stripAnsi,
  translateLineToStatus,
} from './parsers';

interface QueuedCommand {
  id: number;
  command: string;
  operation: string;
  marker: string;
  timeoutMs: number;
  resolve: (output: string) => void;
  reject: (err: Error) => void;
}

export class Pm3Engine extends EventEmitter {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private runtimeDir: string;
  private workDir: string;
  private currentPort: string | null = null;
  private isConnected = false;
  private isOffline = true;
  private buffer = '';
  private cmdCounter = 0;
  private queue: QueuedCommand[] = [];
  private activeCmd: QueuedCommand | null = null;
  private activeTimer: NodeJS.Timeout | null = null;
  private logCounter = 0;
  private connecting = false;

  private hardwareInfo: HardwareInfo = {
    connected: false,
    offlineMode: true,
    port: null,
    clientVersion: 'Iceman / RRG Portable',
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

  private lastTune: AntennaTune | null = null;

  constructor(customRuntimePath?: string, workDir?: string) {
    super();
    this.runtimeDir = this.resolveRuntimeDir(customRuntimePath);
    this.workDir = workDir || path.join(app.getPath('userData'), 'pm3-work');
    fs.mkdirSync(this.workDir, { recursive: true });
    fs.mkdirSync(path.join(this.workDir, '.proxmark3', 'logs'), { recursive: true });
  }

  public resolveRuntimeDir(customPath?: string): string {
    if (customPath && fs.existsSync(path.join(customPath, 'proxmark3.exe'))) {
      return customPath;
    }
    const candidates = [
      path.join(process.resourcesPath || '', 'pm3-runtime'),
      path.join(app.getAppPath(), 'pm3-runtime'),
      path.resolve('pm3-runtime'),
    ];
    for (const c of candidates) {
      if (c && fs.existsSync(path.join(c, 'proxmark3.exe'))) {
        return c;
      }
    }
    return candidates[candidates.length - 1];
  }

  public setRuntimeDir(customPath?: string) {
    this.runtimeDir = this.resolveRuntimeDir(customPath);
  }

  public setWorkDir(dir: string) {
    this.workDir = dir;
    fs.mkdirSync(this.workDir, { recursive: true });
    fs.mkdirSync(path.join(this.workDir, '.proxmark3', 'logs'), { recursive: true });
  }

  public getRuntimeDir(): string {
    return this.runtimeDir;
  }

  public getHardwareInfo(): HardwareInfo {
    return this.hardwareInfo;
  }

  public getLastTune(): AntennaTune | null {
    return this.lastTune;
  }

  private emitLog(level: DiagnosticLogEntry['level'], operation: string, message: string) {
    const entry: DiagnosticLogEntry = {
      id: `${Date.now()}-${++this.logCounter}`,
      timestamp: new Date().toLocaleTimeString(),
      level,
      operation,
      message,
    };
    this.emit('log', entry);
  }

  private emitActivity(event: ActivityEvent) {
    this.emit('activity', event);
  }

  private getExePath(): string {
    return path.join(this.runtimeDir, 'proxmark3.exe');
  }

  private buildEnv(): NodeJS.ProcessEnv {
    return {
      ...process.env,
      PATH: `${this.runtimeDir};C:\\Windows\\System32;C:\\Windows`,
      HOME: this.workDir,
      USERPROFILE: this.workDir,
      QT_QPA_PLATFORM: 'offscreen',
      QT_QPA_PLATFORM_PLUGIN_PATH: path.join(this.runtimeDir, 'platforms'),
    };
  }

  public async connect(port: string | null, autoTune = true): Promise<HardwareInfo> {
    if (this.connecting) {
      return this.hardwareInfo;
    }
    this.connecting = true;
    try {
      return await this.connectInternal(port, autoTune);
    } finally {
      this.connecting = false;
    }
  }

  private async connectInternal(port: string | null, autoTune = true): Promise<HardwareInfo> {
    await this.disconnect();

    const exe = this.getExePath();
    if (!fs.existsSync(exe)) {
      throw new Error(`Bundled Proxmark3 binary not found at ${exe}`);
    }

    const tryPorts = port ? [port, port.startsWith('\\\\.\\') ? port : `\\\\.\\${port}`] : [null];
    let connectedOk = false;
    let bootWarning: string | undefined;

    for (const candidatePort of tryPorts) {
      const modeLabel = candidatePort ? `Connecting to ${port}...` : 'Starting offline engine...';
      this.emitActivity({ busy: true, operation: 'Device Connection', statusText: modeLabel });
      this.emitLog('info', 'Connect', modeLabel);

      const ok = await this.spawnProcess(candidatePort);
      if (ok) {
        connectedOk = Boolean(candidatePort);
        this.currentPort = port;
        this.isConnected = connectedOk;
        this.isOffline = !connectedOk;
        break;
      } else if (candidatePort) {
        bootWarning =
          `Detected Proxmark3 USB port (${port}), but Iceman handshake timed out. ` +
          `Your Proxmark3 Easy may be running factory/older firmware or waiting in bootloader mode. ` +
          `Use the Firmware Flasher tab to flash the bundled Iceman firmware.`;
      }
    }

    // If hardware handshake failed on a plugged COM port, boot offline engine so GUI tools remain usable
    if (port && !connectedOk) {
      this.emitLog('warn', 'Connect', bootWarning || 'Could not communicate with Proxmark3 on ' + port);
      await this.spawnProcess(null);
      this.currentPort = port;
      this.isConnected = false;
      this.isOffline = true;
    }

    try {
      const verOut = await this.runCommand('hw version', 'Query Hardware', 8000);
      this.hardwareInfo = parseHardwareVersion(verOut, this.currentPort, this.isConnected);
      if (bootWarning && !this.isConnected) {
        this.hardwareInfo.bootloaderWarning = bootWarning;
      }
    } catch {
      this.hardwareInfo = {
        ...this.hardwareInfo,
        connected: this.isConnected,
        offlineMode: this.isOffline,
        port: this.currentPort,
        bootloaderWarning: bootWarning,
      };
    }

    this.emit('hardware', this.hardwareInfo);

    if (this.isConnected && autoTune) {
      try {
        await this.runAntennaTune();
      } catch {
        // non-fatal
      }
    }

    this.emitActivity({ busy: false, operation: '', statusText: 'Ready' });
    return this.hardwareInfo;
  }

  private spawnProcess(port: string | null): Promise<boolean> {
    return new Promise((resolve) => {
      const exe = this.getExePath();
      const args = port ? ['-f', '-p', port] : ['-f'];
      const proc = spawn(exe, args, {
        cwd: this.runtimeDir,
        env: this.buildEnv(),
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

      let settled = false;
      let startupBuf = '';
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(startupTimer);
        if (!ok) {
          try { proc.kill(); } catch {}
        } else {
          this.proc = proc;
          this.attachProcessListeners(proc);
        }
        resolve(ok);
      };

      const startupTimer = setTimeout(() => {
        // If offline mode or prompt didn't match exact pattern, check if process is alive
        if (!proc.killed && proc.exitCode === null && !startupBuf.includes('ERROR: cannot communicate')) {
          finish(true);
        } else {
          finish(false);
        }
      }, port ? 7000 : 3500);

      const onData = (chunk: Buffer) => {
        const text = stripAnsi(chunk.toString('utf8'));
        startupBuf += text;
        if (text.includes('ERROR: cannot communicate with the Proxmark') || text.includes('ERROR: invalid serial port')) {
          finish(false);
          return;
        }
        if (text.includes('pm3 -->') || text.includes('[usb]') || text.includes('[offline]')) {
          finish(true);
        }
      };

      proc.stdout.on('data', onData);
      proc.stderr.on('data', onData);
      proc.on('exit', () => {
        if (!settled) finish(false);
      });
      proc.on('error', () => {
        if (!settled) finish(false);
      });
    });
  }

  private attachProcessListeners(proc: ChildProcessWithoutNullStreams) {
    proc.stdout.removeAllListeners('data');
    proc.stderr.removeAllListeners('data');

    const handleChunk = (chunk: Buffer) => {
      const text = stripAnsi(chunk.toString('utf8'));
      this.buffer += text;

      const lines = text.split('\n');
      for (const l of lines) {
        const trimmed = l.trim();
        if (!trimmed || trimmed.includes('__PROXLAB_DONE_')) continue;
        if (/unknown command::\s*0x02(28|1d|25)/i.test(trimmed)) {
          this.hardwareInfo = {
            ...this.hardwareInfo,
            bootloaderWarning:
              'Your Proxmark3 Easy firmware is a stripped 256 KB build (SKIP_LF=1) with LF commands disabled! ' +
              'Your AT91SAM7S512 chip has 512 KB flash — open the Firmware Flasher tab to flash the full LF + HF Iceman firmware.',
          };
          this.emit('hardware', this.hardwareInfo);
        }
        this.emitLog('stream', this.activeCmd?.operation || 'Engine', trimmed);
        const friendly = translateLineToStatus(trimmed);
        if (friendly && this.activeCmd) {
          this.emitActivity({
            busy: true,
            operation: this.activeCmd.operation,
            statusText: friendly,
          });
        }
      }

      this.checkActiveMarker();
    };

    proc.stdout.on('data', handleChunk);
    proc.stderr.on('data', handleChunk);
    proc.on('exit', () => {
      if (this.proc === proc) {
        this.proc = null;
        this.isConnected = false;
        this.isOffline = true;
        if (this.activeCmd) {
          const cmd = this.activeCmd;
          this.activeCmd = null;
          if (this.activeTimer) clearTimeout(this.activeTimer);
          cmd.resolve(this.buffer);
        }
        this.hardwareInfo = { ...this.hardwareInfo, connected: false, offlineMode: true };
        this.emit('hardware', this.hardwareInfo);
        this.emitActivity({ busy: false, operation: '', statusText: 'Session ended' });
      }
    });
  }

  private checkActiveMarker() {
    if (!this.activeCmd) return;
    const marker = this.activeCmd.marker;
    const idx = this.buffer.indexOf(marker);
    if (idx !== -1) {
      const output = this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + marker.length);
      const finished = this.activeCmd;
      this.activeCmd = null;
      if (this.activeTimer) {
        clearTimeout(this.activeTimer);
        this.activeTimer = null;
      }
      finished.resolve(output);
      this.processQueue();
    }
  }

  public runCommand(command: string, operation = 'Operation', timeoutMs = 45000): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.proc || this.proc.killed) {
        reject(new Error('Proxmark3 engine is not running'));
        return;
      }
      const id = ++this.cmdCounter;
      const marker = `__PROXLAB_DONE_${id}__`;
      this.queue.push({ id, command, operation, marker, timeoutMs, resolve, reject });
      if (!this.activeCmd) {
        this.processQueue();
      }
    });
  }

  private processQueue() {
    if (this.activeCmd || this.queue.length === 0) {
      if (!this.activeCmd) {
        this.emitActivity({ busy: false, operation: '', statusText: 'Ready' });
      }
      return;
    }
    const next = this.queue.shift()!;
    this.activeCmd = next;
    this.buffer = '';
    this.emitActivity({
      busy: true,
      operation: next.operation,
      statusText: `Running ${next.operation}...`,
    });
    this.emitLog('info', next.operation, `Executing: ${next.command}`);

    this.activeTimer = setTimeout(() => {
      if (this.activeCmd && this.activeCmd.id === next.id) {
        const partial = this.buffer;
        this.activeCmd = null;
        this.activeTimer = null;
        this.emitLog('warn', next.operation, `Operation reached timeout (${Math.round(next.timeoutMs / 1000)}s)`);
        next.resolve(partial);
        this.processQueue();
      }
    }, next.timeoutMs);

    try {
      this.proc?.stdin.write(`${next.command}\nrem ${next.marker}\n`);
    } catch (err) {
      this.activeCmd = null;
      if (this.activeTimer) clearTimeout(this.activeTimer);
      next.reject(err as Error);
      this.processQueue();
    }
  }

  public async abortCurrentOperation(): Promise<void> {
    const port = this.isConnected ? this.currentPort : null;
    this.queue.forEach((q) => q.reject(new Error('Operation cancelled by user')));
    this.queue = [];
    if (this.activeCmd) {
      const cmd = this.activeCmd;
      this.activeCmd = null;
      if (this.activeTimer) clearTimeout(this.activeTimer);
      cmd.resolve(this.buffer + '\n[!] Cancelled by user');
    }
    this.emitLog('warn', 'Abort', 'Stopping current operation and resetting session...');
    await this.disconnect();
    await this.connect(port, false);
  }

  public async disconnect(): Promise<void> {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    if (this.proc) {
      const p = this.proc;
      this.proc = null;
      try { p.stdin.write('quit\n'); } catch {}
      setTimeout(() => {
        try { if (!p.killed) p.kill(); } catch {}
      }, 250);
    }
    this.isConnected = false;
    this.isOffline = true;
    this.activeCmd = null;
    this.queue = [];
  }

  public async runAntennaTune(): Promise<AntennaTune> {
    const out = await this.runCommand('hw tune', 'Antenna Health Tune', 15000);
    const tune = parseAntennaTune(out);
    this.lastTune = tune;
    this.emit('tune', tune);
    return tune;
  }

  public async captureLfWaveform(samples = 10000): Promise<{ samples: number[]; raw: string }> {
    // Iceman `data save -f <name>` appends `.pm3` automatically!
    const baseFile = path.join(this.workDir, 'live_capture');
    const pm3File = `${baseFile}.pm3`;
    try { if (fs.existsSync(pm3File)) fs.unlinkSync(pm3File); } catch {}

    let raw = '';
    if (this.isConnected) {
      raw = await this.runCommand(`lf read -s ${samples}`, 'Capture LF Signal', 20000);
      await this.runCommand(`data save -f "${baseFile.replace(/\\/g, '/')}"`, 'Export Waveform Samples', 10000);
    }

    const parsedSamples: number[] = [];
    if (fs.existsSync(pm3File)) {
      const content = fs.readFileSync(pm3File, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const v = parseInt(line.trim(), 10);
        if (!Number.isNaN(v)) parsedSamples.push(v);
      }
    }
    return { samples: parsedSamples, raw };
  }

  public getCommandTree(): CommandTreeData {
    const treePath = path.join(this.runtimeDir, 'command-tree.json');
    if (fs.existsSync(treePath)) {
      try {
        return JSON.parse(fs.readFileSync(treePath, 'utf8'));
      } catch {
        // fallback below
      }
    }
    return { generatedAt: '', totalCommands: 0, categories: [], commands: [] };
  }

  public listBundledScripts(): ScriptInfo[] {
    const scripts: ScriptInfo[] = [];
    const scanDir = (sub: string, type: 'lua' | 'py' | 'cmd', ext: string) => {
      const dir = path.join(this.runtimeDir, sub);
      if (!fs.existsSync(dir)) return;
      for (const file of fs.readdirSync(dir)) {
        if (!file.toLowerCase().endsWith(ext)) continue;
        const fullPath = path.join(dir, file);
        let desc = '';
        try {
          const head = fs.readFileSync(fullPath, 'utf8').slice(0, 1400);
          const descMatch =
            head.match(/desc\s*=\s*\[\[([\s\S]*?)\]\]/) ||
            head.match(/description\s*=\s*['"]([^'"]+)['"]/i) ||
            head.match(/"""([\s\S]*?)"""/) ||
            head.match(/^--\s*(.+)$/m) ||
            head.match(/^#\s*(.+)$/m);
          if (descMatch) {
            desc = descMatch[1].replace(/\s+/g, ' ').trim().slice(0, 180);
          }
        } catch {}
        const name = file.replace(new RegExp(`\\${ext}$`, 'i'), '');
        let category = 'General';
        if (/^hf_|mifare|mf_|ntag|iclass|desfire|emv|felica|iso14/i.test(name)) category = 'HF / MIFARE';
        else if (/^lf_|t55|em4|hid|indala|awid/i.test(name)) category = 'LF / T55xx';
        else if (/calc|format|convert|dump|key/i.test(name)) category = 'Crypto & Utilities';
        scripts.push({
          name,
          type,
          path: fullPath,
          description: desc || `Iceman ${type.toUpperCase()} automation script`,
          category,
        });
      }
    };
    scanDir('luascripts', 'lua', '.lua');
    scanDir('pyscripts', 'py', '.py');
    scanDir('cmdscripts', 'cmd', '.cmd');
    scripts.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    return scripts;
  }

  public getBundledFirmwareImages(): { bootrom: { path: string; sizeKB: number } | null; fullimage: { path: string; sizeKB: number } | null } {
    const fwDir = path.join(this.runtimeDir, 'firmware');
    const boot = path.join(fwDir, 'bootrom.elf');
    const full = path.join(fwDir, 'fullimage.elf');
    return {
      bootrom: fs.existsSync(boot) ? { path: boot, sizeKB: Math.round(fs.statSync(boot).size / 1024) } : null,
      fullimage: fs.existsSync(full) ? { path: full, sizeKB: Math.round(fs.statSync(full).size / 1024) } : null,
    };
  }

  public async flashFirmware(opts: {
    port: string;
    bootromPath?: string;
    fullimagePath?: string;
    unlockBootloader?: boolean;
  }): Promise<{ success: boolean; output: string }> {
    // Must release COM port before flashing!
    await this.disconnect();
    this.emitActivity({ busy: true, operation: 'Firmware Flasher', statusText: `Flashing Proxmark3 on ${opts.port}...` });

    const args: string[] = ['-f', '-p', opts.port, '--flash'];
    if (opts.unlockBootloader) {
      args.push('--unlock-bootloader');
    }
    if (opts.bootromPath) {
      args.push('--image', opts.bootromPath);
    }
    if (opts.fullimagePath) {
      args.push('--image', opts.fullimagePath);
    }

    return new Promise((resolve) => {
      const proc = spawn(this.getExePath(), args, {
        cwd: this.runtimeDir,
        env: this.buildEnv(),
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

      let fullOut = '';
      const onChunk = (c: Buffer) => {
        const text = stripAnsi(c.toString('utf8'));
        fullOut += text;
        for (const line of text.split('\n')) {
          const t = line.trim();
          if (!t) continue;
          this.emitLog('stream', 'Flasher', t);
          const friendly = translateLineToStatus(t);
          if (friendly) {
            this.emitActivity({ busy: true, operation: 'Firmware Flasher', statusText: friendly });
          }
        }
      };

      proc.stdout.on('data', onChunk);
      proc.stderr.on('data', onChunk);
      proc.on('exit', (code) => {
        const ok = code === 0 && /All done|Have a nice day|Finished/i.test(fullOut);
        this.emitActivity({ busy: false, operation: '', statusText: ok ? 'Flash complete!' : 'Flash finished with warnings' });
        resolve({ success: ok, output: fullOut });
      });
      proc.on('error', (err) => {
        this.emitActivity({ busy: false, operation: '', statusText: 'Flash failed' });
        resolve({ success: false, output: String(err) });
      });
    });
  }
}
