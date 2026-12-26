import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import path from 'path';
import { Pm3Engine } from './pm3/engine';
import {
  parseCardScan,
  parseMifareAttackOutput,
  parseT55xxOutput,
  parseTraceOutput,
} from './pm3/parsers';
import { UsbWatcher } from './pm3/usbWatcher';
import { loadSettings, saveSettings } from './settings';
import { AppSettings, SerialDeviceInfo } from './types';
import { VaultManager } from './vault/vaultManager';

let mainWindow: BrowserWindow | null = null;
let engine: Pm3Engine;
let usbWatcher: UsbWatcher;
let vaultManager: VaultManager;
let currentSettings: AppSettings;

function sendToRenderer(channel: string, payload: unknown) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1120,
    minHeight: 720,
    backgroundColor: '#090d16',
    title: 'ProxLab Studio — Proxmark3 Easy & Iceman Workbench',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
  if (!app.isPackaged && process.env.NODE_ENV !== 'production') {
    mainWindow.loadURL(devUrl).catch(() => {
      mainWindow?.loadFile(path.join(__dirname, '../dist/index.html'));
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers() {
  ipcMain.handle('pm3:devices', () => usbWatcher.poll());
  ipcMain.handle('pm3:connect', (_e, port: string | null) =>
    engine.connect(port, currentSettings.autoTuneOnConnect)
  );
  ipcMain.handle('pm3:disconnect', async () => {
    await engine.disconnect();
    await engine.connect(null, false);
  });
  ipcMain.handle('pm3:hardware', () => engine.getHardwareInfo());
  ipcMain.handle('pm3:tune', () => engine.runAntennaTune());
  ipcMain.handle('pm3:abort', () => engine.abortCurrentOperation());

  ipcMain.handle('pm3:scan', async (_e, mode: 'auto' | 'lf' | 'hf') => {
    const cmd = mode === 'lf' ? 'lf search' : mode === 'hf' ? 'hf search' : 'auto';
    const label = mode === 'lf' ? 'LF Card Search' : mode === 'hf' ? 'HF Card Search' : 'Smart Auto-Scan';
    const raw = await engine.runCommand(cmd, label, 25000);
    return parseCardScan(raw);
  });

  ipcMain.handle('pm3:run', async (_e, command: string, operation?: string, timeoutMs?: number) => {
    const raw = await engine.runCommand(command, operation || 'Iceman Operation', timeoutMs || 60000);
    return { raw };
  });

  ipcMain.handle('pm3:mifare-attack', async (_e, opts) => {
    const sizeFlag =
      opts.cardSize === '4k'
        ? '--4k'
        : opts.cardSize === '2k'
          ? '--2k'
          : opts.cardSize === 'mini'
            ? '--mini'
            : '--1k';
    const dictArg = opts.dictName ? `-f "${opts.dictName}"` : '';
    let cmd = '';
    let label = 'MIFARE Attack';
    let timeout = 180000;

    switch (opts.attack) {
      case 'autopwn':
        cmd = `hf mf autopwn ${sizeFlag} ${dictArg}`.trim();
        label = 'MIFARE Autopwn';
        timeout = 240000;
        break;
      case 'fchk':
        cmd = `hf mf fchk ${sizeFlag} ${dictArg}`.trim();
        label = 'Fast Key Dictionary Check';
        timeout = 120000;
        break;
      case 'chk':
        cmd = `hf mf chk ${sizeFlag} ${dictArg}`.trim();
        label = 'Key Dictionary Check';
        timeout = 120000;
        break;
      case 'darkside':
        cmd = 'hf mf darkside';
        label = 'Darkside Key Recovery';
        timeout = 180000;
        break;
      case 'nested':
        cmd = `hf mf nested ${sizeFlag} --blk ${(opts.knownSector || 0) * 4} -${(opts.knownKeyType || 'A').toLowerCase()} -k ${opts.knownKey || 'FFFFFFFFFFFF'}`;
        label = 'Nested Attack';
        timeout = 180000;
        break;
      case 'hardnested':
        cmd = `hf mf hardnested --blk ${(opts.knownSector || 0) * 4} -${(opts.knownKeyType || 'A').toLowerCase()} -k ${opts.knownKey || 'FFFFFFFFFFFF'} --tblk ${(opts.targetSector || 1) * 4} --t${(opts.targetKeyType || 'A').toLowerCase()}`;
        label = 'Hardnested Attack';
        timeout = 300000;
        break;
      case 'staticnested':
        cmd = `hf mf staticnested ${sizeFlag} --blk ${(opts.knownSector || 0) * 4} -${(opts.knownKeyType || 'A').toLowerCase()} -k ${opts.knownKey || 'FFFFFFFFFFFF'}`;
        label = 'StaticNested Attack';
        timeout = 120000;
        break;
      case 'mfkey32':
        cmd = 'hf mf mfkey32';
        label = 'MFKey32 Nonce Recovery';
        timeout = 60000;
        break;
    }

    const raw = await engine.runCommand(cmd, label, timeout);
    return parseMifareAttackOutput(raw);
  });

  ipcMain.handle('pm3:t55xx-detect', async () => {
    const raw = await engine.runCommand('lf t55xx detect', 'T55xx Chip Detect', 12000);
    return parseT55xxOutput(raw);
  });

  ipcMain.handle('pm3:t55xx-dump', async (_e, password?: string) => {
    const cmd = password && password.trim() ? `lf t55xx dump -p ${password.trim()}` : 'lf t55xx dump';
    const raw = await engine.runCommand(cmd, 'T55xx Full Block Dump', 20000);
    return parseT55xxOutput(raw);
  });

  ipcMain.handle('pm3:waveform', (_e, samples?: number) => engine.captureLfWaveform(samples || 10000));

  ipcMain.handle('pm3:trace-list', async (_e, protocol: string) => {
    const raw = await engine.runCommand(`trace list -t ${protocol}`, `Decode ${protocol.toUpperCase()} Trace`, 15000);
    return { frames: parseTraceOutput(raw), raw };
  });

  ipcMain.handle('pm3:command-tree', () => engine.getCommandTree());
  ipcMain.handle('pm3:scripts', () => engine.listBundledScripts());
  ipcMain.handle('pm3:bundled-firmware', () => engine.getBundledFirmwareImages());
  ipcMain.handle('pm3:flash', (_e, opts) => engine.flashFirmware(opts));

  // Vault IPC
  ipcMain.handle('vault:list', () => vaultManager.listCards());
  ipcMain.handle('vault:save', (_e, card) => vaultManager.saveCard(card));
  ipcMain.handle('vault:delete', (_e, id: string) => vaultManager.deleteCard(id));
  ipcMain.handle('vault:import', async (_e, filePath?: string) => {
    let target = filePath;
    if (!target) {
      const res = await dialog.showOpenDialog({
        title: 'Import Card Dump into Vault',
        properties: ['openFile'],
        filters: [
          { name: 'Proxmark3 Dumps', extensions: ['bin', 'json', 'eml', 'trace', 'pm3'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      });
      if (res.canceled || !res.filePaths[0]) return null;
      target = res.filePaths[0];
    }
    return vaultManager.importDumpFile(target);
  });
  ipcMain.handle('vault:read-dump', (_e, fp: string) => vaultManager.readDumpHexBlocks(fp));
  ipcMain.handle('vault:save-dump', (_e, fp: string, blocks: string[]) =>
    vaultManager.saveDumpHexBlocks(fp, blocks)
  );
  ipcMain.handle('vault:open-folder', () => shell.openPath(vaultManager.getVaultDir()));
  ipcMain.handle('vault:dictionaries', () => vaultManager.listDictionaries());
  ipcMain.handle('vault:read-dict', (_e, fp: string) => vaultManager.readDictionary(fp));
  ipcMain.handle('vault:save-dict', (_e, name: string, lines: string[]) =>
    vaultManager.saveCustomDictionary(name, lines)
  );

  // Dialogs & Settings
  ipcMain.handle('dialog:open-file', async (_e, filters) => {
    const res = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: filters || [{ name: 'All Files', extensions: ['*'] }],
    });
    return res.canceled ? null : res.filePaths[0] || null;
  });

  ipcMain.handle('dialog:open-folder', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    return res.canceled ? null : res.filePaths[0] || null;
  });

  ipcMain.handle('settings:get', () => currentSettings);
  ipcMain.handle('settings:save', (_e, partial: Partial<AppSettings>) => {
    currentSettings = saveSettings(partial);
    vaultManager.setVaultDir(currentSettings.vaultPath);
    engine.setRuntimeDir(
      currentSettings.runtimeMode === 'custom' ? currentSettings.customRuntimePath : undefined
    );
    return currentSettings;
  });
}

app.whenReady().then(async () => {
  currentSettings = loadSettings();
  engine = new Pm3Engine(
    currentSettings.runtimeMode === 'custom' ? currentSettings.customRuntimePath : undefined
  );
  vaultManager = new VaultManager(currentSettings.vaultPath, engine.getRuntimeDir());
  usbWatcher = new UsbWatcher();

  engine.on('hardware', (hw) => sendToRenderer('pm3:hardware', hw));
  engine.on('tune', (tune) => sendToRenderer('pm3:tune', tune));
  engine.on('activity', (act) => sendToRenderer('pm3:activity', act));
  engine.on('log', (entry) => sendToRenderer('pm3:log', entry));

  usbWatcher.on('list', (devices: SerialDeviceInfo[]) => sendToRenderer('pm3:devices', devices));
  usbWatcher.on('added', async (dev: SerialDeviceInfo) => {
    if (dev.isProxmark && currentSettings.autoConnect && !engine.getHardwareInfo().connected) {
      await engine.connect(dev.port, currentSettings.autoTuneOnConnect);
    }
  });
  usbWatcher.on('removed', async (dev: SerialDeviceInfo) => {
    if (engine.getHardwareInfo().port === dev.port) {
      await engine.connect(null, false);
    }
  });

  registerIpcHandlers();
  createWindow();

  // Start offline engine immediately or auto-connect to detected Proxmark3
  const initialDevices = await usbWatcher.poll();
  const pm3Dev = initialDevices.find((d) => d.isProxmark);
  if (pm3Dev && currentSettings.autoConnect) {
    engine.connect(pm3Dev.port, currentSettings.autoTuneOnConnect).catch(() => {});
  } else {
    engine.connect(null, false).catch(() => {});
  }
  usbWatcher.start(2500);
});

app.on('window-all-closed', async () => {
  usbWatcher?.stop();
  await engine?.disconnect();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
