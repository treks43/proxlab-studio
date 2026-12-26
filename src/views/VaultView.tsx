import React, { useMemo, useState } from 'react';
import {
  FolderOpen,
  Upload,
  Search,
  Trash2,
  KeyRound,
  GitCompare,
  Plus,
  Save,
  Copy,
  Play,
  FileCode2,
} from 'lucide-react';
import { HexSectorEditor } from '../components/HexSectorEditor';
import { DictionaryInfo, HardwareInfo, VaultCard } from '../types';

interface VaultViewProps {
  hardware: HardwareInfo;
  busy: boolean;
  cards: VaultCard[];
  dictionaries: DictionaryInfo[];
  onRefresh: () => Promise<void>;
  onRunCommand: (cmd: string, label: string) => Promise<string>;
}

export const VaultView: React.FC<VaultViewProps> = ({
  hardware,
  busy,
  cards,
  dictionaries,
  onRefresh,
  onRunCommand,
}) => {
  const [subTab, setSubTab] = useState<'cards' | 'diff' | 'dicts'>('cards');
  const [search, setSearch] = useState('');
  const [freqFilter, setFreqFilter] = useState<'ALL' | 'LF' | 'HF'>('ALL');
  const [selectedCard, setSelectedCard] = useState<VaultCard | null>(null);
  const [editBlocks, setEditBlocks] = useState<string[]>([]);
  const [editFilePath, setEditFilePath] = useState<string | undefined>(undefined);

  // Diff state
  const [diffCardA, setDiffCardA] = useState('');
  const [diffCardB, setDiffCardB] = useState('');
  const [diffBlocksA, setDiffBlocksA] = useState<string[]>([]);
  const [diffBlocksB, setDiffBlocksB] = useState<string[]>([]);

  // Dictionary Editor state
  const [selectedDict, setSelectedDict] = useState<DictionaryInfo | null>(null);
  const [dictContent, setDictContent] = useState('');
  const [newDictName, setNewDictName] = useState('');

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (freqFilter !== 'ALL' && c.frequency !== freqFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.uid.toLowerCase().includes(q) ||
        c.protocol.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [cards, search, freqFilter]);

  const handleSelectCard = async (card: VaultCard) => {
    setSelectedCard(card);
    if (card.dumpFile) {
      try {
        const res = await window.proxlab.vaultReadDump(card.dumpFile);
        setEditBlocks(res.blocks);
        setEditFilePath(res.fullPath);
      } catch {
        setEditBlocks([]);
        setEditFilePath(undefined);
      }
    } else {
      setEditBlocks([]);
      setEditFilePath(undefined);
    }
  };

  const handleImport = async () => {
    const imported = await window.proxlab.vaultImportFile();
    if (imported) {
      await onRefresh();
      await handleSelectCard(imported);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    for (const f of files) {
      const fp = (f as any).path;
      if (fp) {
        await window.proxlab.vaultImportFile(fp);
      }
    }
    await onRefresh();
  };

  const handleDelete = async (id: string) => {
    await window.proxlab.vaultDeleteCard(id);
    if (selectedCard?.id === id) {
      setSelectedCard(null);
      setEditBlocks([]);
    }
    await onRefresh();
  };

  const runDiff = async (idA: string, idB: string) => {
    const a = cards.find((c) => c.id === idA);
    const b = cards.find((c) => c.id === idB);
    if (a?.dumpFile) {
      const resA = await window.proxlab.vaultReadDump(a.dumpFile);
      setDiffBlocksA(resA.blocks);
    }
    if (b?.dumpFile) {
      const resB = await window.proxlab.vaultReadDump(b.dumpFile);
      setDiffBlocksB(resB.blocks);
    }
  };

  const handleSelectDict = async (d: DictionaryInfo) => {
    setSelectedDict(d);
    const lines = await window.proxlab.readDictionary(d.path);
    setDictContent(lines.join('\n'));
  };

  const handleSaveCustomDict = async () => {
    const name = selectedDict?.source === 'custom' ? selectedDict.name : newDictName.trim() || 'custom_keys.dic';
    const lines = dictContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const saved = await window.proxlab.saveCustomDictionary(name, lines);
    setNewDictName('');
    await onRefresh();
    setSelectedDict(saved);
  };

  const quickEmulateCard = async (card: VaultCard) => {
    if (card.frequency === 'LF') {
      if (/EM410/i.test(card.protocol)) {
        await onRunCommand(`lf em 410x sim --id ${card.uid.replace(/\s+/g, '')}`, `Simulate ${card.name}`);
      } else if (/HID/i.test(card.protocol)) {
        await onRunCommand(`lf hid sim -r ${card.uid.replace(/\s+/g, '')}`, `Simulate ${card.name}`);
      }
    } else {
      await onRunCommand(`hf 14a sim -t 1 -u ${card.uid.replace(/\s+/g, '')}`, `Simulate ${card.name}`);
    }
  };

  return (
    <div className="space-y-5" onDragOver={(e) => e.preventDefault()} onDrop={handleDrop}>
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-300 dark:border-slate-800">
          {[
            { id: 'cards', label: `Card Library (${cards.length})`, icon: FileCode2 },
            { id: 'diff', label: 'Visual Dump Diff', icon: GitCompare },
            { id: 'dicts', label: `Key Dictionaries (${dictionaries.length})`, icon: KeyRound },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as any)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                  subTab === t.id
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleImport}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition"
          >
            <Upload className="w-3.5 h-3.5" /> Import Dump (.bin/.json/.eml)
          </button>
          <button
            onClick={() => window.proxlab.vaultOpenFolder()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-xs font-semibold transition"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-400" /> Open Vault Folder
          </button>
        </div>
      </div>

      {/* SUBTAB 1: Card Library */}
      {subTab === 'cards' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Card List */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-4 space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, UID, protocol, tag..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              {(['ALL', 'LF', 'HF'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFreqFilter(f)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                    freqFilter === f
                      ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/40'
                      : 'border-slate-300 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {filteredCards.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-xs text-slate-500">
                  No cards saved yet. Drag & drop `.bin`, `.json`, or `.eml` dump files anywhere here, or save a scanned card from the Dashboard!
                </div>
              ) : (
                filteredCards.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => handleSelectCard(c)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition ${
                      selectedCard?.id === c.id
                        ? 'border-cyan-500 bg-cyan-500/10'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-600 bg-slate-50/50 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{c.name}</div>
                        <div className="text-xs font-mono text-cyan-400 mt-0.5">{c.uid}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          c.frequency === 'HF'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-cyan-500/15 text-cyan-400'
                        }`}
                      >
                        {c.frequency}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-2 text-[11px] text-slate-500">
                      <span>{c.protocol}</span>
                      <span>{c.sizeBytes ? `${c.sizeBytes} B` : 'UID Record'}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Card Detail & Inline Hex Editor */}
          <div className="lg:col-span-7 space-y-4">
            {selectedCard ? (
              <>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{selectedCard.name}</h3>
                      <div className="text-xs font-mono text-cyan-400 mt-0.5">
                        {selectedCard.protocol} • UID: {selectedCard.uid}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        disabled={!hardware.connected || busy}
                        onClick={() => quickEmulateCard(selectedCard)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold transition"
                      >
                        <Play className="w-3.5 h-3.5" /> Emulate
                      </button>
                      {selectedCard.frequency === 'LF' && /EM410/i.test(selectedCard.protocol) && (
                        <button
                          disabled={!hardware.connected || busy}
                          onClick={() =>
                            onRunCommand(
                              `lf em 410x clone --id ${selectedCard.uid.replace(/\s+/g, '')}`,
                              `Clone ${selectedCard.name} to T5577`
                            )
                          }
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition"
                        >
                          <Copy className="w-3.5 h-3.5" /> Clone T5577
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(selectedCard.id)}
                        className="p-2 rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/15 transition"
                        title="Delete from Vault"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {selectedCard.notes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                      {selectedCard.notes}
                    </p>
                  )}
                </div>

                {editBlocks.length > 0 && (
                  <HexSectorEditor
                    title={`Dump Memory — ${selectedCard.name}`}
                    filePath={editFilePath}
                    blocks={editBlocks}
                    onSave={
                      editFilePath
                        ? async (updated) => {
                            await window.proxlab.vaultSaveDump(editFilePath, updated);
                          }
                        : undefined
                    }
                  />
                )}
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-16 text-center text-sm text-slate-500">
                Select a card from the Vault to inspect its metadata, emulate, clone, or edit its hex sectors.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: Side-by-Side Visual Dump Diff */}
      {subTab === 'diff' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div className="space-y-1">
              <label className="text-[11px] uppercase font-semibold text-slate-500">Baseline Dump A</label>
              <select
                value={diffCardA}
                onChange={(e) => setDiffCardA(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Select Dump A...</option>
                {cards
                  .filter((c) => c.dumpFile)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.uid})
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] uppercase font-semibold text-slate-500">Comparison Dump B</label>
              <select
                value={diffCardB}
                onChange={(e) => setDiffCardB(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Select Dump B...</option>
                {cards
                  .filter((c) => c.dumpFile)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.uid})
                    </option>
                  ))}
              </select>
            </div>
            <button
              disabled={!diffCardA || !diffCardB}
              onClick={() => runDiff(diffCardA, diffCardB)}
              className="py-2 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition"
            >
              Compare Dumps Byte-by-Byte
            </button>
          </div>

          {diffBlocksA.length > 0 && diffBlocksB.length > 0 && (
            <div className="rounded-xl border border-slate-800 overflow-hidden max-h-[460px] overflow-y-auto">
              <table className="w-full text-left font-mono text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900 text-slate-500 text-[11px]">
                  <tr>
                    <th className="py-2 px-3 w-16">Blk</th>
                    <th className="py-2 px-3">Dump A</th>
                    <th className="py-2 px-3">Dump B</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {Array.from({ length: Math.max(diffBlocksA.length, diffBlocksB.length) }).map((_, i) => {
                    const a = diffBlocksA[i] || '';
                    const b = diffBlocksB[i] || '';
                    const changed = a !== b;
                    return (
                      <tr key={i} className={changed ? 'bg-amber-500/10' : ''}>
                        <td className="py-1.5 px-3 text-slate-500">{String(i).padStart(3, '0')}</td>
                        <td className={`py-1.5 px-3 ${changed ? 'text-rose-400 font-bold' : 'text-slate-400'}`}>{a || '—'}</td>
                        <td className={`py-1.5 px-3 ${changed ? 'text-emerald-400 font-bold' : 'text-slate-400'}`}>{b || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: Key Dictionary Manager */}
      {subTab === 'dicts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-4 space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={newDictName}
                onChange={(e) => setNewDictName(e.target.value)}
                placeholder="New custom dictionary name..."
                className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <button
                onClick={() => {
                  setSelectedDict(null);
                  setDictContent('# Custom Key Dictionary\nFFFFFFFFFFFF\nA0A1A2A3A4A5\nD3F7D3F7D3F7');
                }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" /> New
              </button>
            </div>
            <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1">
              {dictionaries.map((d) => (
                <div
                  key={d.path}
                  onClick={() => handleSelectDict(d)}
                  className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between transition ${
                    selectedDict?.path === d.path
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div>
                    <div className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100">{d.name}</div>
                    <div className="text-[11px] text-slate-500">{d.keyCount} keys</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      d.source === 'custom'
                        ? 'bg-cyan-500/15 text-cyan-400'
                        : 'bg-slate-700/40 text-slate-400'
                    }`}
                  >
                    {d.source}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {selectedDict ? selectedDict.name : newDictName || 'New Custom Dictionary'}
                </h3>
                <p className="text-xs text-slate-500">One 12-hex MIFARE key or 8-hex T55xx password per line (# for comments)</p>
              </div>
              <button
                onClick={handleSaveCustomDict}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
              >
                <Save className="w-3.5 h-3.5" /> Save to Vault Keys
              </button>
            </div>
            <textarea
              value={dictContent}
              onChange={(e) => setDictContent(e.target.value)}
              rows={18}
              placeholder="Select a dictionary on the left or create a custom key list..."
              className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </div>
        </div>
      )}
    </div>
  );
};
