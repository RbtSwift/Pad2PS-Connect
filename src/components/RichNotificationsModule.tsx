import {BellRing, Check, Reply, Send, X} from 'lucide-react';
import {useState} from 'react';
import {useI18n} from '../i18n';
import type {NotificationItem} from '../types/connect';

interface RichNotificationsModuleProps {
  notifications: NotificationItem[];
  deviceName: string | null;
  isConnected: boolean;
  onAction: (
    item: NotificationItem,
    actionIndex: number,
    replyText?: string
  ) => Promise<{ok: boolean; error?: string}>;
  onDismiss: (item: NotificationItem) => Promise<{ok: boolean; error?: string}>;
}

export function RichNotificationsModule({
  notifications,
  deviceName,
  isConnected,
  onAction,
  onDismiss,
}: RichNotificationsModuleProps) {
  const {t, fmt} = useI18n();
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [notice, setNotice] = useState<{ok: boolean; text: string} | null>(null);

  const runAction = async (item: NotificationItem, actionIndex: number, text = '') => {
    const result = await onAction(item, actionIndex, text);
    setNotice({
      ok: result.ok,
      text: result.ok ? t.richNotifications.actionDone : result.error || t.richNotifications.actionFailed,
    });
    if (result.ok) {
      setReplyFor(null);
      setReplyText('');
    }
  };

  const reply = async (item: NotificationItem) => {
    const text = replyText.trim();
    if (!text) return;
    const result = await onAction(item, 0, text);
    setNotice({
      ok: result.ok,
      text: result.ok ? t.richNotifications.replySent : result.error || t.richNotifications.actionFailed,
    });
    if (result.ok) {
      setReplyFor(null);
      setReplyText('');
    }
  };

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
      <header className="flex items-center gap-2.5 min-w-0">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'rgba(var(--accent-rgb), 0.14)',
            border: '1px solid rgba(var(--accent-rgb), 0.35)',
          }}
        >
          <BellRing className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
        </div>
        <div className="min-w-0">
          <h3 className="font-display font-bold text-sm text-[#FAFAFA] truncate">
            {t.richNotifications.title}
          </h3>
          <p className="text-[11px] text-[#A1A1AA] truncate">
            {isConnected && deviceName
              ? fmt(t.richNotifications.subtitle, {name: deviceName})
              : t.richNotifications.disconnected}
          </p>
        </div>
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

      <div className="space-y-2 max-h-80 overflow-y-auto">
        {!isConnected ? (
          <p className="text-[11px] text-[#71717A] text-center py-6">
            {t.richNotifications.disconnectedHint}
          </p>
        ) : notifications.length === 0 ? (
          <p className="text-[11px] text-[#71717A] text-center py-6">{t.richNotifications.empty}</p>
        ) : (
          notifications.map((item) => {
            const actions = item.actions ?? [];
            const replying = replyFor === item.id;
            return (
              <div
                key={item.id}
                className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#FAFAFA] truncate">
                      {item.app || t.richNotifications.title}
                    </p>
                    {item.sender && (
                      <p className="text-[10px] text-[#A1A1AA] truncate">{item.sender}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDismiss(item)}
                    aria-label={t.richNotifications.dismiss}
                    title={t.richNotifications.dismiss}
                    className="w-7 h-7 rounded-lg bg-[#1A1A22] hover:bg-red-500/20 border border-zinc-700/80 text-[#A1A1AA] hover:text-red-300 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-xs text-[#D4D4D8] leading-relaxed break-words">{item.message}</p>

                {item.repliedText && (
                  <p className="text-[10px] text-emerald-300 inline-flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    <span>{fmt(t.richNotifications.repliedPrefix, {text: item.repliedText})}</span>
                  </p>
                )}

                {(actions.length > 0 || item.canReply) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.canReply && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyFor(replying ? null : item.id);
                          setReplyText('');
                        }}
                        className="h-7 px-2.5 rounded-lg bg-[#16161E] hover:bg-[#20202C] border border-zinc-800 text-[10px] font-medium text-[#FAFAFA] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Reply className="w-3 h-3" style={{color: 'var(--accent-color)'}} />
                        <span>{t.richNotifications.reply}</span>
                      </button>
                    )}
                    {actions
                      .filter((action) => action.index >= 0)
                      .map((action) => (
                        <button
                          key={`${item.id}-${action.index}`}
                          type="button"
                          onClick={() => void runAction(item, action.index)}
                          className="h-7 px-2.5 rounded-lg bg-[#16161E] hover:bg-[#20202C] border border-zinc-800 text-[10px] font-medium text-[#D4D4D8] hover:text-white cursor-pointer"
                        >
                          {action.title}
                        </button>
                      ))}
                  </div>
                )}

                {replying && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(event) => setReplyText(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          void reply(item);
                        }
                      }}
                      placeholder={t.richNotifications.replyPlaceholder}
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#121216] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-[11px] text-[#FAFAFA] placeholder:text-[#71717A]"
                    />
                    <button
                      type="button"
                      onClick={() => void reply(item)}
                      aria-label={t.richNotifications.sendReply}
                      className="w-8 h-8 rounded-lg text-white flex items-center justify-center cursor-pointer"
                      style={{backgroundColor: 'var(--accent-color)'}}
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
