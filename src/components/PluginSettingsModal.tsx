import {CheckCheck, Palette, SlidersHorizontal, X} from 'lucide-react';
import {useEffect} from 'react';
import {NEON_THEMES, type NeonTheme} from '../data/themes';
import {PLUGIN_DEFINITIONS, type PluginId} from '../types/connect';

interface PluginSettingsModalProps {
  isOpen: boolean;
  enabledPlugins: Record<PluginId, boolean>;
  activeTheme: NeonTheme;
  onThemeChange: (themeId: string) => void;
  onTogglePlugin: (pluginId: PluginId) => void;
  onEnableAll: () => void;
  onClose: () => void;
}

export function PluginSettingsModal({
  isOpen,
  enabledPlugins,
  activeTheme,
  onThemeChange,
  onTogglePlugin,
  onEnableAll,
  onClose,
}: PluginSettingsModalProps) {
  useEffect(() => {
    if (!isOpen) {
      return;
    }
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
        <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'rgba(var(--accent-rgb), 0.15)',
                border: '1px solid rgba(var(--accent-rgb), 0.35)',
              }}
            >
              <SlidersHorizontal className="w-5 h-5" style={{color: 'var(--accent-color)'}} />
            </div>
            <div>
              <h3
                id="plugins-modal-title"
                className="font-display font-bold text-base sm:text-lg text-[#FAFAFA]"
              >
                Configurações de Módulos
              </h3>
              <p className="text-xs text-[#A1A1AA] tabular-nums">
                {activeCount} de {PLUGIN_DEFINITIONS.length} módulos ativos
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações de módulos"
            className="w-9 h-9 rounded-lg bg-[#1A1A22] hover:bg-[#24242F] text-[#A1A1AA] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Theme Picker */}
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-xs text-[#D4D4D8]">
              <Palette className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
              <span className="font-semibold">Tema Neon:</span>
              <span className="text-[#A1A1AA]">{activeTheme.name}</span>
            </div>

            <div className="flex items-center gap-2" role="group" aria-label="Temas Neon Pad2PS">
              {NEON_THEMES.map((theme) => {
                const isSelected = theme.id === activeTheme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onThemeChange(theme.id)}
                    title={theme.name}
                    aria-label={`Aplicar tema ${theme.name}`}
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

          {/* Plugin Switches */}
          <div className="space-y-2.5">
            {PLUGIN_DEFINITIONS.map((plugin) => {
              const enabled = enabledPlugins[plugin.id];
              return (
                <div
                  key={plugin.id}
                  className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#FAFAFA]">{plugin.name}</p>
                    <p className="text-xs text-[#A1A1AA] mt-0.5 leading-relaxed">
                      {plugin.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Alternar ${plugin.name}`}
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
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-800/80 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onEnableAll}
            className="h-10 px-3.5 rounded-xl bg-[#1A1A22] hover:bg-[#23232E] border border-zinc-700/80 text-xs font-medium text-[#D4D4D8] hover:text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <CheckCheck className="w-4 h-4 text-emerald-400" />
            <span>Ativar Todos</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 rounded-xl text-xs font-semibold text-white transition-all cursor-pointer"
            style={{backgroundColor: 'var(--accent-color)'}}
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}
