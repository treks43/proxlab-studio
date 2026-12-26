import fs from 'fs';
import path from 'path';

const srcPath = path.resolve('scripts/iceman-commands.json');
const outPath = path.resolve('pm3-runtime/command-tree.json');

const raw = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
const entries = Object.values(raw.commands || {});

const categoryMeta = {
  auto: { label: 'Auto Scan', rdv4Only: false },
  lf: { label: 'Low Frequency (LF)', rdv4Only: false },
  hf: { label: 'High Frequency (HF)', rdv4Only: false },
  hw: { label: 'Hardware & Antenna', rdv4Only: false },
  data: { label: 'Signal & Plot Data', rdv4Only: false },
  analyse: { label: 'Crypto & Analysis', rdv4Only: false },
  trace: { label: 'Sniff & Traces', rdv4Only: false },
  nfc: { label: 'NFC / NDEF', rdv4Only: false },
  wiegand: { label: 'Wiegand Formats', rdv4Only: false },
  emv: { label: 'EMV Payment', rdv4Only: false },
  script: { label: 'Scripts (Lua/Py)', rdv4Only: false },
  prefs: { label: 'Preferences', rdv4Only: false },
  piv: { label: 'PIV / SmartID', rdv4Only: false },
  mem: { label: 'External Flash (RDV4)', rdv4Only: true },
  smart: { label: 'Smart Card (RDV4)', rdv4Only: true },
  usart: { label: 'USART / BlueShark (RDV4)', rdv4Only: true },
};

function parseOptionString(optStr) {
  const str = String(optStr).trim();
  // Match "-k, --key <hex> description" or "--flag <arg> desc" or "-v desc"
  const m = str.match(/^(-[a-zA-Z0-9])?(?:,\s*)?(--[a-zA-Z0-9_-]+)?(?:\s+(<[^>]+>|\[[^\]]+\]))?\s*(.*)$/);
  if (!m || (!m[1] && !m[2])) return null;
  const shortFlag = m[1] || '';
  const longFlag = m[2] || '';
  if (shortFlag === '-h' || longFlag === '--help') return null;

  const argSpec = (m[3] || '').trim();
  const desc = (m[4] || '').trim();
  let inputType = 'boolean';
  if (argSpec) {
    const lower = (argSpec + ' ' + desc).toLowerCase();
    if (lower.includes('fn') || lower.includes('file') || lower.includes('.bin') || lower.includes('.json') || lower.includes('.dic') || lower.includes('path')) {
      inputType = 'file';
    } else if (lower.includes('hex') || lower.includes('uid') || lower.includes('key') || lower.includes('data') || lower.includes('raw') || lower.includes('pwd') || lower.includes('pass')) {
      inputType = 'hex';
    } else if (lower.includes('dec') || lower.includes('num') || lower.includes('int') || lower.includes('sec') || lower.includes('blk') || lower.includes('ms') || lower.includes('cnt') || lower.includes('len')) {
      inputType = 'number';
    } else {
      inputType = 'text';
    }
  }

  return {
    short: shortFlag,
    long: longFlag,
    flag: longFlag || shortFlag,
    argSpec,
    inputType,
    description: desc || argSpec || longFlag || shortFlag,
  };
}

const commands = [];
const seenCats = new Map();

for (const item of entries) {
  const cmd = String(item.command || '').trim();
  if (!cmd || cmd === 'help' || cmd === 'quit' || cmd === 'exit' || cmd === 'clear' || cmd === 'rem' || cmd === 'hints' || cmd === 'msleep') continue;
  const parts = cmd.split(/\s+/);
  const cat = parts[0].toLowerCase();
  const meta = categoryMeta[cat] || { label: cat.toUpperCase(), rdv4Only: false };
  const group = parts.length >= 3 ? parts[1].toLowerCase() : 'general';
  const rdv4Only = meta.rdv4Only || /\b(rdv4|spiffs|blueshark|smartcard)\b/i.test(cmd);

  const options = [];
  if (Array.isArray(item.options)) {
    for (const o of item.options) {
      const parsed = parseOptionString(o);
      if (parsed) options.push(parsed);
    }
  }

  if (!seenCats.has(cat)) {
    seenCats.set(cat, { id: cat, label: meta.label, rdv4Only: meta.rdv4Only });
  }

  commands.push({
    category: cat,
    categoryLabel: meta.label,
    group,
    command: cmd,
    description: String(item.description || '').replace(/\s+/g, ' ').trim(),
    offline: Boolean(item.offline),
    rdv4Only,
    usage: String(item.usage || ''),
    options,
    examples: Array.isArray(item.notes) ? item.notes.slice(0, 6) : [],
  });
}

commands.sort((a, b) => a.command.localeCompare(b.command));

const orderedCatIds = ['auto', 'lf', 'hf', 'hw', 'data', 'analyse', 'trace', 'nfc', 'wiegand', 'emv', 'script', 'prefs', 'piv', 'mem', 'smart', 'usart'];
const categories = Array.from(seenCats.values()).sort((a, b) => {
  const ia = orderedCatIds.indexOf(a.id);
  const ib = orderedCatIds.indexOf(b.id);
  return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
});

const output = {
  generatedAt: new Date().toISOString(),
  totalCommands: commands.length,
  categories,
  commands,
};

fs.writeFileSync(outPath, JSON.stringify(output, null, 2), 'utf8');
console.log(`Built complete Iceman command tree: ${commands.length} commands across ${categories.length} categories!`);
