import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  CloudUpload,
  FolderLock,
  Image as ImageIcon,
  Search,
  X,
} from 'lucide-react';
import { ActionModals, ModalState } from './components/ActionModals';
import { DestinationPickerModal } from './components/DestinationPickerModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FilesTab, SettingsTab } from './components/ExplorerViews';
import { GalleryPhotosView } from './components/GalleryPhotosView';
import { LibraryView } from './components/LibraryView';
import { SafeVaultView } from './components/SafeVaultView';
import { SearchView } from './components/SearchView';
import { SharingCloudView } from './components/SharingCloudView';
import { Sidebar } from './components/Sidebar';
import { SpotlightOnboarding } from './components/SpotlightOnboarding';
import { SubPageHost } from './components/SubPageHost';
import { TopBar } from './components/TopBar';
import { OfflineIndicator } from './components/PwaControls';
import { ViewerOverlay } from './components/ViewerOverlay';
import { NexoraProvider, useNexora } from './state/NexoraContext';
import { loadCustomWallpaper } from './utils/nexoraStorage';

const NexoraShell: React.FC = () => {
  const {
    tab,
    setTab,
    subPage,
    closeAllPages,
    items,
    settings,
    setTopFilterCollapsed,
    openDestinationSheet,
    registerBackHandler,
    vaultHydrated,
    startupPromptDismissed,
    dismissStartupPrompt,
    toast,
  } = useNexora();

  const [modal, setModal] = useState<ModalState>({ type: 'none' });
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState<string | null>(null);
  const lastScrollTopRef = useRef(0);

  useEffect(() => {
    return registerBackHandler('app_action_modal', 100, () => {
      if (modal.type !== 'none') {
        setModal({ type: 'none' });
        return true;
      }
      return false;
    });
  }, [registerBackHandler, modal.type]);

  useEffect(() => {
    let active = true;
    let currentObjUrl: string | null = null;
    if (settings.wallpaperPreset !== 'custom') {
      setCustomWallpaperUrl(null);
      return;
    }
    loadCustomWallpaper()
      .then((blob) => {
        if (!active || !blob) {
          if (active) setCustomWallpaperUrl(null);
          return;
        }
        currentObjUrl = URL.createObjectURL(blob);
        setCustomWallpaperUrl(currentObjUrl);
      })
      .catch(() => {
        if (active) setCustomWallpaperUrl(null);
      });
    return () => {
      active = false;
      if (currentObjUrl) URL.revokeObjectURL(currentObjUrl);
    };
  }, [settings.wallpaperPreset, settings.customWallpaperVersion]);

  const localPending = useMemo(
    () => items.filter((i) => !i.isFolder && !i.backedUpAtMs && i.source === 'lokal'),
    [items]
  );

  const showStartupBackupCard =
    vaultHydrated &&
    settings.startupBackupPrompt &&
    !startupPromptDismissed &&
    localPending.length > 0 &&
    !subPage &&
    tab === 'photos';

  const handleMainScroll = (e: React.UIEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const currentTop = el.scrollTop;
    const prevTop = lastScrollTopRef.current;

    if (tab === 'photos' && !subPage) {
      if (settings.topFilterVisible && settings.topFilterAutoHide) {
        if (currentTop > 48 && currentTop - prevTop > 10) {
          setTopFilterCollapsed(true);
        } else if (currentTop <= 16 || prevTop - currentTop > 8) {
          setTopFilterCollapsed(false);
        }
      } else {
        setTopFilterCollapsed(false);
      }

      window.dispatchEvent(
        new CustomEvent('nexora:gallery-scroll', {
          detail: {
            scrollTop: currentTop,
            scrollHeight: el.scrollHeight,
            clientHeight: el.clientHeight,
          },
        })
      );
    }
    lastScrollTopRef.current = currentTop;
  };

  const isPhotos = tab === 'photos';
  const isAman = tab === 'aman';
  const isAlbum = tab === 'album' || tab === 'library';
  const isCari = tab === 'cari' || tab === 'search';

  const hasWallpaper =
    settings.wallpaperPreset !== 'none' &&
    (settings.wallpaperPreset !== 'custom' || Boolean(customWallpaperUrl));

  const presetBackground =
    settings.wallpaperPreset === 'lavender_mist'
      ? settings.isDark
        ? 'radial-gradient(circle at 15% 20%, #4c1d95 0%, #1e1b4b 55%, #110f18 100%)'
        : 'radial-gradient(circle at 15% 20%, #ddd6fe 0%, #ede9fe 48%, #faf8fe 100%)'
      : settings.wallpaperPreset === 'aurora_soft'
        ? settings.isDark
          ? 'linear-gradient(135deg, #0f172a 0%, #3b0764 52%, #134e4a 100%)'
          : 'linear-gradient(135deg, #cffafe 0%, #e9d5ff 50%, #fce7f3 100%)'
        : settings.wallpaperPreset === 'twilight_mesh'
          ? 'linear-gradient(135deg, #1e1b4b 0%, #6d28d9 48%, #be185d 100%)'
          : undefined;

  return (
    <div className="relative h-screen w-screen overflow-hidden flex bg-[var(--nx-bg)] text-[var(--nx-text)]">
      {/* GPU-composited Custom Transparent Wallpaper Layer */}
      {hasWallpaper && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
        >
          <div
            className="w-full h-full scale-105 bg-cover bg-center will-change-transform"
            style={{
              opacity: Math.max(0.1, Math.min(1, settings.wallpaperOpacity / 100)),
              filter: settings.wallpaperBlur > 0 ? `blur(${settings.wallpaperBlur}px)` : undefined,
              backgroundImage:
                settings.wallpaperPreset === 'custom' && customWallpaperUrl
                  ? `url("${customWallpaperUrl}")`
                  : presetBackground,
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: settings.isDark
                ? 'rgba(17, 15, 24, 0.25)'
                : 'rgba(250, 248, 254, 0.22)',
            }}
          />
        </div>
      )}

      <div className="relative z-10 flex w-full h-full min-w-0">
        <Sidebar />

        <div className="flex-1 min-w-0 flex flex-col h-full">
          <TopBar />

          <main
            onScroll={handleMainScroll}
            className="flex-1 overflow-y-auto px-3 sm:px-4 lg:px-6 py-3.5"
          >
            {showStartupBackupCard && (
              <div className="nx-expressive-card mb-4 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-primary)] flex items-center justify-center shrink-0">
                    <CloudUpload className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[var(--nx-text)]">
                      Konfirmasi Cadangan Otomatis
                    </div>
                    <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                      {localPending.length} media lokal belum dicadangkan ke Cloud pilihan Anda.
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      dismissStartupPrompt();
                      openDestinationSheet('backup', localPending);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-bold whitespace-nowrap"
                  >
                    Cadangkan Sekarang
                  </button>
                  <button
                    type="button"
                    onClick={dismissStartupPrompt}
                    className="p-1.5 rounded-xl border border-[var(--nx-border)] text-[var(--nx-muted)] hover:text-[var(--nx-text)]"
                    aria-label="Tutup konfirmasi cadangan"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <ErrorBoundary label="Gagal memuat tampilan Nexora Cloud">
              {subPage ? (
                <SubPageHost />
              ) : isPhotos ? (
                <GalleryPhotosView
                  onOpenMenu={(item) => setModal({ type: 'menu', item })}
                  onMoveCopy={(targets, copy) => setModal({ type: 'movecopy', targets, copy })}
                  onDelete={(targets) => setModal({ type: 'delete', targets })}
                />
              ) : isAman ? (
                <SafeVaultView />
              ) : isAlbum ? (
                <LibraryView />
              ) : isCari ? (
                <SearchView />
              ) : tab === 'sharing' ? (
                <SharingCloudView />
              ) : tab === 'files' ? (
                <FilesTab
                  onOpenMenu={(item) => setModal({ type: 'menu', item })}
                  onCreateDialog={(isFolder) => setModal({ type: 'create', isFolder })}
                  onMoveCopy={(targets, copy) => setModal({ type: 'movecopy', targets, copy })}
                  onDelete={(targets) => setModal({ type: 'delete', targets })}
                />
              ) : (
                <SettingsTab />
              )}
            </ErrorBoundary>
          </main>
        </div>
      </div>

      {/* Optional Mobile Bottom Navigation Capsule (Default: OFF, enabled via Kustomisasi, z-30 below Drawer z-90) */}
      {!subPage && tab !== 'settings' && settings.bottomNavVisible && (
        <nav
          aria-label="Navigasi utama"
          className={`lg:hidden fixed bottom-3 inset-x-3 max-w-md mx-auto h-16 z-30 rounded-full border border-[var(--nx-border)] shadow-xl grid grid-cols-4 px-2 ${
            settings.glassUi ? 'nx-glass-bar' : 'bg-[var(--nx-surface)]'
          }`}
        >
          {(
            [
              ['photos', 'Foto', ImageIcon, isPhotos],
              ['aman', 'Aman', FolderLock, isAman],
              ['album', 'Album', BookMarked, isAlbum],
              ['cari', 'Cari', Search, isCari],
            ] as const
          ).map(([key, label, Icon, active]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                closeAllPages();
                setTab(key);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-full transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'text-[var(--nx-primary)] font-bold'
                  : 'text-[var(--nx-muted)] hover:text-[var(--nx-text)]'
              }`}
            >
              <span
                className={`px-3.5 py-1 rounded-full transition-colors ${
                  active ? 'bg-[var(--nx-primary-container)]' : ''
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              {settings.navLabels && <span className="text-[11px] leading-none">{label}</span>}
            </button>
          ))}
        </nav>
      )}

      {/* Destination Picker Bottom Sheet */}
      <DestinationPickerModal />

      {/* Fullscreen Viewer */}
      <ErrorBoundary label="Terjadi kesalahan di Pratinjau Media">
        <ViewerOverlay
          onDelete={(targets) => setModal({ type: 'delete', targets })}
          onShowInfo={(item) => setModal({ type: 'info', item })}
        />
      </ErrorBoundary>

      {/* Context Sheets & Dialogs */}
      <ActionModals modal={modal} setModal={setModal} />

      {/* 3-Step Interactive Spotlight Onboarding */}
      <SpotlightOnboarding />

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Toast Host */}
      {toast && (
        <div
          role="status"
          className={`fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#1E192B] text-white text-xs font-medium shadow-xl border border-white/10 max-w-[90vw] text-center ${
            settings.bottomNavVisible ? 'bottom-24 lg:bottom-6' : 'bottom-6'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary label="Aplikasi mengalami kendala tak terduga">
      <NexoraProvider>
        <NexoraShell />
      </NexoraProvider>
    </ErrorBoundary>
  );
};

export default App;
