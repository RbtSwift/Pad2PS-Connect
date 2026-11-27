import {
  AlarmClock,
  Lock,
  Moon,
  Network,
  Power,
  RefreshCw,
  RotateCcw,
  Wifi,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {useI18n} from '../i18n';
import type {PowerInfo} from '../types/connect';

interface PowerSessionModuleProps {
  deviceName: string | null;
  isConnected: boolean;
  localInfo: PowerInfo | null;
  onRefreshInfo: () => Promise<PowerInfo | null>;
  onWake: (mac: string, broadcast?: string) => Promise<{ok: boolean; error?: string}>;
  onSession: (action: string, minutes?: number) => Promise<{ok: boolean; error?: string}>;
}

type SessionAction = 'lock' | 'suspend' | 'reboot' | 'shutdown';

export function PowerSessionModule({
  deviceName,
  isConnected,
  localInfo,
  onRefreshInfo,
  onWake,
  onSession,
}: PowerSessionModuleProps) {
  const {t, fmt} = useI18n();
  const [remoteInfo, setRemoteInfo] = useState<PowerInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirm, setConfirm] = useState<SessionAction | null>(null);
  const [minutes, setMinutes] = useState(30);
  const [notice, setNotice] = useState<{ok: boolean; text: string} | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const info = await onRefreshInfo();
      if (info) setRemoteInfo(info);
    } finally {
      setLoading(false);
    }
  }, [onRefreshInfo]);

  useEffect(() => {
    if (isConnected) void refresh();
  }, [isConnected, refresh]);

  const info = remoteInfo ?? localInfo;
  const mac = info?.mac ?? '';

  const wake = async () => {
    setBusy(true);
    try {
      const result = await onWake(mac, info?.broadcast);
      setNotice({
        ok: result.ok,
        text: result.ok
          ? fmt(t.powerSession.wakeSent, {name: deviceName ?? t.common.unknownTarget})
          : result.error || t.powerSession.wakeFailed,
      });
    } finally {
      setBusy(false);
    }
  };

  const runSession = async (action: SessionAction) => {
    setBusy(true);
    try {
      const result = await onSession(action);
      setNotice({
        ok: result.ok,
        text: result.ok
          ? fmt(t.powerSession.executed, {action: t.powerSession.actions[action]})
          : result.error || t.powerSession.failed,
      });
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const scheduleShutdown = async () => {
    setBusy(true);
    try {
      const result = await onSession('timer', minutes);
      setNotice({
        ok: result.ok,
        text: result.ok
          ? fmt(t.powerSession.timerScheduled, {minutes})
          : result.error || t.powerSession.failed,
      });
    } finally {
      setBusy(false);
    }
  };

  const cancelTimer = async () => {
    setBusy(true);
    try {
      const result = await onSession('cancel-timer');
      setNotice({
        ok: result.ok,
        text: result.ok ? t.powerSession.timerCancelled : result.error || t.powerSession.failed,
      });
    } finally {
      setBusy(false);
    }
  };

  const actions: Array<{key: SessionAction; icon: typeof Lock}> = [
    {key: 'lock', icon: Lock},
    {key: 'suspend', icon: Moon},
    {key: 'reboot', icon: RotateCcw},
    {key: 'shutdown', icon: Power},
  ];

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
            <Wifi className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-[#FAFAFA] truncate">
              {t.powerSession.title}
            </h3>
            <p className="text-[11px] text-[#A1A1AA] truncate">
              {isConnected && deviceName
                ? fmt(t.powerSession.subtitle, {name: deviceName})
                : t.powerSession.disconnected}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void refresh()}
          disabled={!isConnected || loading}
          aria-label={t.powerSession.refresh}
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
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3 space-y-1.5">
        <p className="text-[10px] uppercase tracking-wide text-[#71717A] flex items-center gap-1.5">
          <Network className="w-3 h-3" />
          <span>{t.powerSession.wolTitle}</span>
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] text-[#D4D4D8] tabular-nums">
          <span className="truncate">
            <span className="text-[#71717A]">MAC </span>
            {mac || t.powerSession.unknownValue}
          </span>
          <span className="truncate">
            <span className="text-[#71717A]">IP </span>
            {info?.address || t.powerSession.unknownValue}
          </span>
          <span className="truncate">
            <span className="text-[#71717A]">BC </span>
            {info?.broadcast || t.powerSession.unknownValue}
          </span>
          <span className="truncate">
            <span className="text-[#71717A]">PC </span>
            {info?.hostname || deviceName || t.powerSession.unknownValue}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void wake()}
          disabled={busy || !mac}
          className="w-full h-9 mt-1 rounded-xl text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
          style={{backgroundColor: 'var(--accent-color)'}}
        >
          {t.powerSession.wake}
        </button>
        <p className="text-[10px] text-[#71717A] leading-relaxed">{t.powerSession.wakeHint}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.key}
              type="button"
              disabled={!isConnected || busy}
              onClick={() => setConfirm(action.key)}
              className="h-11 rounded-xl bg-[#0B0B0F] hover:bg-[#171720] border border-zinc-800 text-[11px] font-medium text-[#D4D4D8] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
            >
              <Icon className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
              <span>{t.powerSession.actions[action.key]}</span>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3 space-y-2">
        <p className="text-[11px] font-semibold text-[#FAFAFA] flex items-center gap-1.5">
          <AlarmClock className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
          <span>{t.powerSession.timerTitle}</span>
        </p>
        <div className="flex items-center gap-2">
          <select
            value={minutes}
            onChange={(event) => setMinutes(Number(event.target.value))}
            aria-label={t.powerSession.timerTitle}
            className="h-9 px-2.5 rounded-xl bg-[#121216] border border-zinc-800 text-[11px] text-[#FAFAFA] cursor-pointer"
          >
            {[15, 30, 60].map((value) => (
              <option key={value} value={value}>
                {fmt(t.powerSession.minutes, {minutes: value})}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void scheduleShutdown()}
            disabled={!isConnected || busy}
            className="flex-1 h-9 rounded-xl bg-[#1A1A22] hover:bg-[#23232E] border border-zinc-700/80 text-[11px] font-medium text-[#FAFAFA] cursor-pointer disabled:opacity-40"
          >
            {t.powerSession.schedule}
          </button>
          <button
            type="button"
            onClick={() => void cancelTimer()}
            disabled={!isConnected || busy}
            className="h-9 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-[11px] font-medium text-red-200 cursor-pointer disabled:opacity-40"
          >
            {t.powerSession.cancelTimer}
          </button>
        </div>
      </div>

      {confirm && (
        <div className="rounded-xl bg-[#121216] border border-amber-500/40 p-3.5 space-y-2.5">
          <p className="text-xs font-semibold text-[#FAFAFA]">
            {fmt(t.powerSession.confirmTitle, {action: t.powerSession.actions[confirm]})}
          </p>
          <p className="text-[11px] text-[#A1A1AA]">
            {fmt(t.powerSession.confirmDesc, {name: deviceName ?? t.common.unknownTarget})}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirm(null)}
              className="flex-1 h-9 rounded-xl bg-[#1A1A22] border border-zinc-700/80 text-[11px] font-medium text-[#D4D4D8] cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              onClick={() => void runSession(confirm)}
              disabled={busy}
              className="flex-1 h-9 rounded-xl bg-amber-500/90 hover:bg-amber-500 text-[11px] font-semibold text-[#18181B] cursor-pointer disabled:opacity-60"
            >
              {t.powerSession.confirm}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
