import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Trash2, Activity, Check } from 'lucide-react';
import { DiagnosticLogEntry } from '../types';

interface DiagnosticsDrawerProps {
  logs: DiagnosticLogEntry[];
  onClear: () => void;
}

export const DiagnosticsDrawer: React.FC<DiagnosticsDrawerProps> = ({ logs, onClear }) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<'all' | 'warn'>('all');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && endRef.current) {
      endRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs.length, open]);

  const filtered = filter === 'warn'
    ? logs.filter((l) => l.level === 'warn' || l.level === 'error' || l.message.includes('[!]') || l.message.includes('[-]'))
    : logs;

  const latest = logs[logs.length - 1];

  const handleCopy = () => {
    const text = filtered.map((l) => `[${l.timestamp}] [${l.operation}] ${l.message}`).join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="border-t border-slate-200 dark:border-slate-800/90 bg-slate-50 dark:bg-[#0b101b] shrink-0">
      <div
        onClick={() => setOpen((o) => !o)}
        className="flex items-center justify-between px-4 h-9 cursor-pointer select-none hover:bg-slate-100 dark:hover:bg-slate-900/70 transition"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Activity className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 shrink-0">
            Diagnostics Log
          </span>
          <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono">
            {logs.length}
          </span>
          {latest && !open && (
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
              {latest.operation}: {latest.message}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-slate-400 hidden sm:inline">Read-Only Telemetry</span>
          {open ? (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          )}
        </div>
      </div>

      {open && (
        <div className="h-52 flex flex-col border-t border-slate-200 dark:border-slate-800/70">
          <div className="flex items-center justify-between px-4 py-1.5 bg-slate-100/70 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800/60">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setFilter('all')}
                className={`px-2.5 py-0.5 rounded text-xs font-medium transition ${
                  filter === 'all'
                    ? 'bg-cyan-500/15 text-cyan-500 border border-cyan-500/30'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                All Events
              </button>
              <button
                onClick={() => setFilter('warn')}
                className={`px-2.5 py-0.5 rounded text-xs font-medium transition ${
                  filter === 'warn'
                    ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                Warnings & Errors
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleCopy}
                className="flex items-center gap-1 px-2 py-1 text-xs rounded-md text-slate-500 hover:text-slate-200 hover:bg-slate-800/70 transition"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Log'}</span>
              </button>
              <button
                onClick={onClear}
                className="flex items-center gap-1 px-2 py-1 text-xs rounded-md text-slate-500 hover:text-rose-400 hover:bg-slate-800/70 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-2 font-mono text-[11.5px] space-y-0.5">
            {filtered.length === 0 ? (
              <div className="text-slate-500 italic py-6 text-center">No diagnostic events yet.</div>
            ) : (
              filtered.map((entry) => {
                const isErr = entry.level === 'error' || entry.message.includes('[!!]');
                const isWarn = entry.level === 'warn' || entry.message.includes('[!]');
                const isOk = entry.level === 'success' || entry.message.includes('[+]');
                return (
                  <div key={entry.id} className="flex gap-2.5 leading-snug">
                    <span className="text-slate-500 shrink-0">{entry.timestamp}</span>
                    <span className="text-cyan-500/80 shrink-0 w-32 truncate">[{entry.operation}]</span>
                    <span
                      className={
                        isErr
                          ? 'text-rose-400 break-all'
                          : isWarn
                            ? 'text-amber-400 break-all'
                            : isOk
                              ? 'text-emerald-400 break-all'
                              : 'text-slate-600 dark:text-slate-300 break-all'
                      }
                    >
                      {entry.message}
                    </span>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>
        </div>
      )}
    </div>
  );
};
