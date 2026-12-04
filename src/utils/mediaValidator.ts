import { MediaValidationStatus, NxItem } from '../types/nexora';
import { inspectMagicBytes, MagicCheckResult } from '../workers/nexoraWorker';
import { getBlob, getThumbnailCache, putThumbnailCache, ThumbnailCacheRecord } from './nexoraStorage';

let sharedWorker: Worker | null = null;
let workerFailed = false;
const pendingWorkerRequests = new Map<
  string,
  { resolve: (val: unknown) => void; reject: (err: Error) => void }
>();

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
  return new Promise<MagicCheckResult>((resolve) => {
    const timer = setTimeout(() => {
      pendingWorkerRequests.delete(id);
      resolve(inspectMagicBytes(buffer, fileName, claimedMime));
    }, 1500);
    pendingWorkerRequests.set(id, {
      resolve: (val) => {
        clearTimeout(timer);
        resolve(val as MagicCheckResult);
      },
      reject: () => {
        clearTimeout(timer);
        resolve(inspectMagicBytes(buffer, fileName, claimedMime));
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
      resolve(inspectMagicBytes(buffer, fileName, claimedMime));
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

async function generateImageThumbnail(
  blob: Blob,
  detectedMime: string
): Promise<{ thumbBlob: Blob | null; width?: number; height?: number }> {
  // SVG can be cached directly cleanly without raster failure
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
    }, 3000);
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
  thumbBlob: Blob | null;
  durationSec?: number;
  width?: number;
  height?: number;
}> {
  if (signal?.aborted) return { ok: false, thumbBlob: null };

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
      finish({ ok: false, thumbBlob: null });
    }, 3500);

    if (signal) {
      signal.addEventListener(
        'abort',
        () => finish({ ok: false, thumbBlob: null }),
        { once: true }
      );
    }

    video.onloadedmetadata = () => {
      if (video.videoWidth <= 0 || video.videoHeight <= 0) {
        // Container had no real video track (e.g. corrupt or audio-only or disguised file)
        finish({ ok: false, thumbBlob: null });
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
        finish({ ok: false, thumbBlob: null });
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
      finish({ ok: false, thumbBlob: null });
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

/**
 * Validates file header magic bytes + track metadata BEFORE generating any thumbnail.
 * Disguised archives like .zip.mp4 never touch <video> and always yield thumbBlob: null.
 */
export async function validateAndCacheMedia(
  item: NxItem,
  providedBlob?: Blob | null,
  signal?: AbortSignal
): Promise<InspectedMediaMeta> {
  if (item.isFolder) {
    return {
      mediaStatus: 'non_media',
      detectedMime: 'inode/directory',
      detectedSignature: 'Folder Virtual',
      thumbBlob: null,
    };
  }

  // 1. Check thumbnail/validation cache first
  const cached = await getThumbnailCache(item.id).catch(() => null);
  if (cached) {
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

  const blob = providedBlob ?? (await getBlob(item.id).catch(() => null));
  if (!blob) {
    // Remote metadata-only item without local blob yet: inspect filename safely
    const lower = item.name.toLowerCase();
    if (/\.(zip|rar|7z|tar|gz|apk)\.(mp4|mov|mkv|avi|jpg|png)$/i.test(lower)) {
      return {
        mediaStatus: 'disguised_archive',
        detectedMime: 'application/zip',
        detectedSignature: 'Ekstensi ganda arsip menyamar sebagai media',
        thumbBlob: null,
      };
    }
    if (item.source === 'github' && item.mime.startsWith('image/')) {
      return {
        mediaStatus: 'verified_photo',
        detectedMime: item.mime,
        detectedSignature: 'Gambar Remote GitHub',
        thumbBlob: null,
      };
    }
    return {
      mediaStatus: item.mediaStatus ?? 'non_media',
      detectedMime: item.detectedMime ?? item.mime,
      detectedSignature: item.detectedSignature ?? 'Metadata Remote',
      thumbBlob: null,
    };
  }

  // 2. Read header slice (first 64 KB) for fast magic-byte + track atom check in Web Worker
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

  // 3. NON-MEDIA / DISGUISED ARCHIVE (.zip.mp4, .rar.mp4, .apk.mp4, .pdf, .txt, etc.)
  // Strictly skip thumbnail generation & video decoding!
  if (magic.mediaStatus === 'disguised_archive' || magic.mediaStatus === 'non_media') {
    const rec: ThumbnailCacheRecord = {
      itemId: item.id,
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

  // 4. VERIFIED PHOTO -> generate cached crisp thumbnail
  if (magic.mediaStatus === 'verified_photo') {
    const imgRes = await generateImageThumbnail(blob, magic.detectedMime);
    const finalStatus: MediaValidationStatus = imgRes.thumbBlob ? 'verified_photo' : 'non_media';
    const rec: ThumbnailCacheRecord = {
      itemId: item.id,
      thumbBlob: imgRes.thumbBlob,
      mediaStatus: finalStatus,
      detectedMime: magic.detectedMime,
      detectedSignature: imgRes.thumbBlob
        ? magic.detectedSignature
        : 'Gambar rusak / tidak dapat didekode',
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
  }

  // 5. VERIFIED VIDEO -> validate real video track & extract frame asynchronously
  const vidRes = await generateVerifiedVideoThumbnail(blob, signal);
  if (!vidRes.ok) {
    // Header claimed video container, but no decodable video track exists -> never show broken player!
    const rec: ThumbnailCacheRecord = {
      itemId: item.id,
      thumbBlob: null,
      mediaStatus: 'non_media',
      detectedMime: magic.detectedMime,
      detectedSignature: `${magic.detectedSignature} · Tanpa track video valid`,
      updatedAt: Date.now(),
    };
    await putThumbnailCache(rec).catch(() => undefined);
    return {
      mediaStatus: 'non_media',
      detectedMime: magic.detectedMime,
      detectedSignature: rec.detectedSignature,
      thumbBlob: null,
    };
  }

  const rec: ThumbnailCacheRecord = {
    itemId: item.id,
    thumbBlob: vidRes.thumbBlob,
    mediaStatus: 'verified_video',
    detectedMime: magic.detectedMime,
    detectedSignature: magic.detectedSignature,
    durationSec: vidRes.durationSec,
    width: vidRes.width,
    height: vidRes.height,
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
}
