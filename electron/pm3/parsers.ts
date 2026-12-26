import {
  AntennaTune,
  HardwareInfo,
  MifareAttackResult,
  MifareSectorKey,
  ScanResult,
  T55xxInfo,
  TraceFrame,
} from '../types';

export function stripAnsi(text: string): string {
  return text
    .replace(/\x1B\[[0-9;]*[A-Za-z]/g, '')
    .replace(/\r/g, '');
}

export function parseHardwareVersion(raw: string, port: string | null, connected: boolean): HardwareInfo {
  const clean = stripAnsi(raw);
  const clientMatch = clean.match(/\[\s*Client\s*\][\s\S]*?\n\s+([^\n]+)/);
  const armMatch = clean.match(/\[\s*ARM\s*\][\s\S]*?os:\s*([^\n]+)/i) || clean.match(/os:\s*([^\n]+)/i);
  const mcuMatch = clean.match(/(?:MCU\.+[:\s]+|uC:\s*)([^\r\n]+)/i);
  const samMatch = clean.match(/(AT91SAM7S\d+)/i);
  const flashMatch =
    clean.match(/Embedded\s+flash\s+memory\s+(\d+)\s*K/i) ||
    clean.match(/Flash\s+memory\.+[:\s]+(\d+)\s*KB/i) ||
    clean.match(/available\s+memory\.+[:\s]+(\d+)\s*KB/i) ||
    clean.match(/AT91SAM7S(\d+)/i);
  const fpgaLfMatch = clean.match(/lf\s+image\s+built[^\n]*/i);
  const fpgaHfMatch = clean.match(/hf\s+image\s+built[^\n]*/i);

  let flashSizeKB: number | null = null;
  if (flashMatch) {
    const n = parseInt(flashMatch[1], 10);
    if (!Number.isNaN(n)) flashSizeKB = n;
  }

  const isRdv4 = /PM3RDV4|RDV4/i.test(clean);
  const smartcardPresent = /Smartcard\s+reader\s+support\.+\s+present/i.test(clean);
  const flashMemPresent = /Flash\s+memory\s+support\.+\s+present/i.test(clean) || /External\s+flash\.+\s+present/i.test(clean);
  const btPresent = /BT\s+support\.+\s+present/i.test(clean) && !/native\s+BT\s+support\.+\s+absent/i.test(clean);

  return {
    connected,
    offlineMode: !connected,
    port,
    clientVersion: clientMatch ? clientMatch[1].trim() : 'Iceman / RRG Client',
    firmwareVersion: armMatch ? armMatch[1].trim() : connected ? 'Iceman Firmware' : 'Not connected',
    platform: isRdv4 ? 'PM3RDV4' : 'PM3GENERIC (Easy)',
    mcu: mcuMatch ? mcuMatch[1].trim() : samMatch ? samMatch[1] : flashSizeKB === 256 ? 'AT91SAM7S256' : 'AT91SAM7S512',
    flashSizeKB,
    isRdv4,
    isEasy: !isRdv4,
    fpgaLf: fpgaLfMatch ? fpgaLfMatch[0].trim() : '',
    fpgaHf: fpgaHfMatch ? fpgaHfMatch[0].trim() : '',
    smartcardPresent,
    flashMemPresent,
    btPresent,
  };
}

export function parseAntennaTune(raw: string): AntennaTune {
  const clean = stripAnsi(raw);
  // Iceman prints: "[+] LF antenna: 26.87 V - 125.00 kHz" and "[+] LF optimal: 27.46 V - 122.45 kHz"
  const lf125 =
    clean.match(/LF\s+antenna:\s*([\d.]+)\s*V\s*[-@]\s*125\.00\s*kHz/i) ||
    clean.match(/125\.00\s*kHz[^\n]*?:\s*([\d.]+)\s*V/i) ||
    clean.match(/125\.00\s*kHz[^\n]*?(\d+)\s*mV/i);
  const lf134 =
    clean.match(/LF\s+antenna:\s*([\d.]+)\s*V\s*[-@]\s*134\.\d+\s*kHz/i) ||
    clean.match(/134\.\d+\s*kHz[^\n]*?:\s*([\d.]+)\s*V/i) ||
    clean.match(/134\.\d+\s*kHz[^\n]*?(\d+)\s*mV/i);
  const lfOpt =
    clean.match(/LF\s+optimal:\s*([\d.]+)\s*V\s*[-@]\s*([\d.]+)\s*kHz/i) ||
    clean.match(/([\d.]+)\s*V\s*[-@]\s*([\d.]+)\s*kHz/i);
  const hf1356 =
    clean.match(/HF\s+antenna:\s*([\d.]+)\s*V/i) ||
    clean.match(/13\.56\s*MHz[^\n]*?:\s*([\d.]+)\s*V/i);

  const toMv = (m: RegExpMatchArray | null): number | null => {
    if (!m) return null;
    const val = parseFloat(m[1]);
    if (Number.isNaN(val)) return null;
    return m[0].toLowerCase().includes('mv') ? Math.round(val) : Math.round(val * 1000);
  };

  const lf125mV = toMv(lf125);
  const lf134mV = toMv(lf134);
  const lfPeakmV = lfOpt ? Math.round(parseFloat(lfOpt[1]) * 1000) : Math.max(lf125mV || 0, lf134mV || 0) || null;
  const lfPeakFreqKhz = lfOpt ? parseFloat(lfOpt[2]) : lf125mV ? 125 : null;
  const hf1356mV = toMv(hf1356);

  let lfStatus: AntennaTune['lfStatus'] = 'unknown';
  if (/LF\s+antenna\s+is\s+OK/i.test(clean) || (lfPeakmV !== null && lfPeakmV >= 15000)) lfStatus = 'optimal';
  else if (/LF\s+antenna\s+is\s+unusable/i.test(clean) || (lfPeakmV !== null && lfPeakmV < 5000)) lfStatus = 'unusable';
  else if (lfPeakmV !== null) lfStatus = 'weak';

  let hfStatus: AntennaTune['hfStatus'] = 'unknown';
  if (/HF\s+antenna\s+is\s+OK/i.test(clean) || (hf1356mV !== null && hf1356mV >= 15000)) hfStatus = 'optimal';
  else if (/HF\s+antenna\s+is\s+unusable/i.test(clean) || (hf1356mV !== null && hf1356mV < 5000)) hfStatus = 'unusable';
  else if (hf1356mV !== null) hfStatus = 'weak';

  return {
    lf125mV,
    lf134mV,
    lfPeakFreqKhz,
    lfPeakmV,
    hf1356mV,
    lfStatus,
    hfStatus,
    timestamp: new Date().toISOString(),
    raw: clean,
  };
}

export function parseCardScan(raw: string): ScanResult {
  const clean = stripAnsi(raw);
  const extra: Record<string, string> = {};
  const timestamp = new Date().toISOString();

  // Check HF detections first (use literal space, never \s, so matches never bleed across newlines)
  const uidMatch = clean.match(/\bUID\s*:\s*([0-9A-Fa-f ]{4,40})/);
  const atqaMatch = clean.match(/\bATQA\s*:\s*([0-9A-Fa-f ]{4,10})/);
  const sakMatch = clean.match(/\bSAK\s*:\s*([0-9A-Fa-f]{2})/);
  const atsMatch = clean.match(/\bATS\s*:\s*([0-9A-Fa-f ]+)/);
  const emMatch = clean.match(/EM\s*410x\s*ID\s*([0-9A-Fa-f]{8,12})/i) || clean.match(/Valid\s+EM410x\s+ID\s+found[^\n]*?([0-9A-Fa-f]{10})/i);
  const hidMatch = clean.match(/HID\s+Prox\s+TAG\s+ID:\s*([0-9A-Fa-f]+)/i) || clean.match(/FC:\s*(\d+)\s+CN:\s*(\d+)/i);
  const indalaMatch = clean.match(/Indala[^\n]*?Raw:\s*([0-9A-Fa-f]+)/i);
  const awidMatch = clean.match(/AWID[^\n]*?FC:\s*(\d+)[^\n]*?Card:\s*(\d+)/i);
  const t55xxMatch = clean.match(/Chip\s+type\.+[:\s]+(T55x7|T5555|T55xx)/i) || clean.match(/Valid\s+T55xx/i);
  const fdxMatch = clean.match(/Animal\s+ID:\s*([0-9-]+)/i);
  const iclassMatch = clean.match(/iCLASS[^\n]*?CSN:\s*([0-9A-Fa-f ]+)/i);
  const iso15Match = clean.match(/ISO\s*15693[\s\S]*?UID:\s*([0-9A-Fa-f ]+)/i);
  const felicaMatch = clean.match(/FeliCa[\s\S]*?IDm:\s*([0-9A-Fa-f ]+)/i);
  const magicMatch = clean.match(/Magic\s+capabilities\.+[:\s]+([^\n]+)/i);

  const kvLines = clean.split('\n');
  for (const line of kvLines) {
    const kv = line.match(/^\[\+\]\s+([A-Za-z0-9 /\-().]{2,32}?)\s*(?:\.{2,}|:)\s*(.+)$/);
    if (kv) {
      const k = kv[1].trim();
      const v = kv[2].trim();
      if (k && v && !extra[k] && v.length < 120) {
        extra[k] = v;
      }
    }
  }

  // HF ISO14443A / MIFARE / NTAG / DESFire
  if (uidMatch) {
    const uid = uidMatch[1].trim().replace(/\s+/g, ' ').toUpperCase();
    const atqa = atqaMatch ? atqaMatch[1].trim().toUpperCase() : undefined;
    const sak = sakMatch ? sakMatch[1].trim().toUpperCase() : undefined;
    const ats = atsMatch ? atsMatch[1].trim().toUpperCase() : undefined;

    let protocol = 'ISO14443-A';
    let cardFamily = 'hf_14a';
    let cloneTargets = ['Magic Gen1a', 'Magic Gen2 (CUID)', 'Magic Gen4 (GTU)'];
    let recommendedActions = ['autopwn', 'dump', 'clone_magic', 'emulate', 'save_vault'];

    if (/MIFARE\s+Classic\s+4K/i.test(clean) || sak === '18') {
      protocol = 'MIFARE Classic 4K';
      cardFamily = 'mifare_classic_4k';
    } else if (/MIFARE\s+Classic\s+1K/i.test(clean) || sak === '08' || sak === '88') {
      protocol = 'MIFARE Classic 1K';
      cardFamily = 'mifare_classic_1k';
    } else if (/MIFARE\s+Mini/i.test(clean) || sak === '09') {
      protocol = 'MIFARE Mini';
      cardFamily = 'mifare_mini';
    } else if (/NTAG\s*21\d|Ultralight/i.test(clean) || sak === '00') {
      const ntag = clean.match(/(NTAG\s*\d+|MIFARE\s+Ultralight[^\n,]*)/i);
      protocol = ntag ? ntag[1].trim() : 'MIFARE Ultralight / NTAG';
      cardFamily = 'mifare_ultralight';
      cloneTargets = ['Magic Ultralight / NTAG', 'Magic Gen4 (GTU)'];
      recommendedActions = ['mfu_dump', 'clone_magic', 'emulate', 'save_vault'];
    } else if (/DESFire/i.test(clean) || sak === '20') {
      protocol = 'MIFARE DESFire / ISO14443-4';
      cardFamily = 'desfire';
      cloneTargets = ['Emulation (UID/ISO14443-4)'];
      recommendedActions = ['desfire_info', 'emulate', 'save_vault'];
    }

    return {
      found: true,
      frequency: 'HF',
      protocol,
      cardFamily,
      uid,
      atqa,
      sak,
      ats,
      chip: extra['Prng detection'] ? `${protocol} (PRNG: ${extra['Prng detection']})` : protocol,
      magicType: magicMatch ? magicMatch[1].trim() : undefined,
      extra,
      cloneTargets,
      recommendedActions,
      raw: clean,
      timestamp,
    };
  }

  if (iclassMatch) {
    return {
      found: true,
      frequency: 'HF',
      protocol: 'HID iCLASS / Picopass',
      cardFamily: 'iclass',
      uid: iclassMatch[1].trim().toUpperCase(),
      extra,
      cloneTargets: ['iCLASS Blank', 'Simulation'],
      recommendedActions: ['iclass_dump', 'emulate', 'save_vault'],
      raw: clean,
      timestamp,
    };
  }

  if (iso15Match) {
    return {
      found: true,
      frequency: 'HF',
      protocol: 'ISO15693 (Vicinity)',
      cardFamily: 'iso15693',
      uid: iso15Match[1].trim().toUpperCase(),
      extra,
      cloneTargets: ['ISO15693 Magic', 'Simulation'],
      recommendedActions: ['iso15_dump', 'emulate', 'save_vault'],
      raw: clean,
      timestamp,
    };
  }

  if (felicaMatch) {
    return {
      found: true,
      frequency: 'HF',
      protocol: 'FeliCa (ISO18092)',
      cardFamily: 'felica',
      uid: felicaMatch[1].trim().toUpperCase(),
      extra,
      cloneTargets: ['Simulation'],
      recommendedActions: ['emulate', 'save_vault'],
      raw: clean,
      timestamp,
    };
  }

  // LF detections
  if (emMatch) {
    const id = emMatch[1].trim().toUpperCase();
    return {
      found: true,
      frequency: 'LF',
      protocol: 'EM410x (125 kHz)',
      cardFamily: 'em410x',
      uid: id,
      chip: 'EM4100 / EM4102',
      extra,
      cloneTargets: ['T5577', 'EM4305 / Q5'],
      recommendedActions: ['clone_t5577', 'emulate', 'save_vault'],
      raw: clean,
      timestamp,
    };
  }

  if (hidMatch) {
    const id = hidMatch[2] ? `FC:${hidMatch[1]} CN:${hidMatch[2]}` : hidMatch[1].trim().toUpperCase();
    const rawHex = clean.match(/HID\s+Prox\s+TAG\s+ID:\s*([0-9A-Fa-f]+)/i);
    if (rawHex) extra['Raw Hex'] = rawHex[1].toUpperCase();
    return {
      found: true,
      frequency: 'LF',
      protocol: 'HID Prox (125 kHz)',
      cardFamily: 'hid',
      uid: rawHex ? rawHex[1].toUpperCase() : id,
      chip: 'HID Prox II / Wiegand',
      extra,
      cloneTargets: ['T5577', 'EM4305'],
      recommendedActions: ['clone_t5577', 'emulate', 'save_vault'],
      raw: clean,
      timestamp,
    };
  }

  if (indalaMatch) {
    return {
      found: true,
      frequency: 'LF',
      protocol: 'Indala (125 kHz)',
      cardFamily: 'indala',
      uid: indalaMatch[1].trim().toUpperCase(),
      extra,
      cloneTargets: ['T5577'],
      recommendedActions: ['clone_t5577', 'emulate', 'save_vault'],
      raw: clean,
      timestamp,
    };
  }

  if (awidMatch) {
    return {
      found: true,
      frequency: 'LF',
      protocol: 'AWID (125 kHz)',
      cardFamily: 'awid',
      uid: `FC:${awidMatch[1]} Card:${awidMatch[2]}`,
      extra,
      cloneTargets: ['T5577'],
      recommendedActions: ['clone_t5577', 'emulate', 'save_vault'],
      raw: clean,
      timestamp,
    };
  }

  if (fdxMatch) {
    return {
      found: true,
      frequency: 'LF',
      protocol: 'FDX-B Animal Tag (134.2 kHz)',
      cardFamily: 'fdxb',
      uid: fdxMatch[1].trim(),
      extra,
      cloneTargets: ['T5577'],
      recommendedActions: ['clone_t5577', 'emulate', 'save_vault'],
      raw: clean,
      timestamp,
    };
  }

  if (t55xxMatch) {
    return {
      found: true,
      frequency: 'LF',
      protocol: 'T55xx Writable Chip (125 kHz)',
      cardFamily: 't55xx',
      uid: 'T5577 Blank / Programmable',
      chip: t55xxMatch[1] || 'T55x7',
      extra,
      cloneTargets: ['Ready as Clone Target'],
      recommendedActions: ['t55xx_dump', 't55xx_wipe', 'save_vault'],
      raw: clean,
      timestamp,
    };
  }

  return {
    found: false,
    frequency: 'UNKNOWN',
    protocol: 'No card detected',
    cardFamily: 'none',
    uid: '',
    extra,
    cloneTargets: [],
    recommendedActions: [],
    raw: clean,
    timestamp,
  };
}

export function parseMifareAttackOutput(raw: string): MifareAttackResult {
  const clean = stripAnsi(raw);
  const sectorsMap = new Map<number, MifareSectorKey>();

  // Match Iceman key table rows: "| 000 | FFFFFFFFFFFF | 1 | FFFFFFFFFFFF | 1 |"
  const lines = clean.split('\n');
  for (const line of lines) {
    const row = line.match(/\|\s*(\d{1,2})\s*\|\s*([0-9A-Fa-f-]{12})\s*\|\s*([01])\s*\|\s*([0-9A-Fa-f-]{12})\s*\|\s*([01])\s*\|/);
    if (row) {
      const sec = parseInt(row[1], 10);
      const foundA = row[3] === '1';
      const foundB = row[5] === '1';
      sectorsMap.set(sec, {
        sector: sec,
        keyA: foundA ? row[2].toUpperCase() : null,
        keyB: foundB ? row[4].toUpperCase() : null,
        foundA,
        foundB,
      });
    }
  }

  const binMatch = clean.match(/saved\s+\d+\s+bytes\s+to\s+binary\s+file\s+[`']?([^\s`']+)/i) || clean.match(/([A-Za-z0-9_\\/:.-]+\.bin)/i);
  const jsonMatch = clean.match(/saved\s+to\s+json\s+file\s+[`']?([^\s`']+)/i);
  const keyFileMatch = clean.match(/Found\s+keys\s+have\s+been\s+dumped\s+to\s+[`']?([^\s`']+)/i);
  const uidMatch = clean.match(/UID\s*:\s*([0-9A-Fa-f ]{8,24})/);

  const sectors = Array.from(sectorsMap.values()).sort((a, b) => a.sector - b.sector);
  const foundCount = sectors.reduce((acc, s) => acc + (s.foundA ? 1 : 0) + (s.foundB ? 1 : 0), 0);
  const totalSlots = sectors.length * 2;

  return {
    success: foundCount > 0 || Boolean(binMatch),
    uid: uidMatch ? uidMatch[1].trim().toUpperCase() : undefined,
    sectors,
    dumpBinPath: binMatch ? binMatch[1].trim() : undefined,
    dumpJsonPath: jsonMatch ? jsonMatch[1].trim() : undefined,
    keysFilePath: keyFileMatch ? keyFileMatch[1].trim() : undefined,
    summary:
      sectors.length > 0
        ? `Recovered ${foundCount}/${totalSlots} sector keys across ${sectors.length} sectors`
        : binMatch
          ? 'Card dump completed'
          : 'Attack completed — review Diagnostics for details',
    raw: clean,
  };
}

export function parseT55xxOutput(raw: string): T55xxInfo {
  const clean = stripAnsi(raw);
  const chipMatch = clean.match(/Chip\s+type\.+[:\s]+([^\n]+)/i);
  const modMatch = clean.match(/Modulation\.+[:\s]+([^\n]+)/i);
  const bitMatch = clean.match(/Bit\s+rate\.+[:\s]+([^\n]+)/i);
  const pwdMode = /Password\s+mode\.+[:\s]+Yes/i.test(clean);
  const inverted = /Inverted\.+[:\s]+Yes/i.test(clean);
  const detected = Boolean(chipMatch) || /T55x7|T5555/i.test(clean);

  const blocks: T55xxInfo['blocks'] = [];
  const lines = clean.split('\n');
  let currentPage = 0;
  for (const line of lines) {
    if (/Page\s+1/i.test(line)) currentPage = 1;
    else if (/Page\s+0/i.test(line)) currentPage = 0;
    const m = line.match(/\|\s*(\d)\s*\|\s*([0-9A-Fa-f]{8})\s*\|\s*([01\s]{32,40})\|/);
    if (m) {
      const hex = m[2].toUpperCase();
      let ascii = '';
      for (let i = 0; i < 8; i += 2) {
        const b = parseInt(hex.slice(i, i + 2), 16);
        ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : '.';
      }
      blocks.push({
        block: parseInt(m[1], 10),
        hex,
        ascii,
        page: currentPage,
      });
    }
  }

  return {
    detected,
    chipType: chipMatch ? chipMatch[1].trim() : detected ? 'T55x7' : 'Not detected',
    modulation: modMatch ? modMatch[1].trim() : 'Unknown',
    bitrate: bitMatch ? bitMatch[1].trim() : 'Unknown',
    passwordMode: pwdMode,
    inverted,
    blocks,
    raw: clean,
  };
}

export function parseTraceOutput(raw: string): TraceFrame[] {
  const clean = stripAnsi(raw);
  const frames: TraceFrame[] = [];
  const lines = clean.split('\n');
  let idx = 0;
  for (const line of lines) {
    // e.g. "      0 |    992 | Rdr |52                               |     | WUPA"
    const m = line.match(/^\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(Rdr|Tag)\s*\|\s*([0-9A-Fa-f\s!]+?)\s*\|\s*(ok|!crc|\s*)\s*\|\s*(.*)$/);
    if (m) {
      const crcFlag = m[5].trim().toLowerCase();
      frames.push({
        index: idx++,
        start: m[1],
        end: m[2],
        src: m[3] as 'Rdr' | 'Tag',
        data: m[4].trim().replace(/\s+/g, ' '),
        crcOk: crcFlag === 'ok' ? true : crcFlag.includes('crc') ? false : null,
        annotation: m[6].trim(),
      });
    }
  }
  return frames;
}

export function translateLineToStatus(line: string): string | null {
  const clean = stripAnsi(line).trim();
  if (!clean) return null;
  if (clean.includes('__PROXLAB_DONE_')) return null;
  if (clean.startsWith('[+]')) return clean.replace(/^\[\+\]\s*/, '');
  if (clean.startsWith('[=]')) return clean.replace(/^\[=\]\s*/, '');
  if (clean.startsWith('[!]')) return clean.replace(/^\[!\]\s*/, '');
  if (clean.startsWith('[-]')) return clean.replace(/^\[-\]\s*/, '');
  return null;
}
