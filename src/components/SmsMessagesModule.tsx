import {MessageSquare, Plus, Send, User, X} from 'lucide-react';
import {useEffect, useState} from 'react';
import {useI18n} from '../i18n';
import {connectService} from '../services/connectService';
import type {SmsConversation} from '../types/connect';

interface SmsMessagesModuleProps {
  deviceName: string | null;
  conversations: SmsConversation[];
  onSendSms: (conversationId: string, text: string) => void;
  onStartNewSms: (recipient: string, text: string) => string;
}

export function SmsMessagesModule({
  deviceName,
  conversations,
  onSendSms,
  onStartNewSms,
}: SmsMessagesModuleProps) {
  const {t, fmt} = useI18n();
  const [selectedId, setSelectedId] = useState<string>(conversations[0]?.id ?? '');
  const [messageInput, setMessageInput] = useState('');
  const [isComposingNew, setIsComposingNew] = useState(false);
  const [newRecipient, setNewRecipient] = useState('');
  const [newBody, setNewBody] = useState('');

  // Permissões de SMS/contatos são pedidas ao abrir o módulo (Android).
  useEffect(() => {
    void connectService.requestAndroidPermissions('sms');
  }, []);

  const activeConversation =
    conversations.find((c) => c.id === selectedId) ?? conversations[0];

  const handleSendInThread = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = messageInput.trim();
    if (!trimmed || !activeConversation) return;
    onSendSms(activeConversation.id, trimmed);
    setMessageInput('');
  };

  const handleCreateNew = (e: React.FormEvent) => {
    e.preventDefault();
    const recipient = newRecipient.trim();
    const body = newBody.trim();
    if (!recipient || !body) return;
    const createdId = onStartNewSms(recipient, body);
    setSelectedId(createdId);
    setNewRecipient('');
    setNewBody('');
    setIsComposingNew(false);
  };

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display font-bold text-base text-[#FAFAFA]">{t.sms.title}</h3>
          <p className="text-xs text-[#A1A1AA] truncate">
            {deviceName
              ? fmt(t.sms.subtitleConnected, {name: deviceName})
              : t.sms.subtitleIdle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsComposingNew((prev) => !prev)}
          className="h-9 px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: isComposingNew
              ? '#27272A'
              : 'rgba(var(--accent-rgb), 0.18)',
            border: isComposingNew
              ? '1px solid #3F3F46'
              : '1px solid rgba(var(--accent-rgb), 0.42)',
          }}
        >
          {isComposingNew ? (
            <>
              <X className="w-3.5 h-3.5" />
              <span>{t.common.back}</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
              <span>{t.sms.newSms}</span>
            </>
          )}
        </button>
      </div>

      {isComposingNew ? (
        <form
          onSubmit={handleCreateNew}
          className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 space-y-3"
        >
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#D4D4D8]">
              {t.sms.recipientLabel}
            </label>
            <input
              type="text"
              required
              value={newRecipient}
              onChange={(e) => setNewRecipient(e.target.value)}
              placeholder={t.sms.recipientPlaceholder}
              className="w-full h-10 px-3 rounded-xl bg-[#121216] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#D4D4D8]">
              {t.sms.bodyLabel}
            </label>
            <textarea
              rows={3}
              required
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder={t.sms.bodyPlaceholder}
              className="w-full p-3 rounded-xl bg-[#121216] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A] resize-none"
            />
          </div>

          <button
            type="submit"
            className="w-full h-10 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            style={{backgroundColor: 'var(--accent-color)'}}
          >
            <Send className="w-3.5 h-3.5" />
            <span>{t.sms.sendViaPhone}</span>
          </button>
        </form>
      ) : conversations.length === 0 ? (
        <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/80 p-6 text-center space-y-2.5">
          <MessageSquare className="w-6 h-6 mx-auto text-[#71717A]" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#D4D4D8]">{t.sms.emptyTitle}</p>
            <p className="text-[11px] text-[#71717A]">{t.sms.emptyDesc}</p>
          </div>
          <button
            type="button"
            onClick={() => setIsComposingNew(true)}
            className="h-9 px-3.5 rounded-lg bg-[#181820] hover:bg-[#22222C] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
            <span>{t.sms.writeSms}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          {/* Conversations List */}
          <div className="sm:col-span-5 space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
            {conversations.map((conv) => {
              const active = conv.id === activeConversation?.id;
              const lastMsg = conv.messages[conv.messages.length - 1];
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedId(conv.id)}
                  className={`w-full text-left rounded-xl p-2.5 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#171721]'
                      : 'bg-[#0B0B0F] border-zinc-800/80 hover:bg-[#13131A]'
                  }`}
                  style={
                    active
                      ? {borderColor: 'rgba(var(--accent-rgb), 0.45)'}
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <User className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                      <span className="text-xs font-semibold text-[#FAFAFA] truncate">
                        {conv.contactName}
                      </span>
                    </div>
                    {conv.unread && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{backgroundColor: 'var(--accent-color)'}}
                      />
                    )}
                  </div>
                  <p className="text-[11px] text-[#71717A] truncate mt-1">
                    {lastMsg?.text}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Active SMS Thread */}
          {activeConversation && (
            <div className="sm:col-span-7 rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3 flex flex-col justify-between gap-3 min-h-[250px] max-h-[280px]">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-800/80 shrink-0">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#FAFAFA] truncate">
                    {activeConversation.contactName}
                  </p>
                  <p className="text-[11px] font-mono text-[#71717A] tabular-nums">
                    {activeConversation.phone}
                  </p>
                </div>
                <MessageSquare
                  className="w-4 h-4 shrink-0"
                  style={{color: 'var(--accent-color)'}}
                />
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {activeConversation.messages.map((msg) => {
                  const isMe = msg.sender === 'me';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                          isMe
                            ? 'text-white'
                            : 'bg-[#171720] text-[#D4D4D8] border border-zinc-800'
                        }`}
                        style={
                          isMe
                            ? {
                                backgroundColor: 'rgba(var(--accent-rgb), 0.24)',
                                border: '1px solid rgba(var(--accent-rgb), 0.45)',
                              }
                            : undefined
                        }
                      >
                        {msg.text}
                      </div>
                      <span className="text-[10px] font-mono text-[#71717A] mt-0.5 tabular-nums">
                        {msg.time}
                      </span>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSendInThread} className="flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder={t.sms.threadInputPlaceholder}
                  aria-label={t.sms.threadInputAria}
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#121216] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
                />
                <button
                  type="submit"
                  disabled={!messageInput.trim()}
                  aria-label={t.sms.sendAria}
                  className="h-9 px-3 rounded-lg text-xs font-semibold text-white disabled:opacity-45 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  style={{backgroundColor: 'var(--accent-color)'}}
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
