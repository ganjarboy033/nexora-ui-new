import React, { useEffect, useState } from 'react';
import {
  Archive,
  Cloud,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FolderInput,
  FolderLock,
  Info,
  PackageOpen,
  Star,
  Tag,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';
import { NxItem, NxSource } from '../types/nexora';
import { formatBytes, sourceLabel } from '../utils/theme';

export type ModalState =
  | { type: 'none' }
  | { type: 'menu'; item: NxItem }
  | { type: 'info'; item: NxItem }
  | { type: 'create'; isFolder: boolean }
  | { type: 'rename'; item: NxItem }
  | { type: 'delete'; targets: NxItem[] }
  | { type: 'movecopy'; targets: NxItem[]; copy: boolean }
  | { type: 'labels'; item: NxItem };

interface ActionModalsProps {
  modal: ModalState;
  setModal: (m: ModalState) => void;
}

export const ActionModals: React.FC<ActionModalsProps> = ({ modal, setModal }) => {
  const {
    tab,
    filesFolder,
    galleryFolder,
    filter,
    openViewer,
    downloadItem,
    extractZipHere,
    pinOffline,
    toggleFavorite,
    toggleArchive,
    isFav,
    isArchived,
    isCached,
    labelsOf,
    setItemLabels,
    createFolder,
    createTextFile,
    renameItem,
    trashItems,
    purgeItems,
    transferItems,
    channels,
    folderChoices,
    tdAuth,
    setDetailItem,
    openPage,
    setFilesFolder,
    setGalleryFolder,
    toggleSafeVaultItem,
    openDestinationSheet,
  } = useNexora();

  const [nameInput, setNameInput] = useState('');
  const [bodyInput, setBodyInput] = useState('');
  const [sourceInput, setSourceInput] = useState<NxSource>('tdlib');
  const [destSource, setDestSource] = useState<NxSource>('tdlib');
  const [destFolder, setDestFolder] = useState('');
  const [destChatId, setDestChatId] = useState<number>(tdAuth.activeChatId);
  const [labelText, setLabelText] = useState('');

  const currentFolder = tab === 'photos' ? galleryFolder : filesFolder;

  useEffect(() => {
    if (modal.type === 'create') {
      setNameInput(modal.isFolder ? '' : 'catatan.txt');
      setBodyInput('');
      const defaultSrc: NxSource =
        filter === 'github' || filter === 'gdrive' || filter === 'lokal' ? filter : 'tdlib';
      setSourceInput(defaultSrc);
    } else if (modal.type === 'rename') {
      setNameInput(modal.item.name);
    } else if (modal.type === 'movecopy') {
      const first = modal.targets[0];
      const src: NxSource = first && first.source !== 'mixed' ? first.source : 'tdlib';
      setDestSource(src);
      setDestFolder(first?.folder ?? currentFolder);
      setDestChatId(tdAuth.activeChatId);
    } else if (modal.type === 'labels') {
      setLabelText(labelsOf(modal.item).join(', '));
    }
  }, [modal, filter, currentFolder, tdAuth.activeChatId, labelsOf]);

  useEffect(() => {
    if (modal.type === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModal({ type: 'none' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal.type, setModal]);

  if (modal.type === 'none') return null;

  const close = () => setModal({ type: 'none' });

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={close}
    >
      <div
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[var(--nx-surface)] border border-[var(--nx-border)] shadow-xl overflow-hidden max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* MENU SHEET */}
        {modal.type === 'menu' && (
          <>
            <div className="px-4 py-3 border-b border-[var(--nx-border)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[var(--nx-text)] truncate">
                  {modal.item.name}
                </div>
                <div className="text-[11px] text-[var(--nx-muted)] truncate tabular-nums">
                  {modal.item.isFolder
                    ? `Folder · ${modal.item.fileCount} berkas`
                    : `${formatBytes(modal.item.sizeBytes)} · ${sourceLabel(modal.item.source)}`}
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                className="p-1.5 rounded-lg text-[var(--nx-muted)] hover:bg-[var(--nx-surface-variant)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 overflow-y-auto divide-y divide-[var(--nx-border)]/60">
              <div className="py-1 space-y-0.5">
                {!modal.item.isFolder ? (
                  <button
                    type="button"
                    onClick={() => {
                      openViewer(modal.item);
                      close();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                  >
                    <ExternalLink className="w-4 h-4 text-[var(--nx-primary)]" /> Buka / Pratinjau
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const next = modal.item.folder
                        ? `${modal.item.folder}/${modal.item.name}`
                        : modal.item.name;
                      if (tab === 'photos') setGalleryFolder(next);
                      else setFilesFolder(next);
                      close();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                  >
                    <ExternalLink className="w-4 h-4 text-[var(--nx-primary)]" /> Buka Folder
                  </button>
                )}

                {!modal.item.isFolder && (
                  <button
                    type="button"
                    onClick={() => {
                      void downloadItem(modal.item);
                      close();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                  >
                    <Download className="w-4 h-4" /> Unduh ke Perangkat
                  </button>
                )}

                {!modal.item.isFolder &&
                  (modal.item.name.toLowerCase().endsWith('.zip') ||
                    modal.item.name.toLowerCase().endsWith('.zip.mp4') ||
                    modal.item.mediaStatus === 'disguised_archive') && (
                  <button
                    type="button"
                    onClick={() => {
                      void extractZipHere(modal.item);
                      close();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                  >
                    <PackageOpen className="w-4 h-4 text-[var(--nx-primary)]" /> Ekstrak ZIP di Sini
                  </button>
                )}
              </div>

              {!modal.item.isFolder && (
                <div className="py-1 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      toggleFavorite(modal.item);
                      close();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                  >
                    <Star className={`w-4 h-4 ${isFav(modal.item) ? 'text-amber-500' : ''}`} />
                    {isFav(modal.item) ? 'Hapus dari Favorit' : 'Tandai Favorit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleArchive(modal.item);
                      close();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                  >
                    <Archive className="w-4 h-4" />
                    {isArchived(modal.item) ? 'Keluarkan dari Arsip' : 'Pindahkan ke Arsip Tersembunyi'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void pinOffline(modal.item);
                      close();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                  >
                    <Zap className={`w-4 h-4 ${isCached(modal.item) ? 'text-amber-500' : ''}`} />
                    {isCached(modal.item) ? 'Sudah di Cache Offline' : 'Simpan ke Cache Offline'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      openDestinationSheet('backup', [modal.item]);
                      close();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                  >
                    <Cloud className="w-4 h-4 text-[var(--nx-primary)]" /> Cadangkan ke Cloud Pilihan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleSafeVaultItem(modal.item);
                      close();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                  >
                    <FolderLock className="w-4 h-4 text-[var(--nx-primary)]" />
                    {modal.item.inSafeVault ? 'Keluarkan dari Folder Aman' : 'Pindahkan ke Folder Aman (PIN)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setModal({ type: 'labels', item: modal.item })}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                  >
                    <Tag className="w-4 h-4" /> Atur Label ({labelsOf(modal.item).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setModal({ type: 'info', item: modal.item })}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                  >
                    <Info className="w-4 h-4" /> Info & SHA-256
                  </button>
                </div>
              )}

              <div className="py-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => setModal({ type: 'rename', item: modal.item })}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                >
                  <Edit3 className="w-4 h-4" /> Ubah Nama
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setModal({ type: 'movecopy', targets: [modal.item], copy: false })
                  }
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                >
                  <FolderInput className="w-4 h-4" /> Pindahkan ke Folder / Cloud
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setModal({ type: 'movecopy', targets: [modal.item], copy: true })
                  }
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                >
                  <Copy className="w-4 h-4" /> Salin ke Folder / Cloud
                </button>
                <button
                  type="button"
                  onClick={() => setModal({ type: 'delete', targets: [modal.item] })}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-[var(--nx-danger)] hover:bg-[var(--nx-danger-bg)]"
                >
                  <Trash2 className="w-4 h-4" /> Hapus
                </button>
              </div>
            </div>
          </>
        )}

        {/* INFO SHEET */}
        {modal.type === 'info' && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--nx-text)]">Detail Berkas</h3>
              <button
                type="button"
                onClick={close}
                className="p-1 rounded-lg text-[var(--nx-muted)] hover:bg-[var(--nx-surface-variant)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface-variant)]/40 p-3 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--nx-muted)]">Nama</span>
                <span className="font-semibold text-right break-all">{modal.item.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--nx-muted)]">Penyedia</span>
                <span className="font-medium">{sourceLabel(modal.item.source)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--nx-muted)]">Folder</span>
                <span className="font-medium">{modal.item.folder || 'Root'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--nx-muted)]">Ukuran</span>
                <span className="font-semibold tabular-nums">
                  {formatBytes(modal.item.sizeBytes)} ({modal.item.sizeBytes.toLocaleString()} B)
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--nx-muted)]">MIME</span>
                <span className="font-mono text-[11px]">{modal.item.mime}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--nx-muted)]">Tanggal</span>
                <span className="tabular-nums">{modal.item.dateText || '—'}</span>
              </div>
              <div className="pt-1 border-t border-[var(--nx-border)]">
                <div className="text-[var(--nx-muted)] mb-0.5">SHA-256</div>
                <div className="font-mono text-[11px] break-all text-[var(--nx-text)]">
                  {modal.item.sha256 || 'Belum dihitung'}
                </div>
              </div>
              {labelsOf(modal.item).length > 0 && (
                <div className="pt-1 border-t border-[var(--nx-border)]">
                  <div className="text-[var(--nx-muted)] mb-0.5">Label</div>
                  <div className="text-xs font-medium">{labelsOf(modal.item).join(' · ')}</div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDetailItem(modal.item);
                  close();
                  openPage('detail');
                }}
                className="px-3.5 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
              >
                Buka Halaman Detail
              </button>
              <button
                type="button"
                onClick={() => setModal({ type: 'labels', item: modal.item })}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold"
              >
                Edit Label
              </button>
            </div>
          </div>
        )}

        {/* CREATE FOLDER OR TEXT FILE */}
        {modal.type === 'create' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!nameInput.trim()) return;
              if (modal.isFolder) {
                createFolder(currentFolder, nameInput, sourceInput);
              } else {
                await createTextFile(currentFolder, nameInput, bodyInput, sourceInput);
              }
              close();
            }}
            className="p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--nx-text)]">
                {modal.isFolder ? 'Buat Folder Virtual Baru' : 'Buat Berkas Teks Baru'}
              </h3>
              <button type="button" onClick={close} className="p-1 text-[var(--nx-muted)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold text-[var(--nx-text)] mb-1">
                  Lokasi Penyedia
                </label>
                <select
                  value={sourceInput}
                  onChange={(e) => setSourceInput(e.target.value as NxSource)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]"
                >
                  <option value="tdlib">Telegram TDLib Cloud</option>
                  <option value="github">GitHub Repository</option>
                  <option value="gdrive">Google Drive</option>
                  {!modal.isFolder && <option value="lokal">Pustaka Lokal</option>}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--nx-text)] mb-1">
                  {modal.isFolder ? 'Nama Folder' : 'Nama Berkas (mis. catatan.md)'}
                </label>
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder={modal.isFolder ? 'Dokumen Penting' : 'catatan.txt'}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]"
                />
              </div>
              {!modal.isFolder && (
                <div>
                  <label className="block font-semibold text-[var(--nx-text)] mb-1">
                    Isi Berkas
                  </label>
                  <textarea
                    rows={5}
                    value={bodyInput}
                    onChange={(e) => setBodyInput(e.target.value)}
                    placeholder="Tulis teks, JSON, atau Markdown..."
                    className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono text-[var(--nx-text)]"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={close}
                className="px-3.5 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold"
              >
                {modal.isFolder ? 'Buat Folder' : 'Simpan Berkas'}
              </button>
            </div>
          </form>
        )}

        {/* RENAME */}
        {modal.type === 'rename' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!nameInput.trim()) return;
              renameItem(modal.item, nameInput);
              close();
            }}
            className="p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-[var(--nx-text)]">Ubah Nama</h3>
            <input
              type="text"
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs text-[var(--nx-text)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={close}
                className="px-3.5 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold"
              >
                Simpan Nama
              </button>
            </div>
          </form>
        )}

        {/* DELETE: TRASH VS PURGE */}
        {modal.type === 'delete' && (
          <div className="p-4 space-y-3">
            <h3 className="text-sm font-bold text-[var(--nx-text)]">
              Hapus {modal.targets.length} item?
            </h3>
            <p className="text-xs text-[var(--nx-muted)]">
              Anda dapat memindahkan item ke Sampah agar masih bisa dipulihkan, atau menghapusnya
              secara permanen beserta cache lokalnya.
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={close}
                className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  trashItems(modal.targets);
                  close();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold"
              >
                Pindah ke Sampah
              </button>
              <button
                type="button"
                onClick={async () => {
                  await purgeItems(modal.targets);
                  close();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--nx-danger)] text-white text-xs font-semibold"
              >
                Hapus Permanen
              </button>
            </div>
          </div>
        )}

        {/* MOVE / COPY ACROSS CLOUDS & CHANNELS */}
        {modal.type === 'movecopy' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await transferItems(
                modal.targets,
                {
                  source: destSource === 'lokal' ? 'device' : destSource,
                  folder: destFolder,
                  chatId: destChatId,
                },
                !modal.copy
              );
              close();
            }}
            className="p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-[var(--nx-text)]">
              {modal.copy ? 'Salin' : 'Pindahkan'} {modal.targets.length} Item
            </h3>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold text-[var(--nx-text)] mb-1">
                  Penyedia Tujuan
                </label>
                <select
                  value={destSource}
                  onChange={(e) => setDestSource(e.target.value as NxSource)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]"
                >
                  <option value="tdlib">Telegram TDLib Cloud</option>
                  <option value="github">GitHub Repository</option>
                  <option value="gdrive">Google Drive</option>
                  <option value="lokal">Pustaka Lokal</option>
                </select>
              </div>
              {destSource === 'tdlib' && (
                <div>
                  <label className="block font-semibold text-[var(--nx-text)] mb-1">
                    Channel / Chat Telegram Tujuan
                  </label>
                  <select
                    value={destChatId}
                    onChange={(e) => setDestChatId(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]"
                  >
                    {channels.map((ch) => (
                      <option key={ch.chatId} value={ch.chatId}>
                        {ch.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {destSource !== 'lokal' && (
                <div>
                  <label className="block font-semibold text-[var(--nx-text)] mb-1">
                    Folder Tujuan (opsional, mis. Arsip/2026)
                  </label>
                  <input
                    type="text"
                    value={destFolder}
                    onChange={(e) => setDestFolder(e.target.value)}
                    list="nx-folder-choices"
                    placeholder="Root"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]"
                  />
                  <datalist id="nx-folder-choices">
                    {folderChoices(destSource).map((f) => (
                      <option key={f || 'root'} value={f} />
                    ))}
                  </datalist>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={close}
                className="px-3.5 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold"
              >
                {modal.copy ? 'Salin Sekarang' : 'Pindahkan Sekarang'}
              </button>
            </div>
          </form>
        )}

        {/* LABELS EDITOR */}
        {modal.type === 'labels' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setItemLabels(
                modal.item,
                labelText
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              );
              close();
            }}
            className="p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-[var(--nx-text)]">
              Label untuk {modal.item.name}
            </h3>
            <input
              type="text"
              value={labelText}
              onChange={(e) => setLabelText(e.target.value)}
              placeholder="Penting, Kerja, Keuangan (pisahkan koma)"
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs text-[var(--nx-text)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={close}
                className="px-3.5 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold"
              >
                Simpan Label
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
