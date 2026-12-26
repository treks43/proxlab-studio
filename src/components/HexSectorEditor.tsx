import React, { useMemo, useState } from 'react';
import { Save, Shield, Wrench, CheckCircle2, AlertTriangle, Calculator } from 'lucide-react';

interface HexSectorEditorProps {
  title?: string;
  filePath?: string;
  blocks: string[];
  onSave?: (updatedBlocks: string[]) => Promise<void>;
  onWriteToCard?: (updatedBlocks: string[]) => void;
}

// Common MIFARE Classic Access Condition presets (bytes 6,7,8 + GP byte 9)
const ACCESS_PRESETS = [
  { label: 'Transport / Default (FF 07 80 69) — Key A/B full access', hex: 'FF078069' },
  { label: 'Read-Only Data with Key A, Write with Key B (78 77 88 00)', hex: '78778800' },
  { label: 'Key A Read-Only, Key B Full Control (7F 07 88 00)', hex: '7F078800' },
  { label: 'MAD Sector Public Read Key A, Write Key B (78 77 88 C1)', hex: '787788C1' },
  { label: 'Locked Read-Only Forever (08 77 8F 00) — CAUTION', hex: '08778F00' },
];

function computeBcc(uid4Hex: string): string {
  const clean = uid4Hex.replace(/[^0-9A-Fa-f]/g, '');
  if (clean.length < 8) return '00';
  let bcc = 0;
  for (let i = 0; i < 8; i += 2) {
    bcc ^= parseInt(clean.slice(i, i + 2), 16);
  }
  return bcc.toString(16).padStart(2, '0').toUpperCase();
}

function hexToAscii(hex: string): string {
  let out = '';
  for (let i = 0; i < hex.length; i += 2) {
    const code = parseInt(hex.slice(i, i + 2), 16);
    out += code >= 32 && code <= 126 ? String.fromCharCode(code) : '.';
  }
  return out;
}

export const HexSectorEditor: React.FC<HexSectorEditorProps> = ({
  title = 'Hex & Sector Memory Editor',
  filePath,
  blocks,
  onSave,
  onWriteToCard,
}) => {
  const [edited, setEdited] = useState<string[]>(blocks);
  const [selectedSector, setSelectedSector] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState(ACCESS_PRESETS[0].hex);

  React.useEffect(() => {
    setEdited(blocks);
  }, [blocks]);

  const isMifareClassic = edited.length === 64 || edited.length === 256 || edited.length === 20;
  const blockSizeBytes = edited[0] ? Math.floor(edited[0].length / 2) : 16;

  // Validate Block 0 BCC for 4-byte UID MIFARE Classic
  const bccCheck = useMemo(() => {
    if (!isMifareClassic || !edited[0] || edited[0].length < 10) return null;
    const uid = edited[0].slice(0, 8);
    const actualBcc = edited[0].slice(8, 10).toUpperCase();
    const expectedBcc = computeBcc(uid);
    return {
      uid,
      actualBcc,
      expectedBcc,
      valid: actualBcc === expectedBcc,
    };
  }, [edited, isMifareClassic]);

  const handleBlockChange = (idx: number, rawVal: string) => {
    const clean = rawVal.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, blockSizeBytes * 2);
    setEdited((prev) => {
      const next = [...prev];
      next[idx] = clean;
      return next;
    });
  };

  const fixBlock0Bcc = () => {
    if (!bccCheck || !edited[0]) return;
    const fixed = edited[0].slice(0, 8) + bccCheck.expectedBcc + edited[0].slice(10);
    setEdited((prev) => {
      const next = [...prev];
      next[0] = fixed;
      return next;
    });
  };

  const applyAccessBitsToSector = (sectorIdx: number) => {
    const trailerBlockIdx = sectorIdx < 32 ? sectorIdx * 4 + 3 : 128 + (sectorIdx - 32) * 16 + 15;
    if (trailerBlockIdx >= edited.length) return;
    setEdited((prev) => {
      const next = [...prev];
      const cur = (next[trailerBlockIdx] || 'FFFFFFFFFFFFFF078069FFFFFFFFFFFF').padEnd(32, '0');
      next[trailerBlockIdx] = cur.slice(0, 12) + selectedPreset + cur.slice(20, 32);
      return next;
    });
  };

  const handleSave = async () => {
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave(edited);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  if (edited.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
        Load a card dump from the Vault or run a Read / Autopwn scan to inspect and edit memory blocks here.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624]">
        <div>
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</div>
          <div className="text-xs text-slate-500 font-mono mt-0.5">
            {edited.length} blocks × {blockSizeBytes} bytes ({edited.length * blockSizeBytes} B total)
            {filePath ? ` • ${filePath}` : ''}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {bccCheck && (
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border ${
                bccCheck.valid
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
              }`}
            >
              {bccCheck.valid ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              <span>
                UID BCC: {bccCheck.actualBcc} {bccCheck.valid ? '(Valid)' : `(Expected ${bccCheck.expectedBcc})`}
              </span>
              {!bccCheck.valid && (
                <button
                  onClick={fixBlock0Bcc}
                  className="ml-1 px-2 py-0.5 rounded bg-rose-500 text-white text-[11px] font-semibold hover:bg-rose-400"
                >
                  Auto-Fix
                </button>
              )}
            </div>
          )}

          {onSave && (
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold transition"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savedToast ? 'Saved!' : saving ? 'Saving...' : 'Save Dump'}</span>
            </button>
          )}
          {onWriteToCard && (
            <button
              onClick={() => onWriteToCard(edited)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Write to Card</span>
            </button>
          )}
        </div>
      </div>

      {/* Access Bits Quick Calculator for MIFARE Classic */}
      {isMifareClassic && (
        <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-500">
            <Calculator className="w-4 h-4" />
            <span>Access Bits Calculator</span>
          </div>
          <select
            value={selectedSector}
            onChange={(e) => setSelectedSector(Number(e.target.value))}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {Array.from({ length: edited.length === 256 ? 40 : edited.length === 20 ? 5 : 16 }).map((_, s) => (
              <option key={s} value={s}>
                Sector {s}
              </option>
            ))}
          </select>
          <select
            value={selectedPreset}
            onChange={(e) => setSelectedPreset(e.target.value)}
            className="flex-1 min-w-[260px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {ACCESS_PRESETS.map((p) => (
              <option key={p.hex} value={p.hex}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            onClick={() => applyAccessBitsToSector(selectedSector)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30 hover:bg-amber-500/30 text-xs font-semibold transition"
          >
            <Shield className="w-3.5 h-3.5" /> Apply to Sector {selectedSector}
          </button>
        </div>
      )}

      {/* Legend */}
      {isMifareClassic && (
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 px-1">
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-violet-500/40 border border-violet-400" /> Block 0 (UID/BCC/Mfr)</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-cyan-500/40 border border-cyan-400" /> Key A (6B)</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-amber-500/40 border border-amber-400" /> Access Bits (4B)</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-emerald-500/40 border border-emerald-400" /> Key B (6B)</span>
        </div>
      )}

      {/* Block Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] overflow-hidden">
        <div className="max-h-[430px] overflow-y-auto">
          <table className="w-full text-left border-collapse font-mono text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 uppercase">
              <tr>
                {isMifareClassic && <th className="py-2 px-3 w-16">Sec</th>}
                <th className="py-2 px-3 w-16">Blk</th>
                <th className="py-2 px-3">Hex Data (Editable)</th>
                <th className="py-2 px-3 w-44">Role / Preview</th>
                <th className="py-2 px-3 w-44">ASCII</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {edited.map((hex, idx) => {
                const sec = isMifareClassic
                  ? idx < 128
                    ? Math.floor(idx / 4)
                    : 32 + Math.floor((idx - 128) / 16)
                  : null;
                const isTrailer = isMifareClassic && (idx < 128 ? idx % 4 === 3 : (idx - 128) % 16 === 15);
                const isBlock0 = idx === 0 && isMifareClassic;

                return (
                  <tr
                    key={idx}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      isTrailer ? 'bg-slate-50/70 dark:bg-slate-900/40' : ''
                    }`}
                  >
                    {isMifareClassic && (
                      <td className="py-1.5 px-3 text-slate-400 font-semibold">
                        {idx < 128 ? (idx % 4 === 0 ? `S${String(sec).padStart(2, '0')}` : '') : (idx - 128) % 16 === 0 ? `S${sec}` : ''}
                      </td>
                    )}
                    <td className="py-1.5 px-3 text-slate-500">{String(idx).padStart(3, '0')}</td>
                    <td className="py-1.5 px-3">
                      <input
                        type="text"
                        value={hex}
                        onChange={(e) => handleBlockChange(idx, e.target.value)}
                        className={`w-full px-2 py-1 rounded border bg-transparent font-mono tracking-wider focus:outline-none focus:ring-1 focus:ring-cyan-500 ${
                          isBlock0
                            ? 'border-violet-500/40 text-violet-400'
                            : isTrailer
                              ? 'border-amber-500/35 text-amber-300'
                              : 'border-transparent hover:border-slate-700 text-slate-800 dark:text-slate-200'
                        }`}
                      />
                    </td>
                    <td className="py-1.5 px-3 text-[11px]">
                      {isBlock0 ? (
                        <span className="px-2 py-0.5 rounded bg-violet-500/15 text-violet-400">Manufacturer / UID</span>
                      ) : isTrailer ? (
                        <div className="flex gap-1 text-[10px]">
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400" title="Key A">
                            A:{hex.slice(0, 6)}..
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400" title="Access">
                            {hex.slice(12, 20)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400" title="Key B">
                            B:{hex.slice(20, 26)}..
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500">Data Block</span>
                      )}
                    </td>
                    <td className="py-1.5 px-3 text-slate-500 select-all">{hexToAscii(hex)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
