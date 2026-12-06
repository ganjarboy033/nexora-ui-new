import { registerSW } from 'virtual:pwa-register';
import { isNativeAndroid } from './nativeBridge';
import {
  BgSyncTransferJob,
  enqueueBgSyncJob,
  listBgSyncJobs,
  removeBgSyncJob,
} from './nexoraStorage';

export const BG_SYNC_TAG = 'nexora-background-transfers';

export interface SwBgSyncMessage {
  type: 'BG_SYNC_COMPLETED';
  jobId: string;
  itemId: string;
  kind: 'upload' | 'download';
  targetSource: 'gdrive' | 'gphotos' | 'github' | 'tdlib' | 'lokal';
  fileName: string;
  status: 'completed' | 'failed';
  errorMessage?: string;
}

interface SyncManagerLike {
  register(tag: string): Promise<void>;
}

interface ServiceWorkerRegWithSync extends ServiceWorkerRegistration {
  sync?: SyncManagerLike;
}

let swRegistration: ServiceWorkerRegistration | null = null;
let swInitialized = false;

export function initWebPwaSync(onJobEvent?: (msg: SwBgSyncMessage) => void): () => void {
  if (isNativeAndroid() || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return () => undefined;
  }

  if (!swInitialized) {
    swInitialized = true;
    try {
      registerSW({
        immediate: true,
        onRegisteredSW(_url, reg) {
          if (reg) {
            swRegistration = reg;
          }
        },
        onRegisterError() {
          // Non-fatal in preview or restricted iframe environments
        },
      });
    } catch {
      // Non-fatal
    }
  }

  const handleMessage = (event: MessageEvent) => {
    const payload = event.data as SwBgSyncMessage | undefined;
    if (payload && payload.type === 'BG_SYNC_COMPLETED') {
      onJobEvent?.(payload);
    }
  };

  const handleOnline = () => {
    void triggerWebBackgroundSync();
  };

  navigator.serviceWorker.addEventListener('message', handleMessage);
  window.addEventListener('online', handleOnline);

  return () => {
    navigator.serviceWorker.removeEventListener('message', handleMessage);
    window.removeEventListener('online', handleOnline);
  };
}

export async function triggerWebBackgroundSync(): Promise<boolean> {
  if (isNativeAndroid() || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const reg =
      (swRegistration as ServiceWorkerRegWithSync | null) ||
      ((await navigator.serviceWorker.ready) as ServiceWorkerRegWithSync);
    swRegistration = reg;
    if (reg.sync && typeof reg.sync.register === 'function') {
      await reg.sync.register(BG_SYNC_TAG);
      return true;
    }
    reg.active?.postMessage({ type: 'RUN_BG_SYNC' });
    return true;
  } catch {
    try {
      const reg = await navigator.serviceWorker.ready;
      reg.active?.postMessage({ type: 'RUN_BG_SYNC' });
      return true;
    } catch {
      return false;
    }
  }
}

export async function queueWebBackgroundTransfer(job: BgSyncTransferJob): Promise<void> {
  if (isNativeAndroid()) return;
  await enqueueBgSyncJob(job);
  await triggerWebBackgroundSync();
}

export async function completeWebBackgroundTransfer(jobId: string): Promise<void> {
  await removeBgSyncJob(jobId);
}

export async function getPendingWebBackgroundCount(): Promise<number> {
  try {
    const list = await listBgSyncJobs();
    return list.length;
  } catch {
    return 0;
  }
}

export async function requestWebNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}
