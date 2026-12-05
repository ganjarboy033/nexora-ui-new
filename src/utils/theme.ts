import { ItemPresenceState, NxItem, NxKind, NxSource } from '../types/nexora';

export interface AccentPreset {
  hex: string;
  name: string;
  lightContainer: string;
  lightOnContainer: string;
  darkPrimary: string;
  darkContainer: string;
}

export const NEXORA_ACCENT_PRESETS: AccentPreset[] = [
  {
    hex: '#7C4DFF',
    name: 'Lavender Photos',
    lightContainer: '#EDE7FF',
    lightOnContainer: '#381E72',
    darkPrimary: '#9D7BFF',
    darkContainer: '#34255C',
  },
  {
    hex: '#2787C7',
    name: 'Telegram Blue',
    lightContainer: '#E4F3FB',
    lightOnContainer: '#0F4C75',
    darkPrimary: '#5EAEE0',
    darkContainer: '#1F445F',
  },
  {
    hex: '#059669',
    name: 'Emerald Cloud',
    lightContainer: '#D1FAE5',
    lightOnContainer: '#064E3B',
    darkPrimary: '#34D399',
    darkContainer: '#123A2E',
  },
  {
    hex: '#DB2777',
    name: 'Rose Magenta',
    lightContainer: '#FCE7F3',
    lightOnContainer: '#831843',
    darkPrimary: '#F472B6',
    darkContainer: '#4F1B35',
  },
  {
    hex: '#D97706',
    name: 'Amber Gold',
    lightContainer: '#FEF3C7',
    lightOnContainer: '#78350F',
    darkPrimary: '#FBBF24',
    darkContainer: '#483014',
  },
];

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export interface ExpressiveThemeOptions {
  cardRadius?: number;
  cardOpacity?: number;
  cardGap?: 'tight' | 'normal' | 'airy';
  uiScale?: 'compact' | 'normal' | 'large';
  hasWallpaper?: boolean;
}

export function applyNexoraTheme(
  isDark: boolean,
  accentHex: string,
  opts: ExpressiveThemeOptions = {}
): void {
  const root = document.documentElement;
  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const preset = NEXORA_ACCENT_PRESETS.find(
    (p) => p.hex.toLowerCase() === accentHex.toLowerCase()
  );
  const rgb = hexToRgb(accentHex) ?? { r: 124, g: 77, b: 255 };

  if (preset) {
    if (!isDark) {
      root.style.setProperty('--nx-primary', preset.hex);
      root.style.setProperty('--nx-primary-container', preset.lightContainer);
      root.style.setProperty('--nx-on-primary-container', preset.lightOnContainer);
    } else {
      root.style.setProperty('--nx-primary', preset.darkPrimary);
      root.style.setProperty('--nx-primary-container', preset.darkContainer);
      root.style.setProperty('--nx-on-primary-container', '#EDE7FF');
    }
  } else {
    const safeHex = `#${((1 << 24) + (rgb.r << 16) + (rgb.g << 8) + rgb.b).toString(16).slice(1)}`;
    if (!isDark) {
      root.style.setProperty('--nx-primary', safeHex);
      root.style.setProperty('--nx-primary-container', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`);
      root.style.setProperty('--nx-on-primary-container', safeHex);
    } else {
      const lr = Math.min(255, Math.round(rgb.r + (255 - rgb.r) * 0.28));
      const lg = Math.min(255, Math.round(rgb.g + (255 - rgb.g) * 0.28));
      const lb = Math.min(255, Math.round(rgb.b + (255 - rgb.b) * 0.28));
      root.style.setProperty('--nx-primary', `rgb(${lr}, ${lg}, ${lb})`);
      root.style.setProperty('--nx-primary-container', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.26)`);
      root.style.setProperty('--nx-on-primary-container', '#F5F3FF');
    }
  }

  root.style.setProperty('--nx-border', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${isDark ? 0.22 : 0.15})`);

  // Dynamic Grouped Expressive Card Radius & Inner Stack Radius
  const radius = Math.max(10, Math.min(32, opts.cardRadius ?? 22));
  const innerRadius = Math.max(4, Math.min(12, Math.round(radius * 0.28)));
  root.style.setProperty('--nx-card-radius', `${radius}px`);
  root.style.setProperty('--nx-card-inner-radius', `${innerRadius}px`);

  // Dynamic Card Surface Transparency (for custom wallpaper layering)
  const alphaPct = Math.max(45, Math.min(100, opts.cardOpacity ?? 94));
  const alpha = (alphaPct / 100).toFixed(2);
  if (!isDark) {
    root.style.setProperty('--nx-surface-dynamic', `rgba(255, 255, 255, ${alpha})`);
    root.style.setProperty('--nx-surface-variant-dynamic', `rgba(242, 238, 249, ${Math.max(0.45, Number(alpha) - 0.06).toFixed(2)})`);
  } else {
    root.style.setProperty('--nx-surface-dynamic', `rgba(27, 24, 38, ${alpha})`);
    root.style.setProperty('--nx-surface-variant-dynamic', `rgba(37, 33, 52, ${Math.max(0.45, Number(alpha) - 0.06).toFixed(2)})`);
  }

  const gapPx = opts.cardGap === 'tight' ? '2px' : opts.cardGap === 'airy' ? '6px' : '3px';
  root.style.setProperty('--nx-stack-gap', gapPx);

  const fontSize = opts.uiScale === 'compact' ? '14.5px' : opts.uiScale === 'large' ? '16.5px' : '15.5px';
  root.style.setProperty('--nx-base-font-size', fontSize);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatTimeHMS(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatDateDMY(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formatDurationHMS(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '00:00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatDayKey(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDayGroupLabel(ms: number): string {
  const target = new Date(ms);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const diffDays = Math.round((todayStart - targetStart) / 86400000);
  if (diffDays === 0) return 'Hari ini';
  if (diffDays === 1) return 'Kemarin';
  return `${target.getDate()} ${MONTHS_ID[target.getMonth()]} ${target.getFullYear()}`;
}

export function formatFullIndonesianTimestamp(ms: number): string {
  const d = new Date(ms);
  const offsetMin = -d.getTimezoneOffset();
  const tzLabel =
    offsetMin === 420
      ? 'WIB'
      : offsetMin === 480
        ? 'WITA'
        : offsetMin === 540
          ? 'WIT'
          : 'Lokal';
  return `${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}, ${formatTimeHMS(ms)} ${tzLabel}`;
}

export function inferMimeFromName(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    avif: 'image/avif',
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    mkv: 'video/x-matroska',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    pdf: 'application/pdf',
    zip: 'application/zip',
    rar: 'application/vnd.rar',
    '7z': 'application/x-7z-compressed',
    apk: 'application/vnd.android.package-archive',
    json: 'application/json',
    txt: 'text/plain',
    md: 'text/markdown',
    csv: 'text/csv',
    ts: 'text/typescript',
    tsx: 'text/typescript',
    js: 'text/javascript',
    kt: 'text/x-kotlin',
    html: 'text/html',
    css: 'text/css',
    xml: 'application/xml',
    yml: 'text/yaml',
    yaml: 'text/yaml',
  };
  return map[ext] ?? 'application/octet-stream';
}

export function inferKind(mime: string, name: string): NxKind {
  const m = mime.toLowerCase();
  const lower = name.toLowerCase();
  const ext = lower.split('.').pop() ?? '';
  if (/\.(zip|rar|7z|tar|gz|apk)\.(mp4|mov|mkv|avi|jpg|png)$/i.test(lower)) {
    return 'zip';
  }
  if (m.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'avif'].includes(ext)) {
    return 'photo';
  }
  if (m.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv', 'avi'].includes(ext)) {
    return 'video';
  }
  if (m.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'flac', 'm4a'].includes(ext)) {
    return 'audio';
  }
  if (m === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (m.includes('zip') || ['zip', 'rar', '7z', 'tar', 'gz', 'apk'].includes(ext)) {
    return 'zip';
  }
  if (
    ['ts', 'tsx', 'js', 'jsx', 'json', 'kt', 'java', 'py', 'html', 'css', 'xml', 'yml', 'yaml', 'sh', 'sql'].includes(ext)
  ) {
    return 'code';
  }
  if (m.startsWith('text/') || ['txt', 'md', 'csv', 'doc', 'docx', 'rtf', 'log'].includes(ext)) {
    return 'doc';
  }
  return 'other';
}

export function sourceLabel(source: NxSource | 'device'): string {
  switch (source) {
    case 'tdlib':
      return 'Telegram';
    case 'gdrive':
      return 'Google Drive';
    case 'gphotos':
      return 'Google Photos';
    case 'github':
      return 'GitHub';
    case 'lokal':
      return 'Lokal';
    case 'device':
      return 'Perangkat';
    case 'mixed':
      return 'Multi-Cloud';
  }
}

export function shortSourceBadgeLabel(source: NxSource): string {
  switch (source) {
    case 'tdlib':
      return 'Telegram';
    case 'gdrive':
      return 'G-Drive';
    case 'gphotos':
      return 'G-Photos';
    case 'github':
      return 'GitHub';
    case 'lokal':
      return 'Lokal';
    case 'mixed':
      return 'Multi-Cloud';
  }
}

export function deriveUploadedTargets(item: NxItem): NxSource[] {
  if (item.uploadedTargets && item.uploadedTargets.length > 0) {
    return item.uploadedTargets;
  }
  if (item.source !== 'lokal' && item.source !== 'mixed') {
    return [item.source];
  }
  if (item.backedUpAtMs) {
    return ['tdlib'];
  }
  return [];
}

export function derivePresenceState(item: NxItem): ItemPresenceState {
  if (item.presenceState) return item.presenceState;
  const targets = deriveUploadedTargets(item);
  const hasLocal = Boolean(item.localPath) || item.source === 'lokal';
  const hasCloud = targets.length > 0 || (item.source !== 'lokal' && Boolean(item.remoteId));
  if (hasLocal && hasCloud) return 'both';
  if (hasCloud) return 'cloud_only';
  return 'local_only';
}

export function buildArchiveFolder(pattern: string, now = Date.now()): string {
  const d = new Date(now);
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  switch (pattern) {
    case 'year/month/day/hour':
      return `${yyyy}/${mm}/${dd}/${hh}`;
    case 'year/month/day':
      return `${yyyy}/${mm}/${dd}`;
    case 'year/month':
      return `${yyyy}/${mm}`;
    case 'year':
      return yyyy;
    default:
      return '';
  }
}

export function getUniqueMediaKey(
  item: Pick<
    NxItem,
    'id' | 'source' | 'channelId' | 'tdMessageId' | 'tdFileId' | 'contentUri' | 'remoteId'
  >
): string {
  const parts: string[] = [item.source || 'lokal'];
  if (item.channelId !== undefined && item.channelId !== null) {
    parts.push(`ch:${item.channelId}`);
  }
  if (item.tdMessageId) {
    parts.push(`msg:${item.tdMessageId}`);
  }
  if (item.tdFileId) {
    parts.push(`file:${item.tdFileId}`);
  }
  if (item.contentUri) {
    parts.push(`uri:${item.contentUri}`);
  } else if (item.remoteId) {
    parts.push(`rem:${item.remoteId}`);
  }
  parts.push(`id:${item.id}`);
  return parts.join('|');
}

