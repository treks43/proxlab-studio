import { execFile } from 'child_process';
import { EventEmitter } from 'events';
import { SerialDeviceInfo } from '../types';

const PROXMARK_VIDS = new Set(['9AC4', '2D2D']);

export function scanWindowsSerialDevices(): Promise<SerialDeviceInfo[]> {
  return new Promise((resolve) => {
    const psScript = `
      Get-CimInstance Win32_PnPEntity |
      Where-Object { $_.Name -match 'COM\\d+' -or $_.DeviceID -match 'VID_9AC4|VID_2D2D' } |
      Select-Object Name, DeviceID, Status |
      ConvertTo-Json -Compress
    `;
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 6000, windowsHide: true },
      (err, stdout) => {
        if (err || !stdout || !stdout.trim()) {
          resolve([]);
          return;
        }
        try {
          const parsed = JSON.parse(stdout.trim());
          const rows = Array.isArray(parsed) ? parsed : [parsed];
          const devices: SerialDeviceInfo[] = [];
          for (const row of rows) {
            if (!row || !row.Name) continue;
            const portMatch = String(row.Name).match(/\((COM\d+)\)/i);
            const port = portMatch ? portMatch[1].toUpperCase() : '';
            if (!port) continue;
            const devId = String(row.DeviceID || '');
            const vidMatch = devId.match(/VID_([0-9A-F]{4})/i);
            const pidMatch = devId.match(/PID_([0-9A-F]{4})/i);
            const vid = vidMatch ? vidMatch[1].toUpperCase() : undefined;
            const pid = pidMatch ? pidMatch[1].toUpperCase() : undefined;
            const isProxmark =
              (vid !== undefined && PROXMARK_VIDS.has(vid)) ||
              /proxmark/i.test(String(row.Name));
            const isBootloaderHint = vid === '9AC4' && pid === '4B8F';

            devices.push({
              port,
              name: String(row.Name),
              deviceId: devId,
              vid,
              pid,
              isProxmark,
              isBootloaderHint,
            });
          }
          // Sort Proxmark devices first
          devices.sort((a, b) => Number(b.isProxmark) - Number(a.isProxmark) || a.port.localeCompare(b.port));
          resolve(devices);
        } catch {
          resolve([]);
        }
      }
    );
  });
}

export class UsbWatcher extends EventEmitter {
  private timer: NodeJS.Timeout | null = null;
  private lastPorts = new Map<string, SerialDeviceInfo>();
  private polling = false;

  start(intervalMs = 2500) {
    if (this.timer) return;
    this.poll();
    this.timer = setInterval(() => this.poll(), intervalMs);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async poll(): Promise<SerialDeviceInfo[]> {
    if (this.polling) return Array.from(this.lastPorts.values());
    this.polling = true;
    try {
      const devices = await scanWindowsSerialDevices();
      const nextMap = new Map<string, SerialDeviceInfo>();
      for (const dev of devices) {
        nextMap.set(dev.port, dev);
        if (!this.lastPorts.has(dev.port)) {
          this.emit('added', dev);
        }
      }
      for (const [port, dev] of this.lastPorts.entries()) {
        if (!nextMap.has(port)) {
          this.emit('removed', dev);
        }
      }
      this.lastPorts = nextMap;
      this.emit('list', devices);
      return devices;
    } finally {
      this.polling = false;
    }
  }

  getDevices(): SerialDeviceInfo[] {
    return Array.from(this.lastPorts.values());
  }
}
