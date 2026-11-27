import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  FileArchive,
  FileImage,
  FileText,
  FileVideo,
  FolderOpen,
  Globe,
  Link2,
  Package,
  Send,
  UploadCloud,
} from 'lucide-react';
import {useRef, useState} from 'react';
import {useI18n} from '../i18n';
import type {TransferFileType, TransferItem} from '../types/connect';

interface FileTransferModuleProps {
  deviceName: string | null;
  transfers: TransferItem[];
  onSendFiles: (
    files: Array<{name: string; sizeLabel: string; fileType: TransferFileType; file?: File}>
  ) => void;
  onSendUrl: (url: string) => void;
  onOpenFolder: (item: TransferItem) => void;
}

function detectFileType(fileName: string): TransferFileType {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'apk') return 'apk';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) return 'png';
  if (['mp4', 'mkv', 'webm', 'mov'].includes(ext)) return 'mp4';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return 'zip';
  return 'pdf';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function getFileIcon(type: TransferFileType) {
  switch (type) {
    case 'apk':
      return {Icon: Package, color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/25'};
    case 'png':
      return {Icon: FileImage, color: 'text-pink-400', bg: 'bg-pink-500/10 border-pink-500/25'};
    case 'mp4':
      return {Icon: FileVideo, color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/25'};
    case 'zip':
      return {Icon: FileArchive, color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/25'};
    case 'url':
      return {Icon: Globe, color: 'text-sky-400', bg: 'bg-sky-500/10 border-sky-500/25'};
    default:
      return {Icon: FileText, color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/25'};
  }
}

export function FileTransferModule({
  deviceName,
  transfers,
  onSendFiles,
  onSendUrl,
  onOpenFolder,
}: FileTransferModuleProps) {
  const {t, fmt} = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [urlInput, setUrlInput] = useState('');

  const handleFileList = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const mapped = Array.from(fileList).map((f) => ({
      name: f.name,
      sizeLabel: formatBytes(f.size),
      fileType: detectFileType(f.name),
      file: f,
    }));
    onSendFiles(mapped);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileList(e.dataTransfer.files);
    }
  };

  const handleSubmitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    onSendUrl(trimmed);
    setUrlInput('');
  };

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display font-bold text-base text-[#FAFAFA]">
            {t.fileTransfer.title}
          </h3>
          <p className="text-xs text-[#A1A1AA] truncate">
            {deviceName
              ? fmt(t.fileTransfer.subtitleConnected, {name: deviceName})
              : t.fileTransfer.subtitleIdle}
          </p>
        </div>
        <span className="text-xs font-mono text-[#A1A1AA] tabular-nums shrink-0">
          {fmt(t.fileTransfer.itemsCount, {count: transfers.length})}
        </span>
      </div>

      {/* Drag & Drop Area */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-4 sm:p-5 text-center transition-all ${
          isDragging
            ? 'bg-[#181822]'
            : 'bg-[#0B0B0F] border-zinc-800 hover:border-zinc-700'
        }`}
        style={
          isDragging
            ? {
                borderColor: 'var(--accent-color)',
                boxShadow: 'inset 0 0 24px rgba(var(--accent-rgb), 0.15)',
              }
            : undefined
        }
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            handleFileList(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-left">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'rgba(var(--accent-rgb), 0.14)',
                border: '1px solid rgba(var(--accent-rgb), 0.35)',
              }}
            >
              <UploadCloud className="w-5 h-5" style={{color: 'var(--accent-color)'}} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#FAFAFA]">{t.fileTransfer.dropTitle}</p>
              <p className="text-xs text-[#A1A1AA]">{t.fileTransfer.dropSubtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full sm:w-auto h-10 px-4 rounded-xl text-xs font-semibold text-white shrink-0 transition-all cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'var(--accent-color)',
              boxShadow: '0 0 14px rgba(var(--accent-rgb), 0.35)',
            }}
          >
            {t.fileTransfer.selectFiles}
          </button>
        </div>
      </div>

      {/* Quick URL / Link Share */}
      <form onSubmit={handleSubmitUrl} className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Link2 className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder={t.fileTransfer.urlPlaceholder}
            aria-label={t.fileTransfer.urlAria}
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
          />
        </div>
        <button
          type="submit"
          disabled={!urlInput.trim()}
          className="h-10 px-3.5 rounded-xl bg-[#1A1A22] hover:bg-[#23232E] disabled:opacity-45 border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          <Send className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
          <span>{t.fileTransfer.sendLink}</span>
        </button>
      </form>

      {/* Recent Transfers List */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
          {t.fileTransfer.recentTitle}
        </p>

        {transfers.length === 0 ? (
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/80 p-5 text-center">
            <p className="text-xs text-[#71717A]">{t.fileTransfer.empty}</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {transfers.map((item) => {
              const {Icon, color, bg} = getFileIcon(item.fileType);
              const isSending = item.status === 'sending';
              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${bg}`}>
                        <Icon className={`w-4 h-4 ${color}`} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#FAFAFA] truncate">
                          {item.name}
                        </p>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#A1A1AA] tabular-nums">
                          {item.direction === 'sent' ? (
                            <ArrowUpRight className="w-3 h-3 text-sky-400 shrink-0" />
                          ) : (
                            <ArrowDownLeft className="w-3 h-3 text-emerald-400 shrink-0" />
                          )}
                          <span>
                            {item.direction === 'sent' ? t.fileTransfer.sent : t.fileTransfer.received}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{item.sizeLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.timestamp}</span>
                        </div>
                      </div>
                    </div>

                    {isSending ? (
                      <span className="text-[11px] font-mono text-[#FAFAFA] tabular-nums shrink-0">
                        {item.progress}%
                      </span>
                    ) : (
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t.fileTransfer.completed}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenFolder(item)}
                          className="h-8 px-2.5 rounded-lg bg-[#181820] hover:bg-[#22222C] border border-zinc-700/80 text-[11px] font-medium text-[#D4D4D8] hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
                          <span>{t.fileTransfer.openFolder}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {isSending && (
                    <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${item.progress}%`,
                          backgroundColor: 'var(--accent-color)',
                          boxShadow: '0 0 8px rgba(var(--accent-rgb), 0.7)',
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
