import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Gauge,
  Radio,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RefreshCw,
  Play,
  Waves,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { AntennaTune, HardwareInfo, TraceFrame } from '../types';

interface SignalPlotterViewProps {
  hardware: HardwareInfo;
  tune: AntennaTune | null;
  busy: boolean;
  onTune: () => Promise<void>;
  onRunCommand: (cmd: string, label: string, timeoutMs?: number) => Promise<string>;
}

export const SignalPlotterView: React.FC<SignalPlotterViewProps> = ({
  hardware,
  tune,
  busy,
  onTune,
  onRunCommand,
}) => {
  const [subTab, setSubTab] = useState<'scope' | 'tune' | 'trace'>('scope');

  // Oscilloscope state
  const [samples, setSamples] = useState<number[]>([]);
  const [sampleCount, setSampleCount] = useState(10000);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState(0);
  const [cursorA, setCursorA] = useState<number | null>(null);
  const [cursorB, setCursorB] = useState<number | null>(null);
  const [demodOutput, setDemodOutput] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef<{ startX: number; startOffset: number } | null>(null);

  // Trace Sniffer state
  const [traceProto, setTraceProto] = useState('14a');
  const [frames, setFrames] = useState<TraceFrame[]>([]);
  const [traceRaw, setTraceRaw] = useState('');

  // Render oscilloscope waveform on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, w, h);

    // Draw oscilloscope grid
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.75)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += w / 10) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += h / 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Center baseline
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (samples.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Click "Capture LF Signal" to plot live antenna samples (scroll to zoom, drag to pan, Shift+Click for cursors)', w / 2, h / 2);
      return;
    }

    const visibleCount = Math.max(64, Math.floor(samples.length / zoom));
    const clampedStart = Math.max(0, Math.min(samples.length - visibleCount, Math.floor(offset)));
    const slice = samples.slice(clampedStart, clampedStart + visibleCount);

    let minV = -128;
    let maxV = 128;
    for (const v of slice) {
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const range = Math.max(10, maxV - minV);

    // Draw waveform
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < slice.length; i++) {
      const x = (i / (slice.length - 1)) * w;
      const norm = (slice[i] - minV) / range;
      const y = h - 18 - norm * (h - 36);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Draw Cursors A & B
    const drawCursor = (sampleIdx: number | null, color: string, label: string) => {
      if (sampleIdx === null) return;
      if (sampleIdx < clampedStart || sampleIdx > clampedStart + visibleCount) return;
      const x = ((sampleIdx - clampedStart) / visibleCount) * w;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${label}:${sampleIdx}`, Math.min(x + 4, w - 70), 16);
    };

    drawCursor(cursorA, '#10b981', 'A');
    drawCursor(cursorB, '#f59e0b', 'B');
  }, [samples, zoom, offset, cursorA, cursorB]);

  const handleCapture = async () => {
    const res = await window.proxlab.captureWaveform(sampleCount);
    setSamples(res.samples);
    setZoom(1);
    setOffset(0);
    setCursorA(null);
    setCursorB(null);
    if (res.raw) setDemodOutput(res.raw);
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (samples.length === 0) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.35 : 0.74;
    setZoom((z) => Math.max(1, Math.min(80, z * factor)));
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (samples.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const visibleCount = Math.max(64, Math.floor(samples.length / zoom));
    const sampleIdx = Math.floor(offset + relX * visibleCount);

    if (e.shiftKey) {
      if (cursorA === null || cursorB !== null) {
        setCursorA(sampleIdx);
        setCursorB(null);
      } else {
        setCursorB(sampleIdx);
      }
      return;
    }

    draggingRef.current = { startX: e.clientX, startOffset: offset };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current || samples.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - draggingRef.current.startX;
    const visibleCount = Math.max(64, Math.floor(samples.length / zoom));
    const deltaSamples = -(dx / rect.width) * visibleCount;
    setOffset(Math.max(0, Math.min(samples.length - visibleCount, draggingRef.current.startOffset + deltaSamples)));
  };

  const handleCanvasMouseUp = () => {
    draggingRef.current = null;
  };

  const handleLoadTrace = async () => {
    const res = await window.proxlab.getTraceList(traceProto);
    setFrames(res.frames);
    setTraceRaw(res.raw);
  };

  const deltaSamples = cursorA !== null && cursorB !== null ? Math.abs(cursorB - cursorA) : null;

  return (
    <div className="space-y-5">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 w-fit">
        {[
          { id: 'scope', label: 'LF Signal Oscilloscope', icon: Activity },
          { id: 'tune', label: 'Antenna Tuning Lab', icon: Gauge },
          { id: 'trace', label: 'Sniff & Protocol Trace', icon: Radio },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as any)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                subTab === t.id
                  ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUBTAB 1: Oscilloscope */}
      {subTab === 'scope' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  disabled={!hardware.connected || busy}
                  onClick={handleCapture}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition"
                >
                  <Waves className="w-4 h-4" /> Capture LF Signal
                </button>
                <select
                  value={sampleCount}
                  onChange={(e) => setSampleCount(Number(e.target.value))}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                >
                  <option value={5000}>5,000 samples</option>
                  <option value={10000}>10,000 samples</option>
                  <option value={20000}>20,000 samples</option>
                  <option value={40000}>40,000 samples</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                {deltaSamples !== null && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 font-mono text-xs">
                    Δ {deltaSamples} samples (RF/{deltaSamples})
                  </span>
                )}
                <button
                  onClick={() => setZoom((z) => Math.min(80, z * 1.5))}
                  className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-cyan-500"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setZoom((z) => Math.max(1, z / 1.5))}
                  className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-cyan-500"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    setZoom(1);
                    setOffset(0);
                    setCursorA(null);
                    setCursorB(null);
                  }}
                  className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-cyan-500"
                  title="Reset View"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#070b14]">
              <canvas
                ref={canvasRef}
                width={1100}
                height={300}
                onWheel={handleCanvasWheel}
                onMouseDown={handleCanvasMouseDown}
                onMouseMove={handleCanvasMouseMove}
                onMouseUp={handleCanvasMouseUp}
                onMouseLeave={handleCanvasMouseUp}
                className="w-full h-[300px] cursor-crosshair block"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-[11px] text-slate-500">
                Scroll to zoom ({zoom.toFixed(1)}×) • Drag to pan • <span className="text-cyan-400">Shift + Click</span> to place A/B measurement cursors
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Auto Demod', cmd: 'lf search -u' },
                  { label: 'ASK Demod', cmd: 'data rawdemod --ab' },
                  { label: 'FSK Demod', cmd: 'data rawdemod --fs' },
                  { label: 'PSK Demod', cmd: 'data rawdemod --p1' },
                  { label: 'NRZ Demod', cmd: 'data rawdemod --nr' },
                  { label: 'Detect Clock', cmd: 'data detectclock' },
                ].map((d) => (
                  <button
                    key={d.label}
                    disabled={busy}
                    onClick={async () => setDemodOutput(await onRunCommand(d.cmd, d.label))}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-xs font-medium transition"
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {demodOutput && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-4">
              <div className="text-xs font-semibold text-cyan-400 mb-2">Demodulation & Buffer Analysis</div>
              <pre className="text-xs font-mono text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl max-h-48 overflow-y-auto whitespace-pre-wrap">
                {demodOutput.trim()}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: Antenna Tuning Lab */}
      {subTab === 'tune' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Proxmark3 Easy Antenna Tuning Lab</h2>
              <p className="text-xs text-slate-500">
                Measure real-time LF (125 / 134 kHz) and HF (13.56 MHz) coil voltages to verify antenna resonance and tag coupling
              </p>
            </div>
            <button
              disabled={!hardware.connected || busy}
              onClick={onTune}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> Run Full Antenna Tune
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                label: 'LF 125.00 kHz',
                mv: tune?.lf125mV ?? null,
                status: tune?.lfStatus || 'unknown',
                note: 'Target: > 18V (optimal 25–42V)',
              },
              {
                label: 'LF 134.00 kHz',
                mv: tune?.lf134mV ?? null,
                status: tune?.lfStatus || 'unknown',
                note: 'Used for FDX-B / TI tags',
              },
              {
                label: 'HF 13.56 MHz',
                mv: tune?.hf1356mV ?? null,
                status: tune?.hfStatus || 'unknown',
                note: 'Target: > 18V (optimal 24–38V)',
              },
            ].map((m) => (
              <div
                key={m.label}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{m.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      m.status === 'optimal'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : m.status === 'weak'
                          ? 'bg-amber-500/15 text-amber-400'
                          : m.status === 'unusable'
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-slate-700/40 text-slate-400'
                    }`}
                  >
                    {m.status}
                  </span>
                </div>
                <div className="text-3xl font-mono font-bold text-slate-900 dark:text-slate-100">
                  {m.mv !== null ? `${(m.mv / 1000).toFixed(2)} V` : '— V'}
                </div>
                <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-500"
                    style={{ width: `${m.mv ? Math.min(100, (m.mv / 45000) * 100) : 0}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-500">{m.note}</div>
              </div>
            ))}
          </div>

          {tune?.raw && (
            <pre className="text-xs font-mono text-slate-400 bg-slate-950 p-4 rounded-xl max-h-52 overflow-y-auto whitespace-pre-wrap">
              {tune.raw}
            </pre>
          )}
        </div>
      )}

      {/* SUBTAB 3: Sniff & Protocol Trace Analyzer */}
      {subTab === 'trace' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Live Sniffing & Protocol Trace Decoder</h2>
                <p className="text-xs text-slate-500">
                  Capture Reader ↔ Card transactions (press physical PM3 button or Stop to end sniffing), then decode every packet
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={traceProto}
                  onChange={(e) => setTraceProto(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
                >
                  <option value="14a">ISO14443-A (14a)</option>
                  <option value="mf">MIFARE Classic (mf)</option>
                  <option value="14b">ISO14443-B (14b)</option>
                  <option value="iclass">HID iCLASS</option>
                  <option value="15">ISO15693 (15)</option>
                  <option value="felica">FeliCa</option>
                  <option value="legic">Legic</option>
                </select>
                <button
                  disabled={busy}
                  onClick={handleLoadTrace}
                  className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition"
                >
                  Decode Trace Buffer
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Sniff ISO14443-A', cmd: 'hf 14a sniff -c -r' },
                { label: 'Sniff MIFARE', cmd: 'hf mf sniff' },
                { label: 'Sniff iCLASS', cmd: 'hf iclass sniff' },
                { label: 'Sniff ISO15693', cmd: 'hf 15 sniff' },
                { label: 'Sniff LF', cmd: 'lf sniff' },
              ].map((s) => (
                <button
                  key={s.label}
                  disabled={!hardware.connected || busy}
                  onClick={() => onRunCommand(s.cmd, s.label, 120000)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500 disabled:opacity-40 text-xs font-semibold transition"
                >
                  <Play className="w-3 h-3 text-emerald-400" /> {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] overflow-hidden">
            {frames.length > 0 ? (
              <div className="max-h-[420px] overflow-y-auto">
                <table className="w-full text-left font-mono text-xs border-collapse">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900 text-slate-500 text-[11px] uppercase">
                    <tr>
                      <th className="py-2 px-3 w-24">Start</th>
                      <th className="py-2 px-3 w-20">Source</th>
                      <th className="py-2 px-3">Hex Payload</th>
                      <th className="py-2 px-3 w-16">CRC</th>
                      <th className="py-2 px-3">Decoded Annotation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                    {frames.map((f) => (
                      <tr key={f.index} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-1.5 px-3 text-slate-500">{f.start}</td>
                        <td className="py-1.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              f.src === 'Rdr'
                                ? 'bg-cyan-500/15 text-cyan-400'
                                : 'bg-emerald-500/15 text-emerald-400'
                            }`}
                          >
                            {f.src}
                          </span>
                        </td>
                        <td className="py-1.5 px-3 text-slate-900 dark:text-slate-100">{f.data}</td>
                        <td className="py-1.5 px-3">
                          {f.crcOk === true ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          ) : f.crcOk === false ? (
                            <XCircle className="w-3.5 h-3.5 text-rose-400" />
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                        <td className="py-1.5 px-3 text-slate-500 dark:text-slate-400">{f.annotation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : traceRaw ? (
              <pre className="p-4 text-xs font-mono text-slate-400 max-h-72 overflow-y-auto whitespace-pre-wrap">
                {traceRaw.trim()}
              </pre>
            ) : (
              <div className="p-10 text-center text-sm text-slate-500">
                Run a Sniff capture or load a trace file, then click <strong className="text-slate-300">Decode Trace Buffer</strong>.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
