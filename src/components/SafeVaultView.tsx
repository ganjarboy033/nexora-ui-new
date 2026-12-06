import React, { useEffect, useMemo, useState } from 'react';
import {
  Delete,
  Fingerprint,
  FolderLock,
  Lock,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Unlock,
  X,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';
import { NxItem } from '../types/nexora';
import { formatDurationHMS, formatTimeHMS, getUniqueMediaKey, inferKind } from '../utils/theme';
import { useLongPressPreview } from '../utils/useLongPressPreview';
import { CardStatusOverlay, DisguisedArchiveBox } from './BrandLogos';
import { KindIcon, useValidatedThumbnail } from './FileIcon';

const VaultGridCard: React.FC<{
  item: NxItem;
  showThumbs: boolean;
  showBadges: boolean;
  showTimeOverlay: boolean;
  onOpen: () => void;
  onRemoveFromVault: () => void;
}> = ({ item, showThumbs, showBadges, showTimeOverlay, onOpen, onRemoveFromVault }) => {
  const { updateItemMediaMeta } = useNexora();
  const thumb = useValidatedThumbnail(item, showThumbs, updateItemMediaMeta);
  const { handlers: longPressHandlers, consumeLongPress } = useLongPressPreview(onOpen);
  const kind = inferKind(item.mime, item.name);
  const ts = item.takenAtMs ?? item.createdAtMs;
  const isVerifiedMedia =
    thumb.mediaStatus === 'verified_photo' || thumb.mediaStatus === 'verified_video';
  const isDisguised =
    thumb.mediaStatus === 'disguised_archive' ||
    /\.(zip|rar|7z|tar|gz|apk)\.(mp4|mov|mkv|avi|jpg|png)$/i.test(item.name);
  const isConfirmedNonMedia = !isDisguised && thumb.mediaStatus === 'non_media';
  const isThumbRetryable =
    !isDisguised &&
    !isConfirmedNonMedia &&
    (thumb.mediaStatus === 'thumb_error' ||
      ((kind === 'video' || kind === 'photo') && !thumb.loading && !thumb.thumbUrl));

  return (
    <div
      role="button"
      tabIndex={0}
      {...longPressHandlers}
      onClick={() => {
        if (consumeLongPress()) return;
        onOpen();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group relative aspect-square rounded-2xl overflow-hidden border border-[var(--nx-border)] bg-[var(--nx-surface)] cursor-pointer hover:border-[var(--nx-primary)] transition-colors"
    >
      {isDisguised ? (
        <DisguisedArchiveBox
          item={item}
          showTimeText={showTimeOverlay ? formatTimeHMS(ts) : undefined}
        />
      ) : thumb.loading ? (
        <div className="w-full h-full nx-shimmer" />
      ) : isVerifiedMedia && thumb.thumbUrl ? (
        <img
          src={thumb.thumbUrl}
          alt={item.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : isThumbRetryable ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-2.5 text-center bg-[var(--nx-surface-variant)]/60 gap-1">
          <div className="w-8 h-8 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center">
            <KindIcon kind={kind} className="w-4 h-4" />
          </div>
          <div className="text-[10.5px] font-semibold truncate max-w-full">{item.name}</div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              thumb.retry();
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--nx-primary)] text-white text-[9.5px] font-semibold hover:opacity-90"
          >
            <RefreshCw className="w-2.5 h-2.5" />
            Muat Ulang Thumbnail
          </button>
        </div>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-2.5 text-center bg-[var(--nx-surface-variant)]/50">
          <div className="w-9 h-9 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center mb-1">
            <KindIcon kind={kind} className="w-4 h-4" />
          </div>
          <div className="text-[11px] font-semibold truncate max-w-full">{item.name}</div>
          {isConfirmedNonMedia && (
            <div className="text-[9.5px] text-amber-600 dark:text-amber-400 font-medium mt-0.5">
              Bukan Video (Arsip/Corrupt)
            </div>
          )}
        </div>
      )}

      <CardStatusOverlay item={item} showBadges={showBadges} />

      {thumb.mediaStatus === 'verified_video' && !isDisguised && (
        <div className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/65 backdrop-blur-sm text-white text-[9.5px] font-mono tabular-nums">
          <Play className="w-2.5 h-2.5 fill-white" />
          <span>{formatDurationHMS(thumb.durationSec ?? item.durationSec)}</span>
        </div>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRemoveFromVault();
        }}
        title="Keluarkan dari Folder Aman"
        className="absolute bottom-1.5 right-1.5 z-10 p-1 rounded-md bg-black/60 hover:bg-black/80 text-white opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <ShieldOff className="w-3 h-3" />
      </button>

      {showTimeOverlay && !isDisguised && (
        <div className="pointer-events-none absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/55 backdrop-blur-sm text-white text-[9.5px] font-mono tabular-nums group-hover:opacity-0 transition-opacity">
          {formatTimeHMS(ts)}
        </div>
      )}
    </div>
  );
};

export const SafeVaultView: React.FC = () => {
  const {
    hasSafePin,
    isSafeUnlocked,
    setupSafePin,
    verifySafePin,
    lockSafeVault,
    safeVaultItems,
    toggleSafeVaultItem,
    items,
    settings,
    openViewer,
    showToast,
    nativeAndroid,
    unlockSafeWithBiometric,
    registerBackHandler,
  } = useNexora();

  const [pinEntry, setPinEntry] = useState('');
  const [confirmEntry, setConfirmEntry] = useState('');
  const [setupStage, setSetupStage] = useState<'create' | 'confirm'>('create');
  const [errorMsg, setErrorMsg] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    return registerBackHandler('safevault_picker', 92, () => {
      if (pickerOpen) {
        setPickerOpen(false);
        return true;
      }
      return false;
    });
  }, [registerBackHandler, pickerOpen]);

  const nonVaultCandidates = useMemo(
    () =>
      items
        .filter((i) => !i.isFolder && !i.inSafeVault)
        .sort((a, b) => (b.takenAtMs ?? b.createdAtMs) - (a.takenAtMs ?? a.createdAtMs))
        .slice(0, 60),
    [items]
  );

  const handleDigit = (d: string) => {
    setErrorMsg('');
    if (pinEntry.length >= 6) return;
    setPinEntry((prev) => prev + d);
  };

  const handleBackspace = () => {
    setErrorMsg('');
    setPinEntry((prev) => prev.slice(0, -1));
  };

  const handleSubmitPin = async () => {
    if (pinEntry.length < 4 || pinEntry.length > 6) {
      setErrorMsg('Masukkan 4 hingga 6 digit PIN.');
      return;
    }

    if (!hasSafePin) {
      if (setupStage === 'create') {
        setConfirmEntry(pinEntry);
        setPinEntry('');
        setSetupStage('confirm');
        return;
      }
      if (pinEntry !== confirmEntry) {
        setErrorMsg('Konfirmasi PIN tidak cocok. Silakan ulangi.');
        setPinEntry('');
        setConfirmEntry('');
        setSetupStage('create');
        return;
      }
      await setupSafePin(pinEntry);
      setPinEntry('');
      setConfirmEntry('');
      setSetupStage('create');
      return;
    }

    const ok = await verifySafePin(pinEntry);
    if (!ok) {
      setErrorMsg('PIN salah. Periksa kembali PIN Folder Aman Anda.');
      setPinEntry('');
    } else {
      setPinEntry('');
    }
  };

  // Keyboard support when PIN screen is active
  useEffect(() => {
    if (isSafeUnlocked) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) handleDigit(e.key);
      else if (e.key === 'Backspace') handleBackspace();
      else if (e.key === 'Enter') void handleSubmitPin();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!isSafeUnlocked) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center pb-24 lg:pb-8">
        <div className="w-full max-w-sm rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-6 shadow-sm space-y-5 text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center">
            {hasSafePin ? <Lock className="w-7 h-7" /> : <FolderLock className="w-7 h-7" />}
          </div>

          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-[var(--nx-text)]">
              {!hasSafePin
                ? setupStage === 'create'
                  ? 'Buat PIN Folder Aman'
                  : 'Konfirmasi PIN Folder Aman'
                : 'Folder Aman Terkunci'}
            </h2>
            <p className="text-xs text-[var(--nx-muted)] leading-relaxed">
              {!hasSafePin
                ? setupStage === 'create'
                  ? 'Lindungi foto, video, dan arsip sensitif Anda dengan PIN 4–6 digit terenkripsi SHA-256.'
                  : 'Masukkan kembali 4–6 digit PIN untuk mengonfirmasi.'
                : 'Masukkan PIN 4–6 digit Anda untuk membuka brankas pribadi. Folder otomatis terkunci saat berpindah tab.'}
            </p>
          </div>

          {/* PIN Dots */}
          <div className="flex items-center justify-center gap-3 py-1">
            {[0, 1, 2, 3, 4, 5].map((idx) => {
              const filled = idx < pinEntry.length;
              const visibleSlot = idx < 4 || filled;
              if (!visibleSlot) return null;
              return (
                <span
                  key={idx}
                  className={`w-3.5 h-3.5 rounded-full border-2 transition-all ${
                    filled
                      ? 'bg-[var(--nx-primary)] border-[var(--nx-primary)] scale-110'
                      : 'border-[var(--nx-border)] bg-transparent'
                  }`}
                />
              );
            })}
          </div>

          {errorMsg && (
            <div className="px-3 py-2 rounded-xl bg-[var(--nx-danger-bg)] text-[var(--nx-danger)] text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigit(digit)}
                className="h-12 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/60 hover:bg-[var(--nx-primary-container)] text-base font-bold text-[var(--nx-text)] transition-colors tabular-nums"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={handleBackspace}
              className="h-12 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:bg-[var(--nx-surface-variant)] text-xs font-semibold text-[var(--nx-muted)] flex items-center justify-center"
              aria-label="Hapus digit"
            >
              <Delete className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="h-12 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/60 hover:bg-[var(--nx-primary-container)] text-base font-bold text-[var(--nx-text)] transition-colors tabular-nums"
            >
              0
            </button>
            <button
              type="button"
              disabled={pinEntry.length < 4}
              onClick={() => void handleSubmitPin()}
              className="h-12 rounded-2xl bg-[var(--nx-primary)] text-white text-xs font-bold hover:opacity-90 disabled:opacity-40 flex items-center justify-center"
            >
              {!hasSafePin && setupStage === 'create' ? 'Lanjut' : 'Buka'}
            </button>
          </div>

          {nativeAndroid && hasSafePin && (
            <button
              type="button"
              onClick={() => void unlockSafeWithBiometric()}
              className="w-full max-w-[260px] mx-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/50 hover:bg-[var(--nx-primary-container)]/50 text-xs font-semibold text-[var(--nx-text)]"
            >
              <Fingerprint className="w-4 h-4 text-[var(--nx-primary)]" />
              Buka dengan Sidik Jari / Biometrik
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24 lg:pb-8 max-w-5xl">
      {/* Unlocked Vault Header Banner */}
      <div className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-[var(--nx-text)]">
              Folder Aman (Terbuka)
            </h2>
            <p className="text-[11px] text-[var(--nx-muted)] tabular-nums">
              {safeVaultItems.length} item terlindungi · Terkunci otomatis saat meninggalkan tab
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold hover:opacity-90 min-h-[44px]"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah dari Galeri
          </button>
          <button
            type="button"
            onClick={() => {
              lockSafeVault();
              showToast('Folder Aman dikunci.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-semibold text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] min-h-[44px]"
          >
            <Unlock className="w-3.5 h-3.5" /> Kunci Sekarang
          </button>
        </div>
      </div>

      {safeVaultItems.length === 0 ? (
        <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-10 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center">
            <FolderLock className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-[var(--nx-text)]">Brankas Pribadi Masih Kosong</h3>
          <p className="text-xs text-[var(--nx-muted)] max-w-md mx-auto">
            Tambahkan foto, video, atau arsip pribadi agar tersembunyi dari linimasa utama galeri
            dan hanya bisa diakses memakai PIN Anda.
          </p>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Pilih Item dari Galeri
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
          {safeVaultItems.map((it) => (
            <VaultGridCard
              key={getUniqueMediaKey(it)}
              item={it}
              showThumbs={settings.showThumbs}
              showBadges={settings.showCardStatusBadges}
              showTimeOverlay={settings.showTimeOverlay}
              onOpen={() => openViewer(it)}
              onRemoveFromVault={() => toggleSafeVaultItem(it)}
            />
          ))}
        </div>
      )}

      {/* Picker Modal to move gallery items into Safe Vault */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-[98] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[var(--nx-surface)] border border-[var(--nx-border)] max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--nx-border)] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--nx-text)]">
                  Masukkan ke Folder Aman
                </h3>
                <p className="text-[11px] text-[var(--nx-muted)]">
                  Ketuk berkas untuk memindahkannya ke brankas terenkripsi PIN
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-1.5 rounded-lg text-[var(--nx-muted)] hover:bg-[var(--nx-surface-variant)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 overflow-y-auto divide-y divide-[var(--nx-border)]/70">
              {nonVaultCandidates.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--nx-muted)]">
                  Semua item yang tersedia sudah berada di Folder Aman atau galeri masih kosong.
                </div>
              ) : (
                nonVaultCandidates.map((it) => (
                  <button
                    key={getUniqueMediaKey(it)}
                    type="button"
                    onClick={() => toggleSafeVaultItem(it)}
                    className="w-full flex items-center justify-between gap-3 py-2.5 px-2 rounded-xl hover:bg-[var(--nx-surface-variant)] text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center shrink-0">
                        <KindIcon kind={inferKind(it.mime, it.name)} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--nx-text)] truncate">
                          {it.name}
                        </div>
                        <div className="text-[10.5px] text-[var(--nx-muted)] truncate">
                          {it.localFolder || it.folder || 'Galeri'}
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--nx-primary)] text-white text-[11px] font-semibold shrink-0">
                      Kunci
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
