// Dedicated Web Worker for CPU-bound magic-byte inspection, SHA-256 hashing, and duplicate grouping
// Keeps the React UI thread < 50ms responsive at all times.

export interface MagicCheckResult {
  mediaStatus: 'verified_photo' | 'verified_video' | 'disguised_archive' | 'non_media';
  detectedMime: string;
  detectedSignature: string;
  hasVideoTrackHint: boolean;
}

function hexAt(bytes: Uint8Array, start: number, len: number): string {
  const end = Math.min(bytes.length, start + len);
  const parts: string[] = [];
  for (let i = start; i < end; i++) {
    parts.push(bytes[i].toString(16).toUpperCase().padStart(2, '0'));
  }
  return parts.join(' ');
}

function asciiAt(bytes: Uint8Array, start: number, len: number): string {
  const end = Math.min(bytes.length, start + len);
  let out = '';
  for (let i = start; i < end; i++) {
    const c = bytes[i];
    out += c >= 32 && c <= 126 ? String.fromCharCode(c) : '.';
  }
  return out;
}

function containsAscii(bytes: Uint8Array, needle: string): boolean {
  if (bytes.length < needle.length) return false;
  const target = Array.from(needle).map((c) => c.charCodeAt(0));
  outer: for (let i = 0; i <= bytes.length - target.length; i++) {
    for (let j = 0; j < target.length; j++) {
      if (bytes[i + j] !== target[j]) continue outer;
    }
    return true;
  }
  return false;
}

export function inspectMagicBytes(
  buffer: ArrayBuffer,
  fileName: string,
  claimedMime = ''
): MagicCheckResult {
  const bytes = new Uint8Array(buffer);
  const lower = fileName.toLowerCase();
  const claimsVideoOrPhoto =
    /\.(mp4|mov|mkv|webm|avi|m4v|3gp|jpg|jpeg|png|webp|gif|bmp|svg|avif|heic)$/i.test(lower) ||
    claimedMime.startsWith('video/') ||
    claimedMime.startsWith('image/');

  if (bytes.length < 4) {
    return {
      mediaStatus: 'non_media',
      detectedMime: 'application/octet-stream',
      detectedSignature: `Berkas kosong/terlalu kecil (${bytes.length} B)`,
      hasVideoTrackHint: false,
    };
  }

  // 1. ARCHIVE / EXECUTABLE / DOCUMENT MAGIC BYTES CHECK FIRST
  // Catches .zip.mp4, .rar.mp4, .apk.mp4, renamed archives immediately!
  const isZip =
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[2] === 0x05 && bytes[3] === 0x06) ||
      (bytes[2] === 0x07 && bytes[3] === 0x08));
  if (isZip) {
    const isApk = lower.includes('.apk');
    return {
      mediaStatus: claimsVideoOrPhoto ? 'disguised_archive' : 'non_media',
      detectedMime: isApk ? 'application/vnd.android.package-archive' : 'application/zip',
      detectedSignature: claimsVideoOrPhoto
        ? `${isApk ? 'APK' : 'Arsip ZIP'} asli (${hexAt(bytes, 0, 4)}) menyamar sebagai ekstensi media`
        : `${isApk ? 'APK' : 'Arsip ZIP'} (${hexAt(bytes, 0, 4)})`,
      hasVideoTrackHint: false,
    };
  }

  // RAR: 52 61 72 21 1A 07
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x61 &&
    bytes[2] === 0x72 &&
    bytes[3] === 0x21 &&
    bytes[4] === 0x1a &&
    bytes[5] === 0x07
  ) {
    return {
      mediaStatus: claimsVideoOrPhoto ? 'disguised_archive' : 'non_media',
      detectedMime: 'application/vnd.rar',
      detectedSignature: claimsVideoOrPhoto
        ? `Arsip RAR asli (Rar!) menyamar sebagai ekstensi media`
        : `Arsip RAR (52 61 72 21)`,
      hasVideoTrackHint: false,
    };
  }

  // 7z: 37 7A BC AF 27 1C
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x37 &&
    bytes[1] === 0x7a &&
    bytes[2] === 0xbc &&
    bytes[3] === 0xaf &&
    bytes[4] === 0x27 &&
    bytes[5] === 0x1c
  ) {
    return {
      mediaStatus: claimsVideoOrPhoto ? 'disguised_archive' : 'non_media',
      detectedMime: 'application/x-7z-compressed',
      detectedSignature: claimsVideoOrPhoto
        ? `Arsip 7z asli (37 7A BC AF) menyamar sebagai ekstensi media`
        : `Arsip 7-Zip (37 7A BC AF)`,
      hasVideoTrackHint: false,
    };
  }

  // GZIP: 1F 8B 08
  if (bytes[0] === 0x1f && bytes[1] === 0x8b && bytes[2] === 0x08) {
    return {
      mediaStatus: claimsVideoOrPhoto ? 'disguised_archive' : 'non_media',
      detectedMime: 'application/gzip',
      detectedSignature: claimsVideoOrPhoto
        ? `Arsip GZIP/TAR.GZ (1F 8B 08) menyamar sebagai ekstensi media`
        : `Arsip GZIP (1F 8B 08)`,
      hasVideoTrackHint: false,
    };
  }

  // PDF: %PDF
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return {
      mediaStatus: claimsVideoOrPhoto ? 'disguised_archive' : 'non_media',
      detectedMime: 'application/pdf',
      detectedSignature: 'Dokumen PDF (%PDF-)',
      hasVideoTrackHint: false,
    };
  }

  // EXE/DLL (MZ) or ELF (\x7fELF) or Android DEX (dex\n)
  if (
    (bytes[0] === 0x4d && bytes[1] === 0x5a) ||
    (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) ||
    (bytes[0] === 0x64 && bytes[1] === 0x65 && bytes[2] === 0x78 && bytes[3] === 0x0a)
  ) {
    return {
      mediaStatus: claimsVideoOrPhoto ? 'disguised_archive' : 'non_media',
      detectedMime: 'application/octet-stream',
      detectedSignature: `Biner Eksekusi (${hexAt(bytes, 0, 4)})`,
      hasVideoTrackHint: false,
    };
  }

  // 2. VERIFIED IMAGE MAGIC BYTES
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return {
      mediaStatus: 'verified_photo',
      detectedMime: 'image/jpeg',
      detectedSignature: 'JPEG Asli (FF D8 FF)',
      hasVideoTrackHint: false,
    };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return {
      mediaStatus: 'verified_photo',
      detectedMime: 'image/png',
      detectedSignature: 'PNG Asli (89 50 4E 47)',
      hasVideoTrackHint: false,
    };
  }

  // GIF: GIF87a / GIF89a
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return {
      mediaStatus: 'verified_photo',
      detectedMime: 'image/gif',
      detectedSignature: `GIF Asli (${asciiAt(bytes, 0, 6)})`,
      hasVideoTrackHint: false,
    };
  }

  // RIFF -> WEBP or AVI
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46
  ) {
    const fourcc = asciiAt(bytes, 8, 4);
    if (fourcc === 'WEBP') {
      return {
        mediaStatus: 'verified_photo',
        detectedMime: 'image/webp',
        detectedSignature: 'WebP Asli (RIFF/WEBP)',
        hasVideoTrackHint: false,
      };
    }
    if (fourcc === 'AVI ') {
      return {
        mediaStatus: 'verified_video',
        detectedMime: 'video/x-msvideo',
        detectedSignature: 'AVI Video Asli (RIFF/AVI)',
        hasVideoTrackHint: true,
      };
    }
  }

  // BMP: 42 4D
  if (bytes[0] === 0x42 && bytes[1] === 0x4d && bytes.length > 26) {
    return {
      mediaStatus: 'verified_photo',
      detectedMime: 'image/bmp',
      detectedSignature: 'Bitmap Asli (42 4D)',
      hasVideoTrackHint: false,
    };
  }

  // SVG: XML text containing <svg
  const headText = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.slice(0, Math.min(bytes.length, 512)))
    .trimStart();
  if (
    headText.startsWith('<svg') ||
    (headText.startsWith('<?xml') && headText.includes('<svg'))
  ) {
    return {
      mediaStatus: 'verified_photo',
      detectedMime: 'image/svg+xml',
      detectedSignature: 'Vektor SVG Tervalidasi (<svg>)',
      hasVideoTrackHint: false,
    };
  }

  // 3. VERIFIED VIDEO MAGIC BYTES
  // ISO Base Media (MP4 / MOV / M4V / 3GP / AVIF / HEIC) -> "ftyp" at offset 4
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = asciiAt(bytes, 8, 4).trim();
    if (['avif', 'avis', 'heic', 'heix', 'mif1'].includes(brand.toLowerCase())) {
      return {
        mediaStatus: 'verified_photo',
        detectedMime: brand.toLowerCase().startsWith('avif') ? 'image/avif' : 'image/heic',
        detectedSignature: `Gambar ${brand.toUpperCase()} (ftyp${brand})`,
        hasVideoTrackHint: false,
      };
    }
    // Check if audio-only MP4 (M4A) vs video track
    if (brand === 'M4A' || brand === 'mp4a') {
      return {
        mediaStatus: 'non_media',
        detectedMime: 'audio/mp4',
        detectedSignature: `Audio M4A (ftyp${brand})`,
        hasVideoTrackHint: false,
      };
    }
    const hasVide =
      containsAscii(bytes, 'vide') ||
      containsAscii(bytes, 'avc1') ||
      containsAscii(bytes, 'hev1') ||
      containsAscii(bytes, 'hvc1') ||
      containsAscii(bytes, 'vp09') ||
      containsAscii(bytes, 'av01') ||
      containsAscii(bytes, 'mp4v');
    return {
      mediaStatus: 'verified_video',
      detectedMime: brand === 'qt' ? 'video/quicktime' : 'video/mp4',
      detectedSignature: `MP4/ISOBMFF Asli (ftyp${brand})${hasVide ? ' · Video Track' : ''}`,
      hasVideoTrackHint: hasVide || true,
    };
  }

  // EBML (WebM / Matroska MKV): 1A 45 DF A3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    const isWebm = containsAscii(bytes, 'webm');
    return {
      mediaStatus: 'verified_video',
      detectedMime: isWebm ? 'video/webm' : 'video/x-matroska',
      detectedSignature: isWebm
        ? 'WebM Video Asli (EBML 1A 45 DF A3)'
        : 'MKV Video Asli (EBML 1A 45 DF A3)',
      hasVideoTrackHint: true,
    };
  }

  // FLV: 46 4C 56 01
  if (bytes[0] === 0x46 && bytes[1] === 0x4c && bytes[2] === 0x56 && bytes[3] === 0x01) {
    return {
      mediaStatus: 'verified_video',
      detectedMime: 'video/x-flv',
      detectedSignature: 'FLV Video Asli (46 4C 56 01)',
      hasVideoTrackHint: true,
    };
  }

  // 4. Plain text or unknown binary claiming to be media
  return {
    mediaStatus: 'non_media',
    detectedMime: claimedMime && !claimsVideoOrPhoto ? claimedMime : 'application/octet-stream',
    detectedSignature: claimsVideoOrPhoto
      ? `Header bukan media asli (${hexAt(bytes, 0, 4)})`
      : `Berkas Non-Media (${hexAt(bytes, 0, 4)})`,
    hasVideoTrackHint: false,
  };
}

// Worker message loop
self.onmessage = async (event: MessageEvent) => {
  const { id, type, payload } = event.data as {
    id: string;
    type: 'inspect_magic' | 'sha256';
    payload: { buffer: ArrayBuffer; fileName?: string; claimedMime?: string };
  };

  try {
    if (type === 'inspect_magic') {
      const result = inspectMagicBytes(
        payload.buffer,
        payload.fileName ?? '',
        payload.claimedMime ?? ''
      );
      self.postMessage({ id, ok: true, result });
    } else if (type === 'sha256') {
      const digest = await crypto.subtle.digest('SHA-256', payload.buffer);
      const arr = new Uint8Array(digest);
      const hex = Array.from(arr)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      self.postMessage({ id, ok: true, result: hex });
    }
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : 'Worker error',
    });
  }
};
