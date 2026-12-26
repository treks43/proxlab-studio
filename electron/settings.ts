import { app } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { AppSettings } from './types';

export function getDefaultVaultPath(): string {
  return path.join(os.homedir(), 'Documents', 'ProxmarkVault');
}

export function getDefaultSettings(): AppSettings {
  return {
    vaultPath: getDefaultVaultPath(),
    runtimeMode: 'bundled',
    customRuntimePath: '',
    showRdv4Features: false,
    autoConnect: true,
    autoTuneOnConnect: true,
    tapRadarIntervalMs: 2200,
    theme: 'dark',
  };
}

function getSettingsFile(): string {
  return path.join(app.getPath('userData'), 'proxlab-settings.json');
}

export function loadSettings(): AppSettings {
  const defaults = getDefaultSettings();
  try {
    const file = getSettingsFile();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      return { ...defaults, ...parsed };
    }
  } catch {
    // fall back to defaults
  }
  return defaults;
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const current = loadSettings();
  const next = { ...current, ...partial };
  try {
    const file = getSettingsFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // ignore disk error
  }
  return next;
}
