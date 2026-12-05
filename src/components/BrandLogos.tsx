import React from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Loader2,
  Play,
  Smartphone,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';
import { NxItem, NxSource } from '../types/nexora';
import {
  derivePresenceState,
  deriveUploadedTargets,
  formatBytes,
  shortSourceBadgeLabel,
} from '../utils/theme';

export const NexoraMonogramSvg: React.FC<{ className?: string }> = ({
  className = 'w-5 h-5',
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="nxMonoGrad" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
        <stop stopColor="#8B5CF6" />
        <stop offset="1" stopColor="#6D28D9" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="28" height="28" rx="9" fill="url(#nxMonoGrad)" />
    <path
      d="M10.5 21.5a4.2 4.2 0 0 1-.4-8.38A5.75 5.75 0 0 1 21.2 11.4a4.1 4.1 0 0 1 .55 8.17H10.5v1.93Z"
      fill="white"
      fillOpacity="0.96"
    />
    <path
      d="M13 18.2V12.8l6 5.4v-5.4"
      stroke="#6D28D9"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const TelegramLogoSvg: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill="#29B6F6" />
    <path
      d="M17.2 7.55 6.42 11.7c-.74.3-.73.71-.14.9l2.77.86 6.41-4.05c.3-.18.58-.08.35.12l-5.2 4.69-.2 2.94c.29 0 .42-.13.58-.29l1.4-1.36 2.91 2.15c.54.3.92.14 1.06-.5l1.91-9c.19-.78-.3-1.13-1.07-.61Z"
      fill="#FFFFFF"
    />
  </svg>
);

export const GoogleDriveLogoSvg: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M8.6 3.5h6.8l6.2 10.7h-6.8L8.6 3.5Z" fill="#FFC107" />
    <path d="M2.4 14.2 8.6 3.5l3.4 5.9-6.2 10.7-3.4-5.9Z" fill="#0F9D58" />
    <path d="M5.8 20.1 9.2 14.2h12.4l-3.4 5.9H5.8Z" fill="#4285F4" />
  </svg>
);

export const GooglePhotosLogoSvg: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 12V3.2A4.4 4.4 0 0 1 16.4 7.6 4.4 4.4 0 0 1 12 12Z" fill="#EA4335" />
    <path d="M12 12h8.8a4.4 4.4 0 0 1-4.4 4.4A4.4 4.4 0 0 1 12 12Z" fill="#FBBC05" />
    <path d="M12 12v8.8a4.4 4.4 0 0 1-4.4-4.4A4.4 4.4 0 0 1 12 12Z" fill="#34A853" />
    <path d="M12 12H3.2A4.4 4.4 0 0 1 7.6 7.6 4.4 4.4 0 0 1 12 12Z" fill="#4285F4" />
  </svg>
);

export const GitHubLogoSvg: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill="#1F2328" />
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 5.2a6.9 6.9 0 0 0-2.18 13.45c.35.06.47-.15.47-.33v-1.28c-1.93.42-2.34-.82-2.34-.82-.32-.8-.77-1.01-.77-1.01-.63-.43.05-.42.05-.42.7.05 1.06.72 1.06.72.62 1.06 1.62.75 2.02.57.06-.45.24-.75.44-.92-1.54-.17-3.16-.77-3.16-3.42 0-.75.27-1.37.71-1.85-.07-.18-.31-.88.07-1.84 0 0 .58-.19 1.9.71a6.6 6.6 0 0 1 3.46 0c1.32-.9 1.9-.71 1.9-.71.38.96.14 1.66.07 1.84.44.48.71 1.1.71 1.85 0 2.66-1.62 3.25-3.17 3.42.25.22.47.64.47 1.29v1.91c0 .18.12.4.48.33A6.9 6.9 0 0 0 12 5.2Z"
      fill="#FFFFFF"
    />
  </svg>
);

export const SourceBrandLogo: React.FC<{
  source: NxSource;
  className?: string;
}> = ({ source, className = 'w-3.5 h-3.5' }) => {
  switch (source) {
    case 'tdlib':
      return <TelegramLogoSvg className={className} />;
    case 'gdrive':
      return <GoogleDriveLogoSvg className={className} />;
    case 'gphotos':
      return <GooglePhotosLogoSvg className={className} />;
    case 'github':
      return <GitHubLogoSvg className={className} />;
    case 'lokal':
      return <Smartphone className={`${className} text-slate-300`} />;
    case 'mixed':
      return <Cloud className={`${className} text-violet-300`} />;
  }
};

function formatTargetsCompact(targets: NxSource[]): string {
  if (targets.length === 0) return '';
  if (targets.length === 1) return shortSourceBadgeLabel(targets[0]);
  const abbr = (s: NxSource) =>
    s === 'tdlib' ? 'TG' : s === 'gdrive' ? 'Drive' : s === 'gphotos' ? 'Photos' : 'GH';
  return targets.slice(0, 2).map(abbr).join(' + ') + (targets.length > 2 ? ` +${targets.length - 2}` : '');
}

export const CardStatusOverlay: React.FC<{
  item: NxItem;
  showBadges?: boolean;
  hidePresenceBottomLeft?: boolean;
}> = ({ item, showBadges = true, hidePresenceBottomLeft = false }) => {
  const { retryItemUpload } = useNexora();
  if (!showBadges || item.isFolder) return null;

  const uploadedTargets = deriveUploadedTargets(item);
  const presence = derivePresenceState(item);
  const syncStatus = item.syncStatus ?? (uploadedTargets.length > 0 ? 'uploaded' : 'idle');

  return (
    <>
      {/* Top-Left: Frosted Upload Progress / Retry Error / Uploaded Brand Pill */}
      <div className="absolute top-1.5 left-1.5 z-10 max-w-[calc(100%-3rem)]">
        {syncStatus === 'uploading' ? (
          <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-600/85 backdrop-blur-md text-white text-[9.5px] font-semibold shadow-sm border border-white/15 tabular-nums max-w-full">
            <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" />
            <span className="truncate">
              {item.activeUploadTarget || 'Cloud'} {item.uploadProgress ?? 45}%
            </span>
          </div>
        ) : syncStatus === 'failed' ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void retryItemUpload(item.id);
            }}
            title={
              item.failedReason
                ? `${item.failedReason} — Ketuk untuk coba unggah ulang`
                : 'Gagal upload — ketuk untuk mencoba lagi'
            }
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-600/90 hover:bg-rose-500 backdrop-blur-md text-white text-[9.5px] font-semibold shadow-sm border border-white/20 max-w-full transition-colors"
          >
            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
            <span className="truncate">
              Gagal • {shortSourceBadgeLabel(item.failedTarget ?? 'gdrive')}
            </span>
          </button>
        ) : uploadedTargets.length > 0 ? (
          <div
            title={`Sudah tersimpan di ${uploadedTargets.map(shortSourceBadgeLabel).join(', ')}`}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-md text-white text-[9.5px] font-medium shadow-sm border border-white/10 max-w-full"
          >
            <SourceBrandLogo source={uploadedTargets[0]} className="w-3 h-3 shrink-0" />
            <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" strokeWidth={3} />
            <span className="truncate">{formatTargetsCompact(uploadedTargets)}</span>
          </div>
        ) : (
          <div
            title="Hanya tersimpan di memori perangkat lokal"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/50 backdrop-blur-md text-white/90 text-[9.5px] font-medium border border-white/10"
          >
            <Smartphone className="w-2.5 h-2.5 shrink-0 text-slate-200" />
            <span>Hanya Lokal</span>
          </div>
        )}
      </div>

      {/* Bottom-Left: Physical Presence Micro-Badge */}
      {!hidePresenceBottomLeft && (
        <div
          title={
            presence === 'both'
              ? 'Tersedia di Perangkat Lokal & Cloud'
              : presence === 'cloud_only'
                ? 'Hanya Online di Cloud (Hemat Memori Lokal)'
                : 'Hanya Lokal di Perangkat (Belum di Cloud)'
          }
          className="absolute bottom-1.5 left-1.5 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/55 backdrop-blur-md text-white/95 border border-white/10 shadow-xs"
        >
          {presence === 'both' ? (
            <>
              <Smartphone className="w-2.5 h-2.5 text-violet-200" />
              <span className="text-[8px] text-white/60 leading-none">+</span>
              <Cloud className="w-2.5 h-2.5 text-emerald-300" />
            </>
          ) : presence === 'cloud_only' ? (
            <Cloud className="w-2.5 h-2.5 text-sky-300" />
          ) : (
            <Smartphone className="w-2.5 h-2.5 text-amber-200" />
          )}
        </div>
      )}
    </>
  );
};

export const DisguisedArchiveBox: React.FC<{
  item: NxItem;
  showTimeText?: string;
}> = ({ item, showTimeText }) => {
  return (
    <div className="w-full h-full bg-[#24222B] text-white relative flex flex-col items-center justify-center p-2.5 select-none">
      {/* Top-right clean circular play glyph (matches mockup card #3) */}
      <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white text-[#24222B] flex items-center justify-center shadow-sm">
        <Play className="w-3 h-3 fill-[#24222B] ml-0.5" />
      </div>

      {/* Subtle centered file info */}
      <div className="text-center max-w-full px-1 mt-2">
        <div className="text-[10.5px] font-semibold text-white/90 truncate">{item.name}</div>
        <div className="text-[9.5px] text-white/60 tabular-nums mt-0.5">
          {formatBytes(item.sizeBytes)} · Bukan Video (Arsip/Corrupt)
        </div>
      </div>

      {/* Bottom-right dashed square with upward arrow glyph (matches mockup) */}
      <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
        {showTimeText && (
          <span className="text-[9.5px] font-mono tabular-nums text-white/75">
            {showTimeText}
          </span>
        )}
        <div
          title="Berkas arsip / non-video tanpa pratinjau media"
          className="w-6 h-6 rounded-md border border-dashed border-white/65 flex items-center justify-center text-white/90"
        >
          <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5" aria-hidden="true">
            <path
              d="M8 11.5V4.5M8 4.5 5.3 7.2M8 4.5l2.7 2.7"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
};
