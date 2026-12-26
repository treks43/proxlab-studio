import React, { useMemo, useState } from 'react';
import { Search, Play, FolderOpen, Layers, CheckCircle2, WifiOff } from 'lucide-react';
import { CommandDef, CommandTreeData, HardwareInfo } from '../types';

interface CommandExplorerViewProps {
  tree: CommandTreeData;
  hardware: HardwareInfo;
  showRdv4: boolean;
  busy: boolean;
  onRunCommand: (cmd: string, label: string, timeoutMs?: number) => Promise<string>;
}

export const CommandExplorerView: React.FC<CommandExplorerViewProps> = ({
  tree,
  hardware,
  showRdv4,
  busy,
  onRunCommand,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedCmd, setSelectedCmd] = useState<CommandDef | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [output, setOutput] = useState('');

  const visibleCategories = useMemo(
    () => tree.categories.filter((c) => showRdv4 || !c.rdv4Only),
    [tree.categories, showRdv4]
  );

  const filteredCommands = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tree.commands.filter((c) => {
      if (!showRdv4 && c.rdv4Only) return false;
      if (selectedCategory !== 'all' && c.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        c.command.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q)
      );
    });
  }, [tree.commands, showRdv4, selectedCategory, search]);

  const selectCommand = (cmd: CommandDef) => {
    setSelectedCmd(cmd);
    setFormValues({});
    setOutput('');
  };

  const builtCommandPreview = useMemo(() => {
    if (!selectedCmd) return '';
    const parts = [selectedCmd.command];
    for (const opt of selectedCmd.options) {
      const val = formValues[opt.flag];
      if (opt.inputType === 'boolean') {
        if (val === true) parts.push(opt.flag);
      } else if (typeof val === 'string' && val.trim()) {
        const needsQuote = val.includes(' ');
        parts.push(`${opt.flag} ${needsQuote ? `"${val.trim()}"` : val.trim()}`);
      }
    }
    return parts.join(' ');
  }, [selectedCmd, formValues]);

  const handleBrowseFile = async (flag: string) => {
    const fp = await window.proxlab.pickFile();
    if (fp) {
      setFormValues((prev) => ({ ...prev, [flag]: fp }));
    }
  };

  const handleRun = async () => {
    if (!selectedCmd || !builtCommandPreview) return;
    const out = await onRunCommand(builtCommandPreview, selectedCmd.command, 90000);
    setOutput(out);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-full">
      {/* Left: Category & Searchable Command Directory */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-4 flex flex-col space-y-3">
        <div>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-500" />
              All Iceman Tools ({filteredCommands.length})
            </h2>
            <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400">
              100% Visual Forms
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Auto-generated GUI controls for every command in your bundled Iceman firmware
          </p>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search any protocol, attack, or utility (e.g. wiegand, ntag, legic, crc)..."
            className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition ${
              selectedCategory === 'all'
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-500 hover:text-slate-200'
            }`}
          >
            All
          </button>
          {visibleCategories.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCategory(c.id)}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition ${
                selectedCategory === c.id
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-500 hover:text-slate-200'
              }`}
            >
              {c.id.toUpperCase()}
            </button>
          ))}
        </div>

        {/* Command List */}
        <div className="flex-1 overflow-y-auto space-y-1.5 max-h-[460px] pr-1">
          {filteredCommands.slice(0, 180).map((cmd) => (
            <div
              key={cmd.command}
              onClick={() => selectCommand(cmd)}
              className={`p-3 rounded-xl border cursor-pointer transition ${
                selectedCmd?.command === cmd.command
                  ? 'border-cyan-500 bg-cyan-500/10'
                  : 'border-slate-200 dark:border-slate-800/80 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                  {cmd.command}
                </span>
                <div className="flex items-center gap-1">
                  {cmd.offline && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[9px] font-bold uppercase">
                      Offline OK
                    </span>
                  )}
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[9px] font-mono">
                    {cmd.options.length} opts
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{cmd.description}</p>
            </div>
          ))}
          {filteredCommands.length > 180 && (
            <div className="text-center text-[11px] text-slate-500 py-2">
              Showing first 180 of {filteredCommands.length} matches — narrow your search to view more.
            </div>
          )}
        </div>
      </div>

      {/* Right: Auto-Generated Visual Parameter Form */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 flex flex-col space-y-4">
        {selectedCmd ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400 text-[10px] font-bold uppercase">
                    {selectedCmd.categoryLabel}
                  </span>
                  {selectedCmd.offline ? (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-bold uppercase">
                      Works Offline & Online
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-bold uppercase">
                      Requires Connected PM3
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-mono font-bold text-slate-900 dark:text-slate-100 mt-1">
                  {selectedCmd.command}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{selectedCmd.description}</p>
              </div>

              <button
                disabled={busy || (!hardware.connected && !selectedCmd.offline)}
                onClick={handleRun}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-bold shadow-lg shadow-cyan-500/20 transition shrink-0"
              >
                <Play className="w-4 h-4" /> Run Tool
              </button>
            </div>

            {!hardware.connected && !selectedCmd.offline && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                <WifiOff className="w-4 h-4 shrink-0" />
                <span>Connect your Proxmark3 Easy to execute this hardware command (offline analysis tools still work right now).</span>
              </div>
            )}

            {/* Dynamic Form Fields */}
            <div className="space-y-3 max-h-[290px] overflow-y-auto pr-1">
              {selectedCmd.options.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  This tool takes no extra options — just click <strong className="text-cyan-400">Run Tool</strong>!
                </div>
              ) : (
                selectedCmd.options.map((opt) => (
                  <div
                    key={opt.flag}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40"
                  >
                    {opt.inputType === 'boolean' ? (
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(formValues[opt.flag])}
                          onChange={(e) =>
                            setFormValues((prev) => ({ ...prev, [opt.flag]: e.target.checked }))
                          }
                          className="mt-0.5 w-4 h-4 accent-cyan-500"
                        />
                        <div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {opt.description || opt.flag}
                            <span className="ml-2 font-mono text-[10px] text-slate-500">
                              {[opt.short, opt.long].filter(Boolean).join(' / ')}
                            </span>
                          </div>
                        </div>
                      </label>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {opt.description || opt.flag}
                          </span>
                          <span className="font-mono text-[10px] text-cyan-400">
                            {[opt.short, opt.long].filter(Boolean).join(' / ')} {opt.argSpec}
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type={opt.inputType === 'number' ? 'number' : 'text'}
                            value={String(formValues[opt.flag] || '')}
                            onChange={(e) =>
                              setFormValues((prev) => ({
                                ...prev,
                                [opt.flag]:
                                  opt.inputType === 'hex'
                                    ? e.target.value.toUpperCase()
                                    : e.target.value,
                              }))
                            }
                            placeholder={
                              opt.inputType === 'hex'
                                ? 'Hex value (e.g. FFFFFFFFFFFF)'
                                : opt.inputType === 'file'
                                  ? 'Select file...'
                                  : opt.argSpec || 'Enter value...'
                            }
                            className="flex-1 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                          {opt.inputType === 'file' && (
                            <button
                              onClick={() => handleBrowseFile(opt.flag)}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-xs"
                            >
                              <FolderOpen className="w-3.5 h-3.5 text-cyan-400" /> Browse
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Result Panel */}
            {output && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Tool Result
                </div>
                <pre className="text-xs font-mono text-slate-300 bg-slate-950 p-3.5 rounded-xl max-h-56 overflow-y-auto whitespace-pre-wrap">
                  {output.trim()}
                </pre>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-10 space-y-2">
            <Layers className="w-10 h-10 text-cyan-500/40" />
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Explore all {tree.totalCommands} Iceman Capabilities Visually
            </div>
            <p className="text-xs text-slate-500 max-w-md">
              Pick any command on the left — including offline crypto calculators (`analyse`), Wiegand decoders, EMV, Legic, Hitag, iCLASS, NFC NDEF, and advanced hardware controls — to configure it using native GUI controls.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
