import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, WifiOff } from 'lucide-react';
import { isNativeAndroid } from '../utils/nativeBridge';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    if (isNativeAndroid() || typeof window === 'undefined') return;

    const checkInstalled = () => {
      const standalone = window.matchMedia('(display-mode: standalone)').matches;
      const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      setIsInstalled(standalone || iosStandalone);
    };
    checkInstalled();

    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua) && !('MSStream' in window);
    setIsIOS(ios);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    return choice.outcome === 'accepted';
  };

  return {
    canInstall: !isNativeAndroid() && !isInstalled && Boolean(deferredPrompt),
    isInstalled: !isNativeAndroid() && isInstalled,
    isIOS: !isNativeAndroid() && isIOS && !isInstalled,
    install,
  };
}

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { canInstall, isInstalled, isIOS, install } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isNativeAndroid()) return null;

  if (isInstalled) {
    if (compact) return null;
    return (
      <div className="nx-expressive-item px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <div>
            <div className="text-[13px] font-semibold text-[var(--nx-text)]">
              Aplikasi Web (PWA) Terpasang
            </div>
            <div className="text-[11.5px] text-[var(--nx-muted)]">
              Berjalan mandiri dengan Background Sync Service Worker aktif
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (compact) {
    if (!canInstall && !isIOS) return null;
    return (
      <button
        type="button"
        onClick={() => {
          if (canInstall) void install();
          else setShowIosGuide((v) => !v);
        }}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--nx-primary)]/40 bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0 min-h-[36px]"
        title="Pasang Aplikasi Web (PWA)"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Pasang PWA</span>
      </button>
    );
  }

  return (
    <div className="nx-expressive-item p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-primary)] flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[var(--nx-text)]">
              Pasang Nexora Cloud (PWA & Offline Sync)
            </div>
            <div className="text-[11.5px] text-[var(--nx-muted)]">
              {canInstall
                ? 'Siap dipasang ke layar utama dengan dukungan antrean transfer Service Worker'
                : isIOS
                  ? 'Tambahkan ke Layar Utama Safari untuk mode aplikasi penuh'
                  : 'Service Worker aktif; gunakan menu browser "Install App" bila tersedia'}
            </div>
          </div>
        </div>

        {(canInstall || isIOS) && (
          <button
            type="button"
            onClick={() => {
              if (canInstall) void install();
              else setShowIosGuide((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            {isIOS ? <Share className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
            {isIOS ? 'Cara Pasang' : 'Pasang Aplikasi'}
          </button>
        )}
      </div>

      {isIOS && showIosGuide && (
        <div className="p-3 rounded-xl bg-[var(--nx-surface-variant)] text-xs text-[var(--nx-text)] space-y-1">
          <div className="font-bold">Cara pasang di iPhone / iPad Safari:</div>
          <div>1. Ketuk tombol Bagikan (Share) pada bilah bawah Safari.</div>
          <div>2. Pilih &ldquo;Tambahkan ke Layar Utama&rdquo; (Add to Home Screen).</div>
          <div>3. Ketuk &ldquo;Tambah&rdquo; di pojok kanan atas.</div>
        </div>
      )}
    </div>
  );
};

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-4 left-3 z-40 px-3 py-1.5 rounded-xl bg-amber-600 text-white text-[11px] font-semibold shadow-lg inline-flex items-center gap-1.5 max-w-[85vw]"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate">Offline — Antrean transfer akan lanjut saat terhubung</span>
    </div>
  );
};
