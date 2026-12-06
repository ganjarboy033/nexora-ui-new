import JSZip from 'jszip';
import { ChannelIndexRecord, MediaValidationStatus } from '../types/nexora';

const DB_NAME = 'nexora_cloud_v2';
const DB_VERSION = 3;
const STORE_BLOBS = 'blobs';
const STORE_THUMBS = 'thumbnails';
const STORE_INDEXES = 'channel_indexes';
const STORE_CRYPTO_KEYS = 'crypto_keys';
const STORE_VAULT = 'secure_vault';
const STORE_BG_SYNC_QUEUE = 'bg_sync_queue';

export interface BgSyncTransferJob {
  id: string;
  itemId: string;
  kind: 'upload' | 'download';
  targetSource: 'gdrive' | 'gphotos' | 'github' | 'tdlib' | 'lokal';
  fileName: string;
  mime: string;
  folder: string;
  sizeBytes: number;
  accessToken?: string;
  githubRepo?: string;
  githubBranch?: string;
  githubToken?: string;
  githubApiBase?: string;
  githubPath?: string;
  downloadUrl?: string;
  remoteId?: string;
  botToken?: string;
  chatId?: number;
  status: 'queued' | 'running' | 'completed' | 'failed';
  errorMessage?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ThumbnailCacheRecord {
  itemId: string;
  thumbBlob: Blob | null;
  mediaStatus: MediaValidationStatus;
  detectedMime: string;
  detectedSignature: string;
  durationSec?: number;
  width?: number;
  height?: number;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openNexoraDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
      if (!db.objectStoreNames.contains(STORE_THUMBS)) {
        db.createObjectStore(STORE_THUMBS, { keyPath: 'itemId' });
      }
      if (!db.objectStoreNames.contains(STORE_INDEXES)) {
        db.createObjectStore(STORE_INDEXES, { keyPath: 'indexKey' });
      }
      if (!db.objectStoreNames.contains(STORE_CRYPTO_KEYS)) {
        db.createObjectStore(STORE_CRYPTO_KEYS);
      }
      if (!db.objectStoreNames.contains(STORE_VAULT)) {
        db.createObjectStore(STORE_VAULT);
      }
      if (!db.objectStoreNames.contains(STORE_BG_SYNC_QUEUE)) {
        db.createObjectStore(STORE_BG_SYNC_QUEUE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

// ======================================================================
// Binary Blob Storage
// ======================================================================

export async function putBlob(id: string, blob: Blob): Promise<void> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    tx.objectStore(STORE_BLOBS).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getBlob(id: string): Promise<Blob | null> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(id);
    req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteBlob(id: string): Promise<void> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_BLOBS, STORE_THUMBS], 'readwrite');
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.objectStore(STORE_THUMBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllBlobs(): Promise<void> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_BLOBS, STORE_THUMBS], 'readwrite');
    tx.objectStore(STORE_BLOBS).clear();
    tx.objectStore(STORE_THUMBS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

const WALLPAPER_BLOB_KEY = '__nx_custom_wallpaper_v1__';

export async function saveCustomWallpaper(blob: Blob): Promise<void> {
  await putBlob(WALLPAPER_BLOB_KEY, blob);
}

export async function loadCustomWallpaper(): Promise<Blob | null> {
  return getBlob(WALLPAPER_BLOB_KEY);
}

export async function clearCustomWallpaper(): Promise<void> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    tx.objectStore(STORE_BLOBS).delete(WALLPAPER_BLOB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ======================================================================
// Thumbnail & Media Validation Cache
// ======================================================================

export async function putThumbnailCache(rec: ThumbnailCacheRecord): Promise<void> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_THUMBS, 'readwrite');
    tx.objectStore(STORE_THUMBS).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getThumbnailCache(itemId: string): Promise<ThumbnailCacheRecord | null> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_THUMBS, 'readonly');
    const req = tx.objectStore(STORE_THUMBS).get(itemId);
    req.onsuccess = () => resolve((req.result as ThumbnailCacheRecord | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteThumbnailCache(itemId: string): Promise<void> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_THUMBS, 'readwrite');
    tx.objectStore(STORE_THUMBS).delete(itemId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ======================================================================
// Isolated Channel Index Table (Multi-Index per source_id / channel_id)
// ======================================================================

export async function saveChannelIndex(record: ChannelIndexRecord): Promise<void> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_INDEXES, 'readwrite');
    tx.objectStore(STORE_INDEXES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAllChannelIndexes(): Promise<ChannelIndexRecord[]> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_INDEXES, 'readonly');
    const req = tx.objectStore(STORE_INDEXES).getAll();
    req.onsuccess = () => resolve((req.result as ChannelIndexRecord[] | undefined) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteChannelIndex(indexKey: string): Promise<void> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_INDEXES, 'readwrite');
    tx.objectStore(STORE_INDEXES).delete(indexKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ======================================================================
// Device-Encrypted Credential & Config Vault (No Startup Prompt Needed)
// ======================================================================

async function getOrCreateDeviceAesKey(): Promise<CryptoKey | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const db = await openNexoraDb();
  const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_CRYPTO_KEYS, 'readonly');
    const req = tx.objectStore(STORE_CRYPTO_KEYS).get('device_master_key');
    req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
    req.onerror = () => reject(req.error);
  });
  if (existing) return existing;

  const key = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CRYPTO_KEYS, 'readwrite');
    tx.objectStore(STORE_CRYPTO_KEYS).put(key, 'device_master_key');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return key;
}

export async function saveEncryptedVault(vaultKey: string, payload: unknown): Promise<void> {
  const db = await openNexoraDb();
  const key = await getOrCreateDeviceAesKey();
  const raw = JSON.stringify(payload);
  let stored: unknown;
  if (key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      new TextEncoder().encode(raw)
    );
    stored = {
      encrypted: true,
      iv: Array.from(iv),
      data: Array.from(new Uint8Array(encrypted)),
      updatedAt: Date.now(),
    };
  } else {
    stored = { encrypted: false, raw, updatedAt: Date.now() };
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_VAULT, 'readwrite');
    tx.objectStore(STORE_VAULT).put(stored, vaultKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadEncryptedVault<T>(vaultKey: string): Promise<T | null> {
  const db = await openNexoraDb();
  const rec = await new Promise<
    | { encrypted: boolean; iv?: number[]; data?: number[]; raw?: string }
    | undefined
  >((resolve, reject) => {
    const tx = db.transaction(STORE_VAULT, 'readonly');
    const req = tx.objectStore(STORE_VAULT).get(vaultKey);
    req.onsuccess = () =>
      resolve(
        req.result as
          | { encrypted: boolean; iv?: number[]; data?: number[]; raw?: string }
          | undefined
      );
    req.onerror = () => reject(req.error);
  });
  if (!rec) return null;
  if (!rec.encrypted && rec.raw) {
    return JSON.parse(rec.raw) as T;
  }
  const key = await getOrCreateDeviceAesKey();
  if (!key || !rec.iv || !rec.data) return null;
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(rec.iv) as BufferSource },
    key,
    new Uint8Array(rec.data) as BufferSource
  );
  return JSON.parse(new TextDecoder().decode(decrypted)) as T;
}

// ======================================================================
// Hashing, ZIP & AES-GCM .nexora Backup Helpers
// ======================================================================

export async function computeSha256(data: ArrayBuffer | Uint8Array | Blob): Promise<string> {
  const buffer = data instanceof Blob ? await data.arrayBuffer() : data;
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer as BufferSource);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface ExtractedZipEntry {
  name: string;
  relativeFolder: string;
  blob: Blob;
  sizeBytes: number;
  sha256: string;
}

export async function extractZipBlob(zipBlob: Blob, maxEntries = 100): Promise<ExtractedZipEntry[]> {
  const zip = await JSZip.loadAsync(zipBlob);
  const results: ExtractedZipEntry[] = [];
  const entries = Object.values(zip.files);
  for (const entry of entries) {
    if (entry.dir) continue;
    const sanitized = entry.name
      .replace(/\\/g, '/')
      .split('/')
      .filter((seg) => seg && seg !== '.' && seg !== '..')
      .join('/');
    if (!sanitized) continue;
    if (results.length >= maxEntries) break;
    const blob = await entry.async('blob');
    const sha256 = await computeSha256(blob);
    const lastSlash = sanitized.lastIndexOf('/');
    const name = lastSlash >= 0 ? sanitized.slice(lastSlash + 1) : sanitized;
    const relativeFolder = lastSlash >= 0 ? sanitized.slice(0, lastSlash) : '';
    results.push({
      name,
      relativeFolder,
      blob,
      sizeBytes: blob.size,
      sha256,
    });
  }
  return results;
}

export async function createZipFromBlobs(
  files: Array<{ path: string; blob: Blob }>
): Promise<Blob> {
  const zip = new JSZip();
  for (const f of files) {
    zip.file(f.path, f.blob);
  }
  return zip.generateAsync({ type: 'blob' });
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 120000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encodeBackupPayload(
  payload: Record<string, unknown>,
  passphrase?: string
): Promise<string> {
  const rawJson = JSON.stringify(payload, null, 2);
  if (!passphrase || !passphrase.trim()) {
    return rawJson;
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    new TextEncoder().encode(rawJson)
  );
  return JSON.stringify(
    {
      format: 'nexora-backup-v1',
      encrypted: true,
      kdf: 'PBKDF2-SHA256',
      cipher: 'AES-256-GCM',
      salt: toBase64(salt),
      iv: toBase64(iv),
      ciphertext: toBase64(new Uint8Array(encrypted)),
    },
    null,
    2
  );
}

export async function decodeBackupPayload(
  rawText: string,
  passphrase?: string
): Promise<Record<string, unknown>> {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  if (!parsed.encrypted) {
    return parsed;
  }
  if (!passphrase || !passphrase.trim()) {
    throw new Error('File backup terenkripsi. Masukkan passphrase untuk membuka.');
  }
  const salt = fromBase64(String(parsed.salt ?? ''));
  const iv = fromBase64(String(parsed.iv ?? ''));
  const ciphertext = fromBase64(String(parsed.ciphertext ?? ''));
  const key = await deriveKey(passphrase, salt);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );
  return JSON.parse(new TextDecoder().decode(decrypted)) as Record<string, unknown>;
}

export function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ======================================================================
// Background Sync Queue Storage (Service Worker + Offline Persistence)
// ======================================================================

export async function enqueueBgSyncJob(job: BgSyncTransferJob): Promise<void> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BG_SYNC_QUEUE, 'readwrite');
    tx.objectStore(STORE_BG_SYNC_QUEUE).put(job);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listBgSyncJobs(): Promise<BgSyncTransferJob[]> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BG_SYNC_QUEUE, 'readonly');
    const req = tx.objectStore(STORE_BG_SYNC_QUEUE).getAll();
    req.onsuccess = () => resolve((req.result as BgSyncTransferJob[] | undefined) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function updateBgSyncJob(job: BgSyncTransferJob): Promise<void> {
  await enqueueBgSyncJob(job);
}

export async function removeBgSyncJob(id: string): Promise<void> {
  const db = await openNexoraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BG_SYNC_QUEUE, 'readwrite');
    tx.objectStore(STORE_BG_SYNC_QUEUE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

