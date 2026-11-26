import {
  Camera,
  Gamepad2,
  Lock,
  Moon,
  Plus,
  Power,
  Terminal,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import type {RemoteCommand} from '../types/connect';

interface RemoteCommandsModuleProps {
  commands: RemoteCommand[];
  onExecuteCommand: (command: RemoteCommand) => void;
  onAddCommand: (name: string, command: string) => void;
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
}: RemoteCommandsModuleProps) {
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
              Comandos Remotos
            </h3>
            <p className="text-xs text-[#A1A1AA] truncate">
              Ações rápidas executadas no host conectado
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
            <span>Novo Comando</span>
          </button>
        </div>

        {commands.length === 0 ? (
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/80 p-6 text-center space-y-2.5">
            <Terminal className="w-6 h-6 mx-auto text-[#71717A]" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#D4D4D8]">
                Nenhum comando remoto cadastrado
              </p>
              <p className="text-[11px] text-[#71717A]">
                Adicione scripts ou atalhos de sistema para executar rapidamente no dispositivo conectado.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="h-9 px-3.5 rounded-lg bg-[#181820] hover:bg-[#22222C] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
              <span>Adicionar Comando</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {commands.map((item) => {
              const Icon = getCommandIcon(item.iconKey);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onExecuteCommand(item)}
                  className={`group text-left rounded-xl bg-[#0B0B0F] hover:bg-[#16161F] border p-3.5 flex items-center gap-3 transition-all active:scale-[0.99] cursor-pointer ${
                    item.danger
                      ? 'border-red-500/25 hover:border-red-500/45'
                      : 'border-zinc-800/90 hover:border-zinc-700'
                  }`}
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
                Cadastrar Novo Comando
              </h4>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-lg bg-[#1A1A22] text-[#A1A1AA] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#D4D4D8]">
                  Nome do Atalho
                </label>
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Ex: Abrir PCSX2 em Tela Cheia"
                  className="w-full h-10 px-3 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#D4D4D8]">
                  Comando Shell
                </label>
                <input
                  type="text"
                  required
                  value={cmdInput}
                  onChange={(e) => setCmdInput(e.target.value)}
                  placeholder="Ex: flatpak run net.pcsx2.PCSX2 -fullscreen"
                  className="w-full h-10 px-3 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none font-mono text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-10 rounded-xl bg-[#1A1A22] border border-zinc-700/80 text-xs font-medium text-[#D4D4D8] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="h-10 rounded-xl text-xs font-semibold text-white cursor-pointer"
                  style={{backgroundColor: 'var(--accent-color)'}}
                >
                  Salvar Comando
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
