import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Filter,
  Play,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { deriveChannelKey, useNexora } from '../state/NexoraContext';
import { NxItem } from '../types/nexora';
import {
  derivePresenceState,
  formatBytes,
  formatDateTime,
  formatDurationHMS,
  formatTimeHMS,
  getUniqueMediaKey,
  inferKind,
  sourceLabel,
} from '../utils/theme';
import { useLongPressPreview } from '../utils/useLongPressPreview';
import { CardStatusOverlay, DisguisedArchiveBox } from './BrandLogos';
import { KindIcon, useValidatedThumbnail } from './FileIcon';

type MediaTypeFilter =
  | 'all'
  | 'has_thumb'
  | 'no_thumb'
  | 'disguised'
  | 'verified_photo'
  | 'verified_video';

const SearchResultCard: React.FC<{
  item: NxItem;
  showThumbs: boolean;
  showBadges: boolean;
  showTimeOverlay: boolean;
  onOpen: () => void;
}> = ({ item, showThumbs, showBadges, showTimeOverlay, onOpen }) => {
  const { updateItemMediaMeta } = useNexora();
  const thumb = useValidatedThumbnail(item, showThumbs, updateItemMediaMeta);
  const { handlers: longPressHandlers, consumeLongPress } = useLongPressPreview(onOpen);
  const kind = inferKind(item.mime, item.name);
  const ts = item.takenAtMs ?? item.createdAtMs;
  const isMedia =
    thumb.mediaStatus === 'verified_photo' || thumb.mediaStatus === 'verified_video';
  const isDisguised = thumb.mediaStatus === 'disguised_archive';
  const isConfirmedNonVideo = isDisguised || thumb.mediaStatus === 'non_media';
  const isThumbRetryable =
    !isConfirmedNonVideo &&
    (thumb.mediaStatus === 'thumb_error' ||
      ((thumb.mediaStatus === 'verified_video' ||
        thumb.mediaStatus === 'verified_photo' ||
        thumb.mediaStatus === 'pending') &&
        (kind === 'video' || kind === 'photo')));

  return (
    <div
      {...longPressHandlers}
      onClick={() => {
        if (consumeLongPress()) return;
        onOpen();
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group text-left rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] overflow-hidden hover:border-[var(--nx-primary)] transition-colors flex flex-col cursor-pointer"
    >
      <div className="relative aspect-[4/3] w-full bg-[var(--nx-surface-variant)]/45 overflow-hidden">
        {isDisguised ? (
          <DisguisedArchiveBox
            item={item}
            showTimeText={showTimeOverlay ? formatTimeHMS(ts) : undefined}
          />
        ) : thumb.loading ? (
          <div className="w-full h-full nx-shimmer" />
        ) : isMedia && thumb.thumbUrl ? (
          <img
            src={thumb.thumbUrl}
            alt={item.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : isThumbRetryable ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center">
            <div className="w-9 h-9 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center mb-1">
              <KindIcon kind={kind} className="w-4 h-4" />
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                thumb.retry();
              }}
              className="mt-1 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--nx-primary)] text-white text-[10px] font-semibold hover:opacity-90"
            >
              <RefreshCw className="w-3 h-3" />
              Muat Ulang Thumbnail
            </button>
          </div>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center">
            <div className="w-9 h-9 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center mb-1">
              <KindIcon kind={kind} className="w-4 h-4" />
            </div>
            <span className="text-[10px] font-medium text-[var(--nx-muted)]">
              {kind === 'video' ? 'Bukan Video (Arsip/Corrupt)' : 'Non-Media / Arsip'}
            </span>
          </div>
        )}

        <CardStatusOverlay item={item} showBadges={showBadges} />

        {(thumb.mediaStatus === 'verified_video' || (thumb.mediaStatus === 'thumb_error' && kind === 'video')) && !isDisguised && (
          <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-mono tabular-nums">
            <Play className="w-2.5 h-2.5 fill-white" />
            {formatDurationHMS(thumb.durationSec ?? item.durationSec)}
          </span>
        )}
      </div>

      <div className="p-2.5 space-y-1 flex-1 w-full">
        <div className="text-xs font-semibold text-[var(--nx-text)] truncate">{item.name}</div>
        <div className="text-[11px] text-[var(--nx-muted)] tabular-nums truncate">
          {sourceLabel(item.source)} · {formatBytes(item.sizeBytes)}
        </div>
        <div className="text-[10px] font-mono text-[var(--nx-muted)] tabular-nums">
          {formatDateTime(ts)}
        </div>
      </div>
    </div>
  );
};

export const SearchView: React.FC = () => {
  const { items, channelIndexes, settings, openViewer } = useNexora();
  const [rawQuery, setRawQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState<MediaTypeFilter>('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [backupFilter, setBackupFilter] = useState<
    'all' | 'backed_up' | 'local_only' | 'uploading' | 'failed' | 'cloud_only' | 'both'
  >('all');
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('00:00:00');
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('23:59:59');
  const [limit, setLimit] = useState(25);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(rawQuery.trim().toLowerCase()), 180);
    return () => window.clearTimeout(t);
  }, [rawQuery]);

  const channelOptions = useMemo(() => {
    const keys = new Set<string>(Object.keys(channelIndexes));
    items.forEach((i) => {
      if (!i.isFolder && !i.inSafeVault) keys.add(deriveChannelKey(i));
    });
    return Array.from(keys);
  }, [channelIndexes, items]);

  const results = useMemo(() => {
    const minMs = startDate ? Date.parse(`${startDate}T${startTime || '00:00:00'}`) : 0;
    const maxMs = endDate
      ? Date.parse(`${endDate}T${endTime || '23:59:59'}`)
      : Number.MAX_SAFE_INTEGER;

    return items
      .filter((item) => {
        if (item.isFolder || item.inSafeVault) return false;
        const ts = item.takenAtMs ?? item.createdAtMs;
        if (Number.isFinite(minMs) && ts < minMs) return false;
        if (Number.isFinite(maxMs) && ts > maxMs) return false;

        if (channelFilter !== 'all' && deriveChannelKey(item) !== channelFilter) return false;

        const isBacked = Boolean(item.backedUpAtMs) || item.source !== 'lokal';
        const presence = derivePresenceState(item);
        if (backupFilter === 'backed_up' && !isBacked) return false;
        if (backupFilter === 'local_only' && presence !== 'local_only') return false;
        if (backupFilter === 'cloud_only' && presence !== 'cloud_only') return false;
        if (backupFilter === 'both' && presence !== 'both') return false;
        if (backupFilter === 'uploading' && item.syncStatus !== 'uploading') return false;
        if (backupFilter === 'failed' && item.syncStatus !== 'failed') return false;

        const kind = inferKind(item.mime, item.name);
        const status = item.mediaStatus;
        const likelyThumb =
          status === 'verified_photo' ||
          status === 'verified_video' ||
          (!status && (kind === 'photo' || kind === 'video'));
        const isDisguised =
          status === 'disguised_archive' ||
          /\.(zip|rar|7z|tar|gz|apk)\.(mp4|mov|mkv|avi|jpg|png)$/i.test(item.name);

        if (mediaFilter === 'has_thumb' && !likelyThumb) return false;
        if (mediaFilter === 'no_thumb' && likelyThumb) return false;
        if (mediaFilter === 'disguised' && !isDisguised) return false;
        if (mediaFilter === 'verified_photo' && status !== 'verified_photo' && kind !== 'photo')
          return false;
        if (mediaFilter === 'verified_video' && status !== 'verified_video' && kind !== 'video')
          return false;

        if (debouncedQuery) {
          const hay =
            `${item.name} ${item.folder} ${item.localFolder ?? ''} ${item.sha256} ${item.mime} ${item.detectedSignature ?? ''}`.toLowerCase();
          if (!hay.includes(debouncedQuery)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.takenAtMs ?? b.createdAtMs) - (a.takenAtMs ?? a.createdAtMs));
  }, [
    items,
    startDate,
    startTime,
    endDate,
    endTime,
    channelFilter,
    backupFilter,
    mediaFilter,
    debouncedQuery,
  ]);

  const resetFilters = () => {
    setRawQuery('');
    setDebouncedQuery('');
    setMediaFilter('all');
    setChannelFilter('all');
    setBackupFilter('all');
    setStartDate('');
    setStartTime('00:00:00');
    setEndDate('');
    setEndTime('23:59:59');
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      {/* Search Bar & Precision Filters */}
      <section className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--nx-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={rawQuery}
            onChange={(e) => setRawQuery(e.target.value)}
            placeholder="Cari nama file, magic signature (ZIP/PNG/MP4), folder, atau SHA-256..."
            className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-sm text-[var(--nx-text)] focus:outline-none focus:border-[var(--nx-primary)]"
          />
          {rawQuery && (
            <button
              type="button"
              onClick={() => setRawQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--nx-muted)] hover:text-[var(--nx-text)]"
              aria-label="Hapus kata kunci"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Validation Category Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto nx-no-scrollbar pb-1">
          {(
            [
              ['all', 'Semua Jenis'],
              ['has_thumb', 'Media Ber-Thumbnail Asli'],
              ['no_thumb', 'Tanpa Thumbnail / Non-Video'],
              ['disguised', 'Ekstensi Palsu (.zip.mp4)'],
              ['verified_photo', 'Foto Asli'],
              ['verified_video', 'Video Asli'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setMediaFilter(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                mediaFilter === k
                  ? 'bg-[var(--nx-primary)] text-white border-[var(--nx-primary)]'
                  : 'bg-[var(--nx-surface)] text-[var(--nx-text)] border-[var(--nx-border)] hover:bg-[var(--nx-surface-variant)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Date & Second-Precision Time Range (HH:mm:ss) + Channel / Status Filter */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs pt-1 border-t border-[var(--nx-border)]">
          <div>
            <label className="flex items-center gap-1 font-semibold text-[var(--nx-muted)] mb-1">
              <Clock className="w-3 h-3" /> Dari (Tanggal & Detik)
            </label>
            <div className="flex gap-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
              />
              <input
                type="time"
                step={1}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-24 px-2 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono"
              />
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1 font-semibold text-[var(--nx-muted)] mb-1">
              <Clock className="w-3 h-3" /> Sampai (Tanggal & Detik)
            </label>
            <div className="flex gap-1.5">
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
              />
              <input
                type="time"
                step={1}
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-24 px-2 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono"
              />
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1 font-semibold text-[var(--nx-muted)] mb-1">
              <Filter className="w-3 h-3" /> Indeks Channel / Sumber
            </label>
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              <option value="all">Semua Indeks Channel</option>
              {channelOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[var(--nx-muted)] mb-1">
              Status Upload & Kehadiran
            </label>
            <div className="flex gap-1.5">
              <select
                value={backupFilter}
                onChange={(e) =>
                  setBackupFilter(
                    e.target.value as
                      | 'all'
                      | 'backed_up'
                      | 'local_only'
                      | 'uploading'
                      | 'failed'
                      | 'cloud_only'
                      | 'both'
                  )
                }
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
              >
                <option value="all">Semua Status</option>
                <option value="uploading">Sedang Upload</option>
                <option value="failed">Gagal Upload</option>
                <option value="both">Lokal + Cloud</option>
                <option value="local_only">Hanya Lokal</option>
                <option value="cloud_only">Hanya Online</option>
                <option value="backed_up">Sudah Dicadangkan</option>
              </select>
              <button
                type="button"
                onClick={resetFilters}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] hover:bg-[var(--nx-surface-variant)] font-semibold"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-[var(--nx-muted)] tabular-nums px-0.5">
        <span>
          Ditemukan <strong className="text-[var(--nx-text)]">{results.length}</strong> item sesuai filter
        </span>
      </div>

      {/* Results Grid */}
      {results.length === 0 ? (
        <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-10 text-center text-xs text-[var(--nx-muted)]">
          Tidak ada media atau berkas yang cocok dengan filter tanggal, waktu (HH:mm:ss), atau status Anda.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {results.slice(0, limit).map((item) => (
              <SearchResultCard
                key={getUniqueMediaKey(item)}
                item={item}
                showThumbs={settings.showThumbs}
                showBadges={settings.showCardStatusBadges}
                showTimeOverlay={settings.showTimeOverlay}
                onOpen={() => openViewer(item)}
              />
            ))}
          </div>
          {limit < results.length && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setLimit((n) => n + 25)}
                className="px-4 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-semibold text-[var(--nx-primary)]"
              >
                Tampilkan Lebih Banyak ({results.length - limit} lagi)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
