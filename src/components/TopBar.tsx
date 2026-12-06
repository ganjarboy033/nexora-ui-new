import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  BookMarked,
  CheckSquare,
  Cloud,
  FolderLock,
  FolderPlus,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  UploadCloud,
  User,
  X,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';
import { GalleryScope, MainTab, StatusFilterMode, SubPageId } from '../types/nexora';
import { NexoraMonogramSvg } from './BrandLogos';
import { PWAInstallButton } from './PwaControls';

const PAGE_TITLES: Record<SubPageId, string> = {
  transfer: 'Transfer Manager & Antrean',
  duplicates: 'Pusat Deteksi Duplikat',
  trash: 'Sampah (Trash)',
  activity: 'Riwayat Aktivitas & Ekspor CSV',
  storage: 'Storage & Analytics',
  channels: 'Channel & Indeks Penyimpanan',
  backup: 'Backup, Ekspor & Impor (.nexora)',
  customize: 'Kustomisasi Tata Letak & Sync',
  tgconfig: 'Telegram App Configuration & Bot',
  google: 'Akun Google & Drive Direct API',
  multicloud: 'Multi-Cloud Provider Registry',
  link: 'Tautan & Telegram Bot Direct',
  config: 'Backend Opsional & Toggles',
  account: 'Akun, Perangkat & Enkripsi',
  personalization: 'Personalisasi Tema Lavender & Bahasa',
  debug: 'Panel Debug & State Inspector',
  upload: 'Upload Berkas ke Cloud / Lokal',
  detail: 'Detail Berkas & SHA-256',
  login: 'Login Akun Telegram (TDLib)',
  cache: 'Cache Sesi Offline',
};

export const TopBar: React.FC = () => {
  const {
    tab,
    setTab,
    subPage,
    closePage,
    closeAllPages,
    setDrawerOpen,
    plusDropdownOpen,
    setPlusDropdownOpen,
    createAlbumDialogOpen,
    setCreateAlbumDialogOpen,
    createAlbum,
    openPage,
    refreshCatalog,
    loading,
    settings,
    updateSettings,
    toggleTheme,
    transfers,
    backupStats,
    items,
    openDestinationSheet,
    retryAllFailedUploads,
    galleryScope,
    setGalleryScope,
    setGalleryMediaTab,
    statusFilter,
    setStatusFilter,
    batchMode,
    setBatchMode,
    switchChannelIndex,
    activeChannelKey,
    nativeAndroid,
    scanDeviceMediaNow,
    tdAuth,
    isActionBusy,
    runGuarded,
  } = useNexora();

  const [cloudPopover, setCloudPopover] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [newAlbumDesc, setNewAlbumDesc] = useState('');
  const albumInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (createAlbumDialogOpen) {
      setNewAlbumName('');
      setNewAlbumDesc('');
      const t = window.setTimeout(() => albumInputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
  }, [createAlbumDialogOpen]);

  useEffect(() => {
    if (!plusDropdownOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlusDropdownOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [plusDropdownOpen, setPlusDropdownOpen]);

  const failedCount = transfers.filter((t) => t.status === 'Gagal').length + backupStats.failedCount;
  const localPending = useMemo(
    () => items.filter((i) => !i.isFolder && !i.backedUpAtMs && i.source === 'lokal' && !i.inSafeVault),
    [items]
  );

  const scopeBadgeLabel =
    galleryScope === 'local'
      ? 'Lokal'
      : galleryScope === 'telegram'
        ? 'TG Cloud'
        : galleryScope === 'other_clouds'
          ? 'Cloud Lain'
          : 'Semua';

  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (Math.max(8, Math.min(100, backupStats.activeProgressPct)) / 100) * ringCircumference;

  const isPhotos = tab === 'photos';
  const isAman = tab === 'aman';
  const isAlbum = tab === 'album' || tab === 'library';
  const isCari = tab === 'cari' || tab === 'search';

  const handleQuickTab = (next: MainTab) => {
    closeAllPages();
    setTab(next);
    setPlusDropdownOpen(false);
  };

  const handleQuickScope = (scope: GalleryScope) => {
    setGalleryScope(scope);
    if (tab !== 'photos') {
      closeAllPages();
      setTab('photos');
    }
  };

  const handleQuickStatus = (mode: StatusFilterMode) => {
    setStatusFilter(mode);
    if (tab !== 'photos') {
      closeAllPages();
      setTab('photos');
    }
  };

  const handleQuickGrid = (cols: 2 | 3 | 4) => {
    updateSettings({ galleryColumns: cols, justifiedGrid: false });
    if (tab !== 'photos') {
      closeAllPages();
      setTab('photos');
    }
  };

  const handleQuickSync = () => {
    setPlusDropdownOpen(false);
    void runGuarded('topbar_quick_sync', async () => {
      switchChannelIndex(activeChannelKey);
      await refreshCatalog();
      if (nativeAndroid) {
        await scanDeviceMediaNow(false);
      }
    });
  };

  const portalHost = typeof document !== 'undefined' ? document.body : null;

  return (
    <>
      <header
        className={`relative border-b border-[var(--nx-border)] shrink-0 z-30 ${
          settings.glassUi ? 'nx-glass-bar' : 'bg-[var(--nx-surface)]'
        }`}
      >
        {/* Main Row */}
        <div className="h-14 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left Zone: Back / Hamburger + Brand + Desktop Tabs */}
          <div className="flex items-center gap-2.5 min-w-0">
            {subPage ? (
              <button
                type="button"
                onClick={closePage}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--nx-border)] text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Kembali
              </button>
            ) : (
              <button
                type="button"
                data-tour-target="drawer-toggle"
                onClick={() => {
                  setPlusDropdownOpen(false);
                  setDrawerOpen(true);
                }}
                className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--nx-border)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] shrink-0"
                aria-label="Buka navigasi"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}

            {subPage ? (
              <h1 className="text-sm lg:text-base font-bold text-[var(--nx-text)] truncate">
                {PAGE_TITLES[subPage]}
              </h1>
            ) : (
              <>
                <div className="flex items-center gap-2 min-w-0 lg:hidden">
                  <NexoraMonogramSvg className="w-6 h-6 shrink-0" />
                  <span className="text-[17px] font-extrabold tracking-tight text-[var(--nx-text)] truncate">
                    Nexora Cloud
                  </span>
                  {tab === 'photos' && (
                    <span className="text-[11px] font-semibold text-[var(--nx-muted)] truncate shrink-0">
                      · {scopeBadgeLabel}
                    </span>
                  )}
                </div>

                <div className="hidden lg:flex items-center gap-1 p-1 rounded-xl bg-[var(--nx-surface-variant)] shrink-0">
                  {(
                    [
                      ['photos', 'Galeri'],
                      ['aman', 'Aman'],
                      ['album', 'Album'],
                      ['cari', 'Cari'],
                      ['files', 'Explorer'],
                      ['sharing', 'Berbagi & Cloud'],
                      ['settings', 'Pengaturan'],
                    ] as const
                  ).map(([key, label]) => {
                    const isActive =
                      tab === key ||
                      (key === 'cari' && tab === 'search') ||
                      (key === 'album' && tab === 'library');
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          closeAllPages();
                          setTab(key);
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isActive
                            ? 'bg-[var(--nx-surface)] text-[var(--nx-text)] shadow-xs'
                            : 'text-[var(--nx-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Right Zone: Unified '+' Control Center Trigger, Transfer, Refresh, Theme, Settings, Avatar */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {!subPage && (
              <button
                type="button"
                data-tour-target="topbar-plus"
                aria-expanded={plusDropdownOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setCloudPopover(false);
                  setPlusDropdownOpen((v) => !v);
                }}
                className={`min-h-[44px] min-w-[44px] rounded-xl transition-all duration-150 shrink-0 flex items-center justify-center ${
                  plusDropdownOpen
                    ? 'bg-[var(--nx-primary)] text-white shadow-sm'
                    : 'bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] hover:opacity-90'
                }`}
                title="Pusat Kontrol Terpadu"
                aria-label="Buka Pusat Kontrol Terpadu"
              >
                <Plus
                  className={`w-5 h-5 transition-transform duration-150 ${
                    plusDropdownOpen ? 'rotate-45' : 'rotate-0'
                  }`}
                />
              </button>
            )}

            <PWAInstallButton compact />

            <button
              type="button"
              onClick={() => openPage('transfer')}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] whitespace-nowrap shrink-0"
              title="Antrean Transfer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Transfer</span>
              {failedCount > 0 && (
                <span className="text-[var(--nx-danger)] font-bold tabular-nums">
                  ({failedCount})
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={loading || isActionBusy('refresh_catalog')}
              onClick={() => void runGuarded('refresh_catalog', refreshCatalog)}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] disabled:opacity-50 whitespace-nowrap shrink-0"
              title="Segarkan Katalog"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  loading || isActionBusy('refresh_catalog') ? 'animate-spin' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="hidden sm:flex p-2 rounded-xl hover:bg-[var(--nx-surface-variant)] text-[var(--nx-text)] shrink-0"
              title={settings.isDark ? 'Mode Terang Lavender' : 'Mode Gelap Lavender'}
              aria-label="Ubah tema"
            >
              {settings.isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {!subPage && (
              <button
                type="button"
                onClick={() => {
                  closeAllPages();
                  setTab('settings');
                }}
                className={`p-2 rounded-xl transition-colors shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center ${
                  tab === 'settings'
                    ? 'bg-[var(--nx-primary-container)] text-[var(--nx-primary)]'
                    : 'text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]'
                }`}
                title="Pengaturan"
                aria-label="Buka Pengaturan"
              >
                <Settings className="w-4.5 h-4.5" />
              </button>
            )}

            {/* Profile Avatar with Lavender Progress Ring */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setPlusDropdownOpen(false);
                  setCloudPopover((v) => !v);
                }}
                className="relative w-10 h-10 rounded-full flex items-center justify-center hover:opacity-90 transition-opacity shrink-0"
                title={
                  tdAuth.step === 'Ready'
                    ? `Akun: ${tdAuth.displayName || 'Telegram Ready'} (${backupStats.activeProgressPct}%)`
                    : `Status Pencadangan (${backupStats.activeProgressPct}%)`
                }
                aria-label="Status Akun & Cadangan"
              >
                <svg viewBox="0 0 36 36" className="w-9 h-9 -rotate-90">
                  <circle
                    cx="18"
                    cy="18"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--nx-border)"
                    strokeWidth="2.5"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r={ringRadius}
                    fill="none"
                    stroke={backupStats.failedCount > 0 ? '#E11D48' : 'var(--nx-primary)'}
                    strokeWidth="2.5"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute inset-2 rounded-full bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center text-[11px] font-extrabold">
                  {tdAuth.displayName ? (
                    tdAuth.displayName.slice(0, 1).toUpperCase()
                  ) : (
                    <User className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>

              {cloudPopover && (
                <div className="absolute right-0 mt-2 w-76 p-3.5 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] shadow-xl z-50 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--nx-text)]">Status Pencadangan Cloud</span>
                    <span className="text-[11px] font-bold text-[var(--nx-primary)] tabular-nums">
                      {backupStats.activeProgressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--nx-surface-variant)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--nx-primary)] transition-all"
                      style={{ width: `${backupStats.activeProgressPct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-center text-[10.5px] tabular-nums">
                    <div className="p-1.5 rounded-lg bg-[var(--nx-surface-variant)]/60">
                      <div className="font-bold text-[var(--nx-text)]">{backupStats.backedUp}</div>
                      <div className="text-[var(--nx-muted)]">Tercadang</div>
                    </div>
                    <div className="p-1.5 rounded-lg bg-[var(--nx-surface-variant)]/60">
                      <div className="font-bold text-[var(--nx-text)]">{backupStats.pending}</div>
                      <div className="text-[var(--nx-muted)]">Lokal</div>
                    </div>
                    <div className="p-1.5 rounded-lg bg-[var(--nx-surface-variant)]/60">
                      <div className="font-bold text-rose-600">{backupStats.failedCount}</div>
                      <div className="text-[var(--nx-muted)]">Gagal</div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 pt-1">
                    {localPending.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCloudPopover(false);
                          openDestinationSheet('backup', localPending);
                        }}
                        className="w-full py-2 rounded-xl bg-[var(--nx-primary)] text-white font-semibold hover:opacity-90 inline-flex items-center justify-center gap-1.5"
                      >
                        <Cloud className="w-3.5 h-3.5" />
                        Cadangkan Sekarang ({localPending.length})
                      </button>
                    )}
                    {backupStats.failedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCloudPopover(false);
                          void retryAllFailedUploads();
                        }}
                        className="w-full py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold hover:bg-rose-500/20 inline-flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Ulangi Semua yang Gagal ({backupStats.failedCount})
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Backup Status Strip inside Top Bar */}
        {!subPage && tab === 'photos' && (
          <div className="px-3 sm:px-4 lg:px-6 pb-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setCloudPopover((v) => !v)}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] text-[11.5px] font-semibold hover:opacity-90 transition-opacity max-w-full"
            >
              {backupStats.syncing || backupStats.uploadingCount > 0 ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--nx-primary)] shrink-0" />
              ) : backupStats.failedCount > 0 ? (
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              ) : backupStats.pending > 0 ? (
                <Cloud className="w-3.5 h-3.5 text-[var(--nx-primary)] shrink-0" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              )}
              <span className="truncate tabular-nums">
                {backupStats.uploadingCount > 0
                  ? `Mencadangkan ${backupStats.uploadingCount} media / berkas...`
                  : backupStats.failedCount > 0
                    ? `${backupStats.failedCount} gagal upload · Ketuk ulang`
                    : backupStats.pending > 0
                      ? `Mencadangkan media / berkas (${backupStats.pending} menunggu)`
                      : 'Semua media & berkas tercadangkan'}
              </span>
            </button>

            {localPending.length > 0 && (
              <button
                type="button"
                onClick={() => openDestinationSheet('backup', localPending)}
                className="text-[11px] font-bold text-[var(--nx-primary)] hover:underline whitespace-nowrap shrink-0"
              >
                Cadangkan ({localPending.length})
              </button>
            )}
          </div>
        )}
      </header>

      {/* Unified '+' Control Center Dropdown Portal (z-[80], solid tonal surface, 16dp radius, 150ms transition) */}
      {portalHost &&
        createPortal(
          <>
            {plusDropdownOpen && (
              <div
                aria-hidden="true"
                onClick={() => setPlusDropdownOpen(false)}
                className="fixed inset-0 z-[79] bg-black/15"
              />
            )}
            <div
              role="menu"
              aria-label="Pusat Kontrol Terpadu"
              aria-hidden={!plusDropdownOpen}
              className={`fixed top-[58px] right-2 sm:right-4 z-[80] w-[calc(100vw-1rem)] max-w-[360px] rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] shadow-2xl p-3.5 space-y-3.5 origin-top-right transition-all duration-150 ${
                plusDropdownOpen
                  ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 scale-95 -translate-y-1.5 pointer-events-none'
              }`}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-[var(--nx-border)]">
                <div>
                  <div className="text-xs font-extrabold text-[var(--nx-text)]">
                    Pusat Kontrol Terpadu
                  </div>
                  <div className="text-[10.5px] text-[var(--nx-muted)]">
                    Upload · Navigasi · Filter · Kontrol Galeri
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPlusDropdownOpen(false)}
                  className="p-1.5 rounded-lg text-[var(--nx-muted)] hover:bg-[var(--nx-surface-variant)]"
                  aria-label="Tutup menu pusat kontrol"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* a. Upload & Buat */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[var(--nx-muted)]">
                  Upload & Buat
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPlusDropdownOpen(false);
                      openDestinationSheet('upload');
                    }}
                    className="min-h-[44px] px-2.5 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 hover:opacity-95 whitespace-nowrap"
                  >
                    <UploadCloud className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Upload Media / Berkas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlusDropdownOpen(false);
                      setCreateAlbumDialogOpen(true);
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90 whitespace-nowrap"
                  >
                    <FolderPlus className="w-4 h-4 shrink-0" />
                    <span className="truncate">Buat Album Baru</span>
                  </button>
                </div>
              </div>

              {/* b. Navigasi Utama */}
              <div className="space-y-1.5 pt-1 border-t border-[var(--nx-border)]">
                <div className="text-[11px] font-semibold text-[var(--nx-muted)]">
                  Navigasi Utama
                </div>
                <div className="grid grid-cols-4 gap-1.5">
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
                      onClick={() => handleQuickTab(key)}
                      className={`min-h-[44px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold border transition-colors ${
                        active
                          ? 'bg-[var(--nx-primary-container)] border-[var(--nx-primary)] text-[var(--nx-on-primary-container)]'
                          : 'bg-[var(--nx-surface-variant)]/55 border-transparent text-[var(--nx-text)] hover:border-[var(--nx-border)]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="whitespace-nowrap">{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* c. Filter Sumber & Status */}
              <div className="space-y-2 pt-1 border-t border-[var(--nx-border)]">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-[var(--nx-muted)]">
                    Sumber Galeri
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['local', 'Galeri Lokal'],
                        ['telegram', 'Galeri Cloud'],
                        ['all', 'Semua'],
                      ] as Array<[GalleryScope, string]>
                    ).map(([scopeId, label]) => {
                      const active = galleryScope === scopeId && isPhotos;
                      return (
                        <button
                          key={scopeId}
                          type="button"
                          onClick={() => handleQuickScope(scopeId)}
                          className={`min-h-[38px] px-2 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors whitespace-nowrap truncate ${
                            active
                              ? 'bg-[var(--nx-primary)] text-white border-[var(--nx-primary)]'
                              : 'bg-[var(--nx-surface-variant)]/55 text-[var(--nx-text)] border-[var(--nx-border)] hover:border-[var(--nx-primary)]/50'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-[var(--nx-muted)]">
                    Filter Status
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['all', 'Semua'],
                        ['uploading', 'Sedang Upload'],
                        ['failed', 'Gagal Upload'],
                      ] as Array<[StatusFilterMode, string]>
                    ).map(([mode, label]) => {
                      const active = statusFilter === mode && isPhotos;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => handleQuickStatus(mode)}
                          className={`min-h-[38px] px-2 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors whitespace-nowrap truncate ${
                            active
                              ? 'bg-[var(--nx-text)] text-[var(--nx-surface)] border-[var(--nx-text)]'
                              : 'bg-[var(--nx-surface-variant)]/55 text-[var(--nx-text)] border-[var(--nx-border)] hover:border-[var(--nx-primary)]/50'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* d. Kontrol Galeri: Pilih Batch, Grid 2x/3x/4x, Sync */}
              <div className="space-y-1.5 pt-1 border-t border-[var(--nx-border)]">
                <div className="text-[11px] font-semibold text-[var(--nx-muted)]">
                  Kontrol Galeri
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (tab !== 'photos') {
                        closeAllPages();
                        setTab('photos');
                      }
                      setBatchMode(!batchMode);
                      setPlusDropdownOpen(false);
                    }}
                    className={`flex-1 min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      batchMode
                        ? 'bg-[var(--nx-primary)] text-white border-[var(--nx-primary)]'
                        : 'bg-[var(--nx-surface-variant)]/60 text-[var(--nx-text)] border-[var(--nx-border)] hover:border-[var(--nx-primary)]'
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                    {batchMode ? 'Tutup Batch' : 'Pilih Batch'}
                  </button>

                  <div className="inline-flex items-center p-0.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/60 shrink-0">
                    <LayoutGrid className="w-3.5 h-3.5 text-[var(--nx-muted)] mx-1.5 shrink-0" />
                    {([2, 3, 4] as const).map((cols) => {
                      const active = !settings.justifiedGrid && settings.galleryColumns === cols;
                      return (
                        <button
                          key={cols}
                          type="button"
                          onClick={() => handleQuickGrid(cols)}
                          className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold transition-colors tabular-nums ${
                            active
                              ? 'bg-[var(--nx-primary)] text-white shadow-xs'
                              : 'text-[var(--nx-text)] hover:bg-[var(--nx-surface)]'
                          }`}
                        >
                          {cols}x
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={isActionBusy('topbar_quick_sync')}
                    onClick={handleQuickSync}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/60 text-xs font-bold text-[var(--nx-text)] hover:border-[var(--nx-primary)] inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActionBusy('topbar_quick_sync') ? 'animate-spin' : ''
                      }`}
                    />
                    Sync
                  </button>
                </div>
              </div>
            </div>
          </>,
          portalHost
        )}

      {/* Quick "Buat Album Baru" Dialog (z-[100]) */}
      {portalHost &&
        createAlbumDialogOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/55 flex items-center justify-center p-4"
            onClick={() => setCreateAlbumDialogOpen(false)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newAlbumName.trim()) return;
                createAlbum(newAlbumName, newAlbumDesc);
                setCreateAlbumDialogOpen(false);
                closeAllPages();
                setTab('photos');
                setGalleryMediaTab('albums');
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-[var(--nx-surface)] border border-[var(--nx-border)] shadow-2xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[var(--nx-text)] flex items-center gap-2">
                  <FolderPlus className="w-4 h-4 text-[var(--nx-primary)]" />
                  Buat Album Baru
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateAlbumDialogOpen(false)}
                  className="p-1.5 rounded-lg text-[var(--nx-muted)] hover:bg-[var(--nx-surface-variant)]"
                  aria-label="Tutup dialog buat album"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="block font-semibold text-[var(--nx-text)] mb-1">
                    Nama Album
                  </label>
                  <input
                    ref={albumInputRef}
                    type="text"
                    required
                    value={newAlbumName}
                    onChange={(e) => setNewAlbumName(e.target.value)}
                    placeholder="Mis. Liburan Keluarga, Proyek Kerja..."
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/40 text-xs text-[var(--nx-text)] focus:outline-none focus:border-[var(--nx-primary)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--nx-text)] mb-1">
                    Deskripsi Singkat (opsional)
                  </label>
                  <input
                    type="text"
                    value={newAlbumDesc}
                    onChange={(e) => setNewAlbumDesc(e.target.value)}
                    placeholder="Catatan album..."
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/40 text-xs text-[var(--nx-text)] focus:outline-none focus:border-[var(--nx-primary)]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreateAlbumDialogOpen(false)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-bold hover:opacity-95"
                >
                  Buat Album
                </button>
              </div>
            </form>
          </div>,
          portalHost
        )}
    </>
  );
};
