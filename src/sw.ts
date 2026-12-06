/// <reference lib="es2022" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';

interface PrecacheEntry {
  revision: string | null;
  url: string;
}

interface SwWindowClient {
  url: string;
  focus(): Promise<SwWindowClient>;
  postMessage(message: unknown): void;
}

interface SwClients {
  claim(): Promise<void>;
  matchAll(options?: { type?: 'window' | 'worker' | 'sharedworker' | 'all'; includeUncontrolled?: boolean }): Promise<SwWindowClient[]>;
  openWindow(url: string): Promise<SwWindowClient | null>;
}

interface SwRegistration {
  showNotification(title: string, options?: NotificationOptions): Promise<void>;
}

interface SwExtendableEvent extends Event {
  waitUntil(f: Promise<unknown>): void;
}

interface SwSyncEvent extends SwExtendableEvent {
  tag: string;
}

interface SwNotificationEvent extends SwExtendableEvent {
  notification: Notification;
  action: string;
}

interface SwMessageEvent extends SwExtendableEvent {
  data: unknown;
}

interface SwGlobalScope {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
  location: Location;
  registration: SwRegistration;
  clients: SwClients;
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install', listener: (ev: SwExtendableEvent) => void): void;
  addEventListener(type: 'activate', listener: (ev: SwExtendableEvent) => void): void;
  addEventListener(type: 'sync', listener: (ev: SwSyncEvent) => void): void;
  addEventListener(type: 'notificationclick', listener: (ev: SwNotificationEvent) => void): void;
  addEventListener(type: 'message', listener: (ev: SwMessageEvent) => void): void;
}

const sw = self as unknown as SwGlobalScope;

const DB_NAME = 'nexora_cloud_v2';
const DB_VERSION = 3;
const STORE_BLOBS = 'blobs';
const STORE_BG_SYNC_QUEUE = 'bg_sync_queue';
const SYNC_TAG = 'nexora-background-transfers';

interface StoredBgJob {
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

// Workbox precache + offline SPA navigation fallback
cleanupOutdatedCaches();
const manifestEntries = (self as unknown as SwGlobalScope).__WB_MANIFEST || [];
precacheAndRoute(manifestEntries);

try {
  const navHandler = createHandlerBoundToURL('/index.html');
  const navRoute = new NavigationRoute(navHandler, {
    denylist: [/^\/api\//, /^\/sw\.js$/],
  });
  registerRoute(navRoute);
} catch {
  // Dev mode fallback when /index.html is not in precache manifest
}

registerRoute(
  ({ request }) => request.destination === 'image' || request.destination === 'font',
  new CacheFirst({
    cacheName: 'nexora-media-assets-v1',
  })
);

registerRoute(
  ({ request, url }) =>
    url.origin === sw.location.origin &&
    (request.destination === 'script' || request.destination === 'style'),
  new NetworkFirst({
    cacheName: 'nexora-app-shell-v1',
  })
);

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
      if (!db.objectStoreNames.contains(STORE_BG_SYNC_QUEUE)) {
        db.createObjectStore(STORE_BG_SYNC_QUEUE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function listJobs(db: IDBDatabase): Promise<StoredBgJob[]> {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(STORE_BG_SYNC_QUEUE)) {
      resolve([]);
      return;
    }
    const tx = db.transaction(STORE_BG_SYNC_QUEUE, 'readonly');
    const req = tx.objectStore(STORE_BG_SYNC_QUEUE).getAll();
    req.onsuccess = () => resolve((req.result as StoredBgJob[] | undefined) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function putJob(db: IDBDatabase, job: StoredBgJob): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BG_SYNC_QUEUE, 'readwrite');
    tx.objectStore(STORE_BG_SYNC_QUEUE).put(job);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteJob(db: IDBDatabase, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BG_SYNC_QUEUE, 'readwrite');
    tx.objectStore(STORE_BG_SYNC_QUEUE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getStoredBlob(db: IDBDatabase, itemId: string): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(itemId);
    req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function putStoredBlob(db: IDBDatabase, itemId: string, blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    tx.objectStore(STORE_BLOBS).put(blob, itemId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function executeTransferJob(db: IDBDatabase, job: StoredBgJob): Promise<void> {
  if (job.kind === 'upload') {
    const blob = await getStoredBlob(db, job.itemId);
    if (!blob) {
      throw new Error('Blob lokal tidak ditemukan di IndexedDB.');
    }

    if (job.targetSource === 'gdrive' && job.accessToken) {
      const boundary = `nexora_${Date.now()}`;
      const metaPart = JSON.stringify({ name: job.fileName });
      const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metaPart}\r\n--${boundary}\r\nContent-Type: ${job.mime || 'application/octet-stream'}\r\n\r\n`;
      const tail = `\r\n--${boundary}--`;
      const body = new Blob([head, blob, tail]);
      const res = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${job.accessToken}`,
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body,
        }
      );
      if (!res.ok) {
        throw new Error(`Google Drive HTTP ${res.status}`);
      }
      return;
    }

    if (job.targetSource === 'github' && job.githubToken && job.githubRepo) {
      const apiBase = (job.githubApiBase || 'https://api.github.com').replace(/\/+$/, '');
      const cleanPath = (job.githubPath || job.fileName)
        .split('/')
        .filter(Boolean)
        .map((s) => encodeURIComponent(s))
        .join('/');
      const branch = job.githubBranch || 'main';
      const content = await blobToBase64(blob);
      const res = await fetch(`${apiBase}/repos/${job.githubRepo}/contents/${cleanPath}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${job.githubToken}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: `Background sync ${job.fileName}`,
          content,
          branch,
        }),
      });
      if (!res.ok) {
        throw new Error(`GitHub HTTP ${res.status}`);
      }
      return;
    }

    if (job.targetSource === 'tdlib' && job.botToken && job.chatId !== undefined) {
      const form = new FormData();
      form.append('chat_id', String(job.chatId));
      form.append('caption', `Nexora Cloud Sync: ${job.fileName}`);
      form.append('document', blob, job.fileName);
      const res = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(job.botToken)}/sendDocument`,
        {
          method: 'POST',
          body: form,
        }
      );
      if (!res.ok) {
        throw new Error(`Telegram Bot API HTTP ${res.status}`);
      }
      return;
    }

    throw new Error('Kredensial latar belakang belum siap.');
  }

  // Download job
  if (job.kind === 'download') {
    const url =
      job.downloadUrl ||
      (job.targetSource === 'gdrive' && job.remoteId
        ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(job.remoteId)}?alt=media`
        : '');
    if (!url) {
      throw new Error('URL unduhan latar belakang tidak tersedia.');
    }
    const headers: Record<string, string> = {};
    if (job.accessToken) headers.Authorization = `Bearer ${job.accessToken}`;
    else if (job.githubToken) headers.Authorization = `Bearer ${job.githubToken}`;
    const res = await fetch(url, { headers });
    if (!res.ok) {
      throw new Error(`Unduhan HTTP ${res.status}`);
    }
    const downloaded = await res.blob();
    await putStoredBlob(db, job.itemId, downloaded);
  }
}

async function broadcastStatus(payload: Record<string, unknown>): Promise<void> {
  const windowClients = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of windowClients) {
    client.postMessage(payload);
  }
}

async function notifyUser(title: string, body: string): Promise<void> {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
      return;
    }
    await sw.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: 'nexora-transfer-status',
    });
  } catch {
    // Notification permission might not be granted in this browser context
  }
}

async function processBackgroundQueue(): Promise<void> {
  const db = await openDb();
  const jobs = await listJobs(db);
  const pending = jobs.filter((j) => j.status === 'queued' || j.status === 'failed');
  if (pending.length === 0) return;

  let succeeded = 0;
  let failed = 0;

  for (const job of pending) {
    try {
      await putJob(db, { ...job, status: 'running', updatedAt: Date.now() });
      await executeTransferJob(db, job);
      await deleteJob(db, job.id);
      succeeded++;
      await broadcastStatus({
        type: 'BG_SYNC_COMPLETED',
        jobId: job.id,
        itemId: job.itemId,
        kind: job.kind,
        targetSource: job.targetSource,
        fileName: job.fileName,
        status: 'completed',
      });
    } catch (err) {
      failed++;
      const errMsg = err instanceof Error ? err.message : 'Gagal sinkronisasi latar belakang';
      await putJob(db, {
        ...job,
        status: 'failed',
        errorMessage: errMsg,
        updatedAt: Date.now(),
      });
      await broadcastStatus({
        type: 'BG_SYNC_COMPLETED',
        jobId: job.id,
        itemId: job.itemId,
        kind: job.kind,
        targetSource: job.targetSource,
        fileName: job.fileName,
        status: 'failed',
        errorMessage: errMsg,
      });
    }
  }

  if (succeeded > 0) {
    await notifyUser(
      'Nexora Cloud Selesai',
      `${succeeded} transfer latar belakang berhasil diselesaikan.${failed > 0 ? ` (${failed} menunggu ulang)` : ''}`
    );
  }
}

sw.addEventListener('install', (event) => {
  event.waitUntil(sw.skipWaiting());
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(sw.clients.claim());
});

sw.addEventListener('sync', (event) => {
  if (event.tag === SYNC_TAG) {
    event.waitUntil(processBackgroundQueue());
  }
});

sw.addEventListener('message', (event) => {
  const data = event.data as { type?: string } | undefined;
  if (!data) return;
  if (data.type === 'SKIP_WAITING') {
    event.waitUntil(sw.skipWaiting());
  } else if (data.type === 'RUN_BG_SYNC') {
    event.waitUntil(processBackgroundQueue());
  }
});

sw.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      if (list.length > 0) {
        return list[0].focus();
      }
      return sw.clients.openWindow('/');
    })
  );
});
