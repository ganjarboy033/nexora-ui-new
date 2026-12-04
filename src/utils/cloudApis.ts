import { BackendConfig, NxItem, PairedDeviceInfo } from '../types/nexora';
import { formatDateTime, inferMimeFromName } from './theme';

function trimSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

// ======================================================================
// Direct Telegram Bot API (100% Independent, No Nexora Link Server)
// ======================================================================

export async function callTelegramBotDirect(
  botToken: string,
  method: string,
  payload: Record<string, unknown> = {},
  signal?: AbortSignal
): Promise<unknown> {
  const token = botToken.trim();
  if (!token) {
    throw new Error('Bot Token Telegram belum diisi di Pengaturan.');
  }
  const cleanMethod = method.trim().replace(/^\/+/, '');
  const res = await fetch(`https://api.telegram.org/bot${token}/${encodeURIComponent(cleanMethod)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Telegram Bot API ${cleanMethod} gagal (HTTP ${res.status}): ${text.slice(0, 140)}`);
  }
  return JSON.parse(text);
}

// ======================================================================
// GitHub Contents & Repository API (Direct)
// ======================================================================

export interface GitHubRepoEntry {
  fullName: string;
  isPrivate: boolean;
  defaultBranch: string;
}

function ghBase(apiBase: string): string {
  return trimSlash(apiBase || 'https://api.github.com') || 'https://api.github.com';
}

function ghHeaders(token: string, raw = false): Record<string, string> {
  const h: Record<string, string> = {
    Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token.trim()) {
    h.Authorization = `Bearer ${token.trim()}`;
  }
  return h;
}

function encodePathSegments(path: string): string {
  return path
    .split('/')
    .filter(Boolean)
    .map((s) => encodeURIComponent(s))
    .join('/');
}

export async function listGitHubRepos(
  token: string,
  apiBase = 'https://api.github.com',
  signal?: AbortSignal
): Promise<GitHubRepoEntry[]> {
  if (!token.trim()) throw new Error('Personal Access Token (PAT) GitHub diperlukan.');
  const base = ghBase(apiBase);
  const out: GitHubRepoEntry[] = [];
  for (let page = 1; page <= 3; page++) {
    const res = await fetch(`${base}/user/repos?per_page=100&sort=updated&page=${page}`, {
      headers: ghHeaders(token),
      signal,
    });
    if (!res.ok) throw new Error(`Gagal memuat repositori (HTTP ${res.status})`);
    const list = (await res.json()) as Array<{
      full_name: string;
      private: boolean;
      default_branch?: string;
    }>;
    for (const r of list) {
      out.push({
        fullName: r.full_name,
        isPrivate: Boolean(r.private),
        defaultBranch: r.default_branch || 'main',
      });
    }
    if (list.length < 100) break;
  }
  return out;
}

export async function createGitHubRepo(
  token: string,
  name: string,
  isPrivate: boolean,
  apiBase = 'https://api.github.com'
): Promise<GitHubRepoEntry> {
  if (!token.trim()) throw new Error('Token GitHub (PAT) diperlukan.');
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(name.trim())) {
    throw new Error('Nama repo hanya boleh huruf, angka, titik, minus, dan garis bawah.');
  }
  const res = await fetch(`${ghBase(apiBase)}/user/repos`, {
    method: 'POST',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: name.trim(),
      private: isPrivate,
      auto_init: true,
      description: 'Penyimpanan Nexora Cloud',
    }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Gagal membuat repo (HTTP ${res.status}): ${txt.slice(0, 140)}`);
  }
  const json = (await res.json()) as {
    full_name: string;
    private: boolean;
    default_branch?: string;
  };
  return {
    fullName: json.full_name,
    isPrivate: Boolean(json.private),
    defaultBranch: json.default_branch || 'main',
  };
}

export async function verifyGitHubRepo(
  repo: string,
  token: string,
  apiBase = 'https://api.github.com'
): Promise<{ summary: string; defaultBranch: string }> {
  const clean = repo.trim();
  if (!clean.includes('/')) throw new Error('Format repo harus owner/repo.');
  const res = await fetch(`${ghBase(apiBase)}/repos/${clean}`, {
    headers: ghHeaders(token),
  });
  if (!res.ok) throw new Error(`Verifikasi repo gagal (HTTP ${res.status})`);
  const json = (await res.json()) as {
    full_name: string;
    private: boolean;
    default_branch?: string;
    permissions?: { push?: boolean };
  };
  const push = json.permissions?.push ? 'ya' : token.trim() ? 'tidak' : 'baca saja';
  return {
    summary: `OK: ${json.full_name} · ${json.private ? 'privat' : 'publik'} · akses tulis: ${push}`,
    defaultBranch: json.default_branch || 'main',
  };
}

export async function putGitHubFile(params: {
  repo: string;
  branch: string;
  token: string;
  path: string;
  bytes: Uint8Array;
  message: string;
  apiBase?: string;
}): Promise<{ sha: string; htmlUrl: string }> {
  const { repo, branch, token, path, bytes, message, apiBase = 'https://api.github.com' } = params;
  if (!token.trim()) throw new Error('Token PAT GitHub diperlukan untuk menulis ke repo.');
  const base = ghBase(apiBase);
  const encodedPath = encodePathSegments(path);
  let existingSha: string | undefined;
  const checkRes = await fetch(
    `${base}/repos/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
    { headers: ghHeaders(token) }
  );
  if (checkRes.ok) {
    const existing = (await checkRes.json()) as { sha?: string };
    existingSha = existing.sha;
  }
  const res = await fetch(`${base}/repos/${repo}/contents/${encodedPath}`, {
    method: 'PUT',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      content: bytesToBase64(bytes),
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Unggah GitHub gagal (HTTP ${res.status}): ${txt.slice(0, 140)}`);
  }
  const data = (await res.json()) as { content?: { sha?: string; html_url?: string } };
  return {
    sha: data.content?.sha ?? '',
    htmlUrl: data.content?.html_url ?? '',
  };
}

export async function deleteGitHubFile(params: {
  repo: string;
  branch: string;
  token: string;
  path: string;
  sha: string;
  message: string;
  apiBase?: string;
}): Promise<void> {
  const { repo, branch, token, path, sha, message, apiBase = 'https://api.github.com' } = params;
  if (!token.trim()) throw new Error('Token PAT GitHub diperlukan untuk menghapus dari repo.');
  const base = ghBase(apiBase);
  const res = await fetch(`${base}/repos/${repo}/contents/${encodePathSegments(path)}`, {
    method: 'DELETE',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, sha, branch }),
  });
  if (!res.ok) {
    throw new Error(`Hapus berkas GitHub gagal (HTTP ${res.status})`);
  }
}

// ======================================================================
// Direct Google OAuth URL Builder & Drive / Photos Picker API
// (No External Bridge Server Needed)
// ======================================================================

export function buildDirectGoogleOAuthUrl(
  clientId: string,
  scopes = 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/photospicker.mediaitems.readonly'
): string {
  const cleanId = clientId.trim();
  if (!cleanId) {
    throw new Error('Isi Google OAuth Client ID terlebih dahulu di Pengaturan.');
  }
  const redirectUri = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', cleanId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'token');
  url.searchParams.set('scope', scopes);
  url.searchParams.set('include_granted_scopes', 'true');
  return url.toString();
}

export async function listGoogleDriveFiles(
  accessToken: string,
  signal?: AbortSignal
): Promise<NxItem[]> {
  if (!accessToken.trim()) throw new Error('Access token Google tidak tersedia.');
  const auth = { Authorization: `Bearer ${accessToken.trim()}` };
  const base = 'https://www.googleapis.com/drive/v3';
  const rootRes = await fetch(`${base}/files/root?fields=id`, { headers: auth, signal });
  if (!rootRes.ok) throw new Error(`Gagal membaca Drive root (HTTP ${rootRes.status})`);
  const rootId = ((await rootRes.json()) as { id: string }).id;

  const nodes: Array<{
    id: string;
    name: string;
    mimeType: string;
    parents?: string[];
    size?: string;
    modifiedTime?: string;
    md5Checksum?: string;
  }> = [];

  let pageToken: string | undefined;
  do {
    const q = encodeURIComponent('trashed=false');
    const fields = encodeURIComponent(
      'nextPageToken,files(id,name,mimeType,parents,size,modifiedTime,md5Checksum)'
    );
    const url = `${base}/files?pageSize=200&q=${q}&fields=${fields}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
    const res = await fetch(url, { headers: auth, signal });
    if (!res.ok) throw new Error(`Gagal memuat Drive (HTTP ${res.status})`);
    const data = (await res.json()) as { nextPageToken?: string; files?: typeof nodes };
    if (data.files) nodes.push(...data.files);
    pageToken = data.nextPageToken;
  } while (pageToken && nodes.length < 1000);

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const parentPath = (node: (typeof nodes)[number]): string => {
    const parts: string[] = [];
    let cur = node.parents?.[0];
    let depth = 0;
    while (cur && cur !== rootId && depth++ < 25) {
      const p = byId.get(cur);
      if (!p) break;
      parts.unshift(p.name);
      cur = p.parents?.[0];
    }
    return parts.join('/');
  };

  return nodes
    .filter((n) => n.mimeType !== 'application/vnd.google-apps.folder')
    .map((n) => {
      const ms = n.modifiedTime ? Date.parse(n.modifiedTime) : Date.now();
      const safeMs = Number.isFinite(ms) ? ms : Date.now();
      return {
        id: `gdrive:${n.id}`,
        isFolder: false,
        source: 'gdrive',
        name: n.name,
        folder: parentPath(n),
        sizeBytes: Number(n.size ?? 0) || 0,
        mime: n.mimeType || inferMimeFromName(n.name),
        dateText: formatDateTime(safeMs),
        createdAtMs: safeMs,
        takenAtMs: safeMs,
        modifiedAtMs: safeMs,
        backedUpAtMs: safeMs,
        sha256: '',
        cloudId: 0,
        localPath: null,
        fileCount: 0,
        remoteId: n.id,
        remoteSha: n.md5Checksum ?? '',
        remoteExtra: n.parents?.[0] ?? '',
        channelKey: 'gdrive:default',
      };
    });
}

export async function createPhotosPickerSession(accessToken: string): Promise<{
  id: string;
  pickerUri: string;
}> {
  const res = await fetch('https://photospicker.googleapis.com/v1/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken.trim()}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (!res.ok) throw new Error(`Gagal membuat sesi Photos Picker (HTTP ${res.status})`);
  const data = (await res.json()) as { id: string; pickerUri: string };
  return { id: data.id, pickerUri: data.pickerUri };
}

export async function fetchPickedPhotos(
  accessToken: string,
  sessionId: string
): Promise<{ ready: boolean; items: NxItem[] }> {
  const auth = { Authorization: `Bearer ${accessToken.trim()}` };
  const sRes = await fetch(
    `https://photospicker.googleapis.com/v1/sessions/${encodeURIComponent(sessionId)}`,
    { headers: auth }
  );
  if (!sRes.ok) throw new Error(`Cek sesi Picker gagal (HTTP ${sRes.status})`);
  const sJson = (await sRes.json()) as { mediaItemsSet?: boolean };
  if (!sJson.mediaItemsSet) return { ready: false, items: [] };

  const listRes = await fetch(
    `https://photospicker.googleapis.com/v1/mediaItems?sessionId=${encodeURIComponent(sessionId)}&pageSize=100`,
    { headers: auth }
  );
  if (!listRes.ok) throw new Error(`Ambil item Picker gagal (HTTP ${listRes.status})`);
  const listJson = (await listRes.json()) as {
    mediaItems?: Array<{
      id: string;
      createTime?: string;
      mediaFile?: { filename?: string; mimeType?: string; baseUrl?: string };
    }>;
  };
  const items: NxItem[] = (listJson.mediaItems ?? [])
    .filter((m) => m.mediaFile)
    .map((m) => {
      const ms = m.createTime ? Date.parse(m.createTime) : Date.now();
      const safeMs = Number.isFinite(ms) ? ms : Date.now();
      const name = m.mediaFile?.filename || `${m.id}.jpg`;
      return {
        id: `gphotos:${m.id}`,
        isFolder: false,
        source: 'gphotos',
        name,
        folder: 'Google Photos',
        sizeBytes: 0,
        mime: m.mediaFile?.mimeType || inferMimeFromName(name),
        dateText: formatDateTime(safeMs),
        createdAtMs: safeMs,
        takenAtMs: safeMs,
        modifiedAtMs: safeMs,
        backedUpAtMs: safeMs,
        sha256: '',
        cloudId: 0,
        localPath: null,
        fileCount: 0,
        remoteId: m.id,
        remoteSha: '',
        remoteExtra: m.mediaFile?.baseUrl ?? '',
        channelKey: 'gphotos:default',
      };
    });
  return { ready: true, items };
}

// ======================================================================
// Optional Self-Hosted Backend Client (Disabled by Default)
// ======================================================================

function backendHeaders(cfg: BackendConfig, json = false): Record<string, string> {
  const h: Record<string, string> = {};
  if (cfg.apiKey.trim()) {
    h.Authorization = `Bearer ${cfg.apiKey.trim()}`;
  }
  if (json) h['Content-Type'] = 'application/json';
  return h;
}

export async function fetchBackendTelegramStatus(cfg: BackendConfig): Promise<{
  botStatus: string;
  accountAuth: { configured: boolean; ready: boolean; message: string } | null;
}> {
  const base = trimSlash(cfg.baseUrl);
  if (!base) throw new Error('URL Backend opsional belum diisi.');
  const headers = backendHeaders(cfg);
  const [botRes, authRes] = await Promise.all([
    fetch(`${base}/api/v1/telegram/status`, { headers }),
    fetch(`${base}/api/v1/telegram/account-auth/status`, { headers }).catch(() => null),
  ]);
  const botText = await botRes.text();
  if (!botRes.ok) {
    throw new Error(`Status Telegram backend gagal (HTTP ${botRes.status}): ${botText.slice(0, 120)}`);
  }
  let accountAuth: { configured: boolean; ready: boolean; message: string } | null = null;
  if (authRes && authRes.ok) {
    const a = (await authRes.json()) as {
      configured?: boolean;
      ready?: boolean;
      message?: string;
    };
    accountAuth = {
      configured: Boolean(a.configured),
      ready: Boolean(a.ready),
      message: a.message ?? '',
    };
  }
  return { botStatus: botText, accountAuth };
}

export async function startBackendPairing(
  cfg: BackendConfig,
  deviceName: string
): Promise<{ pairId: string; pairSecret: string; qrPayload: string; expiresAt: string }> {
  const base = trimSlash(cfg.baseUrl);
  if (!base) throw new Error('URL Backend belum diisi.');
  const res = await fetch(`${base}/api/v1/pairing/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device_name: deviceName }),
  });
  if (!res.ok) throw new Error(`Pairing gagal dimulai (HTTP ${res.status})`);
  const json = (await res.json()) as {
    pair_id: string;
    pair_secret: string;
    qr_payload: string;
    expires_at: string;
  };
  return {
    pairId: json.pair_id,
    pairSecret: json.pair_secret,
    qrPayload: json.qr_payload,
    expiresAt: json.expires_at,
  };
}

export async function pollBackendPairing(
  cfg: BackendConfig,
  pairId: string,
  pairSecret: string
): Promise<string | null> {
  const base = trimSlash(cfg.baseUrl);
  const res = await fetch(`${base}/api/v1/pairing/${encodeURIComponent(pairId)}/poll`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pair_secret: pairSecret }),
  });
  if (!res.ok) throw new Error(`Poll pairing gagal (HTTP ${res.status})`);
  const json = (await res.json()) as { device_token?: string };
  return json.device_token || null;
}

export async function listBackendDevices(cfg: BackendConfig): Promise<PairedDeviceInfo[]> {
  const base = trimSlash(cfg.baseUrl);
  if (!base) throw new Error('URL Backend belum diisi.');
  const res = await fetch(`${base}/api/v1/devices`, { headers: backendHeaders(cfg) });
  if (!res.ok) throw new Error(`Gagal memuat perangkat (HTTP ${res.status})`);
  const json = (await res.json()) as {
    devices?: Array<{
      id: string;
      device_name: string;
      created_at: string;
      last_used_at: string | null;
    }>;
  };
  return (json.devices ?? []).map((d) => ({
    id: d.id,
    deviceName: d.device_name,
    createdAt: d.created_at,
    lastUsedAt: d.last_used_at,
  }));
}

export async function revokeBackendDevice(cfg: BackendConfig, deviceId: string): Promise<void> {
  const base = trimSlash(cfg.baseUrl);
  const res = await fetch(`${base}/api/v1/devices/${encodeURIComponent(deviceId)}`, {
    method: 'DELETE',
    headers: backendHeaders(cfg),
  });
  if (!res.ok) throw new Error(`Gagal mencabut perangkat (HTTP ${res.status})`);
}

export async function fetchBackendFiles(
  cfg: BackendConfig,
  signal?: AbortSignal
): Promise<NxItem[]> {
  const base = trimSlash(cfg.baseUrl);
  if (!base) throw new Error('URL Backend belum diisi.');
  const res = await fetch(`${base}/api/v1/files?limit=100&offset=0&sort=date&direction=desc`, {
    headers: backendHeaders(cfg),
    signal,
  });
  if (!res.ok) throw new Error(`Gagal memuat katalog backend (HTTP ${res.status})`);
  const json = (await res.json()) as {
    files?: Array<{
      id: number;
      original_name: string;
      mime_type: string;
      byte_size: number;
      created_at: string;
      archive_path?: string;
      sha256?: string;
    }>;
  };
  return (json.files ?? []).map((f) => {
    const ms = Date.parse(f.created_at) || Date.now();
    return {
      id: `tdlib:backend:${f.id}`,
      isFolder: false,
      source: 'tdlib',
      name: f.original_name || 'Berkas cloud',
      folder: f.archive_path || '',
      sizeBytes: Number(f.byte_size) || 0,
      mime: f.mime_type || inferMimeFromName(f.original_name),
      dateText: formatDateTime(ms),
      createdAtMs: ms,
      takenAtMs: ms,
      modifiedAtMs: ms,
      backedUpAtMs: ms,
      sha256: f.sha256 || '',
      cloudId: f.id,
      localPath: null,
      fileCount: 0,
      remoteId: String(f.id),
      remoteSha: (f.sha256 || '').slice(0, 16),
      remoteExtra: `${base}/api/v1/files/${f.id}/download`,
      channelKey: 'tdlib:0',
    };
  });
}

export async function setBackendStorageChat(
  cfg: BackendConfig,
  chatId: string
): Promise<{ chatId: string; title: string }> {
  const base = trimSlash(cfg.baseUrl);
  const res = await fetch(`${base}/api/v1/telegram/storage-chat`, {
    method: 'PUT',
    headers: backendHeaders(cfg, true),
    body: JSON.stringify({ chat_id: chatId.trim() }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Ubah storage chat gagal (HTTP ${res.status}): ${txt.slice(0, 140)}`);
  }
  const json = (await res.json()) as { chat_id: string; title?: string };
  return { chatId: json.chat_id, title: json.title || json.chat_id };
}
