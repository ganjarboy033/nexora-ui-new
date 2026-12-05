import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Cloud,
  FolderPlus,
  LayoutGrid,
  Loader2,
  MoreVertical,
  Play,
  RefreshCw,
  RotateCcw,
  Rows3,
  Smartphone,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { deriveChannelKey, useNexora } from '../state/NexoraContext';
import {
  GalleryScope,
  NxItem,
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

interface GalleryPhotosViewProps {
  onOpenMenu: (item: NxItem) => void;
  onMoveCopy: (targets: NxItem[], copy: boolean) => void;
  onDelete: (targets: NxItem[]) => void;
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

const PhotoTile: React.FC<{
  item: NxItem;
  justified: boolean;
  showThumbs: boolean;
  showTimeOverlay: boolean;
  showStatusBadges: boolean;
  batchMode: boolean;
  checked: boolean;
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
  onToggleSelect,
  onOpenViewer,
  onOpenMenu,
}) => {
  const { updateItemMediaMeta } = useNexora();
  const thumb = useValidatedThumbnail(item, showThumbs, updateItemMediaMeta);
  const kind = inferKind(item.mime, item.name);
  const tsMs = item.takenAtMs ?? item.createdAtMs;
  const isVerifiedMedia =
    thumb.mediaStatus === 'verified_photo' || thumb.mediaStatus === 'verified_video';
  const isVerifiedVideo =
    thumb.mediaStatus === 'verified_video' ||
    (thumb.mediaStatus === 'thumb_error' && kind === 'video');
  const isDisguisedArchive = thumb.mediaStatus === 'disguised_archive';
  const isConfirmedNonVideo =
    isDisguisedArchive || thumb.mediaStatus === 'non_media';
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
      style={justifiedStyle}
      onClick={() => (batchMode ? onToggleSelect() : onOpenViewer())}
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
      {/* Thumbnail / Disguised Archive / Retryable Thumb Error Stage */}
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
            {formatBytes(item.sizeBytes)} ·{' '}
            {kind === 'video' ? 'Bukan Video (Arsip/Corrupt)' : 'Non-Media'}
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
    selectAllVisible,
    openViewer,
    openDestinationSheet,
    loadSampleWorkspace,
    backupItemsNow,
    retryAllFailedUploads,
    albums,
    addItemsToAlbum,
    createAlbum,
    openPage,
    isActionBusy,
    runGuarded,
    loading,
    nativeAndroid,
    scanDeviceMediaNow,
  } = useNexora();

  const [renderLimit, setRenderLimit] = useState(24);
  const [albumPickerOpen, setAlbumPickerOpen] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [scrubberBubble, setScrubberBubble] = useState<{
    topPct: number;
    label: string;
    time: string;
  } | null>(null);

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const scrubberRef = useRef<HTMLDivElement | null>(null);

  // Scope Switcher Tabs (single-line pill bar matching mockup)
  const scopeTabs: Array<{ id: GalleryScope; label: string }> = [
    { id: 'local', label: 'Galeri Lokal' },
    { id: 'telegram', label: 'Galeri Cloud' },
    { id: 'other_clouds', label: 'Cloud Lainnya' },
    { id: 'all', label: 'Semua' },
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
      if (item.isFolder || item.inSafeVault) continue;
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

  // Filter items by Scope -> Sub-provider -> Status Filter -> Sort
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

  const sortedPhotos = useMemo(() => {
    const list = scopeBaseItems.filter((it) => {
      if (statusFilter === 'all') return true;
      if (statusFilter === 'uploading') return it.syncStatus === 'uploading';
      if (statusFilter === 'failed') return it.syncStatus === 'failed';
      return derivePresenceState(it) === statusFilter;
    });
    list.sort((a, b) => (b.takenAtMs ?? b.createdAtMs) - (a.takenAtMs ?? a.createdAtMs));
    return list;
  }, [scopeBaseItems, statusFilter]);

  // Kenangan (Memories) carousel items for Galeri Lokal
  const memoryCards = useMemo(() => {
    const media = scopeBaseItems.filter(
      (i) =>
        i.mediaStatus === 'verified_photo' ||
        (inferKind(i.mime, i.name) === 'photo' && !i.name.toLowerCase().endsWith('.zip.mp4'))
    );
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
    if (sortedPhotos.length <= 24) return;
    let raf = 0;
    const step = () => {
      setRenderLimit((prev) => {
        if (prev >= sortedPhotos.length) return prev;
        raf = requestAnimationFrame(step);
        return Math.min(sortedPhotos.length, prev + 24);
      });
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [sortedPhotos.length, galleryScope, otherCloudKind, activeChannelKey, statusFilter]);

  const chunkedItems = useMemo(
    () => sortedPhotos.slice(0, renderLimit),
    [sortedPhotos, renderLimit]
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
    setScrubberBubble({
      topPct: ratio * 100,
      label: grp.dayLabel,
      time: formatTimeHMS(grp.maxMs),
    });
    const node = sectionRefs.current[grp.dayKey];
    if (node) {
      node.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  };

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

  const statusChips: Array<{ id: StatusFilterMode; label: string; count: number }> = [
    { id: 'all', label: 'Semua Status', count: statusCounts.total },
    { id: 'uploading', label: 'Sedang Upload', count: statusCounts.uploading },
    { id: 'failed', label: 'Gagal Upload', count: statusCounts.failed },
    { id: 'local_only', label: 'Hanya Lokal', count: statusCounts.localOnly },
    { id: 'cloud_only', label: 'Hanya Online', count: statusCounts.cloudOnly },
    { id: 'both', label: 'Lokal + Cloud', count: statusCounts.both },
  ];

  return (
    <div className="relative pb-24 lg:pb-8 space-y-3">
      {/* Scope Switcher Bar (Single-Line Horizontal Pill Bar) */}
      <div className="flex items-center gap-1.5 overflow-x-auto nx-no-scrollbar pb-0.5">
        {scopeTabs.map((st) => {
          const active = galleryScope === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setGalleryScope(st.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border transition-all ${
                active
                  ? 'bg-[var(--nx-primary)] text-white border-[var(--nx-primary)] shadow-xs'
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
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11.5px] font-semibold whitespace-nowrap shrink-0 border transition-colors ${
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
            className="text-[11px] font-semibold text-[var(--nx-primary)] hover:underline whitespace-nowrap"
          >
            Kelola Akun {sourceLabel(otherCloudKind)}
          </button>
        </div>
      )}

      {/* Status Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto nx-no-scrollbar pb-0.5">
        {statusChips.map((chip) => {
          const active = statusFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStatusFilter(chip.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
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
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold whitespace-nowrap shrink-0 hover:bg-rose-500"
          >
            <RotateCcw className="w-3 h-3" /> Ulangi Semua ({statusCounts.failed})
          </button>
        )}
      </div>

      {/* Kenangan (Memories) Carousel for Galeri Lokal */}
      {galleryScope === 'local' && memoryCards.length > 0 && statusFilter === 'all' && (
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
          <span className="font-bold text-[var(--nx-text)]">{sortedPhotos.length} item</span>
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
          <button
            type="button"
            onClick={() => updateSettings({ justifiedGrid: !settings.justifiedGrid })}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[11.5px] font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] whitespace-nowrap"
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
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium whitespace-nowrap ${
              batchMode
                ? 'bg-[var(--nx-primary-container)] border-[var(--nx-primary)] text-[var(--nx-on-primary-container)]'
                : 'bg-[var(--nx-surface)] border-[var(--nx-border)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            {batchMode ? 'Tutup Pilih' : 'Pilih'}
          </button>

          {nativeAndroid && (
            <button
              type="button"
              disabled={isActionBusy('scan_device')}
              onClick={() => void runGuarded('scan_device', () => scanDeviceMediaNow(true))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[11.5px] font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] disabled:opacity-50 whitespace-nowrap"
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
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[11.5px] font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isActionBusy('delta_refresh') ? 'animate-spin' : ''}`}
            />
            Sync
          </button>
        </div>
      </div>

      {/* Multi-Select Batch Action Strip */}
      {batchMode && (
        <div className="p-3 rounded-2xl bg-[var(--nx-primary)] text-white flex flex-wrap items-center justify-between gap-2 shadow-sm">
          <span className="text-xs font-bold tabular-nums">{selectedItems.length} item dipilih</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => selectAllVisible(true)}
              className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-semibold whitespace-nowrap"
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
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[var(--nx-primary)] text-xs font-bold disabled:opacity-50 whitespace-nowrap"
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
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" /> Album
            </button>
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={() => onMoveCopy(selectedItems, false)}
              className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
            >
              Pindah
            </button>
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={() => onDelete(selectedItems)}
              className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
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

      {/* Main Content Stage: Skeleton -> Empty -> Timeline Day Groups */}
      {loading && sortedPhotos.length === 0 ? (
        <div className="grid grid-cols-3 lg:grid-cols-4 gap-2">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div key={idx} className="aspect-square rounded-xl nx-shimmer border border-[var(--nx-border)]" />
          ))}
        </div>
      ) : sortedPhotos.length === 0 ? (
        <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-8 sm:p-10 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center">
            <Sparkles className="w-6 h-6" />
          </div>
          <h2 className="text-sm font-bold text-[var(--nx-text)]">
            Belum ada item di tampilan ini
          </h2>
          <p className="text-xs text-[var(--nx-muted)] max-w-md mx-auto">
            Unggah foto, video, atau arsip (termasuk .zip.mp4) ke destinasi cloud pilihan Anda,
            atau muat galeri sampel multi-cloud untuk menguji status & indikator.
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
          {dayGroups.map((group) => (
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
                    • {formatTimeHMS(group.minMs)} – {formatTimeHMS(group.maxMs)}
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
                {group.items.map((item) => (
                  <PhotoTile
                    key={getUniqueMediaKey(item)}
                    item={item}
                    justified={settings.justifiedGrid}
                    showThumbs={settings.showThumbs}
                    showTimeOverlay={settings.showTimeOverlay}
                    showStatusBadges={settings.showCardStatusBadges}
                    batchMode={batchMode}
                    checked={selectedIds.has(item.id)}
                    onToggleSelect={() => toggleSelect(item.id)}
                    onOpenViewer={() => openViewer(item)}
                    onOpenMenu={() => onOpenMenu(item)}
                  />
                ))}
              </div>
            </section>
          ))}

          {renderLimit < sortedPhotos.length && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setRenderLimit((n) => n + 24)}
                className="px-4 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-semibold text-[var(--nx-primary)]"
              >
                Muat Lebih Banyak ({sortedPhotos.length - renderLimit} tersisa)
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
              onMouseLeave={() => setScrubberBubble(null)}
              onMouseUp={() => setScrubberBubble(null)}
              onTouchStart={(e) => {
                if (e.touches[0]) handleScrub(e.touches[0].clientY);
              }}
              onTouchMove={(e) => {
                if (e.touches[0]) handleScrub(e.touches[0].clientY);
              }}
              onTouchEnd={() => setScrubberBubble(null)}
              className="fixed right-1 sm:right-2.5 top-36 bottom-28 w-4 z-20 flex flex-col justify-between items-center py-2 cursor-ns-resize select-none"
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

              {scrubberBubble && (
                <div
                  style={{ top: `${scrubberBubble.topPct}%` }}
                  className="fixed right-8 -translate-y-1/2 px-3 py-1.5 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-bold shadow-lg whitespace-nowrap pointer-events-none tabular-nums"
                >
                  {scrubberBubble.label} • {scrubberBubble.time}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add to Album Mini Dialog */}
      {albumPickerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 flex items-center justify-center p-4"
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
