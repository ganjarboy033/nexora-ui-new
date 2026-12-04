import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { MediaValidationStatus, NxItem, NxKind } from '../types/nexora';
import { formatBytes, inferKind } from '../utils/theme';
import { getBlob, putBlob } from '../utils/nexoraStorage';
import { validateAndCacheMedia } from '../utils/mediaValidator';
import {
  base64ToBlob,
  convertNativeFileSrc,
  deviceGetThumb,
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

  useEffect(() => {
    if (!item || item.isFolder || !enabled) {
      setUrl(null);
      return;
    }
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
  }, [item, enabled]);

  return url;
}

export interface ValidatedThumbState {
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
  const [state, setState] = useState<ValidatedThumbState>(() => ({
    loading: enabled && !item.isFolder && (!item.mediaStatus || item.mediaStatus === 'pending'),
    thumbUrl: null,
    mediaStatus: item.mediaStatus ?? 'pending',
    detectedSignature: item.detectedSignature ?? '',
    durationSec: item.durationSec,
  }));

  useEffect(() => {
    if (!enabled || item.isFolder) {
      setState({
        loading: false,
        thumbUrl: null,
        mediaStatus: item.mediaStatus ?? 'non_media',
        detectedSignature: item.detectedSignature ?? '',
        durationSec: item.durationSec,
      });
      return;
    }

    const ac = new AbortController();
    let activeUrl: string | null = null;

    const run = async () => {
      const localBlob = await getBlob(item.id).catch(() => null);
      if (ac.signal.aborted) return;

      // Fast native Android MediaStore thumbnail path when no browser Blob is cached
      if (!localBlob && item.contentUri && isNativeAndroid()) {
        const isDisguisedName = /\.(zip|rar|7z|tar|gz|apk)\.(mp4|mov|mkv|avi|jpg|png)$/i.test(
          item.name
        );
        if (isDisguisedName) {
          const disguisedMeta = {
            mediaStatus: 'disguised_archive' as MediaValidationStatus,
            detectedMime: 'application/zip',
            detectedSignature: 'ZIP Disguised',
          };
          setState({
            loading: false,
            thumbUrl: null,
            mediaStatus: disguisedMeta.mediaStatus,
            detectedSignature: disguisedMeta.detectedSignature,
            durationSec: item.durationSec,
          });
          if (onMetaResolved && item.mediaStatus !== disguisedMeta.mediaStatus) {
            onMetaResolved(item.id, disguisedMeta);
          }
          return;
        }

        const kind = inferKind(item.mime, item.name);
        if (kind === 'photo' || kind === 'video') {
          try {
            const thumb = await deviceGetThumb(item.contentUri, 360);
            if (ac.signal.aborted) return;
            if (thumb.dataUrl) {
              const status: MediaValidationStatus =
                kind === 'video' ? 'verified_video' : 'verified_photo';
              setState({
                loading: false,
                thumbUrl: thumb.dataUrl,
                mediaStatus: status,
                detectedSignature: item.mime || kind,
                durationSec: item.durationSec,
              });
              if (onMetaResolved && item.mediaStatus !== status) {
                onMetaResolved(item.id, {
                  mediaStatus: status,
                  detectedMime: item.mime,
                  detectedSignature: item.mime || kind,
                  durationSec: item.durationSec,
                  width: item.width,
                  height: item.height,
                });
              }
              return;
            }
          } catch {
            // fallback to non_media below
          }
        }
      }

      const res = await validateAndCacheMedia(item, localBlob, ac.signal);
      if (ac.signal.aborted) return;

      // On native Android, if TDLib photo has tdFileId but no local cache yet and is small image, download once for thumbnail
      if (
        !res.thumbBlob &&
        item.source === 'tdlib' &&
        item.tdFileId &&
        isNativeAndroid() &&
        inferKind(item.mime, item.name) === 'photo' &&
        item.sizeBytes > 0 &&
        item.sizeBytes <= 6 * 1024 * 1024
      ) {
        try {
          const dl = await tdDownloadFile({
            fileId: item.tdFileId,
            fileName: item.name,
            mimeType: item.mime,
          });
          if (!ac.signal.aborted && dl.localPath) {
            const srcUrl = convertNativeFileSrc(dl.localPath);
            activeUrl = srcUrl;
            setState({
              loading: false,
              thumbUrl: srcUrl,
              mediaStatus: 'verified_photo',
              detectedSignature: item.mime || 'image/jpeg',
              durationSec: item.durationSec,
            });
            if (onMetaResolved && item.mediaStatus !== 'verified_photo') {
              onMetaResolved(item.id, {
                mediaStatus: 'verified_photo',
                detectedMime: item.mime || 'image/jpeg',
                detectedSignature: 'TDLib Image',
              });
            }
            return;
          }
        } catch {
          // keep default validated result
        }
      }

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
        loading: false,
        thumbUrl: activeUrl,
        mediaStatus: res.mediaStatus,
        detectedSignature: res.detectedSignature,
        durationSec: res.durationSec,
      });

      if (onMetaResolved && item.mediaStatus !== res.mediaStatus) {
        onMetaResolved(item.id, {
          mediaStatus: res.mediaStatus,
          detectedMime: res.detectedMime,
          detectedSignature: res.detectedSignature,
          durationSec: res.durationSec,
          width: res.width,
          height: res.height,
        });
      }
      if (localBlob && !item.sha256 && res.mediaStatus !== 'pending') {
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
  }, [item.id, item.contentUri, item.tdFileId, enabled]);

  return state;
}

export const ItemThumbnail: React.FC<{
  item: NxItem;
  showThumb: boolean;
  size?: 'sm' | 'lg';
}> = ({ item, showThumb, size = 'sm' }) => {
  const kind: NxKind = item.isFolder ? 'folder' : inferKind(item.mime, item.name);
  const { loading, thumbUrl, mediaStatus } = useValidatedThumbnail(item, showThumb && !item.isFolder);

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

  // Only render thumbnail image when magic bytes & track verification succeeded!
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

  // Non-video / Disguised Archive (.zip.mp4, etc.): clean empty thumbnail surface with minimalist file card
  if (size === 'lg') {
    const isArchiveOrDisguised =
      mediaStatus === 'disguised_archive' || kind === 'zip' || item.name.toLowerCase().endsWith('.zip.mp4');
    return (
      <div className="flex flex-col items-center justify-center w-full h-full p-3 text-center bg-[var(--nx-surface-variant)]/45">
        <div className="w-11 h-11 rounded-2xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center mb-2">
          <KindIcon kind={isArchiveOrDisguised ? 'zip' : kind} className="w-5 h-5" />
        </div>
        <div className="text-[11px] font-semibold text-[var(--nx-text)] truncate max-w-full px-1">
          {item.name}
        </div>
        <div className="text-[10px] text-[var(--nx-muted)] tabular-nums mt-0.5">
          {formatBytes(item.sizeBytes)} · Non-Video / Arsip
        </div>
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
