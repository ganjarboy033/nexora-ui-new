import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileJson,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Upload,
  Wifi,
  XCircle,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';
import { NexoraLinkConfig, TelegramAppConfig } from '../types/nexora';
import { formatTimeHMS } from '../utils/theme';

export interface CredentialFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  isSecret?: boolean;
  forceReveal?: boolean;
  helperText?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  autoComplete?: string;
}

export const CredentialField: React.FC<CredentialFieldProps> = ({
  id,
  label,
  value,
  onChange,
  placeholder,
  isSecret = false,
  forceReveal = false,
  helperText,
  inputMode,
  autoComplete = 'off',
}) => {
  const { showToast } = useNexora();
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  const isVisible = !isSecret || forceReveal || revealed;

  const handleCopy = async () => {
    if (!value.trim()) {
      showToast(`${label} masih kosong.`);
      return;
    }
    try {
      await navigator.clipboard?.writeText(value);
      setCopied(true);
      showToast(`${label} disalin ke papan klip.`);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      showToast('Gagal menyalin ke papan klip.');
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-bold text-[var(--nx-text)]">
          {label}
        </label>
        {helperText && (
          <span className="text-[10.5px] text-[var(--nx-muted)] truncate">{helperText}</span>
        )}
      </div>
      <div className="relative flex items-center">
        <input
          id={id}
          type={isVisible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          inputMode={inputMode}
          autoComplete={autoComplete}
          spellCheck={false}
          className={`w-full pl-3.5 ${
            isSecret ? 'pr-20' : 'pr-11'
          } py-2.5 min-h-[44px] rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-mono text-[var(--nx-text)] placeholder:text-[var(--nx-muted)]/75 placeholder:font-sans focus:outline-none focus:border-[var(--nx-primary)] transition-colors`}
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {isSecret && (
            <button
              type="button"
              onClick={() => setRevealed((prev) => !prev)}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--nx-muted)] hover:text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] transition-colors"
              title={isVisible ? 'Sembunyikan nilai' : 'Lihat nilai'}
              aria-label={isVisible ? `Sembunyikan ${label}` : `Lihat ${label}`}
            >
              {isVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--nx-muted)] hover:text-[var(--nx-primary)] hover:bg-[var(--nx-primary-container)]/50 transition-colors"
            title={`Salin ${label}`}
            aria-label={`Salin ${label}`}
          >
            {copied ? (
              <Check className="w-4 h-4 text-[var(--nx-success)]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

function formatGithubCombined(token: string, repo: string): string {
  const t = token.trim();
  const r = repo.trim();
  if (t && r) return `${t} & ${r}`;
  if (t) return t;
  if (r) return `& ${r}`;
  return '';
}

function parseGithubCombined(raw: string): { token: string; repo: string } {
  const ampIdx = raw.indexOf('&');
  if (ampIdx >= 0) {
    return {
      token: raw.slice(0, ampIdx).trim(),
      repo: raw.slice(ampIdx + 1).trim(),
    };
  }
  const trimmed = raw.trim();
  if (/^[\w.-]+\/[\w.-]+$/.test(trimmed) && !trimmed.startsWith('gh') && !trimmed.startsWith('github_pat')) {
    return { token: '', repo: trimmed };
  }
  return { token: trimmed, repo: '' };
}

type TestResultState = {
  busy?: boolean;
  ok?: boolean;
  message?: string;
};

export const DataBackupCredentialsPanel: React.FC<{
  onOpenGooglePage?: () => void;
  onOpenTgPage?: () => void;
  onOpenMultiCloudPage?: () => void;
}> = ({ onOpenGooglePage, onOpenTgPage, onOpenMultiCloudPage }) => {
  const {
    tgConfig,
    linkConfig,
    settings,
    vaultHydrated,
    vaultLastSavedAt,
    saveCredentialsToVault,
    testServiceConnection,
    exportBackup,
    importBackup,
    showToast,
  } = useNexora();

  const [draftTg, setDraftTg] = useState<TelegramAppConfig>(tgConfig);
  const [draftLink, setDraftLink] = useState<NexoraLinkConfig>(linkConfig);
  const [githubCombined, setGithubCombined] = useState<string>(() =>
    formatGithubCombined(linkConfig.githubToken, linkConfig.githubRepo)
  );
  const [savingVault, setSavingVault] = useState(false);

  const [tgTest, setTgTest] = useState<TestResultState>({});
  const [googleTest, setGoogleTest] = useState<TestResultState>({});
  const [githubTest, setGithubTest] = useState<TestResultState>({});

  // Export & Import state
  const [exportPass, setExportPass] = useState('');
  const [showExportPass, setShowExportPass] = useState(false);
  const [includeCatalogOnExport, setIncludeCatalogOnExport] = useState(true);
  const [exportBusy, setExportBusy] = useState(false);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingEncryptedFile, setPendingEncryptedFile] = useState<File | null>(null);
  const [decryptPass, setDecryptPass] = useState('');
  const [showDecryptPass, setShowDecryptPass] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importSummaryLines, setImportSummaryLines] = useState<string[]>([]);

  useEffect(() => {
    setDraftTg(tgConfig);
  }, [tgConfig]);

  useEffect(() => {
    setDraftLink(linkConfig);
    setGithubCombined(formatGithubCombined(linkConfig.githubToken, linkConfig.githubRepo));
  }, [linkConfig]);

  const hasUnsavedChanges =
    draftTg.apiId !== tgConfig.apiId ||
    draftTg.apiHash !== tgConfig.apiHash ||
    draftTg.botToken !== tgConfig.botToken ||
    draftLink.googleClientId !== linkConfig.googleClientId ||
    draftLink.googleClientSecret !== linkConfig.googleClientSecret ||
    draftLink.googleAccessToken !== linkConfig.googleAccessToken ||
    draftLink.githubToken !== linkConfig.githubToken ||
    draftLink.githubRepo !== linkConfig.githubRepo ||
    draftLink.githubBranch !== linkConfig.githubBranch;

  const handleSaveVault = async () => {
    setSavingVault(true);
    try {
      await saveCredentialsToVault(draftTg, {
        ...draftLink,
        googleConnected: Boolean(draftLink.googleAccessToken.trim() || draftLink.googleConnected),
        githubConnected: Boolean(draftLink.githubToken.trim() || draftLink.githubRepo.trim()),
      });
    } finally {
      setSavingVault(false);
    }
  };

  const handleTest = async (service: 'telegram' | 'google' | 'github') => {
    const setter =
      service === 'telegram' ? setTgTest : service === 'google' ? setGoogleTest : setGithubTest;
    setter({ busy: true });
    const res = await testServiceConnection(service, { tg: draftTg, link: draftLink });
    setter({ busy: false, ok: res.ok, message: res.message });
    showToast(res.message);
  };

  const handleGithubCombinedChange = (nextVal: string) => {
    setGithubCombined(nextVal);
    const parsed = parseGithubCombined(nextVal);
    setDraftLink((prev) => ({
      ...prev,
      githubToken: parsed.token,
      githubRepo: nextVal.includes('&') || parsed.repo ? parsed.repo : prev.githubRepo,
    }));
  };

  const handleExport = async (format: 'json' | 'nexora') => {
    if (format === 'nexora' && !exportPass.trim()) {
      showToast('Masukkan kata sandi enkripsi untuk ekspor .nexora terenkripsi.');
      return;
    }
    setExportBusy(true);
    try {
      // Persist latest drafts first so exported file matches inputs
      await saveCredentialsToVault(draftTg, draftLink);
      await exportBackup(format === 'nexora' ? exportPass : '', includeCatalogOnExport, true, format);
    } finally {
      setExportBusy(false);
    }
  };

  const handleImportFileSelected = async (file: File | null) => {
    if (!file) return;
    setImportSummaryLines([]);
    setPendingEncryptedFile(null);
    setImportBusy(true);
    try {
      const rawText = await file.text();
      let isEncrypted = false;
      try {
        const parsed = JSON.parse(rawText) as { encrypted?: boolean };
        isEncrypted = Boolean(parsed?.encrypted);
      } catch {
        showToast('Format berkas bukan JSON / .nexora yang valid.');
        return;
      }
      if (isEncrypted) {
        setPendingEncryptedFile(file);
        showToast('Berkas terenkripsi (.nexora) terdeteksi. Masukkan kata sandi untuk memulihkan.');
        return;
      }
      const lines = await importBackup(file, '');
      setImportSummaryLines(lines);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengimpor konfigurasi.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleDecryptAndImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEncryptedFile) return;
    if (!decryptPass.trim()) {
      showToast('Masukkan kata sandi dekripsi.');
      return;
    }
    setImportBusy(true);
    try {
      const lines = await importBackup(pendingEncryptedFile, decryptPass);
      setImportSummaryLines(lines);
      setPendingEncryptedFile(null);
      setDecryptPass('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Kata sandi salah atau berkas rusak.');
    } finally {
      setImportBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Grouped Expressive Stack: Persistent Database Status + Save Action */}
      <div className="nx-expressive-stack">
        <div className="nx-expressive-item p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--nx-primary-container)] text-[var(--nx-primary)] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[13.5px] font-extrabold text-[var(--nx-text)]">
                  Brankas Kredensial IndexedDB
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold ${
                    hasUnsavedChanges
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3" />
                  {hasUnsavedChanges
                    ? 'Perubahan Belum Disimpan'
                    : vaultHydrated
                      ? 'Tersimpan di Database Lokal • Terenkripsi'
                      : 'Memuat Brankas...'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--nx-muted)] mt-0.5 tabular-nums">
                Enkripsi AES-256-GCM lokal tanpa pop-up env var.
                {vaultLastSavedAt ? ` Terakhir disimpan: ${formatTimeHMS(vaultLastSavedAt)}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={savingVault}
            onClick={() => void handleSaveVault()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-[var(--nx-primary)] text-white text-xs font-bold hover:opacity-95 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0 shadow-sm"
          >
            {savingVault ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Database className="w-4 h-4" />
            )}
            Simpan ke Database
          </button>
        </div>
      </div>

      {/* Grouped Expressive Stack: Service Credential Cards */}
      <div className="nx-expressive-stack">
        {/* 1. Telegram Credentials */}
        <section className="nx-expressive-item p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-[var(--nx-text)]">
                Kredensial Telegram (TDLib & Bot API)
              </div>
              <div className="text-[11px] text-[var(--nx-muted)]">
                Nilai bawaan atau tersimpan dimuat otomatis dari IndexedDB.
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {onOpenTgPage && (
                <button
                  type="button"
                  onClick={onOpenTgPage}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] text-[11px] font-semibold text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] whitespace-nowrap"
                >
                  Proxy & DC2
                </button>
              )}
              <button
                type="button"
                disabled={tgTest.busy}
                onClick={() => void handleTest('telegram')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] text-[11px] font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
              >
                {tgTest.busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wifi className="w-3.5 h-3.5" />
                )}
                Tes Koneksi
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <CredentialField
              id="cred-tg-api-id"
              label="Telegram API ID"
              value={draftTg.apiId}
              onChange={(val) => setDraftTg((prev) => ({ ...prev, apiId: val }))}
              placeholder="Contoh: 24819204"
              inputMode="numeric"
              helperText="App ID numerik"
            />
            <CredentialField
              id="cred-tg-api-hash"
              label="Telegram API Hash"
              value={draftTg.apiHash}
              onChange={(val) => setDraftTg((prev) => ({ ...prev, apiHash: val }))}
              placeholder="Contoh: a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6"
              isSecret
              forceReveal={settings.revealSecretsGlobally}
              helperText="32 karakter hex"
            />
          </div>

          <CredentialField
            id="cred-tg-bot-token"
            label="Telegram Bot Token"
            value={draftTg.botToken}
            onChange={(val) => setDraftTg((prev) => ({ ...prev, botToken: val }))}
            placeholder="Contoh: 7123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw"
            isSecret
            forceReveal={settings.revealSecretsGlobally}
            helperText="Direct Bot API"
          />

          {tgTest.message && (
            <div
              className={`flex items-start gap-2 px-3 py-2 rounded-xl text-[11px] font-medium ${
                tgTest.ok
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[var(--nx-danger-bg)] text-[var(--nx-danger)]'
              }`}
            >
              {tgTest.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{tgTest.message}</span>
            </div>
          )}
        </section>

        {/* 2. Google Credentials */}
        <section className="nx-expressive-item p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-[var(--nx-text)]">
                Kredensial Google (Drive & Google Photos)
              </div>
              <div className="text-[11px] text-[var(--nx-muted)]">
                OAuth Client ID, Client Secret, dan Access Token langsung di perangkat.
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {onOpenGooglePage && (
                <button
                  type="button"
                  onClick={onOpenGooglePage}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] text-[11px] font-semibold text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] whitespace-nowrap"
                >
                  Picker & OAuth
                </button>
              )}
              <button
                type="button"
                disabled={googleTest.busy}
                onClick={() => void handleTest('google')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] text-[11px] font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
              >
                {googleTest.busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wifi className="w-3.5 h-3.5" />
                )}
                Tes Koneksi
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <CredentialField
              id="cred-google-client-id"
              label="Google Client ID"
              value={draftLink.googleClientId}
              onChange={(val) => setDraftLink((prev) => ({ ...prev, googleClientId: val }))}
              placeholder="Contoh: 1234567890-abc123def.apps.googleusercontent.com"
            />
            <CredentialField
              id="cred-google-client-secret"
              label="Google Client Secret"
              value={draftLink.googleClientSecret}
              onChange={(val) => setDraftLink((prev) => ({ ...prev, googleClientSecret: val }))}
              placeholder="Contoh: GOCSPX-xxxxxxxxxxxxxxx"
              isSecret
              forceReveal={settings.revealSecretsGlobally}
            />
          </div>

          <CredentialField
            id="cred-google-access-token"
            label="Google OAuth Access Token (Opsional)"
            value={draftLink.googleAccessToken}
            onChange={(val) =>
              setDraftLink((prev) => ({
                ...prev,
                googleAccessToken: val,
                googleConnected: Boolean(val.trim()),
              }))
            }
            placeholder="Contoh: ya29.a0AfH6SMC..."
            isSecret
            forceReveal={settings.revealSecretsGlobally}
            helperText="Diperlukan untuk tes Drive live"
          />

          {googleTest.message && (
            <div
              className={`flex items-start gap-2 px-3 py-2 rounded-xl text-[11px] font-medium ${
                googleTest.ok
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[var(--nx-danger-bg)] text-[var(--nx-danger)]'
              }`}
            >
              {googleTest.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{googleTest.message}</span>
            </div>
          )}
        </section>

        {/* 3. GitHub Credentials */}
        <section className="nx-expressive-item p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-[var(--nx-text)]">
                Kredensial GitHub Repository Storage
              </div>
              <div className="text-[11px] text-[var(--nx-muted)]">
                Dukung tempel gabungan &quot;token &amp; username/nama-repo&quot; atau isi terpisah.
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {onOpenMultiCloudPage && (
                <button
                  type="button"
                  onClick={onOpenMultiCloudPage}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] text-[11px] font-semibold text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] whitespace-nowrap"
                >
                  Kelola Repo
                </button>
              )}
              <button
                type="button"
                disabled={githubTest.busy}
                onClick={() => void handleTest('github')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] text-[11px] font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
              >
                {githubTest.busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wifi className="w-3.5 h-3.5" />
                )}
                Tes Koneksi
              </button>
            </div>
          </div>

          <CredentialField
            id="cred-github-pat-repo"
            label="GitHub Personal Access Token & Repo"
            value={githubCombined}
            onChange={handleGithubCombinedChange}
            placeholder="Contoh: ghp_xxxxxxxxxxxx & username/nama-repo"
            isSecret
            forceReveal={settings.revealSecretsGlobally}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <CredentialField
              id="cred-github-repo-only"
              label="Target Repo (username/nama-repo)"
              value={draftLink.githubRepo}
              onChange={(val) => {
                setDraftLink((prev) => ({ ...prev, githubRepo: val }));
                setGithubCombined(formatGithubCombined(draftLink.githubToken, val));
              }}
              placeholder="Contoh: username/nama-repo"
            />
            <div className="space-y-1.5">
              <label htmlFor="cred-github-branch" className="text-xs font-bold text-[var(--nx-text)]">
                Branch Aktif
              </label>
              <input
                id="cred-github-branch"
                type="text"
                value={draftLink.githubBranch}
                onChange={(e) =>
                  setDraftLink((prev) => ({ ...prev, githubBranch: e.target.value }))
                }
                placeholder="main"
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-mono text-[var(--nx-text)] focus:outline-none focus:border-[var(--nx-primary)]"
              />
            </div>
          </div>

          {githubTest.message && (
            <div
              className={`flex items-start gap-2 px-3 py-2 rounded-xl text-[11px] font-medium ${
                githubTest.ok
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[var(--nx-danger-bg)] text-[var(--nx-danger)]'
              }`}
            >
              {githubTest.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{githubTest.message}</span>
            </div>
          )}
        </section>
      </div>

      {/* Grouped Expressive Stack: Export & 1-Click Import Database Konfigurasi */}
      <div className="nx-expressive-stack">
        <section className="nx-expressive-item p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--nx-text)]">
                <KeyRound className="w-4 h-4 text-[var(--nx-primary)]" />
                Ekspor & Impor Database Konfigurasi (.json / .nexora)
              </div>
              <p className="text-[11px] text-[var(--nx-muted)] mt-0.5">
                Unduh seluruh kredensial & aturan dalam format JSON biasa atau `.nexora` terenkripsi
                AES-256-GCM, lalu pulihkan kembali hanya dengan satu kali pilih berkas.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-[var(--nx-muted)] absolute left-3.5 pointer-events-none" />
              <input
                type={showExportPass || settings.revealSecretsGlobally ? 'text' : 'password'}
                value={exportPass}
                onChange={(e) => setExportPass(e.target.value)}
                placeholder="Kata sandi enkripsi (wajib hanya untuk ekspor .nexora terenkripsi)"
                className="w-full pl-10 pr-11 py-2.5 min-h-[44px] rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs text-[var(--nx-text)] placeholder:text-[var(--nx-muted)]/75 focus:outline-none focus:border-[var(--nx-primary)]"
              />
              <button
                type="button"
                onClick={() => setShowExportPass((prev) => !prev)}
                className="absolute right-2 w-8 h-8 rounded-lg flex items-center justify-center text-[var(--nx-muted)] hover:text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
                aria-label="Lihat atau sembunyikan kata sandi ekspor"
              >
                {showExportPass || settings.revealSecretsGlobally ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeCatalogOnExport}
                onChange={(e) => setIncludeCatalogOnExport(e.target.checked)}
                className="w-4 h-4 accent-[var(--nx-primary)]"
              />
              <span>Sertakan katalog indeks, folder, & preferensi UI bersama kredensial</span>
            </label>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => void handleExport('nexora')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[var(--nx-primary)] text-white text-xs font-bold hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> Ekspor Terenkripsi (.nexora)
              </button>
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => void handleExport('json')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs font-bold text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)] disabled:opacity-50 whitespace-nowrap"
              >
                <FileJson className="w-3.5 h-3.5" /> Ekspor JSON Biasa (.json)
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept=".nexora,.json,application/json"
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files?.[0] ?? null;
                  void handleImportFileSelected(picked);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={importBusy}
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] text-xs font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap ml-auto"
              >
                {importBusy ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                Impor Konfigurasi
              </button>
            </div>
          </div>

          {pendingEncryptedFile && (
            <form
              onSubmit={(e) => void handleDecryptAndImport(e)}
              className="p-3 rounded-xl border border-[var(--nx-primary)]/40 bg-[var(--nx-primary-container)]/30 space-y-2"
            >
              <div className="text-xs font-bold text-[var(--nx-text)]">
                Dekripsi Berkas: {pendingEncryptedFile.name}
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <input
                    type={showDecryptPass ? 'text' : 'password'}
                    value={decryptPass}
                    onChange={(e) => setDecryptPass(e.target.value)}
                    placeholder="Masukkan kata sandi file .nexora..."
                    className="w-full pl-3 pr-10 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowDecryptPass((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--nx-muted)]"
                  >
                    {showDecryptPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={importBusy}
                  className="px-4 py-2 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-bold whitespace-nowrap"
                >
                  Pulihkan Sekarang
                </button>
              </div>
            </form>
          )}

          {importSummaryLines.length > 0 && (
            <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-xs space-y-1">
              {importSummaryLines.map((line) => (
                <div key={line} className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
