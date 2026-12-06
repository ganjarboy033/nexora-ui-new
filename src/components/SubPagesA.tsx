import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CopyCheck,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileUp,
  FolderUp,
  HardDrive,
  KeyRound,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';
import { ArchivePattern, BackupSummary, NxSource, UiDensity } from '../types/nexora';
import { extractZipBlob } from '../utils/nexoraStorage';
import { formatBytes, formatDateTime, inferKind, sourceLabel } from '../utils/theme';

// 1. UPLOAD PAGE
export const NxUploadPage: React.FC = () => {
  const {
    uploadFiles,
    folderChoices,
    settings,
    filesFolder,
    showToast,
    openPage,
  } = useNexora();
  const [source, setSource] = useState<NxSource>('tdlib');
  const [folder, setFolder] = useState(filesFolder);
  const [useArchivePattern, setUseArchivePattern] = useState(true);
  const [extractZipOnUpload, setExtractZipOnUpload] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dirInputRef = useRef<HTMLInputElement | null>(null);

  const handleStartUpload = async () => {
    if (!selectedFiles.length) {
      showToast('Pilih minimal satu berkas atau folder terlebih dahulu.');
      return;
    }
    setUploading(true);
    try {
      const normalFiles: File[] = [];
      for (const f of selectedFiles) {
        if (extractZipOnUpload && f.name.toLowerCase().endsWith('.zip')) {
          const entries = await extractZipBlob(f);
          const extractedFiles = entries.map(
            (e) =>
              new File([e.blob], e.name, {
                type: 'application/octet-stream',
              })
          );
          await uploadFiles(extractedFiles, source, folder, useArchivePattern);
        } else {
          normalFiles.push(f);
        }
      }
      if (normalFiles.length) {
        await uploadFiles(normalFiles, source, folder, useArchivePattern);
      }
      setSelectedFiles([]);
      openPage('transfer');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unggahan gagal.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5 pb-12">
      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-[var(--nx-text)] mb-1">
              Penyedia Tujuan
            </label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as NxSource)}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]"
            >
              <option value="tdlib">Telegram TDLib Cloud</option>
              <option value="gdrive">Google Drive</option>
              <option value="github">GitHub Repository</option>
              <option value="lokal">Pustaka Lokal (IndexedDB)</option>
            </select>
          </div>
          {source !== 'lokal' && (
            <div>
              <label className="block font-semibold text-[var(--nx-text)] mb-1">
                Folder Tujuan (kosongkan untuk arsip tanggal)
              </label>
              <input
                type="text"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                list="nx-upload-folders"
                placeholder="Mis. Dokumen/2026"
                className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]"
              />
              <datalist id="nx-upload-folders">
                {folderChoices(source).map((f) => (
                  <option key={f || 'root'} value={f} />
                ))}
              </datalist>
            </div>
          )}
        </div>

        <div className="space-y-2 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={useArchivePattern}
              onChange={(e) => setUseArchivePattern(e.target.checked)}
              className="w-4 h-4 accent-[var(--nx-primary)]"
            />
            <span>
              Gunakan pola arsip tanggal otomatis ({settings.archivePattern}) bila folder kosong
            </span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={extractZipOnUpload}
              onChange={(e) => setExtractZipOnUpload(e.target.checked)}
              className="w-4 h-4 accent-[var(--nx-primary)]"
            />
            <span>Ekstrak isi arsip .zip secara otomatis saat diunggah</span>
          </label>
        </div>

        <div className="p-3 rounded-lg bg-[var(--nx-surface-variant)]/50 text-[11px] text-[var(--nx-muted)] tabular-nums">
          Batas unggah: {settings.maxUploadMb} MB · Ukuran chunk upload: {settings.chunkMb} MB
          {settings.wifiOnly ? ' · Hanya Wi-Fi aktif' : ''}
        </div>
      </section>

      <section className="p-6 rounded-xl border-2 border-dashed border-[var(--nx-border)] bg-[var(--nx-surface)] text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center">
          <UploadCloud className="w-6 h-6" />
        </div>
        <div className="text-sm font-bold text-[var(--nx-text)]">
          Pilih Semua Jenis Berkas, Foto, Video, Dokumen, atau Folder
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="*/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              setSelectedFiles((prev) => [...prev, ...files]);
              e.target.value = '';
            }}
          />
          <input
            ref={dirInputRef}
            type="file"
            multiple
            webkitdirectory=""
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              setSelectedFiles((prev) => [...prev, ...files]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold hover:opacity-90"
          >
            <FileUp className="w-3.5 h-3.5" /> Pilih Berkas
          </button>
          <button
            type="button"
            onClick={() => dirInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--nx-border)] text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
          >
            <FolderUp className="w-3.5 h-3.5" /> Pilih Folder
          </button>
        </div>

        {selectedFiles.length > 0 && (
          <div className="mt-4 text-left border-t border-[var(--nx-border)] pt-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="tabular-nums">{selectedFiles.length} berkas siap diunggah</span>
              <button
                type="button"
                onClick={() => setSelectedFiles([])}
                className="text-[var(--nx-danger)] hover:underline"
              >
                Kosongkan
              </button>
            </div>
            <div className="max-h-48 overflow-y-auto divide-y divide-[var(--nx-border)] rounded-lg border border-[var(--nx-border)]">
              {selectedFiles.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate font-medium">{f.name}</span>
                  <span className="text-[var(--nx-muted)] tabular-nums shrink-0">
                    {formatBytes(f.size)}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleStartUpload()}
                className="px-5 py-2 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {uploading ? 'Mengunggah...' : `Unggah ${selectedFiles.length} Berkas`}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

// 2. TRANSFER MANAGER PAGE
export const NxTransferPage: React.FC = () => {
  const {
    transfers,
    pauseTransfer,
    resumeTransfer,
    cancelTransfer,
    retryTransfer,
    clearCompletedTransfers,
  } = useNexora();
  const [subTab, setSubTab] = useState<'active' | 'done' | 'failed'>('active');

  const counts = useMemo(
    () => ({
      total: transfers.length,
      active: transfers.filter((t) => t.status === 'Menunggu' || t.status === 'Berjalan').length,
      paused: transfers.filter((t) => t.status === 'Dijeda').length,
      done: transfers.filter((t) => t.status === 'Selesai').length,
      failed: transfers.filter((t) => t.status === 'Gagal' || t.status === 'Dibatalkan').length,
    }),
    [transfers]
  );

  const visible = useMemo(() => {
    if (subTab === 'active') {
      return transfers.filter(
        (t) => t.status === 'Menunggu' || t.status === 'Berjalan' || t.status === 'Dijeda'
      );
    }
    if (subTab === 'done') return transfers.filter((t) => t.status === 'Selesai');
    return transfers.filter((t) => t.status === 'Gagal' || t.status === 'Dibatalkan');
  }, [transfers, subTab]);

  return (
    <div className="max-w-4xl space-y-4 pb-12">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {(
          [
            ['Total', counts.total],
            ['Aktif', counts.active],
            ['Dijeda', counts.paused],
            ['Selesai', counts.done],
            ['Gagal/Batal', counts.failed],
          ] as const
        ).map(([label, val]) => (
          <div
            key={label}
            className="p-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
          >
            <div className="text-[11px] text-[var(--nx-muted)]">{label}</div>
            <div className="text-lg font-bold text-[var(--nx-text)] tabular-nums mt-0.5">{val}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--nx-surface-variant)]">
          {(
            [
              ['active', `Aktif & Dijeda (${counts.active + counts.paused})`],
              ['done', `Selesai (${counts.done})`],
              ['failed', `Gagal / Batal (${counts.failed})`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSubTab(k)}
              className={`px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${
                subTab === k
                  ? 'bg-[var(--nx-surface)] text-[var(--nx-text)]'
                  : 'text-[var(--nx-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={clearCompletedTransfers}
          className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
        >
          Bersihkan Riwayat
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="p-8 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-center text-xs text-[var(--nx-muted)]">
          Tidak ada item pada kategori ini.
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] divide-y divide-[var(--nx-border)]">
          {visible.map((tx) => {
            const pct =
              tx.sizeBytes > 0 ? Math.min(100, Math.round((tx.transferredBytes / tx.sizeBytes) * 100)) : 100;
            return (
              <div key={tx.id} className="p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--nx-text)] truncate">
                      {tx.fileName}
                    </div>
                    <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                      {tx.direction.toUpperCase()} · {sourceLabel(tx.source)} → {tx.target} ·{' '}
                      {formatBytes(tx.sizeBytes)} · {tx.status}
                    </div>
                    {tx.error && (
                      <div className="text-[11px] text-[var(--nx-danger)] mt-0.5">{tx.error}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {tx.status === 'Berjalan' && (
                      <button
                        type="button"
                        onClick={() => pauseTransfer(tx.id)}
                        className="p-1.5 rounded-lg border border-[var(--nx-border)] hover:bg-[var(--nx-surface-variant)]"
                        title="Jeda"
                      >
                        <Pause className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {tx.status === 'Dijeda' && (
                      <button
                        type="button"
                        onClick={() => resumeTransfer(tx.id)}
                        className="p-1.5 rounded-lg border border-[var(--nx-border)] hover:bg-[var(--nx-surface-variant)]"
                        title="Lanjutkan"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(tx.status === 'Gagal' || tx.status === 'Dibatalkan') && (
                      <button
                        type="button"
                        onClick={() => retryTransfer(tx.id)}
                        className="p-1.5 rounded-lg border border-[var(--nx-border)] hover:bg-[var(--nx-surface-variant)]"
                        title="Ulangi"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(tx.status === 'Menunggu' || tx.status === 'Berjalan' || tx.status === 'Dijeda') && (
                      <button
                        type="button"
                        onClick={() => cancelTransfer(tx.id)}
                        className="p-1.5 rounded-lg border border-[var(--nx-border)] text-[var(--nx-danger)] hover:bg-[var(--nx-danger-bg)]"
                        title="Batalkan"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--nx-surface-variant)] overflow-hidden">
                  <div
                    className={`h-full ${
                      tx.status === 'Gagal' ? 'bg-[var(--nx-danger)]' : 'bg-[var(--nx-primary)]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// 3. DUPLICATE DETECTION PAGE
export const NxDuplicatePage: React.FC = () => {
  const { duplicateGroups, trashItems, openViewer } = useNexora();
  const [mode, setMode] = useState<'sha256' | 'name' | 'cross' | 'media'>('sha256');
  const groups = duplicateGroups(mode);

  return (
    <div className="max-w-4xl space-y-4 pb-12">
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--nx-surface-variant)] w-fit">
        {(
          [
            ['sha256', 'SHA-256 Identik'],
            ['name', 'Nama & Ukuran'],
            ['cross', 'Lintas Cloud'],
            ['media', 'Media Serupa'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setMode(k)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
              mode === k ? 'bg-[var(--nx-surface)] text-[var(--nx-text)]' : 'text-[var(--nx-muted)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {groups.length === 0 ? (
        <div className="p-10 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-center space-y-2">
          <CopyCheck className="w-8 h-8 mx-auto text-[var(--nx-primary)]" />
          <div className="text-sm font-bold text-[var(--nx-text)]">Tidak ada duplikat ditemukan</div>
          <div className="text-xs text-[var(--nx-muted)]">
            Semua berkas pada mode pemeriksaan ini unik.
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <div
              key={g.key}
              className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-[var(--nx-surface-variant)]/50 border-b border-[var(--nx-border)] flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[var(--nx-text)] tabular-nums">
                  {g.reason} · {g.items.length} salinan
                </div>
                <button
                  type="button"
                  onClick={() => trashItems(g.items.slice(1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--nx-danger)] text-white text-[11px] font-semibold"
                >
                  <Trash2 className="w-3 h-3" /> Kirim {g.items.length - 1} Duplikat ke Sampah
                </button>
              </div>
              <div className="divide-y divide-[var(--nx-border)]">
                {g.items.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openViewer(item)}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--nx-surface-variant)]/40"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--nx-text)] truncate">
                        {idx === 0 ? '[Asli] ' : '[Duplikat] '}
                        {item.name}
                      </div>
                      <div className="text-[11px] text-[var(--nx-muted)] truncate tabular-nums">
                        {sourceLabel(item.source)} · {item.folder || 'Root'} ·{' '}
                        {formatBytes(item.sizeBytes)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// 4. TRASH PAGE
export const TrashPage: React.FC = () => {
  const { trash, restoreTrashItem, purgeTrashItem, emptyTrash } = useNexora();
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  return (
    <div className="max-w-4xl space-y-4 pb-12">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs text-[var(--nx-muted)] tabular-nums">
          {trash.length} item berada di Sampah
        </div>
        {trash.length > 0 && !confirmEmpty && (
          <button
            type="button"
            onClick={() => setConfirmEmpty(true)}
            className="px-3.5 py-1.5 rounded-lg bg-[var(--nx-danger)] text-white text-xs font-semibold"
          >
            Kosongkan Sampah Permanen
          </button>
        )}
      </div>

      {confirmEmpty && (
        <div className="p-4 rounded-xl border border-[var(--nx-danger)] bg-[var(--nx-danger-bg)] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold text-[var(--nx-danger)]">
            Hapus permanen semua {trash.length} item dan cache lokalnya?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await emptyTrash();
                setConfirmEmpty(false);
              }}
              className="px-3 py-1.5 rounded-lg bg-[var(--nx-danger)] text-white text-xs font-semibold"
            >
              Ya, Kosongkan
            </button>
            <button
              type="button"
              onClick={() => setConfirmEmpty(false)}
              className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-medium"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {trash.length === 0 ? (
        <div className="p-10 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-center text-xs text-[var(--nx-muted)]">
          Sampah kosong.
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] divide-y divide-[var(--nx-border)]">
          {trash.map((tr) => (
            <div key={tr.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--nx-text)] truncate">
                  {tr.item.name}
                </div>
                <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                  {sourceLabel(tr.originalSource)} · {tr.originalFolder || 'Root'} ·{' '}
                  {formatBytes(tr.item.sizeBytes)} · Dihapus {formatDateTime(tr.deletedAt)}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => restoreTrashItem(tr.id)}
                  className="px-2.5 py-1 rounded-lg border border-[var(--nx-border)] text-xs font-medium text-[var(--nx-primary)] hover:bg-[var(--nx-primary-container)]/40"
                >
                  Pulihkan
                </button>
                <button
                  type="button"
                  onClick={() => void purgeTrashItem(tr.id)}
                  className="px-2.5 py-1 rounded-lg border border-[var(--nx-danger)]/40 text-xs font-medium text-[var(--nx-danger)] hover:bg-[var(--nx-danger-bg)]"
                >
                  Hapus Permanen
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// 5. ACTIVITY PAGE
export const ActivityPage: React.FC = () => {
  const { activities, exportActivityCsv } = useNexora();
  const [actionFilter, setActionFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const filtered = useMemo(() => {
    const startMs = startDate ? new Date(`${startDate}T00:00:00`).getTime() : 0;
    const endMs = endDate ? new Date(`${endDate}T23:59:59`).getTime() : Number.MAX_SAFE_INTEGER;
    return activities.filter((a) => {
      if (actionFilter !== 'all' && a.action !== actionFilter) return false;
      if (a.createdAt < startMs || a.createdAt > endMs) return false;
      return true;
    });
  }, [activities, actionFilter, startDate, endDate]);

  return (
    <div className="max-w-4xl space-y-4 pb-12">
      <div className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] flex flex-wrap items-end gap-3 text-xs">
        <div>
          <label className="block font-semibold mb-1">Aksi</label>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
          >
            <option value="all">Semua Aksi</option>
            <option value="upload">Upload</option>
            <option value="download">Download</option>
            <option value="delete">Hapus</option>
            <option value="restore">Pulihkan</option>
            <option value="rename">Ubah Nama</option>
            <option value="move">Pindah / Salin</option>
            <option value="create">Buat Folder / File</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold mb-1">Dari Tanggal</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Sampai Tanggal</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
          />
        </div>
        <button
          type="button"
          onClick={() => exportActivityCsv(actionFilter, startDate, endDate)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--nx-primary)] text-white font-semibold ml-auto"
        >
          <Download className="w-3.5 h-3.5" /> Ekspor CSV (UTF-8 BOM)
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-center text-xs text-[var(--nx-muted)]">
          Belum ada riwayat aktivitas untuk filter ini.
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] divide-y divide-[var(--nx-border)]">
          {filtered.map((a) => (
            <div key={a.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-[var(--nx-text)] truncate">
                  [{a.action.toUpperCase()}] {a.fileName}
                </div>
                <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                  {sourceLabel(a.source)} · {a.archivePath || 'Root'} · {formatBytes(a.sizeBytes)}
                </div>
              </div>
              <div className="text-[11px] text-[var(--nx-muted)] tabular-nums shrink-0">
                {formatDateTime(a.createdAt)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// 6. STORAGE & ANALYTICS PAGE
export const StoragePage: React.FC = () => {
  const { items, bytesBySource, nativeAndroid, deviceStorageStats, refreshDeviceStorageStats } =
    useNexora();
  const [quota, setQuota] = useState<{ usage?: number; quota?: number } | null>(null);
  const [refreshingHw, setRefreshingHw] = useState(false);

  React.useEffect(() => {
    if (navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => setQuota({ usage: est.usage, quota: est.quota }))
        .catch(() => undefined);
    }
    if (nativeAndroid) {
      void refreshDeviceStorageStats();
    }
  }, [nativeAndroid, refreshDeviceStorageStats]);

  const totalBytes = Object.values(bytesBySource).reduce((a, b) => a + b, 0);

  const byCategory = useMemo(() => {
    const counts: Record<string, { count: number; bytes: number }> = {};
    for (const item of items) {
      if (item.isFolder) continue;
      const k = inferKind(item.mime, item.name);
      if (!counts[k]) counts[k] = { count: 0, bytes: 0 };
      counts[k].count++;
      counts[k].bytes += item.sizeBytes;
    }
    return Object.entries(counts).sort((a, b) => b[1].bytes - a[1].bytes);
  }, [items]);

  const topExtensions = useMemo(() => {
    const map = new Map<string, { count: number; bytes: number }>();
    for (const item of items) {
      if (item.isFolder) continue;
      const ext = (item.name.split('.').pop() || 'tanpa ekstensi').toLowerCase();
      const prev = map.get(ext) ?? { count: 0, bytes: 0 };
      map.set(ext, { count: prev.count + 1, bytes: prev.bytes + item.sizeBytes });
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1].bytes - a[1].bytes)
      .slice(0, 6);
  }, [items]);

  const topLargest = useMemo(
    () =>
      [...items]
        .filter((i) => !i.isFolder)
        .sort((a, b) => b.sizeBytes - a.sizeBytes)
        .slice(0, 5),
    [items]
  );

  const monthlyStats = useMemo(() => {
    const map = new Map<string, { count: number; bytes: number }>();
    for (const i of items) {
      if (i.isFolder) continue;
      const d = new Date(i.createdAtMs || Date.now());
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const prev = map.get(key) ?? { count: 0, bytes: 0 };
      map.set(key, { count: prev.count + 1, bytes: prev.bytes + i.sizeBytes });
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12);
  }, [items]);

  return (
    <div className="max-w-4xl space-y-5 pb-12">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]">
          <div className="text-xs text-[var(--nx-muted)]">Total Terindeks</div>
          <div className="text-xl font-bold text-[var(--nx-text)] tabular-nums mt-1">
            {formatBytes(totalBytes)}
          </div>
          <div className="text-[11px] text-[var(--nx-muted)] tabular-nums mt-0.5">
            {items.length} berkas aktif
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]">
          <div className="text-xs text-[var(--nx-muted)]">Telegram Cloud + GitHub</div>
          <div className="text-xl font-bold text-[var(--nx-text)] tabular-nums mt-1">
            {formatBytes(bytesBySource.tdlib + bytesBySource.github)}
          </div>
          <div className="text-[11px] text-[var(--nx-muted)] tabular-nums mt-0.5">
            Drive: {formatBytes(bytesBySource.gdrive)}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]">
          <div className="text-xs text-[var(--nx-muted)]">Kuota Cache Aplikasi</div>
          <div className="text-xl font-bold text-[var(--nx-text)] tabular-nums mt-1">
            {quota?.usage !== undefined ? formatBytes(quota.usage) : '—'}
          </div>
          <div className="text-[11px] text-[var(--nx-muted)] tabular-nums mt-0.5">
            Kapasitas: {quota?.quota ? formatBytes(quota.quota) : 'Tidak terbatas'}
          </div>
        </div>
      </div>

      {/* Physical Android Storage Inspector (LocalStorageInspector.kt) */}
      {nativeAndroid && deviceStorageStats && (
        <section className="nx-expressive-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--nx-text)]">
              <Smartphone className="w-4 h-4 text-[var(--nx-primary)]" /> Penyimpanan Fisik Perangkat Android
            </div>
            <button
              type="button"
              disabled={refreshingHw}
              onClick={async () => {
                setRefreshingHw(true);
                await refreshDeviceStorageStats();
                setRefreshingHw(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--nx-border)] text-[11px] font-semibold hover:bg-[var(--nx-surface-variant)]"
            >
              <RefreshCw className={`w-3 h-3 ${refreshingHw ? 'animate-spin' : ''}`} /> Segarkan
            </button>
          </div>
          <div className="space-y-2.5">
            {deviceStorageStats.volumes.map((vol) => {
              const total = vol.totalBytes ?? 0;
              const used = vol.usedBytes ?? 0;
              const avail = vol.availableBytes ?? 0;
              const pct = total > 0 ? Math.round((used / total) * 100) : 0;
              return (
                <div key={vol.id || vol.label} className="space-y-1">
                  <div className="flex flex-wrap justify-between text-xs tabular-nums gap-2">
                    <span className="font-semibold text-[var(--nx-text)]">
                      {vol.label} {vol.kind !== 'Internal' ? `(${vol.kind})` : ''}
                    </span>
                    <span className="text-[var(--nx-muted)]">
                      {total > 0
                        ? `Terpakai ${formatBytes(used)} / ${formatBytes(total)} · Sisa ${formatBytes(avail)} (${pct}%)`
                        : 'Terdeteksi'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--nx-surface-variant)] overflow-hidden">
                    <div className="h-full bg-[var(--nx-primary)]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Per Source Breakdown */}
      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <h3 className="text-xs font-bold text-[var(--nx-text)]">Distribusi Per Penyedia</h3>
        <div className="space-y-2">
          {(['tdlib', 'gdrive', 'gphotos', 'github', 'lokal'] as NxSource[]).map((src) => {
            const b = bytesBySource[src] ?? 0;
            const pct = totalBytes > 0 ? Math.round((b / totalBytes) * 100) : 0;
            return (
              <div key={src} className="space-y-1">
                <div className="flex justify-between text-xs tabular-nums">
                  <span className="font-medium">{sourceLabel(src)}</span>
                  <span>
                    {formatBytes(b)} ({pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--nx-surface-variant)] overflow-hidden">
                  <div className="h-full bg-[var(--nx-primary)]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-2.5">
          <h3 className="text-xs font-bold text-[var(--nx-text)]">Kategori & Ekstensi</h3>
          {byCategory.length === 0 ? (
            <div className="text-xs text-[var(--nx-muted)]">Belum ada data.</div>
          ) : (
            <div className="space-y-1.5 text-xs">
              {byCategory.map(([cat, stat]) => (
                <div key={cat} className="flex justify-between tabular-nums">
                  <span className="uppercase font-medium text-[var(--nx-muted)]">{cat}</span>
                  <span>
                    {stat.count} file · {formatBytes(stat.bytes)}
                  </span>
                </div>
              ))}
              {topExtensions.length > 0 && (
                <div className="pt-2 border-t border-[var(--nx-border)] space-y-1">
                  <div className="text-[11px] font-semibold text-[var(--nx-muted)]">
                    Ekstensi Teratas
                  </div>
                  {topExtensions.map(([ext, st]) => (
                    <div key={ext} className="flex justify-between tabular-nums">
                      <span className="font-mono">.{ext}</span>
                      <span>
                        {st.count}x · {formatBytes(st.bytes)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-2.5">
          <h3 className="text-xs font-bold text-[var(--nx-text)]">5 Berkas Terbesar & Periode</h3>
          {topLargest.length === 0 ? (
            <div className="text-xs text-[var(--nx-muted)]">Belum ada data.</div>
          ) : (
            <div className="space-y-1.5 text-xs">
              {topLargest.map((f) => (
                <div key={f.id} className="flex justify-between gap-2 tabular-nums">
                  <span className="truncate font-medium">{f.name}</span>
                  <span className="shrink-0 text-[var(--nx-muted)]">{formatBytes(f.sizeBytes)}</span>
                </div>
              ))}
              {monthlyStats.length > 0 && (
                <div className="pt-2 border-t border-[var(--nx-border)] space-y-1">
                  <div className="text-[11px] font-semibold text-[var(--nx-muted)]">
                    Aktivitas Bulanan
                  </div>
                  {monthlyStats.map(([m, st]) => (
                    <div key={m} className="flex justify-between tabular-nums">
                      <span>{m}</span>
                      <span>
                        {st.count} berkas · {formatBytes(st.bytes)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

// 7. CHANNELS PAGE
export const ChannelsPage: React.FC = () => {
  const {
    channels,
    tdAuth,
    selectChannel,
    createStorageChannel,
    connectManualChannel,
    importForumTopics,
  } = useNexora();
  const [newTitle, setNewTitle] = useState('');
  const [manualChat, setManualChat] = useState('');

  return (
    <div className="max-w-3xl space-y-4 pb-12">
      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-[var(--nx-text)]">
              Target Penyimpanan Aktif: {tdAuth.activeChatTitle}
            </div>
            <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
              Chat ID: {tdAuth.activeChatId}
            </div>
          </div>
          <button
            type="button"
            onClick={() => createStorageChannel('Nexora Cloud Storage')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Buat Channel Nexora Cloud
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newTitle.trim()) return;
            createStorageChannel(newTitle);
            setNewTitle('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Nama channel penyimpanan baru..."
            className="flex-1 px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg border border-[var(--nx-border)] text-xs font-semibold hover:bg-[var(--nx-surface-variant)]"
          >
            Buat
          </button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!manualChat.trim()) return;
            connectManualChannel(manualChat);
            setManualChat('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={manualChat}
            onChange={(e) => setManualChat(e.target.value)}
            placeholder="Hubungkan Chat ID (-100...) atau @username..."
            className="flex-1 px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg border border-[var(--nx-border)] text-xs font-semibold hover:bg-[var(--nx-surface-variant)]"
          >
            Hubungkan
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] divide-y divide-[var(--nx-border)]">
        {channels.map((ch) => {
          const active = tdAuth.activeChatId === ch.chatId;
          return (
            <div key={ch.chatId} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--nx-text)]">
                  {ch.title} {active ? '· Aktif' : ''}
                </div>
                <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                  ID: {ch.chatId} · Tipe: {ch.type} · Topik forum: {ch.forumTopics.length}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {ch.forumTopics.length > 0 && (
                  <button
                    type="button"
                    onClick={() => importForumTopics(ch.chatId)}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium hover:bg-[var(--nx-surface-variant)]"
                  >
                    Impor Topik Forum
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => selectChannel(ch.chatId)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    active
                      ? 'bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)]'
                      : 'bg-[var(--nx-primary)] text-white'
                  }`}
                >
                  {active ? 'Terpilih' : 'Gunakan Chat Ini'}
                </button>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};

// 8. BACKUP & RESTORE (.json / .nexora) PAGE
export const BackupPage: React.FC = () => {
  const { exportBackup, inspectBackup, importBackup, showToast } = useNexora();
  const [exportPass, setExportPass] = useState('');
  const [showExportPass, setShowExportPass] = useState(false);
  const [includeConfig, setIncludeConfig] = useState(true);
  const [includeSecrets, setIncludeSecrets] = useState(true);

  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPass, setImportPass] = useState('');
  const [showImportPass, setShowImportPass] = useState(false);
  const [summary, setSummary] = useState<BackupSummary | null>(null);
  const [restoredLines, setRestoredLines] = useState<string[]>([]);

  const handleInspect = async () => {
    if (!importFile) {
      showToast('Pilih file .json atau .nexora terlebih dahulu.');
      return;
    }
    try {
      const s = await inspectBackup(importFile, importPass);
      setSummary(s);
      setRestoredLines([]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membaca file backup.');
    }
  };

  const handleRestore = async () => {
    if (!importFile) return;
    try {
      const lines = await importBackup(importFile, importPass);
      setRestoredLines(lines);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memulihkan backup.');
    }
  };

  return (
    <div className="max-w-3xl space-y-5 pb-12">
      {/* Export */}
      <section className="nx-expressive-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[var(--nx-text)]">
          <ShieldCheck className="w-4 h-4 text-[var(--nx-primary)]" /> Ekspor Konfigurasi & Backup (.nexora / .json)
        </div>
        <p className="text-xs text-[var(--nx-muted)]">
          Mengekspor katalog indeks, folder virtual, aturan auto-backup, preferensi UI, dan kredensial.
          Gunakan format terenkripsi AES-256-GCM (.nexora) dengan kata sandi atau JSON biasa (.json).
        </p>
        <div className="relative">
          <input
            type={showExportPass ? 'text' : 'password'}
            value={exportPass}
            onChange={(e) => setExportPass(e.target.value)}
            placeholder="Kata sandi enkripsi AES-256-GCM (wajib utk .nexora terenkripsi)"
            className="w-full pl-3 pr-10 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs"
          />
          <button
            type="button"
            onClick={() => setShowExportPass((p) => !p)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--nx-muted)]"
            aria-label="Lihat atau sembunyikan passphrase ekspor"
          >
            {showExportPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        <div className="space-y-1.5 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={includeConfig}
              onChange={(e) => setIncludeConfig(e.target.checked)}
              className="w-4 h-4 accent-[var(--nx-primary)]"
            />
            <span>Sertakan konfigurasi Telegram, Google & GitHub</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSecrets}
              onChange={(e) => setIncludeSecrets(e.target.checked)}
              className="w-4 h-4 accent-[var(--nx-primary)]"
            />
            <span>
              Sertakan seluruh kredensial & token rahasia (API ID/Hash, Bot Token, Client Secret, PAT)
            </span>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (!exportPass.trim()) {
                showToast('Isi kata sandi untuk mengunduh file .nexora terenkripsi.');
                return;
              }
              void exportBackup(exportPass, includeConfig, includeSecrets, 'nexora');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> Unduh Terenkripsi (.nexora)
          </button>
          <button
            type="button"
            onClick={() => void exportBackup('', includeConfig, includeSecrets, 'json')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-semibold hover:bg-[var(--nx-surface-variant)]"
          >
            <FileJson className="w-3.5 h-3.5" /> Unduh JSON Biasa (.json)
          </button>
        </div>
      </section>

      {/* Import */}
      <section className="nx-expressive-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[var(--nx-text)]">
          <KeyRound className="w-4 h-4 text-[var(--nx-primary)]" /> Impor & Pulihkan Backup (.json / .nexora)
        </div>
        <input
          type="file"
          accept=".nexora,.json,application/json"
          onChange={(e) => {
            const picked = e.target.files?.[0] ?? null;
            setImportFile(picked);
            setSummary(null);
            setRestoredLines([]);
          }}
          className="block w-full text-xs text-[var(--nx-text)]"
        />
        <div className="relative">
          <input
            type={showImportPass ? 'text' : 'password'}
            value={importPass}
            onChange={(e) => setImportPass(e.target.value)}
            placeholder="Kata sandi dekripsi (kosongkan jika file .json biasa)"
            className="w-full pl-3 pr-10 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs"
          />
          <button
            type="button"
            onClick={() => setShowImportPass((p) => !p)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--nx-muted)]"
            aria-label="Lihat atau sembunyikan passphrase impor"
          >
            {showImportPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleRestore()}
            disabled={!importFile}
            className="px-4 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold disabled:opacity-50"
          >
            Pulihkan Langsung (1-Klik)
          </button>
          <button
            type="button"
            onClick={() => void handleInspect()}
            disabled={!importFile}
            className="px-4 py-2 rounded-xl border border-[var(--nx-border)] text-xs font-semibold hover:bg-[var(--nx-surface-variant)] disabled:opacity-50"
          >
            Periksa Isi Terlebih Dahulu
          </button>
        </div>

        {summary && (
          <div className="p-3 rounded-xl bg-[var(--nx-surface-variant)]/50 text-xs space-y-1 tabular-nums">
            <div className="font-bold">Ringkasan Backup:</div>
            <div>Dibuat: {summary.createdAt} · Versi: {summary.appVersion}</div>
            <div>Storage Chat: {summary.storageTitle}</div>
            <div>
              Item: {summary.itemCount} · Folder: {summary.folderCount} · Pengaturan:{' '}
              {summary.settingsCount} · Kredensial: {summary.hasSecrets ? 'Ya' : 'Tidak'}
            </div>
          </div>
        )}

        {restoredLines.length > 0 && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1">
            {restoredLines.map((l) => (
              <div key={l} className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>{l}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

// 9. CUSTOMIZE PAGE
export const CustomizePage: React.FC = () => {
  const {
    settings,
    updateSettings,
    resetAppearanceAndBehavior,
    linkConfig,
    setLinkConfig,
  } = useNexora();

  return (
    <div className="max-w-3xl space-y-5 pb-12">
      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-4 text-xs">
        <h3 className="font-bold text-[var(--nx-text)]">Tata Letak & Tampilan Explorer</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold mb-1">Kepadatan Daftar</label>
            <select
              value={settings.density}
              onChange={(e) => updateSettings({ density: e.target.value as UiDensity })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              <option value="compact">Padat (Compact)</option>
              <option value="standard">Standar</option>
              <option value="comfortable">Lega (Comfortable)</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Tampilan Tab Files</label>
            <select
              value={settings.filesView}
              onChange={(e) => updateSettings({ filesView: e.target.value as 'list' | 'grid' })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              <option value="list">Daftar (List)</option>
              <option value="grid">Grid</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Kolom Gallery</label>
            <select
              value={settings.galleryColumns}
              onChange={(e) =>
                updateSettings({ galleryColumns: Number(e.target.value) as 2 | 3 | 4 | 5 })
              }
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              {[2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} Kolom
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          {(
            [
              ['showThumbs', 'Tampilkan pratinjau thumbnail gambar'],
              ['showTags', 'Tampilkan label Favorit / Arsip / Offline'],
              ['bottomNavVisible', 'Tampilkan Bar Navigasi Bawah (Default: OFF)'],
              ['topFilterVisible', 'Tampilkan Bar Filter Atas di Galeri'],
              ['topFilterAutoHide', 'Auto-Hide Bar Filter Atas saat scroll ke bawah'],
              ['navLabels', 'Tampilkan teks label di bar navigasi bawah'],
              ['showTdPill', 'Tampilkan status Telegram TDLib di sidebar'],
              ['showGooglePill', 'Tampilkan status Google Drive di sidebar'],
              ['wifiOnly', 'Batasi sinkronisasi besar hanya saat Wi-Fi'],
              ['autoRefreshStart', 'Segarkan katalog otomatis saat membuka aplikasi'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings[key])}
                onChange={(e) => updateSettings({ [key]: e.target.checked })}
                className="w-4 h-4 accent-[var(--nx-primary)]"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3 text-xs">
        <h3 className="font-bold text-[var(--nx-text)]">Sinkronisasi, Chunking & Endpoint</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1 tabular-nums">
              Batas Maksimal Upload (MB): {settings.maxUploadMb} MB
            </label>
            <input
              type="range"
              min={50}
              max={4000}
              step={50}
              value={settings.maxUploadMb}
              onChange={(e) => updateSettings({ maxUploadMb: Number(e.target.value) })}
              className="w-full accent-[var(--nx-primary)]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1 tabular-nums">
              Ukuran Chunk Upload (MB): {settings.chunkMb} MB
            </label>
            <input
              type="range"
              min={50}
              max={1900}
              step={50}
              value={settings.chunkMb}
              onChange={(e) => updateSettings({ chunkMb: Number(e.target.value) })}
              className="w-full accent-[var(--nx-primary)]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Pola Arsip Tanggal</label>
            <select
              value={settings.archivePattern}
              onChange={(e) => updateSettings({ archivePattern: e.target.value as ArchivePattern })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              <option value="year/month/day/hour">Tahun / Bulan / Tanggal / Jam</option>
              <option value="year/month/day">Tahun / Bulan / Tanggal</option>
              <option value="year/month">Tahun / Bulan</option>
              <option value="year">Tahun saja</option>
              <option value="flat">Datar (Root)</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Tab Awal</label>
            <select
              value={settings.startTab}
              onChange={(e) =>
                updateSettings({
                  startTab: e.target.value as 'photos' | 'search' | 'sharing' | 'library' | 'files',
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              <option value="photos">Foto (Galeri Lavender)</option>
              <option value="files">Explorer Klasik</option>
              <option value="search">Cari</option>
              <option value="library">Pustaka</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">GitHub API Base URL</label>
            <input
              type="url"
              value={linkConfig.githubApiBase}
              onChange={(e) =>
                setLinkConfig((prev) => ({ ...prev, githubApiBase: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Auto-Refresh Interval (menit, 0 = off)</label>
            <input
              type="number"
              min={0}
              max={1440}
              value={settings.autoRefreshMinutes}
              onChange={(e) =>
                updateSettings({ autoRefreshMinutes: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
          </div>
        </div>
        <div className="pt-2">
          <button
            type="button"
            onClick={resetAppearanceAndBehavior}
            className="px-3.5 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium hover:bg-[var(--nx-surface-variant)]"
          >
            Reset Tampilan & Perilaku ke Bawaan
          </button>
        </div>
      </section>
    </div>
  );
};

// 10. OFFLINE SESSION CACHE PAGE
export const CachePage: React.FC = () => {
  const { items, cached, clearSessionCache, openViewer } = useNexora();
  const cachedItems = items.filter((i) => i.source === 'lokal' || cached.has(i.id));
  const totalBytes = cachedItems.reduce((a, b) => a + b.sizeBytes, 0);

  return (
    <div className="max-w-3xl space-y-4 pb-12">
      <div className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <HardDrive className="w-5 h-5 text-[var(--nx-primary)]" />
          <div>
            <div className="text-xs font-bold text-[var(--nx-text)] tabular-nums">
              {cachedItems.length} berkas tersedia offline ({formatBytes(totalBytes)})
            </div>
            <div className="text-[11px] text-[var(--nx-muted)]">
              Disimpan lokal di IndexedDB browser untuk pratinjau cepat.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={clearSessionCache}
          className="px-3.5 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-semibold hover:bg-[var(--nx-surface-variant)]"
        >
          Bersihkan Cache Sesi
        </button>
      </div>

      {cachedItems.length === 0 ? (
        <div className="p-8 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-center text-xs text-[var(--nx-muted)]">
          Belum ada berkas di cache sesi offline.
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] divide-y divide-[var(--nx-border)]">
          {cachedItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openViewer(item)}
              className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--nx-surface-variant)]/40"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{item.name}</div>
                <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                  {sourceLabel(item.source)} · {formatBytes(item.sizeBytes)}
                </div>
              </div>
              <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
