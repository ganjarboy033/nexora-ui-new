import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudUpload,
  FolderLock,
  Image as ImageIcon,
  Layers,
  Plus,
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
    updateSettings,
    openDestinationSheet,
    registerBackHandler,
    vaultHydrated,
    startupPromptDismissed,
    dismissStartupPrompt,
    toast,
  } = useNexora();

  const [modal, setModal] = useState<ModalState>({ type: 'none' });
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState<string | null>(null);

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

  // Draggable Floating Purple '+' FAB state
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const [liveDragPos, setLiveDragPos] = useState<{ x: number; y: number } | null>(null);

  const effectiveFabPos = liveDragPos ?? settings.fabPosition;

  const handleFabPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (settings.fabLocked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      moved: false,
    };
  };

  const handleFabPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId || settings.fabLocked) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.hypot(dx, dy) > 6) {
      d.moved = true;
    }
    if (!d.moved) return;
    const pad = 12;
    const fabSize = 56;
    const maxX = Math.max(pad, window.innerWidth - fabSize - pad);
    const maxY = Math.max(pad, window.innerHeight - fabSize - (window.innerWidth < 1024 ? 86 : pad));
    const nx = Math.max(pad, Math.min(maxX, d.originX + dx));
    const ny = Math.max(pad, Math.min(maxY, d.originY + dy));
    setLiveDragPos({ x: nx, y: ny });
  };

  const handleFabPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (d && d.pointerId === e.pointerId) {
      if (d.moved && liveDragPos) {
        updateSettings({ fabPosition: liveDragPos });
      } else {
        openDestinationSheet('upload');
      }
      setLiveDragPos(null);
      dragRef.current = null;
      return;
    }
    openDestinationSheet('upload');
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

          <main className="flex-1 overflow-y-auto px-3 sm:px-4 lg:px-6 py-3.5">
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

      {/* Draggable Floating Purple '+' Upload FAB */}
      {!subPage && tab !== 'settings' && settings.fabVisible && (
        <button
          type="button"
          onPointerDown={handleFabPointerDown}
          onPointerMove={handleFabPointerMove}
          onPointerUp={handleFabPointerUp}
          onClick={(e) => {
            if (settings.fabLocked) {
              e.preventDefault();
              openDestinationSheet('upload');
            }
          }}
          style={
            effectiveFabPos
              ? { left: `${effectiveFabPos.x}px`, top: `${effectiveFabPos.y}px` }
              : undefined
          }
          className={`fixed z-30 w-14 h-14 rounded-2xl bg-[var(--nx-primary)] text-white shadow-lg hover:opacity-95 active:scale-95 transition-transform flex items-center justify-center touch-none ${
            effectiveFabPos ? '' : 'bottom-24 lg:bottom-6 right-4 lg:right-6'
          }`}
          title={
            settings.fabLocked
              ? 'Upload ke Cloud (Posisi dikunci)'
              : 'Upload ke Cloud (Seret untuk memindahkan)'
          }
          aria-label="Upload atau pilih destinasi cloud"
        >
          <Plus className="w-6 h-6" strokeWidth={2.5} />
        </button>
      )}

      {/* Mobile Floating Lavender Capsule Bottom Navigation (4 Tabs: Foto, Aman, Album, Cari) */}
      {!subPage && tab !== 'settings' && (
        <nav
          aria-label="Navigasi utama"
          className={`lg:hidden fixed bottom-3 inset-x-3 max-w-md mx-auto h-16 z-30 rounded-full border border-[var(--nx-border)] shadow-xl grid grid-cols-4 px-2 ${
            settings.glassUi ? 'nx-glass-bar' : 'bg-[var(--nx-surface)]'
          }`}
        >
          {(
            [
              ['photos', 'Galeri', ImageIcon, isPhotos],
              ['aman', 'Aman', FolderLock, isAman],
              ['album', 'Album', Layers, isAlbum],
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

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Toast Host */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#1E192B] text-white text-xs font-medium shadow-xl border border-white/10 max-w-[90vw] text-center"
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
