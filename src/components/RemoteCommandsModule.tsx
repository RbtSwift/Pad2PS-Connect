import {
  Camera,
  Gamepad2,
  Lock,
  Moon,
  Plus,
  Power,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {useI18n} from '../i18n';
import type {RemoteCommand} from '../types/connect';

interface RemoteCommandsModuleProps {
  commands: RemoteCommand[];
  onExecuteCommand: (command: RemoteCommand) => void;
  onAddCommand: (name: string, command: string) => void;
  onDeleteCommand?: (id: string) => void;
}

function getCommandIcon(iconKey: RemoteCommand['iconKey']) {
  switch (iconKey) {
    case 'launcher':
      return Gamepad2;
    case 'lock':
      return Lock;
    case 'suspend':
      return Moon;
    case 'power':
      return Power;
    case 'screenshot':
      return Camera;
    default:
      return Terminal;
  }
}

export function RemoteCommandsModule({
  commands,
  onExecuteCommand,
  onAddCommand,
  onDeleteCommand,
}: RemoteCommandsModuleProps) {
  const {t} = useI18n();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [cmdInput, setCmdInput] = useState('');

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
    if (!nameInput.trim() || !cmdInput.trim()) return;
    onAddCommand(nameInput.trim(), cmdInput.trim());
    setNameInput('');
    setCmdInput('');
    setIsModalOpen(false);
  };

  return (
    <>
      <section className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base text-[#FAFAFA]">
              {t.remoteCommands.title}
            </h3>
            <p className="text-xs text-[#A1A1AA] truncate">
              {t.remoteCommands.subtitle}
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
            <span>{t.remoteCommands.newCommand}</span>
          </button>
        </div>

        {commands.length === 0 ? (
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/80 p-6 text-center space-y-2.5">
            <Terminal className="w-6 h-6 mx-auto text-[#71717A]" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#D4D4D8]">
                {t.remoteCommands.emptyTitle}
              </p>
              <p className="text-[11px] text-[#71717A]">
                {t.remoteCommands.emptyDesc}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="h-9 px-3.5 rounded-lg bg-[#181820] hover:bg-[#22222C] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
              <span>{t.remoteCommands.addCommand}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {commands.map((item) => {
              const Icon = getCommandIcon(item.iconKey);
              return (
                <div
                  key={item.id}
                  className={`rounded-xl bg-[#0B0B0F] hover:bg-[#16161F] border p-3 flex items-center gap-2.5 transition-all ${
                    item.danger
                      ? 'border-red-500/25 hover:border-red-500/45'
                      : 'border-zinc-800/90 hover:border-zinc-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onExecuteCommand(item)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left active:scale-[0.99] cursor-pointer"
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        item.danger
                          ? 'bg-red-500/10 border-red-500/30 text-red-400'
                          : 'bg-[#14141B] border-zinc-800'
                      }`}
                    >
                      <Icon
                        className="w-4 h-4"
                        style={!item.danger ? {color: 'var(--accent-color)'} : undefined}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#FAFAFA] truncate">
                        {item.name}
                      </p>
                      <p className="text-[11px] font-mono text-[#71717A] truncate mt-0.5">
                        {item.command}
                      </p>
                    </div>
                  </button>

                  {onDeleteCommand && (
                    <button
                      type="button"
                      onClick={() => onDeleteCommand(item.id)}
                      aria-label={t.automations.deleteAria}
                      className="w-8 h-8 rounded-lg bg-[#16161E] hover:bg-red-500/15 text-[#71717A] hover:text-red-400 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* New Command Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-cmd-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#121216] border p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.9)] space-y-4"
            style={{borderColor: 'rgba(var(--accent-rgb), 0.42)'}}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 id="new-cmd-modal-title" className="font-display font-bold text-base text-[#FAFAFA]">
                {t.remoteCommands.modalTitle}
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

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#D4D4D8]">
                  {t.remoteCommands.nameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder={t.remoteCommands.namePlaceholder}
                  className="w-full h-10 px-3 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#D4D4D8]">
                  {t.remoteCommands.shellLabel}
                </label>
                <input
                  type="text"
                  required
                  value={cmdInput}
                  onChange={(e) => setCmdInput(e.target.value)}
                  placeholder={t.remoteCommands.shellPlaceholder}
                  className="w-full h-10 px-3 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none font-mono text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
                />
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
                  {t.remoteCommands.saveCommand}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
