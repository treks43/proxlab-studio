import React, { useMemo, useState } from 'react';
import {
  Waves,
  Copy,
  Play,
  Search,
  ShieldAlert,
  KeyRound,
  Cpu,
  Sliders,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { HardwareInfo, T55xxInfo } from '../types';

interface LfWorkbenchViewProps {
  hardware: HardwareInfo;
  busy: boolean;
  onRunCommand: (cmd: string, label: string) => Promise<string>;
}

const LF_PROTOCOLS = [
  { id: 'em410x', label: 'EM410x', freq: '125 kHz', fields: ['id'], placeholder: '0F0368568B (10 hex chars)' },
  { id: 'hid', label: 'HID Prox', freq: '125 kHz', fields: ['raw', 'fc', 'cn'], placeholder: '2004263F8A' },
  { id: 'indala', label: 'Indala', freq: '125 kHz', fields: ['raw'], placeholder: 'A0000000A0002021' },
  { id: 'awid', label: 'AWID', freq: '125 kHz', fields: ['fc', 'cn'], placeholder: 'FC / CN' },
  { id: 'viking', label: 'Viking', freq: '125 kHz', fields: ['id'], placeholder: '1A337B01' },
  { id: 'paradox', label: 'Paradox', freq: '125 kHz', fields: ['fc', 'cn'], placeholder: 'FC / CN' },
  { id: 'fdxb', label: 'FDX-B Animal', freq: '134.2 kHz', fields: ['country', 'national'], placeholder: 'Country & ID' },
  { id: 'io', label: 'ioProx', freq: '125 kHz', fields: ['raw'], placeholder: 'Version/FC/CN' },
  { id: 'pyramid', label: 'Pyramid', freq: '125 kHz', fields: ['fc', 'cn'], placeholder: 'FC / CN' },
  { id: 'hitag', label: 'Hitag 2 / S', freq: '125 kHz', fields: [], placeholder: 'Read / Info' },
];

export const LfWorkbenchView: React.FC<LfWorkbenchViewProps> = ({ hardware, busy, onRunCommand }) => {
  const [proto, setProto] = useState('em410x');
  const [hexId, setHexId] = useState('0F0368568B');
  const [fc, setFc] = useState('101');
  const [cn, setCn] = useState('1337');
  const [country, setCountry] = useState('999');
  const [nationalId, setNationalId] = useState('000123456789');
  const [resultText, setResultText] = useState('');

  // T55xx State
  const [t55Info, setT55Info] = useState<T55xxInfo | null>(null);
  const [t55Password, setT55Password] = useState('');
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);

  // T5577 Block 0 Visual Builder
  const [b0Mod, setB0Mod] = useState<'manchester' | 'fsk1' | 'fsk2' | 'psk1' | 'nrz'>('manchester');
  const [b0Rate, setB0Rate] = useState<number>(64);
  const [b0MaxBlk, setB0MaxBlk] = useState<number>(2);
  const [b0Pwd, setB0Pwd] = useState<boolean>(false);

  const computedBlock0 = useMemo(() => {
    const rateBits: Record<number, number> = { 8: 0, 16: 1, 32: 2, 40: 3, 50: 4, 64: 5, 100: 6, 128: 7 };
    const modBits: Record<string, number> = { manchester: 0x08, fsk1: 0x10, fsk2: 0x14, psk1: 0x18, nrz: 0x00 };
    const br = (rateBits[b0Rate] ?? 5) << 18;
    const mod = (modBits[b0Mod] ?? 0x08) << 10;
    const mb = (b0MaxBlk & 0x07) << 5;
    const pwd = b0Pwd ? 0x10 : 0;
    const val = (br | mod | mb | pwd) >>> 0;
    return val.toString(16).padStart(8, '0').toUpperCase();
  }, [b0Mod, b0Rate, b0MaxBlk, b0Pwd]);

  const activeProto = LF_PROTOCOLS.find((p) => p.id === proto)!;

  const runAction = async (cmd: string, label: string) => {
    const out = await onRunCommand(cmd, label);
    setResultText(out);
  };

  const buildProtocolCommands = () => {
    switch (proto) {
      case 'em410x':
        return {
          read: 'lf em 410x reader',
          clone: `lf em 410x clone --id ${hexId.replace(/\s+/g, '')}`,
          sim: `lf em 410x sim --id ${hexId.replace(/\s+/g, '')}`,
        };
      case 'hid':
        return {
          read: 'lf hid reader',
          clone: hexId.trim()
            ? `lf hid clone -r ${hexId.replace(/\s+/g, '')}`
            : `lf hid clone -w H10301 --fc ${fc} --cn ${cn}`,
          sim: hexId.trim()
            ? `lf hid sim -r ${hexId.replace(/\s+/g, '')}`
            : `lf hid sim -w H10301 --fc ${fc} --cn ${cn}`,
        };
      case 'indala':
        return {
          read: 'lf indala reader',
          clone: `lf indala clone -r ${hexId.replace(/\s+/g, '')}`,
          sim: `lf indala sim -r ${hexId.replace(/\s+/g, '')}`,
        };
      case 'awid':
        return {
          read: 'lf awid reader',
          clone: `lf awid clone --fmt 26 --fc ${fc} --cn ${cn}`,
          sim: `lf awid sim --fmt 26 --fc ${fc} --cn ${cn}`,
        };
      case 'viking':
        return {
          read: 'lf viking reader',
          clone: `lf viking clone --cn ${hexId.replace(/\s+/g, '')}`,
          sim: `lf viking sim --cn ${hexId.replace(/\s+/g, '')}`,
        };
      case 'paradox':
        return {
          read: 'lf paradox reader',
          clone: `lf paradox clone --fc ${fc} --cn ${cn}`,
          sim: `lf paradox sim --fc ${fc} --cn ${cn}`,
        };
      case 'fdxb':
        return {
          read: 'lf fdxb reader',
          clone: `lf fdxb clone -c ${country} -n ${nationalId}`,
          sim: `lf fdxb sim -c ${country} -n ${nationalId}`,
        };
      case 'io':
        return {
          read: 'lf io reader',
          clone: `lf io clone --vn 1 --fc ${fc} --cn ${cn}`,
          sim: `lf io sim --vn 1 --fc ${fc} --cn ${cn}`,
        };
      case 'pyramid':
        return {
          read: 'lf pyramid reader',
          clone: `lf pyramid clone --fc ${fc} --cn ${cn}`,
          sim: `lf pyramid sim --fc ${fc} --cn ${cn}`,
        };
      default:
        return {
          read: 'lf hitag info',
          clone: 'lf hitag reader',
          sim: 'lf hitag sim',
        };
    }
  };

  const cmds = buildProtocolCommands();

  const handleT55Detect = async () => {
    const info = await window.proxlab.runT55xxDetect();
    setT55Info(info);
    setResultText(info.raw);
  };

  const handleT55Dump = async () => {
    const info = await window.proxlab.runT55xxDump(t55Password);
    setT55Info(info);
    setResultText(info.raw);
  };

  const handleT55Wipe = async () => {
    setConfirmWipeOpen(false);
    const cmd = t55Password.trim() ? `lf t55xx wipe -p ${t55Password.trim()}` : 'lf t55xx wipe';
    await runAction(cmd, 'Wipe T5577 Chip');
  };

  return (
    <div className="space-y-6">
      {/* LF Protocol Picker */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Waves className="w-5 h-5 text-cyan-500" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">LF Protocol Workbench (125 / 134 kHz)</h2>
              <p className="text-xs text-slate-500">Select a protocol to Read, Clone to T5577/EM4305, or Emulate directly</p>
            </div>
          </div>
          <button
            disabled={!hardware.connected || busy}
            onClick={() => runAction('lf search', 'LF Auto-Search')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 disabled:opacity-40 text-xs font-semibold transition"
          >
            <Search className="w-3.5 h-3.5" /> LF Auto-Search
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {LF_PROTOCOLS.map((p) => (
            <button
              key={p.id}
              onClick={() => setProto(p.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                proto === p.id
                  ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md shadow-cyan-500/20'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-cyan-500/50'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Dynamic Inputs for Selected Protocol */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          {(activeProto.fields.includes('id') || activeProto.fields.includes('raw')) && (
            <div className="md:col-span-2 space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {proto === 'hid' ? 'Raw Hex ID (leave empty to use FC/CN)' : 'Tag Hex ID'}
              </label>
              <input
                type="text"
                value={hexId}
                onChange={(e) => setHexId(e.target.value.toUpperCase())}
                placeholder={activeProto.placeholder}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
          )}

          {activeProto.fields.includes('fc') && (
            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Facility Code (FC)</label>
              <input
                type="number"
                value={fc}
                onChange={(e) => setFc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
          )}

          {activeProto.fields.includes('cn') && (
            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Card Number (CN)</label>
              <input
                type="number"
                value={cn}
                onChange={(e) => setCn(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
          )}

          {activeProto.fields.includes('country') && (
            <>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Country Code</label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">National Animal ID (12 digits)</label>
                <input
                  type="text"
                  value={nationalId}
                  onChange={(e) => setNationalId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <button
            disabled={!hardware.connected || busy}
            onClick={() => runAction(cmds.read, `Read ${activeProto.label}`)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition"
          >
            <Search className="w-3.5 h-3.5" /> Read {activeProto.label}
          </button>
          <button
            disabled={!hardware.connected || busy}
            onClick={() => runAction(cmds.clone, `Clone ${activeProto.label} to T5577`)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold transition"
          >
            <Copy className="w-3.5 h-3.5" /> Clone to T5577
          </button>
          <button
            disabled={!hardware.connected || busy}
            onClick={() => runAction(cmds.sim, `Simulate ${activeProto.label}`)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-cyan-500 disabled:opacity-40 text-slate-800 dark:text-slate-100 text-xs font-semibold transition"
          >
            <Play className="w-3.5 h-3.5 text-cyan-400" /> Emulate / Simulate
          </button>
        </div>
      </div>

      {/* T5577 Power Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-emerald-500" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">T5577 / T55xx Chip Manager</h3>
                <p className="text-xs text-slate-500">Detect, dump all blocks, recover lost passwords, or safely wipe blanks</p>
              </div>
            </div>
            <button
              disabled={!hardware.connected || busy}
              onClick={() => setConfirmWipeOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 disabled:opacity-40 text-xs font-semibold transition"
            >
              <Trash2 className="w-3.5 h-3.5" /> Wipe T5577
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              disabled={!hardware.connected || busy}
              onClick={handleT55Detect}
              className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-semibold border border-slate-700 transition"
            >
              Detect Chip
            </button>
            <button
              disabled={!hardware.connected || busy}
              onClick={handleT55Dump}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold transition"
            >
              Dump All Blocks
            </button>
            <button
              disabled={!hardware.connected || busy}
              onClick={() => runAction('lf t55xx chk', 'T55xx Password Dictionary Recovery')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/25 disabled:opacity-40 text-xs font-semibold transition"
            >
              <KeyRound className="w-3.5 h-3.5" /> Recover Password (Dict)
            </button>
            <input
              type="text"
              value={t55Password}
              onChange={(e) => setT55Password(e.target.value.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 8))}
              placeholder="Optional 8-hex PWD"
              className="w-40 px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          {t55Info && (
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 uppercase">Chip</div>
                  <div className="font-semibold text-emerald-400 mt-0.5">{t55Info.chipType}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 uppercase">Modulation</div>
                  <div className="font-semibold mt-0.5">{t55Info.modulation}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 uppercase">Bitrate</div>
                  <div className="font-semibold mt-0.5">{t55Info.bitrate}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 uppercase">Password Mode</div>
                  <div className={`font-semibold mt-0.5 ${t55Info.passwordMode ? 'text-amber-400' : 'text-slate-400'}`}>
                    {t55Info.passwordMode ? 'Protected' : 'Open'}
                  </div>
                </div>
              </div>

              {t55Info.blocks.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <table className="w-full text-left font-mono text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-900 text-slate-500 text-[11px]">
                      <tr>
                        <th className="py-1.5 px-3">Page</th>
                        <th className="py-1.5 px-3">Block</th>
                        <th className="py-1.5 px-3">Hex Value</th>
                        <th className="py-1.5 px-3">ASCII</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                      {t55Info.blocks.map((b, i) => (
                        <tr key={i}>
                          <td className="py-1.5 px-3 text-slate-500">P{b.page}</td>
                          <td className="py-1.5 px-3 text-slate-400">B{b.block}</td>
                          <td className="py-1.5 px-3 text-cyan-400 font-semibold">{b.hex}</td>
                          <td className="py-1.5 px-3 text-slate-500">{b.ascii}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Visual Block 0 Configurator */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Visual T5577 Block 0 Builder</h3>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="text-[11px] text-slate-500 uppercase font-semibold">Modulation</label>
              <select
                value={b0Mod}
                onChange={(e) => setB0Mod(e.target.value as any)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="manchester">Manchester (EM410x)</option>
                <option value="fsk2">FSK2a (HID Prox)</option>
                <option value="fsk1">FSK1</option>
                <option value="psk1">PSK1 (Indala)</option>
                <option value="nrz">NRZ / Direct</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-slate-500 uppercase font-semibold">Bitrate</label>
              <select
                value={b0Rate}
                onChange={(e) => setB0Rate(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {[8, 16, 32, 40, 50, 64, 100, 128].map((r) => (
                  <option key={r} value={r}>
                    RF/{r}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-slate-500 uppercase font-semibold">Max Block</label>
              <input
                type="number"
                min={1}
                max={7}
                value={b0MaxBlk}
                onChange={(e) => setB0MaxBlk(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <label className="flex items-center gap-2 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={b0Pwd}
                onChange={(e) => setB0Pwd(e.target.checked)}
                className="accent-cyan-500 w-4 h-4"
              />
              <span className="font-medium text-slate-700 dark:text-slate-300">Password Mode</span>
            </label>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Computed Block 0 Hex</div>
              <div className="text-lg font-mono font-bold text-cyan-400 tracking-widest mt-0.5">
                0x{computedBlock0}
              </div>
            </div>
            <button
              disabled={!hardware.connected || busy}
              onClick={() => runAction(`lf t55xx write -b 0 -d ${computedBlock0}`, 'Write T5577 Block 0')}
              className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition"
            >
              Write Block 0
            </button>
          </div>
        </div>
      </div>

      {/* Structured Operation Summary Card */}
      {resultText && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1624] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="w-4 h-4" /> Latest LF Operation Result
          </div>
          <pre className="text-xs font-mono text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/80 p-3.5 rounded-xl max-h-56 overflow-y-auto whitespace-pre-wrap">
            {resultText.trim()}
          </pre>
        </div>
      )}

      <ConfirmModal
        open={confirmWipeOpen}
        title="Wipe T5577 Chip Memory?"
        description="This will erase all blocks on the T5577 chip currently on the LF antenna and reset Block 0 to factory defaults."
        checklist={[
          'Confirm a writable T5577/T55xx blank is centered on the LF antenna (bottom coil).',
          'If the tag is password protected, enter its 8-hex password first.',
          'Do not remove the tag during the write operation.',
        ]}
        confirmLabel="Wipe T5577 Now"
        danger
        onConfirm={handleT55Wipe}
        onCancel={() => setConfirmWipeOpen(false)}
      />
    </div>
  );
};
