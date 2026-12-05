import { MediaValidationStatus, NxItem } from '../types/nexora';
import { inspectMagicBytes, MagicCheckResult } from '../workers/nexoraWorker';
import {
  deleteThumbnailCache,
  getBlob,
  getThumbnailCache,
  putThumbnailCache,
  ThumbnailCacheRecord,
} from './nexoraStorage';
import {
  deviceExtractLocalThumb,
  deviceGetThumb,
  deviceReadHeader,
  isNativeAndroid,
  tdDownloadFile,
  tdPeekFileHeader,
} from './nativeBridge';
import { getUniqueMediaKey, inferKind } from './theme';

let sharedWorker: Worker | null = null;
let workerFailed = false;
const pendingWorkerRequests = new Map<
  string,
  { resolve: (val: unknown) => void; reject: (err: Error) => void }
>();

// Strict concurrency limiter (2 simultaneous thumbnail extractions) to prevent WebView/decoder timeouts
const MAX_CONCURRENT_THUMB_JOBS = 2;
let activeThumbJobs = 0;
const thumbWaitQueue: Array<{
  run: () => void;
  cancel: () => void;
}> = [];

function pumpThumbQueue(): void {
  while (activeThumbJobs < MAX_CONCURRENT_THUMB_JOBS && thumbWaitQueue.length > 0) {
    const next = thumbWaitQueue.shift();
    if (!next) continue;
    activeThumbJobs++;
    next.run();
  }
}

export async function enqueueThumbJob<T>(
  task: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  if (signal?.aborted) {
    throw new DOMException('Thumbnail job aborted', 'AbortError');
  }

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    let started = false;

    const cleanupAbort = () => {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
    };

    const onAbort = () => {
      if (settled || started) return;
      settled = true;
      const idx = thumbWaitQueue.findIndex((entry) => entry.cancel === onAbort);
      if (idx >= 0) thumbWaitQueue.splice(idx, 1);
      cleanupAbort();
      reject(new DOMException('Thumbnail job aborted', 'AbortError'));
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const execute = () => {
      if (settled) {
        activeThumbJobs = Math.max(0, activeThumbJobs - 1);
        pumpThumbQueue();
        return;
      }
      if (signal?.aborted) {
        settled = true;
        cleanupAbort();
        activeThumbJobs = Math.max(0, activeThumbJobs - 1);
        pumpThumbQueue();
        reject(new DOMException('Thumbnail job aborted', 'AbortError'));
        return;
      }
      started = true;
      Promise.resolve()
        .then(task)
        .then(
          (res) => {
            if (!settled) {
              settled = true;
              cleanupAbort();
              resolve(res);
            }
          },
          (err) => {
            if (!settled) {
              settled = true;
              cleanupAbort();
              reject(err);
            }
          }
        )
        .finally(() => {
          activeThumbJobs = Math.max(0, activeThumbJobs - 1);
          pumpThumbQueue();
        });
    };

    thumbWaitQueue.push({ run: execute, cancel: onAbort });
    pumpThumbQueue();
  });
}

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (sharedWorker) return sharedWorker;
  try {
    sharedWorker = new Worker(new URL('../workers/nexoraWorker.ts', import.meta.url), {
      type: 'module',
    });
    sharedWorker.onmessage = (event: MessageEvent) => {
      const { id, ok, result, error } = event.data as {
        id: string;
        ok: boolean;
        result?: unknown;
        error?: string;
      };
      const entry = pendingWorkerRequests.get(id);
      if (!entry) return;
      pendingWorkerRequests.delete(id);
      if (ok) entry.resolve(result);
      else entry.reject(new Error(error || 'Worker task failed'));
    };
    sharedWorker.onerror = () => {
      workerFailed = true;
      sharedWorker = null;
    };
    return sharedWorker;
  } catch {
    workerFailed = true;
    return null;
  }
}

export async function runInspectMagicOffThread(
  buffer: ArrayBuffer,
  fileName: string,
  claimedMime: string
): Promise<MagicCheckResult> {
  const worker = getWorker();
  if (!worker) {
    return inspectMagicBytes(buffer, fileName, claimedMime);
  }
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const fallbackCopy = buffer.slice(0);
  return new Promise<MagicCheckResult>((resolve) => {
    const timer = setTimeout(() => {
      pendingWorkerRequests.delete(id);
      resolve(inspectMagicBytes(fallbackCopy, fileName, claimedMime));
    }, 1500);
    pendingWorkerRequests.set(id, {
      resolve: (val) => {
        clearTimeout(timer);
        resolve(val as MagicCheckResult);
      },
      reject: () => {
        clearTimeout(timer);
        resolve(inspectMagicBytes(fallbackCopy, fileName, claimedMime));
      },
    });
    try {
      worker.postMessage(
        { id, type: 'inspect_magic', payload: { buffer, fileName, claimedMime } },
        [buffer]
      );
    } catch {
      clearTimeout(timer);
      pendingWorkerRequests.delete(id);
      resolve(inspectMagicBytes(fallbackCopy, fileName, claimedMime));
    }
  });
}

export async function runSha256OffThread(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const worker = getWorker();
  if (!worker) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const id = `sha_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return new Promise<string>((resolve) => {
    const timer = setTimeout(async () => {
      pendingWorkerRequests.delete(id);
      const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
      resolve(
        Array.from(new Uint8Array(d))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
      );
    }, 3000);
    pendingWorkerRequests.set(id, {
      resolve: (val) => {
        clearTimeout(timer);
        resolve(String(val));
      },
      reject: async () => {
        clearTimeout(timer);
        const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
        resolve(
          Array.from(new Uint8Array(d))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('')
        );
      },
    });
    try {
      worker.postMessage({ id, type: 'sha256', payload: { buffer } }, [buffer]);
    } catch {
      clearTimeout(timer);
      pendingWorkerRequests.delete(id);
    }
  });
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const clean = base64.replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob | null> {
  if (!dataUrl || !dataUrl.startsWith('data:')) return null;
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return null;
  const header = dataUrl.slice(5, comma);
  const mime = header.split(';')[0] || 'image/jpeg';
  const b64 = dataUrl.slice(comma + 1);
  try {
    const buf = base64ToArrayBuffer(b64);
    return new Blob([buf], { type: mime });
  } catch {
    return null;
  }
}

async function generateImageThumbnail(
  blob: Blob,
  detectedMime: string
): Promise<{ thumbBlob: Blob | null; width?: number; height?: number }> {
  if (detectedMime === 'image/svg+xml') {
    return { thumbBlob: blob, width: 640, height: 420 };
  }
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      const maxDim = 420;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height, 1));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, w, h);
        const thumbBlob = await new Promise<Blob | null>((res) =>
          canvas.toBlob((b) => res(b), 'image/webp', 0.82)
        );
        const width = bitmap.width;
        const height = bitmap.height;
        bitmap.close();
        return { thumbBlob: thumbBlob ?? blob, width, height };
      }
      bitmap.close();
    } catch {
      // Fallback to <img> decode below
    }
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    const timer = setTimeout(() => {
      URL.revokeObjectURL(url);
      resolve({ thumbBlob: null });
    }, 5000);
    img.onload = () => {
      clearTimeout(timer);
      const maxDim = 420;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve({ thumbBlob: blob, width: img.naturalWidth, height: img.naturalHeight });
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (b) => {
          URL.revokeObjectURL(url);
          resolve({
            thumbBlob: b ?? blob,
            width: img.naturalWidth,
            height: img.naturalHeight,
          });
        },
        'image/webp',
        0.82
      );
    };
    img.onerror = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve({ thumbBlob: null });
    };
    img.src = url;
  });
}

async function generateVerifiedVideoThumbnail(
  blob: Blob,
  signal?: AbortSignal
): Promise<{
  ok: boolean;
  reason?: 'timeout' | 'decode_error' | 'no_video_track';
  thumbBlob: Blob | null;
  durationSec?: number;
  width?: number;
  height?: number;
}> {
  if (signal?.aborted) return { ok: false, reason: 'timeout', thumbBlob: null };

  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let done = false;
    const cleanup = () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    };
    const finish = (res: {
      ok: boolean;
      reason?: 'timeout' | 'decode_error' | 'no_video_track';
      thumbBlob: Blob | null;
      durationSec?: number;
      width?: number;
      height?: number;
    }) => {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      cleanup();
      resolve(res);
    };

    const timeout = setTimeout(() => {
      finish({ ok: false, reason: 'timeout', thumbBlob: null });
    }, 9500);

    if (signal) {
      signal.addEventListener(
        'abort',
        () => finish({ ok: false, reason: 'timeout', thumbBlob: null }),
        { once: true }
      );
    }

    video.onloadedmetadata = () => {
      if (video.videoWidth <= 0 || video.videoHeight <= 0) {
        finish({ ok: false, reason: 'no_video_track', thumbBlob: null });
        return;
      }
      const targetTime =
        Number.isFinite(video.duration) && video.duration > 0.4
          ? Math.min(0.8, video.duration * 0.15)
          : 0;
      try {
        video.currentTime = targetTime;
      } catch {
        finish({
          ok: true,
          thumbBlob: null,
          durationSec: Number.isFinite(video.duration) ? video.duration : undefined,
          width: video.videoWidth,
          height: video.videoHeight,
        });
      }
    };

    video.onseeked = () => {
      if (video.videoWidth <= 0 || video.videoHeight <= 0) {
        finish({ ok: false, reason: 'no_video_track', thumbBlob: null });
        return;
      }
      const maxDim = 420;
      const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight, 1));
      const w = Math.max(1, Math.round(video.videoWidth * scale));
      const h = Math.max(1, Math.round(video.videoHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        finish({
          ok: true,
          thumbBlob: null,
          durationSec: Number.isFinite(video.duration) ? video.duration : undefined,
          width: video.videoWidth,
          height: video.videoHeight,
        });
        return;
      }
      ctx.drawImage(video, 0, 0, w, h);
      canvas.toBlob(
        (thumbBlob) => {
          finish({
            ok: true,
            thumbBlob,
            durationSec: Number.isFinite(video.duration) ? video.duration : undefined,
            width: video.videoWidth,
            height: video.videoHeight,
          });
        },
        'image/webp',
        0.82
      );
    };

    video.onerror = () => {
      finish({ ok: false, reason: 'decode_error', thumbBlob: null });
    };

    video.src = url;
  });
}

export interface InspectedMediaMeta {
  mediaStatus: MediaValidationStatus;
  detectedMime: string;
  detectedSignature: string;
  durationSec?: number;
  width?: number;
  height?: number;
  thumbBlob: Blob | null;
}

function isPoisonedLegacyCache(rec: ThumbnailCacheRecord): boolean {
  if (rec.mediaStatus === 'thumb_error') return true;
  if (rec.mediaStatus === 'non_media' && !rec.thumbBlob) {
    const sig = rec.detectedSignature || '';
    if (
      sig === 'Metadata Remote' ||
      sig.includes('Tanpa track video valid') ||
      sig.includes('Gambar rusak')
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Validates at least 32 header bytes + container atoms (`ftyp`/`moov`) via Web Worker,
 * runs max 2 concurrent thumbnail extractions, and isolates `'thumb_error'` (timeout/network)
 * from confirmed `'disguised_archive'` / `'non_media'`.
 */
export async function validateAndCacheMedia(
  item: NxItem,
  providedBlob?: Blob | null,
  signal?: AbortSignal,
  options?: { forceRetry?: boolean }
): Promise<InspectedMediaMeta> {
  if (item.isFolder) {
    return {
      mediaStatus: 'non_media',
      detectedMime: 'inode/directory',
      detectedSignature: 'Folder Virtual',
      thumbBlob: null,
    };
  }

  const cacheKey = getUniqueMediaKey(item);
  if (options?.forceRetry) {
    await Promise.all([
      deleteThumbnailCache(cacheKey).catch(() => undefined),
      deleteThumbnailCache(item.id).catch(() => undefined),
    ]);
  } else {
    const cached = await getThumbnailCache(cacheKey).catch(() => null);
    if (cached && !isPoisonedLegacyCache(cached)) {
      return {
        mediaStatus: cached.mediaStatus,
        detectedMime: cached.detectedMime,
        detectedSignature: cached.detectedSignature,
        durationSec: cached.durationSec,
        width: cached.width,
        height: cached.height,
        thumbBlob: cached.thumbBlob,
      };
    }
    if (cached && isPoisonedLegacyCache(cached)) {
      await deleteThumbnailCache(cacheKey).catch(() => undefined);
    }
  }

  const kind = inferKind(item.mime, item.name);
  const blob = providedBlob ?? (await getBlob(item.id).catch(() => null));

  // ------------------------------------------------------------------
  // PATH A: Local / Downloaded Blob available in IndexedDB or File
  // ------------------------------------------------------------------
  if (blob) {
    const sliceLen = Math.min(blob.size, 65536);
    const headBuf = await blob.slice(0, sliceLen).arrayBuffer();
    if (signal?.aborted) {
      return {
        mediaStatus: 'pending',
        detectedMime: item.mime,
        detectedSignature: 'Dibatalkan',
        thumbBlob: null,
      };
    }

    const magic = await runInspectMagicOffThread(headBuf, item.name, item.mime);

    // Incomplete chunk (< 32 bytes) on a media file: do NOT mark Non-Video!
    if (magic.mediaStatus === 'pending') {
      return {
        mediaStatus: 'thumb_error',
        detectedMime: magic.detectedMime,
        detectedSignature: magic.detectedSignature,
        thumbBlob: null,
      };
    }

    if (magic.mediaStatus === 'disguised_archive' || magic.mediaStatus === 'non_media') {
      const rec: ThumbnailCacheRecord = {
        itemId: cacheKey,
        thumbBlob: null,
        mediaStatus: magic.mediaStatus,
        detectedMime: magic.detectedMime,
        detectedSignature: magic.detectedSignature,
        updatedAt: Date.now(),
      };
      await putThumbnailCache(rec).catch(() => undefined);
      return {
        mediaStatus: rec.mediaStatus,
        detectedMime: rec.detectedMime,
        detectedSignature: rec.detectedSignature,
        thumbBlob: null,
      };
    }

    if (magic.mediaStatus === 'verified_photo') {
      try {
        const imgRes = await enqueueThumbJob(
          () => generateImageThumbnail(blob, magic.detectedMime),
          signal
        );
        if (!imgRes.thumbBlob) {
          return {
            mediaStatus: 'thumb_error',
            detectedMime: magic.detectedMime,
            detectedSignature: 'Gagal memuat thumbnail gambar (ketuk Muat Ulang)',
            width: imgRes.width,
            height: imgRes.height,
            thumbBlob: null,
          };
        }
        const rec: ThumbnailCacheRecord = {
          itemId: cacheKey,
          thumbBlob: imgRes.thumbBlob,
          mediaStatus: 'verified_photo',
          detectedMime: magic.detectedMime,
          detectedSignature: magic.detectedSignature,
          width: imgRes.width,
          height: imgRes.height,
          updatedAt: Date.now(),
        };
        await putThumbnailCache(rec).catch(() => undefined);
        return {
          mediaStatus: rec.mediaStatus,
          detectedMime: rec.detectedMime,
          detectedSignature: rec.detectedSignature,
          width: rec.width,
          height: rec.height,
          thumbBlob: rec.thumbBlob,
        };
      } catch {
        return {
          mediaStatus: 'thumb_error',
          detectedMime: magic.detectedMime,
          detectedSignature: 'Gagal memuat thumbnail gambar',
          thumbBlob: null,
        };
      }
    }

    // VERIFIED VIDEO -> queued frame extraction (never relabels verified MP4 to non_media on timeout!)
    try {
      const vidRes = await enqueueThumbJob(
        () => generateVerifiedVideoThumbnail(blob, signal),
        signal
      );
      if (!vidRes.ok || !vidRes.thumbBlob) {
        return {
          mediaStatus: 'thumb_error',
          detectedMime: magic.detectedMime,
          detectedSignature:
            vidRes.reason === 'timeout'
              ? 'Gagal Memuat Thumbnail (Timeout)'
              : 'Gagal Memuat Thumbnail Video',
          durationSec: vidRes.durationSec ?? item.durationSec,
          width: vidRes.width ?? item.width,
          height: vidRes.height ?? item.height,
          thumbBlob: null,
        };
      }

      const rec: ThumbnailCacheRecord = {
        itemId: cacheKey,
        thumbBlob: vidRes.thumbBlob,
        mediaStatus: 'verified_video',
        detectedMime: magic.detectedMime,
        detectedSignature: magic.detectedSignature,
        durationSec: vidRes.durationSec ?? item.durationSec,
        width: vidRes.width ?? item.width,
        height: vidRes.height ?? item.height,
        updatedAt: Date.now(),
      };
      await putThumbnailCache(rec).catch(() => undefined);
      return {
        mediaStatus: 'verified_video',
        detectedMime: rec.detectedMime,
        detectedSignature: rec.detectedSignature,
        durationSec: rec.durationSec,
        width: rec.width,
        height: rec.height,
        thumbBlob: rec.thumbBlob,
      };
    } catch {
      return {
        mediaStatus: 'thumb_error',
        detectedMime: magic.detectedMime,
        detectedSignature: 'Gagal Memuat Thumbnail (Timeout/Dibatalkan)',
        thumbBlob: null,
      };
    }
  }

  // ------------------------------------------------------------------
  // PATH B: Native Android Content URI (MediaStore Local Video/Photo)
  // ------------------------------------------------------------------
  if (item.contentUri && isNativeAndroid()) {
    try {
      return await enqueueThumbJob(async () => {
        const hdr = await deviceReadHeader(item.contentUri!, 65536);
        if (signal?.aborted) {
          return {
            mediaStatus: 'pending' as MediaValidationStatus,
            detectedMime: item.mime,
            detectedSignature: 'Dibatalkan',
            thumbBlob: null,
          };
        }

        const headerBuf = hdr.base64Data ? base64ToArrayBuffer(hdr.base64Data) : new ArrayBuffer(0);
        const magic = await runInspectMagicOffThread(headerBuf, item.name, item.mime);

        if (magic.mediaStatus === 'pending') {
          return {
            mediaStatus: 'thumb_error' as MediaValidationStatus,
            detectedMime: magic.detectedMime,
            detectedSignature: magic.detectedSignature,
            thumbBlob: null,
          };
        }

        if (magic.mediaStatus === 'disguised_archive' || magic.mediaStatus === 'non_media') {
          const rec: ThumbnailCacheRecord = {
            itemId: cacheKey,
            thumbBlob: null,
            mediaStatus: magic.mediaStatus,
            detectedMime: magic.detectedMime,
            detectedSignature: magic.detectedSignature,
            updatedAt: Date.now(),
          };
          await putThumbnailCache(rec).catch(() => undefined);
          return {
            mediaStatus: rec.mediaStatus,
            detectedMime: rec.detectedMime,
            detectedSignature: rec.detectedSignature,
            thumbBlob: null,
          };
        }

        const nativeThumb = await deviceGetThumb(item.contentUri!, 360).catch(() => ({
          dataUrl: '',
        }));
        const thumbBlob = nativeThumb.dataUrl ? await dataUrlToBlob(nativeThumb.dataUrl) : null;
        if (!thumbBlob) {
          return {
            mediaStatus: 'thumb_error' as MediaValidationStatus,
            detectedMime: magic.detectedMime,
            detectedSignature: 'Gagal Memuat Thumbnail (Timeout/Decoder)',
            durationSec: item.durationSec,
            width: item.width,
            height: item.height,
            thumbBlob: null,
          };
        }

        const rec: ThumbnailCacheRecord = {
          itemId: cacheKey,
          thumbBlob,
          mediaStatus: magic.mediaStatus,
          detectedMime: magic.detectedMime,
          detectedSignature: magic.detectedSignature,
          durationSec: item.durationSec,
          width: item.width,
          height: item.height,
          updatedAt: Date.now(),
        };
        await putThumbnailCache(rec).catch(() => undefined);
        return {
          mediaStatus: rec.mediaStatus,
          detectedMime: rec.detectedMime,
          detectedSignature: rec.detectedSignature,
          durationSec: rec.durationSec,
          width: rec.width,
          height: rec.height,
          thumbBlob: rec.thumbBlob,
        };
      }, signal);
    } catch {
      return {
        mediaStatus: 'thumb_error',
        detectedMime: item.mime || 'application/octet-stream',
        detectedSignature: 'Gagal Memuat Thumbnail (Timeout/Akses Lokal)',
        thumbBlob: null,
      };
    }
  }

  // ------------------------------------------------------------------
  // PATH C: Native Android TDLib Stream (Peek >= 32 bytes chunk first!)
  // ------------------------------------------------------------------
  if (item.source === 'tdlib' && item.tdFileId && isNativeAndroid()) {
    try {
      return await enqueueThumbJob(async () => {
        const peek = await tdPeekFileHeader(item.tdFileId!, 65536);
        if (signal?.aborted) {
          return {
            mediaStatus: 'pending' as MediaValidationStatus,
            detectedMime: item.mime,
            detectedSignature: 'Dibatalkan',
            thumbBlob: null,
          };
        }

        if (!peek.ok || !peek.base64Data) {
          return {
            mediaStatus: 'thumb_error' as MediaValidationStatus,
            detectedMime: item.mime || 'video/mp4',
            detectedSignature: peek.error || 'Gagal Memuat Thumbnail (Timeout/Jaringan)',
            durationSec: item.durationSec,
            thumbBlob: null,
          };
        }

        const headerBuf = base64ToArrayBuffer(peek.base64Data);
        const magic = await runInspectMagicOffThread(headerBuf, item.name, item.mime);

        if (magic.mediaStatus === 'pending') {
          return {
            mediaStatus: 'thumb_error' as MediaValidationStatus,
            detectedMime: magic.detectedMime,
            detectedSignature: magic.detectedSignature,
            thumbBlob: null,
          };
        }

        if (magic.mediaStatus === 'disguised_archive' || magic.mediaStatus === 'non_media') {
          const rec: ThumbnailCacheRecord = {
            itemId: cacheKey,
            thumbBlob: null,
            mediaStatus: magic.mediaStatus,
            detectedMime: magic.detectedMime,
            detectedSignature: magic.detectedSignature,
            updatedAt: Date.now(),
          };
          await putThumbnailCache(rec).catch(() => undefined);
          return {
            mediaStatus: rec.mediaStatus,
            detectedMime: rec.detectedMime,
            detectedSignature: rec.detectedSignature,
            thumbBlob: null,
          };
        }

        const isVideo = magic.mediaStatus === 'verified_video';
        let thumbPath = peek.localPath || '';
        const shouldFetchFull =
          Boolean(options?.forceRetry) ||
          (!peek.isComplete &&
            item.sizeBytes > 0 &&
            ((!isVideo && item.sizeBytes <= 8 * 1024 * 1024) ||
              (isVideo && item.sizeBytes <= 16 * 1024 * 1024)));

        let extRes: { dataUrl: string; width?: number; height?: number; durationSec?: number } =
          thumbPath
            ? await deviceExtractLocalThumb(thumbPath, isVideo, 360).catch(() => ({ dataUrl: '' }))
            : { dataUrl: '' };

        if (!extRes.dataUrl && shouldFetchFull) {
          const dl = await tdDownloadFile({
            fileId: item.tdFileId!,
            fileName: item.name,
            mimeType: magic.detectedMime,
          }).catch(() => null);
          if (dl?.localPath) {
            thumbPath = dl.localPath;
            extRes = await deviceExtractLocalThumb(thumbPath, isVideo, 360).catch(() => ({
              dataUrl: '',
            }));
          }
        }

        const thumbBlob = extRes.dataUrl ? await dataUrlToBlob(extRes.dataUrl) : null;
        if (!thumbBlob) {
          return {
            mediaStatus: 'thumb_error' as MediaValidationStatus,
            detectedMime: magic.detectedMime,
            detectedSignature: isVideo
              ? `${magic.detectedSignature} · File cloud belum terunduh penuh`
              : 'File cloud belum terunduh penuh',
            durationSec: item.durationSec,
            thumbBlob: null,
          };
        }

        const rec: ThumbnailCacheRecord = {
          itemId: cacheKey,
          thumbBlob,
          mediaStatus: magic.mediaStatus,
          detectedMime: magic.detectedMime,
          detectedSignature: magic.detectedSignature,
          durationSec: extRes.durationSec || item.durationSec,
          width: extRes.width || item.width,
          height: extRes.height || item.height,
          updatedAt: Date.now(),
        };
        await putThumbnailCache(rec).catch(() => undefined);
        return {
          mediaStatus: rec.mediaStatus,
          detectedMime: rec.detectedMime,
          detectedSignature: rec.detectedSignature,
          durationSec: rec.durationSec,
          width: rec.width,
          height: rec.height,
          thumbBlob: rec.thumbBlob,
        };
      }, signal);
    } catch {
      return {
        mediaStatus: 'thumb_error',
        detectedMime: item.mime || 'video/mp4',
        detectedSignature: 'Gagal Memuat Thumbnail (Timeout/Jaringan)',
        durationSec: item.durationSec,
        thumbBlob: null,
      };
    }
  }

  // ------------------------------------------------------------------
  // PATH D: Remote Metadata-Only (Web preview without local blob yet)
  // Never mislabel un-downloaded cloud video/photo as 'non_media'!
  // ------------------------------------------------------------------
  if (item.source === 'github' && item.remoteExtra && kind === 'photo') {
    return {
      mediaStatus: 'verified_photo',
      detectedMime: item.mime || 'image/jpeg',
      detectedSignature: 'Gambar Remote GitHub',
      thumbBlob: null,
    };
  }
  if (item.source === 'gphotos' && item.remoteExtra && (kind === 'photo' || kind === 'video')) {
    return {
      mediaStatus: kind === 'video' ? 'verified_video' : 'verified_photo',
      detectedMime: item.mime,
      detectedSignature: 'Media Google Photos',
      thumbBlob: null,
    };
  }
  if (item.mediaStatus === 'disguised_archive') {
    return {
      mediaStatus: 'disguised_archive',
      detectedMime: item.detectedMime ?? 'application/zip',
      detectedSignature: item.detectedSignature ?? 'Arsip menyamar sebagai media',
      thumbBlob: null,
    };
  }
  if (kind === 'photo' || kind === 'video') {
    return {
      mediaStatus: 'thumb_error',
      detectedMime: item.detectedMime ?? item.mime,
      detectedSignature:
        item.detectedSignature || 'Gagal Memuat Thumbnail (File cloud belum terunduh)',
      durationSec: item.durationSec,
      thumbBlob: null,
    };
  }

  return {
    mediaStatus: item.mediaStatus && item.mediaStatus !== 'pending' ? item.mediaStatus : 'non_media',
    detectedMime: item.detectedMime ?? item.mime,
    detectedSignature: item.detectedSignature ?? 'Berkas Non-Media',
    thumbBlob: null,
  };
}
