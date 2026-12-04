import React, { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Github,
  Link2,
  Palette,
  QrCode,
  RefreshCw,
  Send,
  Shield,
  Smartphone,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';
import {
  ArchivePattern,
  CLOUD_PROVIDER_REGISTRY,
  CloudProviderId,
  PairedDeviceInfo,
  SortMode,
  UiLanguage,
} from '../types/nexora';
import {
  buildDirectGoogleOAuthUrl,
  callTelegramBotDirect,
  createGitHubRepo,
  createPhotosPickerSession,
  fetchBackendTelegramStatus,
  fetchPickedPhotos,
  GitHubRepoEntry,
  listBackendDevices,
  listGitHubRepos,
  pollBackendPairing,
  revokeBackendDevice,
  setBackendStorageChat,
  startBackendPairing,
  verifyGitHubRepo,
} from '../utils/cloudApis';
import { triggerBrowserDownload } from '../utils/nexoraStorage';
import { formatBytes, formatDateTime, NEXORA_ACCENT_PRESETS, sourceLabel } from '../utils/theme';
import { CredentialField } from './CredentialInputs';
import { QrCodeBox } from './QrCodeBox';

// 11. TELEGRAM LOGIN PAGE (LoginActivity.kt & TelegramAuthViewModel.kt - Native TDLib + Fallback)
export const LoginPage: React.FC = () => {
  const {
    tdAuth,
    tgConfig,
    channels,
    selectChannel,
    createStorageChannel,
    connectManualChannel,
    backendConfig,
    openPage,
    showToast,
    nativeAndroid,
    startNativeTdlib,
    submitTdPhone,
    submitTdCode,
    submitTdPassword,
    requestTdQr,
    registerTdUser,
    syncTdChats,
    logoutTdlib,
    resetTdlibSession,
  } = useNexora();

  const [countryCode, setCountryCode] = useState('62');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [authTab, setAuthTab] = useState<'phone' | 'otp' | '2fa' | 'qr' | 'register' | 'target'>(
    tdAuth.step === 'Ready' ? 'target' : 'phone'
  );
  const [manualChat, setManualChat] = useState('');
  const [backendStatusText, setBackendStatusText] = useState('');
  const [busyAuth, setBusyAuth] = useState(false);

  // Sinkronkan tab login secara otomatis saat state AuthorizationState TDLib berubah
  useEffect(() => {
    if (tdAuth.step === 'WaitCode') setAuthTab('otp');
    else if (tdAuth.step === 'WaitPassword') setAuthTab('2fa');
    else if (tdAuth.step === 'WaitQr') setAuthTab('qr');
    else if (tdAuth.step === 'WaitRegistration') setAuthTab('register');
    else if (tdAuth.step === 'Ready') setAuthTab('target');
  }, [tdAuth.step]);

  const qrLoginUri =
    tdAuth.qrLink ||
    `tg://login?token=${btoa(
      `${tgConfig.apiId || '31474812'}:${tgConfig.shortName || 'nexoracloud'}:${Date.now()}`
    ).replace(/=+$/, '')}`;

  const checkBackendAuth = async () => {
    if (!backendConfig.baseUrl.trim()) {
      showToast('Isi URL Backend di Pengaturan Configuration jika menggunakan TDLib server.');
      return;
    }
    try {
      const res = await fetchBackendTelegramStatus(backendConfig);
      setBackendStatusText(
        res.accountAuth
          ? `${res.accountAuth.ready ? 'Siap' : 'Perlu setup'}: ${res.accountAuth.message}`
          : res.botStatus.slice(0, 120)
      );
    } catch (err) {
      setBackendStatusText(err instanceof Error ? err.message : 'Gagal cek status backend.');
    }
  };

  const handleSendPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phoneInput.replace(/\D/g, '');
    if (digits.length < 7) {
      showToast('Masukkan nomor telepon yang valid.');
      return;
    }
    const full = `+${countryCode.replace(/\D/g, '')}${digits}`;
    setBusyAuth(true);
    try {
      await submitTdPhone(full);
      setAuthTab('otp');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim nomor ke TDLib.');
    } finally {
      setBusyAuth(false);
    }
  };

  const handleSubmitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpInput.trim().length < 4) {
      showToast('Masukkan kode OTP Telegram.');
      return;
    }
    setBusyAuth(true);
    try {
      await submitTdCode(otpInput.trim());
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Kode OTP ditolak TDLib.');
    } finally {
      setBusyAuth(false);
    }
  };

  const handleSubmit2Fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) return;
    setBusyAuth(true);
    try {
      await submitTdPassword(passwordInput);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verifikasi 2FA gagal.');
    } finally {
      setBusyAuth(false);
    }
  };

  const handleRequestQr = async () => {
    setBusyAuth(true);
    try {
      await requestTdQr();
      setAuthTab('qr');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal meminta QR Code TDLib.');
    } finally {
      setBusyAuth(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim()) {
      showToast('Nama depan wajib diisi.');
      return;
    }
    setBusyAuth(true);
    try {
      await registerTdUser(firstName.trim(), lastName.trim());
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mendaftarkan pengguna Telegram.');
    } finally {
      setBusyAuth(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5 pb-12">
      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold text-[var(--nx-text)] flex flex-wrap items-center gap-2">
            <span>Status TDLib: {tdAuth.step === 'Ready' ? 'Terhubung' : tdAuth.step}</span>
            {nativeAndroid && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  tdAuth.nativeLinked
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                }`}
              >
                {tdAuth.nativeLinked ? 'Native libtdjni Aktif' : 'Menunggu TDLib Native'}
              </span>
            )}
          </div>
          <div className="text-[11px] text-[var(--nx-muted)] tabular-nums mt-0.5">
            App API ID: {tgConfig.apiId || '—'} · Akun: {tdAuth.displayName || tdAuth.phone || '—'} ·
            Target: {tdAuth.activeChatTitle}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {nativeAndroid && (
            <button
              type="button"
              disabled={busyAuth}
              onClick={() => void startNativeTdlib()}
              className="px-3 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold disabled:opacity-50"
            >
              Inisialisasi TDLib
            </button>
          )}
          <button
            type="button"
            onClick={() => openPage('tgconfig')}
            className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium hover:bg-[var(--nx-surface-variant)]"
          >
            Konfigurasi API ID
          </button>
          <button
            type="button"
            onClick={() => void checkBackendAuth()}
            className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium hover:bg-[var(--nx-surface-variant)]"
          >
            Cek Status Backend
          </button>
          <button
            type="button"
            disabled={busyAuth}
            onClick={() => void logoutTdlib()}
            className="px-3 py-1.5 rounded-lg border border-[var(--nx-danger)]/40 text-[var(--nx-danger)] text-xs font-semibold hover:bg-[var(--nx-danger-bg)] disabled:opacity-50"
          >
            Logout Telegram
          </button>
          <button
            type="button"
            disabled={busyAuth}
            onClick={() => void resetTdlibSession()}
            className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] text-xs font-medium hover:bg-[var(--nx-surface-variant)] disabled:opacity-50"
          >
            Reset Sesi Lokal
          </button>
        </div>
        {tdAuth.error && (
          <div className="w-full p-2.5 rounded-lg bg-[var(--nx-danger-bg)] text-[var(--nx-danger)] text-[11px] font-medium">
            {tdAuth.error}
          </div>
        )}
        {backendStatusText && (
          <div className="w-full text-[11px] text-[var(--nx-primary)]">{backendStatusText}</div>
        )}
      </section>

      {/* Step selector */}
      <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[var(--nx-surface-variant)] w-fit">
        {(
          [
            ['phone', 'Nomor HP'],
            ['otp', 'OTP'],
            ['2fa', '2FA'],
            ['qr', 'QR Code'],
            ['register', 'Daftar'],
            ['target', 'Target Chat'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setAuthTab(k)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
              authTab === k
                ? 'bg-[var(--nx-surface)] text-[var(--nx-text)]'
                : 'text-[var(--nx-muted)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {authTab === 'phone' && (
        <form
          onSubmit={(e) => void handleSendPhone(e)}
          className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3 text-xs"
        >
          <div className="font-bold text-[var(--nx-text)]">Masuk dengan Nomor Telepon Telegram</div>
          <div className="flex gap-2">
            <input
              type="text"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="w-20 px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] text-center tabular-nums"
              placeholder="62"
            />
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="81234567890"
              className="flex-1 px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] tabular-nums"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busyAuth}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--nx-primary)] text-white font-semibold disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" /> {busyAuth ? 'Mengirim...' : 'Kirim Kode OTP'}
            </button>
            <button
              type="button"
              disabled={busyAuth}
              onClick={() => void handleRequestQr()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--nx-border)] font-semibold hover:bg-[var(--nx-surface-variant)] disabled:opacity-50"
            >
              <QrCode className="w-3.5 h-3.5" /> Login via QR Code
            </button>
          </div>
        </form>
      )}

      {authTab === 'otp' && (
        <form
          onSubmit={(e) => void handleSubmitOtp(e)}
          className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3 text-xs"
        >
          <div className="font-bold text-[var(--nx-text)]">
            Masukkan Kode Verifikasi Telegram {tdAuth.phone ? `(${tdAuth.phone})` : ''}
          </div>
          <input
            type="text"
            value={otpInput}
            onChange={(e) => setOtpInput(e.target.value)}
            placeholder="5 digit kode OTP"
            className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono tabular-nums"
          />
          <button
            type="submit"
            disabled={busyAuth}
            className="px-4 py-2 rounded-lg bg-[var(--nx-primary)] text-white font-semibold disabled:opacity-50"
          >
            {busyAuth ? 'Memverifikasi...' : 'Verifikasi Kode'}
          </button>
        </form>
      )}

      {authTab === '2fa' && (
        <form
          onSubmit={(e) => void handleSubmit2Fa(e)}
          className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3 text-xs"
        >
          <div className="font-bold text-[var(--nx-text)]">Verifikasi Dua Langkah (2FA)</div>
          {tdAuth.passwordHint && (
            <div className="text-[11px] text-[var(--nx-muted)]">
              Petunjuk Kata Sandi: <span className="font-semibold">{tdAuth.passwordHint}</span>
            </div>
          )}
          <input
            type="password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="Kata sandi cloud Telegram Anda"
            className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
          />
          <button
            type="submit"
            disabled={busyAuth}
            className="px-4 py-2 rounded-lg bg-[var(--nx-primary)] text-white font-semibold disabled:opacity-50"
          >
            {busyAuth ? 'Memeriksa...' : 'Konfirmasi Kata Sandi'}
          </button>
        </form>
      )}

      {authTab === 'qr' && (
        <div className="p-5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] flex flex-col items-center text-center space-y-3">
          <QrCodeBox value={qrLoginUri} />
          <div className="text-xs font-bold text-[var(--nx-text)]">
            Pindai QR di Pengaturan → Perangkat → Tautkan Perangkat Desktop
          </div>
          <div className="text-[11px] font-mono text-[var(--nx-muted)] break-all max-w-md">
            {qrLoginUri}
          </div>
          <button
            type="button"
            disabled={busyAuth}
            onClick={() => void handleRequestQr()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--nx-primary)] text-white text-xs font-semibold disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" /> {busyAuth ? 'Membuat QR...' : 'Muat / Perbarui QR TDLib'}
          </button>
        </div>
      )}

      {authTab === 'register' && (
        <form
          onSubmit={(e) => void handleRegister(e)}
          className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3 text-xs"
        >
          <div className="font-bold text-[var(--nx-text)]">Pendaftaran Pengguna Baru Telegram</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Nama Depan (wajib)"
              className="px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Nama Belakang (opsional)"
              className="px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
          </div>
          <button
            type="submit"
            disabled={busyAuth}
            className="px-4 py-2 rounded-lg bg-[var(--nx-primary)] text-white font-semibold disabled:opacity-50"
          >
            {busyAuth ? 'Mendaftarkan...' : 'Selesaikan Pendaftaran'}
          </button>
        </form>
      )}

      {authTab === 'target' && (
        <div className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-[var(--nx-text)]">Pilih Target Chat Penyimpanan Cloud</div>
            <button
              type="button"
              onClick={() => void syncTdChats()}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-[var(--nx-border)] font-medium hover:bg-[var(--nx-surface-variant)]"
            >
              <RefreshCw className="w-3 h-3" /> Muat Daftar Chat
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectChannel(0)}
              className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] hover:bg-[var(--nx-surface-variant)]"
            >
              Saved Messages (0)
            </button>
            <button
              type="button"
              onClick={() => createStorageChannel('Nexora Cloud')}
              className="px-3 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white font-semibold"
            >
              Buat / Pakai Channel "Nexora Cloud"
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualChat}
              onChange={(e) => setManualChat(e.target.value)}
              placeholder="Chat ID (-100...) atau @username"
              className="flex-1 px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!manualChat.trim()) return;
                connectManualChannel(manualChat);
                setManualChat('');
              }}
              className="px-3.5 py-2 rounded-lg border border-[var(--nx-border)] font-semibold"
            >
              Hubungkan
            </button>
          </div>
          <div className="divide-y divide-[var(--nx-border)] border border-[var(--nx-border)] rounded-lg">
            {channels.map((ch) => (
              <button
                key={ch.chatId}
                type="button"
                onClick={() => selectChannel(ch.chatId)}
                className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[var(--nx-surface-variant)]/40"
              >
                <span className="font-medium">{ch.title}</span>
                <span className="text-[var(--nx-primary)]">
                  {tdAuth.activeChatId === ch.chatId ? 'Aktif' : 'Pilih'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// 12. TELEGRAM APP CONFIGURATION (TelegramAppConfiguration.kt + Bot Token)
export const TgConfigPage: React.FC = () => {
  const {
    tgConfig,
    setTgConfig,
    saveCredentialsToVault,
    resetTgConfig,
    settings,
    showToast,
    isActionBusy,
    runGuarded,
  } = useNexora();
  const [draft, setDraft] = useState(tgConfig);
  const [botStatus, setBotStatus] = useState('');

  useEffect(() => {
    setDraft(tgConfig);
  }, [tgConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d+$/.test(draft.apiId.trim()) || Number(draft.apiId.trim()) <= 0) {
      showToast('API ID harus berupa angka positif.');
      return;
    }
    if (!/^[a-fA-F0-9]{32}$/.test(draft.apiHash.trim())) {
      showToast('API Hash Telegram harus 32 karakter heksadesimal.');
      return;
    }
    setTgConfig(draft);
    await saveCredentialsToVault(draft);
  };

  const handleTestBot = async () => {
    await runGuarded('tg_test_bot', async () => {
      try {
        const res = await callTelegramBotDirect(draft.botToken, 'getMe');
        setBotStatus(JSON.stringify(res, null, 2));
        showToast('Telegram Bot Token valid & terhubung langsung.');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menghubungi Bot API.';
        setBotStatus(msg);
        showToast(msg);
      }
    });
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="max-w-3xl space-y-4 pb-12 text-xs">
      <section className="nx-expressive-card p-4 space-y-3">
        <h3 className="font-bold text-[var(--nx-text)]">Identitas Aplikasi Telegram & Bot Token (Terenkripsi Lokal)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">App Title</label>
            <input
              type="text"
              value={draft.appTitle}
              onChange={(e) => setDraft({ ...draft, appTitle: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Short Name</label>
            <input
              type="text"
              value={draft.shortName}
              onChange={(e) => setDraft({ ...draft, shortName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Platform</label>
            <input
              type="text"
              value={draft.platform}
              onChange={(e) => setDraft({ ...draft, platform: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">App URL</label>
            <input
              type="url"
              value={draft.url}
              onChange={(e) => setDraft({ ...draft, url: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
          </div>
          <CredentialField
            id="sub-tg-api-id"
            label="Telegram API ID"
            value={draft.apiId}
            onChange={(val) => setDraft({ ...draft, apiId: val })}
            placeholder="Contoh: 24819204"
            inputMode="numeric"
          />
          <CredentialField
            id="sub-tg-api-hash"
            label="Telegram API Hash"
            value={draft.apiHash}
            onChange={(val) => setDraft({ ...draft, apiHash: val })}
            placeholder="Contoh: a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6"
            isSecret
            forceReveal={settings.revealSecretsGlobally}
          />
          <div className="sm:col-span-2 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-end gap-2">
              <div className="flex-1">
                <CredentialField
                  id="sub-tg-bot-token"
                  label="Telegram Bot Token"
                  value={draft.botToken}
                  onChange={(val) => setDraft({ ...draft, botToken: val })}
                  placeholder="Contoh: 7123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw"
                  isSecret
                  forceReveal={settings.revealSecretsGlobally}
                />
              </div>
              <button
                type="button"
                disabled={!draft.botToken.trim() || isActionBusy('tg_test_bot')}
                onClick={() => void handleTestBot()}
                className="px-4 py-2.5 min-h-[44px] rounded-xl border border-[var(--nx-border)] font-semibold hover:bg-[var(--nx-surface-variant)] disabled:opacity-50 whitespace-nowrap"
              >
                Tes Koneksi getMe()
              </button>
            </div>
            {botStatus && (
              <pre className="mt-2 p-2.5 rounded-xl bg-[var(--nx-surface-variant)]/50 font-mono text-[11px] overflow-auto max-h-36">
                {botStatus}
              </pre>
            )}
          </div>
        </div>
      </section>

      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <h3 className="font-bold text-[var(--nx-text)]">Data Center (DC2) & Proxy</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Production DC2</label>
            <input
              type="text"
              value={draft.dc2Prod}
              onChange={(e) => setDraft({ ...draft, dc2Prod: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Test DC2</label>
            <input
              type="text"
              value={draft.dc2Test}
              onChange={(e) => setDraft({ ...draft, dc2Test: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono"
            />
          </div>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.useTestDc}
            onChange={(e) => setDraft({ ...draft, useTestDc: e.target.checked })}
            className="w-4 h-4 accent-[var(--nx-primary)]"
          />
          <span>Gunakan Test Data Center (DC Test)</span>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--nx-border)]">
          <div>
            <label className="block font-semibold mb-1">Tipe Proxy</label>
            <select
              value={draft.proxyType}
              onChange={(e) =>
                setDraft({ ...draft, proxyType: e.target.value as 'none' | 'mtproto' | 'socks5' })
              }
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              <option value="none">Tanpa Proxy</option>
              <option value="socks5">SOCKS5</option>
              <option value="mtproto">MTProto</option>
            </select>
          </div>
          {draft.proxyType !== 'none' && (
            <>
              <div>
                <label className="block font-semibold mb-1">Host Server</label>
                <input
                  type="text"
                  value={draft.proxyHost}
                  onChange={(e) => setDraft({ ...draft, proxyHost: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Port</label>
                <input
                  type="text"
                  value={draft.proxyPort}
                  onChange={(e) => setDraft({ ...draft, proxyPort: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono"
                />
              </div>
              {draft.proxyType === 'mtproto' ? (
                <div className="sm:col-span-3">
                  <label className="block font-semibold mb-1">MTProto Secret (hex)</label>
                  <input
                    type="password"
                    value={draft.proxySecret}
                    onChange={(e) => setDraft({ ...draft, proxySecret: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="block font-semibold mb-1">Username SOCKS5</label>
                    <input
                      type="text"
                      value={draft.proxyUser}
                      onChange={(e) => setDraft({ ...draft, proxyUser: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Password SOCKS5</label>
                    <input
                      type="password"
                      value={draft.proxyPass}
                      onChange={(e) => setDraft({ ...draft, proxyPass: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
                    />
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-[var(--nx-primary)] text-white font-semibold"
        >
          Simpan Konfigurasi
        </button>
        <button
          type="button"
          onClick={resetTgConfig}
          className="px-4 py-2 rounded-lg border border-[var(--nx-border)] font-medium hover:bg-[var(--nx-surface-variant)]"
        >
          Reset ke Bawaan Pabrik (NEXORA CLOUD)
        </button>
      </div>
    </form>
  );
};

// 13. GOOGLE DRIVE & PHOTOS PAGE (100% Direct In-App OAuth)
export const GooglePage: React.FC = () => {
  const {
    linkConfig,
    setLinkConfig,
    saveCredentialsToVault,
    settings,
    syncGoogleDrive,
    importPickedGooglePhotos,
    showToast,
  } = useNexora();

  const [pickerSession, setPickerSession] = useState<{ id: string; pickerUri: string } | null>(
    null
  );
  const [busyPicker, setBusyPicker] = useState(false);
  const [oauthUrl, setOauthUrl] = useState('');

  const ensureAccessToken = (): string => {
    if (linkConfig.googleAccessToken.trim()) return linkConfig.googleAccessToken.trim();
    throw new Error('Masukkan Google OAuth Access Token atau hasilkan token lewat Client ID Anda.');
  };

  const handlePrepareOAuth = () => {
    try {
      const url = buildDirectGoogleOAuthUrl(linkConfig.googleClientId);
      setOauthUrl(url);
      showToast('Tautan OAuth Google langsung siap dibuka.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat tautan OAuth.');
    }
  };

  const handleCreatePicker = async () => {
    setBusyPicker(true);
    try {
      const token = ensureAccessToken();
      const session = await createPhotosPickerSession(token);
      setPickerSession(session);
      showToast('Sesi Google Photos Picker siap. Klik tautan Picker untuk memilih foto.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat sesi Picker.');
    } finally {
      setBusyPicker(false);
    }
  };

  const handlePollPicker = async () => {
    if (!pickerSession) return;
    setBusyPicker(true);
    try {
      const token = ensureAccessToken();
      const res = await fetchPickedPhotos(token, pickerSession.id);
      if (!res.ready) {
        showToast('Pilihan foto belum selesai di Google Photos. Coba lagi setelah selesai.');
      } else {
        importPickedGooglePhotos(res.items);
        setPickerSession(null);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengambil foto Picker.');
    } finally {
      setBusyPicker(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-4 pb-12 text-xs">
      <section className="nx-expressive-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-bold text-[var(--nx-text)]">
              Status Google Direct: {linkConfig.googleConnected ? 'Terhubung' : 'Belum Login'}
            </div>
            <div className="text-[11px] text-[var(--nx-muted)]">
              {linkConfig.googleEmail || 'Kredensial Client ID/Secret & Token disimpan terenkripsi AES-256-GCM di perangkat'}
            </div>
          </div>
          {linkConfig.googleConnected && (
            <button
              type="button"
              onClick={() => {
                setLinkConfig((prev) => ({
                  ...prev,
                  googleConnected: false,
                  googleEmail: '',
                  googleAccessToken: '',
                }));
                showToast('Token Google lokal dibersihkan.');
              }}
              className="px-3 py-1.5 rounded-lg border border-[var(--nx-danger)]/40 text-[var(--nx-danger)] font-medium"
            >
              Putuskan
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <CredentialField
            id="sub-google-client-id"
            label="Google Client ID"
            value={linkConfig.googleClientId}
            onChange={(val) => setLinkConfig((prev) => ({ ...prev, googleClientId: val }))}
            placeholder="Contoh: 1234567890-abc123def.apps.googleusercontent.com"
          />
          <CredentialField
            id="sub-google-client-secret"
            label="Google Client Secret"
            value={linkConfig.googleClientSecret}
            onChange={(val) => setLinkConfig((prev) => ({ ...prev, googleClientSecret: val }))}
            placeholder="Contoh: GOCSPX-xxxxxxxxxxxxxxx"
            isSecret
            forceReveal={settings.revealSecretsGlobally}
          />
        </div>

        <CredentialField
          id="sub-google-access-token"
          label="Google OAuth Access Token"
          value={linkConfig.googleAccessToken}
          onChange={(val) =>
            setLinkConfig((prev) => ({
              ...prev,
              googleAccessToken: val,
              googleConnected: Boolean(val.trim()),
            }))
          }
          placeholder="Contoh: ya29.a0AfH6SMC..."
          isSecret
          forceReveal={settings.revealSecretsGlobally}
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void saveCredentialsToVault(undefined, linkConfig)}
            className="px-4 py-2 rounded-xl bg-[var(--nx-primary)] text-white font-semibold"
          >
            Simpan ke Database
          </button>
          <button
            type="button"
            onClick={() => void syncGoogleDrive()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--nx-border)] font-semibold hover:bg-[var(--nx-surface-variant)]"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Sinkronkan Google Drive
          </button>
          <button
            type="button"
            onClick={handlePrepareOAuth}
            className="px-3.5 py-2 rounded-xl border border-[var(--nx-border)] font-semibold hover:bg-[var(--nx-surface-variant)]"
          >
            Buat Tautan OAuth Langsung
          </button>
        </div>

        {oauthUrl && (
          <div className="p-2.5 rounded-lg bg-[var(--nx-surface-variant)]/50 space-y-1">
            <a
              href={oauthUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[var(--nx-primary)] underline break-all"
            >
              Buka Google Consent OAuth (Direct Client Flow)
            </a>
          </div>
        )}
      </section>

      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <div className="font-bold text-[var(--nx-text)]">Google Photos Picker API</div>
        <p className="text-[var(--nx-muted)]">
          Pilih foto/video dari akun Google Photos Anda lewat sesi Picker lalu impor ke katalog Nexora.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busyPicker}
            onClick={() => void handleCreatePicker()}
            className="px-4 py-2 rounded-lg bg-[var(--nx-primary)] text-white font-semibold disabled:opacity-50"
          >
            Buat Sesi Google Photos Picker
          </button>
          {pickerSession && (
            <>
              <a
                href={pickerSession.pickerUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--nx-primary)] text-[var(--nx-primary)] font-semibold"
              >
                Buka Google Photos Picker
              </a>
              <button
                type="button"
                disabled={busyPicker}
                onClick={() => void handlePollPicker()}
                className="px-4 py-2 rounded-lg border border-[var(--nx-border)] font-semibold hover:bg-[var(--nx-surface-variant)]"
              >
                Ambil Foto Terpilih
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
};

// 14. MULTI-CLOUD & GITHUB STORAGE PAGE
export const MultiCloudPage: React.FC = () => {
  const {
    linkConfig,
    setLinkConfig,
    saveCredentialsToVault,
    settings,
    syncGitHubRepo,
    syncLocalToGitHub,
    showToast,
  } = useNexora();

  const [repos, setRepos] = useState<GitHubRepoEntry[]>([]);
  const [newRepoName, setNewRepoName] = useState('');
  const [newRepoPrivate, setNewRepoPrivate] = useState(true);
  const [verifyMsg, setVerifyMsg] = useState('');

  const handleVerify = async () => {
    try {
      const res = await verifyGitHubRepo(
        linkConfig.githubRepo,
        linkConfig.githubToken,
        linkConfig.githubApiBase
      );
      setVerifyMsg(res.summary);
      if (!linkConfig.githubBranch.trim()) {
        setLinkConfig((prev) => ({ ...prev, githubBranch: res.defaultBranch }));
      }
      showToast(res.summary);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verifikasi gagal.');
    }
  };

  const handleListRepos = async () => {
    try {
      const list = await listGitHubRepos(linkConfig.githubToken, linkConfig.githubApiBase);
      setRepos(list);
      showToast(`${list.length} repositori GitHub dimuat.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat daftar repo.');
    }
  };

  const handleCreateRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await createGitHubRepo(
        linkConfig.githubToken,
        newRepoName,
        newRepoPrivate,
        linkConfig.githubApiBase
      );
      setLinkConfig((prev) => ({
        ...prev,
        githubRepo: created.fullName,
        githubBranch: created.defaultBranch,
        githubConnected: true,
      }));
      setNewRepoName('');
      showToast(`Repo ${created.fullName} berhasil dibuat.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat repo.');
    }
  };

  return (
    <div className="max-w-4xl space-y-5 pb-12 text-xs">
      {/* GitHub Repository Manager */}
      <section className="nx-expressive-card p-4 space-y-3">
        <div className="flex items-center gap-2 font-bold text-[var(--nx-text)]">
          <Github className="w-4 h-4 text-[var(--nx-primary)]" /> GitHub Repository Storage
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <CredentialField
            id="sub-github-repo"
            label="Repository (username/nama-repo)"
            value={linkConfig.githubRepo}
            onChange={(val) => setLinkConfig((prev) => ({ ...prev, githubRepo: val }))}
            placeholder="Contoh: username/nama-repo"
          />
          <div className="space-y-1.5">
            <label className="block font-bold text-[var(--nx-text)]">Branch</label>
            <input
              type="text"
              value={linkConfig.githubBranch}
              onChange={(e) => setLinkConfig((prev) => ({ ...prev, githubBranch: e.target.value }))}
              placeholder="main"
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono"
            />
          </div>
          <CredentialField
            id="sub-github-pat"
            label="GitHub Personal Access Token"
            value={linkConfig.githubToken}
            onChange={(val) =>
              setLinkConfig((prev) => ({
                ...prev,
                githubToken: val,
                githubConnected: Boolean(val.trim()),
              }))
            }
            placeholder="Contoh: ghp_xxxxxxxxxxxx"
            isSecret
            forceReveal={settings.revealSecretsGlobally}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void saveCredentialsToVault(undefined, linkConfig)}
            className="px-4 py-2 rounded-xl bg-[var(--nx-primary)] text-white font-semibold"
          >
            Simpan ke Database
          </button>
          <button
            type="button"
            onClick={() => void syncGitHubRepo()}
            className="px-3.5 py-2 rounded-xl border border-[var(--nx-border)] font-medium hover:bg-[var(--nx-surface-variant)]"
          >
            Sinkronkan Pohon Repo
          </button>
          <button
            type="button"
            onClick={() => void handleVerify()}
            className="px-3.5 py-2 rounded-xl border border-[var(--nx-border)] font-medium hover:bg-[var(--nx-surface-variant)]"
          >
            Verifikasi Repo
          </button>
          <button
            type="button"
            onClick={() => void handleListRepos()}
            className="px-3.5 py-2 rounded-xl border border-[var(--nx-border)] font-medium hover:bg-[var(--nx-surface-variant)]"
          >
            Muat Daftar Repo Saya
          </button>
          <button
            type="button"
            onClick={() => void syncLocalToGitHub()}
            className="px-3.5 py-2 rounded-xl border border-[var(--nx-border)] font-medium hover:bg-[var(--nx-surface-variant)]"
          >
            Sinkron Pustaka Lokal → Repo
          </button>
        </div>

        {verifyMsg && <div className="text-[var(--nx-primary)] font-medium">{verifyMsg}</div>}

        {repos.length > 0 && (
          <div>
            <label className="block font-semibold mb-1">Pilih dari Repositori Anda</label>
            <select
              onChange={(e) => {
                const picked = repos.find((r) => r.fullName === e.target.value);
                if (picked) {
                  setLinkConfig((prev) => ({
                    ...prev,
                    githubRepo: picked.fullName,
                    githubBranch: picked.defaultBranch,
                  }));
                }
              }}
              value={linkConfig.githubRepo}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              <option value="">-- Pilih repositori --</option>
              {repos.map((r) => (
                <option key={r.fullName} value={r.fullName}>
                  {r.fullName} ({r.isPrivate ? 'Privat' : 'Publik'} · {r.defaultBranch})
                </option>
              ))}
            </select>
          </div>
        )}

        <form onSubmit={(e) => void handleCreateRepo(e)} className="pt-2 border-t border-[var(--nx-border)] flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={newRepoName}
            onChange={(e) => setNewRepoName(e.target.value)}
            placeholder="Buat repo baru (mis. nexora-vault)"
            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
          />
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={newRepoPrivate}
              onChange={(e) => setNewRepoPrivate(e.target.checked)}
              className="w-4 h-4 accent-[var(--nx-primary)]"
            />
            <span>Privat</span>
          </label>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg border border-[var(--nx-border)] font-semibold hover:bg-[var(--nx-surface-variant)]"
          >
            Buat Repo
          </button>
        </form>
      </section>

      {/* Provider Registry */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {CLOUD_PROVIDER_REGISTRY.map((p) => (
          <div
            key={p.id}
            className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-[var(--nx-text)]">{p.displayName}</div>
              <span className="text-[11px] font-semibold text-[var(--nx-primary)]">{p.status}</span>
            </div>
            <p className="text-[var(--nx-muted)]">{p.description}</p>
            <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
              Kapabilitas:{' '}
              {[
                p.capabilities.listFiles && 'List',
                p.capabilities.upload && 'Upload',
                p.capabilities.download && 'Download',
                p.capabilities.delete && 'Delete',
                p.capabilities.restore && 'Restore',
                p.capabilities.serverSideSearch && 'Search',
              ]
                .filter(Boolean)
                .join(' · ') || 'Belum tersedia'}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};

// 15. DIRECT BOT API & LOCAL SHARE TOOLS (100% Independent, No External Link Bridge)
export const LinkBridgePage: React.FC = () => {
  const { tgConfig, setTgConfig, setTab, closeAllPages, openPage } = useNexora();
  const [tgMethod, setTgMethod] = useState('getMe');
  const [tgPayload, setTgPayload] = useState('{}');
  const [tgResponse, setTgResponse] = useState('');

  const handleTelegramDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(tgPayload || '{}') as Record<string, unknown>;
      const out = await callTelegramBotDirect(tgConfig.botToken, tgMethod.trim(), parsed);
      setTgResponse(JSON.stringify(out, null, 2));
    } catch (err) {
      setTgResponse(err instanceof Error ? err.message : 'Gagal memanggil Telegram Bot API.');
    }
  };

  return (
    <div className="max-w-3xl space-y-5 pb-12 text-xs">
      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <div className="flex items-center gap-2 font-bold text-[var(--nx-text)]">
          <Link2 className="w-4 h-4 text-[var(--nx-primary)]" /> Berbagi & API Langsung (Tanpa Server Nexora Link)
        </div>
        <p className="text-[var(--nx-muted)]">
          Nexora Cloud berjalan 100% mandiri di perangkat Anda. Ketergantungan pada server Nexora Link
          eksternal telah dinonaktifkan. Seluruh kredensial disimpan terenkripsi AES-256-GCM di browser.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              closeAllPages();
              setTab('sharing');
            }}
            className="px-3.5 py-2 rounded-lg bg-[var(--nx-primary)] text-white font-semibold"
          >
            Buka Tab Berbagi & Cloud
          </button>
          <button
            type="button"
            onClick={() => openPage('backup')}
            className="px-3.5 py-2 rounded-lg border border-[var(--nx-border)] font-semibold hover:bg-[var(--nx-surface-variant)]"
          >
            Ekspor / Impor JSON Terenkripsi
          </button>
        </div>
      </section>

      <section className="nx-expressive-card p-4 space-y-3">
        <div className="font-bold text-[var(--nx-text)]">Telegram Bot API Direct Tester</div>
        <CredentialField
          id="sub-link-bot-token"
          label="Telegram Bot Token"
          value={tgConfig.botToken}
          onChange={(val) => setTgConfig({ ...tgConfig, botToken: val })}
          placeholder="Contoh: 7123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw"
          isSecret
        />
        <form onSubmit={(e) => void handleTelegramDirect(e)} className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={tgMethod}
              onChange={(e) => setTgMethod(e.target.value)}
              placeholder="getMe"
              className="px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono"
            />
            <input
              type="text"
              value={tgPayload}
              onChange={(e) => setTgPayload(e.target.value)}
              placeholder="{}"
              className="px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg border border-[var(--nx-border)] font-semibold hover:bg-[var(--nx-surface-variant)]"
          >
            Panggil api.telegram.org/{tgMethod || 'getMe'}
          </button>
        </form>
        {tgResponse && (
          <pre className="p-3 rounded-lg bg-[var(--nx-surface-variant)]/50 font-mono text-[11px] overflow-auto max-h-48">
            {tgResponse}
          </pre>
        )}
      </section>
    </div>
  );
};

// 16. BACKEND CONFIG & PAIRING PAGE
export const BackendConfigPage: React.FC = () => {
  const {
    backendConfig,
    setBackendConfig,
    testBackendHealth,
    toggleProviderEnabled,
    syncBackendFiles,
    deviceName,
    showToast,
  } = useNexora();

  const [pairing, setPairing] = useState<{
    pairId: string;
    pairSecret: string;
    qrPayload: string;
  } | null>(null);
  const [devices, setDevices] = useState<PairedDeviceInfo[]>([]);
  const [storageChatInput, setStorageChatInput] = useState('');
  const [statusOut, setStatusOut] = useState('');

  const handleStartPairing = async () => {
    try {
      const res = await startBackendPairing(backendConfig, deviceName);
      setPairing(res);
      showToast('Sesi QR Pairing dimulai.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memulai pairing.');
    }
  };

  const handlePollPairing = async () => {
    if (!pairing) return;
    try {
      const token = await pollBackendPairing(backendConfig, pairing.pairId, pairing.pairSecret);
      if (!token) {
        showToast('Perangkat belum disetujui.');
      } else {
        setBackendConfig((prev) => ({ ...prev, apiKey: token }));
        setPairing(null);
        showToast('Device token tersimpan sebagai Backend API Key!');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Poll pairing gagal.');
    }
  };

  const handleLoadDevices = async () => {
    try {
      const list = await listBackendDevices(backendConfig);
      setDevices(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat perangkat.');
    }
  };

  const handleExportNonSecretConfig = () => {
    const json = JSON.stringify(
      {
        baseUrl: backendConfig.baseUrl,
        enabledProviders: backendConfig.enabledProviders,
      },
      null,
      2
    );
    triggerBrowserDownload(
      new Blob([json], { type: 'application/json' }),
      `nexora-config-${Date.now()}.json`
    );
  };

  return (
    <div className="max-w-3xl space-y-5 pb-12 text-xs">
      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <div className="flex items-center gap-2 font-bold text-[var(--nx-text)]">
          <Cloud className="w-4 h-4 text-[var(--nx-primary)]" /> Nexora Self-Hosted Backend
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Backend Base URL</label>
            <input
              type="url"
              value={backendConfig.baseUrl}
              onChange={(e) => setBackendConfig((prev) => ({ ...prev, baseUrl: e.target.value }))}
              placeholder="https://backend.example.com"
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
          </div>
          <CredentialField
            id="sub-backend-api-key"
            label="Bearer API Key / Device Token"
            value={backendConfig.apiKey}
            onChange={(val) => setBackendConfig((prev) => ({ ...prev, apiKey: val }))}
            placeholder="Contoh: nx_live_xxxxxxxxxxxx"
            isSecret
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void testBackendHealth()}
            className="px-4 py-2 rounded-lg bg-[var(--nx-primary)] text-white font-semibold"
          >
            Tes /health
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                const st = await fetchBackendTelegramStatus(backendConfig);
                setStatusOut(st.botStatus);
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Gagal cek status.');
              }
            }}
            className="px-3.5 py-2 rounded-lg border border-[var(--nx-border)] font-medium"
          >
            Status Bot Telegram
          </button>
          <button
            type="button"
            onClick={() => void syncBackendFiles()}
            className="px-3.5 py-2 rounded-lg border border-[var(--nx-border)] font-medium"
          >
            Sinkronkan Katalog Backend
          </button>
          <button
            type="button"
            onClick={handleExportNonSecretConfig}
            className="px-3.5 py-2 rounded-lg border border-[var(--nx-border)] font-medium"
          >
            Ekspor Config (Non-Secret)
          </button>
        </div>

        {(backendConfig.lastMessage || statusOut) && (
          <pre className="p-2.5 rounded-lg bg-[var(--nx-surface-variant)]/50 font-mono text-[11px] overflow-auto">
            {statusOut || backendConfig.lastMessage}
          </pre>
        )}

        <div className="pt-2 border-t border-[var(--nx-border)] flex gap-2">
          <input
            type="text"
            value={storageChatInput}
            onChange={(e) => setStorageChatInput(e.target.value)}
            placeholder="Ubah storage chat backend (-100... atau @username)"
            className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
          />
          <button
            type="button"
            onClick={async () => {
              try {
                const r = await setBackendStorageChat(backendConfig, storageChatInput);
                showToast(`Storage chat backend diatur ke ${r.title}`);
                setStorageChatInput('');
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Gagal mengatur chat.');
              }
            }}
            className="px-3.5 py-1.5 rounded-lg border border-[var(--nx-border)] font-semibold"
          >
            Terapkan Chat
          </button>
        </div>
      </section>

      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-[var(--nx-text)]">
            <QrCode className="w-4 h-4 text-[var(--nx-primary)]" /> QR Device Pairing & Perangkat Terdaftar
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleStartPairing()}
              className="px-3 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white font-semibold"
            >
              Mulai Pairing QR
            </button>
            <button
              type="button"
              onClick={() => void handleLoadDevices()}
              className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] font-medium"
            >
              Daftar Perangkat
            </button>
          </div>
        </div>

        {pairing && (
          <div className="flex flex-col items-center p-4 rounded-lg bg-[var(--nx-surface-variant)]/40 space-y-2">
            <QrCodeBox value={pairing.qrPayload} />
            <button
              type="button"
              onClick={() => void handlePollPairing()}
              className="px-4 py-1.5 rounded-lg bg-[var(--nx-primary)] text-white font-semibold"
            >
              Ambil Token Pairing
            </button>
          </div>
        )}

        {devices.length > 0 && (
          <div className="divide-y divide-[var(--nx-border)] border border-[var(--nx-border)] rounded-lg">
            {devices.map((d) => (
              <div key={d.id} className="px-3 py-2 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{d.deviceName}</div>
                  <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
                    ID: {d.id} · Dibuat: {d.createdAt}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await revokeBackendDevice(backendConfig, d.id);
                    setDevices((prev) => prev.filter((x) => x.id !== d.id));
                    showToast('Perangkat dicabut.');
                  }}
                  className="p-1.5 text-[var(--nx-danger)] hover:bg-[var(--nx-danger-bg)] rounded-lg"
                  title="Cabut Akses"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-2">
        <div className="font-bold text-[var(--nx-text)] mb-1">Toggle Penyedia Penyimpanan</div>
        {(Object.keys(backendConfig.enabledProviders) as CloudProviderId[]).map((id) => (
          <label key={id} className="flex items-center justify-between py-1 cursor-pointer">
            <span className="font-medium uppercase">{id}</span>
            <input
              type="checkbox"
              checked={backendConfig.enabledProviders[id]}
              onChange={() => toggleProviderEnabled(id)}
              className="w-4 h-4 accent-[var(--nx-primary)]"
            />
          </label>
        ))}
      </section>
    </div>
  );
};

// 17. ACCOUNT, DEVICE & PRIVACY PAGE
export const AccountPage: React.FC = () => {
  const { deviceId, deviceName, setDeviceName, lastActiveAt, clearSessionCache, items, trash } =
    useNexora();

  return (
    <div className="max-w-3xl space-y-4 pb-12 text-xs">
      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <div className="flex items-center gap-2 font-bold text-[var(--nx-text)]">
          <Smartphone className="w-4 h-4 text-[var(--nx-primary)]" /> Identitas Perangkat Lokal
        </div>
        <div className="space-y-2">
          <div className="flex justify-between">
            <span className="text-[var(--nx-muted)]">Device UUID</span>
            <span className="font-mono">{deviceId}</span>
          </div>
          <div className="flex justify-between tabular-nums">
            <span className="text-[var(--nx-muted)]">Terakhir Aktif</span>
            <span>{formatDateTime(lastActiveAt)}</span>
          </div>
          <div>
            <label className="block font-semibold mb-1">Nama Perangkat</label>
            <input
              type="text"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            />
          </div>
        </div>
      </section>

      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-2">
        <div className="flex items-center gap-2 font-bold text-[var(--nx-text)]">
          <Shield className="w-4 h-4 text-[var(--nx-primary)]" /> Pusat Privasi & Penyimpanan Browser
        </div>
        <p className="text-[var(--nx-muted)]">
          Seluruh indeks lokal, cache pratinjau, dan kredensial sesi disimpan terpisah di browser
          Anda (`localStorage` & `IndexedDB`). Ekspor `.nexora` mendukung enkripsi AES-256-GCM sisi
          klien.
        </p>
        <div className="text-[11px] text-[var(--nx-muted)] tabular-nums">
          Item terindeks: {items.length} · Sampah: {trash.length}
        </div>
        <button
          type="button"
          onClick={clearSessionCache}
          className="px-3.5 py-1.5 rounded-lg border border-[var(--nx-border)] font-semibold hover:bg-[var(--nx-surface-variant)]"
        >
          Bersihkan Cache Sementara
        </button>
      </section>
    </div>
  );
};

// 18. PERSONALIZATION PAGE
export const PersonalizationPage: React.FC = () => {
  const { settings, updateSettings } = useNexora();

  return (
    <div className="max-w-3xl space-y-4 pb-12 text-xs">
      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-4">
        <div className="flex items-center gap-2 font-bold text-[var(--nx-text)]">
          <Palette className="w-4 h-4 text-[var(--nx-primary)]" /> Tema & Warna Aksen
        </div>
        <label className="flex items-center justify-between cursor-pointer">
          <span className="font-semibold">Mode Gelap (Dark Mode)</span>
          <input
            type="checkbox"
            checked={settings.isDark}
            onChange={(e) => updateSettings({ isDark: e.target.checked })}
            className="w-4 h-4 accent-[var(--nx-primary)]"
          />
        </label>

        <div>
          <div className="font-semibold mb-2">5 Preset Warna Aksen</div>
          <div className="flex flex-wrap gap-2.5">
            {NEXORA_ACCENT_PRESETS.map((p) => {
              const active = settings.accentHex.toLowerCase() === p.hex.toLowerCase();
              return (
                <button
                  key={p.hex}
                  type="button"
                  onClick={() => updateSettings({ accentHex: p.hex })}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border ${
                    active ? 'border-[var(--nx-primary)] font-bold' : 'border-[var(--nx-border)]'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full shrink-0"
                    style={{ backgroundColor: p.hex }}
                  />
                  <span>{p.name}</span>
                  {active && <Check className="w-3.5 h-3.5 text-[var(--nx-primary)]" />}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Bahasa Antarmuka</label>
            <select
              value={settings.language}
              onChange={(e) => updateSettings({ language: e.target.value as UiLanguage })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              <option value="id">Bahasa Indonesia</option>
              <option value="su">Basa Sunda</option>
              <option value="en">English</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Urutan Bawaan</label>
            <select
              value={settings.defaultSort}
              onChange={(e) => updateSettings({ defaultSort: e.target.value as SortMode })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              <option value="date_desc">Terbaru</option>
              <option value="name_asc">Nama A–Z</option>
              <option value="size_desc">Ukuran Terbesar</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Pola Folder Arsip</label>
            <select
              value={settings.archivePattern}
              onChange={(e) => updateSettings({ archivePattern: e.target.value as ArchivePattern })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)]"
            >
              <option value="year/month/day/hour">Tahun/Bulan/Tanggal/Jam</option>
              <option value="year/month/day">Tahun/Bulan/Tanggal</option>
              <option value="year/month">Tahun/Bulan</option>
              <option value="year">Tahun</option>
              <option value="flat">Datar</option>
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={settings.glassUi}
            onChange={(e) => updateSettings({ glassUi: e.target.checked })}
            className="w-4 h-4 accent-[var(--nx-primary)]"
          />
          <span>Aktifkan efek Glass UI Lavender pada TopBar & Navigasi</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={settings.showTimeOverlay}
            onChange={(e) => updateSettings({ showTimeOverlay: e.target.checked })}
            className="w-4 h-4 accent-[var(--nx-primary)]"
          />
          <span>Tampilkan overlay waktu presisi detik (HH:mm:ss) pada item galeri</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={settings.transferNotifications}
            onChange={(e) => updateSettings({ transferNotifications: e.target.checked })}
            className="w-4 h-4 accent-[var(--nx-primary)]"
          />
          <span>Aktifkan notifikasi ringkas status transfer</span>
        </label>
      </section>
    </div>
  );
};

// 19. DEBUG & STATE INSPECTOR PAGE
export const DebugPage: React.FC = () => {
  const {
    logs,
    clearLogs,
    items,
    transfers,
    trash,
    tdAuth,
    linkConfig,
    backendConfig,
    settings,
    showToast,
  } = useNexora();
  const [tab, setTab] = useState<'logs' | 'cloud' | 'storage' | 'inspector'>('logs');

  const safeSnapshot = JSON.stringify(
    {
      itemsCount: items.length,
      transfersCount: transfers.length,
      trashCount: trash.length,
      tdAuth,
      linkConfig: {
        ...linkConfig,
        githubToken: linkConfig.githubToken ? '***' : '',
        googleClientSecret: linkConfig.googleClientSecret ? '***' : '',
        googleAccessToken: linkConfig.googleAccessToken ? '***' : '',
      },
      backendConfig: {
        ...backendConfig,
        apiKey: backendConfig.apiKey ? '***' : '',
      },
      settings,
    },
    null,
    2
  );

  return (
    <div className="max-w-4xl space-y-4 pb-12 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--nx-surface-variant)]">
          {(
            [
              ['logs', 'Live Log'],
              ['cloud', 'Status Cloud'],
              ['storage', 'Storage Lokal'],
              ['inspector', 'State Inspector'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1 rounded-md font-semibold ${
                tab === k ? 'bg-[var(--nx-surface)] text-[var(--nx-text)]' : 'text-[var(--nx-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={clearLogs}
          className="px-3 py-1.5 rounded-lg border border-[var(--nx-border)] font-medium"
        >
          Bersihkan Log
        </button>
      </div>

      {tab === 'logs' && (
        <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3 font-mono text-[11px] max-h-[60vh] overflow-auto space-y-1">
          {logs.length === 0 ? (
            <div className="text-[var(--nx-muted)]">Log kosong.</div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="flex gap-2">
                <span className="text-[var(--nx-muted)] tabular-nums shrink-0">{l.timestamp}</span>
                <span className="font-bold shrink-0">[{l.level}]</span>
                <span className="break-all">{l.message}</span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'cloud' && (
        <div className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-2">
          <div>Telegram TDLib: {tdAuth.step} ({tdAuth.activeChatTitle})</div>
          <div>Google Drive Link: {linkConfig.googleConnected ? 'Terhubung' : 'Belum'}</div>
          <div>GitHub Repo: {linkConfig.githubRepo || 'Belum diatur'}</div>
          <div>Backend Health: {backendConfig.lastMessage || 'Belum diperiksa'}</div>
        </div>
      )}

      {tab === 'storage' && (
        <div className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-2 tabular-nums">
          <div className="flex items-center gap-2 font-bold">
            <Terminal className="w-4 h-4 text-[var(--nx-primary)]" /> IndexedDB & localStorage
          </div>
          <div>Total item katalog: {items.length}</div>
          <div>Antrean transfer: {transfers.length}</div>
          <div>Sampah: {trash.length}</div>
        </div>
      )}

      {tab === 'inspector' && (
        <div className="space-y-2">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(safeSnapshot);
                showToast('Snapshot JSON disalin.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--nx-border)] font-semibold"
            >
              <Copy className="w-3.5 h-3.5" /> Salin JSON
            </button>
          </div>
          <pre className="p-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] font-mono text-[11px] overflow-auto max-h-[60vh]">
            {safeSnapshot}
          </pre>
        </div>
      )}
    </div>
  );
};

// 20. DETAIL PAGE
export const DetailPage: React.FC = () => {
  const {
    detailItem,
    openViewer,
    downloadItem,
    pinOffline,
    isCached,
    toggleFavorite,
    isFav,
    trashItems,
    closePage,
    showToast,
  } = useNexora();

  if (!detailItem) {
    return (
      <div className="p-8 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] text-center text-xs text-[var(--nx-muted)]">
        Tidak ada berkas yang dipilih.
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-4 pb-12 text-xs">
      <section className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] space-y-2.5">
        <div className="text-sm font-bold text-[var(--nx-text)] break-all">{detailItem.name}</div>
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--nx-border)]">
          <div className="text-[var(--nx-muted)]">Penyedia</div>
          <div className="font-semibold text-right">{sourceLabel(detailItem.source)}</div>
          <div className="text-[var(--nx-muted)]">Folder</div>
          <div className="text-right">{detailItem.folder || 'Root'}</div>
          <div className="text-[var(--nx-muted)]">Ukuran</div>
          <div className="text-right tabular-nums">
            {formatBytes(detailItem.sizeBytes)} ({detailItem.sizeBytes.toLocaleString()} B)
          </div>
          <div className="text-[var(--nx-muted)]">MIME</div>
          <div className="text-right font-mono">{detailItem.mime}</div>
          <div className="text-[var(--nx-muted)]">Tanggal</div>
          <div className="text-right tabular-nums">{detailItem.dateText || '—'}</div>
          <div className="text-[var(--nx-muted)]">Offline Cache</div>
          <div className="text-right">{isCached(detailItem) ? 'Tersedia' : 'Belum di-cache'}</div>
        </div>
        <div className="pt-2 border-t border-[var(--nx-border)] space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[var(--nx-muted)]">SHA-256</span>
            {detailItem.sha256 && (
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(detailItem.sha256);
                  showToast('SHA-256 disalin.');
                }}
                className="text-[var(--nx-primary)] font-semibold"
              >
                Salin
              </button>
            )}
          </div>
          <div className="font-mono text-[11px] break-all">
            {detailItem.sha256 || 'Belum tersedia'}
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => openViewer(detailItem)}
          className="px-4 py-2 rounded-lg bg-[var(--nx-primary)] text-white font-semibold"
        >
          Buka Pratinjau
        </button>
        <button
          type="button"
          onClick={() => void downloadItem(detailItem)}
          className="px-3.5 py-2 rounded-lg border border-[var(--nx-border)] font-medium"
        >
          Unduh
        </button>
        <button
          type="button"
          onClick={() => void pinOffline(detailItem)}
          className="px-3.5 py-2 rounded-lg border border-[var(--nx-border)] font-medium"
        >
          Simpan Cache Offline
        </button>
        <button
          type="button"
          onClick={() => toggleFavorite(detailItem)}
          className="px-3.5 py-2 rounded-lg border border-[var(--nx-border)] font-medium"
        >
          {isFav(detailItem) ? 'Hapus Favorit' : 'Favoritkan'}
        </button>
        <button
          type="button"
          onClick={() => {
            trashItems([detailItem]);
            closePage();
          }}
          className="px-3.5 py-2 rounded-lg border border-[var(--nx-danger)]/40 text-[var(--nx-danger)] font-medium"
        >
          Pindah ke Sampah
        </button>
      </div>
    </div>
  );
};
