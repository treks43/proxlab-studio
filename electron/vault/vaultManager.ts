import fs from 'fs';
import path from 'path';
import { DictionaryInfo, VaultCard } from '../types';

export class VaultManager {
  private vaultDir: string;
  private runtimeDir: string;

  constructor(vaultDir: string, runtimeDir: string) {
    this.vaultDir = vaultDir;
    this.runtimeDir = runtimeDir;
    this.ensureStructure();
  }

  public setVaultDir(dir: string) {
    this.vaultDir = dir;
    this.ensureStructure();
  }

  public getVaultDir(): string {
    return this.vaultDir;
  }

  public ensureStructure() {
    for (const sub of ['', 'dumps', 'keys', 'traces', 'waveforms']) {
      fs.mkdirSync(path.join(this.vaultDir, sub), { recursive: true });
    }
    const indexPath = this.getIndexPath();
    if (!fs.existsSync(indexPath)) {
      fs.writeFileSync(indexPath, JSON.stringify({ version: 1, cards: [] }, null, 2), 'utf8');
    }
  }

  private getIndexPath(): string {
    return path.join(this.vaultDir, 'vault-index.json');
  }

  public listCards(): VaultCard[] {
    this.ensureStructure();
    try {
      const parsed = JSON.parse(fs.readFileSync(this.getIndexPath(), 'utf8'));
      return Array.isArray(parsed.cards) ? parsed.cards : [];
    } catch {
      return [];
    }
  }

  private writeIndex(cards: VaultCard[]) {
    this.ensureStructure();
    fs.writeFileSync(this.getIndexPath(), JSON.stringify({ version: 1, cards }, null, 2), 'utf8');
  }

  public saveCard(input: Omit<VaultCard, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; sourceDumpPath?: string }): VaultCard {
    const cards = this.listCards();
    const now = new Date().toISOString();
    const id = input.id || `card-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    let dumpFile = input.dumpFile;
    let sizeBytes = input.sizeBytes;

    if (input.sourceDumpPath && fs.existsSync(input.sourceDumpPath)) {
      const ext = path.extname(input.sourceDumpPath) || '.bin';
      const safeName = `${input.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_${id.slice(-5)}${ext}`;
      const relPath = path.join('dumps', safeName);
      const destPath = path.join(this.vaultDir, relPath);
      fs.copyFileSync(input.sourceDumpPath, destPath);
      dumpFile = relPath;
      sizeBytes = fs.statSync(destPath).size;
    }

    const existingIdx = cards.findIndex((c) => c.id === id);
    const record: VaultCard = {
      id,
      name: input.name,
      frequency: input.frequency,
      protocol: input.protocol,
      uid: input.uid,
      atqa: input.atqa,
      sak: input.sak,
      tags: input.tags || [],
      notes: input.notes || '',
      createdAt: existingIdx >= 0 ? cards[existingIdx].createdAt : now,
      updatedAt: now,
      dumpFile,
      keysFile: input.keysFile,
      sizeBytes,
      extra: input.extra,
    };

    if (existingIdx >= 0) {
      cards[existingIdx] = record;
    } else {
      cards.unshift(record);
    }
    this.writeIndex(cards);
    return record;
  }

  public deleteCard(id: string): boolean {
    const cards = this.listCards();
    const idx = cards.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    const card = cards[idx];
    if (card.dumpFile) {
      const full = path.join(this.vaultDir, card.dumpFile);
      try { if (fs.existsSync(full)) fs.unlinkSync(full); } catch {}
    }
    cards.splice(idx, 1);
    this.writeIndex(cards);
    return true;
  }

  public importDumpFile(filePath: string): VaultCard {
    this.ensureStructure();
    const ext = path.extname(filePath).toLowerCase();
    const base = path.basename(filePath, ext);
    let uid = 'UNKNOWN';
    let protocol = 'Imported Dump';
    let frequency: 'LF' | 'HF' = 'HF';
    let sizeBytes = fs.statSync(filePath).size;

    if (ext === '.bin') {
      const buf = fs.readFileSync(filePath);
      sizeBytes = buf.length;
      if (buf.length >= 4) {
        uid = Array.from(buf.subarray(0, 4))
          .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
          .join(' ');
      }
      if (buf.length === 1024) protocol = 'MIFARE Classic 1K';
      else if (buf.length === 4096) protocol = 'MIFARE Classic 4K';
      else if (buf.length === 320) protocol = 'MIFARE Mini';
      else if (buf.length <= 1024 && buf.length % 4 === 0) protocol = 'MIFARE Ultralight / NTAG';
    } else if (ext === '.json') {
      try {
        const j = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (j.Card?.UID) uid = String(j.Card.UID).toUpperCase();
        if (j.FileType) protocol = String(j.FileType);
        if (/lf|t55|em410/i.test(JSON.stringify(j))) frequency = 'LF';
      } catch {}
    } else if (ext === '.eml') {
      const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter(Boolean);
      if (lines[0] && lines[0].length >= 8) {
        uid = lines[0].slice(0, 8).toUpperCase();
      }
      protocol = lines.length >= 256 ? 'MIFARE Classic 4K (EML)' : 'MIFARE Classic 1K (EML)';
    }

    return this.saveCard({
      name: base,
      frequency,
      protocol,
      uid,
      tags: ['imported', ext.replace('.', '')],
      notes: `Imported from ${path.basename(filePath)}`,
      sourceDumpPath: filePath,
      sizeBytes,
    });
  }

  public readDumpHexBlocks(relativeOrFullPath: string): { blocks: string[]; sizeBytes: number; format: string; fullPath: string } {
    const fullPath = path.isAbsolute(relativeOrFullPath)
      ? relativeOrFullPath
      : path.join(this.vaultDir, relativeOrFullPath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Dump file not found: ${fullPath}`);
    }
    const ext = path.extname(fullPath).toLowerCase();
    const stat = fs.statSync(fullPath);

    if (ext === '.eml') {
      const blocks = fs
        .readFileSync(fullPath, 'utf8')
        .split(/\r?\n/)
        .map((l) => l.trim().toUpperCase())
        .filter((l) => /^[0-9A-F]{8,32}$/.test(l));
      return { blocks, sizeBytes: stat.size, format: 'eml', fullPath };
    }

    if (ext === '.json') {
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      const blocks: string[] = [];
      if (parsed.blocks && typeof parsed.blocks === 'object') {
        const keys = Object.keys(parsed.blocks).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
        for (const k of keys) {
          blocks.push(String(parsed.blocks[k]).toUpperCase());
        }
      }
      return { blocks, sizeBytes: stat.size, format: 'json', fullPath };
    }

    // Default binary (.bin) — 16 bytes per block for MIFARE Classic, or 4 bytes for small NTAG/Ultralight
    const buf = fs.readFileSync(fullPath);
    const blockSize = buf.length === 1024 || buf.length === 4096 || buf.length === 320 || buf.length % 16 === 0 ? 16 : 4;
    const blocks: string[] = [];
    for (let i = 0; i < buf.length; i += blockSize) {
      const slice = buf.subarray(i, Math.min(i + blockSize, buf.length));
      blocks.push(
        Array.from(slice)
          .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
          .join('')
      );
    }
    return { blocks, sizeBytes: buf.length, format: 'bin', fullPath };
  }

  public saveDumpHexBlocks(relativeOrFullPath: string, blocks: string[]): { fullPath: string; sizeBytes: number } {
    const fullPath = path.isAbsolute(relativeOrFullPath)
      ? relativeOrFullPath
      : path.join(this.vaultDir, relativeOrFullPath);
    const ext = path.extname(fullPath).toLowerCase();

    if (ext === '.eml') {
      fs.writeFileSync(fullPath, blocks.join('\n') + '\n', 'utf8');
    } else if (ext === '.json') {
      let obj: any = { Created: 'ProxLab Studio', FileType: 'mfc v2', blocks: {} };
      try {
        if (fs.existsSync(fullPath)) obj = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      } catch {}
      obj.blocks = {};
      blocks.forEach((hex, idx) => {
        obj.blocks[String(idx)] = hex.toUpperCase();
      });
      fs.writeFileSync(fullPath, JSON.stringify(obj, null, 2), 'utf8');
    } else {
      const bytes: number[] = [];
      for (const blk of blocks) {
        const clean = blk.replace(/\s+/g, '');
        for (let i = 0; i < clean.length; i += 2) {
          bytes.push(parseInt(clean.slice(i, i + 2), 16) || 0);
        }
      }
      fs.writeFileSync(fullPath, Buffer.from(bytes));
    }

    return { fullPath, sizeBytes: fs.statSync(fullPath).size };
  }

  public listDictionaries(): DictionaryInfo[] {
    const results: DictionaryInfo[] = [];
    const scan = (dir: string, source: 'bundled' | 'custom') => {
      if (!fs.existsSync(dir)) return;
      for (const file of fs.readdirSync(dir)) {
        if (!file.toLowerCase().endsWith('.dic')) continue;
        const full = path.join(dir, file);
        const stat = fs.statSync(full);
        let keyCount = 0;
        try {
          const text = fs.readFileSync(full, 'utf8');
          keyCount = text
            .split(/\r?\n/)
            .filter((l) => l.trim() && !l.trim().startsWith('#')).length;
        } catch {}
        results.push({
          name: file,
          path: full,
          source,
          keyCount,
          sizeBytes: stat.size,
        });
      }
    };
    scan(path.join(this.vaultDir, 'keys'), 'custom');
    scan(path.join(this.runtimeDir, 'dictionaries'), 'bundled');
    return results;
  }

  public readDictionary(filePath: string): string[] {
    if (!fs.existsSync(filePath)) return [];
    return fs
      .readFileSync(filePath, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  }

  public saveCustomDictionary(name: string, lines: string[]): DictionaryInfo {
    this.ensureStructure();
    const safe = name.endsWith('.dic') ? name : `${name}.dic`;
    const full = path.join(this.vaultDir, 'keys', safe.replace(/[^a-zA-Z0-9_.-]/g, '_'));
    fs.writeFileSync(full, lines.join('\n') + '\n', 'utf8');
    return {
      name: path.basename(full),
      path: full,
      source: 'custom',
      keyCount: lines.filter((l) => l.trim() && !l.trim().startsWith('#')).length,
      sizeBytes: fs.statSync(full).size,
    };
  }
}
