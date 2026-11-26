import {AlertTriangle, CheckCircle2, Info, X} from 'lucide-react';
import {useI18n} from '../i18n';
import type {ToastMessage} from '../types/connect';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({toasts, onDismiss}: ToastStackProps) {
  const {t} = useI18n();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const tone = toast.tone ?? 'accent';
        const borderStyle =
          tone === 'success'
            ? 'border-emerald-500/45'
            : tone === 'warning'
            ? 'border-amber-500/45'
            : tone === 'danger'
            ? 'border-red-500/45'
            : 'border-zinc-700';

        const Icon =
          tone === 'success'
            ? CheckCircle2
            : tone === 'warning' || tone === 'danger'
            ? AlertTriangle
            : Info;

        const iconColor =
          tone === 'success'
            ? 'text-emerald-400'
            : tone === 'warning'
            ? 'text-amber-400'
            : tone === 'danger'
            ? 'text-red-400'
            : '';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-xl bg-[#121216]/95 backdrop-blur-md border ${borderStyle} px-3.5 py-3 shadow-[0_14px_38px_rgba(0,0,0,0.85)] flex items-start gap-2.5`}
            style={
              tone === 'accent'
                ? {borderColor: 'rgba(var(--accent-rgb), 0.45)'}
                : undefined
            }
          >
            <Icon
              className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`}
              style={tone === 'accent' ? {color: 'var(--accent-color)'} : undefined}
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#FAFAFA]">{toast.title}</p>
              {toast.detail && (
                <p className="text-[11px] text-[#A1A1AA] mt-0.5 break-words">
                  {toast.detail}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label={t.common.closeNotice}
              className="text-[#71717A] hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
