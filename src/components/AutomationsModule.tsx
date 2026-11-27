import {ArrowRight, Plus, Sparkles, Trash2, X, Zap} from 'lucide-react';
import {useEffect, useState} from 'react';
import {useI18n} from '../i18n';
import {connectService} from '../services/connectService';
import {
  AUTOMATION_ACTION_KEYS,
  AUTOMATION_TRIGGER_KEYS,
  type AutomationActionKey,
  type AutomationRule,
  type AutomationTriggerKey,
} from '../types/connect';

interface AutomationsModuleProps {
  rules: AutomationRule[];
  onToggleRule: (id: string) => void;
  onAddRule: (triggerKey: AutomationTriggerKey, actionKey: AutomationActionKey) => void;
  onDeleteRule: (id: string) => void;
  onTestRule: (rule: AutomationRule) => void;
}

export function AutomationsModule({
  rules,
  onToggleRule,
  onAddRule,
  onDeleteRule,
  onTestRule,
}: AutomationsModuleProps) {
  const {t, fmt} = useI18n();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTrigger, setSelectedTrigger] = useState<AutomationTriggerKey>(
    AUTOMATION_TRIGGER_KEYS[1]
  );
  const [selectedAction, setSelectedAction] = useState<AutomationActionKey>(
    AUTOMATION_ACTION_KEYS[1]
  );

  // Localização é necessária para ler o SSID da rede nas automações por contexto.
  useEffect(() => {
    void connectService.requestAndroidPermissions('location');
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddRule(selectedTrigger, selectedAction);
    setIsModalOpen(false);
  };

  const resolveTriggerLabel = (rule: AutomationRule) => {
    const key = rule.triggerKey as AutomationTriggerKey;
    return t.automations.triggers[key] ?? rule.triggerLabel ?? rule.triggerKey;
  };

  const resolveActionLabel = (rule: AutomationRule) => {
    const key = rule.actionKey as AutomationActionKey;
    return t.automations.actions[key] ?? rule.actionLabel ?? rule.actionKey;
  };

  const resolveLastTriggered = (rule: AutomationRule) => {
    if (rule.lastTriggeredKey === 'newly_created') return t.automations.recentlyCreated;
    if (rule.lastTriggeredKey === 'tested_now') return t.automations.testedNow;
    return null;
  };

  const activeCount = rules.filter((r) => r.enabled).length;

  return (
    <>
      <section className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base text-[#FAFAFA]">
              {t.automations.title}
            </h3>
            <p className="text-xs text-[#A1A1AA] truncate">
              {fmt(t.automations.subtitleCount, {active: activeCount, total: rules.length})}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="h-9 px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 transition-all cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(var(--accent-rgb), 0.18)',
              border: '1px solid rgba(var(--accent-rgb), 0.42)',
            }}
          >
            <Plus className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
            <span>{t.automations.newRule}</span>
          </button>
        </div>

        {rules.length === 0 ? (
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/80 p-6 text-center space-y-2.5">
            <Zap className="w-6 h-6 mx-auto text-[#71717A]" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#D4D4D8]">{t.automations.emptyTitle}</p>
              <p className="text-[11px] text-[#71717A]">{t.automations.emptyDesc}</p>
            </div>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="h-9 px-3.5 rounded-lg bg-[#181820] hover:bg-[#22222C] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
              <span>{t.automations.createFirstRule}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {rules.map((rule) => {
              const triggerText = resolveTriggerLabel(rule);
              const actionText = resolveActionLabel(rule);
              const lastTriggeredText = resolveLastTriggered(rule);
              return (
                <div
                  key={rule.id}
                  className={`rounded-xl bg-[#0B0B0F] border p-3.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    rule.enabled ? 'border-zinc-800/90' : 'border-zinc-800/50 opacity-65'
                  }`}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs flex-wrap leading-relaxed">
                      <span className="text-[#A1A1AA]">{t.automations.whenLabel}</span>
                      <span className="font-semibold text-[#FAFAFA]">{triggerText}</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 shrink-0"
                        style={{color: 'var(--accent-color)'}}
                      />
                      <span className="text-[#A1A1AA]">{t.automations.thenLabel}</span>
                      <span className="font-semibold text-emerald-400">{actionText}</span>
                    </div>

                    {lastTriggeredText && (
                      <p className="text-[11px] text-[#71717A] inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" style={{color: 'var(--accent-color)'}} />
                        <span>{lastTriggeredText}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => onTestRule(rule)}
                      disabled={!rule.enabled}
                      title={t.automations.testTitle}
                      className="h-8 px-2.5 rounded-lg bg-[#16161E] hover:bg-[#20202C] disabled:opacity-40 border border-zinc-800 text-[11px] font-medium text-[#D4D4D8] hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Zap className="w-3 h-3" style={{color: 'var(--accent-color)'}} />
                      <span>{t.automations.test}</span>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={rule.enabled}
                      aria-label={fmt(t.automations.toggleAria, {trigger: triggerText})}
                      onClick={() => onToggleRule(rule.id)}
                      className={`relative w-10 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                        rule.enabled ? '' : 'bg-zinc-700'
                      }`}
                      style={rule.enabled ? {backgroundColor: 'var(--accent-color)'} : undefined}
                    >
                      <span
                        className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                          rule.enabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule.id)}
                      aria-label={t.automations.deleteAria}
                      className="w-8 h-8 rounded-lg bg-[#16161E] hover:bg-red-500/15 text-[#71717A] hover:text-red-400 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* New Rule Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-rule-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#121216] border p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.9)] space-y-4"
            style={{borderColor: 'rgba(var(--accent-rgb), 0.42)'}}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h4
                id="new-rule-modal-title"
                className="font-display font-bold text-base text-[#FAFAFA]"
              >
                {t.automations.modalTitle}
              </h4>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label={t.common.close}
                className="w-8 h-8 rounded-lg bg-[#1A1A22] text-[#A1A1AA] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#D4D4D8]">
                  {t.automations.whenFieldLabel}
                </label>
                <select
                  value={selectedTrigger}
                  onChange={(e) => setSelectedTrigger(e.target.value as AutomationTriggerKey)}
                  className="w-full h-10 px-3 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA]"
                >
                  {AUTOMATION_TRIGGER_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {t.automations.triggers[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#D4D4D8]">
                  {t.automations.thenFieldLabel}
                </label>
                <select
                  value={selectedAction}
                  onChange={(e) => setSelectedAction(e.target.value as AutomationActionKey)}
                  className="w-full h-10 px-3 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA]"
                >
                  {AUTOMATION_ACTION_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {t.automations.actions[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-10 rounded-xl bg-[#1A1A22] border border-zinc-700/80 text-xs font-medium text-[#D4D4D8] cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  className="h-10 rounded-xl text-xs font-semibold text-white cursor-pointer"
                  style={{backgroundColor: 'var(--accent-color)'}}
                >
                  {t.automations.saveRule}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
