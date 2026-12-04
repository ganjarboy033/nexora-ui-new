import { BackendConfig, NxItem, PairedDeviceInfo } from '../types/nexora';
import {
  base64ToBlob,
  blobToBase64,
  deviceReadBytes,
  isNativeAndroid,
  nativeHttpRequest,
} from './nativeBridge';
import { formatDateTime, inferMimeFromName } from './theme';

function trimSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    bin += String.fromCharCode(...slice);
  }
  return btoa(bin);
}

interface UnifiedResponse {
  ok: boolean;
  status: number;
  headers: Record<string, string>;
  text: string;
  bodyBase64?: string;
}

async function nxHttp(params: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  bodyBytes?: Uint8Array;
  contentUri?: string;
  responseBase64?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<UnifiedResponse> {
  const method = params.method ?? 'GET';
  if (isNativeAndroid()) {
    const bodyBase64 = params.bodyBytes ? bytesToBase64(params.bodyBytes) : undefined;
    const res = await nativeHttpRequest({
      method,
      url: params.url,
      headers: params.headers,
      body: params.body,
      bodyBase64,
      contentUri: params.contentUri,
      responseBase64: Boolean(params.responseBase64),
      timeoutMs: params.timeoutMs ?? 120000,
    });
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      headers: res.headers ?? {},
      text: res.body ?? '',
      bodyBase64: res.bodyBase64,
    };
  }

  let fetchBody: BodyInit | undefined = params.body;
  if (params.bodyBytes) {
    fetchBody = params.bodyBytes.slice().buffer;
  }
  const res = await fetch(params.url, {
    method,
    headers: params.headers,
    body: fetchBody,
    signal: params.signal,
  });
  const hdrs: Record<string, string> = {};
  res.headers.forEach((v, k) => {
    hdrs[k.toLowerCase()] = v;
  });
  if (params.responseBase64) {
    const blob = await res.blob();
    const b64 = await blobToBase64(blob);
    return {
      ok: res.ok,
      status: res.status,
      headers: hdrs,
      text: '',
      bodyBase64: b64,
    };
  }
  const text = await res.text();
  return {
    ok: res.ok,
    status: res.status,
    headers: hdrs,
    text,
  };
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
  const res = await nxHttp({
    url: `https://api.telegram.org/bot${token}/${encodeURIComponent(cleanMethod)}`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    throw new Error(`Telegram Bot API ${cleanMethod} gagal (HTTP ${res.status}): ${res.text.slice(0, 140)}`);
  }
  return JSON.parse(res.text);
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
    const res = await nxHttp({
      url: `${base}/user/repos?per_page=100&sort=updated&page=${page}`,
      headers: ghHeaders(token),
      signal,
    });
    if (!res.ok) throw new Error(`Gagal memuat repositori (HTTP ${res.status})`);
    const list = JSON.parse(res.text) as Array<{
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
  const res = await nxHttp({
    url: `${ghBase(apiBase)}/user/repos`,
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
    throw new Error(`Gagal membuat repo (HTTP ${res.status}): ${res.text.slice(0, 140)}`);
  }
  const json = JSON.parse(res.text) as {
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
  const res = await nxHttp({
    url: `${ghBase(apiBase)}/repos/${clean}`,
    headers: ghHeaders(token),
  });
  if (!res.ok) throw new Error(`Verifikasi repo gagal (HTTP ${res.status})`);
  const json = JSON.parse(res.text) as {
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

export async function fetchGitHubTree(params: {
  repo: string;
  branch: string;
  token: string;
  apiBase?: string;
  signal?: AbortSignal;
}) {
  const { repo, branch, token, apiBase = 'https://api.github.com', signal } = params;
  const res = await nxHttp({
    url: `${ghBase(apiBase)}/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    headers: ghHeaders(token),
    signal,
  });
  if (!res.ok) throw new Error(`GitHub API HTTP ${res.status}`);
  return JSON.parse(res.text) as {
    tree?: Array<{ path: string; type: string; size?: number; sha: string }>;
  };
}

export async function verifyGitHubUser(token: string, apiBase = 'https://api.github.com') {
  const res = await nxHttp({
    url: `${ghBase(apiBase)}/user`,
    headers: ghHeaders(token),
  });
  if (!res.ok) throw new Error(`GitHub PAT ditolak (HTTP ${res.status})`);
  return JSON.parse(res.text) as { login?: string };
}

export async function putGitHubFile(params: {
  repo: string;
  branch: string;
  token: string;
  path: string;
  bytes?: Uint8Array;
  contentUri?: string;
  message: string;
  apiBase?: string;
}): Promise<{ sha: string; htmlUrl: string }> {
  const { repo, branch, token, path, bytes, contentUri, message, apiBase = 'https://api.github.com' } = params;
  if (!token.trim()) throw new Error('Token PAT GitHub diperlukan untuk menulis ke repo.');

  let base64Content = '';
  if (bytes && bytes.length > 0) {
    base64Content = bytesToBase64(bytes);
  } else if (contentUri && isNativeAndroid()) {
    const read = await deviceReadBytes(contentUri, 25 * 1024 * 1024);
    base64Content = read.base64Data;
  } else {
    throw new Error('Data berkas untuk diunggah ke GitHub tidak ditemukan.');
  }

  const base = ghBase(apiBase);
  const encodedPath = encodePathSegments(path);
  let existingSha: string | undefined;
  const checkRes = await nxHttp({
    url: `${base}/repos/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
    headers: ghHeaders(token),
  });
  if (checkRes.ok && checkRes.text) {
    const existing = JSON.parse(checkRes.text) as { sha?: string };
    existingSha = existing.sha;
  }
  const res = await nxHttp({
    url: `${base}/repos/${repo}/contents/${encodedPath}`,
    method: 'PUT',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      content: base64Content,
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(`Unggah GitHub gagal (HTTP ${res.status}): ${res.text.slice(0, 140)}`);
  }
  const data = JSON.parse(res.text) as { content?: { sha?: string; html_url?: string } };
  return {
    sha: data.content?.sha ?? '',
    htmlUrl: data.content?.html_url ?? '',
  };
}

export async function downloadGitHubRawFile(
  rawUrl: string,
  token: string,
  mime = 'application/octet-stream'
): Promise<Blob> {
  const headers: Record<string, string> = {};
  if (token.trim()) headers.Authorization = `Bearer ${token.trim()}`;
  const res = await nxHttp({
    url: rawUrl,
    headers,
    responseBase64: true,
    timeoutMs: 120000,
  });
  if (!res.ok || !res.bodyBase64) {
    throw new Error(`Unduhan GitHub gagal (HTTP ${res.status})`);
  }
  return base64ToBlob(res.bodyBase64, mime);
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
  const res = await nxHttp({
    url: `${base}/repos/${repo}/contents/${encodePathSegments(path)}`,
    method: 'DELETE',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, sha, branch }),
  });
  if (!res.ok) {
    throw new Error(`Hapus berkas GitHub gagal (HTTP ${res.status})`);
  }
}

// ======================================================================
// Direct Google OAuth URL Builder & Drive / Photos API (Resumable & Library)
// ======================================================================

export function buildDirectGoogleOAuthUrl(
  clientId: string,
  scopes = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/photoslibrary.appendonly https://www.googleapis.com/auth/photospicker.mediaitems.readonly'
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

export async function testGoogleDriveToken(accessToken: string): Promise<{ email: string }> {
  const res = await nxHttp({
    url: 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)',
    headers: { Authorization: `Bearer ${accessToken.trim()}` },
  });
  if (!res.ok) throw new Error(`Google Drive API HTTP ${res.status}`);
  const json = JSON.parse(res.text) as { user?: { emailAddress?: string; displayName?: string } };
  return { email: json.user?.emailAddress || json.user?.displayName || 'Akun Google' };
}

async function ensureGoogleDriveFolderPath(accessToken: string, folderPath: string): Promise<string> {
  const clean = folderPath.replace(/^\/+|\/+$/g, '');
  if (!clean) return 'root';
  const base = 'https://www.googleapis.com/drive/v3';
  const auth = { Authorization: `Bearer ${accessToken.trim()}` };
  let parentId = 'root';
  for (const seg of clean.split('/').filter(Boolean)) {
    const q = encodeURIComponent(
      `name='${seg.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and '${parentId}' in parents and trashed=false`
    );
    const findRes = await nxHttp({
      url: `${base}/files?q=${q}&fields=files(id,name)&pageSize=1`,
      headers: auth,
    });
    if (findRes.ok && findRes.text) {
      const found = JSON.parse(findRes.text) as { files?: Array<{ id: string }> };
      if (found.files?.[0]?.id) {
        parentId = found.files[0].id;
        continue;
      }
    }
    const createRes = await nxHttp({
      url: `${base}/files?fields=id`,
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: seg,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentId],
      }),
    });
    if (!createRes.ok) {
      throw new Error(`Gagal membuat folder Drive "${seg}" (HTTP ${createRes.status})`);
    }
    const created = JSON.parse(createRes.text) as { id: string };
    parentId = created.id;
  }
  return parentId;
}

export async function uploadGoogleDriveFile(params: {
  accessToken: string;
  fileName: string;
  mime: string;
  folder?: string;
  bytes?: Uint8Array;
  contentUri?: string;
  sizeBytes?: number;
}): Promise<{ id: string }> {
  const { accessToken, fileName, mime, folder = '', bytes, contentUri, sizeBytes = 0 } = params;
  if (!accessToken.trim()) {
    throw new Error('Google OAuth Access Token belum diisi di Pengaturan.');
  }
  const auth = { Authorization: `Bearer ${accessToken.trim()}` };
  const parentId = await ensureGoogleDriveFolderPath(accessToken, folder);
  const contentLength = bytes ? bytes.length : sizeBytes;
  const initHeaders: Record<string, string> = {
    ...auth,
    'Content-Type': 'application/json; charset=UTF-8',
    'X-Upload-Content-Type': mime || 'application/octet-stream',
  };
  if (contentLength > 0) {
    initHeaders['X-Upload-Content-Length'] = String(contentLength);
  }
  const initRes = await nxHttp({
    url: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id',
    method: 'POST',
    headers: initHeaders,
    body: JSON.stringify({
      name: fileName,
      parents: [parentId],
    }),
  });
  if (!initRes.ok) {
    throw new Error(`Inisiasi unggahan Drive gagal (HTTP ${initRes.status}): ${initRes.text.slice(0, 140)}`);
  }
  const uploadUrl = initRes.headers['location'];
  if (!uploadUrl) {
    throw new Error('Google Drive tidak mengembalikan URL unggahan resumable.');
  }

  const putRes = await nxHttp({
    url: uploadUrl,
    method: 'PUT',
    headers: { 'Content-Type': mime || 'application/octet-stream' },
    bodyBytes: bytes,
    contentUri,
    timeoutMs: 300000,
  });
  if (!putRes.ok) {
    throw new Error(`Unggahan Drive gagal (HTTP ${putRes.status}): ${putRes.text.slice(0, 140)}`);
  }
  const done = JSON.parse(putRes.text || '{}') as { id?: string };
  return { id: done.id ?? '' };
}

export async function downloadGoogleDriveFile(
  accessToken: string,
  fileId: string,
  mime = 'application/octet-stream'
): Promise<Blob> {
  if (!accessToken.trim()) throw new Error('Google Access Token tidak tersedia.');
  const url = mime.startsWith('application/vnd.google-apps.')
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=application/pdf`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await nxHttp({
    url,
    headers: { Authorization: `Bearer ${accessToken.trim()}` },
    responseBase64: true,
    timeoutMs: 180000,
  });
  if (!res.ok || !res.bodyBase64) {
    throw new Error(`Unduhan Google Drive gagal (HTTP ${res.status})`);
  }
  return base64ToBlob(res.bodyBase64, mime);
}

export async function uploadGooglePhotosFile(params: {
  accessToken: string;
  fileName: string;
  mime: string;
  bytes?: Uint8Array;
  contentUri?: string;
}): Promise<{ id: string; baseUrl: string }> {
  const { accessToken, fileName, mime, bytes, contentUri } = params;
  if (!accessToken.trim()) {
    throw new Error('Google OAuth Access Token belum diisi di Pengaturan.');
  }
  if (!mime.startsWith('image/') && !mime.startsWith('video/')) {
    throw new Error('Google Photos hanya menerima file foto atau video.');
  }
  const library = 'https://photoslibrary.googleapis.com/v1';
  const auth = { Authorization: `Bearer ${accessToken.trim()}` };

  const rawRes = await nxHttp({
    url: `${library}/uploads`,
    method: 'POST',
    headers: {
      ...auth,
      'Content-Type': 'application/octet-stream',
      'X-Goog-Upload-Content-Type': mime,
      'X-Goog-Upload-Protocol': 'raw',
    },
    bodyBytes: bytes,
    contentUri,
    timeoutMs: 300000,
  });
  if (!rawRes.ok) {
    throw new Error(`Upload bytes Google Photos gagal (HTTP ${rawRes.status}): ${rawRes.text.slice(0, 140)}`);
  }
  const uploadToken = rawRes.text.trim();
  const createRes = await nxHttp({
    url: `${library}/mediaItems:batchCreate`,
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      newMediaItems: [
        {
          description: 'Nexora Cloud',
          simpleMediaItem: {
            uploadToken,
            fileName,
          },
        },
      ],
    }),
  });
  if (!createRes.ok) {
    throw new Error(`Simpan media Google Photos gagal (HTTP ${createRes.status}): ${createRes.text.slice(0, 140)}`);
  }
  const json = JSON.parse(createRes.text) as {
    newMediaItemResults?: Array<{
      status?: { message?: string; code?: number };
      mediaItem?: { id?: string; baseUrl?: string };
    }>;
  };
  const first = json.newMediaItemResults?.[0];
  const stMsg = first?.status?.message ?? '';
  if (stMsg && !['success', 'ok'].includes(stMsg.toLowerCase())) {
    throw new Error(`Google Photos menolak: ${stMsg}`);
  }
  return {
    id: first?.mediaItem?.id ?? '',
    baseUrl: first?.mediaItem?.baseUrl ?? '',
  };
}

export async function listGoogleDriveFiles(
  accessToken: string,
  signal?: AbortSignal
): Promise<NxItem[]> {
  if (!accessToken.trim()) throw new Error('Access token Google tidak tersedia.');
  const auth = { Authorization: `Bearer ${accessToken.trim()}` };
  const base = 'https://www.googleapis.com/drive/v3';
  const rootRes = await nxHttp({ url: `${base}/files/root?fields=id`, headers: auth, signal });
  if (!rootRes.ok) throw new Error(`Gagal membaca Drive root (HTTP ${rootRes.status})`);
  const rootId = (JSON.parse(rootRes.text) as { id: string }).id;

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
    const res = await nxHttp({ url, headers: auth, signal });
    if (!res.ok) throw new Error(`Gagal memuat Drive (HTTP ${res.status})`);
    const data = JSON.parse(res.text) as { nextPageToken?: string; files?: typeof nodes };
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
        syncStatus: 'uploaded',
        uploadedTargets: ['gdrive'],
        presenceState: 'cloud_only',
      };
    });
}

export async function createPhotosPickerSession(accessToken: string): Promise<{
  id: string;
  pickerUri: string;
}> {
  const res = await nxHttp({
    url: 'https://photospicker.googleapis.com/v1/sessions',
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken.trim()}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (!res.ok) throw new Error(`Gagal membuat sesi Photos Picker (HTTP ${res.status})`);
  const data = JSON.parse(res.text) as { id: string; pickerUri: string };
  return { id: data.id, pickerUri: data.pickerUri };
}

export async function fetchPickedPhotos(
  accessToken: string,
  sessionId: string
): Promise<{ ready: boolean; items: NxItem[] }> {
  const auth = { Authorization: `Bearer ${accessToken.trim()}` };
  const sRes = await nxHttp({
    url: `https://photospicker.googleapis.com/v1/sessions/${encodeURIComponent(sessionId)}`,
    headers: auth,
  });
  if (!sRes.ok) throw new Error(`Cek sesi Picker gagal (HTTP ${sRes.status})`);
  const sJson = JSON.parse(sRes.text) as { mediaItemsSet?: boolean };
  if (!sJson.mediaItemsSet) return { ready: false, items: [] };

  const listRes = await nxHttp({
    url: `https://photospicker.googleapis.com/v1/mediaItems?sessionId=${encodeURIComponent(sessionId)}&pageSize=100`,
    headers: auth,
  });
  if (!listRes.ok) throw new Error(`Ambil item Picker gagal (HTTP ${listRes.status})`);
  const listJson = JSON.parse(listRes.text) as {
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
        syncStatus: 'uploaded',
        uploadedTargets: ['gphotos'],
        presenceState: 'cloud_only',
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
    nxHttp({ url: `${base}/api/v1/telegram/status`, headers }),
    nxHttp({ url: `${base}/api/v1/telegram/account-auth/status`, headers }).catch(() => null),
  ]);
  if (!botRes.ok) {
    throw new Error(`Status Telegram backend gagal (HTTP ${botRes.status}): ${botRes.text.slice(0, 120)}`);
  }
  let accountAuth: { configured: boolean; ready: boolean; message: string } | null = null;
  if (authRes && authRes.ok && authRes.text) {
    const a = JSON.parse(authRes.text) as {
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
  return { botStatus: botRes.text, accountAuth };
}

export async function startBackendPairing(
  cfg: BackendConfig,
  deviceName: string
): Promise<{ pairId: string; pairSecret: string; qrPayload: string; expiresAt: string }> {
  const base = trimSlash(cfg.baseUrl);
  if (!base) throw new Error('URL Backend belum diisi.');
  const res = await nxHttp({
    url: `${base}/api/v1/pairing/start`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device_name: deviceName }),
  });
  if (!res.ok) throw new Error(`Pairing gagal dimulai (HTTP ${res.status})`);
  const json = JSON.parse(res.text) as {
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
  const res = await nxHttp({
    url: `${base}/api/v1/pairing/${encodeURIComponent(pairId)}/poll`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pair_secret: pairSecret }),
  });
  if (!res.ok) throw new Error(`Poll pairing gagal (HTTP ${res.status})`);
  const json = JSON.parse(res.text) as { device_token?: string };
  return json.device_token || null;
}

export async function listBackendDevices(cfg: BackendConfig): Promise<PairedDeviceInfo[]> {
  const base = trimSlash(cfg.baseUrl);
  if (!base) throw new Error('URL Backend belum diisi.');
  const res = await nxHttp({ url: `${base}/api/v1/devices`, headers: backendHeaders(cfg) });
  if (!res.ok) throw new Error(`Gagal memuat perangkat (HTTP ${res.status})`);
  const json = JSON.parse(res.text) as {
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
  const res = await nxHttp({
    url: `${base}/api/v1/devices/${encodeURIComponent(deviceId)}`,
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
  const res = await nxHttp({
    url: `${base}/api/v1/files?limit=100&offset=0&sort=date&direction=desc`,
    headers: backendHeaders(cfg),
    signal,
  });
  if (!res.ok) throw new Error(`Gagal memuat katalog backend (HTTP ${res.status})`);
  const json = JSON.parse(res.text) as {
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
  const res = await nxHttp({
    url: `${base}/api/v1/telegram/storage-chat`,
    method: 'PUT',
    headers: backendHeaders(cfg, true),
    body: JSON.stringify({ chat_id: chatId.trim() }),
  });
  if (!res.ok) {
    throw new Error(`Ubah storage chat gagal (HTTP ${res.status}): ${res.text.slice(0, 140)}`);
  }
  const json = JSON.parse(res.text) as { chat_id: string; title?: string };
  return { chatId: json.chat_id, title: json.title || json.chat_id };
}
