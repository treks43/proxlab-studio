import React, { useEffect, useState } from 'react';
import {
  Radio,
  Sparkles,
  KeyRound,
  Wand2,
  Layers,
  Grid,
  ShieldCheck,
  BookmarkPlus,
  Play,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { HexSectorEditor } from '../components/HexSectorEditor';
import { DictionaryInfo, HardwareInfo, MifareAttackResult, VaultCard } from '../types';

interface HfWorkbenchViewProps {
  hardware: HardwareInfo;
  busy: boolean;
  dictionaries: DictionaryInfo[];
  vaultCards: VaultCard[];
  onRunCommand: (cmd: string, label: string, timeoutMs?: number) => Promise<string>;
  onVaultRefresh: () => Promise<void>;
}

export const HfWorkbenchView: React.FC<HfWorkbenchViewProps> = ({
  hardware,
  busy,
  dictionaries,
  vaultCards,
  onRunCommand,
  onVaultRefresh,
}) => {
  const [subTab, setSubTab] = useState<'mifare' | 'magic' | 'protocols' | 'hex'>('mifare');

  // MIFARE Attack state
  const [cardSize, setCardSize] = useState<'1k' | '2k' | '4k' | 'mini'>('1k');
  const [dictName, setDictName] = useState('mfc_default_keys.dic');
  const [knownKey, setKnownKey] = useState('FFFFFFFFFFFF');
  const [knownSector, setKnownSector] = useState(0);
  const [targetSector, setTargetSector] = useState(1);
  const [attackResult, setAttackResult] = useState<MifareAttackResult | null>(null);

  // Magic Card Toolkit state
  const [magicUid, setMagicUid] = useState('DEADBEEF');
  const [magicGen, setMagicGen] = useState<'gen1a' | 'gen2' | 'gen4'>('gen1a');
  const [selectedVaultId, setSelectedVaultId] = useState('');
  const [confirmMagicAction, setConfirmMagicAction] = useState<{ title: string; cmd: string; label: string } | null>(null);

  // Other HF Protocol output
  const [protoOutput, setProtoOutput] = useState('');

  // Hex Editor state
  const [hexBlocks, setHexBlocks] = useState<string[]>([]);
  const [hexFilePath, setHexFilePath] = useState<string | undefined>(undefined);
  const [hexTitle, setHexTitle] = useState('Memory Dump Editor');

  useEffect(() => {
    if (dictionaries.length > 0 && !dictionaries.some((d) => d.name === dictName)) {
      const def = dictionaries.find((d) => d.name.includes('mfc_default')) || dictionaries[0];
      setDictName(def.name);
    }
  }, [dictionaries]);

  const launchAttack = async (
    attack: 'autopwn' | 'fchk' | 'darkside' | 'nested' | 'hardnested' | 'staticnested' | 'mfkey32'
  ) => {
    const res = await window.proxlab.runMifareAttack({
      attack,
      cardSize,
      dictName,
      knownKey,
      knownSector,
      targetSector,
    });
    setAttackResult(res);
    if (res.dumpBinPath) {
      try {
        const dump = await window.proxlab.vaultReadDump(res.dumpBinPath);
        setHexBlocks(dump.blocks);
        setHexFilePath(dump.fullPath);
        setHexTitle(`Fresh Dump (${res.uid || cardSize.toUpperCase()})`);
      } catch {}
    }
  };

  const saveAttackDumpToVault = async () => {
    if (!attackResult) return;
    await window.proxlab.vaultSaveCard({
      name: `MIFARE ${cardSize.toUpperCase()} (${attackResult.uid || 'Dumped'})`,
      frequency: 'HF',
      protocol: `MIFARE Classic ${cardSize.toUpperCase()}`,
      uid: attackResult.uid || 'UNKNOWN',
      tags: ['mifare', cardSize, 'autopwn'],
      notes: attackResult.summary,
      sourceDumpPath: attackResult.dumpBinPath || attackResult.dumpJsonPath,
    });
    await onVaultRefresh();
  };

  const loadVaultCardIntoHex = async (cardId: string) => {
    const card = vaultCards.find((c) => c.id === cardId);
    if (!card?.dumpFile) return;
    const res = await window.proxlab.vaultReadDump(card.dumpFile);
    setHexBlocks(res.blocks);
    setHexFilePath(res.fullPath);
    setHexTitle(`${card.name} (${card.uid})`);
    setSubTab('hex');
  };

  const runMagicUidChange = () => {
    const clean = magicUid.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
    const cmd =
      magicGen === 'gen1a'
        ? `hf mf csetuid -u ${clean}`
        : magicGen === 'gen2'
          ? `hf mf wrbl --blk 0 -k FFFFFFFFFFFF -d ${clean}000804006263646566676869`
          : `hf mf gsetuid -u ${clean}`;
    setConfirmMagicAction({
      title: `Write UID ${clean} to Magic ${magicGen.toUpperCase()} Card?`,
      cmd,
      label: `Set Magic UID (${magicGen.toUpperCase()})`,
    });
  };

  const runMagicCloneFromVault = () => {
    const card = vaultCards.find((c) => c.id === selectedVaultId);
    if (!card?.dumpFile) return;
    const cmd =
      magicGen === 'gen1a'
        ? `hf mf cload -f "${card.dumpFile}"`
        : `hf mf restore --1k -f "${card.dumpFile}"`;
    setConfirmMagicAction({
      title: `Clone "${card.name}" onto Magic ${magicGen.toUpperCase()} Card?`,
      cmd,
      label: `Clone Dump to ${magicGen.toUpperCase()}`,
    });
  };

  return (
    <div className="space-y-5">
      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-300 dark:border-slate-800">
          {[
            { id: 'mifare', label: 'MIFARE Cracking & Key Matrix', icon: KeyRound },
            { id: 'magic', label: 'Magic Cards (Gen1a–Gen4)', icon: Wand2 },
            { id: 'protocols', label: 'NTAG, DESFire, iCLASS, 15693 & EMV', icon: Layers },
            { id: 'hex', label: 'Sector & Hex Editor', icon: Grid },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as any)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                  subTab === t.id
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          disabled={!hardware.connected || busy}
          onClick={async () => {
            const out = await onRunCommand('hf search', 'HF Card Search');
            setProtoOutput(out);
          }}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 disabled:opacity-40 text-xs font-semibold transition"
        >
          <Radio className="w-3.5 h-3.5" /> Quick HF Search
        </button>
      </div>

      {/* SUBTAB 1: MIFARE Classic Cracking & Sector Key Matrix */}
      {subTab === 'mifare' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  MIFARE Classic Key Recovery & Autopwn Suite
                </h2>
                <p className="text-xs text-slate-500">
                  Automatically chains dictionary, darkside, nested, staticnested & hardnested attacks and dumps all sectors
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(['1k', '2k', '4k', 'mini'] as const).map((sz) => (
                  <button
                    key={sz}
                    onClick={() => setCardSize(sz)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase border transition ${
                      cardSize === sz
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                        : 'border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-2 space-y-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Key Dictionary ({dictionaries.length} available)
                </label>
                <select
                  value={dictName}
                  onChange={(e) => setDictName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                >
                  {dictionaries.map((d) => (
                    <option key={d.path} value={d.name}>
                      {d.name} ({d.keyCount} keys • {d.source})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Known Key (for Nested/Hardnested)
                </label>
                <input
                  type="text"
                  value={knownKey}
                  onChange={(e) => setKnownKey(e.target.value.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 12))}
                  className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Known Sec</label>
                  <input
                    type="number"
                    min={0}
                    max={39}
                    value={knownSector}
                    onChange={(e) => setKnownSector(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Target Sec</label>
                  <input
                    type="number"
                    min={0}
                    max={39}
                    value={targetSector}
                    onChange={(e) => setTargetSector(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
            </div>

            {/* Attack Action Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-1">
              <button
                disabled={!hardware.connected || busy}
                onClick={() => launchAttack('autopwn')}
                className="col-span-2 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-40 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20 transition"
              >
                <Sparkles className="w-4 h-4" /> 1-Click Autopwn
              </button>
              {[
                { id: 'fchk', label: 'Fast Dict Check' },
                { id: 'darkside', label: 'Darkside' },
                { id: 'nested', label: 'Nested' },
                { id: 'hardnested', label: 'Hardnested' },
                { id: 'staticnested', label: 'StaticNested' },
              ].map((atk) => (
                <button
                  key={atk.id}
                  disabled={!hardware.connected || busy}
                  onClick={() => launchAttack(atk.id as any)}
                  className="py-3 px-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500 disabled:opacity-40 text-xs font-semibold bg-slate-50 dark:bg-slate-900/70 transition"
                >
                  {atk.label}
                </button>
              ))}
            </div>
          </div>

          {/* Color-Coded Sector Key Matrix */}
          {attackResult && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{attackResult.summary}</div>
                  {attackResult.dumpBinPath && (
                    <div className="text-xs font-mono text-emerald-400 mt-0.5">Dump: {attackResult.dumpBinPath}</div>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={saveAttackDumpToVault}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" /> Save to Vault
                  </button>
                  {hexBlocks.length > 0 && (
                    <button
                      onClick={() => setSubTab('hex')}
                      className="px-3.5 py-1.5 rounded-xl border border-emerald-500/40 text-emerald-400 text-xs font-semibold hover:bg-emerald-500/10 transition"
                    >
                      Open in Hex Editor
                    </button>
                  )}
                </div>
              </div>

              {attackResult.sectors.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {attackResult.sectors.map((s) => (
                    <div
                      key={s.sector}
                      className={`p-3 rounded-xl border font-mono text-xs space-y-1.5 ${
                        s.foundA && s.foundB
                          ? 'border-emerald-500/35 bg-emerald-500/5'
                          : s.foundA || s.foundB
                            ? 'border-amber-500/35 bg-amber-500/5'
                            : 'border-rose-500/35 bg-rose-500/5'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          Sector {String(s.sector).padStart(2, '0')}
                        </span>
                        {s.foundA && s.foundB ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-amber-400" />
                        )}
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">Key A:</span>
                        <span className={s.foundA ? 'text-cyan-400' : 'text-rose-400'}>
                          {s.foundA ? s.keyA : 'Locked'}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">Key B:</span>
                        <span className={s.foundB ? 'text-emerald-400' : 'text-rose-400'}>
                          {s.foundB ? s.keyB : 'Locked'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <pre className="text-xs font-mono text-slate-300 bg-slate-950 p-3.5 rounded-xl max-h-56 overflow-y-auto whitespace-pre-wrap">
                  {attackResult.raw}
                </pre>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: Magic Card Toolkit */}
      {subTab === 'magic' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wand2 className="w-5 h-5 text-violet-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Magic Card Generation & UID Writer</h3>
                  <p className="text-xs text-slate-500">Change UID, detect backdoor type, or unlock Gen1a/Gen2/Gen4 tags</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'gen1a', name: 'Gen1a (UID)', desc: 'Chinese Backdoor' },
                { id: 'gen2', name: 'Gen2 (CUID)', desc: 'Direct Block 0 Write' },
                { id: 'gen4', name: 'Gen4 (GTU)', desc: 'Ultimate Magic' },
              ].map((g) => (
                <button
                  key={g.id}
                  onClick={() => setMagicGen(g.id as any)}
                  className={`p-3 rounded-xl border text-left transition ${
                    magicGen === g.id
                      ? 'border-violet-500 bg-violet-500/15'
                      : 'border-slate-300 dark:border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{g.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{g.desc}</div>
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                New UID (4 or 7 bytes hex)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={magicUid}
                  onChange={(e) => setMagicUid(e.target.value.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 14))}
                  className="flex-1 px-3 py-2 font-mono text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  disabled={!hardware.connected || busy}
                  onClick={runMagicUidChange}
                  className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-bold transition"
                >
                  Write UID
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                disabled={!hardware.connected || busy}
                onClick={async () => setProtoOutput(await onRunCommand('hf mf info', 'Detect Magic Capabilities'))}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-violet-400 disabled:opacity-40 text-xs font-semibold"
              >
                Auto-Detect Magic Type
              </button>
              <button
                disabled={!hardware.connected || busy}
                onClick={async () => setProtoOutput(await onRunCommand('hf mf cwipe', 'Wipe Gen1a Card'))}
                className="px-3.5 py-2 rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 text-xs font-semibold"
              >
                Reset / Wipe Gen1a
              </button>
              <button
                disabled={!hardware.connected || busy}
                onClick={async () => setProtoOutput(await onRunCommand('hf mf ginfo', 'Inspect Gen4 GTU'))}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-violet-400 disabled:opacity-40 text-xs font-semibold"
              >
                Read Gen4 GTU Config
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-500" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Clone Saved Vault Dump to Magic Card</h3>
                <p className="text-xs text-slate-500">Pick any HF dump from your Vault and write all sectors + UID</p>
              </div>
            </div>

            <select
              value={selectedVaultId}
              onChange={(e) => setSelectedVaultId(e.target.value)}
              className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">Select a saved HF dump from Card Vault...</option>
              {vaultCards
                .filter((c) => c.frequency === 'HF' && c.dumpFile)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.protocol} ({c.uid})
                  </option>
                ))}
            </select>

            <button
              disabled={!hardware.connected || busy || !selectedVaultId}
              onClick={runMagicCloneFromVault}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold transition"
            >
              Clone Selected Dump to {magicGen.toUpperCase()} Card
            </button>
          </div>
        </div>
      )}

      {/* SUBTAB 3: Other HF Protocols */}
      {subTab === 'protocols' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              title: 'NTAG / MIFARE Ultralight',
              actions: [
                { label: 'Read Info', cmd: 'hf mfu info' },
                { label: 'Full Dump', cmd: 'hf mfu dump' },
                { label: 'Read NDEF', cmd: 'hf mfu ndefread' },
                { label: 'Emulate', cmd: 'hf mfu sim -t 7' },
              ],
            },
            {
              title: 'MIFARE DESFire',
              actions: [
                { label: 'Card Info', cmd: 'hf mfdes info' },
                { label: 'List Applications', cmd: 'hf mfdes lsapp' },
                { label: 'Get Free Mem', cmd: 'hf mfdes freemem' },
                { label: 'Detect Keys', cmd: 'hf mfdes chk' },
              ],
            },
            {
              title: 'HID iCLASS / Picopass',
              actions: [
                { label: 'Read Info', cmd: 'hf iclass info' },
                { label: 'Legacy Dump', cmd: 'hf iclass dump --ki 0' },
                { label: 'Key Check', cmd: 'hf iclass chk -f iclass_default_keys.dic' },
                { label: 'Simulate', cmd: 'hf iclass sim -t 0' },
              ],
            },
            {
              title: 'ISO15693 (Vicinity)',
              actions: [
                { label: 'Tag Info', cmd: 'hf 15 info' },
                { label: 'Dump Memory', cmd: 'hf 15 dump' },
                { label: 'List Readers', cmd: 'hf 15 reader' },
                { label: 'Simulate', cmd: 'hf 15 sim' },
              ],
            },
            {
              title: 'FeliCa & Legic',
              actions: [
                { label: 'FeliCa Info', cmd: 'hf felica info' },
                { label: 'FeliCa Reader', cmd: 'hf felica reader' },
                { label: 'Legic Info', cmd: 'hf legic info' },
                { label: 'Legic Dump', cmd: 'hf legic dump' },
              ],
            },
            {
              title: 'EMV Payment & ISO14443-B',
              actions: [
                { label: 'EMV Scan Public Data', cmd: 'emv scan' },
                { label: 'EMV Search AIDs', cmd: 'emv search' },
                { label: 'ISO14443-B Info', cmd: 'hf 14b info' },
                { label: 'ISO14443-A Info', cmd: 'hf 14a info' },
              ],
            },
          ].map((group) => (
            <div
              key={group.title}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{group.title}</h3>
              <div className="grid grid-cols-2 gap-2">
                {group.actions.map((a) => (
                  <button
                    key={a.label}
                    disabled={!hardware.connected || busy}
                    onClick={async () => setProtoOutput(await onRunCommand(a.cmd, `${group.title}: ${a.label}`))}
                    className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500 disabled:opacity-40 text-xs font-medium bg-slate-50 dark:bg-slate-900/60 transition"
                  >
                    <Play className="w-3 h-3 text-emerald-400" />
                    <span className="truncate">{a.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SUBTAB 4: Interactive Hex / Sector Editor */}
      {subTab === 'hex' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624]">
            <span className="text-xs font-semibold text-slate-500">Load Dump from Vault:</span>
            <select
              onChange={(e) => e.target.value && loadVaultCardIntoHex(e.target.value)}
              defaultValue=""
              className="flex-1 min-w-[240px] px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">Choose a card dump...</option>
              {vaultCards
                .filter((c) => c.dumpFile)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.uid}) — {c.protocol}
                  </option>
                ))}
            </select>
          </div>

          <HexSectorEditor
            title={hexTitle}
            filePath={hexFilePath}
            blocks={hexBlocks}
            onSave={
              hexFilePath
                ? async (updated) => {
                    await window.proxlab.vaultSaveDump(hexFilePath, updated);
                  }
                : undefined
            }
            onWriteToCard={
              hexFilePath && hardware.connected
                ? () =>
                    setConfirmMagicAction({
                      title: 'Write Edited Dump to Card on HF Antenna?',
                      cmd: `hf mf cload -f "${hexFilePath}"`,
                      label: 'Write Edited Dump to Magic Card',
                    })
                : undefined
            }
          />
        </div>
      )}

      {/* Protocol Output Box */}
      {protoOutput && subTab !== 'hex' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-4 space-y-2">
          <div className="text-xs font-semibold text-emerald-400">Latest HF Operation Output</div>
          <pre className="text-xs font-mono text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl max-h-60 overflow-y-auto whitespace-pre-wrap">
            {protoOutput.trim()}
          </pre>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmMagicAction)}
        title={confirmMagicAction?.title || ''}
        description="Modifying Block 0 or cloning a full dump overwrites the tag on the HF antenna. Writing an invalid BCC or locked Access Bits to a Gen2/CUID card can brick it."
        checklist={[
          'Ensure your Magic Card (Gen1a / CUID / Gen4) is flat and centered on the HF antenna.',
          'Verify UID length (4 bytes or 7 bytes) matches the target card.',
          'Keep the card still until the write completes.',
        ]}
        confirmLabel="Write to Card"
        danger
        onConfirm={async () => {
          if (!confirmMagicAction) return;
          const act = confirmMagicAction;
          setConfirmMagicAction(null);
          const out = await onRunCommand(act.cmd, act.label);
          setProtoOutput(out);
        }}
        onCancel={() => setConfirmMagicAction(null)}
      />
    </div>
  );
};
