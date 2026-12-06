import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookMarked,
  CheckSquare,
  Cloud,
  Film,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Loader2,
  MoreVertical,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Rows3,
  Smartphone,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { deriveChannelKey, useNexora } from '../state/NexoraContext';
import {
  GalleryMediaTab,
  GalleryScope,
  NxItem,
  NxKind,
  OtherCloudKind,
  StatusFilterMode,
} from '../types/nexora';
import {
  derivePresenceState,
  deriveUploadedTargets,
  formatBytes,
  formatDayGroupLabel,
  formatDayKey,
  formatDurationHMS,
  formatTimeHMS,
  getUniqueMediaKey,
  inferKind,
  sourceLabel,
} from '../utils/theme';
import {
  CardStatusOverlay,
  DisguisedArchiveBox,
  GitHubLogoSvg,
  GoogleDriveLogoSvg,
  GooglePhotosLogoSvg,
} from './BrandLogos';
import { KindIcon, useValidatedThumbnail } from './FileIcon';
import { useLongPressPreview } from '../utils/useLongPressPreview';

interface GalleryPhotosViewProps {
  onOpenMenu: (item: NxItem) => void;
  onMoveCopy: (targets: NxItem[], copy: boolean) => void;
  onDelete: (targets: NxItem[]) => void;
}

const DISGUISED_ARCHIVE_EXT_RE = /\.(zip|rar|7z|tar|gz|apk)\.(mp4|mov|mkv|avi|jpg|png)$/i;

function isGalleryVideoItem(item: NxItem): boolean {
  if (item.mediaStatus === 'disguised_archive' || item.mediaStatus === 'non_media') return false;
  if (DISGUISED_ARCHIVE_EXT_RE.test(item.name)) return false;
  if (item.mediaStatus === 'verified_video') return true;
  return inferKind(item.mime, item.name) === 'video';
}

function isGalleryPhotoItem(item: NxItem): boolean {
  if (item.mediaStatus === 'disguised_archive' || item.mediaStatus === 'non_media') return false;
  if (DISGUISED_ARCHIVE_EXT_RE.test(item.name)) return false;
  if (item.mediaStatus === 'verified_photo') return true;
  return inferKind(item.mime, item.name) === 'photo';
}

function attachmentKindLabel(kind: NxKind, isConfirmedNonVideo: boolean): string {
  if (kind === 'video' && isConfirmedNonVideo) return 'Bukan Video (Arsip/Corrupt)';
  switch (kind) {
    case 'pdf':
      return 'PDF';
    case 'audio':
      return 'Audio';
    case 'zip':
      return 'Arsip ZIP';
    case 'code':
      return 'Kode';
    case 'doc':
      return 'Dokumen';
    default:
      return 'Berkas';
  }
}

interface GalleryAlbumCardData {
  id: string;
  section: 'custom' | 'device' | 'cloud';
  title: string;
  kindLabel: string;
  items: NxItem[];
  coverItem: NxItem | null;
  customAlbumId?: string;
  uploadFolderHint?: string;
}

const MemoryCard: React.FC<{
  title: string;
  subtitle: string;
  item: NxItem;
  onOpen: () => void;
}> = ({ title, subtitle, item, onOpen }) => {
  const { updateItemMediaMeta } = useNexora();
  const thumb = useValidatedThumbnail(item, true, updateItemMediaMeta);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen();
        }
      }}
      className="relative w-36 h-40 sm:w-44 sm:h-44 rounded-2xl overflow-hidden shrink-0 border border-[var(--nx-border)] bg-[#24222B] text-left group shadow-xs cursor-pointer"
    >
      {thumb.thumbUrl ? (
        <img
          src={thumb.thumbUrl}
          alt={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-[#6D28D9] to-[#2E1065]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
      <CardStatusOverlay item={item} showBadges hidePresenceBottomLeft />
      <div className="absolute inset-x-0 bottom-0 p-2.5 text-white">
        <div className="text-[12.5px] font-bold leading-tight truncate">{title}</div>
        <div className="text-[10px] text-white/75 truncate mt-0.5">{subtitle}</div>
      </div>
    </div>
  );
};

const AlbumCoverImage: React.FC<{ item: NxItem; showThumbs: boolean; title: string }> = ({
  item,
  showThumbs,
  title,
}) => {
  const { updateItemMediaMeta } = useNexora();
  const thumb = useValidatedThumbnail(item, showThumbs, updateItemMediaMeta);
  const kind = inferKind(item.mime, item.name);

  if (thumb.loading) {
    return <div className="w-full h-full nx-shimmer" />;
  }

  if (
    thumb.thumbUrl &&
    (thumb.mediaStatus === 'verified_photo' || thumb.mediaStatus === 'verified_video')
  ) {
    return (
      <img
        src={thumb.thumbUrl}
        alt={title}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      />
    );
  }

  return (
    <div className="w-full h-full flex items-center justify-center bg-[var(--nx-surface-variant)]/70 text-[var(--nx-primary)]">
      <KindIcon kind={kind} className="w-8 h-8" />
    </div>
  );
};

const AlbumCollectionCard: React.FC<{
  album: GalleryAlbumCardData;
  showThumbs: boolean;
  onOpen: () => void;
  onDeleteCustom?: () => void;
}> = ({ album, showThumbs, onOpen, onDeleteCustom }) => {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group relative rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-primary)] overflow-hidden transition-colors cursor-pointer text-left"
    >
      <div className="relative aspect-[4/3] bg-[var(--nx-surface-variant)]/55 overflow-hidden">
        {album.coverItem ? (
          <AlbumCoverImage item={album.coverItem} showThumbs={showThumbs} title={album.title} />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[var(--nx-muted)]">
            <FolderOpen className="w-9 h-9 opacity-60" />
          </div>
        )}
        {onDeleteCustom && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteCustom();
            }}
            className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/55 text-white hover:bg-rose-600 transition-colors opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
            aria-label={`Hapus album ${album.title}`}
            title="Hapus Album"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="p-2.5 sm:p-3">
        <div className="text-[13px] font-bold text-[var(--nx-text)] truncate">{album.title}</div>
        <div className="text-[11px] text-[var(--nx-muted)] tabular-nums truncate mt-0.5">
          {album.kindLabel} · {album.items.length} item
        </div>
      </div>
    </div>
  );
};

const PhotoTile: React.FC<{
  item: NxItem;
  justified: boolean;
  showThumbs: boolean;
  showTimeOverlay: boolean;
  showStatusBadges: boolean;
  batchMode: boolean;
  checked: boolean;
  isTourTarget?: boolean;
  onToggleSelect: () => void;
  onOpenViewer: () => void;
  onOpenMenu: () => void;
}> = ({
  item,
  justified,
  showThumbs,
  showTimeOverlay,
  showStatusBadges,
  batchMode,
  checked,
  isTourTarget,
  onToggleSelect,
  onOpenViewer,
  onOpenMenu,
}) => {
  const { updateItemMediaMeta } = useNexora();
  const thumb = useValidatedThumbnail(item, showThumbs, updateItemMediaMeta);
  const { handlers: longPressHandlers, consumeLongPress } = useLongPressPreview(onOpenViewer);
  const kind = inferKind(item.mime, item.name);
  const tsMs = item.takenAtMs ?? item.createdAtMs;
  const isVerifiedMedia =
    thumb.mediaStatus === 'verified_photo' || thumb.mediaStatus === 'verified_video';
  const isVerifiedVideo =
    thumb.mediaStatus === 'verified_video' ||
    (thumb.mediaStatus === 'thumb_error' && kind === 'video');
  const isDisguisedArchive = thumb.mediaStatus === 'disguised_archive';
  const isConfirmedNonVideo = isDisguisedArchive || thumb.mediaStatus === 'non_media';
  const isThumbRetryable =
    !isConfirmedNonVideo &&
    (thumb.mediaStatus === 'thumb_error' ||
      ((thumb.mediaStatus === 'verified_video' ||
        thumb.mediaStatus === 'verified_photo' ||
        thumb.mediaStatus === 'pending') &&
        (kind === 'video' || kind === 'photo')));

  const aspectRatio = useMemo(() => {
    if (isVerifiedMedia && item.width && item.height && item.height > 0) {
      return Math.max(0.65, Math.min(2.1, item.width / item.height));
    }
    if (isDisguisedArchive) return 1.0;
    return kind === 'photo' ? 1.25 : 1.05;
  }, [isVerifiedMedia, isDisguisedArchive, item.width, item.height, kind]);

  const justifiedStyle: React.CSSProperties | undefined = justified
    ? {
        flexGrow: aspectRatio,
        flexBasis: `${Math.round(aspectRatio * 155)}px`,
        maxWidth: '340px',
      }
    : undefined;

  return (
    <div
      role="button"
      tabIndex={0}
      data-tour-target={isTourTarget ? 'first-gallery-item' : undefined}
      style={justifiedStyle}
      {...longPressHandlers}
      onClick={() => {
        if (consumeLongPress()) return;
        if (batchMode) onToggleSelect();
        else onOpenViewer();
      }}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          if (batchMode) onToggleSelect();
          else onOpenViewer();
        }
      }}
      className={`group relative overflow-hidden rounded-xl border bg-[var(--nx-surface)] cursor-pointer transition-colors ${
        justified ? 'h-[155px] sm:h-[185px]' : 'aspect-square'
      } ${
        checked
          ? 'border-[var(--nx-primary)] ring-2 ring-[var(--nx-primary)]'
          : 'border-[var(--nx-border)] hover:border-[var(--nx-primary)]'
      }`}
    >
      {/* Thumbnail / Disguised Archive / Retryable Thumb Error / File Attachment Stage */}
      {isDisguisedArchive ? (
        <DisguisedArchiveBox
          item={item}
          showTimeText={showTimeOverlay ? formatTimeHMS(tsMs) : undefined}
        />
      ) : thumb.loading ? (
        <div className="w-full h-full nx-shimmer" />
      ) : isVerifiedMedia && thumb.thumbUrl ? (
        <img
          src={thumb.thumbUrl}
          alt={item.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : isThumbRetryable ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-2.5 text-center bg-[var(--nx-surface-variant)]/55">
          <div className="w-9 h-9 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center mb-1 shrink-0">
            <KindIcon kind={kind} className="w-4.5 h-4.5" />
          </div>
          <div className="text-[10.5px] font-semibold text-[var(--nx-text)] truncate max-w-full px-1">
            {item.name}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              thumb.retry();
            }}
            className="mt-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--nx-primary)] text-white text-[9.5px] font-semibold hover:opacity-90 shadow-xs"
            title={thumb.detectedSignature || 'Gagal memuat thumbnail (timeout/jaringan)'}
          >
            <RefreshCw className="w-2.5 h-2.5" />
            Muat Ulang Thumbnail
          </button>
        </div>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-2.5 text-center bg-[var(--nx-surface-variant)]/55">
          <div className="w-9 h-9 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center mb-1 shrink-0">
            <KindIcon kind={kind} className="w-4.5 h-4.5" />
          </div>
          <div className="text-[10.5px] font-semibold text-[var(--nx-text)] truncate max-w-full px-1">
            {item.name}
          </div>
          <div className="text-[9.5px] text-[var(--nx-muted)] tabular-nums mt-0.5 truncate max-w-full">
            {formatBytes(item.sizeBytes)} · {attachmentKindLabel(kind, isConfirmedNonVideo)}
          </div>
        </div>
      )}

      {/* Frosted Cloud Target / Upload / Failed / Local & Presence Micro-Badges */}
      <CardStatusOverlay item={item} showBadges={showStatusBadges} />

      {/* Top-right: Video Duration (verified video only) + Context Menu */}
      <div className="absolute top-1.5 right-1.5 z-10 flex items-center gap-1">
        {isVerifiedVideo && !isDisguisedArchive && (
          <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/65 backdrop-blur-sm text-white text-[9.5px] font-mono font-semibold tabular-nums">
            <Play className="w-2.5 h-2.5 fill-white" />
            <span>{formatDurationHMS(thumb.durationSec ?? item.durationSec)}</span>
          </div>
        )}
        {!isDisguisedArchive && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenMenu();
            }}
            className="p-1 rounded-md bg-black/45 text-white hover:bg-black/70 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            aria-label="Opsi media"
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Bottom-right: Frosted HH:mm:ss exact timestamp (for non-disguised cards) */}
      {showTimeOverlay && !isDisguisedArchive && (
        <div
          className={`pointer-events-none absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded text-[9.5px] font-mono tabular-nums font-semibold ${
            isVerifiedMedia
              ? 'bg-black/60 backdrop-blur-sm text-white'
              : 'bg-[var(--nx-surface)]/85 text-[var(--nx-text)] border border-[var(--nx-border)]'
          }`}
        >
          {formatTimeHMS(tsMs)}
        </div>
      )}

      {/* Batch Checkbox */}
      {batchMode && (
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 p-1 rounded-full bg-black/45"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect();
          }}
        >
          <input
            type="checkbox"
            checked={checked}
            onChange={() => undefined}
            className="w-5 h-5 accent-[var(--nx-primary)] cursor-pointer"
          />
        </div>
      )}
    </div>
  );
};

export const GalleryPhotosView: React.FC<GalleryPhotosViewProps> = ({
  onOpenMenu,
  onMoveCopy,
  onDelete,
}) => {
  const {
    items,
    archived,
    channels,
    channelIndexes,
    activeChannelKey,
    channelSyncingKey,
    switchChannelIndex,
    galleryScope,
    setGalleryScope,
    galleryMediaTab,
    setGalleryMediaTab,
    otherCloudKind,
    setOtherCloudKind,
    statusFilter,
    setStatusFilter,
    settings,
    updateSettings,
    batchMode,
    setBatchMode,
    selectedIds,
    toggleSelect,
    toggleSelectAllIds,
    openViewer,
    openDestinationSheet,
    loadSampleWorkspace,
    backupItemsNow,
    retryAllFailedUploads,
    albums,
    addItemsToAlbum,
    createAlbum,
    deleteAlbum,
    openPage,
    isActionBusy,
    runGuarded,
    loading,
    nativeAndroid,
    scanDeviceMediaNow,
    registerBackHandler,
    topFilterCollapsed,
  } = useNexora();

  const [renderLimit, setRenderLimit] = useState(24);
  const [albumPickerOpen, setAlbumPickerOpen] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [inlineAlbumTitle, setInlineAlbumTitle] = useState('');
  const [activeAlbumId, setActiveAlbumId] = useState<string | null>(null);
  const [scrubberBubble, setScrubberBubble] = useState<{
    thumbY: number;
    label: string;
    time: string;
  } | null>(null);
  const [capsuleVisible, setCapsuleVisible] = useState(false);

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const scrubberRef = useRef<HTMLDivElement | null>(null);
  const capsuleFadeTimerRef = useRef<number | null>(null);

  const showFloatingCapsule = (thumbY: number, label: string, time: string) => {
    setScrubberBubble({ thumbY, label, time });
    setCapsuleVisible(true);
    if (capsuleFadeTimerRef.current) {
      window.clearTimeout(capsuleFadeTimerRef.current);
    }
    capsuleFadeTimerRef.current = window.setTimeout(() => {
      setCapsuleVisible(false);
    }, 800);
  };

  useEffect(() => {
    return () => {
      if (capsuleFadeTimerRef.current) {
        window.clearTimeout(capsuleFadeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const unregPicker = registerBackHandler('gallery_album_picker', 92, () => {
      if (albumPickerOpen) {
        setAlbumPickerOpen(false);
        return true;
      }
      return false;
    });
    const unregAlbum = registerBackHandler('gallery_active_album', 70, () => {
      if (activeAlbumId !== null) {
        setActiveAlbumId(null);
        return true;
      }
      return false;
    });
    return () => {
      unregPicker();
      unregAlbum();
    };
  }, [registerBackHandler, albumPickerOpen, activeAlbumId]);

  // Source Scope Tabs (Preserves Galeri Lokal & Galeri Cloud & Cloud Lainnya & Semua)
  const scopeTabs: Array<{ id: GalleryScope; label: string }> = [
    { id: 'all', label: 'Semua' },
    { id: 'local', label: 'Galeri Lokal' },
    { id: 'telegram', label: 'Galeri Cloud' },
    { id: 'other_clouds', label: 'Cloud Lainnya' },
  ];

  // Telegram Channel chips (used inside Galeri Cloud scope)
  const telegramChannelChips = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const ch of channels) {
      const k = `tdlib:${ch.chatId}`;
      map.set(k, { key: k, label: ch.title, count: 0 });
    }
    for (const idx of Object.values(channelIndexes)) {
      if (idx.source === 'tdlib') {
        map.set(idx.indexKey, {
          key: idx.indexKey,
          label: idx.title || idx.indexKey,
          count: idx.itemCount,
        });
      }
    }
    for (const item of items) {
      if (item.isFolder || item.inSafeVault || archived.has(item.id)) continue;
      const targets = deriveUploadedTargets(item);
      if (item.source === 'tdlib' || targets.includes('tdlib')) {
        const k = item.source === 'tdlib' ? deriveChannelKey(item) : `tdlib:${item.channelId ?? 0}`;
        const prev = map.get(k);
        if (prev) prev.count += 1;
        else map.set(k, { key: k, label: `Telegram (${k})`, count: 1 });
      }
    }
    return [
      {
        key: 'all',
        label: 'Semua Channel TG',
        count: items.filter(
          (i) =>
            !i.isFolder &&
            !i.inSafeVault &&
            !archived.has(i.id) &&
            (i.source === 'tdlib' || deriveUploadedTargets(i).includes('tdlib'))
        ).length,
      },
      ...Array.from(map.values()),
    ];
  }, [channels, channelIndexes, items, archived]);

  // Filter items by Scope -> Sub-provider
  const scopeBaseItems = useMemo(() => {
    return items.filter((i) => {
      if (i.isFolder || archived.has(i.id) || i.inSafeVault) return false;
      const targets = deriveUploadedTargets(i);
      const presence = derivePresenceState(i);

      if (galleryScope === 'local') {
        return i.source === 'lokal' || Boolean(i.localPath) || presence === 'local_only' || presence === 'both';
      }
      if (galleryScope === 'telegram') {
        const isTg = i.source === 'tdlib' || targets.includes('tdlib') || i.failedTarget === 'tdlib';
        if (!isTg) return false;
        if (activeChannelKey !== 'all' && activeChannelKey.startsWith('tdlib:')) {
          const itemChKey = `tdlib:${i.channelId ?? 0}`;
          return deriveChannelKey(i) === activeChannelKey || itemChKey === activeChannelKey;
        }
        return true;
      }
      if (galleryScope === 'other_clouds') {
        return (
          i.source === otherCloudKind ||
          targets.includes(otherCloudKind) ||
          i.failedTarget === otherCloudKind
        );
      }
      return true;
    });
  }, [items, archived, galleryScope, activeChannelKey, otherCloudKind]);

  // Status Filter Counts
  const statusCounts = useMemo(() => {
    let uploading = 0;
    let failed = 0;
    let localOnly = 0;
    let cloudOnly = 0;
    let both = 0;
    for (const it of scopeBaseItems) {
      if (it.syncStatus === 'uploading') uploading++;
      if (it.syncStatus === 'failed') failed++;
      const p = derivePresenceState(it);
      if (p === 'local_only') localOnly++;
      else if (p === 'cloud_only') cloudOnly++;
      else both++;
    }
    return { uploading, failed, localOnly, cloudOnly, both, total: scopeBaseItems.length };
  }, [scopeBaseItems]);

  // Scope + Status filtered base (includes ALL attached files: photos, videos, audio, docs, archives)
  const statusFilteredBase = useMemo(() => {
    return scopeBaseItems.filter((it) => {
      if (statusFilter === 'all') return true;
      if (statusFilter === 'uploading') return it.syncStatus === 'uploading';
      if (statusFilter === 'failed') return it.syncStatus === 'failed';
      return derivePresenceState(it) === statusFilter;
    });
  }, [scopeBaseItems, statusFilter]);

  // Unified Album Collections (Album Kustom + Folder Perangkat + Koleksi & Channel Cloud)
  const unifiedAlbums = useMemo(() => {
    const channelTitleMap = new Map<string, string>();
    for (const ch of channels) {
      channelTitleMap.set(`tdlib:${ch.chatId}`, ch.title);
    }
    for (const idx of Object.values(channelIndexes)) {
      if (idx.source === 'tdlib' && idx.title) {
        channelTitleMap.set(idx.indexKey, idx.title);
      }
    }

    const pickCover = (list: NxItem[]): NxItem | null => {
      const sorted = [...list].sort(
        (a, b) => (b.takenAtMs ?? b.createdAtMs) - (a.takenAtMs ?? a.createdAtMs)
      );
      return (
        sorted.find((i) => isGalleryPhotoItem(i) || isGalleryVideoItem(i)) ??
        sorted[0] ??
        null
      );
    };

    const customCards: GalleryAlbumCardData[] = albums.map((alb) => {
      const idSet = new Set(alb.itemIds);
      const matched = scopeBaseItems.filter((it) => idSet.has(it.id));
      return {
        id: `custom:${alb.id}`,
        section: 'custom',
        title: alb.name,
        kindLabel: 'Album Kustom',
        items: matched,
        coverItem: pickCover(matched),
        customAlbumId: alb.id,
        uploadFolderHint: alb.name,
      };
    });

    const deviceMap = new Map<string, NxItem[]>();
    for (const it of scopeBaseItems) {
      const presence = derivePresenceState(it);
      if (it.source === 'lokal' || Boolean(it.localPath) || presence === 'local_only' || presence === 'both') {
        const folderName = (it.localFolder || it.folder || 'Kamera').trim() || 'Kamera';
        const arr = deviceMap.get(folderName) ?? [];
        arr.push(it);
        deviceMap.set(folderName, arr);
      }
    }
    const deviceCards: GalleryAlbumCardData[] = Array.from(deviceMap.entries())
      .map(([folderName, list]) => ({
        id: `device:${folderName}`,
        section: 'device' as const,
        title: folderName,
        kindLabel: 'Folder Perangkat',
        items: list,
        coverItem: pickCover(list),
        uploadFolderHint: folderName,
      }))
      .sort((a, b) => b.items.length - a.items.length || a.title.localeCompare(b.title));

    const cloudMap = new Map<string, { title: string; kindLabel: string; items: NxItem[]; folderHint: string }>();
    for (const it of scopeBaseItems) {
      const targets = deriveUploadedTargets(it);
      const hasCloud = it.source !== 'lokal' || targets.length > 0;
      if (!hasCloud) continue;

      if (it.source === 'tdlib' || targets.includes('tdlib')) {
        const chKey = it.source === 'tdlib' ? deriveChannelKey(it) : `tdlib:${it.channelId ?? 0}`;
        const chTitle = channelTitleMap.get(chKey) || (chKey === 'tdlib:0' ? 'Saved Messages' : chKey);
        const key = `cloud:tdlib:${chKey}`;
        const entry = cloudMap.get(key) ?? {
          title: chTitle,
          kindLabel: 'Telegram Cloud',
          items: [],
          folderHint: it.folder || 'Kamera',
        };
        entry.items.push(it);
        cloudMap.set(key, entry);
      }

      for (const cloudSrc of ['gphotos', 'gdrive', 'github'] as const) {
        if (it.source === cloudSrc || targets.includes(cloudSrc)) {
          const topFolder = (it.folder || '').split('/').filter(Boolean)[0] || 'Root';
          const key = `cloud:${cloudSrc}:${topFolder}`;
          const entry = cloudMap.get(key) ?? {
            title: topFolder === 'Root' ? sourceLabel(cloudSrc) : `${sourceLabel(cloudSrc)} / ${topFolder}`,
            kindLabel: sourceLabel(cloudSrc),
            items: [],
            folderHint: topFolder === 'Root' ? '' : topFolder,
          };
          entry.items.push(it);
          cloudMap.set(key, entry);
        }
      }
    }

    const cloudCards: GalleryAlbumCardData[] = Array.from(cloudMap.entries())
      .map(([id, entry]) => ({
        id,
        section: 'cloud' as const,
        title: entry.title,
        kindLabel: entry.kindLabel,
        items: entry.items,
        coverItem: pickCover(entry.items),
        uploadFolderHint: entry.folderHint,
      }))
      .sort((a, b) => b.items.length - a.items.length || a.title.localeCompare(b.title));

    const allCards = [...customCards, ...deviceCards, ...cloudCards];
    return {
      customCards,
      deviceCards,
      cloudCards,
      allCards,
      totalCount: allCards.length,
    };
  }, [albums, channels, channelIndexes, scopeBaseItems]);

  const activeAlbum = useMemo(
    () =>
      activeAlbumId ? unifiedAlbums.allCards.find((a) => a.id === activeAlbumId) ?? null : null,
    [activeAlbumId, unifiedAlbums.allCards]
  );

  // Reset album drill-down if leaving 'albums' tab
  useEffect(() => {
    if (galleryMediaTab !== 'albums' && activeAlbumId !== null) {
      setActiveAlbumId(null);
    }
  }, [galleryMediaTab, activeAlbumId]);

  // Clear stale activeAlbumId when scope changes and the collection disappears
  useEffect(() => {
    if (activeAlbumId && !unifiedAlbums.allCards.some((a) => a.id === activeAlbumId)) {
      setActiveAlbumId(null);
    }
  }, [activeAlbumId, unifiedAlbums.allCards]);

  // Live Counts for Primary Media Tabs
  const tabCounts = useMemo(() => {
    let videos = 0;
    let photos = 0;
    for (const it of statusFilteredBase) {
      if (isGalleryVideoItem(it)) videos++;
      if (isGalleryPhotoItem(it)) photos++;
    }
    return {
      all: statusFilteredBase.length,
      videos,
      photos,
      albums: unifiedAlbums.totalCount,
    };
  }, [statusFilteredBase, unifiedAlbums.totalCount]);

  // Active grid items based on primary tab (or active drilled-down album)
  const sortedMediaItems = useMemo(() => {
    let list: NxItem[];
    if (galleryMediaTab === 'albums') {
      if (!activeAlbum) return [];
      list = activeAlbum.items.filter((it) => {
        if (statusFilter === 'all') return true;
        if (statusFilter === 'uploading') return it.syncStatus === 'uploading';
        if (statusFilter === 'failed') return it.syncStatus === 'failed';
        return derivePresenceState(it) === statusFilter;
      });
    } else if (galleryMediaTab === 'videos') {
      list = statusFilteredBase.filter(isGalleryVideoItem);
    } else if (galleryMediaTab === 'photos') {
      list = statusFilteredBase.filter(isGalleryPhotoItem);
    } else {
      // 'all' tab: Photos + Videos + Documents + PDFs + Audio + ZIPs + .zip.mp4
      list = [...statusFilteredBase];
    }

    list.sort((a, b) => (b.takenAtMs ?? b.createdAtMs) - (a.takenAtMs ?? a.createdAtMs));
    return list;
  }, [galleryMediaTab, activeAlbum, statusFilter, statusFilteredBase]);

  // Kenangan (Memories) carousel items
  const memoryCards = useMemo(() => {
    const media = scopeBaseItems.filter((i) => isGalleryPhotoItem(i));
    if (media.length === 0) return [];
    const titles = [
      { title: 'Setahun Lalu', subtitle: 'Kilas balik momen' },
      { title: 'Perjalanan Baru', subtitle: 'Tersimpan lokal & cloud' },
      { title: 'Momen Favorit', subtitle: 'Sorotan galeri Anda' },
    ];
    return media.slice(0, 3).map((item, idx) => ({
      ...titles[idx],
      item,
    }));
  }, [scopeBaseItems]);

  // Progressive chunked rendering (24 items per frame)
  useEffect(() => {
    setRenderLimit(24);
    if (sortedMediaItems.length <= 24) return;
    let raf = 0;
    const step = () => {
      setRenderLimit((prev) => {
        if (prev >= sortedMediaItems.length) return prev;
        raf = requestAnimationFrame(step);
        return Math.min(sortedMediaItems.length, prev + 24);
      });
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [
    sortedMediaItems.length,
    galleryMediaTab,
    galleryScope,
    otherCloudKind,
    activeChannelKey,
    statusFilter,
    activeAlbumId,
  ]);

  const chunkedItems = useMemo(
    () => sortedMediaItems.slice(0, renderLimit),
    [sortedMediaItems, renderLimit]
  );

  // Day groups with exact HH:mm:ss span
  const dayGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        dayKey: string;
        dayLabel: string;
        minMs: number;
        maxMs: number;
        items: NxItem[];
      }
    >();
    for (const item of chunkedItems) {
      const ts = item.takenAtMs ?? item.createdAtMs;
      const key = formatDayKey(ts);
      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, {
          dayKey: key,
          dayLabel: formatDayGroupLabel(ts),
          minMs: ts,
          maxMs: ts,
          items: [item],
        });
      } else {
        existing.items.push(item);
        if (ts < existing.minMs) existing.minMs = ts;
        if (ts > existing.maxMs) existing.maxMs = ts;
      }
    }
    return Array.from(groups.values());
  }, [chunkedItems]);

  const handleScrub = (clientY: number) => {
    const el = scrubberRef.current;
    if (!el || dayGroups.length === 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    const idx = Math.min(dayGroups.length - 1, Math.floor(ratio * dayGroups.length));
    const grp = dayGroups[idx];
    if (!grp) return;
    showFloatingCapsule(clientY, grp.dayLabel, formatTimeHMS(grp.maxMs));
    const node = sectionRefs.current[grp.dayKey];
    if (node) {
      node.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  };

  useEffect(() => {
    if (dayGroups.length === 0) return;
    const onGalleryScroll = (ev: Event) => {
      const detail = (ev as CustomEvent<{ scrollTop: number; scrollHeight: number; clientHeight: number }>).detail;
      if (!detail || detail.scrollTop < 12) return;
      let activeGrp = dayGroups[0];
      for (const grp of dayGroups) {
        const el = sectionRefs.current[grp.dayKey];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= 185) {
          activeGrp = grp;
        } else {
          break;
        }
      }
      const maxScroll = Math.max(1, detail.scrollHeight - detail.clientHeight);
      const ratio = Math.max(0, Math.min(1, detail.scrollTop / maxScroll));
      const approxThumbY = 120 + ratio * Math.max(80, window.innerHeight - 230);
      showFloatingCapsule(approxThumbY, activeGrp.dayLabel, formatTimeHMS(activeGrp.maxMs));
    };
    window.addEventListener('nexora:gallery-scroll', onGalleryScroll);
    return () => window.removeEventListener('nexora:gallery-scroll', onGalleryScroll);
  }, [dayGroups]);

  const selectedItems = useMemo(
    () => items.filter((i) => selectedIds.has(i.id)),
    [items, selectedIds]
  );

  const squareCols =
    settings.galleryColumns === 2
      ? 'grid-cols-2'
      : settings.galleryColumns === 3
        ? 'grid-cols-3'
        : settings.galleryColumns === 5
          ? 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-5'
          : 'grid-cols-3 lg:grid-cols-4';

  const mediaTabs: Array<{
    id: GalleryMediaTab;
    label: string;
    count: number;
    icon: React.ReactNode;
  }> = [
    { id: 'all', label: 'Semua', count: tabCounts.all, icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'videos', label: 'Video Saja', count: tabCounts.videos, icon: <Film className="w-3.5 h-3.5" /> },
    { id: 'photos', label: 'Foto Saja', count: tabCounts.photos, icon: <ImageIcon className="w-3.5 h-3.5" /> },
    { id: 'albums', label: 'Album', count: tabCounts.albums, icon: <BookMarked className="w-3.5 h-3.5" /> },
  ];

  const statusChips: Array<{ id: StatusFilterMode; label: string; count: number }> = [
    { id: 'all', label: 'Semua Status', count: statusCounts.total },
    { id: 'uploading', label: 'Sedang Upload', count: statusCounts.uploading },
    { id: 'failed', label: 'Gagal Upload', count: statusCounts.failed },
    { id: 'local_only', label: 'Hanya Lokal', count: statusCounts.localOnly },
    { id: 'cloud_only', label: 'Hanya Online', count: statusCounts.cloudOnly },
    { id: 'both', label: 'Lokal + Cloud', count: statusCounts.both },
  ];

  const showingAlbumDirectory = galleryMediaTab === 'albums' && !activeAlbum;
  const hideTopFilterBars =
    !settings.topFilterVisible ||
    (settings.topFilterAutoHide && topFilterCollapsed && !batchMode);

  return (
    <div className={`relative space-y-3 ${settings.bottomNavVisible ? 'pb-24 lg:pb-8' : 'pb-10'}`}>
      {/* Top Filter Bars Container (Controlled by Kustomisasi & Auto-Hide Scroll) */}
      {settings.topFilterVisible && (
        <div
          className={`space-y-3 transition-all duration-150 origin-top ${
            hideTopFilterBars
              ? 'max-h-0 opacity-0 -translate-y-2 overflow-hidden pointer-events-none !mt-0'
              : 'max-h-[340px] opacity-100 translate-y-0'
          }`}
        >
      {/* Primary Horizontal Segmented Media Tabs: Semua | Video Saja | Foto Saja | Album */}
      <div
        role="tablist"
        aria-label="Filter tipe galeri"
        className="flex items-center gap-1.5 p-1 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/70 overflow-x-auto nx-no-scrollbar"
      >
        {mediaTabs.map((mt) => {
          const active = galleryMediaTab === mt.id;
          return (
            <button
              key={mt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setGalleryMediaTab(mt.id);
                if (mt.id !== 'albums') setActiveAlbumId(null);
              }}
              className={`flex-1 min-w-fit min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                active
                  ? 'bg-[var(--nx-primary)] text-white shadow-xs'
                  : 'text-[var(--nx-text)] hover:bg-[var(--nx-surface)]/80'
              }`}
            >
              {mt.icon}
              <span>{mt.label}</span>
              <span
                className={`text-[11px] tabular-nums ${
                  active ? 'text-white/90' : 'text-[var(--nx-muted)]'
                }`}
              >
                ({mt.count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Source Scope Switcher Bar: Semua | Galeri Lokal | Galeri Cloud | Cloud Lainnya */}
      <div className="flex items-center gap-1.5 overflow-x-auto nx-no-scrollbar pb-0.5">
        {scopeTabs.map((st) => {
          const active = galleryScope === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setGalleryScope(st.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-all ${
                active
                  ? 'bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] border-[var(--nx-primary)] shadow-xs'
                  : 'bg-[var(--nx-surface)] text-[var(--nx-text)] border-[var(--nx-border)] hover:bg-[var(--nx-surface-variant)]'
              }`}
            >
              {st.label}
            </button>
          );
        })}
      </div>

      {/* Sub-scope Selector: Telegram Channels OR Other Cloud Brands */}
      {galleryScope === 'telegram' && (
        <div className="flex items-center gap-1.5 overflow-x-auto nx-no-scrollbar pb-0.5">
          {telegramChannelChips.map((ch) => {
            const active = activeChannelKey === ch.key;
            const syncing = channelSyncingKey === ch.key;
            return (
              <button
                key={ch.key}
                type="button"
                onClick={() => switchChannelIndex(ch.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] border-[var(--nx-primary)]'
                    : 'bg-[var(--nx-surface)] text-[var(--nx-muted)] border-[var(--nx-border)] hover:text-[var(--nx-text)]'
                }`}
              >
                {syncing && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>{ch.label}</span>
                <span className="text-[10px] opacity-80 tabular-nums">({ch.count})</span>
              </button>
            );
          })}
        </div>
      )}

      {galleryScope === 'other_clouds' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto nx-no-scrollbar">
            {(
              [
                ['gphotos', 'Google Photos', <GooglePhotosLogoSvg key="gp" className="w-3.5 h-3.5" />],
                ['gdrive', 'Google Drive', <GoogleDriveLogoSvg key="gd" className="w-3.5 h-3.5" />],
                ['github', 'GitHub Repo', <GitHubLogoSvg key="gh" className="w-3.5 h-3.5" />],
              ] as Array<[OtherCloudKind, string, React.ReactNode]>
            ).map(([k, label, icon]) => {
              const active = otherCloudKind === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setOtherCloudKind(k)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                    active
                      ? 'bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] border-[var(--nx-primary)]'
                      : 'bg-[var(--nx-surface)] text-[var(--nx-text)] border-[var(--nx-border)] hover:bg-[var(--nx-surface-variant)]'
                  }`}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => openPage(otherCloudKind === 'github' ? 'multicloud' : 'google')}
            className="text-[11px] font-semibold text-[var(--nx-primary)] hover:underline whitespace-nowrap shrink-0"
          >
            Kelola Akun {sourceLabel(otherCloudKind)}
          </button>
        </div>
      )}

      {/* Status Filter Bar (shown on media grids and album drill-down) */}
      {!showingAlbumDirectory && (
        <div className="flex items-center gap-1.5 overflow-x-auto nx-no-scrollbar pb-0.5">
          {statusChips.map((chip) => {
            const active = statusFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStatusFilter(chip.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'bg-[var(--nx-text)] text-[var(--nx-surface)] border-[var(--nx-text)]'
                    : 'bg-[var(--nx-surface)] text-[var(--nx-muted)] border-[var(--nx-border)] hover:text-[var(--nx-text)]'
                }`}
              >
                <span>{chip.label}</span>
                {(chip.count > 0 || chip.id === 'all') && (
                  <span className="opacity-75 tabular-nums">({chip.count})</span>
                )}
              </button>
            );
          })}

          {statusCounts.failed > 0 && (
            <button
              type="button"
              onClick={() => void retryAllFailedUploads()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold whitespace-nowrap shrink-0 hover:bg-rose-500"
            >
              <RotateCcw className="w-3 h-3" /> Ulangi Semua ({statusCounts.failed})
            </button>
          )}
        </div>
      )}
        </div>
      )}

      {/* Album Drill-Down Header Bar */}
      {galleryMediaTab === 'albums' && activeAlbum && (
        <div className="p-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setActiveAlbumId(null)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/60 text-xs font-semibold text-[var(--nx-text)] hover:border-[var(--nx-primary)] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Semua Album
            </button>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[var(--nx-text)] truncate">
                {activeAlbum.title}
              </div>
              <div className="text-[11px] text-[var(--nx-muted)] tabular-nums truncate">
                {activeAlbum.kindLabel} · {sortedMediaItems.length} item
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              openDestinationSheet('upload', [], activeAlbum.uploadFolderHint || activeAlbum.title)
            }
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <UploadCloud className="w-3.5 h-3.5" /> Unggah ke Sini
          </button>
        </div>
      )}

      {/* Kenangan (Memories) Carousel on Semua / Foto Saja when in Local or All scope */}
      {!showingAlbumDirectory &&
        !activeAlbum &&
        (galleryMediaTab === 'all' || galleryMediaTab === 'photos') &&
        (galleryScope === 'local' || galleryScope === 'all') &&
        memoryCards.length > 0 &&
        statusFilter === 'all' && (
          <section className="space-y-2 pt-1">
            <h2 className="text-[15px] font-extrabold tracking-tight text-[var(--nx-text)] px-0.5">
              Kenangan
            </h2>
            <div className="flex items-center gap-2.5 overflow-x-auto nx-no-scrollbar pb-1">
              {memoryCards.map((m) => (
                <MemoryCard
                  key={getUniqueMediaKey(m.item)}
                  title={m.title}
                  subtitle={m.subtitle}
                  item={m.item}
                  onOpen={() => openViewer(m.item)}
                />
              ))}
            </div>
          </section>
        )}

      {/* Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="text-xs text-[var(--nx-muted)] tabular-nums">
          {showingAlbumDirectory ? (
            <span className="font-bold text-[var(--nx-text)]">
              {unifiedAlbums.totalCount} album & koleksi
            </span>
          ) : (
            <span className="font-bold text-[var(--nx-text)]">{sortedMediaItems.length} item</span>
          )}
          {galleryScope === 'telegram' && (
            <span className="ml-1.5 font-mono text-[11px]">({activeChannelKey})</span>
          )}
          {channelSyncingKey && (
            <span className="ml-2 inline-flex items-center gap-1 text-[var(--nx-primary)] font-semibold">
              <Loader2 className="w-3 h-3 animate-spin" /> Sync delta...
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {!showingAlbumDirectory && (
            <>
              <button
                type="button"
                onClick={() => updateSettings({ justifiedGrid: !settings.justifiedGrid })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[11.5px] font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] whitespace-nowrap shrink-0"
              >
                {settings.justifiedGrid ? (
                  <>
                    <Rows3 className="w-3.5 h-3.5" /> Justified
                  </>
                ) : (
                  <>
                    <LayoutGrid className="w-3.5 h-3.5" /> Grid {settings.galleryColumns}x
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setBatchMode(!batchMode)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium whitespace-nowrap shrink-0 ${
                  batchMode
                    ? 'bg-[var(--nx-primary-container)] border-[var(--nx-primary)] text-[var(--nx-on-primary-container)]'
                    : 'bg-[var(--nx-surface)] border-[var(--nx-border)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                {batchMode ? 'Tutup Pilih' : 'Pilih'}
              </button>
            </>
          )}

          {nativeAndroid && (
            <button
              type="button"
              disabled={isActionBusy('scan_device')}
              onClick={() => void runGuarded('scan_device', () => scanDeviceMediaNow(true))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[11.5px] font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Smartphone
                className={`w-3.5 h-3.5 ${isActionBusy('scan_device') ? 'animate-pulse text-[var(--nx-primary)]' : ''}`}
              />
              {isActionBusy('scan_device') ? 'Memindai...' : 'Pindai Galeri HP'}
            </button>
          )}

          <button
            type="button"
            disabled={isActionBusy('delta_refresh')}
            onClick={() =>
              void runGuarded('delta_refresh', async () => {
                switchChannelIndex(activeChannelKey);
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[11.5px] font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isActionBusy('delta_refresh') ? 'animate-spin' : ''}`}
            />
            Sync
          </button>
        </div>
      </div>

      {/* Multi-Select Batch Action Strip */}
      {batchMode && !showingAlbumDirectory && (
        <div className="p-3 rounded-2xl bg-[var(--nx-primary)] text-white flex flex-wrap items-center justify-between gap-2 shadow-sm">
          <div className="flex flex-col">
            <span className="text-xs font-bold tabular-nums">{selectedItems.length} item dipilih</span>
            <span className="text-[10.5px] text-white/80">Tekan lama item untuk pratinjau</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => toggleSelectAllIds(sortedMediaItems.map((i) => i.id))}
              className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Pilih Semua
            </button>
            <button
              type="button"
              disabled={selectedItems.length === 0 || isActionBusy('backup_now')}
              onClick={() => {
                if (settings.confirmUploadDestination) {
                  openDestinationSheet('backup', selectedItems);
                } else {
                  void runGuarded('backup_now', () => backupItemsNow(selectedItems));
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[var(--nx-primary)] text-xs font-bold disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isActionBusy('backup_now') ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Cloud className="w-3.5 h-3.5" />
              )}
              Cadangkan
            </button>
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={() => setAlbumPickerOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <FolderPlus className="w-3.5 h-3.5" /> Album
            </button>
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={() => onMoveCopy(selectedItems, false)}
              className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              Pindah
            </button>
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={() => onDelete(selectedItems)}
              className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              Hapus
            </button>
            <button
              type="button"
              onClick={() => setBatchMode(false)}
              className="p-1 rounded-lg bg-white/20 hover:bg-white/30"
              aria-label="Tutup batch"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Stage: Unified Album Directory OR Skeleton / Empty / Media Timeline */}
      {showingAlbumDirectory ? (
        <div className="space-y-6">
          {/* Quick Inline Custom Album Creation */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!inlineAlbumTitle.trim()) return;
              createAlbum(inlineAlbumTitle, '');
              setInlineAlbumTitle('');
            }}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
          >
            <input
              type="text"
              value={inlineAlbumTitle}
              onChange={(e) => setInlineAlbumTitle(e.target.value)}
              placeholder="Buat album kustom baru (mis. Liburan, Proyek Video, Arsip)..."
              className="flex-1 min-w-[200px] min-h-[40px] px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/40 text-xs text-[var(--nx-text)]"
            />
            <button
              type="submit"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" /> Buat Album
            </button>
          </form>

          {unifiedAlbums.totalCount === 0 ? (
            <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-8 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center">
                <BookMarked className="w-6 h-6" />
              </div>
              <h2 className="text-sm font-bold text-[var(--nx-text)]">
                Belum ada album atau folder pada cakupan ini
              </h2>
              <p className="text-xs text-[var(--nx-muted)] max-w-md mx-auto">
                Buat album kustom di atas, pindai folder perangkat HP Anda, atau beralih ke cakupan Semua / Galeri Cloud.
              </p>
            </div>
          ) : (
            <>
              {unifiedAlbums.customCards.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <h2 className="text-xs sm:text-[13px] font-bold text-[var(--nx-text)]">
                      Album Kustom
                    </h2>
                    <span className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                      {unifiedAlbums.customCards.length} album
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {unifiedAlbums.customCards.map((alb) => (
                      <AlbumCollectionCard
                        key={alb.id}
                        album={alb}
                        showThumbs={settings.showThumbs}
                        onOpen={() => setActiveAlbumId(alb.id)}
                        onDeleteCustom={
                          alb.customAlbumId
                            ? () => deleteAlbum(alb.customAlbumId!)
                            : undefined
                        }
                      />
                    ))}
                  </div>
                </section>
              )}

              {unifiedAlbums.deviceCards.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <h2 className="text-xs sm:text-[13px] font-bold text-[var(--nx-text)]">
                      Folder Perangkat
                    </h2>
                    <span className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                      {unifiedAlbums.deviceCards.length} folder
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {unifiedAlbums.deviceCards.map((alb) => (
                      <AlbumCollectionCard
                        key={alb.id}
                        album={alb}
                        showThumbs={settings.showThumbs}
                        onOpen={() => setActiveAlbumId(alb.id)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {unifiedAlbums.cloudCards.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <h2 className="text-xs sm:text-[13px] font-bold text-[var(--nx-text)]">
                      Koleksi & Channel Cloud
                    </h2>
                    <span className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                      {unifiedAlbums.cloudCards.length} koleksi
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {unifiedAlbums.cloudCards.map((alb) => (
                      <AlbumCollectionCard
                        key={alb.id}
                        album={alb}
                        showThumbs={settings.showThumbs}
                        onOpen={() => setActiveAlbumId(alb.id)}
                      />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      ) : loading && sortedMediaItems.length === 0 ? (
        <div className="grid grid-cols-3 lg:grid-cols-4 gap-2">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div key={idx} className="aspect-square rounded-xl nx-shimmer border border-[var(--nx-border)]" />
          ))}
        </div>
      ) : sortedMediaItems.length === 0 ? (
        <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-8 sm:p-10 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center">
            <Sparkles className="w-6 h-6" />
          </div>
          <h2 className="text-sm font-bold text-[var(--nx-text)]">
            Belum ada item di tab{' '}
            {galleryMediaTab === 'videos'
              ? 'Video Saja'
              : galleryMediaTab === 'photos'
                ? 'Foto Saja'
                : activeAlbum
                  ? activeAlbum.title
                  : 'Semua'}
          </h2>
          <p className="text-xs text-[var(--nx-muted)] max-w-md mx-auto">
            Unggah foto, video, dokumen, audio, atau arsip (termasuk .zip.mp4) ke destinasi cloud
            pilihan Anda, atau pindai media perangkat HP.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => openDestinationSheet('upload')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold hover:opacity-90"
            >
              <UploadCloud className="w-4 h-4" /> Pilih Destinasi Upload
            </button>
            {nativeAndroid && (
              <button
                type="button"
                disabled={isActionBusy('scan_device')}
                onClick={() => void runGuarded('scan_device', () => scanDeviceMediaNow(true))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--nx-primary)] text-xs font-semibold text-[var(--nx-primary)] hover:bg-[var(--nx-primary-container)]/40 disabled:opacity-50"
              >
                <Smartphone className="w-4 h-4" />
                {isActionBusy('scan_device') ? 'Memindai MediaStore...' : 'Pindai Galeri HP'}
              </button>
            )}
            <button
              type="button"
              disabled={isActionBusy('load_sample')}
              onClick={() => void runGuarded('load_sample', loadSampleWorkspace)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] disabled:opacity-50"
            >
              {isActionBusy('load_sample') ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              Muat Galeri & Uji Multi-Cloud
            </button>
          </div>
        </div>
      ) : (
        <div className="relative pr-4 sm:pr-6 space-y-5">
          {dayGroups.map((group, groupIdx) => (
            <section
              key={group.dayKey}
              ref={(el) => {
                sectionRefs.current[group.dayKey] = el;
              }}
              className="space-y-2 scroll-mt-16"
            >
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2 className="text-xs sm:text-[13px] font-bold text-[var(--nx-text)] tabular-nums">
                  {group.dayLabel}{' '}
                  <span className="font-normal text-[var(--nx-muted)]">
                    · {formatTimeHMS(group.minMs)} – {formatTimeHMS(group.maxMs)}
                  </span>
                </h2>
                <span className="text-[11px] text-[var(--nx-muted)] tabular-nums shrink-0">
                  {group.items.length} item
                </span>
              </div>

              <div
                className={
                  settings.justifiedGrid
                    ? 'flex flex-wrap gap-2'
                    : `grid ${squareCols} gap-2`
                }
              >
                {group.items.map((item, itemIdx) => (
                  <PhotoTile
                    key={getUniqueMediaKey(item)}
                    item={item}
                    justified={settings.justifiedGrid}
                    showThumbs={settings.showThumbs}
                    showTimeOverlay={settings.showTimeOverlay}
                    showStatusBadges={settings.showCardStatusBadges}
                    batchMode={batchMode}
                    checked={selectedIds.has(item.id)}
                    isTourTarget={groupIdx === 0 && itemIdx === 0}
                    onToggleSelect={() => toggleSelect(item.id)}
                    onOpenViewer={() => openViewer(item)}
                    onOpenMenu={() => onOpenMenu(item)}
                  />
                ))}
              </div>
            </section>
          ))}

          {renderLimit < sortedMediaItems.length && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setRenderLimit((n) => n + 24)}
                className="px-4 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-semibold text-[var(--nx-primary)]"
              >
                Muat Lebih Banyak ({sortedMediaItems.length - renderLimit} tersisa)
              </button>
            </div>
          )}

          {/* Right-Edge Precision Second Timeline Scrubber */}
          {dayGroups.length > 0 && (
            <div
              ref={scrubberRef}
              onMouseMove={(e) => {
                if (e.buttons === 1) handleScrub(e.clientY);
              }}
              onMouseDown={(e) => handleScrub(e.clientY)}
              onTouchStart={(e) => {
                if (e.touches[0]) handleScrub(e.touches[0].clientY);
              }}
              onTouchMove={(e) => {
                if (e.touches[0]) handleScrub(e.touches[0].clientY);
              }}
              className="fixed right-1 sm:right-2.5 top-36 bottom-12 w-4 z-20 flex flex-col justify-between items-center py-2 cursor-ns-resize select-none"
              title="Geser untuk melompat ke tanggal & detik"
            >
              <div className="w-1 h-full rounded-full bg-[var(--nx-border)] relative">
                {dayGroups.slice(0, 12).map((g, i) => (
                  <span
                    key={g.dayKey}
                    style={{
                      top: `${Math.round((i / Math.max(1, Math.min(12, dayGroups.length) - 1)) * 100)}%`,
                    }}
                    className="absolute left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[var(--nx-primary)]/60"
                  />
                ))}
              </div>
            </div>
          )}

          {/* Centered Floating Timeline Date Capsule (z-[60], clamp below status bar, 800ms fade-out) */}
          {scrubberBubble && (
            <div
              style={
                {
                  '--thumb-y': `${Math.round(scrubberBubble.thumbY)}px`,
                  top: 'clamp(115px, var(--thumb-y), calc(100vh - 100px))',
                  left: '50%',
                  transform: 'translateX(-50%)',
                } as React.CSSProperties
              }
              className={`fixed z-[60] px-4 py-2 rounded-2xl bg-[var(--nx-primary)] text-white text-xs font-bold shadow-xl border border-white/15 whitespace-nowrap pointer-events-none tabular-nums transition-opacity duration-300 ${
                capsuleVisible ? 'opacity-100' : 'opacity-0'
              }`}
            >
              {scrubberBubble.label} · {scrubberBubble.time}
            </div>
          )}
        </div>
      )}

      {/* Add to Album Mini Dialog */}
      {albumPickerOpen && (
        <div
          className="fixed inset-0 z-[98] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setAlbumPickerOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[var(--nx-surface)] border border-[var(--nx-border)] p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--nx-text)]">
                Tambahkan {selectedItems.length} Item ke Album
              </h3>
              <button
                type="button"
                onClick={() => setAlbumPickerOpen(false)}
                className="p-1 text-[var(--nx-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {albums.map((alb) => (
                <button
                  key={alb.id}
                  type="button"
                  onClick={() => {
                    addItemsToAlbum(alb.id, selectedItems);
                    setAlbumPickerOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nx-border)] text-left text-xs font-semibold hover:bg-[var(--nx-surface-variant)] flex justify-between"
                >
                  <span>{alb.name}</span>
                  <span className="text-[var(--nx-muted)] tabular-nums">{alb.itemIds.length}</span>
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newAlbumName.trim()) return;
                const created = createAlbum(newAlbumName, '');
                addItemsToAlbum(created.id, selectedItems);
                setNewAlbumName('');
                setAlbumPickerOpen(false);
              }}
              className="flex gap-2 pt-2 border-t border-[var(--nx-border)]"
            >
              <input
                type="text"
                value={newAlbumName}
                onChange={(e) => setNewAlbumName(e.target.value)}
                placeholder="Nama album baru..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold"
              >
                Buat
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
