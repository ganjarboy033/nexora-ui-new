import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  File as FileGeneric,
  RefreshCw,
} from 'lucide-react';
import { MediaValidationStatus, NxItem, NxKind } from '../types/nexora';
import { formatBytes, getUniqueMediaKey, inferKind } from '../utils/theme';
import { getBlob, putBlob } from '../utils/nexoraStorage';
import { validateAndCacheMedia } from '../utils/mediaValidator';
import {
  base64ToBlob,
  convertNativeFileSrc,
  deviceReadBytes,
  isNativeAndroid,
  tdDownloadFile,
} from '../utils/nativeBridge';

export const KindIcon: React.FC<{ kind: NxKind; className?: string }> = ({
  kind,
  className = 'w-5 h-5',
}) => {
  switch (kind) {
    case 'folder':
      return <Folder className={className} />;
    case 'photo':
      return <FileImage className={className} />;
    case 'video':
      return <FileVideo className={className} />;
    case 'audio':
      return <FileAudio className={className} />;
    case 'pdf':
      return <FileSpreadsheet className={className} />;
    case 'zip':
      return <FileArchive className={className} />;
    case 'code':
      return <FileCode2 className={className} />;
    case 'doc':
      return <FileText className={className} />;
    default:
      return <FileGeneric className={className} />;
  }
};

export function useBlobUrl(item: NxItem | null, enabled = true): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const itemKey = item ? getUniqueMediaKey(item) : '';

  useEffect(() => {
    if (!item || item.isFolder || !enabled) {
      setUrl(null);
      return;
    }
    setUrl(null);
    let active = true;
    let objectUrl: string | null = null;

    const load = async () => {
      const blob = await getBlob(item.id).catch(() => null);
      if (!active) return;
      if (blob) {
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        return;
      }
      if (item.contentUri && isNativeAndroid()) {
        try {
          if (item.sizeBytes > 0 && item.sizeBytes <= 18 * 1024 * 1024) {
            const read = await deviceReadBytes(item.contentUri, 18 * 1024 * 1024);
            if (!active) return;
            const decoded = base64ToBlob(read.base64Data, item.mime || 'application/octet-stream');
            objectUrl = URL.createObjectURL(decoded);
            setUrl(objectUrl);
            return;
          }
          setUrl(convertNativeFileSrc(item.contentUri));
          return;
        } catch {
          if (!active) return;
          setUrl(convertNativeFileSrc(item.contentUri));
          return;
        }
      }
      if (item.source === 'tdlib' && item.tdFileId && isNativeAndroid()) {
        try {
          const dl = await tdDownloadFile({
            fileId: item.tdFileId,
            fileName: item.name,
            mimeType: item.mime,
          });
          if (!active) return;
          if (dl.localPath) {
            setUrl(convertNativeFileSrc(dl.localPath));
            return;
          }
        } catch {
          // fall through
        }
      }
      if (item.source === 'github' && item.remoteExtra) {
        setUrl(item.remoteExtra);
      } else if (item.source === 'gphotos' && item.remoteExtra) {
        setUrl(item.remoteExtra);
      } else {
        setUrl(null);
      }
    };

    void load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKey, enabled]);

  return url;
}

export interface ValidatedThumbState {
  loading: boolean;
  thumbUrl: string | null;
  mediaStatus: MediaValidationStatus;
  detectedSignature: string;
  durationSec?: number;
  retry: () => void;
}

interface InternalThumbState {
  ownerKey: string;
  loading: boolean;
  thumbUrl: string | null;
  mediaStatus: MediaValidationStatus;
  detectedSignature: string;
  durationSec?: number;
}

export function useValidatedThumbnail(
  item: NxItem,
  enabled: boolean,
  onMetaResolved?: (
    itemId: string,
    meta: {
      mediaStatus: MediaValidationStatus;
      detectedMime: string;
      detectedSignature: string;
      durationSec?: number;
      width?: number;
      height?: number;
    }
  ) => void
): ValidatedThumbState {
  const uniqueKey = getUniqueMediaKey(item);
  const [retryNonce, setRetryNonce] = useState(0);
  const forceRetryRef = useRef(false);

  const [state, setState] = useState<InternalThumbState>(() => ({
    ownerKey: uniqueKey,
    loading: enabled && !item.isFolder && (!item.mediaStatus || item.mediaStatus === 'pending' || item.mediaStatus === 'thumb_error'),
    thumbUrl: null,
    mediaStatus: item.mediaStatus ?? 'pending',
    detectedSignature: item.detectedSignature ?? '',
    durationSec: item.durationSec,
  }));

  const retry = useCallback(() => {
    forceRetryRef.current = true;
    setRetryNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    const forceRetry = forceRetryRef.current;
    forceRetryRef.current = false;

    if (!enabled || item.isFolder) {
      setState({
        ownerKey: uniqueKey,
        loading: false,
        thumbUrl: null,
        mediaStatus: item.mediaStatus ?? 'non_media',
        detectedSignature: item.detectedSignature ?? '',
        durationSec: item.durationSec,
      });
      return;
    }

    setState({
      ownerKey: uniqueKey,
      loading: true,
      thumbUrl: null,
      mediaStatus: forceRetry ? 'pending' : (item.mediaStatus ?? 'pending'),
      detectedSignature: forceRetry ? '' : (item.detectedSignature ?? ''),
      durationSec: item.durationSec,
    });

    const ac = new AbortController();
    let activeUrl: string | null = null;

    const run = async () => {
      const localBlob = await getBlob(item.id).catch(() => null);
      if (ac.signal.aborted) return;

      const res = await validateAndCacheMedia(item, localBlob, ac.signal, {
        forceRetry,
      });
      if (ac.signal.aborted) return;

      if (res.thumbBlob && (res.mediaStatus === 'verified_photo' || res.mediaStatus === 'verified_video')) {
        activeUrl = URL.createObjectURL(res.thumbBlob);
      } else if (
        !res.thumbBlob &&
        res.mediaStatus === 'verified_photo' &&
        (item.source === 'github' || item.source === 'gphotos') &&
        item.remoteExtra
      ) {
        activeUrl = item.remoteExtra;
      }

      setState({
        ownerKey: uniqueKey,
        loading: false,
        thumbUrl: activeUrl,
        mediaStatus: res.mediaStatus,
        detectedSignature: res.detectedSignature,
        durationSec: res.durationSec ?? item.durationSec,
      });

      if (
        onMetaResolved &&
        res.mediaStatus !== 'pending' &&
        (item.mediaStatus !== res.mediaStatus ||
          item.detectedSignature !== res.detectedSignature ||
          (res.durationSec && item.durationSec !== res.durationSec))
      ) {
        onMetaResolved(item.id, {
          mediaStatus: res.mediaStatus,
          detectedMime: res.detectedMime,
          detectedSignature: res.detectedSignature,
          durationSec: res.durationSec,
          width: res.width,
          height: res.height,
        });
      }
      if (localBlob && !item.sha256 && res.mediaStatus !== 'pending' && res.mediaStatus !== 'thumb_error') {
        void putBlob(item.id, localBlob).catch(() => undefined);
      }
    };

    void run();

    return () => {
      ac.abort();
      if (activeUrl && activeUrl.startsWith('blob:')) {
        URL.revokeObjectURL(activeUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uniqueKey, retryNonce, enabled]);

  // Strict per-card state isolation: if rendered with a new item before effect runs,
  // never expose previous card's thumbUrl / error status!
  if (state.ownerKey !== uniqueKey) {
    return {
      loading: enabled && !item.isFolder,
      thumbUrl: null,
      mediaStatus: item.mediaStatus ?? 'pending',
      detectedSignature: item.detectedSignature ?? '',
      durationSec: item.durationSec,
      retry,
    };
  }

  return {
    loading: state.loading,
    thumbUrl: state.thumbUrl,
    mediaStatus: state.mediaStatus,
    detectedSignature: state.detectedSignature,
    durationSec: state.durationSec,
    retry,
  };
}

export const ItemThumbnail: React.FC<{
  item: NxItem;
  showThumb: boolean;
  size?: 'sm' | 'lg';
}> = ({ item, showThumb, size = 'sm' }) => {
  const kind: NxKind = item.isFolder ? 'folder' : inferKind(item.mime, item.name);
  const { loading, thumbUrl, mediaStatus, retry } = useValidatedThumbnail(
    item,
    showThumb && !item.isFolder
  );

  if (item.isFolder) {
    return (
      <div className="flex items-center justify-center w-full h-full text-[var(--nx-primary)]">
        <KindIcon kind="folder" className={size === 'lg' ? 'w-8 h-8' : 'w-4 h-4'} />
      </div>
    );
  }

  if (loading) {
    return <div className="w-full h-full nx-shimmer rounded-lg" />;
  }

  if (
    thumbUrl &&
    showThumb &&
    (mediaStatus === 'verified_photo' || mediaStatus === 'verified_video')
  ) {
    return (
      <img
        src={thumbUrl}
        alt={item.name}
        referrerPolicy="no-referrer"
        loading="lazy"
        className={
          size === 'lg'
            ? 'w-full h-full object-cover'
            : 'w-full h-full object-cover rounded-lg'
        }
      />
    );
  }

  const isDisguisedOrConfirmedNonMedia =
    mediaStatus === 'disguised_archive' || mediaStatus === 'non_media';
  const isThumbRetryable =
    mediaStatus === 'thumb_error' ||
    ((mediaStatus === 'verified_video' || mediaStatus === 'verified_photo' || mediaStatus === 'pending') &&
      (kind === 'video' || kind === 'photo'));

  if (size === 'lg') {
    const isArchiveOrDisguised =
      mediaStatus === 'disguised_archive' ||
      kind === 'zip' ||
      /\.(zip|rar|7z|tar|gz|apk)\.(mp4|mov|mkv|avi|jpg|png)$/i.test(item.name);

    return (
      <div className="flex flex-col items-center justify-center w-full h-full p-2.5 text-center bg-[var(--nx-surface-variant)]/45">
        <div className="w-10 h-10 rounded-2xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center mb-1.5 shrink-0">
          <KindIcon kind={isArchiveOrDisguised ? 'zip' : kind} className="w-5 h-5" />
        </div>
        <div className="text-[11px] font-semibold text-[var(--nx-text)] truncate max-w-full px-1">
          {item.name}
        </div>
        {isThumbRetryable && !isDisguisedOrConfirmedNonMedia ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              retry();
            }}
            className="mt-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--nx-primary)] text-white text-[10px] font-semibold hover:opacity-90 shadow-xs"
          >
            <RefreshCw className="w-3 h-3" />
            Muat Ulang Thumbnail
          </button>
        ) : (
          <div className="text-[10px] text-[var(--nx-muted)] tabular-nums mt-0.5 truncate max-w-full">
            {formatBytes(item.sizeBytes)} ·{' '}
            {mediaStatus === 'disguised_archive' || (mediaStatus === 'non_media' && kind === 'video')
              ? 'Bukan Video (Arsip/Corrupt)'
              : 'Berkas / Arsip'}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center w-full h-full text-[var(--nx-on-primary-container)]">
      <KindIcon
        kind={mediaStatus === 'disguised_archive' ? 'zip' : kind}
        className="w-4 h-4"
      />
    </div>
  );
};
