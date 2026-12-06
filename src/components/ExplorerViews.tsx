import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  MoreVertical,
  MousePointerClick,
  Palette,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import { ExplorerFilter, useNexora } from '../state/NexoraContext';
import {
  ArchivePattern,
  CardGapMode,
  GalleryScope,
  NxItem,
  NxSource,
  SortMode,
  UiLanguage,
  UiScale,
  WallpaperPreset,
} from '../types/nexora';
import { clearCustomWallpaper, saveCustomWallpaper } from '../utils/nexoraStorage';
import {
  formatBytes,
  formatDateTime,
  formatTimeHMS,
  getUniqueMediaKey,
  NEXORA_ACCENT_PRESETS,
  sourceLabel,
} from '../utils/theme';
import { useLongPressPreview } from '../utils/useLongPressPreview';
import { DataBackupCredentialsPanel } from './CredentialInputs';
import { ItemThumbnail } from './FileIcon';
import { PWAInstallButton } from './PwaControls';

const FILTER_CHIPS: Array<{ key: ExplorerFilter; label: string }> = [
  { key: 'all', label: 'Semua' },
  { key: 'tdlib', label: 'Telegram TDLib' },
  { key: 'gdrive', label: 'Google Drive' },
  { key: 'github', label: 'GitHub' },
  { key: 'lokal', label: 'Lokal' },
  { key: 'fav', label: 'Favorit' },
  { key: 'offline', label: 'Offline Cache' },
  { key: 'archive', label: 'Arsip' },
];

export const BatchActionBar: React.FC<{
  gallery: boolean;
  onMoveCopy: (targets: NxItem[], copy: boolean) => void;
  onDelete: (targets: NxItem[]) => void;
}> = ({ gallery, onMoveCopy, onDelete }) => {
  const {
    batchMode,
    setBatchMode,
    selectedIds,
    selectAllVisible,
    items,
    visibleFolders,
    downloadBatch,
  } = useNexora();

  if (!batchMode) return null;

  const selectedTargets = (): NxItem[] => {
    const folders = visibleFolders(gallery);
    const out: NxItem[] = [];
    selectedIds.forEach((id) => {
      if (id.startsWith('folder:')) {
        const f = folders.find((x) => x.id === id);
        if (f) out.push(f);
      } else {
        const f = items.find((x) => x.id === id);
        if (f) out.push(f);
      }
    });
    return out;
  };

  return (
    <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-[var(--nx-primary)] text-white flex flex-wrap items-center gap-2 justify-between">
      <div className="flex flex-col">
        <span className="text-xs font-bold tabular-nums">
          {selectedIds.size} item dipilih
        </span>
        <span className="text-[10.5px] text-white/80">
          Tekan lama item untuk pratinjau tanpa batal pilih
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => selectAllVisible(gallery)}
          className="px-2.5 py-1 rounded-md bg-white/20 hover:bg-white/30 text-xs font-semibold whitespace-nowrap"
        >
          Pilih Semua
        </button>
        <button
          type="button"
          onClick={() => void downloadBatch(selectedTargets())}
          disabled={selectedIds.size === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/20 hover:bg-white/30 disabled:opacity-40 text-xs font-semibold whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" /> Unduh ZIP
        </button>
        <button
          type="button"
          onClick={() => onMoveCopy(selectedTargets(), false)}
          disabled={selectedIds.size === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/20 hover:bg-white/30 disabled:opacity-40 text-xs font-semibold whitespace-nowrap"
        >
          Pindah
        </button>
        <button
          type="button"
          onClick={() => onMoveCopy(selectedTargets(), true)}
          disabled={selectedIds.size === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/20 hover:bg-white/30 disabled:opacity-40 text-xs font-semibold whitespace-nowrap"
        >
          <Copy className="w-3.5 h-3.5" /> Salin
        </button>
        <button
          type="button"
          onClick={() => onDelete(selectedTargets())}
          disabled={selectedIds.size === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 disabled:opacity-40 text-xs font-semibold whitespace-nowrap"
        >
          <Trash2 className="w-3.5 h-3.5" /> Hapus
        </button>
        <button
          type="button"
          onClick={() => setBatchMode(false)}
          className="p-1 rounded-md bg-white/20 hover:bg-white/30"
          aria-label="Tutup mode batch"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const SearchAndFilterHeader: React.FC<{ gallery?: boolean }> = ({
  gallery = false,
}) => {
  const { query, setQuery, filter, setFilter, tdAuth, openPage } = useNexora();

  const chips = gallery
    ? FILTER_CHIPS.filter((c) => c.key !== 'lokal')
    : FILTER_CHIPS;

  return (
    <div className="space-y-3 mb-4">
      {tdAuth.step !== 'Ready' && (
        <button
          type="button"
          onClick={() => openPage('login')}
          className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] text-xs font-semibold hover:opacity-90 transition-opacity"
        >
          <span>
            Telegram TDLib belum login — Ketuk untuk menghubungkan akun & channel penyimpanan.
          </span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </button>
      )}

      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--nx-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama berkas, folder, ekstensi, atau SHA-256..."
            className="w-full pl-9 pr-8 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-muted)] focus:outline-none focus:border-[var(--nx-primary)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--nx-muted)] hover:text-[var(--nx-text)]"
              aria-label="Hapus pencarian"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto nx-no-scrollbar pb-1 md:pb-0">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilter(chip.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                filter === chip.key
                  ? 'bg-[var(--nx-primary)] text-white'
                  : 'bg-[var(--nx-surface)] border border-[var(--nx-border)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

interface ExplorerProps {
  onOpenMenu: (item: NxItem) => void;
  onCreateDialog: (isFolder: boolean) => void;
  onMoveCopy: (targets: NxItem[], copy: boolean) => void;
  onDelete: (targets: NxItem[]) => void;
}

const FilesGridItemCard: React.FC<{
  item: NxItem;
  batchMode: boolean;
  checked: boolean;
  showThumbs: boolean;
  onToggleSelect: () => void;
  onActivate: () => void;
  onPreview: () => void;
  onOpenMenu: () => void;
}> = ({
  item,
  batchMode,
  checked,
  showThumbs,
  onToggleSelect,
  onActivate,
  onPreview,
  onOpenMenu,
}) => {
  const { handlers: longPressHandlers, consumeLongPress } = useLongPressPreview(onPreview);
  return (
    <div
      {...longPressHandlers}
      className={`group relative aspect-square rounded-xl border overflow-hidden bg-[var(--nx-surface)] cursor-pointer transition-colors ${
        checked
          ? 'border-[var(--nx-primary)] ring-1 ring-[var(--nx-primary)]'
          : 'border-[var(--nx-border)] hover:border-[var(--nx-primary)]'
      }`}
      onClick={() => {
        if (consumeLongPress()) return;
        if (batchMode) onToggleSelect();
        else onActivate();
      }}
    >
      <div className="w-full h-full flex flex-col items-center justify-center p-2">
        <div className="w-full h-full flex items-center justify-center overflow-hidden rounded-lg bg-[var(--nx-surface-variant)]/40">
          <ItemThumbnail item={item} showThumb={showThumbs} size="lg" />
        </div>
      </div>
      <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px] font-medium tabular-nums">
        {item.isFolder ? `${item.fileCount} file` : formatBytes(item.sizeBytes)}
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenMenu();
        }}
        className="absolute top-2 right-2 p-1 rounded-md bg-black/50 text-white hover:bg-black/75"
        aria-label="Menu item"
      >
        <MoreVertical className="w-3.5 h-3.5" />
      </button>
      {batchMode && (
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggleSelect}
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-9 left-2.5 w-4 h-4 accent-[var(--nx-primary)]"
        />
      )}
      <div className="absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-black/65 text-white text-[11px] font-medium truncate">
        {item.name}
      </div>
    </div>
  );
};

const FilesListItemRow: React.FC<{
  item: NxItem;
  batchMode: boolean;
  checked: boolean;
  showThumbs: boolean;
  rowPadding: string;
  metaText: string;
  onToggleSelect: () => void;
  onActivate: () => void;
  onPreview: () => void;
  onOpenMenu: () => void;
}> = ({
  item,
  batchMode,
  checked,
  showThumbs,
  rowPadding,
  metaText,
  onToggleSelect,
  onActivate,
  onPreview,
  onOpenMenu,
}) => {
  const { handlers: longPressHandlers, consumeLongPress } = useLongPressPreview(onPreview);
  return (
    <div
      {...longPressHandlers}
      className={`flex items-center gap-3 px-3.5 ${rowPadding} hover:bg-[var(--nx-surface-variant)]/50 transition-colors ${
        checked ? 'bg-[var(--nx-primary-container)]/35' : ''
      }`}
    >
      {batchMode && (
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggleSelect}
          className="w-4 h-4 accent-[var(--nx-primary)] shrink-0"
        />
      )}
      <button
        type="button"
        onClick={() => {
          if (consumeLongPress()) return;
          if (batchMode) onToggleSelect();
          else onActivate();
        }}
        className="flex items-center gap-3 flex-1 min-w-0 text-left"
      >
        <div className="w-9 h-9 rounded-lg bg-[var(--nx-primary-container)] flex items-center justify-center shrink-0 overflow-hidden">
          <ItemThumbnail item={item} showThumb={showThumbs} size="sm" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-semibold text-[var(--nx-text)] truncate">
            {item.name}
          </div>
          <div className="text-[11.5px] text-[var(--nx-muted)] truncate tabular-nums">
            {metaText}
          </div>
        </div>
      </button>
      <div className="hidden md:block text-xs text-[var(--nx-muted)] tabular-nums shrink-0">
        {item.dateText || '—'}
      </div>
      <button
        type="button"
        onClick={onOpenMenu}
        className="p-1.5 rounded-lg text-[var(--nx-muted)] hover:text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] shrink-0"
        aria-label="Opsi berkas"
      >
        <MoreVertical className="w-4 h-4" />
      </button>
    </div>
  );
};

export const FilesTab: React.FC<ExplorerProps> = ({
  onOpenMenu,
  onCreateDialog,
  onMoveCopy,
  onDelete,
}) => {
  const {
    filesFolder,
    setFilesFolder,
    visibleFolders,
    visibleFiles,
    batchMode,
    setBatchMode,
    selectedIds,
    toggleSelect,
    openViewer,
    settings,
    updateSettings,
    isFav,
    isArchived,
    isCached,
    openDestinationSheet,
    loadSampleWorkspace,
    loading,
    isActionBusy,
    runGuarded,
  } = useNexora();

  const folders = visibleFolders(false);
  const files = visibleFiles(false);
  const entries = [...folders, ...files];
  const segments = filesFolder ? filesFolder.split('/').filter(Boolean) : [];

  const [renderLimit, setRenderLimit] = useState(25);
  useEffect(() => {
    setRenderLimit(25);
    if (entries.length <= 25) return;
    let raf = 0;
    const step = () => {
      setRenderLimit((prev) => {
        if (prev >= entries.length) return prev;
        raf = requestAnimationFrame(step);
        return Math.min(entries.length, prev + 25);
      });
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [entries.length, filesFolder]);

  const visibleEntries = entries.slice(0, renderLimit);

  const rowPadding =
    settings.density === 'compact'
      ? 'py-1.5'
      : settings.density === 'comfortable'
        ? 'py-3.5'
        : 'py-2.5';

  const gridCols =
    settings.galleryColumns === 2
      ? 'grid-cols-2'
      : settings.galleryColumns === 4
        ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
        : settings.galleryColumns === 5
          ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
          : 'grid-cols-2 sm:grid-cols-3';

  return (
    <div className="pb-24 lg:pb-8">
      <SearchAndFilterHeader />
      <BatchActionBar gallery={false} onMoveCopy={onMoveCopy} onDelete={onDelete} />

      {/* Explorer Breadcrumb & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1 text-xs font-medium min-w-0">
          <button
            type="button"
            onClick={() => setFilesFolder('')}
            className="text-[var(--nx-primary)] hover:underline whitespace-nowrap"
          >
            Files / Root
          </button>
          {segments.map((seg, idx) => {
            const path = segments.slice(0, idx + 1).join('/');
            return (
              <React.Fragment key={path}>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--nx-muted)] shrink-0" />
                <button
                  type="button"
                  onClick={() => setFilesFolder(path)}
                  className="text-[var(--nx-primary)] hover:underline truncate max-w-[140px]"
                >
                  {seg}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setBatchMode(!batchMode)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap ${
              batchMode
                ? 'bg-[var(--nx-primary-container)] border-[var(--nx-primary)] text-[var(--nx-on-primary-container)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            {batchMode ? 'Tutup Batch' : 'Batch'}
          </button>
          <button
            type="button"
            onClick={() => onCreateDialog(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" /> Folder
          </button>
          <button
            type="button"
            onClick={() => onCreateDialog(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" /> File
          </button>
          <select
            value={settings.defaultSort}
            onChange={(e) =>
              updateSettings({
                defaultSort: e.target.value as SortMode,
              })
            }
            className="px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-medium text-[var(--nx-text)]"
            aria-label="Urutan berkas"
          >
            <option value="date_desc">Terbaru</option>
            <option value="name_asc">Nama A–Z</option>
            <option value="size_desc">Ukuran Terbesar</option>
          </select>
          <div className="flex items-center rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => updateSettings({ filesView: 'list' })}
              className={`p-1.5 ${
                settings.filesView === 'list'
                  ? 'bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)]'
                  : 'text-[var(--nx-muted)]'
              }`}
              title="Tampilan Daftar"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ filesView: 'grid' })}
              className={`p-1.5 ${
                settings.filesView === 'grid'
                  ? 'bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)]'
                  : 'text-[var(--nx-muted)]'
              }`}
              title="Tampilan Grid"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Loading / Empty / Data */}
      {loading && entries.length === 0 ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="h-14 rounded-xl border border-[var(--nx-border)] nx-shimmer"
            />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-10 text-center">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center mb-3">
            <UploadCloud className="w-6 h-6" />
          </div>
          <h2 className="text-sm font-bold text-[var(--nx-text)]">
            Folder atau filter ini masih kosong
          </h2>
          <p className="text-xs text-[var(--nx-muted)] mt-1 max-w-md mx-auto">
            Unggah berkas dari perangkat Anda, buat folder atau catatan teks baru, atau muat
            berkas contoh untuk menguji pratinjau media asli vs arsip .zip.mp4.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => openDestinationSheet('upload')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold hover:opacity-90"
            >
              <UploadCloud className="w-3.5 h-3.5" /> Upload Berkas
            </button>
            <button
              type="button"
              onClick={() => onCreateDialog(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--nx-border)] text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
            >
              <FolderPlus className="w-3.5 h-3.5" /> Buat Folder
            </button>
            <button
              type="button"
              disabled={isActionBusy('load_sample_files')}
              onClick={() => void runGuarded('load_sample_files', loadSampleWorkspace)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--nx-border)] text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] disabled:opacity-50"
            >
              {isActionBusy('load_sample_files') ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              Muat Berkas Contoh
            </button>
          </div>
        </div>
      ) : settings.filesView === 'grid' ? (
        <div className={`grid ${gridCols} gap-3`}>
          {visibleEntries.map((item) => {
            const checked = selectedIds.has(item.id);
            return (
              <FilesGridItemCard
                key={getUniqueMediaKey(item)}
                item={item}
                batchMode={batchMode}
                checked={checked}
                showThumbs={settings.showThumbs}
                onToggleSelect={() => toggleSelect(item.id)}
                onActivate={() => {
                  if (item.isFolder) {
                    setFilesFolder(item.folder ? `${item.folder}/${item.name}` : item.name);
                  } else {
                    openViewer(item);
                  }
                }}
                onPreview={() => {
                  if (item.isFolder) onOpenMenu(item);
                  else openViewer(item);
                }}
                onOpenMenu={() => onOpenMenu(item)}
              />
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] divide-y divide-[var(--nx-border)] overflow-hidden">
          {visibleEntries.map((item) => {
            const checked = selectedIds.has(item.id);
            const fav = !item.isFolder && isFav(item);
            const arch = !item.isFolder && isArchived(item);
            const cached = !item.isFolder && isCached(item);
            const metaParts = item.isFolder
              ? [`Folder Virtual`, `${item.fileCount} file`, sourceLabel(item.source)]
              : [
                  formatBytes(item.sizeBytes),
                  item.mime.split('/')[1]?.slice(0, 18) || 'berkas',
                  item.folder || sourceLabel(item.source),
                ];
            if (settings.showTags) {
              if (fav) metaParts.push('Favorit');
              if (arch) metaParts.push('Arsip');
              if (cached && item.source !== 'lokal') metaParts.push('Offline Cache');
            }

            return (
              <FilesListItemRow
                key={getUniqueMediaKey(item)}
                item={item}
                batchMode={batchMode}
                checked={checked}
                showThumbs={settings.showThumbs}
                rowPadding={rowPadding}
                metaText={metaParts.join(' · ')}
                onToggleSelect={() => toggleSelect(item.id)}
                onActivate={() => {
                  if (item.isFolder) {
                    setFilesFolder(item.folder ? `${item.folder}/${item.name}` : item.name);
                  } else {
                    openViewer(item);
                  }
                }}
                onPreview={() => {
                  if (item.isFolder) onOpenMenu(item);
                  else openViewer(item);
                }}
                onOpenMenu={() => onOpenMenu(item)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

// =========================================================================
// GROUPED 7-CATEGORY SEARCHABLE SETTINGS (Material Design 3 / Foto Lavender)
// =========================================================================
type SettingsCategoryId =
  | 'data_backup'
  | 'general'
  | 'privacy'
  | 'appearance'
  | 'behavior'
  | 'storage'
  | 'about';

const ToggleRow: React.FC<{
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: () => void;
}> = ({ title, subtitle, checked, onChange }) => (
  <div className="nx-expressive-item flex items-center justify-between gap-3 px-4 py-3.5">
    <div className="min-w-0">
      <div className="text-[13px] font-semibold text-[var(--nx-text)]">{title}</div>
      <div className="text-[11.5px] text-[var(--nx-muted)] mt-0.5">{subtitle}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
        checked ? 'bg-[var(--nx-primary)]' : 'bg-[var(--nx-border)]'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

const NavRow: React.FC<{
  title: string;
  subtitle: string;
  onClick: () => void;
}> = ({ title, subtitle, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="nx-expressive-item w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:border-[var(--nx-primary)]/50 transition-colors"
  >
    <div className="min-w-0">
      <div className="text-[13px] font-semibold text-[var(--nx-text)]">{title}</div>
      <div className="text-[11.5px] text-[var(--nx-muted)] mt-0.5">{subtitle}</div>
    </div>
    <ChevronRight className="w-4 h-4 text-[var(--nx-muted)] shrink-0" />
  </button>
);

const WALLPAPER_PRESETS: Array<{ id: WallpaperPreset; label: string; preview: string }> = [
  { id: 'none', label: 'Tanpa Wallpaper', preview: 'var(--nx-surface-variant)' },
  {
    id: 'lavender_mist',
    label: 'Lavender Mist',
    preview: 'linear-gradient(135deg, #ede7ff 0%, #c4b5fd 50%, #f5f3ff 100%)',
  },
  {
    id: 'aurora_soft',
    label: 'Aurora Soft',
    preview: 'linear-gradient(135deg, #a5f3fc 0%, #c4b5fd 55%, #fbcfe8 100%)',
  },
  {
    id: 'twilight_mesh',
    label: 'Twilight Mesh',
    preview: 'linear-gradient(135deg, #312e81 0%, #6d28d9 50%, #be185d 100%)',
  },
];

export const SettingsTab: React.FC = () => {
  const {
    setTab,
    tdAuth,
    tgConfig,
    linkConfig,
    cached,
    transfers,
    trash,
    items,
    channelIndexes,
    rebuildSingleChannelIndex,
    freeUpBackedUpSpace,
    openPage,
    openDestinationSheet,
    settings,
    updateSettings,
    resetAppearanceAndBehavior,
    autoBackupRules,
    toggleFolderAutoBackup,
    setFolderAutoBackupTarget,
    saveCredentialsToVault,
    vaultLastSavedAt,
    hasSafePin,
    setupSafePin,
    changeSafePin,
    removeSafePin,
    logoutAll,
    showToast,
    isActionBusy,
    runGuarded,
    registerBackHandler,
  } = useNexora();

  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmLogout, setConfirmLogout] = useState(false);

  // PIN Manager inline inputs inside Privasi & Keamanan
  const [pinOld, setPinOld] = useState('');
  const [pinNew, setPinNew] = useState('');
  const [showPinOld, setShowPinOld] = useState(false);
  const [showPinNew, setShowPinNew] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);

  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return registerBackHandler('settings_active_category', 65, () => {
      if (activeCategory !== null) {
        setActiveCategory(null);
        return true;
      }
      return false;
    });
  }, [registerBackHandler, activeCategory]);

  const failedCount = transfers.filter((t) => t.status === 'Gagal').length;
  const localPending = useMemo(
    () => items.filter((i) => !i.isFolder && !i.backedUpAtMs && i.source === 'lokal'),
    [items]
  );

  const configuredServicesCount = useMemo(() => {
    let count = 0;
    if (tgConfig.apiId.trim() && tgConfig.apiHash.trim()) count++;
    if (linkConfig.googleClientId.trim() || linkConfig.googleAccessToken.trim()) count++;
    if (linkConfig.githubToken.trim() || linkConfig.githubRepo.trim()) count++;
    return count;
  }, [tgConfig, linkConfig]);

  const categories: Array<{
    id: SettingsCategoryId;
    title: string;
    subtitle: string;
    keywords: string;
    icon: React.ReactNode;
    hasQuickCloud?: boolean;
  }> = [
    {
      id: 'data_backup',
      title: 'Data & Cadangan',
      subtitle: 'Kredensial Telegram, Google, GitHub, Ekspor/Impor & Auto-Backup',
      keywords: 'telegram tdlib bot token api id hash google drive client secret github pat repo ekspor impor json nexora auto backup',
      icon: <Cloud className="w-5 h-5" />,
      hasQuickCloud: true,
    },
    {
      id: 'general',
      title: 'Umum',
      subtitle: 'Bahasa, format waktu detik HH:mm:ss & urutan dasar',
      keywords: 'bahasa indonesia sunda english waktu detik 24 jam tanggal arsip default scope',
      icon: <SlidersHorizontal className="w-5 h-5" />,
    },
    {
      id: 'privacy',
      title: 'Privasi & Keamanan',
      subtitle: 'Brankas AES-GCM, PIN Folder Aman & tampilkan token',
      keywords: 'pin folder aman brankas kunci enkripsi aes token api secret show hide perangkat kredensial',
      icon: <Shield className="w-5 h-5" />,
    },
    {
      id: 'appearance',
      title: 'Tampilan & Nuansa',
      subtitle: 'Wallpaper transparan, kartu expressive, radius dinamis & aksen',
      keywords: 'tema gelap terang lavender wallpaper latar belakang transparan blur kartu radius dinamis warna aksen fab',
      icon: <Palette className="w-5 h-5" />,
    },
    {
      id: 'behavior',
      title: 'Perilaku',
      subtitle: 'Dialog konfirmasi tujuan, sync latar belakang & batas upload',
      keywords: 'konfirmasi tujuan dialog sync wifi only batal pindah tab chunk ukuran transfer',
      icon: <MousePointerClick className="w-5 h-5" />,
    },
    {
      id: 'storage',
      title: 'Memori & Penyimpanan',
      subtitle: 'Indeks per channel, bebaskan ruang & ekspor .json/.nexora',
      keywords: 'memori penyimpanan indeks channel rebuild cache bebas ruang duplikat sampah json nexora',
      icon: <HardDrive className="w-5 h-5" />,
    },
    {
      id: 'about',
      title: 'Tentang & Pembaruan',
      subtitle: 'Versi mandiri, log aktivitas & kesehatan penyimpanan lokal',
      keywords: 'tentang versi pembaruan log aktivitas csv debug inspector keluar putus tautan',
      icon: <Info className="w-5 h-5" />,
    },
  ];

  const q = searchTerm.trim().toLowerCase();
  const filteredCategories = categories.filter((c) => {
    if (!q) return true;
    return `${c.title} ${c.subtitle} ${c.keywords}`.toLowerCase().includes(q);
  });

  // Quick searchable direct sub-pages when typing a specific setting keyword
  const quickSearchItems: Array<{ label: string; sub: string; action: () => void }> = useMemo(() => {
    if (!q) return [];
    const pool: Array<{ label: string; sub: string; kw: string; action: () => void }> = [
      {
        label: 'Manajemen Kredensial & Database Lokal',
        sub: 'Telegram API ID/Hash/Bot, Google Client ID/Secret, GitHub PAT & Repo',
        kw: 'kredensial api id hash bot token client secret github pat simpan database tes koneksi',
        action: () => {
          setSearchTerm('');
          setActiveCategory('data_backup');
        },
      },
      {
        label: 'Login Akun Telegram (TDLib)',
        sub: tdAuth.step === 'Ready' ? `Terhubung: ${tdAuth.displayName}` : 'Belum login',
        kw: 'telegram login otp 2fa qr',
        action: () => openPage('login'),
      },
      {
        label: 'Telegram App Config & Bot Token',
        sub: 'API ID, API Hash, Bot Token langsung, DC2 Test/Prod & Proxy',
        kw: 'api id hash bot token proxy mtproto',
        action: () => openPage('tgconfig'),
      },
      {
        label: 'Google Drive & Google Photos (Direct)',
        sub: linkConfig.googleConnected ? 'Terhubung' : 'Client ID, Secret & Access Token',
        kw: 'google drive photos oauth client token',
        action: () => openPage('google'),
      },
      {
        label: 'GitHub & Multi-Cloud Registry',
        sub: linkConfig.githubRepo || 'Konfigurasi repositori & penyedia lain',
        kw: 'github pat repo token multicloud',
        action: () => openPage('multicloud'),
      },
      {
        label: 'Ekspor / Impor Konfigurasi (.json / .nexora)',
        sub: 'Backup terenkripsi AES-GCM seluruh katalog & kredensial',
        kw: 'ekspor impor json nexora backup migrasi',
        action: () => openPage('backup'),
      },
      {
        label: 'PIN Folder Aman & Privasi',
        sub: hasSafePin ? 'Ubah atau hapus PIN 4–6 digit' : 'Buat PIN Folder Aman baru',
        kw: 'pin aman brankas kunci privasi',
        action: () => {
          setSearchTerm('');
          setActiveCategory('privacy');
        },
      },
      {
        label: 'Kustomisasi Wallpaper, Transparansi & Radius Kartu',
        sub: 'Tema gelap/terang, wallpaper transparan, radius dinamis & FAB',
        kw: 'tema lavender wallpaper transparansi blur radius kartu dinamis fab melayang',
        action: () => {
          setSearchTerm('');
          setActiveCategory('appearance');
        },
      },
    ];
    return pool.filter((p) => `${p.label} ${p.sub} ${p.kw}`.toLowerCase().includes(q));
  }, [q, tdAuth, linkConfig, hasSafePin, openPage]);

  const activeCategoryMeta = categories.find((c) => c.id === activeCategory);

  const handlePinAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinBusy(true);
    try {
      if (!hasSafePin) {
        if (!/^\d{4,6}$/.test(pinNew)) {
          showToast('PIN harus 4–6 digit angka.');
          return;
        }
        await setupSafePin(pinNew);
        setPinNew('');
      } else {
        const ok = await changeSafePin(pinOld, pinNew);
        if (ok) {
          setPinOld('');
          setPinNew('');
        }
      }
    } finally {
      setPinBusy(false);
    }
  };

  const handleCustomWallpaperUpload = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Pilih berkas gambar (PNG, JPG, WebP) untuk wallpaper.');
      return;
    }
    try {
      await saveCustomWallpaper(file);
      updateSettings({
        wallpaperPreset: 'custom',
        customWallpaperVersion: (settings.customWallpaperVersion || 0) + 1,
        cardOpacity: Math.min(settings.cardOpacity, 88),
      });
      showToast('Wallpaper latar belakang custom tersimpan di perangkat.');
    } catch {
      showToast('Gagal menyimpan wallpaper custom.');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-24 lg:pb-10">
      {/* Top Header Row */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (activeCategory) setActiveCategory(null);
              else setTab('photos');
            }}
            className="p-2 -ml-2 rounded-full hover:bg-[var(--nx-surface-variant)] text-[var(--nx-text)]"
            aria-label={activeCategory ? 'Kembali ke daftar kategori' : 'Kembali ke Foto'}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--nx-text)]">
            {activeCategoryMeta ? activeCategoryMeta.title : 'Pengaturan'}
          </h1>
        </div>

        {/* Search Input Bar */}
        {!activeCategory && (
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--nx-muted)] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari pengaturan, token, wallpaper, atau ekspor..."
              className="w-full pl-11 pr-9 py-3 rounded-2xl bg-[var(--nx-surface-variant-dynamic)] border border-[var(--nx-border)] focus:border-[var(--nx-primary)] focus:bg-[var(--nx-surface-dynamic)] text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-muted)] focus:outline-none transition-colors backdrop-blur-md"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--nx-muted)] hover:text-[var(--nx-text)]"
                aria-label="Hapus pencarian"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main 7-Category Grouped Expressive Cards */}
      {!activeCategory ? (
        <div className="space-y-3.5">
          {quickSearchItems.length > 0 && (
            <div className="nx-expressive-stack">
              <div className="nx-expressive-item px-4 py-2 text-[11px] font-bold text-[var(--nx-primary)] bg-[var(--nx-primary-container)]/40">
                Hasil Pencarian Langsung
              </div>
              {quickSearchItems.map((item) => (
                <NavRow
                  key={item.label}
                  title={item.label}
                  subtitle={item.sub}
                  onClick={item.action}
                />
              ))}
            </div>
          )}

          <div className="nx-expressive-stack">
            {filteredCategories.map((cat) => (
              <div
                key={cat.id}
                className="nx-expressive-item hover:border-[var(--nx-primary)]/60 flex items-center justify-between gap-2 pr-2"
              >
                <button
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className="flex-1 min-w-0 flex items-center gap-3.5 px-3.5 py-3.5 text-left min-h-[66px]"
                >
                  <div className="w-10 h-10 rounded-2xl bg-[var(--nx-primary-container)] text-[var(--nx-primary)] flex items-center justify-center shrink-0">
                    {cat.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-[var(--nx-text)] truncate">
                      {cat.title}
                    </div>
                    <div className="text-[12px] text-[var(--nx-muted)] truncate">
                      {cat.subtitle}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {cat.hasQuickCloud && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDestinationSheet('backup', localPending);
                      }}
                      title="Cadangkan cepat ke Cloud"
                      className="p-2 rounded-xl bg-[var(--nx-primary-container)]/70 text-[var(--nx-primary)] hover:bg-[var(--nx-primary-container)] transition-colors"
                    >
                      <Cloud className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className="p-1.5 text-[var(--nx-muted)]"
                    aria-label={`Buka ${cat.title}`}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Focused Category Sub-View with Grouped Expressive Cards */
        <div className="space-y-4">
          {activeCategory === 'data_backup' && (
            <>
              <DataBackupCredentialsPanel
                onOpenTgPage={() => openPage('tgconfig')}
                onOpenGooglePage={() => openPage('google')}
                onOpenMultiCloudPage={() => openPage('multicloud')}
              />

              <PWAInstallButton />

              {/* Startup Prompt + Per-Folder Auto-Backup Rules */}
              <div className="nx-expressive-stack">
                <ToggleRow
                  title="Konfirmasi Cadangan Otomatis Saat Buka Aplikasi"
                  subtitle="Tanyakan konfirmasi pencadangan media lokal yang belum diunggah setiap aplikasi dibuka"
                  checked={settings.startupBackupPrompt}
                  onChange={() =>
                    updateSettings({ startupBackupPrompt: !settings.startupBackupPrompt })
                  }
                />

                <div className="nx-expressive-item overflow-hidden">
                  <div className="px-4 py-3 border-b border-[var(--nx-border)] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-[var(--nx-primary)]">
                        Aturan Auto-Backup per Folder
                      </div>
                      <div className="text-[11px] text-[var(--nx-muted)]">
                        Tersimpan bersama brankas terenkripsi IndexedDB
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void saveCredentialsToVault()}
                        className="px-2.5 py-1 rounded-lg border border-[var(--nx-border)] text-[11px] font-bold text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                      >
                        Simpan Aturan
                      </button>
                      <button
                        type="button"
                        onClick={() => openDestinationSheet('backup', localPending)}
                        className="text-[11px] font-bold text-[var(--nx-primary)] hover:underline"
                      >
                        Cadangkan Manual ({localPending.length})
                      </button>
                    </div>
                  </div>
                  <div className="divide-y divide-[var(--nx-border)]">
                    {autoBackupRules.map((rule) => (
                      <div
                        key={rule.folderName}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--nx-text)]">
                            Folder {rule.folderName}
                          </div>
                          <select
                            value={rule.defaultTarget}
                            onChange={(e) =>
                              setFolderAutoBackupTarget(rule.folderName, e.target.value as NxSource)
                            }
                            className="mt-1 px-2.5 py-1 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[11px]"
                          >
                            <option value="tdlib">Tujuan: Telegram Cloud</option>
                            <option value="gdrive">Tujuan: Google Drive</option>
                            <option value="gphotos">Tujuan: Google Photos</option>
                            <option value="github">Tujuan: GitHub Repo</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={rule.enabled}
                          onClick={() => toggleFolderAutoBackup(rule.folderName)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                            rule.enabled ? 'bg-[var(--nx-primary)]' : 'bg-[var(--nx-border)]'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform ${
                              rule.enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Additional Cloud Subpages */}
              <div className="nx-expressive-stack">
                <NavRow
                  title="Login Akun Telegram (TDLib)"
                  subtitle={
                    tdAuth.step === 'Ready'
                      ? `Terhubung: ${tdAuth.displayName || 'Akun Telegram'} (${tdAuth.activeChatTitle})`
                      : 'Masuk dengan nomor HP, OTP, 2FA, atau QR Code'
                  }
                  onClick={() => openPage('login')}
                />
                <NavRow
                  title="Telegram App Config & Proxy MTProto/SOCKS5"
                  subtitle="Konfigurasi DC2 Test/Prod, App Title & Proxy lanjutan"
                  onClick={() => openPage('tgconfig')}
                />
                <NavRow
                  title="Google Drive & Google Photos Picker"
                  subtitle={
                    linkConfig.googleConnected
                      ? `Terhubung: ${linkConfig.googleEmail || 'Direct Token Aktif'}`
                      : 'Tautan OAuth langsung & Google Photos Picker API'
                  }
                  onClick={() => openPage('google')}
                />
                <NavRow
                  title="GitHub Repository & Penyedia Multi-Cloud"
                  subtitle={
                    linkConfig.githubRepo
                      ? `Repo aktif: ${linkConfig.githubRepo} · status OneDrive, WebDAV & S3`
                      : 'Jelajah repo, buat repo baru & status konektor cloud'
                  }
                  onClick={() => openPage('multicloud')}
                />
                <NavRow
                  title="Channel & Folder Tujuan Telegram"
                  subtitle={`Aktif: ${tdAuth.activeChatTitle} · Impor topik forum & pilih channel`}
                  onClick={() => openPage('channels')}
                />
                <NavRow
                  title="Tautan Lokal & Uji Bot API"
                  subtitle="Manajemen tautan berbagi mandiri (tanpa server eksternal)"
                  onClick={() => openPage('link')}
                />
              </div>
            </>
          )}

          {activeCategory === 'general' && (
            <div className="nx-expressive-stack text-xs">
              <div className="nx-expressive-item p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-semibold text-[var(--nx-text)]">
                    Bahasa Antarmuka
                  </div>
                  <div className="text-[11.5px] text-[var(--nx-muted)]">
                    Diterapkan instan ke seluruh tampilan
                  </div>
                </div>
                <select
                  value={settings.language}
                  onChange={(e) => updateSettings({ language: e.target.value as UiLanguage })}
                  className="px-3 py-1.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
                >
                  <option value="id">Indonesia</option>
                  <option value="su">Basa Sunda</option>
                  <option value="en">English</option>
                </select>
              </div>

              <ToggleRow
                title="Format Waktu 24 Jam Presisi Detik (HH:mm:ss)"
                subtitle="Menampilkan detik secara akurat di pengelompokan tanggal dan EXIF"
                checked={settings.timeFormat24h}
                onChange={() => updateSettings({ timeFormat24h: !settings.timeFormat24h })}
              />

              <div className="nx-expressive-item p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-semibold text-[var(--nx-text)]">
                    Urutan Berkas Bawaan
                  </div>
                  <div className="text-[11.5px] text-[var(--nx-muted)]">
                    Pengurutan standar untuk galeri dan Explorer
                  </div>
                </div>
                <select
                  value={settings.defaultSort}
                  onChange={(e) => updateSettings({ defaultSort: e.target.value as SortMode })}
                  className="px-3 py-1.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
                >
                  <option value="date_desc">Terbaru</option>
                  <option value="name_asc">Nama A–Z</option>
                  <option value="size_desc">Ukuran Terbesar</option>
                </select>
              </div>

              <div className="nx-expressive-item p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-semibold text-[var(--nx-text)]">
                    Cakupan Awal Tab Foto
                  </div>
                  <div className="text-[11.5px] text-[var(--nx-muted)]">
                    Mode Galeri Lokal atau Cloud saat aplikasi dibuka
                  </div>
                </div>
                <select
                  value={settings.defaultGalleryScope}
                  onChange={(e) =>
                    updateSettings({ defaultGalleryScope: e.target.value as GalleryScope })
                  }
                  className="px-3 py-1.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
                >
                  <option value="local">Galeri Lokal (Local-First)</option>
                  <option value="telegram">Galeri Cloud (Telegram)</option>
                  <option value="other_clouds">Cloud Lainnya</option>
                  <option value="all">Semua Sumber</option>
                </select>
              </div>

              <div className="nx-expressive-item p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-semibold text-[var(--nx-text)]">
                    Pola Folder Arsip Tanggal
                  </div>
                  <div className="text-[11.5px] text-[var(--nx-muted)]">
                    Penempatan otomatis folder saat upload baru
                  </div>
                </div>
                <select
                  value={settings.archivePattern}
                  onChange={(e) =>
                    updateSettings({ archivePattern: e.target.value as ArchivePattern })
                  }
                  className="px-3 py-1.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
                >
                  <option value="year/month/day/hour">Tahun/Bulan/Hari/Jam</option>
                  <option value="year/month/day">Tahun/Bulan/Hari</option>
                  <option value="year/month">Tahun/Bulan</option>
                  <option value="year">Tahun</option>
                  <option value="flat">Datar (Root)</option>
                </select>
              </div>

              <NavRow
                title="Pengaturan Kustomisasi Lengkap"
                subtitle="Kepadatan, batas unggah, dan tombol navigasi"
                onClick={() => openPage('customize')}
              />
            </div>
          )}

          {activeCategory === 'privacy' && (
            <div className="space-y-4">
              {/* Encrypted Local Credentials Vault Summary */}
              <div className="nx-expressive-stack">
                <section className="nx-expressive-item p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-extrabold text-[var(--nx-text)]">
                      <ShieldCheck className="w-4 h-4 text-[var(--nx-primary)]" />
                      Status Brankas Kredensial (IndexedDB AES-256-GCM)
                    </div>
                    <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[10.5px] font-bold tabular-nums">
                      {configuredServicesCount}/3 Layanan Terisi
                    </span>
                  </div>
                  <p className="text-[var(--nx-muted)]">
                    Semua API ID, Hash, Bot Token, Google Client ID/Secret, GitHub PAT, dan aturan
                    folder disimpan terenkripsi lokal di IndexedDB browser.
                    {vaultLastSavedAt ? ` Tersimpan pukul ${formatTimeHMS(vaultLastSavedAt)}.` : ''}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveCategory('data_backup')}
                      className="px-3.5 py-2 rounded-xl bg-[var(--nx-primary)] text-white font-bold"
                    >
                      Kelola Token di Data & Cadangan
                    </button>
                    <button
                      type="button"
                      onClick={() => openPage('backup')}
                      className="px-3.5 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] font-semibold hover:bg-[var(--nx-surface-variant)]"
                    >
                      Ekspor / Impor .nexora
                    </button>
                  </div>
                </section>

                <ToggleRow
                  title="Enkripsi Database & Brankas Lokal (AES-GCM)"
                  subtitle="Melindungi kredensial Telegram, Google, GitHub, dan PIN dengan WebCrypto lokal"
                  checked={settings.localDbEncrypted}
                  onChange={() =>
                    updateSettings({ localDbEncrypted: !settings.localDbEncrypted })
                  }
                />
                <ToggleRow
                  title="Tampilkan Input Sensitif Secara Global"
                  subtitle="Membuka semua kolom API Hash, Bot Token, Client Secret, PAT, dan PIN"
                  checked={settings.revealSecretsGlobally}
                  onChange={() =>
                    updateSettings({
                      revealSecretsGlobally: !settings.revealSecretsGlobally,
                    })
                  }
                />
                <NavRow
                  title="Akun, ID Perangkat & Kuota Browser"
                  subtitle="Lihat ID perangkat terenkripsi & ringkasan keamanan lokal"
                  onClick={() => openPage('account')}
                />
              </div>

              {/* PIN Management Card with Eye / EyeOff Toggles */}
              <div className="nx-expressive-stack">
                <section className="nx-expressive-item p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-[var(--nx-text)]">
                      <Lock className="w-4 h-4 text-[var(--nx-primary)]" />
                      PIN Folder Aman (4–6 Digit)
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold ${
                        hasSafePin
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'bg-[var(--nx-surface-variant)] text-[var(--nx-muted)]'
                      }`}
                    >
                      {hasSafePin ? 'Aktif' : 'Belum Diatur'}
                    </span>
                  </div>

                  <form onSubmit={(e) => void handlePinAction(e)} className="space-y-2.5">
                    {hasSafePin && (
                      <div className="relative">
                        <input
                          type={showPinOld || settings.revealSecretsGlobally ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={6}
                          value={pinOld}
                          onChange={(e) => setPinOld(e.target.value.replace(/\D/g, ''))}
                          placeholder="PIN lama (4–6 digit)"
                          className="w-full pl-3.5 pr-10 py-2.5 min-h-[44px] rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPinOld((p) => !p)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--nx-muted)] hover:text-[var(--nx-text)]"
                          aria-label="Lihat atau sembunyikan PIN lama"
                        >
                          {showPinOld || settings.revealSecretsGlobally ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    )}
                    <div className="relative">
                      <input
                        type={showPinNew || settings.revealSecretsGlobally ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={6}
                        value={pinNew}
                        onChange={(e) => setPinNew(e.target.value.replace(/\D/g, ''))}
                        placeholder={hasSafePin ? 'PIN baru (4–6 digit)' : 'Buat PIN baru (4–6 digit)'}
                        className="w-full pl-3.5 pr-10 py-2.5 min-h-[44px] rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPinNew((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--nx-muted)] hover:text-[var(--nx-text)]"
                        aria-label="Lihat atau sembunyikan PIN baru"
                      >
                        {showPinNew || settings.revealSecretsGlobally ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={pinBusy}
                        className="px-4 py-2 min-h-[44px] rounded-xl bg-[var(--nx-primary)] text-white font-semibold disabled:opacity-50"
                      >
                        {hasSafePin ? 'Ubah PIN' : 'Aktifkan PIN'}
                      </button>
                      {hasSafePin && (
                        <button
                          type="button"
                          disabled={pinBusy || !pinOld}
                          onClick={async () => {
                            setPinBusy(true);
                            const ok = await removeSafePin(pinOld);
                            if (ok) setPinOld('');
                            setPinBusy(false);
                          }}
                          className="px-4 py-2 min-h-[44px] rounded-xl border border-[var(--nx-danger)]/40 text-[var(--nx-danger)] font-semibold disabled:opacity-40"
                        >
                          Hapus PIN
                        </button>
                      )}
                    </div>
                  </form>
                </section>
              </div>
            </div>
          )}

          {activeCategory === 'appearance' && (
            <div className="space-y-4">
              {/* Custom Wallpaper & Translucency Expressive Stack */}
              <div className="nx-expressive-stack">
                <section className="nx-expressive-item p-4 space-y-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-extrabold text-[var(--nx-text)]">
                      <ImageIcon className="w-4 h-4 text-[var(--nx-primary)]" />
                      Latar Belakang Wallpaper Transparan
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={wallpaperInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleCustomWallpaperUpload(e.target.files?.[0] ?? null);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => wallpaperInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--nx-primary)] text-white font-bold hover:opacity-95 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" /> Unggah Foto
                      </button>
                      {settings.wallpaperPreset !== 'none' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await clearCustomWallpaper();
                            updateSettings({
                              wallpaperPreset: 'none',
                              cardOpacity: 94,
                            });
                            showToast('Wallpaper dihapus.');
                          }}
                          className="px-2.5 py-1.5 rounded-xl border border-[var(--nx-border)] font-semibold hover:bg-[var(--nx-surface-variant)] whitespace-nowrap"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {WALLPAPER_PRESETS.map((wp) => {
                      const active = settings.wallpaperPreset === wp.id;
                      return (
                        <button
                          key={wp.id}
                          type="button"
                          onClick={() =>
                            updateSettings({
                              wallpaperPreset: wp.id,
                              cardOpacity: wp.id === 'none' ? 94 : Math.min(settings.cardOpacity, 88),
                            })
                          }
                          className={`p-2 rounded-xl border text-left transition-colors ${
                            active
                              ? 'border-[var(--nx-primary)] bg-[var(--nx-primary-container)]/50'
                              : 'border-[var(--nx-border)] bg-[var(--nx-surface)]'
                          }`}
                        >
                          <div
                            className="h-9 w-full rounded-lg border border-black/5 mb-1.5"
                            style={{ background: wp.preview }}
                          />
                          <div className="text-[11px] font-bold truncate">{wp.label}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <div className="flex justify-between font-semibold mb-1 tabular-nums">
                        <span>Transparansi Wallpaper</span>
                        <span>{settings.wallpaperOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={settings.wallpaperOpacity}
                        onChange={(e) =>
                          updateSettings({ wallpaperOpacity: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--nx-primary)]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between font-semibold mb-1 tabular-nums">
                        <span>Blur Wallpaper</span>
                        <span>{settings.wallpaperBlur} px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={24}
                        value={settings.wallpaperBlur}
                        onChange={(e) => updateSettings({ wallpaperBlur: Number(e.target.value) })}
                        className="w-full accent-[var(--nx-primary)]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between font-semibold mb-1 tabular-nums">
                        <span>Transparansi Kartu (Kaca UI)</span>
                        <span>{settings.cardOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        min={45}
                        max={100}
                        value={settings.cardOpacity}
                        onChange={(e) => updateSettings({ cardOpacity: Number(e.target.value) })}
                        className="w-full accent-[var(--nx-primary)]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between font-semibold mb-1 tabular-nums">
                        <span>Radius Dinamis Kartu</span>
                        <span>{settings.cardRadius} px</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={32}
                        value={settings.cardRadius}
                        onChange={(e) => updateSettings({ cardRadius: Number(e.target.value) })}
                        className="w-full accent-[var(--nx-primary)]"
                      />
                    </div>
                  </div>
                </section>

                <section className="nx-expressive-item p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-[var(--nx-text)]">
                      Palet Aksen & Warna Kustom
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                      <span className="text-[11px] text-[var(--nx-muted)]">Pilih Hex:</span>
                      <input
                        type="color"
                        value={settings.accentHex}
                        onChange={(e) => updateSettings({ accentHex: e.target.value })}
                        className="w-7 h-7 rounded-lg cursor-pointer border border-[var(--nx-border)] bg-transparent p-0"
                        aria-label="Pilih warna aksen kustom"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {NEXORA_ACCENT_PRESETS.map((p) => {
                      const active = settings.accentHex.toLowerCase() === p.hex.toLowerCase();
                      return (
                        <button
                          key={p.hex}
                          type="button"
                          onClick={() => updateSettings({ accentHex: p.hex })}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                            active
                              ? 'border-[var(--nx-primary)] bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)]'
                              : 'border-[var(--nx-border)] bg-[var(--nx-surface)]'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: p.hex }}
                          />
                          {p.name}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block font-semibold mb-1">Skala Antarmuka</label>
                      <select
                        value={settings.uiScale}
                        onChange={(e) => updateSettings({ uiScale: e.target.value as UiScale })}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
                      >
                        <option value="compact">Ringkas (Compact)</option>
                        <option value="normal">Normal (Standar)</option>
                        <option value="large">Besar (Nyaman Sentuh)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Jarak Tumpukan Kartu</label>
                      <select
                        value={settings.cardGap}
                        onChange={(e) => updateSettings({ cardGap: e.target.value as CardGapMode })}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
                      >
                        <option value="tight">Rapat (2px Expressive)</option>
                        <option value="normal">Standar (3px Expressive)</option>
                        <option value="airy">Lega (6px)</option>
                      </select>
                    </div>
                  </div>
                </section>
              </div>

              <div className="nx-expressive-stack">
                <ToggleRow
                  title="Mode Gelap (Dark Lavender)"
                  subtitle="Ubah tema secara real-time antara Terang Lavender dan Gelap"
                  checked={settings.isDark}
                  onChange={() => updateSettings({ isDark: !settings.isDark })}
                />
                <ToggleRow
                  title="Efek Glassmorphism UI (Material Design 3)"
                  subtitle="Bilas latar belakang transparan lembut pada bar atas dan kapsul bawah"
                  checked={settings.glassUi}
                  onChange={() => updateSettings({ glassUi: !settings.glassUi })}
                />
                <ToggleRow
                  title="Lencana Status Cloud & Lokal di Kartu Media"
                  subtitle="Menampilkan lencana tujuan cloud (G-Drive, Telegram, GitHub) & status fisik"
                  checked={settings.showCardStatusBadges}
                  onChange={() =>
                    updateSettings({ showCardStatusBadges: !settings.showCardStatusBadges })
                  }
                />
                <ToggleRow
                  title="Overlay Jam (HH:mm:ss) pada Thumbnail"
                  subtitle="Tampilkan cap waktu presisi detik di pojok kanan bawah kartu"
                  checked={settings.showTimeOverlay}
                  onChange={() =>
                    updateSettings({ showTimeOverlay: !settings.showTimeOverlay })
                  }
                />
                <ToggleRow
                  title="Tata Letak Justified Grid"
                  subtitle="Sesuaikan rasio kartu atau gunakan grid kotak 3 kolom rapi"
                  checked={settings.justifiedGrid}
                  onChange={() => updateSettings({ justifiedGrid: !settings.justifiedGrid })}
                />
                <div className="nx-expressive-item p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="text-[13px] font-semibold text-[var(--nx-text)]">
                      Jumlah Kolom Grid
                    </div>
                    <div className="text-[11.5px] text-[var(--nx-muted)]">
                      Standar mockup: 3 kolom
                    </div>
                  </div>
                  <select
                    value={settings.galleryColumns}
                    onChange={(e) =>
                      updateSettings({
                        galleryColumns: Number(e.target.value) as 2 | 3 | 4 | 5,
                      })
                    }
                    className="px-3 py-1.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
                  >
                    <option value={2}>2 Kolom</option>
                    <option value={3}>3 Kolom (Bawaan)</option>
                    <option value={4}>4 Kolom</option>
                    <option value={5}>5 Kolom</option>
                  </select>
                </div>
                <ToggleRow
                  title="Tombol Upload Melayang (+ Draggable FAB)"
                  subtitle="Tampilkan tombol ungu (+) yang dapat digeser bebas di layar"
                  checked={settings.fabVisible}
                  onChange={() => updateSettings({ fabVisible: !settings.fabVisible })}
                />
                <ToggleRow
                  title="Kunci Posisi Tombol Melayang"
                  subtitle="Mencegah tombol + tergeser tanpa sengaja"
                  checked={settings.fabLocked}
                  onChange={() => updateSettings({ fabLocked: !settings.fabLocked })}
                />
                {settings.fabPosition && (
                  <div className="nx-expressive-item px-4 py-3 flex items-center justify-between">
                    <span className="text-xs text-[var(--nx-muted)]">
                      Posisi FAB tersimpan kustom
                    </span>
                    <button
                      type="button"
                      onClick={() => updateSettings({ fabPosition: null })}
                      className="px-3 py-1.5 rounded-xl border border-[var(--nx-border)] text-xs font-semibold hover:bg-[var(--nx-surface-variant)]"
                    >
                      Reset Posisi FAB
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={async () => {
                  await clearCustomWallpaper();
                  resetAppearanceAndBehavior();
                }}
                className="nx-expressive-card w-full py-3 text-xs font-bold text-[var(--nx-text)] hover:border-[var(--nx-primary)]"
              >
                Kembalikan Tema, Wallpaper & Tampilan Bawaan Lavender
              </button>
            </div>
          )}

          {activeCategory === 'behavior' && (
            <div className="nx-expressive-stack">
              <ToggleRow
                title="Dialog Konfirmasi Tujuan Sebelum Upload"
                subtitle="Tampilkan sheet pilih cloud (Telegram/Drive/Photos/GitHub) setiap pencadangan manual"
                checked={settings.confirmUploadDestination}
                onChange={() =>
                  updateSettings({
                    confirmUploadDestination: !settings.confirmUploadDestination,
                  })
                }
              />
              <ToggleRow
                title="Batalkan Sync Latar Belakang Saat Pindah Tab"
                subtitle="Menggunakan AbortController agar transisi tab tetap instan <50ms"
                checked={settings.autoAbortOnSwitch}
                onChange={() =>
                  updateSettings({ autoAbortOnSwitch: !settings.autoAbortOnSwitch })
                }
              />
              <ToggleRow
                title="Sinkronisasi Otomatis Saat Aplikasi Dibuka"
                subtitle="Memperbarui indeks cloud secara diam-diam di latar belakang"
                checked={settings.autoRefreshStart}
                onChange={() =>
                  updateSettings({ autoRefreshStart: !settings.autoRefreshStart })
                }
              />
              <ToggleRow
                title="Hanya Sinkronisasi Melalui Wi-Fi"
                subtitle="Menahan unggahan media besar saat menggunakan data seluler"
                checked={settings.wifiOnly}
                onChange={() => updateSettings({ wifiOnly: !settings.wifiOnly })}
              />
              <ToggleRow
                title="Notifikasi Status Transfer"
                subtitle="Tampilkan toast saat unggahan selesai atau gagal"
                checked={settings.transferNotifications}
                onChange={() =>
                  updateSettings({
                    transferNotifications: !settings.transferNotifications,
                  })
                }
              />
              <NavRow
                title="Antrean Transfer & Coba Ulang"
                subtitle={
                  failedCount > 0
                    ? `${failedCount} transfer gagal menunggu pengulangan`
                    : 'Kelola unggahan & unduhan aktif'
                }
                onClick={() => openPage('transfer')}
              />
            </div>
          )}

          {activeCategory === 'storage' && (
            <div className="space-y-4">
              <div className="nx-expressive-stack">
                <NavRow
                  title="Ekspor & Impor Konfigurasi (.json / .nexora)"
                  subtitle="Cadangkan atau pulihkan seluruh indeks & kredensial terenkripsi AES-GCM"
                  onClick={() => openPage('backup')}
                />
                <NavRow
                  title="Analitik Kapasitas Multi-Cloud"
                  subtitle="Rincian ukuran file berdasarkan sumber cloud dan ekstensi"
                  onClick={() => openPage('storage')}
                />
                <NavRow
                  title="Deteksi Duplikat SHA-256"
                  subtitle="Temukan file identik antar penyimpanan cloud & lokal"
                  onClick={() => openPage('duplicates')}
                />
                <NavRow
                  title="Cache Sesi Offline"
                  subtitle={`${cached.size} berkas disematkan di IndexedDB untuk pratinjau instan`}
                  onClick={() => openPage('cache')}
                />
                <NavRow
                  title="Sampah (Trash)"
                  subtitle={`${trash.length} berkas dapat dipulihkan atau dihapus permanen`}
                  onClick={() => openPage('trash')}
                />
              </div>

              <section className="nx-expressive-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[var(--nx-text)]">
                      Indeks Terpisah per Channel ({Object.keys(channelIndexes).length})
                    </div>
                    <div className="text-[11px] text-[var(--nx-muted)]">
                      Bangun ulang indeks tunggal atau bersihkan cache blob yang sudah di-cloud
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isActionBusy('settings_free_space')}
                    onClick={() => void runGuarded('settings_free_space', freeUpBackedUpSpace)}
                    className="px-3 py-1.5 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    Bebaskan Ruang
                  </button>
                </div>

                <div className="divide-y divide-[var(--nx-border)] border border-[var(--nx-border)] rounded-xl overflow-hidden text-xs">
                  {Object.values(channelIndexes).map((idx) => (
                    <div
                      key={idx.indexKey}
                      className="p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{idx.title || idx.indexKey}</div>
                        <div className="text-[10.5px] text-[var(--nx-muted)] tabular-nums">
                          {idx.itemCount} item · {formatBytes(idx.totalBytes)} ·{' '}
                          {formatDateTime(idx.lastSyncedAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void rebuildSingleChannelIndex(idx.indexKey)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--nx-border)] hover:bg-[var(--nx-surface-variant)] font-semibold shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" /> Rebuild
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {activeCategory === 'about' && (
            <div className="space-y-4">
              <section className="nx-expressive-card p-4 space-y-2 text-xs">
                <div className="text-sm font-extrabold text-[var(--nx-text)]">
                  Nexora Cloud v5.1.1-alpha (Mandiri)
                </div>
                <p className="text-[var(--nx-muted)] leading-relaxed">
                  Berjalan 100% mandiri di dalam aplikasi dengan arsitektur Local-First, validasi
                  magic bytes anti-error untuk file arsip (.zip.mp4), indeks terisolasi per
                  channel, dan enkripsi AES-256-GCM lokal tanpa ketergantungan server eksternal.
                </p>
                <div className="pt-2 flex flex-wrap gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] font-semibold">
                    {items.length} item terindeks
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--nx-surface-variant)] text-[var(--nx-text)] font-semibold">
                    {Object.keys(channelIndexes).length} indeks channel
                  </span>
                </div>
              </section>

              <div className="nx-expressive-stack">
                <NavRow
                  title="Riwayat Aktivitas & Ekspor CSV"
                  subtitle="Log riwayat aksi file lengkap dengan ekspor CSV UTF-8 BOM"
                  onClick={() => openPage('activity')}
                />
                <NavRow
                  title="Panel Debug & State Inspector"
                  subtitle="Lihat log teknis, koneksi API langsung & status worker"
                  onClick={() => openPage('debug')}
                />
                <NavRow
                  title="Backend Opsional & Toggles"
                  subtitle="URL proxy/backend pribadi opsional & daftar penyedia cloud"
                  onClick={() => openPage('config')}
                />
              </div>

              <section className="pt-1">
                {!confirmLogout ? (
                  <button
                    type="button"
                    onClick={() => setConfirmLogout(true)}
                    className="nx-expressive-card w-full px-4 py-3.5 border-[var(--nx-danger)]/40 bg-[var(--nx-danger-bg)] text-[var(--nx-danger)] text-xs font-bold text-left hover:opacity-90"
                  >
                    Keluar & Putus Semua Tautan Cloud di Perangkat Ini
                  </button>
                ) : (
                  <div className="nx-expressive-card p-4 border-[var(--nx-danger)] bg-[var(--nx-danger-bg)] space-y-3">
                    <div className="text-xs font-bold text-[var(--nx-danger)]">
                      Putuskan semua sesi Telegram, Google, GitHub, dan bersihkan cache lokal?
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          logoutAll();
                          setConfirmLogout(false);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-[var(--nx-danger)] text-white text-xs font-semibold"
                      >
                        Ya, Putuskan Semua
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLogout(false)}
                        className="px-3.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-medium text-[var(--nx-text)]"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
