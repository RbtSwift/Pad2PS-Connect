import {
  Bell,
  MessageCircle,
  PhoneCall,
  PhoneOff,
  Send,
  Smartphone,
  TerminalSquare,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {useI18n} from '../i18n';
import {connectService} from '../services/connectService';
import type {NotificationItem} from '../types/connect';

interface NotificationsModuleProps {
  notifications: NotificationItem[];
  pauseMediaOnCall: boolean;
  incomingCallActive: boolean;
  onTogglePauseMediaOnCall: () => void;
  onSimulateCall: () => void;
  onDismissNotification: (id: string) => void;
  onQuickReply: (id: string, replyText: string) => void;
}

function getAppBadge(app: NotificationItem['app']) {
  switch (app) {
    case 'WhatsApp':
      return {
        Icon: MessageCircle,
        color: 'text-emerald-400',
        bg: 'bg-emerald-500/12 border-emerald-500/30',
      };
    case 'Discord':
      return {
        Icon: TerminalSquare,
        color: 'text-indigo-400',
        bg: 'bg-indigo-500/12 border-indigo-500/30',
      };
    default:
      return {
        Icon: Smartphone,
        color: 'text-pink-400',
        bg: 'bg-pink-500/12 border-pink-500/30',
      };
  }
}

export function NotificationsModule({
  notifications,
  pauseMediaOnCall,
  incomingCallActive,
  onTogglePauseMediaOnCall,
  onSimulateCall,
  onDismissNotification,
  onQuickReply,
}: NotificationsModuleProps) {
  const {t, fmt} = useI18n();
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [expandedReplyId, setExpandedReplyId] = useState<string | null>(null);
  const [notificationAccess, setNotificationAccess] = useState<boolean | null>(null);

  useEffect(() => {
    void connectService.requestAndroidPermissions('phone');
    void connectService.notificationAccessGranted().then((granted) => {
      setNotificationAccess(granted);
    });
  }, []);

  const handleSendReply = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    const text = (replyDrafts[id] ?? '').trim();
    if (!text) return;
    onQuickReply(id, text);
    setReplyDrafts((prev) => ({...prev, [id]: ''}));
    setExpandedReplyId(null);
  };

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display font-bold text-base text-[#FAFAFA]">
            {t.notifications.title}
          </h3>
          <p className="text-xs text-[#A1A1AA] truncate">{t.notifications.subtitle}</p>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#A1A1AA] tabular-nums shrink-0">
          <Bell className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
          <span>{notifications.length}</span>
        </span>
      </div>

      {notificationAccess === false && (
        <button
          type="button"
          onClick={() => void connectService.openNotificationSettings()}
          className="h-9 px-3 rounded-xl text-[11px] font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
          style={{backgroundColor: 'rgba(var(--accent-rgb), 0.85)'}}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>{t.notifications.enableAccess}</span>
        </button>
      )}

      {/* Call Status & Auto-Pause Setting */}
      <div
        className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
          incomingCallActive
            ? 'bg-emerald-500/10 border-emerald-500/40'
            : 'bg-[#0B0B0F] border-zinc-800/90'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              incomingCallActive
                ? 'bg-emerald-500/20 text-emerald-400 animate-pulse'
                : 'bg-[#15151C] text-[#A1A1AA]'
            }`}
          >
            {incomingCallActive ? <PhoneCall className="w-4 h-4" /> : <PhoneOff className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#FAFAFA] truncate">
              {incomingCallActive
                ? t.notifications.incomingCallSim
                : t.notifications.noActiveCall}
            </p>
            <p className="text-[11px] text-[#A1A1AA] truncate">
              {t.notifications.autoPauseDesc}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onSimulateCall}
            className={`h-8 px-2.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              incomingCallActive
                ? 'bg-red-500/15 border-red-500/35 text-red-300 hover:bg-red-500/25'
                : 'bg-[#181820] border-zinc-700/80 text-[#D4D4D8] hover:text-white'
            }`}
          >
            {incomingCallActive ? t.notifications.endCall : t.notifications.simulateCall}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={pauseMediaOnCall}
            aria-label={t.notifications.autoPauseAria}
            onClick={onTogglePauseMediaOnCall}
            className={`relative w-10 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
              pauseMediaOnCall ? '' : 'bg-zinc-700'
            }`}
            style={pauseMediaOnCall ? {backgroundColor: 'var(--accent-color)'} : undefined}
          >
            <span
              className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                pauseMediaOnCall ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Notifications Feed */}
      <div className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1">
        {notifications.length === 0 ? (
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/80 p-6 text-center">
            <p className="text-xs text-[#71717A]">{t.notifications.empty}</p>
          </div>
        ) : (
          notifications.map((item) => {
            const {Icon, color, bg} = getAppBadge(item.app);
            const isReplying = expandedReplyId === item.id;
            return (
              <article
                key={item.id}
                className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${bg}`}>
                      <Icon className={`w-4 h-4 ${color}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-semibold text-[#FAFAFA] truncate">
                          {item.app}
                        </span>
                        <span aria-hidden="true" className="text-zinc-600">
                          ·
                        </span>
                        <span className="text-[#A1A1AA] truncate">{item.sender}</span>
                        <span aria-hidden="true" className="text-zinc-600">
                          ·
                        </span>
                        <span className="text-[11px] text-[#71717A] whitespace-nowrap">
                          {item.time}
                        </span>
                      </div>
                      <p className="text-xs text-[#D4D4D8] mt-1 leading-relaxed">
                        {item.message}
                      </p>
                      {item.repliedText && (
                        <p className="text-[11px] text-emerald-400 mt-1.5 font-medium">
                          {fmt(t.notifications.repliedPrefix, {text: item.repliedText})}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDismissNotification(item.id)}
                    aria-label={fmt(t.notifications.dismissAria, {sender: item.sender})}
                    title={t.notifications.dismissTitle}
                    className="w-8 h-8 rounded-lg bg-[#16161D] hover:bg-[#22222C] text-[#A1A1AA] hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {item.app !== 'Sistema' && (
                  <div>
                    {isReplying ? (
                      <form
                        onSubmit={(e) => handleSendReply(e, item.id)}
                        className="flex items-center gap-2 pt-1"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={replyDrafts[item.id] ?? ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder={fmt(t.notifications.replyPlaceholder, {app: item.app})}
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#121216] border border-zinc-700 focus:border-zinc-500 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
                        />
                        <button
                          type="submit"
                          disabled={!(replyDrafts[item.id] ?? '').trim()}
                          className="h-9 px-3 rounded-lg text-xs font-semibold text-white disabled:opacity-45 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                          style={{backgroundColor: 'var(--accent-color)'}}
                        >
                          <Send className="w-3 h-3" />
                          <span>{t.common.send}</span>
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setExpandedReplyId(item.id)}
                        className="h-8 px-3 rounded-lg bg-[#16161E] hover:bg-[#20202B] border border-zinc-800 text-[11px] font-medium text-[#D4D4D8] hover:text-white transition-colors cursor-pointer"
                      >
                        {t.notifications.quickReply}
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
