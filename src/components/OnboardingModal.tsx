import {Check, Globe, Laptop, Wifi} from 'lucide-react';
import {useState} from 'react';
import {useI18n} from '../i18n';
import type {LocaleCode} from '../types/connect';
import {Pad2PSConnectIcon} from './Pad2PSConnectLogo';

interface OnboardingModalProps {
  isOpen: boolean;
  initialDeviceName: string;
  onComplete: (deviceName: string) => void;
}

export function OnboardingModal({
  isOpen,
  initialDeviceName,
  onComplete,
}: OnboardingModalProps) {
  const {locale, setLocale, t} = useI18n();
  const [deviceName, setDeviceName] = useState(initialDeviceName);
  const [wifiConfirmed, setWifiConfirmed] = useState(true);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wifiConfirmed) return;
    onComplete(deviceName.trim());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#121216] border p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.92)] space-y-5"
        style={{borderColor: 'rgba(var(--accent-rgb), 0.45)'}}
      >
        {/* Header */}
        <div className="flex items-center gap-3.5">
          <div
            className="shrink-0"
            style={{filter: 'drop-shadow(0 0 10px rgba(var(--accent-rgb), 0.4))'}}
          >
            <Pad2PSConnectIcon className="w-11 h-11" />
          </div>
          <div className="min-w-0">
            <h2
              id="onboarding-modal-title"
              className="font-display font-bold text-lg text-[#FAFAFA] leading-tight"
            >
              {t.onboarding.title}
            </h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5 leading-relaxed">
              {t.onboarding.subtitle}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Device Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="onboarding-device-name"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#D4D4D8]"
            >
              <Laptop className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
              <span>{t.onboarding.deviceNameLabel}</span>
            </label>
            <input
              id="onboarding-device-name"
              type="text"
              maxLength={40}
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder={t.onboarding.deviceNamePlaceholder}
              className="w-full h-11 px-3.5 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
            />
          </div>

          {/* Language Selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="onboarding-language"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#D4D4D8]"
            >
              <Globe className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
              <span>{t.onboarding.languageLabel}</span>
            </label>
            <select
              id="onboarding-language"
              value={locale}
              onChange={(e) => setLocale(e.target.value as LocaleCode)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs font-medium text-[#FAFAFA] cursor-pointer"
            >
              <option value="pt-BR">{t.settings.languageOptions['pt-BR']}</option>
              <option value="en-US">{t.settings.languageOptions['en-US']}</option>
            </select>
          </div>

          {/* Wi-Fi / LAN Notice & Confirmation */}
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 space-y-3">
            <div className="flex items-start gap-2.5">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                style={{
                  backgroundColor: 'rgba(var(--accent-rgb), 0.14)',
                  border: '1px solid rgba(var(--accent-rgb), 0.35)',
                }}
              >
                <Wifi className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-semibold text-[#FAFAFA]">
                  {t.onboarding.wifiNoticeTitle}
                </p>
                <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                  {t.onboarding.wifiNoticeDesc}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="checkbox"
              aria-checked={wifiConfirmed}
              onClick={() => setWifiConfirmed((prev) => !prev)}
              className="w-full flex items-center gap-2.5 pt-2 border-t border-zinc-800/80 text-left cursor-pointer"
            >
              <span
                className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                  wifiConfirmed
                    ? 'border-transparent text-white'
                    : 'border-zinc-600 bg-[#14141B]'
                }`}
                style={wifiConfirmed ? {backgroundColor: 'var(--accent-color)'} : undefined}
              >
                {wifiConfirmed && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <span className="text-[11px] font-medium text-[#D4D4D8]">
                {t.onboarding.wifiConfirmLabel}
              </span>
            </button>
          </div>

          <button
            type="submit"
            disabled={!wifiConfirmed}
            className="w-full h-11 rounded-xl text-xs font-semibold text-white transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed neon-glow-accent"
            style={{backgroundColor: 'var(--accent-color)'}}
          >
            {t.onboarding.startButton}
          </button>
        </form>
      </div>
    </div>
  );
}
