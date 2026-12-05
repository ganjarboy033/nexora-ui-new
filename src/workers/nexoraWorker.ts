// Dedicated Web Worker for CPU-bound magic-byte inspection, SHA-256 hashing, and duplicate grouping
// Keeps the React UI thread < 50ms responsive at all times.

export interface MagicCheckResult {
  mediaStatus: 'pending' | 'verified_photo' | 'verified_video' | 'disguised_archive' | 'non_media';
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

function readUint32BE(bytes: Uint8Array, offset: number): number {
  if (offset + 4 > bytes.length) return 0;
  return (
    ((bytes[offset] << 24) >>> 0) +
    ((bytes[offset + 1] << 16) >>> 0) +
    ((bytes[offset + 2] << 8) >>> 0) +
    (bytes[offset + 3] >>> 0)
  );
}

/**
 * Parses ISO Base Media File Format (MP4/MOV/M4V/3GP/HEIC/AVIF) top-level boxes
 * so both standard `ftyp` at offset 4 AND `moov`/`wide`/`free` leading boxes are recognized accurately.
 */
function inspectIsoBmffAtoms(bytes: Uint8Array): {
  hasFtyp: boolean;
  hasMoov: boolean;
  ftypBrand: string;
} {
  let hasFtyp = false;
  let hasMoov = false;
  let ftypBrand = '';

  let offset = 0;
  let boxCount = 0;
  const knownContainerBoxes = new Set([
    'ftyp',
    'moov',
    'mdat',
    'free',
    'skip',
    'wide',
    'pnot',
    'uuid',
    'meta',
    'moof',
    'styp',
    'sidx',
  ]);

  while (offset + 8 <= bytes.length && boxCount < 24) {
    boxCount++;
    const size32 = readUint32BE(bytes, offset);
    const boxType = asciiAt(bytes, offset + 4, 4);

    if (boxType === 'ftyp') {
      hasFtyp = true;
      if (offset + 12 <= bytes.length) {
        ftypBrand = asciiAt(bytes, offset + 8, 4).trim();
      }
    } else if (boxType === 'moov') {
      hasMoov = true;
    }

    if (!knownContainerBoxes.has(boxType)) {
      break;
    }

    if (size32 === 0) {
      break;
    }
    let step = size32;
    if (size32 === 1 && offset + 16 <= bytes.length) {
      // 64-bit extended size (only high bytes matter if small enough to fit inside buffer)
      const hi = readUint32BE(bytes, offset + 8);
      const lo = readUint32BE(bytes, offset + 12);
      if (hi > 0) break;
      step = lo;
    }
    if (step < 8) break;
    if (offset + step >= bytes.length) break;
    offset += step;
  }

  // Fallback scan inside the read header slice in case `moov` or `ftyp` follows padding or partial offset
  if (!hasFtyp && bytes.length >= 16) {
    for (let i = 0; i <= Math.min(bytes.length - 12, 4096); i++) {
      if (
        bytes[i + 4] === 0x66 &&
        bytes[i + 5] === 0x74 &&
        bytes[i + 6] === 0x79 &&
        bytes[i + 7] === 0x70
      ) {
        const size = readUint32BE(bytes, i);
        if (size >= 16 && size <= 1024) {
          hasFtyp = true;
          ftypBrand = asciiAt(bytes, i + 8, 4).trim();
          break;
        }
      }
    }
  }
  if (!hasMoov && containsAscii(bytes, 'moov') && (containsAscii(bytes, 'mvhd') || containsAscii(bytes, 'trak'))) {
    hasMoov = true;
  }

  return { hasFtyp, hasMoov, ftypBrand };
}

export function inspectMagicBytes(
  buffer: ArrayBuffer,
  fileName: string,
  claimedMime = ''
): MagicCheckResult {
  const bytes = new Uint8Array(buffer);
  const lower = fileName.toLowerCase();
  const isMp4LikeName = /\.(mp4|mov|m4v|3gp)$/i.test(lower) || claimedMime === 'video/mp4' || claimedMime === 'video/quicktime';
  const claimsVideoOrPhoto =
    /\.(mp4|mov|mkv|webm|avi|m4v|3gp|flv|ts|wmv|jpg|jpeg|png|webp|gif|bmp|svg|avif|heic)$/i.test(lower) ||
    claimedMime.startsWith('video/') ||
    claimedMime.startsWith('image/');

  if (bytes.length < 4) {
    return {
      mediaStatus: claimsVideoOrPhoto ? 'pending' : 'non_media',
      detectedMime: claimedMime || 'application/octet-stream',
      detectedSignature: `Chunk awal belum terunduh penuh (${bytes.length} B)`,
      hasVideoTrackHint: false,
    };
  }

  // 1. EXPLICIT ARCHIVE / EXECUTABLE / DOCUMENT MAGIC BYTES CHECK FIRST
  // Catches .zip.mp4, .rar.mp4, .7z.mp4, .apk.mp4, .pdf.mp4 immediately!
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
        ? `${isApk ? 'APK' : 'Arsip ZIP'} asli (${hexAt(bytes, 0, 4)}) menyamar sebagai media`
        : `${isApk ? 'Arsip APK' : 'Arsip ZIP'} (${hexAt(bytes, 0, 4)})`,
      hasVideoTrackHint: false,
    };
  }

  // RAR4 & RAR5: 52 61 72 21 1A 07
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
        ? `Arsip RAR asli (52 61 72 21) menyamar sebagai media`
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
        ? `Arsip 7z asli (37 7A BC AF) menyamar sebagai media`
        : `Arsip 7-Zip (37 7A BC AF)`,
      hasVideoTrackHint: false,
    };
  }

  // GZIP: 1F 8B 08 | BZIP2: 42 5A 68 | XZ: FD 37 7A 58 5A 00
  if (
    (bytes[0] === 0x1f && bytes[1] === 0x8b && bytes[2] === 0x08) ||
    (bytes[0] === 0x42 && bytes[1] === 0x5a && bytes[2] === 0x68) ||
    (bytes.length >= 6 &&
      bytes[0] === 0xfd &&
      bytes[1] === 0x37 &&
      bytes[2] === 0x7a &&
      bytes[3] === 0x58 &&
      bytes[4] === 0x5a &&
      bytes[5] === 0x00)
  ) {
    return {
      mediaStatus: claimsVideoOrPhoto ? 'disguised_archive' : 'non_media',
      detectedMime: 'application/gzip',
      detectedSignature: claimsVideoOrPhoto
        ? `Arsip terkompresi (${hexAt(bytes, 0, 4)}) menyamar sebagai media`
        : `Arsip terkompresi (${hexAt(bytes, 0, 4)})`,
      hasVideoTrackHint: false,
    };
  }

  // TAR POSIX header: "ustar" at offset 257
  if (bytes.length >= 263 && asciiAt(bytes, 257, 5) === 'ustar') {
    return {
      mediaStatus: claimsVideoOrPhoto ? 'disguised_archive' : 'non_media',
      detectedMime: 'application/x-tar',
      detectedSignature: claimsVideoOrPhoto
        ? `Arsip TAR (ustar) menyamar sebagai media`
        : `Arsip TAR (ustar)`,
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

  // Require at least 32 bytes for full video/photo validation when file claims to be media
  // (Prevents truncated/partially-downloaded chunks from mislabeling real .mp4 as Non-Video!)
  if (bytes.length < 32) {
    const headShort = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trimStart();
    if (headShort.startsWith('<svg')) {
      return {
        mediaStatus: 'verified_photo',
        detectedMime: 'image/svg+xml',
        detectedSignature: 'Vektor SVG Tervalidasi (<svg>)',
        hasVideoTrackHint: false,
      };
    }
    return {
      mediaStatus: claimsVideoOrPhoto ? 'pending' : 'non_media',
      detectedMime: claimedMime || 'application/octet-stream',
      detectedSignature: claimsVideoOrPhoto
        ? `Menunggu minimal 32 byte chunk awal (${bytes.length} B)`
        : `Berkas kecil (${bytes.length} B)`,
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
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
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
  // ISO Base Media (MP4 / MOV / M4V / 3GP / AVIF / HEIC) -> verify valid `ftyp` OR `moov` atom
  const iso = inspectIsoBmffAtoms(bytes);
  if (iso.hasFtyp || iso.hasMoov) {
    const brandLower = iso.ftypBrand.toLowerCase();
    if (['avif', 'avis', 'heic', 'heix', 'mif1'].includes(brandLower)) {
      return {
        mediaStatus: 'verified_photo',
        detectedMime: brandLower.startsWith('avif') ? 'image/avif' : 'image/heic',
        detectedSignature: `Gambar ${iso.ftypBrand.toUpperCase()} (ftyp${iso.ftypBrand})`,
        hasVideoTrackHint: false,
      };
    }
    // Audio-only MP4 (M4A)
    if (brandLower === 'm4a' || brandLower === 'mp4a' || brandLower === 'm4b' || brandLower === 'm4p') {
      return {
        mediaStatus: 'non_media',
        detectedMime: 'audio/mp4',
        detectedSignature: `Audio M4A (ftyp${iso.ftypBrand})`,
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
    const atomTag = iso.hasFtyp
      ? `ftyp${iso.ftypBrand || 'mp4'}${iso.hasMoov ? '+moov' : ''}`
      : 'atom moov';
    return {
      mediaStatus: 'verified_video',
      detectedMime: brandLower === 'qt' ? 'video/quicktime' : 'video/mp4',
      detectedSignature: `MP4/ISOBMFF Asli (${atomTag})${hasVide ? ' · Video Track' : ''}`,
      hasVideoTrackHint: true,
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

  // MPEG-TS: 0x47 sync byte at 0 and 188 (and 376 if long enough)
  if (
    bytes.length >= 192 &&
    bytes[0] === 0x47 &&
    bytes[188] === 0x47 &&
    (bytes.length < 380 || bytes[376] === 0x47)
  ) {
    return {
      mediaStatus: 'verified_video',
      detectedMime: 'video/mp2t',
      detectedSignature: 'MPEG-TS Video Asli (0x47 sync)',
      hasVideoTrackHint: true,
    };
  }

  // ASF / WMV: 30 26 B2 75 8E 66 CF 11
  if (
    bytes[0] === 0x30 &&
    bytes[1] === 0x26 &&
    bytes[2] === 0xb2 &&
    bytes[3] === 0x75 &&
    bytes[4] === 0x8e &&
    bytes[5] === 0x66 &&
    bytes[6] === 0xcf &&
    bytes[7] === 0x11
  ) {
    return {
      mediaStatus: 'verified_video',
      detectedMime: 'video/x-ms-wmv',
      detectedSignature: 'WMV/ASF Video Asli (30 26 B2 75)',
      hasVideoTrackHint: true,
    };
  }

  // Ogg Video: OggS
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    const isTheoraOrOggVideo = containsAscii(bytes, 'theora') || containsAscii(bytes, 'vp8');
    if (isTheoraOrOggVideo) {
      return {
        mediaStatus: 'verified_video',
        detectedMime: 'video/ogg',
        detectedSignature: 'OGG Video Asli (OggS)',
        hasVideoTrackHint: true,
      };
    }
  }

  // 4. Plain text or invalid header (explicitly lacks ftyp/moov for MP4, or unrecognized binary)
  return {
    mediaStatus: 'non_media',
    detectedMime: claimedMime && !claimsVideoOrPhoto ? claimedMime : 'application/octet-stream',
    detectedSignature: isMp4LikeName
      ? `Bukan Video (tidak ada atom ftyp / moov valid · ${hexAt(bytes, 0, 8)})`
      : claimsVideoOrPhoto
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
