import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  Edit3,
  FolderLock,
  Info,
  Loader2,
  PackageOpen,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { deriveChannelKey, useNexora } from '../state/NexoraContext';
import { NxItem } from '../types/nexora';
import {
  derivePresenceState,
  deriveUploadedTargets,
  formatBytes,
  formatDateTime,
  formatDurationHMS,
  formatFullIndonesianTimestamp,
  inferKind,
  shortSourceBadgeLabel,
  sourceLabel,
} from '../utils/theme';
import { getBlob } from '../utils/nexoraStorage';
import { SourceBrandLogo } from './BrandLogos';
import { KindIcon, useBlobUrl, useValidatedThumbnail } from './FileIcon';

interface ViewerOverlayProps {
  onDelete: (targets: NxItem[]) => void;
  onShowInfo: (item: NxItem) => void;
}

export const ViewerOverlay: React.FC<ViewerOverlayProps> = ({ onDelete, onShowInfo }) => {
  const {
    viewerItem,
    openViewer,
    closeViewer,
    items,
    downloadItem,
    extractZipHere,
    pinOffline,
    isCached,
    saveInlineText,
    backupItemsNow,
    openDestinationSheet,
    retryItemUpload,
    toggleSafeVaultItem,
    settings,
    updateItemMediaMeta,
    createShareLink,
    batchMode,
    selectedIds,
    toggleSelect,
    registerBackHandler,
    isActionBusy,
    runGuarded,
    showToast,
  } = useNexora();

  const [zoom, setZoom] = useState(1);
  const [textBody, setTextBody] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [savingText, setSavingText] = useState(false);
  const [exifOpen, setExifOpen] = useState(false);

  const pinchRef = useRef<{ initialDist: number; initialZoom: number } | null>(null);
  const swipeRef = useRef<{ startX: number; startY: number } | null>(null);

  const kind = viewerItem ? inferKind(viewerItem.mime, viewerItem.name) : 'other';
  const isTextLike = kind === 'doc' || kind === 'code';

  const dummyItem: NxItem = viewerItem ?? {
    id: '__none',
    isFolder: true,
    source: 'lokal',
    name: '',
    folder: '',
    sizeBytes: 0,
    mime: '',
    dateText: '',
    createdAtMs: 0,
    sha256: '',
    cloudId: 0,
    localPath: null,
    fileCount: 0,
    remoteId: '',
    remoteSha: '',
    remoteExtra: '',
  };

  const validated = useValidatedThumbnail(
    dummyItem,
    Boolean(viewerItem && !viewerItem.isFolder),
    updateItemMediaMeta
  );
  const blobUrl = useBlobUrl(viewerItem, Boolean(viewerItem && !isTextLike));

  const siblings = useMemo(() => {
    if (!viewerItem) return [];
    const list = items
      .filter((i) => !i.isFolder && Boolean(i.inSafeVault) === Boolean(viewerItem.inSafeVault))
      .sort((a, b) => (b.takenAtMs ?? b.createdAtMs) - (a.takenAtMs ?? a.createdAtMs));
    return list.length ? list : [viewerItem];
  }, [viewerItem, items]);

  const currentIndex = useMemo(() => {
    if (!viewerItem) return -1;
    return siblings.findIndex((s) => s.id === viewerItem.id);
  }, [siblings, viewerItem]);

  useEffect(() => {
    setZoom(1);
    setEditing(false);
    setTextBody(null);
    if (!viewerItem || !isTextLike) return;

    let active = true;
    const loadText = async () => {
      try {
        const blob = await getBlob(viewerItem.id);
        if (blob) {
          const txt = await blob.text();
          if (active) setTextBody(txt);
          return;
        }
        if (viewerItem.source === 'github' && viewerItem.remoteExtra) {
          const res = await fetch(viewerItem.remoteExtra);
          if (res.ok) {
            const txt = await res.text();
            if (active) setTextBody(txt);
            return;
          }
        }
        if (active) setTextBody(null);
      } catch {
        if (active) setTextBody(null);
      }
    };
    void loadText();
    return () => {
      active = false;
    };
  }, [viewerItem, isTextLike]);

  useEffect(() => {
    if (!viewerItem) return;
    return registerBackHandler('viewer_exif_drawer', 85, () => {
      if (exifOpen) {
        setExifOpen(false);
        return true;
      }
      return false;
    });
  }, [viewerItem, exifOpen, registerBackHandler]);

  useEffect(() => {
    if (!viewerItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (exifOpen) setExifOpen(false);
        else closeViewer();
      } else if (e.key === 'ArrowRight' && currentIndex >= 0 && currentIndex < siblings.length - 1) {
        openViewer(siblings[currentIndex + 1]);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        openViewer(siblings[currentIndex - 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewerItem, exifOpen, currentIndex, siblings, closeViewer, openViewer]);

  if (!viewerItem) return null;

  const effectiveStatus =
    validated.mediaStatus !== 'pending'
      ? validated.mediaStatus
      : (viewerItem.mediaStatus ?? 'pending');
  const effectiveSig =
    validated.detectedSignature || viewerItem.detectedSignature || viewerItem.mime;
  const isDisguised = effectiveStatus === 'disguised_archive';
  const isConfirmedNonMedia = effectiveStatus === 'non_media';
  const isThumbError = effectiveStatus === 'thumb_error';
  const isVerifiedPhoto =
    !isDisguised &&
    !isConfirmedNonMedia &&
    (effectiveStatus === 'verified_photo' || (kind === 'photo' && Boolean(blobUrl)));
  const isVerifiedVideo =
    !isDisguised &&
    !isConfirmedNonMedia &&
    (effectiveStatus === 'verified_video' || (kind === 'video' && Boolean(blobUrl)));

  const uploadedTargets = deriveUploadedTargets(viewerItem);
  const presence = derivePresenceState(viewerItem);
  const isBackedUp = uploadedTargets.length > 0 || viewerItem.source !== 'lokal';
  const captureTs = viewerItem.takenAtMs ?? viewerItem.createdAtMs;

  const canSaveText =
    isTextLike &&
    textBody !== null &&
    (viewerItem.source === 'lokal' || viewerItem.source === 'tdlib' || viewerItem.source === 'github');

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && isVerifiedPhoto) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { initialDist: Math.hypot(dx, dy), initialZoom: zoom };
      swipeRef.current = null;
    } else if (e.touches.length === 1 && zoom === 1) {
      swipeRef.current = {
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current && isVerifiedPhoto) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const scale = dist / Math.max(10, pinchRef.current.initialDist);
      const next = Math.max(0.5, Math.min(4, Number((pinchRef.current.initialZoom * scale).toFixed(2))));
      setZoom(next);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    pinchRef.current = null;
    if (swipeRef.current && e.changedTouches[0] && zoom === 1) {
      const dx = e.changedTouches[0].clientX - swipeRef.current.startX;
      const dy = e.changedTouches[0].clientY - swipeRef.current.startY;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0 && currentIndex >= 0 && currentIndex < siblings.length - 1) {
          openViewer(siblings[currentIndex + 1]);
        } else if (dx > 0 && currentIndex > 0) {
          openViewer(siblings[currentIndex - 1]);
        }
      }
    }
    swipeRef.current = null;
  };

  const handleShare = async () => {
    try {
      const created = createShareLink(viewerItem, 'local');
      if (navigator.share) {
        await navigator.share({
          title: viewerItem.name,
          text: `${viewerItem.name} (${formatBytes(viewerItem.sizeBytes)})`,
          url: created.url,
        });
        return;
      }
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(created.url);
        showToast('Tautan berbagi disalin ke papan klip.');
      }
    } catch {
      showToast('Berbagi dibatalkan.');
    }
  };

  const handleSaveText = async () => {
    if (textBody === null) return;
    setSavingText(true);
    try {
      await saveInlineText(viewerItem, textBody);
      setEditing(false);
    } finally {
      setSavingText(false);
    }
  };

  const statusLabelText =
    effectiveStatus === 'verified_photo'
      ? 'Foto Asli (Terverifikasi Magic Bytes)'
      : effectiveStatus === 'verified_video'
        ? 'Video Asli (Track Terverifikasi)'
        : isDisguised
          ? 'Bukan Video (Arsip/Corrupt)'
          : isConfirmedNonMedia
            ? 'Bukan Video / Non-Media'
            : isThumbError
              ? 'Gagal Memuat Thumbnail (Timeout/Jaringan)'
              : 'Menunggu Verifikasi Media';

  return (
    <div
      className="fixed inset-0 z-[96] bg-[#0B0912] text-[#F1EFF8] flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${viewerItem.name}`}
    >
      {/* Top Overlay Header with Full Indonesian Timestamp & Multi-Cloud Backup / Retry CTA */}
      <header className="min-h-14 px-3 sm:px-4 py-2 flex items-center justify-between gap-2 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={closeViewer}
            className="p-2 rounded-xl hover:bg-white/10 text-white shrink-0"
            aria-label="Tutup pratinjau"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate">{viewerItem.name}</div>
            <div className="text-[11px] text-white/70 truncate tabular-nums">
              {formatFullIndonesianTimestamp(captureTs)} · {sourceLabel(viewerItem.source)} ·{' '}
              {formatBytes(viewerItem.sizeBytes)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {batchMode && (
            <button
              type="button"
              onClick={() => toggleSelect(viewerItem.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors border ${
                selectedIds.has(viewerItem.id)
                  ? 'bg-[#7C4DFF] border-[#7C4DFF] text-white'
                  : 'bg-white/12 border-white/20 text-white hover:bg-white/20'
              }`}
              title="Ubah status pilih item ini tanpa keluar dari mode batch"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {selectedIds.has(viewerItem.id)
                  ? `Terpilih · ${selectedIds.size}`
                  : `Pilih (${selectedIds.size})`}
              </span>
            </button>
          )}

          {viewerItem.syncStatus === 'failed' ? (
            <button
              type="button"
              onClick={() => void retryItemUpload(viewerItem.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Ulangi {shortSourceBadgeLabel(viewerItem.failedTarget ?? 'gdrive')}
            </button>
          ) : !isBackedUp ? (
            <button
              type="button"
              disabled={isActionBusy('viewer_backup')}
              onClick={() => {
                if (settings.confirmUploadDestination) {
                  openDestinationSheet('backup', [viewerItem]);
                } else {
                  void runGuarded('viewer_backup', () => backupItemsNow([viewerItem]));
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7C4DFF] hover:opacity-90 text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
            >
              {isActionBusy('viewer_backup') ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Cloud className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Cadangkan Sekarang</span>
              <span className="sm:hidden">Cadangkan</span>
            </button>
          ) : null}

          {isVerifiedPhoto && (
            <div className="hidden md:flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="p-2 rounded-lg hover:bg-white/10 text-white/90"
                title="Perkecil"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono tabular-nums px-1 text-white/80">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
                className="p-2 rounded-lg hover:bg-white/10 text-white/90"
                title="Perbesar"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {zoom !== 1 && (
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="p-2 rounded-lg hover:bg-white/10 text-white/90"
                  title="Reset Zoom"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {canSaveText && !editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit
            </button>
          )}
          {canSaveText && editing && (
            <button
              type="button"
              disabled={savingText}
              onClick={() => void handleSaveText()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C4DFF] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" /> {savingText ? 'Menyimpan...' : 'Simpan'}
            </button>
          )}
        </div>
      </header>

      {/* Main Stage + Optional EXIF & Cloud Status Drawer */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="relative flex-1 min-w-0 flex items-center justify-center overflow-auto p-4"
        >
          {currentIndex > 0 && (
            <button
              type="button"
              onClick={() => openViewer(siblings[currentIndex - 1])}
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 items-center justify-center text-white"
              aria-label="Sebelumnya"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {currentIndex >= 0 && currentIndex < siblings.length - 1 && (
            <button
              type="button"
              onClick={() => openViewer(siblings[currentIndex + 1])}
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 items-center justify-center text-white"
              aria-label="Berikutnya"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}

          {validated.loading && !isTextLike ? (
            <div className="w-64 h-64 rounded-2xl nx-shimmer opacity-40" />
          ) : isVerifiedPhoto && blobUrl ? (
            <div className="max-w-full max-h-full overflow-auto flex items-center justify-center">
              <img
                src={blobUrl}
                alt={viewerItem.name}
                onDoubleClick={() => setZoom((z) => (z === 1 ? 2 : 1))}
                style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                className="max-h-[68vh] max-w-[90vw] object-contain transition-transform duration-150 cursor-zoom-in rounded-lg"
              />
            </div>
          ) : isVerifiedVideo && blobUrl ? (
            <video
              src={blobUrl}
              controls
              className="max-h-[68vh] max-w-full rounded-xl bg-black shadow-2xl"
            />
          ) : kind === 'audio' && blobUrl && !isDisguised ? (
            <div className="w-full max-w-md p-6 rounded-2xl bg-white/5 border border-white/10 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-[#7C4DFF]/25 text-[#B39DDB] flex items-center justify-center">
                <KindIcon kind="audio" className="w-8 h-8" />
              </div>
              <div className="text-sm font-semibold">{viewerItem.name}</div>
              <audio src={blobUrl} controls className="w-full" />
            </div>
          ) : kind === 'pdf' && blobUrl && !isDisguised ? (
            <iframe
              src={blobUrl}
              title={viewerItem.name}
              className="w-full h-full max-w-5xl rounded-lg bg-white"
            />
          ) : isTextLike && textBody !== null && !isDisguised ? (
            <div className="w-full max-w-4xl h-full flex flex-col bg-[#14111D] border border-white/10 rounded-xl overflow-hidden">
              {editing ? (
                <textarea
                  value={textBody}
                  onChange={(e) => setTextBody(e.target.value)}
                  className="flex-1 w-full p-4 bg-transparent text-xs sm:text-sm font-mono text-[#ECE8F8] focus:outline-none resize-none"
                  spellCheck={false}
                />
              ) : (
                <pre className="flex-1 w-full p-4 overflow-auto text-xs sm:text-sm font-mono text-[#ECE8F8] whitespace-pre-wrap select-text">
                  {textBody}
                </pre>
              )}
            </div>
          ) : (
            /* Clean Non-Video / Disguised Archive vs Thumbnail/Network Retry Card */
            <div className="max-w-md w-full p-6 rounded-2xl bg-[#24222B] border border-white/12 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#7C4DFF]/20 text-[#D0BCFF] flex items-center justify-center">
                <KindIcon kind={isDisguised ? 'zip' : kind} className="w-7 h-7" />
              </div>
              <div className="text-sm font-bold truncate">{viewerItem.name}</div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-semibold">
                {isDisguised || isConfirmedNonMedia ? (
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                ) : isThumbError ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>{statusLabelText}</span>
              </div>
              <div className="text-xs text-white/70 tabular-nums">
                Signature: <span className="font-mono text-white">{effectiveSig}</span> ·{' '}
                {formatBytes(viewerItem.sizeBytes)}
              </div>
              <p className="text-xs text-white/60 leading-relaxed">
                {isDisguised || isConfirmedNonMedia
                  ? 'Validasi header/magic bytes (≥ 32 byte awal) menemukan berkas ini adalah arsip atau tidak memiliki atom MP4 (ftyp/moov) yang valid. Pemutar video dinonaktifkan.'
                  : isThumbError || kind === 'video' || kind === 'photo'
                    ? 'Media belum terunduh penuh atau ekstraksi thumbnail timeout. Coba muat ulang thumbnail atau unduh berkas langsung.'
                    : 'Pratinjau visual tidak tersedia untuk tipe berkas non-media ini.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {!isDisguised &&
                  !isConfirmedNonMedia &&
                  (isThumbError || kind === 'video' || kind === 'photo') && (
                    <button
                      type="button"
                      onClick={() => validated.retry()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Muat Ulang Thumbnail
                    </button>
                  )}
                {(isDisguised || viewerItem.name.toLowerCase().endsWith('.zip')) && (
                  <button
                    type="button"
                    disabled={isActionBusy('viewer_extract')}
                    onClick={() =>
                      void runGuarded('viewer_extract', () => extractZipHere(viewerItem))
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {isActionBusy('viewer_extract') ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <PackageOpen className="w-3.5 h-3.5" />
                    )}
                    Ekstrak Arsip ZIP
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void downloadItem(viewerItem)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7C4DFF] text-white text-xs font-semibold hover:opacity-90"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh Berkas
                </button>
              </div>
            </div>
          )}

          {/* Bottom Frosted Multi-Cloud & Presence Pill inside Stage */}
          <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 max-w-[92vw] px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/12 flex flex-wrap items-center justify-center gap-2 text-[11px] shadow-lg">
            {viewerItem.syncStatus === 'failed' ? (
              <button
                type="button"
                onClick={() => void retryItemUpload(viewerItem.id)}
                className="inline-flex items-center gap-1.5 text-rose-300 hover:text-rose-200 font-semibold"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>
                  Gagal upload ke {shortSourceBadgeLabel(viewerItem.failedTarget ?? 'gdrive')} —
                  Ketuk ulangi
                </span>
              </button>
            ) : uploadedTargets.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                <SourceBrandLogo source={uploadedTargets[0]} className="w-3.5 h-3.5" />
                <span>
                  Telah diupload ke{' '}
                  {uploadedTargets.map((t) => sourceLabel(t)).join(', ')}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-200 font-medium">
                <CloudOff className="w-3.5 h-3.5" />
                <span>Belum diupload ke Cloud</span>
              </span>
            )}

            <span className="text-white/30">•</span>

            <span className="inline-flex items-center gap-1 text-white/85 font-medium">
              {presence === 'both' ? (
                <>
                  <Smartphone className="w-3 h-3 text-violet-300" />
                  <Cloud className="w-3 h-3 text-emerald-300" />
                  <span>Ada di Lokal & Online</span>
                </>
              ) : presence === 'cloud_only' ? (
                <>
                  <Cloud className="w-3 h-3 text-sky-300" />
                  <span>Hanya Online</span>
                </>
              ) : (
                <>
                  <Smartphone className="w-3 h-3 text-amber-200" />
                  <span>Hanya Lokal</span>
                </>
              )}
            </span>
          </div>
        </div>

        {/* Collapsible Complete EXIF & Multi-Cloud Validation Drawer */}
        {exifOpen && (
          <aside className="w-full sm:w-80 shrink-0 border-l border-white/10 bg-[#14111D] p-4 overflow-y-auto space-y-4 text-xs select-text">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Detail EXIF, Cloud & Validasi</h3>
              <button
                type="button"
                onClick={() => setExifOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-[11px]">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                <div className="text-white/55">Status Penyimpanan & Multi-Cloud</div>
                <div className="font-semibold text-white">
                  {presence === 'both'
                    ? 'Tersedia di Perangkat Lokal & Cloud'
                    : presence === 'cloud_only'
                      ? 'Hanya Online di Cloud'
                      : 'Hanya Tersimpan Lokal'}
                </div>
                {uploadedTargets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {uploadedTargets.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 text-[10.5px] font-semibold"
                      >
                        <SourceBrandLogo source={t} className="w-3 h-3" />
                        {sourceLabel(t)}
                      </span>
                    ))}
                  </div>
                )}
                {viewerItem.uploadedLocations && viewerItem.uploadedLocations.length > 0 && (
                  <div className="text-[10.5px] text-white/70">
                    Lokasi: {viewerItem.uploadedLocations.join(' · ')}
                  </div>
                )}
              </div>

              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                <div className="text-white/55">Waktu Diambil / Dibuat</div>
                <div className="font-semibold text-white tabular-nums">
                  {formatFullIndonesianTimestamp(captureTs)}
                </div>
                <div className="font-mono text-white/65 tabular-nums">
                  {formatDateTime(captureTs)}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                <div className="text-white/55">Waktu Dimodifikasi</div>
                <div className="font-mono text-white tabular-nums">
                  {formatDateTime(viewerItem.modifiedAtMs ?? viewerItem.createdAtMs)}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                <div className="text-white/55">Waktu Tercadangkan ke Cloud</div>
                <div className="flex items-center gap-1.5 font-semibold text-white tabular-nums">
                  {isBackedUp ? (
                    <>
                      <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                      <span>
                        {viewerItem.backedUpAtMs
                          ? formatDateTime(viewerItem.backedUpAtMs)
                          : `Tersimpan di ${sourceLabel(viewerItem.source)}`}
                      </span>
                    </>
                  ) : (
                    <>
                      <CloudOff className="w-3.5 h-3.5 text-amber-400" />
                      <span>Belum dicadangkan (Lokal)</span>
                    </>
                  )}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Status Validasi</span>
                  <span className="font-semibold text-right">{statusLabelText}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Magic Bytes / MIME</span>
                  <span className="font-mono text-right">{effectiveSig}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Ukuran</span>
                  <span className="tabular-nums">{formatBytes(viewerItem.sizeBytes)}</span>
                </div>
                {(viewerItem.width || viewerItem.height) && (
                  <div className="flex justify-between gap-2">
                    <span className="text-white/55">Resolusi</span>
                    <span className="tabular-nums">
                      {viewerItem.width} × {viewerItem.height} px
                    </span>
                  </div>
                )}
                {(validated.durationSec ?? viewerItem.durationSec) && isVerifiedVideo && (
                  <div className="flex justify-between gap-2">
                    <span className="text-white/55">Durasi Video</span>
                    <span className="font-mono tabular-nums">
                      {formatDurationHMS(validated.durationSec ?? viewerItem.durationSec)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Indeks Channel</span>
                  <span className="font-mono">{deriveChannelKey(viewerItem)}</span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                <div className="text-white/55">SHA-256</div>
                <div className="font-mono break-all text-white/85">
                  {viewerItem.sha256 || 'Belum dihitung'}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onShowInfo(viewerItem)}
                className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold"
              >
                Kelola Label & Halaman Detail Lengkap
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Bottom 6-Action Bar */}
      <footer className="px-2 sm:px-4 py-2 border-t border-white/10 flex items-center justify-around sm:justify-center gap-1 sm:gap-5 shrink-0 bg-[#0B0912]">
        <button
          type="button"
          onClick={() => void downloadItem(viewerItem)}
          className="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg hover:bg-white/10 text-xs text-white/85 min-h-[44px] justify-center"
        >
          <Download className="w-4 h-4" />
          <span className="text-[10.5px]">Unduh</span>
        </button>
        <button
          type="button"
          onClick={() => void pinOffline(viewerItem)}
          className="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg hover:bg-white/10 text-xs text-white/85 min-h-[44px] justify-center"
        >
          <Zap className={`w-4 h-4 ${isCached(viewerItem) ? 'text-amber-400' : ''}`} />
          <span className="text-[10.5px]">{isCached(viewerItem) ? 'Tercache' : 'Offline'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            toggleSafeVaultItem(viewerItem);
            closeViewer();
          }}
          className="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg hover:bg-white/10 text-xs text-white/85 min-h-[44px] justify-center"
        >
          <FolderLock className={`w-4 h-4 ${viewerItem.inSafeVault ? 'text-violet-400' : ''}`} />
          <span className="text-[10.5px]">{viewerItem.inSafeVault ? 'Keluarkan' : 'Aman'}</span>
        </button>
        <button
          type="button"
          onClick={() => setExifOpen((v) => !v)}
          className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-xs min-h-[44px] justify-center ${
            exifOpen ? 'bg-[#7C4DFF]/30 text-white' : 'hover:bg-white/10 text-white/85'
          }`}
        >
          <Info className="w-4 h-4" />
          <span className="text-[10.5px]">Info</span>
        </button>
        <button
          type="button"
          onClick={() => void handleShare()}
          className="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg hover:bg-white/10 text-xs text-white/85 min-h-[44px] justify-center"
        >
          <Share2 className="w-4 h-4" />
          <span className="text-[10.5px]">Bagikan</span>
        </button>
        <button
          type="button"
          onClick={() => onDelete([viewerItem])}
          className="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg hover:bg-red-500/20 text-xs text-red-400 min-h-[44px] justify-center"
        >
          <Trash2 className="w-4 h-4" />
          <span className="text-[10.5px]">Hapus</span>
        </button>
      </footer>
    </div>
  );
};
