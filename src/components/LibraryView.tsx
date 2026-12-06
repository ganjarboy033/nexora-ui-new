import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ChevronRight,
  Cloud,
  CopyCheck,
  Database,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Loader2,
  Plus,
  RefreshCw,
  Settings,
  Share2,
  Sparkles,
  Star,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';
import { NxItem, NxSource } from '../types/nexora';
import { formatBytes, formatDateTime, getUniqueMediaKey, shortSourceBadgeLabel } from '../utils/theme';
import { useLongPressPreview } from '../utils/useLongPressPreview';
import {
  GitHubLogoSvg,
  GoogleDriveLogoSvg,
  GooglePhotosLogoSvg,
  SourceBrandLogo,
  TelegramLogoSvg,
} from './BrandLogos';
import { ItemThumbnail } from './FileIcon';

const LibraryAlbumItemTile: React.FC<{
  item: NxItem;
  showThumb: boolean;
  onOpen: () => void;
  onRemove: () => void;
}> = ({ item, showThumb, onOpen, onRemove }) => {
  const { handlers: longPressHandlers, consumeLongPress } = useLongPressPreview(onOpen);
  return (
    <div
      {...longPressHandlers}
      onClick={() => {
        if (consumeLongPress()) return;
        onOpen();
      }}
      className="relative aspect-square rounded-xl border border-[var(--nx-border)] overflow-hidden cursor-pointer bg-[var(--nx-surface-variant)]/30"
    >
      <ItemThumbnail item={item} showThumb={showThumb} size="lg" />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/60 text-white hover:bg-black/80"
        title="Keluarkan dari album"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};

export const LibraryView: React.FC = () => {
  const {
    items,
    favorites,
    archived,
    cached,
    trash,
    albums,
    createAlbum,
    deleteAlbum,
    removeItemFromAlbum,
    channelIndexes,
    activeChannelKey,
    switchChannelIndex,
    rebuildSingleChannelIndex,
    clearSingleChannelIndex,
    freeUpBackedUpSpace,
    autoBackupRules,
    toggleFolderAutoBackup,
    setFolderAutoBackupTarget,
    setGalleryScope,
    setOtherCloudKind,
    openViewer,
    openPage,
    setFilter,
    setTab,
    settings,
    tdAuth,
    linkConfig,
    isActionBusy,
    runGuarded,
    registerBackHandler,
  } = useNexora();

  const [newAlbumName, setNewAlbumName] = useState('');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);

  useEffect(() => {
    return registerBackHandler('library_selected_album', 70, () => {
      if (selectedAlbumId !== null) {
        setSelectedAlbumId(null);
        return true;
      }
      return false;
    });
  }, [registerBackHandler, selectedAlbumId]);

  const freeableCount = useMemo(
    () =>
      items.filter(
        (i) =>
          !i.isFolder &&
          (cached.has(i.id) || (Boolean(i.backedUpAtMs) && i.source === 'lokal'))
      ).length,
    [items, cached]
  );

  const folderCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) {
      if (it.isFolder || it.inSafeVault) continue;
      const folderName = it.localFolder || it.folder || 'Kamera';
      map.set(folderName, (map.get(folderName) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const selectedAlbum = useMemo(
    () => albums.find((a) => a.id === selectedAlbumId) ?? null,
    [albums, selectedAlbumId]
  );

  const selectedAlbumItems = useMemo(() => {
    if (!selectedAlbum) return [];
    const set = new Set(selectedAlbum.itemIds);
    return items.filter((i) => set.has(i.id));
  }, [selectedAlbum, items]);

  const indexList = useMemo(
    () => Object.values(channelIndexes).sort((a, b) => b.lastSyncedAt - a.lastSyncedAt),
    [channelIndexes]
  );

  const goFilteredFiles = (flt: 'fav' | 'archive' | 'offline' | 'all') => {
    setFilter(flt);
    setTab('files');
  };

  const openCloudGallery = (
    scope: 'telegram' | 'other_clouds',
    otherKind?: 'gphotos' | 'gdrive' | 'github'
  ) => {
    setGalleryScope(scope);
    if (otherKind) setOtherCloudKind(otherKind);
    setTab('photos');
  };

  return (
    <div className="space-y-6 pb-24 lg:pb-8 max-w-5xl">
      {/* Top Quick Utility Capsules (Favorit, Sampah, Arsip, Duplikat) */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => goFilteredFiles('fav')}
          className="p-3.5 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-primary)] text-left space-y-1 transition-colors"
        >
          <Star className="w-5 h-5 text-amber-500" />
          <div className="text-xs font-bold text-[var(--nx-text)]">Favorit</div>
          <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
            {favorites.size} item
          </div>
        </button>

        <button
          type="button"
          onClick={() => openPage('trash')}
          className="p-3.5 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-primary)] text-left space-y-1 transition-colors"
        >
          <Trash2 className="w-5 h-5 text-[var(--nx-danger)]" />
          <div className="text-xs font-bold text-[var(--nx-text)]">Sampah</div>
          <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">{trash.length} item</div>
        </button>

        <button
          type="button"
          onClick={() => goFilteredFiles('archive')}
          className="p-3.5 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-primary)] text-left space-y-1 transition-colors"
        >
          <Archive className="w-5 h-5 text-[var(--nx-primary)]" />
          <div className="text-xs font-bold text-[var(--nx-text)]">Arsip</div>
          <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
            {archived.size} item
          </div>
        </button>

        <button
          type="button"
          onClick={() => openPage('duplicates')}
          className="p-3.5 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-primary)] text-left space-y-1 transition-colors"
        >
          <CopyCheck className="w-5 h-5 text-[var(--nx-primary)]" />
          <div className="text-xs font-bold text-[var(--nx-text)]">Duplikat SHA-256</div>
          <div className="text-[11px] text-[var(--nx-muted)]">Lintas Cloud</div>
        </button>
      </section>

      {/* Folder Lokal & Per-Folder Auto-Backup Controls */}
      <section className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs sm:text-sm font-extrabold text-[var(--nx-text)]">
              Folder di Perangkat & Auto-Backup
            </h2>
            <p className="text-[11px] text-[var(--nx-muted)]">
              Aktifkan Auto-Backup per folder atau pilih cloud tujuan default untuk unggahan otomatis.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {autoBackupRules.map((rule) => {
            const count = folderCounts.get(rule.folderName) ?? 0;
            return (
              <div
                key={rule.folderName}
                className="p-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/35 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[var(--nx-text)] truncate">
                      {rule.folderName}
                    </span>
                    <span className="text-[10.5px] text-[var(--nx-muted)] tabular-nums">
                      ({count} item)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <SourceBrandLogo source={rule.defaultTarget} className="w-3.5 h-3.5 shrink-0" />
                    <select
                      value={rule.defaultTarget}
                      onChange={(e) =>
                        setFolderAutoBackupTarget(rule.folderName, e.target.value as NxSource)
                      }
                      aria-label={`Target Auto-Backup ${rule.folderName}`}
                      className="text-[11px] font-medium bg-[var(--nx-surface)] border border-[var(--nx-border)] rounded-lg px-2 py-0.5 text-[var(--nx-text)]"
                    >
                      <option value="tdlib">Telegram Cloud</option>
                      <option value="gdrive">Google Drive</option>
                      <option value="gphotos">Google Photos</option>
                      <option value="github">GitHub Repo</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={rule.enabled}
                  onClick={() => toggleFolderAutoBackup(rule.folderName)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    rule.enabled ? 'bg-[var(--nx-primary)]' : 'bg-[var(--nx-border)]'
                  }`}
                  title={
                    rule.enabled
                      ? `Auto-Backup aktif ke ${shortSourceBadgeLabel(rule.defaultTarget)}`
                      : 'Auto-Backup nonaktif'
                  }
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform ${
                      rule.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Galeri Cloud & Akun Cloud Lainnya (Direct Scope Jump) */}
      <section className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <h2 className="text-xs sm:text-sm font-extrabold text-[var(--nx-text)]">
          Galeri & Akun Cloud Terhubung
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => openCloudGallery('telegram')}
            className="p-3 rounded-xl border border-[var(--nx-border)] hover:border-[var(--nx-primary)] bg-[var(--nx-surface)] flex items-center gap-3 text-left transition-colors"
          >
            <TelegramLogoSvg className="w-8 h-8 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--nx-text)] truncate">Telegram Cloud</div>
              <div className="text-[11px] text-[var(--nx-muted)] truncate">
                {tdAuth.step === 'Ready' ? tdAuth.activeChatTitle : 'Channel & Saved Messages'}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--nx-muted)] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => openCloudGallery('other_clouds', 'gphotos')}
            className="p-3 rounded-xl border border-[var(--nx-border)] hover:border-[var(--nx-primary)] bg-[var(--nx-surface)] flex items-center gap-3 text-left transition-colors"
          >
            <GooglePhotosLogoSvg className="w-8 h-8 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--nx-text)] truncate">Google Photos</div>
              <div className="text-[11px] text-[var(--nx-muted)] truncate">
                {linkConfig.googleConnected ? 'Terhubung' : 'Photo Picker & Galeri'}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--nx-muted)] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => openCloudGallery('other_clouds', 'gdrive')}
            className="p-3 rounded-xl border border-[var(--nx-border)] hover:border-[var(--nx-primary)] bg-[var(--nx-surface)] flex items-center gap-3 text-left transition-colors"
          >
            <GoogleDriveLogoSvg className="w-8 h-8 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--nx-text)] truncate">Google Drive</div>
              <div className="text-[11px] text-[var(--nx-muted)] truncate">
                {linkConfig.googleConnected ? linkConfig.googleEmail || 'Terhubung' : 'Direct OAuth API'}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--nx-muted)] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => openCloudGallery('other_clouds', 'github')}
            className="p-3 rounded-xl border border-[var(--nx-border)] hover:border-[var(--nx-primary)] bg-[var(--nx-surface)] flex items-center gap-3 text-left transition-colors"
          >
            <GitHubLogoSvg className="w-8 h-8 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--nx-text)] truncate">GitHub Repo</div>
              <div className="text-[11px] text-[var(--nx-muted)] truncate">
                {linkConfig.githubRepo || 'Repositori & Arsip'}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--nx-muted)] shrink-0" />
          </button>
        </div>
      </section>

      {/* Quick Access to Classic Explorer, Berbagi Cloud, Cache, Storage, Settings */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => goFilteredFiles('all')}
          className="p-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-primary)] text-left space-y-1 transition-colors"
        >
          <FolderOpen className="w-4.5 h-4.5 text-[var(--nx-primary)]" />
          <div className="text-xs font-bold text-[var(--nx-text)]">Explorer Klasik</div>
          <div className="text-[10.5px] text-[var(--nx-muted)]">Hierarki folder</div>
        </button>

        <button
          type="button"
          onClick={() => setTab('sharing')}
          className="p-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-primary)] text-left space-y-1 transition-colors"
        >
          <Share2 className="w-4.5 h-4.5 text-[var(--nx-primary)]" />
          <div className="text-xs font-bold text-[var(--nx-text)]">Berbagi Cloud</div>
          <div className="text-[10.5px] text-[var(--nx-muted)]">Tautan lokal & TG</div>
        </button>

        <button
          type="button"
          onClick={() => openPage('cache')}
          className="p-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-primary)] text-left space-y-1 transition-colors"
        >
          <Zap className="w-4.5 h-4.5 text-amber-500" />
          <div className="text-xs font-bold text-[var(--nx-text)]">Cache Offline</div>
          <div className="text-[10.5px] text-[var(--nx-muted)] tabular-nums">{cached.size} pin</div>
        </button>

        <button
          type="button"
          onClick={() => openPage('storage')}
          className="p-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-primary)] text-left space-y-1 transition-colors"
        >
          <Database className="w-4.5 h-4.5 text-[var(--nx-primary)]" />
          <div className="text-xs font-bold text-[var(--nx-text)]">Analitik Ruang</div>
          <div className="text-[10.5px] text-[var(--nx-muted)] tabular-nums">{items.length} file</div>
        </button>

        <button
          type="button"
          onClick={() => setTab('settings')}
          className="p-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-primary)] text-left space-y-1 transition-colors col-span-2 sm:col-span-1"
        >
          <Settings className="w-4.5 h-4.5 text-[var(--nx-primary)]" />
          <div className="text-xs font-bold text-[var(--nx-text)]">Pengaturan</div>
          <div className="text-[10.5px] text-[var(--nx-muted)]">7 Kategori</div>
        </button>
      </section>

      {/* Free Up Space Card */}
      <section className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold text-[var(--nx-text)]">
              Bebaskan Ruang Perangkat
            </div>
            <div className="text-xs text-[var(--nx-muted)] tabular-nums">
              {freeableCount} cache blob lokal yang sudah tercadangkan ke cloud siap dibersihkan tanpa menghapus data cloud.
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={isActionBusy('free_space')}
          onClick={() => void runGuarded('free_space', freeUpBackedUpSpace)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
        >
          {isActionBusy('free_space') ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <HardDrive className="w-3.5 h-3.5" />
          )}
          Bebaskan Ruang Sekarang
        </button>
      </section>

      {/* Custom Albums */}
      <section className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--nx-text)]">
            <FolderPlus className="w-4 h-4 text-[var(--nx-primary)]" /> Album Kustom ({albums.length})
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newAlbumName.trim()) return;
              createAlbum(newAlbumName);
              setNewAlbumName('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newAlbumName}
              onChange={(e) => setNewAlbumName(e.target.value)}
              placeholder="Buat album baru..."
              className="px-3 py-1.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Buat
            </button>
          </form>
        </div>

        {albums.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-[var(--nx-border)] text-center text-xs text-[var(--nx-muted)]">
            Belum ada album kustom. Buat album atau pilih foto di tab Foto untuk menambahkannya ke album.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {albums.map((alb) => (
              <div
                key={alb.id}
                onClick={() => setSelectedAlbumId(selectedAlbumId === alb.id ? null : alb.id)}
                className={`p-3 rounded-xl border cursor-pointer transition-colors space-y-1.5 ${
                  selectedAlbumId === alb.id
                    ? 'border-[var(--nx-primary)] bg-[var(--nx-primary-container)]/35'
                    : 'border-[var(--nx-border)] hover:border-[var(--nx-primary)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-[var(--nx-text)] truncate">
                    {alb.name}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteAlbum(alb.id);
                      if (selectedAlbumId === alb.id) setSelectedAlbumId(null);
                    }}
                    className="p-1 text-[var(--nx-muted)] hover:text-[var(--nx-danger)]"
                    aria-label="Hapus album"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                  {alb.itemIds.length} item
                </div>
              </div>
            ))}
          </div>
        )}

        {selectedAlbum && (
          <div className="pt-3 border-t border-[var(--nx-border)] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-[var(--nx-text)]">
                Isi Album: {selectedAlbum.name}
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlbumId(null)}
                className="p-1 text-[var(--nx-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {selectedAlbumItems.length === 0 ? (
              <div className="text-xs text-[var(--nx-muted)]">Album ini masih kosong.</div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {selectedAlbumItems.map((it) => (
                  <LibraryAlbumItemTile
                    key={getUniqueMediaKey(it)}
                    item={it}
                    showThumb={settings.showThumbs}
                    onOpen={() => openViewer(it)}
                    onRemove={() => removeItemFromAlbum(selectedAlbum.id, it.id)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Isolated Per-Channel Index Management */}
      <section className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[var(--nx-text)]">
              Manajemen Indeks Terisolasi per Channel ({indexList.length})
            </h3>
            <p className="text-[11px] text-[var(--nx-muted)]">
              Setiap channel & akun cloud memiliki cache indeks IndexedDB terpisah. Pindah channel
              tidak menimpa indeks lainnya.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openPage('backup')}
            className="px-3 py-1.5 rounded-xl border border-[var(--nx-border)] text-xs font-semibold hover:bg-[var(--nx-surface-variant)]"
          >
            Ekspor / Impor (.nexora)
          </button>
        </div>

        {indexList.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-[var(--nx-border)] text-center text-xs text-[var(--nx-muted)]">
            Belum ada indeks channel tersimpan di perangkat.
          </div>
        ) : (
          <div className="divide-y divide-[var(--nx-border)] border border-[var(--nx-border)] rounded-xl overflow-hidden text-xs">
            {indexList.map((idx) => {
              const active = activeChannelKey === idx.indexKey;
              return (
                <div
                  key={idx.indexKey}
                  className="p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--nx-text)] truncate flex items-center gap-1.5">
                      <Cloud className="w-3.5 h-3.5 text-[var(--nx-primary)] shrink-0" />
                      <span className="truncate">{idx.title || idx.indexKey}</span>
                      {active && (
                        <span className="text-[11px] text-[var(--nx-primary)] font-semibold">
                          · Aktif
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                      Kunci: <span className="font-mono">{idx.indexKey}</span> · {idx.itemCount}{' '}
                      item · {formatBytes(idx.totalBytes)} · Sync terakhir:{' '}
                      {formatDateTime(idx.lastSyncedAt)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        switchChannelIndex(idx.indexKey);
                        setGalleryScope('telegram');
                        setTab('photos');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white font-semibold"
                    >
                      Buka & Sync Delta
                    </button>
                    <button
                      type="button"
                      disabled={isActionBusy(`rebuild:${idx.indexKey}`)}
                      onClick={() =>
                        void runGuarded(`rebuild:${idx.indexKey}`, () =>
                          rebuildSingleChannelIndex(idx.indexKey)
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] font-medium hover:bg-[var(--nx-surface-variant)] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${
                          isActionBusy(`rebuild:${idx.indexKey}`) ? 'animate-spin' : ''
                        }`}
                      />
                      Indeks Ulang
                    </button>
                    <button
                      type="button"
                      disabled={isActionBusy(`clear:${idx.indexKey}`)}
                      onClick={() =>
                        void runGuarded(`clear:${idx.indexKey}`, () =>
                          clearSingleChannelIndex(idx.indexKey)
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--nx-danger)]/40 text-[var(--nx-danger)] font-medium hover:bg-[var(--nx-danger-bg)] disabled:opacity-50"
                    >
                      Hapus Indeks
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
