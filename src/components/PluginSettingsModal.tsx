import {
  Check,
  CheckCheck,
  Copy,
  Globe,
  Palette,
  Settings2,
  SlidersHorizontal,
  Terminal,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {NEON_THEMES, type NeonTheme} from '../data/themes';
import {useI18n} from '../i18n';
import {
  PLUGIN_DEFINITIONS,
  type AutoAcceptFilesMode,
  type GeneralSettings,
  type LocaleCode,
  type NetworkLogEntry,
  type PluginId,
} from '../types/connect';

interface PluginSettingsModalProps {
  isOpen: boolean;
  initialTab?: 'general' | 'modules';
  generalSettings: GeneralSettings;
  onUpdateGeneralSettings: (next: GeneralSettings) => void;
  enabledPlugins: Record<PluginId, boolean>;
  activeTheme: NeonTheme;
  onThemeChange: (themeId: string) => void;
  onTogglePlugin: (pluginId: PluginId) => void;
  onEnableAll: () => void;
  networkLogs: NetworkLogEntry[];
  onCopyLogs: () => void;
  onClearLogs: () => void;
  onClose: () => void;
}

export function PluginSettingsModal({
  isOpen,
  initialTab = 'general',
  generalSettings,
  onUpdateGeneralSettings,
  enabledPlugins,
  activeTheme,
  onThemeChange,
  onTogglePlugin,
  onEnableAll,
  networkLogs,
  onCopyLogs,
  onClearLogs,
  onClose,
}: PluginSettingsModalProps) {
  const {locale, setLocale, t, fmt} = useI18n();
  const [activeTab, setActiveTab] = useState<'general' | 'modules'>(initialTab);
  const [deviceNameDraft, setDeviceNameDraft] = useState(generalSettings.deviceName);
  const [logsCopied, setLogsCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setDeviceNameDraft(generalSettings.deviceName);
    }
  }, [isOpen, initialTab, generalSettings.deviceName]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const activeCount = Object.values(enabledPlugins).filter(Boolean).length;
  const totalCount = PLUGIN_DEFINITIONS.length;

  const commitDeviceName = () => {
    const trimmed = deviceNameDraft.trim();
    if (trimmed !== generalSettings.deviceName) {
      onUpdateGeneralSettings({...generalSettings, deviceName: trimmed});
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="plugins-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[88dvh] rounded-2xl bg-[#121216] border flex flex-col shadow-[0_24px_64px_rgba(0,0,0,0.9)]"
        style={{borderColor: 'rgba(var(--accent-rgb), 0.38)'}}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'rgba(var(--accent-rgb), 0.15)',
                border: '1px solid rgba(var(--accent-rgb), 0.35)',
              }}
            >
              <Settings2 className="w-5 h-5" style={{color: 'var(--accent-color)'}} />
            </div>
            <div className="min-w-0">
              <h3
                id="plugins-modal-title"
                className="font-display font-bold text-base sm:text-lg text-[#FAFAFA] truncate"
              >
                {t.settings.title}
              </h3>
              <p className="text-xs text-[#A1A1AA] tabular-nums truncate">
                {activeTab === 'general'
                  ? t.settings.subtitleGeneral
                  : fmt(t.settings.subtitleModules, {active: activeCount, total: totalCount})}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.settings.closeAria}
            className="w-9 h-9 rounded-lg bg-[#1A1A22] hover:bg-[#24242F] text-[#A1A1AA] hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-4 sm:px-5 pt-3 shrink-0">
          <div
            role="tablist"
            className="grid grid-cols-2 gap-1 rounded-xl bg-[#0B0B0F] border border-zinc-800 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'general'}
              onClick={() => setActiveTab('general')}
              className={`h-9 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'general' ? 'bg-[#1B1B24] text-white' : 'text-[#A1A1AA] hover:text-white'
              }`}
              style={
                activeTab === 'general'
                  ? {border: '1px solid rgba(var(--accent-rgb), 0.45)'}
                  : undefined
              }
            >
              <Settings2 className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
              <span>{t.settings.tabGeneral}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'modules'}
              onClick={() => setActiveTab('modules')}
              className={`h-9 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'modules' ? 'bg-[#1B1B24] text-white' : 'text-[#A1A1AA] hover:text-white'
              }`}
              style={
                activeTab === 'modules'
                  ? {border: '1px solid rgba(var(--accent-rgb), 0.45)'}
                  : undefined
              }
            >
              <SlidersHorizontal className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
              <span>{fmt(t.settings.tabModules, {active: activeCount, total: totalCount})}</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {activeTab === 'general' ? (
            <>
              {/* Device Name */}
              <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 space-y-2">
                <label
                  htmlFor="settings-device-name"
                  className="block text-sm font-semibold text-[#FAFAFA]"
                >
                  {t.settings.deviceNameLabel}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="settings-device-name"
                    type="text"
                    maxLength={40}
                    value={deviceNameDraft}
                    onChange={(e) => setDeviceNameDraft(e.target.value)}
                    onBlur={commitDeviceName}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitDeviceName();
                      }
                    }}
                    placeholder={t.settings.deviceNamePlaceholder}
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#121216] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
                  />
                  <button
                    type="button"
                    onClick={commitDeviceName}
                    className="h-10 px-3.5 rounded-xl bg-[#1A1A22] hover:bg-[#23232E] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] shrink-0 cursor-pointer"
                  >
                    {t.common.save}
                  </button>
                </div>
                <p className="text-[11px] text-[#71717A] leading-relaxed">
                  {t.settings.deviceNameHint}
                </p>
              </div>

              {/* Language Selector */}
              <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Globe className="w-4 h-4 shrink-0" style={{color: 'var(--accent-color)'}} />
                  <span className="text-sm font-semibold text-[#FAFAFA]">
                    {t.settings.languageLabel}
                  </span>
                </div>

                <select
                  aria-label={t.settings.languageLabel}
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as LocaleCode)}
                  className="h-10 px-3 rounded-xl bg-[#121216] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs font-medium text-[#FAFAFA] cursor-pointer"
                >
                  <option value="pt-BR">{t.settings.languageOptions['pt-BR']}</option>
                  <option value="en-US">{t.settings.languageOptions['en-US']}</option>
                </select>
              </div>

              {/* Sound Notifications Toggle */}
              <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 flex items-center justify-between gap-4">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Volume2
                    className="w-4 h-4 shrink-0 mt-0.5"
                    style={{color: 'var(--accent-color)'}}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#FAFAFA]">
                      {t.settings.soundNotificationsLabel}
                    </p>
                    <p className="text-xs text-[#A1A1AA] mt-0.5 leading-relaxed">
                      {t.settings.soundNotificationsDesc}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={generalSettings.soundNotifications}
                  aria-label={t.settings.soundNotificationsLabel}
                  onClick={() =>
                    onUpdateGeneralSettings({
                      ...generalSettings,
                      soundNotifications: !generalSettings.soundNotifications,
                    })
                  }
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                    generalSettings.soundNotifications ? '' : 'bg-zinc-700'
                  }`}
                  style={
                    generalSettings.soundNotifications
                      ? {backgroundColor: 'var(--accent-color)'}
                      : undefined
                  }
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      generalSettings.soundNotifications ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Auto-Accept Files */}
              <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 space-y-2">
                <div>
                  <p className="text-sm font-semibold text-[#FAFAFA]">
                    {t.settings.autoAcceptLabel}
                  </p>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">{t.settings.autoAcceptDesc}</p>
                </div>

                <select
                  aria-label={t.settings.autoAcceptLabel}
                  value={generalSettings.autoAcceptFiles}
                  onChange={(e) =>
                    onUpdateGeneralSettings({
                      ...generalSettings,
                      autoAcceptFiles: e.target.value as AutoAcceptFilesMode,
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-[#121216] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] cursor-pointer"
                >
                  <option value="ask">{t.settings.autoAcceptOptions.ask}</option>
                  <option value="paired">{t.settings.autoAcceptOptions.paired}</option>
                  <option value="never">{t.settings.autoAcceptOptions.never}</option>
                </select>
              </div>

              {/* Neon Theme Picker */}
              <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 text-xs text-[#D4D4D8]">
                  <Palette className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
                  <span className="font-semibold">{t.settings.neonThemeLabel}</span>
                  <span className="text-[#A1A1AA]">{t.settings.themeNames[activeTheme.id]}</span>
                </div>

                <div className="flex items-center gap-2" role="group" aria-label={t.settings.neonThemeLabel}>
                  {NEON_THEMES.map((theme) => {
                    const isSelected = theme.id === activeTheme.id;
                    const themeName = t.settings.themeNames[theme.id];
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => onThemeChange(theme.id)}
                        title={themeName}
                        aria-label={fmt(t.settings.applyThemeAria, {name: themeName})}
                        aria-pressed={isSelected}
                        className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                          isSelected
                            ? 'scale-115 ring-2 ring-white/85 ring-offset-2 ring-offset-[#0B0B0F]'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                        style={{
                          backgroundColor: theme.hex,
                          boxShadow: isSelected ? `0 0 10px ${theme.hex}` : undefined,
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Discreet Local Network Diagnostic Logs */}
              <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Terminal
                      className="w-4 h-4 shrink-0"
                      style={{color: 'var(--accent-color)'}}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#FAFAFA] truncate">
                        {t.settings.logs.title}
                      </p>
                      <p className="text-[11px] text-[#71717A] truncate">
                        {t.settings.logs.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={networkLogs.length === 0}
                      onClick={() => {
                        onCopyLogs();
                        setLogsCopied(true);
                        window.setTimeout(() => setLogsCopied(false), 1600);
                      }}
                      className="h-8 px-2.5 rounded-lg bg-[#16161E] hover:bg-[#20202C] disabled:opacity-40 border border-zinc-800 text-[11px] font-medium text-[#D4D4D8] hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      {logsCopied ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" style={{color: 'var(--accent-color)'}} />
                      )}
                      <span>
                        {logsCopied ? t.settings.logs.copiedBadge : t.settings.logs.copyLogs}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={networkLogs.length === 0}
                      onClick={onClearLogs}
                      className="h-8 px-2.5 rounded-lg bg-[#16161E] hover:bg-red-500/15 disabled:opacity-40 border border-zinc-800 text-[11px] font-medium text-[#A1A1AA] hover:text-red-400 inline-flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{t.settings.logs.clearLogs}</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-lg bg-[#08080B] border border-zinc-800/80 p-2.5 max-h-36 overflow-y-auto font-mono text-[11px] space-y-1">
                  {networkLogs.length === 0 ? (
                    <p className="text-[#71717A] text-center py-2">
                      {t.settings.logs.empty}
                    </p>
                  ) : (
                    networkLogs.map((entry) => (
                      <div key={entry.id} className="flex items-start gap-2 leading-relaxed">
                        <span className="text-[#71717A] shrink-0 tabular-nums">
                          [{entry.timestamp}]
                        </span>
                        <span className="text-[#D4D4D8] break-words">{entry.message}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-2.5">
              {PLUGIN_DEFINITIONS.map((plugin) => {
                const enabled = enabledPlugins[plugin.id];
                const meta = t.plugins[plugin.id];
                return (
                  <div
                    key={plugin.id}
                    className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#FAFAFA]">{meta.name}</p>
                      <p className="text-xs text-[#A1A1AA] mt-0.5 leading-relaxed">
                        {meta.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={fmt(t.settings.togglePluginAria, {name: meta.name})}
                      onClick={() => onTogglePlugin(plugin.id)}
                      className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                        enabled ? '' : 'bg-zinc-700'
                      }`}
                      style={enabled ? {backgroundColor: 'var(--accent-color)'} : undefined}
                    >
                      <span
                        className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-zinc-800/80 flex items-center justify-between gap-3 shrink-0">
          {activeTab === 'modules' ? (
            <button
              type="button"
              onClick={onEnableAll}
              className="h-10 px-3.5 rounded-xl bg-[#1A1A22] hover:bg-[#23232E] border border-zinc-700/80 text-xs font-medium text-[#D4D4D8] hover:text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <CheckCheck className="w-4 h-4 text-emerald-400" />
              <span>{t.settings.enableAll}</span>
            </button>
          ) : (
            <p className="text-[11px] text-[#71717A] truncate">{t.settings.persistenceNote}</p>
          )}

          <button
            type="button"
            onClick={() => {
              commitDeviceName();
              onClose();
            }}
            className="h-10 px-5 rounded-xl text-xs font-semibold text-white transition-all cursor-pointer shrink-0"
            style={{backgroundColor: 'var(--accent-color)'}}
          >
            {t.common.done}
          </button>
        </div>
      </div>
    </div>
  );
}
