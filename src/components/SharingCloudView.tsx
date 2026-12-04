import React, { useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  Github,
  HardDrive,
  Link2,
  Loader2,
  QrCode,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';
import { callTelegramBotDirect } from '../utils/cloudApis';
import { formatBytes, formatDateTime, sourceLabel } from '../utils/theme';
import { QrCodeBox } from './QrCodeBox';

export const SharingCloudView: React.FC = () => {
  const {
    items,
    shareLinks,
    createShareLink,
    revokeShareLink,
    activities,
    exportActivityCsv,
    tdAuth,
    tgConfig,
    linkConfig,
    openPage,
    setTab,
    backupStats,
    backupItemsNow,
    showToast,
    isActionBusy,
    runGuarded,
  } = useNexora();

  const fileItems = useMemo(() => items.filter((i) => !i.isFolder), [items]);
  const [selectedItemId, setSelectedItemId] = useState<string>(fileItems[0]?.id ?? '');
  const [shareType, setShareType] = useState<'local' | 'telegram' | 'github'>('local');
  const [shareNote, setShareNote] = useState('');
  const [activeQrId, setActiveQrId] = useState<string | null>(null);
  const [botResult, setBotResult] = useState('');

  const effectiveSelectedId = selectedItemId || fileItems[0]?.id || '';

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = fileItems.find((i) => i.id === effectiveSelectedId);
    if (!target) {
      showToast('Pilih berkas terlebih dahulu untuk membuat tautan.');
      return;
    }
    await runGuarded('create_share', async () => {
      createShareLink(target, shareType, shareNote);
      setShareNote('');
    });
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Tautan disalin ke papan klip.');
    } catch {
      showToast('Gagal menyalin ke papan klip.');
    }
  };

  const handleTestBotDirect = async () => {
    await runGuarded('test_bot', async () => {
      try {
        const res = await callTelegramBotDirect(tgConfig.botToken, 'getMe');
        setBotResult(JSON.stringify(res, null, 2));
        showToast('Telegram Bot API merespons langsung tanpa server Bridge.');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menghubungi Telegram Bot API.';
        setBotResult(msg);
        showToast(msg);
      }
    });
  };

  const localPendingItems = useMemo(
    () => fileItems.filter((i) => !i.backedUpAtMs && i.source === 'lokal'),
    [fileItems]
  );

  return (
    <div className="space-y-5 pb-20 lg:pb-8 max-w-5xl">
      {/* Autonomous Status Banner */}
      <section className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-[var(--nx-text)]">
              Berbagi & Cloud Mandiri (100% Tanpa Server Nexora Link)
            </div>
            <div className="text-xs text-[var(--nx-muted)] tabular-nums">
              {backupStats.backedUp} berkas tercadangkan · {backupStats.pending} menunggu cadangan · Semua tautan & API diproses langsung dari perangkat.
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {localPendingItems.length > 0 && (
            <button
              type="button"
              disabled={isActionBusy('backup_all_local')}
              onClick={() =>
                void runGuarded('backup_all_local', () => backupItemsNow(localPendingItems))
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {isActionBusy('backup_all_local') ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <UploadCloud className="w-3.5 h-3.5" />
              )}
              Cadangkan Sekarang ({localPendingItems.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('settings')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
          >
            <Settings className="w-3.5 h-3.5" /> Kredensial & API
          </button>
        </div>
      </section>

      {/* Direct Cloud Providers Summary Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--nx-text)]">
              <Send className="w-4 h-4 text-[var(--nx-primary)]" /> Telegram Direct
            </span>
            <span
              className={`font-semibold ${
                tdAuth.step === 'Ready' ? 'text-[var(--nx-success)]' : 'text-[var(--nx-muted)]'
              }`}
            >
              {tdAuth.step === 'Ready' ? 'Terhubung' : 'Belum Login'}
            </span>
          </div>
          <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
            Chat aktif: {tdAuth.activeChatTitle} ({tdAuth.activeChatId})
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => openPage('login')}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] font-semibold"
            >
              Sesi & Channel
            </button>
            <button
              type="button"
              disabled={isActionBusy('test_bot')}
              onClick={() => void handleTestBotDirect()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] font-medium hover:bg-[var(--nx-surface-variant)] disabled:opacity-50"
            >
              {isActionBusy('test_bot') && <Loader2 className="w-3 h-3 animate-spin" />}
              Tes Bot Token
            </button>
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--nx-text)]">
              <HardDrive className="w-4 h-4 text-[var(--nx-primary)]" /> Google Drive & Photos
            </span>
            <span
              className={`font-semibold ${
                linkConfig.googleConnected ? 'text-[var(--nx-success)]' : 'text-[var(--nx-muted)]'
              }`}
            >
              {linkConfig.googleConnected ? 'Siap' : 'Manual Token'}
            </span>
          </div>
          <div className="text-[11px] text-[var(--nx-muted)] truncate">
            {linkConfig.googleClientId
              ? `Client ID: ${linkConfig.googleClientId.slice(0, 18)}...`
              : 'OAuth Client ID langsung dari Pengaturan'}
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openPage('google')}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] font-semibold"
            >
              Kelola Google Direct
            </button>
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--nx-text)]">
              <Github className="w-4 h-4 text-[var(--nx-primary)]" /> GitHub Repository
            </span>
            <span
              className={`font-semibold ${
                linkConfig.githubConnected ? 'text-[var(--nx-success)]' : 'text-[var(--nx-muted)]'
              }`}
            >
              {linkConfig.githubConnected ? 'Aktif' : 'Siap'}
            </span>
          </div>
          <div className="text-[11px] text-[var(--nx-muted)] truncate font-mono">
            {linkConfig.githubRepo || 'Belum ada repo aktif'}
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openPage('multicloud')}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] font-semibold"
            >
              Kelola Repo & Multi-Cloud
            </button>
          </div>
        </div>
      </section>

      {botResult && (
        <pre className="p-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[11px] font-mono overflow-auto max-h-40">
          {botResult}
        </pre>
      )}

      {/* Local & Telegram Share Link Manager */}
      <section className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-4 text-xs">
        <div className="flex items-center gap-2 font-bold text-[var(--nx-text)]">
          <Link2 className="w-4 h-4 text-[var(--nx-primary)]" /> Manajer Tautan Berbagi Lokal & Telegram
        </div>

        <form onSubmit={(e) => void handleCreateLink(e)} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5">
            <select
              value={effectiveSelectedId}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              {fileItems.length === 0 ? (
                <option value="">Belum ada berkas di katalog</option>
              ) : (
                fileItems.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({sourceLabel(i.source)})
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              value={shareType}
              onChange={(e) => setShareType(e.target.value as 'local' | 'telegram' | 'github')}
              className="w-full px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              <option value="local">Tautan Lokal (#share)</option>
              <option value="telegram">Deep Link Telegram</option>
              <option value="github">Tautan Raw GitHub</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <input
              type="text"
              value={shareNote}
              onChange={(e) => setShareNote(e.target.value)}
              placeholder="Catatan (opsional)"
              className="w-full px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={!fileItems.length || isActionBusy('create_share')}
              className="w-full py-2 px-3 rounded-xl bg-[var(--nx-primary)] text-white font-semibold hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-1"
            >
              {isActionBusy('create_share') && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Buat Tautan
            </button>
          </div>
        </form>

        {shareLinks.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-[var(--nx-border)] text-center text-[var(--nx-muted)]">
            Belum ada tautan berbagi dibuat. Buat tautan lokal atau Telegram di atas secara mandiri.
          </div>
        ) : (
          <div className="divide-y divide-[var(--nx-border)] border border-[var(--nx-border)] rounded-xl overflow-hidden">
            {shareLinks.map((lnk) => (
              <div key={lnk.id} className="p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--nx-text)] truncate flex items-center gap-1.5">
                      <span>{lnk.fileName}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--nx-surface-variant)] text-[var(--nx-muted)] uppercase">
                        {lnk.shareType}
                      </span>
                      {lnk.revoked && (
                        <span className="text-[10px] text-[var(--nx-danger)] font-bold">
                          DINONAKTIFKAN
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--nx-muted)] truncate">
                      {lnk.url}
                    </div>
                    <div className="text-[10px] text-[var(--nx-muted)] tabular-nums">
                      Dibuat: {formatDateTime(lnk.createdAt)}
                      {lnk.note ? ` · "${lnk.note}"` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy(lnk.url)}
                      className="p-1.5 rounded-lg border border-[var(--nx-border)] hover:bg-[var(--nx-surface-variant)]"
                      title="Salin Tautan"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveQrId(activeQrId === lnk.id ? null : lnk.id)}
                      className="p-1.5 rounded-lg border border-[var(--nx-border)] hover:bg-[var(--nx-surface-variant)]"
                      title="Kode QR"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                    {!lnk.revoked && (
                      <button
                        type="button"
                        onClick={() => revokeShareLink(lnk.id)}
                        className="p-1.5 rounded-lg border border-[var(--nx-border)] text-[var(--nx-danger)] hover:bg-[var(--nx-danger-bg)]"
                        title="Cabut Tautan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {activeQrId === lnk.id && (
                  <div className="pt-2 flex justify-center">
                    <QrCodeBox value={lnk.url} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Activity Log with Exact DD/MM/YYYY HH:mm:ss Timestamps */}
      <section className="p-4 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-[var(--nx-text)]">
            <Cloud className="w-4 h-4 text-[var(--nx-primary)]" /> Riwayat Aktivitas Terbaru (DD/MM/YYYY HH:mm:ss)
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => openPage('activity')}
              className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] font-medium hover:bg-[var(--nx-surface-variant)]"
            >
              Lihat Semua
            </button>
            <button
              type="button"
              onClick={() => exportActivityCsv('all', '', '')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white font-semibold"
            >
              <Download className="w-3.5 h-3.5" /> Ekspor CSV
            </button>
          </div>
        </div>

        {activities.length === 0 ? (
          <div className="text-center py-6 text-[var(--nx-muted)]">
            Belum ada aktivitas tercatat.
          </div>
        ) : (
          <div className="divide-y divide-[var(--nx-border)]">
            {activities.slice(0, 12).map((act) => (
              <div key={act.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--nx-text)] truncate flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[var(--nx-success)] shrink-0" />
                    <span>
                      [{act.action.toUpperCase()}] {act.fileName}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--nx-muted)] tabular-nums truncate">
                    {sourceLabel(act.source)} · {act.archivePath || 'Root'} · {formatBytes(act.sizeBytes)}
                  </div>
                </div>
                <span className="text-[11px] font-mono text-[var(--nx-muted)] tabular-nums shrink-0">
                  {formatDateTime(act.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
