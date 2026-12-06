import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Cloud,
  Loader2,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';
import { SubPageId } from '../types/nexora';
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
    openPage,
    refreshCatalog,
    loading,
    settings,
    toggleTheme,
    transfers,
    backupStats,
    items,
    openDestinationSheet,
    retryAllFailedUploads,
    galleryScope,
    tdAuth,
    isActionBusy,
    runGuarded,
  } = useNexora();

  const [cloudPopover, setCloudPopover] = useState(false);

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

  // Circular SVG ring progress around profile avatar
  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (Math.max(8, Math.min(100, backupStats.activeProgressPct)) / 100) * ringCircumference;

  return (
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
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[var(--nx-border)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] shrink-0"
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
                  <span className="px-1.5 py-0.5 rounded-md bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] text-[10px] font-bold shrink-0">
                    {scopeBadgeLabel}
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

        {/* Right Zone: + Upload Sheet, Transfer, Refresh, Theme, Settings Gear, Avatar Progress Ring */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {!subPage && (
            <button
              type="button"
              onClick={() => openDestinationSheet('upload')}
              className="p-2 rounded-xl hover:bg-[var(--nx-surface-variant)] text-[var(--nx-text)] transition-colors shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
              title="Pilih Destinasi Upload"
              aria-label="Tambah dan upload berkas"
            >
              <Plus className="w-5 h-5" />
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
              className={`p-2 rounded-xl transition-colors shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center ${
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
              onClick={() => setCloudPopover((v) => !v)}
              className="relative w-9 h-9 rounded-full flex items-center justify-center hover:opacity-90 transition-opacity shrink-0"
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
              <span className="absolute inset-1.5 rounded-full bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center text-[11px] font-extrabold">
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

      {/* Expandable Lavender Backup Status Pill (matches Screen 1 of mockup) */}
      {!subPage && tab === 'photos' && (
        <div className="px-3 sm:px-4 lg:px-6 pb-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCloudPopover((v) => !v)}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] text-[11.5px] font-semibold hover:opacity-90 transition-opacity max-w-full"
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
  );
};
