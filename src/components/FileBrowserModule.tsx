import {
  ArrowLeft,
  ChevronRight,
  Download,
  FileArchive,
  FileImage,
  FileText,
  FileVideo,
  Folder,
  FolderSearch,
  HardDrive,
  Package,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {useI18n} from '../i18n';
import type {RemoteFsEntry} from '../types/connect';

interface FileBrowserModuleProps {
  deviceName: string | null;
  isConnected: boolean;
  entries?: RemoteFsEntry[];
  onDownloadRemoteFile: (entry: RemoteFsEntry, fullPath: string) => void;
}

function getFileIcon(ext?: RemoteFsEntry['extension']) {
  switch (ext) {
    case 'apk':
      return {Icon: Package, color: 'text-emerald-400'};
    case 'png':
      return {Icon: FileImage, color: 'text-pink-400'};
    case 'mp4':
      return {Icon: FileVideo, color: 'text-purple-400'};
    case 'zip':
      return {Icon: FileArchive, color: 'text-amber-400'};
    default:
      return {Icon: FileText, color: 'text-blue-400'};
  }
}

export function FileBrowserModule({
  deviceName,
  isConnected,
  entries = [],
  onDownloadRemoteFile,
}: FileBrowserModuleProps) {
  const {t, fmt} = useI18n();
  const [pathStack, setPathStack] = useState<string[]>([]);

  const currentEntries = useMemo(() => {
    let nodes = entries;
    for (const segment of pathStack) {
      const folder = nodes.find((n) => n.type === 'folder' && n.name === segment);
      if (folder && folder.children) {
        nodes = folder.children;
      } else {
        return [];
      }
    }
    return nodes;
  }, [entries, pathStack]);

  const currentFullPath = `/${pathStack.join('/')}`;
  const isMounted = isConnected && entries.length > 0;

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display font-bold text-base text-[#FAFAFA]">
            {t.fileBrowser.title}
          </h3>
          <p className="text-xs text-[#A1A1AA] truncate">
            {deviceName
              ? fmt(t.fileBrowser.subtitleConnected, {name: deviceName})
              : t.fileBrowser.subtitleIdle}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-mono shrink-0 ${
            isMounted ? 'text-emerald-400' : 'text-[#71717A]'
          }`}
        >
          <HardDrive className="w-3.5 h-3.5" />
          <span>{isMounted ? t.fileBrowser.mounted : t.fileBrowser.awaiting}</span>
        </span>
      </div>

      {!isConnected || entries.length === 0 ? (
        <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/80 p-6 text-center space-y-2">
          <FolderSearch className="w-6 h-6 mx-auto text-[#71717A]" />
          <p className="text-xs font-medium text-[#D4D4D8]">{t.fileBrowser.emptyTitle}</p>
          <p className="text-[11px] text-[#71717A]">{t.fileBrowser.emptyDesc}</p>
        </div>
      ) : (
        <>
          {/* Breadcrumb & Back Bar */}
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 px-3 py-2 flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              disabled={pathStack.length === 0}
              onClick={() => setPathStack((prev) => prev.slice(0, -1))}
              aria-label={t.fileBrowser.backAria}
              className="w-8 h-8 rounded-lg bg-[#16161E] hover:bg-[#22222C] disabled:opacity-35 text-[#FAFAFA] flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1 font-mono text-xs text-[#A1A1AA] whitespace-nowrap">
              <button
                type="button"
                onClick={() => setPathStack([])}
                className="hover:text-white transition-colors cursor-pointer"
              >
                /
              </button>

              {pathStack.map((segment, index) => (
                <div key={`${segment}-${index}`} className="flex items-center gap-1">
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
                  <button
                    type="button"
                    onClick={() => setPathStack(pathStack.slice(0, index + 1))}
                    className={`transition-colors cursor-pointer ${
                      index === pathStack.length - 1
                        ? 'text-[#FAFAFA] font-semibold'
                        : 'hover:text-white'
                    }`}
                  >
                    {segment}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Directory Entries */}
          <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
            {currentEntries.length === 0 ? (
              <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/80 p-5 text-center">
                <p className="text-xs text-[#71717A]">{t.fileBrowser.folderEmpty}</p>
              </div>
            ) : (
              currentEntries.map((entry) => {
                if (entry.type === 'folder') {
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => setPathStack((prev) => [...prev, entry.name])}
                      className="w-full text-left rounded-xl bg-[#0B0B0F] hover:bg-[#15151E] border border-zinc-800/90 p-3 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'rgba(var(--accent-rgb), 0.12)',
                            border: '1px solid rgba(var(--accent-rgb), 0.28)',
                          }}
                        >
                          <Folder className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#FAFAFA] truncate">
                            {entry.name}
                          </p>
                          <p className="text-[11px] text-[#71717A] tabular-nums">
                            {fmt(t.fileBrowser.folderMeta, {
                              count: entry.children?.length ?? 0,
                              date: entry.modifiedAt,
                            })}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#71717A] shrink-0" />
                    </button>
                  );
                }

                const {Icon, color} = getFileIcon(entry.extension);
                return (
                  <div
                    key={entry.id}
                    className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#14141B] border border-zinc-800 flex items-center justify-center shrink-0">
                        <Icon className={`w-4 h-4 ${color}`} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#FAFAFA] truncate">
                          {entry.name}
                        </p>
                        <p className="text-[11px] font-mono text-[#A1A1AA] tabular-nums">
                          {entry.sizeLabel} · {entry.modifiedAt}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDownloadRemoteFile(entry, `${currentFullPath}/${entry.name}`)}
                      className="h-9 px-3 rounded-lg bg-[#181820] hover:bg-[#22222C] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
                      <span>{t.fileBrowser.download}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </section>
  );
}
