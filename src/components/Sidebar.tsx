import React from 'react';
import {
  Archive,
  ArrowUpDown,
  BookMarked,
  Compass,
  CopyCheck,
  Database,
  FolderKanban,
  FolderLock,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Search,
  Settings,
  Share2,
  Sliders,
  Smartphone,
  Star,
  Terminal,
  Trash2,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react';
import { ExplorerFilter, useNexora } from '../state/NexoraContext';
import { MainTab, SubPageId } from '../types/nexora';
import { formatBytes } from '../utils/theme';
import {
  GitHubLogoSvg,
  GoogleDriveLogoSvg,
  GooglePhotosLogoSvg,
  NexoraMonogramSvg,
  TelegramLogoSvg,
} from './BrandLogos';

export const Sidebar: React.FC = () => {
  const {
    drawerOpen,
    setDrawerOpen,
    filter,
    setFilter,
    tab,
    setTab,
    subPage,
    openPage,
    closeAllPages,
    bytesBySource,
    transfers,
    tdAuth,
    linkConfig,
    settings,
    channels,
    activeChannelKey,
    switchChannelIndex,
    setGalleryScope,
    setOtherCloudKind,
    startOnboarding,
  } = useNexora();

  const totalBytes = Object.values(bytesBySource).reduce((a, b) => a + b, 0);
  const tdShare = totalBytes > 0 ? Math.round((bytesBySource.tdlib / totalBytes) * 100) : 0;
  const failedCount = transfers.filter((t) => t.status === 'Gagal').length;

  const selectProvider = (f: ExplorerFilter) => {
    closeAllPages();
    setFilter(f);
    if (tab !== 'files' && tab !== 'photos') setTab('files');
    setDrawerOpen(false);
  };

  const goTab = (next: MainTab) => {
    closeAllPages();
    setTab(next);
    setDrawerOpen(false);
  };

  const goPage = (p: SubPageId) => {
    openPage(p);
    setDrawerOpen(false);
  };

  const navItemClass = (active: boolean) =>
    `w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors text-left ${
      active
        ? 'bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] font-semibold'
        : 'text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]'
    }`;

  const isPhotos = !subPage && tab === 'photos';
  const isAman = !subPage && tab === 'aman';
  const isAlbum = !subPage && (tab === 'album' || tab === 'library');
  const isCari = !subPage && (tab === 'cari' || tab === 'search');

  const content = (
    <aside className="flex flex-col h-full w-[264px] bg-[var(--nx-surface)] border-r border-[var(--nx-border)] select-none">
      {/* Header + Account Status + Combined Storage + 4-Icon Main Tab Grid */}
      <div className="p-4 border-b border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/40 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <NexoraMonogramSvg className="w-8 h-8 shrink-0" />
            <div className="min-w-0">
              <div className="text-[15px] font-bold tracking-tight text-[var(--nx-text)] truncate">
                Nexora Cloud
              </div>
              <div className="text-[11px] text-[var(--nx-muted)] truncate">
                Local-First • Multi-Cloud
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[var(--nx-muted)] hover:bg-[var(--nx-surface-variant)]"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Account quick status */}
        <div className="mt-3 space-y-1.5">
          {settings.showTdPill && (
            <button
              type="button"
              onClick={() => goPage('login')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-[var(--nx-surface)] border border-[var(--nx-border)] text-xs hover:border-[var(--nx-primary)] transition-colors"
            >
              <span className="flex items-center gap-1.5 font-medium text-[var(--nx-text)]">
                <TelegramLogoSvg className="w-3.5 h-3.5 shrink-0" />
                Telegram TDLib
              </span>
              <span
                className={`text-[11px] font-medium ${
                  tdAuth.step === 'Ready'
                    ? 'text-[var(--nx-success)]'
                    : 'text-[var(--nx-muted)]'
                }`}
              >
                {tdAuth.step === 'Ready' ? 'Terhubung' : 'Mandiri'}
              </span>
            </button>
          )}

          {settings.showGooglePill && (
            <button
              type="button"
              onClick={() => goPage('google')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-[var(--nx-surface)] border border-[var(--nx-border)] text-xs hover:border-[var(--nx-primary)] transition-colors"
            >
              <span className="flex items-center gap-1.5 font-medium text-[var(--nx-text)]">
                <GoogleDriveLogoSvg className="w-3.5 h-3.5 shrink-0" />
                Google Direct
              </span>
              <span
                className={`text-[11px] font-medium ${
                  linkConfig.googleConnected
                    ? 'text-[var(--nx-success)]'
                    : 'text-[var(--nx-muted)]'
                }`}
              >
                {linkConfig.googleConnected ? 'Terhubung' : 'OAuth Direct'}
              </span>
            </button>
          )}
        </div>

        {/* Combined Storage Meter */}
        <div className="mt-3">
          <div className="flex items-center justify-between text-[11px] text-[var(--nx-muted)]">
            <span>Penyimpanan Gabungan</span>
            <span className="font-semibold text-[var(--nx-text)] tabular-nums">
              {formatBytes(totalBytes)}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-[var(--nx-border)] overflow-hidden flex">
            {totalBytes > 0 && (
              <>
                <div
                  className="h-full bg-[var(--nx-primary)]"
                  style={{ width: `${tdShare}%` }}
                />
                <div
                  className="h-full bg-[var(--nx-warning)]"
                  style={{ width: `${100 - tdShare}%` }}
                />
              </>
            )}
          </div>
        </div>

        {/* Always-Visible Primary 4-Icon Tab Grid Right Below Storage Bar */}
        <div className="mt-3 grid grid-cols-4 gap-1.5" aria-label="Tab utama cepat">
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
              onClick={() => goTab(key)}
              className={`min-h-[48px] px-1 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 text-[10.5px] font-bold transition-colors ${
                active
                  ? 'bg-[var(--nx-primary)] border-[var(--nx-primary)] text-white shadow-xs'
                  : 'bg-[var(--nx-surface)] border-[var(--nx-border)] text-[var(--nx-text)] hover:border-[var(--nx-primary)]/60'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="leading-none whitespace-nowrap">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Navigation with Generous Bottom Padding (pb-24) */}
      <nav className="flex-1 overflow-y-auto px-2.5 pt-3 pb-24 space-y-4">
        <div>
          <div className="px-3 pb-1 text-[11px] font-semibold text-[var(--nx-muted)]">
            Navigasi Utama
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => goTab('photos')}
              className={navItemClass(isPhotos)}
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Galeri & Berkas</span>
            </button>
            <button
              type="button"
              onClick={() => goTab('aman')}
              className={navItemClass(isAman)}
            >
              <FolderLock className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Folder Aman (PIN)</span>
            </button>
            <button
              type="button"
              onClick={() => goTab('album')}
              className={navItemClass(isAlbum)}
            >
              <BookMarked className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Album & Cloud</span>
            </button>
            <button
              type="button"
              onClick={() => goTab('cari')}
              className={navItemClass(isCari)}
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Cari & Filter Detik</span>
            </button>
            <button
              type="button"
              onClick={() => goTab('files')}
              className={navItemClass(!subPage && tab === 'files')}
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Explorer Klasik</span>
            </button>
            <button
              type="button"
              onClick={() => goTab('sharing')}
              className={navItemClass(!subPage && tab === 'sharing')}
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Berbagi & Cloud</span>
            </button>
          </div>
        </div>

        <div>
          <div className="px-3 pb-1 text-[11px] font-semibold text-[var(--nx-muted)]">
            Indeks Channel & Cloud
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setGalleryScope('all');
                goTab('photos');
              }}
              className={navItemClass(false)}
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Semua (Lokal & Cloud)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setGalleryScope('local');
                goTab('photos');
              }}
              className={navItemClass(false)}
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Galeri Lokal</span>
            </button>
            {channels.map((ch) => {
              const key = `tdlib:${ch.chatId}`;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    switchChannelIndex(key);
                    setGalleryScope('telegram');
                    goTab('photos');
                  }}
                  className={navItemClass(activeChannelKey === key && !subPage)}
                >
                  <TelegramLogoSvg className="w-4 h-4 shrink-0" />
                  <span className="flex-1 truncate">{ch.title}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setOtherCloudKind('gphotos');
                setGalleryScope('other_clouds');
                goTab('photos');
              }}
              className={navItemClass(false)}
            >
              <GooglePhotosLogoSvg className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Google Photos</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOtherCloudKind('gdrive');
                setGalleryScope('other_clouds');
                goTab('photos');
              }}
              className={navItemClass(false)}
            >
              <GoogleDriveLogoSvg className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Google Drive</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOtherCloudKind('github');
                setGalleryScope('other_clouds');
                goTab('photos');
              }}
              className={navItemClass(false)}
            >
              <GitHubLogoSvg className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">GitHub Repository</span>
            </button>
          </div>
        </div>

        <div>
          <div className="px-3 pb-1 text-[11px] font-semibold text-[var(--nx-muted)]">
            Akses Cepat & Alat
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => selectProvider('fav')}
              className={navItemClass(!subPage && filter === 'fav' && tab === 'files')}
            >
              <Star className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Favorit</span>
            </button>
            <button
              type="button"
              onClick={() => selectProvider('offline')}
              className={navItemClass(!subPage && filter === 'offline' && tab === 'files')}
            >
              <Zap className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Cache Sesi Offline</span>
            </button>
            <button
              type="button"
              onClick={() => selectProvider('archive')}
              className={navItemClass(!subPage && filter === 'archive' && tab === 'files')}
            >
              <Archive className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Arsip Tersembunyi</span>
            </button>
            <button
              type="button"
              onClick={() => goPage('transfer')}
              className={navItemClass(subPage === 'transfer')}
            >
              <ArrowUpDown className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Antrean Transfer</span>
              {failedCount > 0 && (
                <span className="text-[11px] font-semibold text-[var(--nx-danger)] tabular-nums">
                  {failedCount} gagal
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => goPage('duplicates')}
              className={navItemClass(subPage === 'duplicates')}
            >
              <CopyCheck className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Deteksi Duplikat</span>
            </button>
            <button
              type="button"
              onClick={() => goPage('trash')}
              className={navItemClass(subPage === 'trash')}
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Sampah</span>
            </button>
          </div>
        </div>

        <div>
          <div className="px-3 pb-1 text-[11px] font-semibold text-[var(--nx-muted)]">
            Koneksi & Pengaturan Mandiri
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => goPage('upload')}
              className={navItemClass(subPage === 'upload')}
            >
              <UploadCloud className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Upload Berkas</span>
            </button>
            <button
              type="button"
              onClick={() => goPage('channels')}
              className={navItemClass(subPage === 'channels')}
            >
              <FolderKanban className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Channel Penyimpanan</span>
            </button>
            <button
              type="button"
              onClick={() => goPage('backup')}
              className={navItemClass(subPage === 'backup')}
            >
              <Database className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Backup & Impor (.nexora)</span>
            </button>
            <button
              type="button"
              onClick={() => goPage('tgconfig')}
              className={navItemClass(subPage === 'tgconfig')}
            >
              <KeyRound className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Telegram App & Bot Token</span>
            </button>
            <button
              type="button"
              onClick={() => goPage('customize')}
              className={navItemClass(subPage === 'customize')}
            >
              <Sliders className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Kustomisasi</span>
            </button>
            <button
              type="button"
              onClick={startOnboarding}
              className={navItemClass(false)}
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Panduan Navigasi</span>
            </button>
            <button
              type="button"
              onClick={() => goPage('debug')}
              className={navItemClass(subPage === 'debug')}
            >
              <Terminal className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Panel Debug</span>
            </button>
            <button
              type="button"
              onClick={() => goTab('settings')}
              className={navItemClass(!subPage && tab === 'settings')}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">Pengaturan (7 Kategori)</span>
            </button>
          </div>
        </div>
      </nav>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block h-full shrink-0" data-tour-target="drawer-desktop">
        {content}
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-[90] lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 h-full max-w-[84vw]">{content}</div>
        </div>
      )}
    </>
  );
};
