import {Cpu, ListTree, MemoryStick, RefreshCw, Search, Skull, X} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {useI18n} from '../i18n';
import type {ProcessInfo, ProcessSnapshot} from '../types/connect';

interface TaskManagerModuleProps {
  deviceName: string | null;
  isConnected: boolean;
  onLoad: () => Promise<ProcessSnapshot | null>;
  onKill: (pid: number, force: boolean) => Promise<{ok: boolean; error?: string}>;
}

type SortKey = 'cpu' | 'mem';

export function TaskManagerModule({deviceName, isConnected, onLoad, onKill}: TaskManagerModuleProps) {
  const {t, fmt} = useI18n();
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('cpu');
  const [loading, setLoading] = useState(false);
  const [busyPid, setBusyPid] = useState<number | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ProcessInfo | null>(null);
  const [force, setForce] = useState(false);
  const [notice, setNotice] = useState<{ok: boolean; text: string} | null>(null);

  const load = useCallback(async () => {
    if (!isConnected) return;
    setLoading(true);
    try {
      const snapshot = await onLoad();
      if (snapshot) setProcesses(snapshot.processes ?? []);
      else setNotice({ok: false, text: t.taskManager.loadFailed});
    } finally {
      setLoading(false);
    }
  }, [isConnected, onLoad, t.taskManager.loadFailed]);

  useEffect(() => {
    if (isConnected) void load();
    else setProcesses([]);
  }, [isConnected, load]);

  // Coleta periódica enquanto o módulo está aberto na tela.
  useEffect(() => {
    if (!isConnected) return;
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [isConnected, load]);

  const runKill = async () => {
    if (!confirmTarget) return;
    setBusyPid(confirmTarget.pid);
    try {
      const result = await onKill(confirmTarget.pid, force);
      setNotice({
        ok: result.ok,
        text: result.ok
          ? fmt(t.taskManager.processKilled, {name: confirmTarget.name, pid: confirmTarget.pid})
          : result.error || t.taskManager.killFailed,
      });
      setConfirmTarget(null);
      await load();
    } finally {
      setBusyPid(null);
    }
  };

  const filtered = processes
    .filter((process) => process.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (sort === 'cpu' ? b.cpu - a.cpu || b.mem - a.mem : b.mem - a.mem || b.cpu - a.cpu));

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'rgba(var(--accent-rgb), 0.14)',
              border: '1px solid rgba(var(--accent-rgb), 0.35)',
            }}
          >
            <ListTree className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-[#FAFAFA] truncate">
              {t.taskManager.title}
            </h3>
            <p className="text-[11px] text-[#A1A1AA] truncate">
              {isConnected && deviceName
                ? fmt(t.taskManager.subtitle, {name: deviceName})
                : t.taskManager.disconnected}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={!isConnected || loading}
          aria-label={t.taskManager.refresh}
          className="w-9 h-9 rounded-xl bg-[#1A1A22] hover:bg-[#23232E] border border-zinc-700/80 text-[#D4D4D8] flex items-center justify-center cursor-pointer disabled:opacity-40"
        >
          <RefreshCw
            className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
            style={{color: 'var(--accent-color)'}}
          />
        </button>
      </header>

      {notice && (
        <div
          className={`rounded-xl px-3 py-2 text-[11px] border ${
            notice.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-red-500/10 border-red-500/30 text-red-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[150px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#71717A]" />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.taskManager.searchPlaceholder}
            className="w-full h-9 pl-8 pr-3 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
          />
        </div>

        <div className="inline-flex rounded-xl bg-[#0B0B0F] border border-zinc-800 p-1 gap-1">
          {(
            [
              {key: 'cpu' as SortKey, label: t.taskManager.sortCpu, icon: Cpu},
              {key: 'mem' as SortKey, label: t.taskManager.sortMemory, icon: MemoryStick},
            ]
          ).map((option) => {
            const Icon = option.icon;
            const active = sort === option.key;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                onClick={() => setSort(option.key)}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                  active ? 'bg-[#1D1D26] text-white' : 'text-[#A1A1AA] hover:text-white'
                }`}
                style={active ? {border: '1px solid rgba(var(--accent-rgb), 0.4)'} : undefined}
              >
                <Icon className="w-3 h-3" />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 max-h-72 overflow-y-auto divide-y divide-zinc-800/70">
        {!isConnected ? (
          <p className="text-[11px] text-[#71717A] text-center py-6">{t.taskManager.disconnectedHint}</p>
        ) : filtered.length === 0 ? (
          <p className="text-[11px] text-[#71717A] text-center py-6">
            {loading ? t.taskManager.loading : t.taskManager.empty}
          </p>
        ) : (
          filtered.slice(0, 80).map((process) => (
            <div key={`${process.pid}-${process.name}`} className="px-3 py-2 flex items-center gap-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#FAFAFA] truncate">{process.name}</p>
                <p className="text-[10px] font-mono text-[#71717A] tabular-nums">
                  PID {process.pid}
                </p>
              </div>
              <span className="text-[10px] font-mono text-[#A1A1AA] tabular-nums w-12 text-right">
                {process.cpu}%
              </span>
              <span className="text-[10px] font-mono text-[#A1A1AA] tabular-nums w-16 text-right">
                {process.mem} MB
              </span>
              <button
                type="button"
                onClick={() => {
                  setForce(false);
                  setConfirmTarget(process);
                }}
                disabled={busyPid === process.pid}
                title={t.taskManager.kill}
                aria-label={`${t.taskManager.kill} ${process.name}`}
                className="w-7 h-7 rounded-lg bg-[#1A1A22] hover:bg-red-500/20 border border-zinc-700/80 text-[#A1A1AA] hover:text-red-300 flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <Skull className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>

      {confirmTarget && (
        <div className="rounded-xl bg-[#121216] border border-red-500/40 p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#FAFAFA]">
                {fmt(t.taskManager.killTitle, {name: confirmTarget.name})}
              </p>
              <p className="text-[11px] text-[#A1A1AA] mt-0.5">{t.taskManager.killDesc}</p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmTarget(null)}
              aria-label={t.common.cancel}
              className="w-7 h-7 rounded-lg bg-[#1A1A22] text-[#A1A1AA] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <label className="flex items-center gap-2 text-[11px] text-[#D4D4D8] cursor-pointer">
            <input
              type="checkbox"
              checked={force}
              onChange={(event) => setForce(event.target.checked)}
              className="accent-[var(--accent-color)]"
            />
            <span>{t.taskManager.force}</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmTarget(null)}
              className="flex-1 h-9 rounded-xl bg-[#1A1A22] border border-zinc-700/80 text-[11px] font-medium text-[#D4D4D8] cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              onClick={() => void runKill()}
              disabled={busyPid !== null}
              className="flex-1 h-9 rounded-xl bg-red-500/90 hover:bg-red-500 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {busyPid !== null ? t.taskManager.killing : t.taskManager.confirm}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
