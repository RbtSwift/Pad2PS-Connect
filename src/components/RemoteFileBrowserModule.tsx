import {
  ArrowLeft,
  Download,
  File,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FileText,
  FileVideo,
  Folder,
  FolderPlus,
  Pencil,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {useI18n} from '../i18n';
import {connectService} from '../services/connectService';
import type {Device, TransferFileType} from '../types/connect';

export interface RemoteEntry {
  name: string;
  path: string;
  type: 'dir' | 'file';
  kind: string;
  size: number;
  modifiedAt: string | number;
}

export interface RemoteListing {
  path: string;
  parent: string | null;
  roots: {id: string; label: string; path: string}[];
  entries: RemoteEntry[];
  storageGranted?: boolean;
}

interface RemoteFileBrowserModuleProps {
  deviceName: string | null;
  isConnected: boolean;
  device: Device | null;
}

function isAndroid(): boolean {
  return Boolean(
    (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
  );
}

const ICONS: Record<string, typeof File> = {
  folder: Folder,
  image: FileImage,
  video: FileVideo,
  audio: FileAudio,
  archive: FileArchive,
  code: FileCode,
  document: FileText,
  file: File,
};

function iconFor(kind: string) {
  const Icon = ICONS[kind] ?? File;
  return Icon;
}

function formatSize(bytes: number): string {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function formatDate(value: string | number, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(locale, {dateStyle: 'short', timeStyle: 'short'});
}

function transferType(name: string): TransferFileType {
  const lower = name.toLowerCase();
  if (lower.endsWith('.apk')) return 'apk';
  if (/\.(png|jpe?g|gif|webp)$/.test(lower)) return 'png';
  if (/\.(mp4|mkv|mov|webm)$/.test(lower)) return 'mp4';
  if (/\.pdf$/.test(lower)) return 'pdf';
  return 'zip';
}

export function RemoteFileBrowserModule({
  deviceName,
  isConnected,
  device,
}: RemoteFileBrowserModuleProps) {
  const {t, locale} = useI18n();
  const android = isAndroid();
  const [listing, setListing] = useState<RemoteListing | null>(null);
  const [path, setPath] = useState<string>('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [storageGranted, setStorageGranted] = useState(true);
  const [dialog, setDialog] = useState<{mode: 'mkdir' | 'rename' | 'delete'; entry?: RemoteEntry} | null>(
    null
  );
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const load = useCallback(
    async (targetPath: string) => {
      if (!isConnected || !device) return;
      setLoading(true);
      setError('');
      try {
        const ack = await connectService.moduleAction(device, 'fs:list', {path: targetPath});
        if (!ack.ok) {
          setError(ack.error || t.remoteFileBrowser.loadFailed);
          return;
        }
        const result = ack.result as RemoteListing;
        setListing(result);
        setPath(result.path);
        if (typeof result.storageGranted === 'boolean') setStorageGranted(result.storageGranted);
      } finally {
        setLoading(false);
      }
    },
    [device, isConnected, t.remoteFileBrowser.loadFailed]
  );

  useEffect(() => {
    if (!isConnected) {
      setListing(null);
      return;
    }
    void load('');
    if (android) {
      void connectService.storageStatus().then((status) => setStorageGranted(status.granted));
    }
  }, [android, isConnected, load]);

  const run = async (type: string, fields: Record<string, unknown>, success: string) => {
    if (!device) return;
    setBusy(true);
    try {
      const ack = await connectService.moduleAction(device, type, fields);
      if (!ack.ok) {
        setError(ack.error || t.remoteFileBrowser.actionFailed);
        return;
      }
      setNotice(success);
      await load(path);
    } finally {
      setBusy(false);
      setDialog(null);
      setDraft('');
    }
  };

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await connectService.sendFiles(
      device,
      Array.from(files).map((file) => ({
        name: file.name,
        sizeLabel: formatSize(file.size),
        fileType: transferType(file.name),
        file,
      }))
    );
    setNotice(t.remoteFileBrowser.uploadSent);
  };

  const entries = (listing?.entries ?? []).filter((entry) =>
    entry.name.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'rgba(var(--accent-rgb), 0.14)',
              border: '1px solid rgba(var(--accent-rgb), 0.35)',
            }}
          >
            <Folder className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-[#FAFAFA] truncate">
              {t.remoteFileBrowser.title}
            </h3>
            <p className="text-[11px] text-[#A1A1AA] truncate">
              {isConnected && deviceName
                ? t.remoteFileBrowser.subtitle.replace('{{name}}', deviceName)
                : t.remoteFileBrowser.disconnected}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void load(path)}
            disabled={!isConnected || loading}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#FAFAFA] disabled:opacity-40"
            title={t.remoteFileBrowser.refresh}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={!isConnected}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#FAFAFA] disabled:opacity-40"
            title={t.remoteFileBrowser.upload}
          >
            <Upload className="w-4 h-4" />
          </button>
          <input
            ref={fileInput}
            type="file"
            multiple
            className="hidden"
            onChange={(event) => void upload(event.target.files)}
          />
        </div>
      </header>

      {android && !storageGranted && (
        <button
          type="button"
          onClick={() => void connectService.openAllFilesAccessSettings()}
          className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[11px] text-[#FCA5A5]"
          style={{backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.35)'}}
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{t.remoteFileBrowser.storagePermission}</span>
        </button>
      )}

      {!isConnected ? (
        <p className="text-xs text-[#71717A] py-6 text-center">{t.remoteFileBrowser.hint}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => listing?.parent && void load(listing.parent)}
              disabled={!listing?.parent}
              className="p-2 rounded-lg bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA] disabled:opacity-30"
              title={t.remoteFileBrowser.up}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex-1 min-w-[140px] flex items-center gap-2 rounded-lg bg-[#18181B] px-2.5 py-1.5">
              <Search className="w-3.5 h-3.5 text-[#71717A]" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t.remoteFileBrowser.search}
                className="bg-transparent text-xs text-[#FAFAFA] outline-none w-full placeholder:text-[#52525B]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setDialog({mode: 'mkdir'});
                setDraft(t.remoteFileBrowser.newFolderName);
              }}
              className="p-2 rounded-lg bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]"
              title={t.remoteFileBrowser.newFolder}
            >
              <FolderPlus className="w-4 h-4" />
            </button>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {(listing?.roots ?? []).map((root) => (
              <button
                key={root.id}
                type="button"
                onClick={() => void load(root.path)}
                className={`px-2.5 py-1 rounded-lg text-[10px] whitespace-nowrap ${
                  listing?.path === root.path
                    ? 'text-[#FAFAFA]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
                style={{
                  backgroundColor:
                    listing?.path === root.path ? 'rgba(var(--accent-rgb), 0.18)' : '#18181B',
                }}
              >
                {root.label}
              </button>
            ))}
          </div>

          <p className="text-[10px] text-[#52525B] truncate font-mono">{path || '—'}</p>

          <div className="max-h-80 overflow-y-auto rounded-xl divide-y divide-[#27272A]">
            {entries.length === 0 && !loading && (
              <p className="text-xs text-[#71717A] py-6 text-center">{t.remoteFileBrowser.empty}</p>
            )}
            {entries.map((entry) => {
              const Icon = iconFor(entry.kind);
              return (
                <div key={entry.path} className="flex items-center gap-2.5 px-2 py-2 hover:bg-[#18181B]">
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={{
                      color: entry.type === 'dir' ? 'var(--accent-color)' : '#A1A1AA',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => (entry.type === 'dir' ? void load(entry.path) : undefined)}
                    className="flex-1 min-w-0 text-left"
                    title={entry.path}
                  >
                    <span className="block text-xs text-[#FAFAFA] truncate">{entry.name}</span>
                    <span className="block text-[10px] text-[#71717A]">
                      {entry.type === 'dir' ? t.remoteFileBrowser.folder : formatSize(entry.size)} ·{' '}
                      {formatDate(entry.modifiedAt, locale)}
                    </span>
                  </button>
                  <div className="flex items-center gap-0.5">
                    {entry.type === 'file' && (
                      <button
                        type="button"
                        onClick={() =>
                          void run('fs:download', {path: entry.path}, t.remoteFileBrowser.downloadStarted)
                        }
                        className="p-1.5 rounded text-[#A1A1AA] hover:text-[#FAFAFA]"
                        title={t.remoteFileBrowser.download}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDialog({mode: 'rename', entry});
                        setDraft(entry.name);
                      }}
                      className="p-1.5 rounded text-[#A1A1AA] hover:text-[#FAFAFA]"
                      title={t.remoteFileBrowser.rename}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDialog({mode: 'delete', entry})}
                      className="p-1.5 rounded text-[#A1A1AA] hover:text-[#F87171]"
                      title={t.remoteFileBrowser.remove}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {(error || notice) && (
        <p className={`text-[11px] ${error ? 'text-[#F87171]' : 'text-[#4ADE80]'}`}>
          {error || notice}
        </p>
      )}

      {dialog && (
        <div className="rounded-xl p-3 space-y-2.5" style={{backgroundColor: '#18181B'}}>
          <p className="text-xs text-[#FAFAFA]">
            {dialog.mode === 'delete'
              ? t.remoteFileBrowser.deleteTitle.replace('{{name}}', dialog.entry?.name ?? '')
              : dialog.mode === 'mkdir'
                ? t.remoteFileBrowser.newFolder
                : t.remoteFileBrowser.renameTitle.replace('{{name}}', dialog.entry?.name ?? '')}
          </p>
          {dialog.mode !== 'delete' ? (
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className="w-full rounded-lg bg-[#09090B] border border-[#27272A] px-2.5 py-1.5 text-xs text-[#FAFAFA] outline-none"
              autoFocus
            />
          ) : (
            <p className="text-[11px] text-[#A1A1AA]">{t.remoteFileBrowser.deleteDesc}</p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDialog(null)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] text-[#A1A1AA] hover:text-[#FAFAFA]"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              disabled={busy || (dialog.mode !== 'delete' && !draft.trim())}
              onClick={() => {
                if (dialog.mode === 'mkdir') {
                  void run('fs:mkdir', {path, name: draft.trim()}, t.remoteFileBrowser.folderCreated);
                } else if (dialog.mode === 'rename' && dialog.entry) {
                  void run(
                    'fs:rename',
                    {path: dialog.entry.path, name: draft.trim()},
                    t.remoteFileBrowser.renamed
                  );
                } else if (dialog.entry) {
                  void run('fs:delete', {path: dialog.entry.path}, t.remoteFileBrowser.removed);
                }
              }}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold disabled:opacity-40"
              style={{
                backgroundColor: 'rgba(var(--accent-rgb), 0.2)',
                color: 'var(--accent-color)',
                border: '1px solid rgba(var(--accent-rgb), 0.4)',
              }}
            >
              {busy ? t.remoteFileBrowser.working : t.remoteFileBrowser.confirm}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
