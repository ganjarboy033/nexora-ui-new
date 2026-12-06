import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  FolderOpen,
  HardDrive,
  Loader2,
  Smartphone,
  UploadCloud,
  X,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';
import { NxSource } from '../types/nexora';
import { formatBytes, shortSourceBadgeLabel } from '../utils/theme';
import {
  GitHubLogoSvg,
  GoogleDriveLogoSvg,
  GooglePhotosLogoSvg,
  TelegramLogoSvg,
} from './BrandLogos';

const DEFAULT_LOCAL_FOLDERS = ['Kamera', 'Screenshot', 'Download', 'Dokumen'];

export const DestinationPickerModal: React.FC = () => {
  const {
    destinationSheetOpen,
    destinationSheetMode,
    destinationPreselectedItems,
    destinationFolderHint,
    closeDestinationSheet,
    channels,
    tdAuth,
    linkConfig,
    autoBackupRules,
    uploadFilesToDestination,
    backupItemsToDestination,
    openPage,
    showToast,
  } = useNexora();

  const [selectedSource, setSelectedSource] = useState<NxSource>('tdlib');
  const [selectedChatId, setSelectedChatId] = useState<number>(tdAuth.activeChatId);
  const [localFolder, setLocalFolder] = useState<string>(destinationFolderHint || 'Kamera');
  const [customSubfolder, setCustomSubfolder] = useState('');
  const [setAsDefaultAutoBackup, setSetAsDefaultAutoBackup] = useState(false);
  const [pickedFiles, setPickedFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!destinationSheetOpen) return;
    setSelectedChatId(tdAuth.activeChatId);
    setLocalFolder(destinationFolderHint || 'Kamera');
    setCustomSubfolder('');
    setSetAsDefaultAutoBackup(false);
    setPickedFiles([]);
    setBusy(false);
  }, [destinationSheetOpen, tdAuth.activeChatId, destinationFolderHint]);

  useEffect(() => {
    if (!destinationSheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDestinationSheet();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [destinationSheetOpen, closeDestinationSheet]);

  if (!destinationSheetOpen) return null;

  const totalPickedBytes = pickedFiles.reduce((s, f) => s + f.size, 0);
  const folderOptions = Array.from(
    new Set([...DEFAULT_LOCAL_FOLDERS, ...autoBackupRules.map((r) => r.folderName)])
  );

  const providers: Array<{
    source: NxSource;
    title: string;
    subtitle: string;
    badge: string;
    logo: React.ReactNode;
  }> = [
    {
      source: 'tdlib',
      title: 'Telegram Channels',
      subtitle: 'Kirim ke Channel',
      badge: tdAuth.step === 'Ready' ? 'Aktif' : 'Mandiri',
      logo: <TelegramLogoSvg className="w-8 h-8 shrink-0" />,
    },
    {
      source: 'gdrive',
      title: 'Google Drive',
      subtitle: 'Simpan ke Drive',
      badge: linkConfig.googleConnected ? 'Terhubung' : 'OAuth / Lokal',
      logo: <GoogleDriveLogoSvg className="w-8 h-8 shrink-0" />,
    },
    {
      source: 'gphotos',
      title: 'Google Photos',
      subtitle: 'Unggah ke Google Photos',
      badge: linkConfig.googleConnected ? 'Terhubung' : 'Galeri Foto',
      logo: <GooglePhotosLogoSvg className="w-8 h-8 shrink-0" />,
    },
    {
      source: 'github',
      title: 'GitHub Repo',
      subtitle: 'Simpan ke Repositori',
      badge: linkConfig.githubRepo ? linkConfig.githubRepo : 'Repo & Arsip',
      logo: <GitHubLogoSvg className="w-8 h-8 shrink-0" />,
    },
  ];

  const handleConfirm = async () => {
    if (destinationSheetMode === 'upload' && pickedFiles.length === 0) {
      fileInputRef.current?.click();
      return;
    }
    setBusy(true);
    try {
      if (destinationSheetMode === 'backup') {
        await backupItemsToDestination(destinationPreselectedItems, {
          source: selectedSource,
          chatId: selectedSource === 'tdlib' ? selectedChatId : undefined,
          folder: customSubfolder.trim() || localFolder,
          setFolderAutoBackup: setAsDefaultAutoBackup,
        });
      } else {
        await uploadFilesToDestination(pickedFiles, {
          source: selectedSource,
          chatId: selectedSource === 'tdlib' ? selectedChatId : undefined,
          folder: customSubfolder.trim() || undefined,
          localFolder,
          setFolderAutoBackup: setAsDefaultAutoBackup,
        });
      }
      closeDestinationSheet();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses destinasi upload.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[92] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={closeDestinationSheet}
      role="dialog"
      aria-modal="true"
      aria-label="Pilih Destinasi Cloud"
    >
      <div
        className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[var(--nx-surface)] border border-[var(--nx-border)] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle Pill */}
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
          <span className="w-10 h-1 rounded-full bg-[var(--nx-border)]" />
        </div>

        {/* Sheet Header */}
        <div className="px-5 pt-3 pb-3 border-b border-[var(--nx-border)] flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-[var(--nx-muted)]">
              Pilih Destinasi Cloud
            </div>
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--nx-text)]">
              {destinationSheetMode === 'backup'
                ? `Cadangkan ${destinationPreselectedItems.length} Item`
                : 'Galeri Cloud'}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDestinationSheet}
            className="p-2 rounded-full hover:bg-[var(--nx-surface-variant)] text-[var(--nx-muted)]"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3.5">
          {/* File Selector (Upload Mode — accepts ALL file types including .zip.mp4) */}
          {destinationSheetMode === 'upload' && (
            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="*/*"
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  if (files.length) setPickedFiles(files);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full p-3 rounded-2xl border border-dashed border-[var(--nx-primary)]/50 bg-[var(--nx-primary-container)]/35 hover:bg-[var(--nx-primary-container)]/55 transition-colors flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[var(--nx-primary)] text-white flex items-center justify-center shrink-0">
                    <UploadCloud className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--nx-text)] truncate">
                      {pickedFiles.length > 0
                        ? `${pickedFiles.length} berkas siap diunggah (${formatBytes(totalPickedBytes)})`
                        : 'Pilih Foto, Video, atau Arsip (*/*)'}
                    </div>
                    <div className="text-[11px] text-[var(--nx-muted)] truncate">
                      {pickedFiles.length > 0
                        ? pickedFiles
                            .slice(0, 2)
                            .map((f) => f.name)
                            .join(', ')
                        : 'Mendukung semua ekstensi termasuk .zip, .apk, .zip.mp4'}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-[var(--nx-primary)] shrink-0">
                  {pickedFiles.length > 0 ? 'Ganti' : 'Pilih'}
                </span>
              </button>
            </div>
          )}

          {/* 4 Official Cloud Provider Rows */}
          <div className="space-y-2">
            {providers.map((p) => {
              const active = selectedSource === p.source;
              return (
                <button
                  key={p.source}
                  type="button"
                  onClick={() => setSelectedSource(p.source)}
                  className={`w-full flex items-center justify-between gap-3 p-3 rounded-2xl border text-left transition-all min-h-[56px] ${
                    active
                      ? 'border-[var(--nx-primary)] bg-[var(--nx-primary-container)]/45 shadow-xs'
                      : 'border-[var(--nx-border)] bg-[var(--nx-surface)] hover:bg-[var(--nx-surface-variant)]/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {p.logo}
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-bold text-[var(--nx-text)] truncate">
                        {p.title}
                      </div>
                      <div className="text-[11.5px] text-[var(--nx-muted)] truncate">
                        {p.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-lg bg-[var(--nx-surface-variant)] text-[var(--nx-muted)] max-w-[110px] truncate">
                      {p.badge}
                    </span>
                    {active ? (
                      <span className="w-5 h-5 rounded-full bg-[var(--nx-primary)] text-white flex items-center justify-center">
                        <Check className="w-3 h-3" strokeWidth={3} />
                      </span>
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[var(--nx-muted)]" />
                    )}
                  </div>
                </button>
              );
            })}

            {/* Local-Only Option for Upload Mode */}
            {destinationSheetMode === 'upload' && (
              <button
                type="button"
                onClick={() => setSelectedSource('lokal')}
                className={`w-full flex items-center justify-between gap-3 p-3 rounded-2xl border text-left transition-all ${
                  selectedSource === 'lokal'
                    ? 'border-[var(--nx-primary)] bg-[var(--nx-primary-container)]/45'
                    : 'border-[var(--nx-border)] bg-[var(--nx-surface)] hover:bg-[var(--nx-surface-variant)]/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[13px] font-bold text-[var(--nx-text)]">
                      Simpan di Galeri Lokal Saja
                    </div>
                    <div className="text-[11px] text-[var(--nx-muted)]">
                      Offline Local-First di perangkat (tanpa unggah cloud)
                    </div>
                  </div>
                </div>
                {selectedSource === 'lokal' ? (
                  <span className="w-5 h-5 rounded-full bg-[var(--nx-primary)] text-white flex items-center justify-center">
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                ) : (
                  <ChevronRight className="w-4 h-4 text-[var(--nx-muted)]" />
                )}
              </button>
            )}
          </div>

          {/* Telegram Channel Sub-selector */}
          {selectedSource === 'tdlib' && (
            <div className="p-3 rounded-2xl bg-[var(--nx-surface-variant)]/55 border border-[var(--nx-border)] space-y-2 text-xs">
              <label className="block font-bold text-[var(--nx-text)]">
                Pilih Channel / Saved Messages Tujuan
              </label>
              <select
                value={selectedChatId}
                onChange={(e) => setSelectedChatId(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs text-[var(--nx-text)]"
              >
                {channels.map((ch) => (
                  <option key={ch.chatId} value={ch.chatId}>
                    {ch.title} ({ch.chatId})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Folder Association & Auto-Backup Default Option */}
          <div className="p-3 rounded-2xl bg-[var(--nx-surface-variant)]/40 border border-[var(--nx-border)] space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="flex items-center gap-1 font-semibold text-[var(--nx-muted)] mb-1">
                  <FolderOpen className="w-3 h-3" /> Folder Sumber Lokal
                </label>
                <select
                  value={localFolder}
                  onChange={(e) => setLocalFolder(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs"
                >
                  {folderOptions.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1 font-semibold text-[var(--nx-muted)] mb-1">
                  <HardDrive className="w-3 h-3" /> Subfolder Cloud (opsional)
                </label>
                <input
                  type="text"
                  value={customSubfolder}
                  onChange={(e) => setCustomSubfolder(e.target.value)}
                  placeholder="Otomatis YYYY/MM/DD"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs"
                />
              </div>
            </div>

            {selectedSource !== 'lokal' && (
              <label className="flex items-start gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={setAsDefaultAutoBackup}
                  onChange={(e) => setSetAsDefaultAutoBackup(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[var(--nx-primary)]"
                />
                <span className="text-[11.5px] text-[var(--nx-text)]">
                  Jadikan <strong>{shortSourceBadgeLabel(selectedSource)}</strong> sebagai tujuan
                  default Auto-Backup untuk folder <strong>{localFolder}</strong>
                </span>
              </label>
            )}
          </div>
        </div>

        {/* Sheet Footer */}
        <div className="px-4 py-3 border-t border-[var(--nx-border)] bg-[var(--nx-surface)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              closeDestinationSheet();
              openPage('upload');
            }}
            className="px-3 py-2 rounded-xl text-xs font-semibold text-[var(--nx-primary)] hover:bg-[var(--nx-primary-container)]/50"
          >
            Opsi Upload Lengkap
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirm()}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-bold shadow-sm hover:opacity-90 disabled:opacity-50 min-h-[44px]"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {destinationSheetMode === 'backup'
              ? `Cadangkan ke ${shortSourceBadgeLabel(selectedSource)}`
              : pickedFiles.length === 0
                ? 'Pilih Berkas & Lanjut'
                : `Unggah (${pickedFiles.length})`}
          </button>
        </div>
      </div>
    </div>
  );
};
