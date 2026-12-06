import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityAction,
  ActivityRecord,
  AppLogEntry,
  AutoBackupRule,
  BackendConfig,
  BackupSummary,
  ChannelIndexRecord,
  CloudProviderId,
  CustomAlbum,
  DeviceStorageStats,
  GalleryMediaTab,
  GalleryScope,
  LocalShareLink,
  MainTab,
  MediaValidationStatus,
  NexoraLinkConfig,
  NxItem,
  NxSource,
  NxSettingsState,
  NxTarget,
  OtherCloudKind,
  StatusFilterMode,
  SubPageId,
  TdAuthSession,
  TdChannelInfo,
  TelegramAppConfig,
  TransferRecord,
  TrashRecord,
} from '../types/nexora';
import {
  callTelegramBotDirect,
  downloadGitHubRawFile,
  downloadGoogleDriveFile,
  fetchBackendFiles,
  fetchGitHubTree,
  listGoogleDriveFiles,
  putGitHubFile,
  testGoogleDriveToken,
  uploadGoogleDriveFile,
  uploadGooglePhotosFile,
  verifyGitHubRepo,
  verifyGitHubUser,
} from '../utils/cloudApis';
import {
  applyNexoraTheme,
  buildArchiveFolder,
  deriveUploadedTargets,
  formatDateTime,
  inferKind,
  inferMimeFromName,
  sourceLabel,
} from '../utils/theme';
import {
  BgSyncTransferJob,
  clearAllBlobs,
  computeSha256,
  createZipFromBlobs,
  decodeBackupPayload,
  deleteBlob,
  deleteChannelIndex,
  encodeBackupPayload,
  extractZipBlob,
  getBlob,
  loadAllChannelIndexes,
  loadEncryptedVault,
  putBlob,
  saveChannelIndex,
  saveEncryptedVault,
  triggerBrowserDownload,
} from '../utils/nexoraStorage';
import { runSha256OffThread, validateAndCacheMedia } from '../utils/mediaValidator';
import {
  base64ToBlob,
  blobToBase64,
  deviceAuthenticateBiometric,
  deviceCheckPerms,
  deviceGetStorageStats,
  deviceReadBytes,
  deviceRequestNotifPermission,
  deviceRequestPerms,
  deviceSaveToDownloads,
  deviceScanMedia,
  deviceStartTransferService,
  deviceStopTransferService,
  deviceUpdateTransferService,
  isNativeAndroid,
  onDeviceTransferCancelled,
  onTdAuthUpdate,
  onTdTransferProgress,
  tdCreatePrivateChannel,
  tdDeleteMessages,
  tdDownloadFile,
  tdGetChatHistory,
  tdGetChats,
  tdGetStatus,
  tdLogout,
  tdRegisterUser,
  tdRequestQr,
  tdResetSession,
  tdSearchChat,
  tdStart,
  tdSubmitCode,
  tdSubmitPassword,
  tdSubmitPhone,
  tdTestConnection,
  tdUploadFile,
} from '../utils/nativeBridge';
import {
  completeWebBackgroundTransfer,
  initWebPwaSync,
  queueWebBackgroundTransfer,
  requestWebNotificationPermission,
  SwBgSyncMessage,
} from '../utils/pwaSync';

const STORAGE_KEY = 'nexora_cloud_state_v2';
const VAULT_KEY = 'nexora_credentials_vault_v2';

export const DEFAULT_TG_CONFIG: TelegramAppConfig = {
  appTitle: 'NEXORA CLOUD',
  shortName: 'nexoracloud',
  platform: 'Android',
  url: 'https://nexoracloud.com',
  apiId: '31474812',
  apiHash: 'f06187d4e65ffd9f4ac8a6fba1075d6d',
  botToken: '',
  dc2Test: '149.154.167.40:443',
  dc2Prod: '149.154.167.50:443',
  useTestDc: false,
  proxyType: 'none',
  proxyHost: '',
  proxyPort: '1080',
  proxySecret: '',
  proxyUser: '',
  proxyPass: '',
};

export const DEFAULT_SETTINGS: NxSettingsState = {
  isDark: false,
  accentHex: '#7C4DFF',
  glassUi: true,
  language: 'id',
  defaultSort: 'date_desc',
  density: 'standard',
  filesView: 'list',
  galleryColumns: 3,
  justifiedGrid: false,
  showThumbs: true,
  showTags: true,
  showTimeOverlay: true,
  showCardStatusBadges: true,
  timeFormat24h: true,
  navLabels: true,
  bottomNavVisible: false,
  topFilterVisible: true,
  topFilterAutoHide: true,
  fabVisible: false,
  fabLocked: false,
  fabPosition: null,
  showGooglePill: true,
  showTdPill: true,
  wifiOnly: false,
  confirmUploadDestination: true,
  startupBackupPrompt: true,
  autoAbortOnSwitch: true,
  autoRefreshStart: false,
  autoRefreshMinutes: 0,
  maxUploadMb: 2000,
  chunkMb: 1900,
  archivePattern: 'year/month/day/hour',
  transferNotifications: true,
  defaultGalleryScope: 'all',
  localDbEncrypted: true,
  revealSecretsGlobally: false,
  startTab: 'photos',
  cardRadius: 22,
  cardOpacity: 94,
  wallpaperPreset: 'none',
  wallpaperOpacity: 35,
  wallpaperBlur: 4,
  uiScale: 'normal',
  cardGap: 'normal',
  customWallpaperVersion: 0,
};

const DEFAULT_AUTO_BACKUP_RULES: AutoBackupRule[] = [
  { folderName: 'Kamera', enabled: true, defaultTarget: 'tdlib', defaultChatId: 0 },
  { folderName: 'Screenshot', enabled: false, defaultTarget: 'gdrive' },
  { folderName: 'Download', enabled: false, defaultTarget: 'tdlib', defaultChatId: 0 },
  { folderName: 'Dokumen', enabled: true, defaultTarget: 'github' },
];

const DEFAULT_LINK_CONFIG: NexoraLinkConfig = {
  googleConnected: false,
  googleEmail: '',
  googleClientId: '',
  googleClientSecret: '',
  googleAccessToken: '',
  githubConnected: false,
  githubRepo: '',
  githubOwner: '',
  githubBranch: 'main',
  githubToken: '',
  githubApiBase: 'https://api.github.com',
  lastTestedAt: null,
  lastHealthMessage: '',
};

const DEFAULT_BACKEND_CONFIG: BackendConfig = {
  baseUrl: '',
  apiKey: '',
  enabledProviders: {
    telegram: true,
    google_drive: true,
    github: true,
    onedrive: false,
    webdav: false,
    s3: false,
  },
  lastHealthOk: null,
  lastCheckedAt: null,
  lastMessage: '',
};

const DEFAULT_TD_AUTH: TdAuthSession = {
  step: 'LoggedOut',
  displayName: '',
  username: '',
  phone: '',
  activeChatId: 0,
  activeChatTitle: 'Saved Messages',
};

const DEFAULT_CHANNELS: TdChannelInfo[] = [
  {
    chatId: 0,
    title: 'Saved Messages (Pribadi)',
    type: 'saved',
    memberCount: 1,
    canPost: true,
    forumTopics: [],
  },
  {
    chatId: -10099887766,
    title: 'Channel Arsip Media Utama',
    type: 'channel',
    memberCount: 1,
    canPost: true,
    forumTopics: ['Foto Keluarga', 'Video Proyek', 'Arsip Dokumen'],
  },
];

interface PersistedState {
  deviceId: string;
  deviceName: string;
  lastActiveAt: number;
  activeChannelKey: string;
  galleryScope?: GalleryScope;
  galleryMediaTab?: GalleryMediaTab;
  otherCloudKind?: OtherCloudKind;
  autoBackupRules?: AutoBackupRule[];
  items: NxItem[];
  emptyFolders: Array<{ source: NxSource; path: string }>;
  favorites: string[];
  archived: string[];
  cached: string[];
  labels: Record<string, string[]>;
  albums: CustomAlbum[];
  shareLinks: LocalShareLink[];
  transfers: TransferRecord[];
  trash: TrashRecord[];
  activities: ActivityRecord[];
  channels: TdChannelInfo[];
  tdAuth: TdAuthSession;
  settings: NxSettingsState;
}

interface EncryptedVaultSecrets {
  tgConfig: TelegramAppConfig;
  linkConfig: NexoraLinkConfig;
  backendConfig: BackendConfig;
  safePinHash?: string;
  safePinSalt?: string;
  autoBackupRules?: AutoBackupRule[];
  fabPosition?: { x: number; y: number } | null;
  startupBackupPrompt?: boolean;
  savedAt?: number;
}

function generateId(prefix = 'nx'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

async function hashSafePin(pin: string, salt: string): Promise<string> {
  const raw = new TextEncoder().encode(`nexora_pin_v1:${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', raw);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function deriveChannelKey(item: Pick<NxItem, 'source' | 'channelId' | 'channelKey'>): string {
  if (item.channelKey) return item.channelKey;
  if (item.source === 'tdlib') return `tdlib:${item.channelId ?? 0}`;
  if (item.source === 'lokal') return 'lokal:device';
  if (item.source === 'gdrive') return 'gdrive:default';
  if (item.source === 'gphotos') return 'gphotos:default';
  if (item.source === 'github') return 'github:repo';
  return `${item.source}:default`;
}

function loadPersistedState(): PersistedState {
  const fallback: PersistedState = {
    deviceId: generateId('dev'),
    deviceName:
      typeof navigator !== 'undefined'
        ? `Web (${navigator.platform || 'Browser'})`
        : 'Web Browser',
    lastActiveAt: Date.now(),
    activeChannelKey: 'all',
    galleryScope: 'all',
    galleryMediaTab: 'all',
    otherCloudKind: 'gphotos',
    autoBackupRules: DEFAULT_AUTO_BACKUP_RULES,
    items: [],
    emptyFolders: [],
    favorites: [],
    archived: [],
    cached: [],
    labels: {},
    albums: [],
    shareLinks: [],
    transfers: [],
    trash: [],
    activities: [],
    channels: DEFAULT_CHANNELS,
    tdAuth: DEFAULT_TD_AUTH,
    settings: DEFAULT_SETTINGS,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('nexora_cloud_state_v1');
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const normalizedSettings: NxSettingsState = {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings ?? {}),
      startTab: parsed.settings?.startTab ?? 'photos',
    };
    return {
      ...fallback,
      ...parsed,
      lastActiveAt: Date.now(),
      tdAuth: { ...DEFAULT_TD_AUTH, ...(parsed.tdAuth ?? {}) },
      settings: normalizedSettings,
      autoBackupRules: parsed.autoBackupRules?.length
        ? parsed.autoBackupRules
        : DEFAULT_AUTO_BACKUP_RULES,
      channels: parsed.channels?.length ? parsed.channels : DEFAULT_CHANNELS,
      albums: parsed.albums ?? [],
      shareLinks: parsed.shareLinks ?? [],
    };
  } catch {
    return fallback;
  }
}

export type ExplorerFilter =
  | 'all'
  | 'tdlib'
  | 'gdrive'
  | 'gphotos'
  | 'github'
  | 'lokal'
  | 'fav'
  | 'offline'
  | 'archive';

export interface DuplicateGroup {
  key: string;
  reason: string;
  items: NxItem[];
}

interface NexoraContextValue {
  // Navigation & UI
  tab: MainTab;
  setTab: (tab: MainTab) => void;
  subPage: SubPageId | null;
  pageStack: SubPageId[];
  openPage: (page: SubPageId) => void;
  closePage: () => void;
  closeAllPages: () => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  plusDropdownOpen: boolean;
  setPlusDropdownOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  createAlbumDialogOpen: boolean;
  setCreateAlbumDialogOpen: (open: boolean) => void;
  topFilterCollapsed: boolean;
  setTopFilterCollapsed: (collapsed: boolean) => void;
  onboardingOpen: boolean;
  onboardingStep: 1 | 2 | 3;
  setOnboardingStep: (step: 1 | 2 | 3) => void;
  startOnboarding: () => void;
  completeOnboarding: () => void;
  registerBackHandler: (id: string, priority: number, fn: () => boolean) => () => void;
  toast: string | null;
  showToast: (msg: string) => void;

  // Gallery Scopes, Media Tabs & Status Filter
  galleryScope: GalleryScope;
  setGalleryScope: (scope: GalleryScope) => void;
  galleryMediaTab: GalleryMediaTab;
  setGalleryMediaTab: (tab: GalleryMediaTab) => void;
  otherCloudKind: OtherCloudKind;
  setOtherCloudKind: (kind: OtherCloudKind) => void;
  statusFilter: StatusFilterMode;
  setStatusFilter: (mode: StatusFilterMode) => void;

  // Safe Vault (PIN 4-6 digit)
  hasSafePin: boolean;
  isSafeUnlocked: boolean;
  setupSafePin: (pin: string) => Promise<void>;
  verifySafePin: (pin: string) => Promise<boolean>;
  changeSafePin: (oldPin: string, newPin: string) => Promise<boolean>;
  removeSafePin: (pin: string) => Promise<boolean>;
  lockSafeVault: () => void;
  toggleSafeVaultItem: (item: NxItem) => void;
  safeVaultItems: NxItem[];

  // Destination Picker Sheet & Per-Folder Auto-Backup
  destinationSheetOpen: boolean;
  destinationSheetMode: 'upload' | 'backup';
  destinationPreselectedItems: NxItem[];
  destinationFolderHint: string;
  openDestinationSheet: (
    mode?: 'upload' | 'backup',
    preselected?: NxItem[],
    folderHint?: string
  ) => void;
  closeDestinationSheet: () => void;
  autoBackupRules: AutoBackupRule[];
  toggleFolderAutoBackup: (folderName: string, target?: NxSource) => void;
  setFolderAutoBackupTarget: (folderName: string, target: NxSource, chatId?: number) => void;

  // Guarded Actions (debounce / prevent double clicks)
  busyActions: Set<string>;
  isActionBusy: (key: string) => boolean;
  runGuarded: <T>(key: string, fn: () => Promise<T>) => Promise<T | undefined>;

  // Multi-Index per Channel & Safe State Switching
  channelIndexes: Record<string, ChannelIndexRecord>;
  activeChannelKey: string;
  channelSyncingKey: string | null;
  switchChannelIndex: (channelKey: string) => void;
  rebuildSingleChannelIndex: (channelKey: string) => Promise<void>;
  clearSingleChannelIndex: (channelKey: string) => Promise<void>;

  // Explorer state
  filter: ExplorerFilter;
  setFilter: (f: ExplorerFilter) => void;
  query: string;
  setQuery: (q: string) => void;
  filesFolder: string;
  setFilesFolder: (path: string) => void;
  galleryFolder: string;
  setGalleryFolder: (path: string) => void;
  batchMode: boolean;
  setBatchMode: (on: boolean) => void;
  selectedIds: Set<string>;
  toggleSelect: (id: string) => void;
  selectAllVisible: (gallery: boolean) => void;
  toggleSelectAllIds: (ids: string[]) => void;
  loading: boolean;
  refreshCatalog: () => Promise<void>;

  // Data
  items: NxItem[];
  visibleFolders: (gallery: boolean) => NxItem[];
  visibleFiles: (gallery: boolean) => NxItem[];
  bytesBySource: Record<NxSource, number>;
  folderChoices: (source: NxSource) => string[];
  updateItemMediaMeta: (
    itemId: string,
    meta: {
      mediaStatus: MediaValidationStatus;
      detectedMime: string;
      detectedSignature: string;
      durationSec?: number;
      width?: number;
      height?: number;
    }
  ) => void;

  // Flags, Labels & Albums
  favorites: Set<string>;
  archived: Set<string>;
  cached: Set<string>;
  labels: Record<string, string[]>;
  albums: CustomAlbum[];
  createAlbum: (name: string, description?: string) => CustomAlbum;
  addItemsToAlbum: (albumId: string, targets: NxItem[]) => void;
  removeItemFromAlbum: (albumId: string, itemId: string) => void;
  deleteAlbum: (albumId: string) => void;
  isFav: (item: NxItem) => boolean;
  isArchived: (item: NxItem) => boolean;
  isCached: (item: NxItem) => boolean;
  labelsOf: (item: NxItem) => string[];
  toggleFavorite: (item: NxItem) => void;
  toggleArchive: (item: NxItem) => void;
  setItemLabels: (item: NxItem, newLabels: string[]) => void;
  pinOffline: (item: NxItem) => Promise<void>;
  clearSessionCache: () => void;

  // Local & Telegram Share Links (No external server)
  shareLinks: LocalShareLink[];
  createShareLink: (
    item: NxItem,
    shareType: 'local' | 'telegram' | 'github',
    note?: string
  ) => LocalShareLink;
  revokeShareLink: (id: string) => void;

  // Backup & Space Management
  backupItemsNow: (targets: NxItem[]) => Promise<void>;
  backupItemsToDestination: (
    targets: NxItem[],
    dest: { source: NxSource; chatId?: number; folder?: string; setFolderAutoBackup?: boolean }
  ) => Promise<void>;
  retryItemUpload: (itemId: string) => Promise<void>;
  retryAllFailedUploads: () => Promise<void>;
  freeUpBackedUpSpace: () => Promise<void>;
  backupStats: {
    backedUp: number;
    pending: number;
    uploadingCount: number;
    failedCount: number;
    activeProgressPct: number;
    syncing: boolean;
  };

  // Viewer & Details
  viewerItem: NxItem | null;
  openViewer: (item: NxItem) => void;
  closeViewer: () => void;
  detailItem: NxItem | null;
  setDetailItem: (item: NxItem | null) => void;

  // CRUD & File Operations
  uploadFiles: (
    files: File[],
    source: NxSource,
    folder: string,
    useArchivePattern?: boolean
  ) => Promise<void>;
  uploadFilesToDestination: (
    files: File[],
    dest: {
      source: NxSource;
      chatId?: number;
      folder?: string;
      localFolder?: string;
      setFolderAutoBackup?: boolean;
    }
  ) => Promise<void>;
  createFolder: (parent: string, name: string, source?: NxSource) => void;
  createTextFile: (parent: string, name: string, body: string, source?: NxSource) => Promise<void>;
  saveInlineText: (item: NxItem, text: string) => Promise<void>;
  renameItem: (item: NxItem, newName: string) => void;
  trashItems: (targets: NxItem[]) => void;
  purgeItems: (targets: NxItem[]) => Promise<void>;
  restoreTrashItem: (trashId: string) => void;
  purgeTrashItem: (trashId: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  transferItems: (targets: NxItem[], dest: NxTarget, move: boolean) => Promise<void>;
  extractZipHere: (item: NxItem) => Promise<void>;
  downloadItem: (item: NxItem) => Promise<void>;
  downloadBatch: (targets: NxItem[]) => Promise<void>;
  loadSampleWorkspace: () => Promise<void>;

  // Secondary collections
  transfers: TransferRecord[];
  pauseTransfer: (id: string) => void;
  resumeTransfer: (id: string) => void;
  cancelTransfer: (id: string) => void;
  retryTransfer: (id: string) => void;
  clearCompletedTransfers: () => void;
  trash: TrashRecord[];
  activities: ActivityRecord[];
  exportActivityCsv: (actionFilter: string, startDate: string, endDate: string) => void;
  duplicateGroups: (mode: 'sha256' | 'name' | 'cross' | 'media') => DuplicateGroup[];

  // Channels & Auth & Configs
  channels: TdChannelInfo[];
  tdAuth: TdAuthSession;
  setTdAuth: React.Dispatch<React.SetStateAction<TdAuthSession>>;
  selectChannel: (chatId: number) => void;
  createStorageChannel: (title: string) => void;
  connectManualChannel: (chatIdInput: string, titleInput?: string) => void;
  importForumTopics: (chatId: number) => void;
  tgConfig: TelegramAppConfig;
  setTgConfig: (cfg: TelegramAppConfig) => void;
  resetTgConfig: () => void;
  linkConfig: NexoraLinkConfig;
  setLinkConfig: React.Dispatch<React.SetStateAction<NexoraLinkConfig>>;
  syncGitHubRepo: (signal?: AbortSignal) => Promise<void>;
  syncLocalToGitHub: () => Promise<void>;
  syncGoogleDrive: (signal?: AbortSignal) => Promise<void>;
  importPickedGooglePhotos: (picked: NxItem[]) => void;
  syncBackendFiles: (signal?: AbortSignal) => Promise<void>;
  backendConfig: BackendConfig;
  setBackendConfig: React.Dispatch<React.SetStateAction<BackendConfig>>;
  testBackendHealth: () => Promise<void>;
  toggleProviderEnabled: (id: CloudProviderId) => void;

  // Settings, Backup, Device, Logs, Encrypted Vault
  vaultHydrated: boolean;
  vaultLastSavedAt: number | null;
  saveCredentialsToVault: (
    nextTg?: TelegramAppConfig,
    nextLink?: NexoraLinkConfig,
    nextBackend?: BackendConfig
  ) => Promise<void>;
  testServiceConnection: (
    service: 'telegram' | 'google' | 'github',
    overrides?: { tg?: TelegramAppConfig; link?: NexoraLinkConfig }
  ) => Promise<{ ok: boolean; message: string }>;
  startupPromptDismissed: boolean;
  dismissStartupPrompt: () => void;
  settings: NxSettingsState;
  updateSettings: (patch: Partial<NxSettingsState>) => void;
  resetAppearanceAndBehavior: () => void;
  toggleTheme: () => void;
  exportBackup: (
    passphrase: string,
    includeConfig: boolean,
    includeSecrets?: boolean,
    format?: 'nexora' | 'json'
  ) => Promise<void>;
  inspectBackup: (file: File, passphrase: string) => Promise<BackupSummary>;
  importBackup: (file: File, passphrase: string) => Promise<string[]>;
  logoutAll: () => void;
  deviceId: string;
  deviceName: string;
  setDeviceName: (name: string) => void;
  lastActiveAt: number;
  logs: AppLogEntry[];
  addLog: (level: AppLogEntry['level'], message: string) => void;
  clearLogs: () => void;

  // Real Android Native Capabilities (TDLib + MediaStore + Storage + Biometric)
  nativeAndroid: boolean;
  deviceStorageStats: DeviceStorageStats | null;
  scanDeviceMediaNow: (requestPermission?: boolean) => Promise<number>;
  refreshDeviceStorageStats: () => Promise<void>;
  startNativeTdlib: () => Promise<void>;
  submitTdPhone: (phone: string) => Promise<void>;
  submitTdCode: (code: string) => Promise<void>;
  submitTdPassword: (password: string) => Promise<void>;
  requestTdQr: () => Promise<void>;
  registerTdUser: (firstName: string, lastName?: string) => Promise<void>;
  syncTdChats: () => Promise<void>;
  syncTdChannelHistory: (chatId: number, signal?: AbortSignal) => Promise<void>;
  logoutTdlib: () => Promise<void>;
  resetTdlibSession: () => Promise<void>;
  unlockSafeWithBiometric: () => Promise<boolean>;
}

const NexoraContext = createContext<NexoraContextValue | null>(null);

async function createCanvasSamplePng(
  title: string,
  subtitle: string,
  c1: string,
  c2: string
): Promise<{ blob: Blob; width: number; height: number }> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 960, 640);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 640);

    // Subtle organic mountain/sky composition
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(760, 140, 82, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(20,12,42,0.28)';
    ctx.beginPath();
    ctx.moveTo(0, 520);
    ctx.lineTo(260, 320);
    ctx.lineTo(480, 460);
    ctx.lineTo(720, 270);
    ctx.lineTo(960, 470);
    ctx.lineTo(960, 640);
    ctx.lineTo(0, 640);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(title, 56, 110);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '24px sans-serif';
    ctx.fillText(subtitle, 56, 152);
  }
  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b ?? new Blob()), 'image/png')
  );
  return { blob, width: 960, height: 640 };
}

async function createSampleAnimatedWebM(): Promise<Blob | null> {
  if (typeof MediaRecorder === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof canvas.captureStream !== 'function') return null;

  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
    ? 'video/webm;codecs=vp8'
    : MediaRecorder.isTypeSupported('video/webm')
      ? 'video/webm'
      : '';
  if (!mime) return null;

  return new Promise((resolve) => {
    try {
      const stream = canvas.captureStream(15);
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const out = new Blob(chunks, { type: 'video/webm' });
        resolve(out.size > 200 ? out : null);
      };

      let frame = 0;
      const draw = () => {
        const g = ctx.createLinearGradient(0, 0, 480, 320);
        g.addColorStop(0, '#4c1d95');
        g.addColorStop(1, '#7c4dff');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 480, 320);
        ctx.fillStyle = '#ede7f6';
        ctx.beginPath();
        ctx.arc(80 + frame * 18, 160, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('Nexora Video Sample', 36, 56);
        frame++;
      };

      draw();
      recorder.start(80);
      const iv = setInterval(() => {
        draw();
        if (frame >= 16) {
          clearInterval(iv);
          if (recorder.state !== 'inactive') recorder.stop();
        }
      }, 65);

      setTimeout(() => {
        clearInterval(iv);
        if (recorder.state !== 'inactive') recorder.stop();
      }, 1500);
    } catch {
      resolve(null);
    }
  });
}

export const NexoraProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = useMemo(() => loadPersistedState(), []);

  const [deviceId] = useState(initial.deviceId);
  const [deviceName, setDeviceName] = useState(initial.deviceName);
  const [lastActiveAt] = useState(initial.lastActiveAt);

  const [items, setItems] = useState<NxItem[]>(initial.items);
  const [emptyFolders, setEmptyFolders] = useState<Array<{ source: NxSource; path: string }>>(
    initial.emptyFolders
  );
  const [favoritesList, setFavoritesList] = useState<string[]>(initial.favorites);
  const [archivedList, setArchivedList] = useState<string[]>(initial.archived);
  const [cachedList, setCachedList] = useState<string[]>(initial.cached);
  const [labels, setLabels] = useState<Record<string, string[]>>(initial.labels);
  const [albums, setAlbums] = useState<CustomAlbum[]>(initial.albums);
  const [shareLinks, setShareLinks] = useState<LocalShareLink[]>(initial.shareLinks);
  const [transfers, setTransfers] = useState<TransferRecord[]>(initial.transfers);
  const [trash, setTrash] = useState<TrashRecord[]>(initial.trash);
  const [activities, setActivities] = useState<ActivityRecord[]>(initial.activities);
  const [channels, setChannels] = useState<TdChannelInfo[]>(initial.channels);
  const [tdAuth, setTdAuth] = useState<TdAuthSession>(initial.tdAuth);

  // Encrypted local credentials & PIN vault state
  const [tgConfig, setTgConfigState] = useState<TelegramAppConfig>(DEFAULT_TG_CONFIG);
  const [linkConfig, setLinkConfig] = useState<NexoraLinkConfig>(DEFAULT_LINK_CONFIG);
  const [backendConfig, setBackendConfig] = useState<BackendConfig>(DEFAULT_BACKEND_CONFIG);
  const [safePinHash, setSafePinHash] = useState<string>('');
  const [safePinSalt, setSafePinSalt] = useState<string>('');
  const [isSafeUnlocked, setIsSafeUnlocked] = useState(false);
  const [autoBackupRules, setAutoBackupRules] = useState<AutoBackupRule[]>(
    initial.autoBackupRules ?? DEFAULT_AUTO_BACKUP_RULES
  );
  const [vaultHydrated, setVaultHydrated] = useState(false);
  const [vaultLastSavedAt, setVaultLastSavedAt] = useState<number | null>(null);
  const [startupPromptDismissed, setStartupPromptDismissed] = useState(false);

  const [settings, setSettings] = useState<NxSettingsState>(initial.settings);

  // Gallery Scopes, Media Tabs & Status Filtering
  const [galleryScope, setGalleryScope] = useState<GalleryScope>(
    initial.galleryScope ?? initial.settings.defaultGalleryScope ?? 'all'
  );
  const [galleryMediaTab, setGalleryMediaTab] = useState<GalleryMediaTab>(
    initial.galleryMediaTab ?? 'all'
  );
  const [otherCloudKind, setOtherCloudKind] = useState<OtherCloudKind>(
    initial.otherCloudKind ?? 'gphotos'
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilterMode>('all');

  // Destination Picker Bottom Sheet state
  const [destinationSheetOpen, setDestinationSheetOpen] = useState(false);
  const [destinationSheetMode, setDestinationSheetMode] = useState<'upload' | 'backup'>('upload');
  const [destinationPreselectedItems, setDestinationPreselectedItems] = useState<NxItem[]>([]);
  const [destinationFolderHint, setDestinationFolderHint] = useState('Kamera');

  // Isolated Per-Channel Index Store
  const [channelIndexes, setChannelIndexes] = useState<Record<string, ChannelIndexRecord>>({});
  const [activeChannelKey, setActiveChannelKey] = useState<string>(initial.activeChannelKey || 'all');
  const [channelSyncingKey, setChannelSyncingKey] = useState<string | null>(null);
  const channelAbortRef = useRef<AbortController | null>(null);

  // Navigation & UI
  const [tab, setTabState] = useState<MainTab>(initial.settings.startTab || 'photos');
  const [pageStack, setPageStack] = useState<SubPageId[]>([]);
  const [drawerOpen, setDrawerOpenState] = useState(false);
  const [plusDropdownOpen, setPlusDropdownOpenState] = useState(false);
  const [createAlbumDialogOpen, setCreateAlbumDialogOpenState] = useState(false);
  const [topFilterCollapsed, setTopFilterCollapsed] = useState(false);
  const [onboardingOpen, setOnboardingOpenState] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState<1 | 2 | 3>(1);
  const [toast, setToast] = useState<string | null>(null);
  const nativeAndroid = useMemo(() => isNativeAndroid(), []);
  const [deviceStorageStats, setDeviceStorageStats] = useState<DeviceStorageStats | null>(null);
  const nativeBootstrappedRef = useRef(false);

  // Navigation stack refs & back handler registry
  const tabHistoryRef = useRef<MainTab[]>([]);
  const backHandlersRef = useRef<Map<string, { priority: number; fn: () => boolean }>>(new Map());
  const lastExitAttemptRef = useRef(0);
  const navDepthRef = useRef(0);
  const suppressPopStateRef = useRef(false);

  const pushHistoryMarker = useCallback((tag: string) => {
    if (typeof window === 'undefined' || !window.history?.pushState) return;
    try {
      window.history.pushState({ nxDepth: ++navDepthRef.current, tag }, '');
    } catch {
      // ignore sandboxed history restrictions
    }
  }, []);

  const registerBackHandler = useCallback(
    (id: string, priority: number, fn: () => boolean) => {
      backHandlersRef.current.set(id, { priority, fn });
      return () => {
        backHandlersRef.current.delete(id);
      };
    },
    []
  );

  const setDrawerOpen = useCallback(
    (open: boolean) => {
      setDrawerOpenState((prev) => {
        if (open && !prev) pushHistoryMarker('drawer');
        return open;
      });
    },
    [pushHistoryMarker]
  );

  const setPlusDropdownOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setPlusDropdownOpenState((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        if (resolved && !prev) pushHistoryMarker('plus_dropdown');
        return resolved;
      });
    },
    [pushHistoryMarker]
  );

  const setCreateAlbumDialogOpen = useCallback(
    (open: boolean) => {
      setCreateAlbumDialogOpenState((prev) => {
        if (open && !prev) pushHistoryMarker('create_album_dialog');
        return open;
      });
    },
    [pushHistoryMarker]
  );

  const completeOnboarding = useCallback(() => {
    setOnboardingOpenState(false);
    try {
      localStorage.setItem('nexora_onboarding_done', '1');
    } catch {
      // ignore
    }
  }, []);

  const startOnboarding = useCallback(() => {
    setDrawerOpenState(false);
    setPlusDropdownOpenState(false);
    setPageStack([]);
    setTabState('photos');
    setOnboardingStep(1);
    setOnboardingOpenState(true);
    pushHistoryMarker('onboarding_spotlight');
  }, [pushHistoryMarker]);

  useEffect(() => {
    if (typeof localStorage === 'undefined') return;
    if (localStorage.getItem('nexora_onboarding_done') === '1') return;
    const timer = window.setTimeout(() => {
      setOnboardingStep(1);
      setOnboardingOpenState(true);
    }, 380);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const unregPlus = registerBackHandler('topbar_plus_dropdown', 80, () => {
      if (plusDropdownOpen) {
        setPlusDropdownOpenState(false);
        return true;
      }
      return false;
    });
    const unregAlbumDlg = registerBackHandler('create_album_dialog', 100, () => {
      if (createAlbumDialogOpen) {
        setCreateAlbumDialogOpenState(false);
        return true;
      }
      return false;
    });
    const unregOnboarding = registerBackHandler('onboarding_spotlight', 95, () => {
      if (onboardingOpen) {
        completeOnboarding();
        return true;
      }
      return false;
    });
    return () => {
      unregPlus();
      unregAlbumDlg();
      unregOnboarding();
    };
  }, [
    registerBackHandler,
    plusDropdownOpen,
    createAlbumDialogOpen,
    onboardingOpen,
    completeOnboarding,
  ]);

  // Guarded action locks (prevents double-click freezes & duplicate execution)
  const [busyActions, setBusyActions] = useState<Set<string>>(new Set());

  // Explorer state
  const [filter, setFilter] = useState<ExplorerFilter>('all');
  const [query, setQuery] = useState('');
  const [filesFolder, setFilesFolderState] = useState('');
  const [galleryFolder, setGalleryFolderState] = useState('');
  const [batchMode, setBatchModeState] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  const [viewerItem, setViewerItem] = useState<NxItem | null>(null);
  const [detailItem, setDetailItem] = useState<NxItem | null>(null);

  const setTab = useCallback(
    (nextTab: MainTab) => {
      setPlusDropdownOpenState(false);
      setTopFilterCollapsed(false);
      setTabState((prev) => {
        if (prev !== nextTab) {
          if (tabHistoryRef.current[tabHistoryRef.current.length - 1] !== prev) {
            tabHistoryRef.current = [...tabHistoryRef.current, prev].slice(-25);
          }
          pushHistoryMarker(`tab:${nextTab}`);
        }
        return nextTab;
      });
      if (nextTab !== 'aman') {
        setIsSafeUnlocked(false);
      }
    },
    [pushHistoryMarker]
  );

  const setFilesFolder = useCallback(
    (path: string) => {
      setFilesFolderState((prev) => {
        if (path && path !== prev && path.length > prev.length) {
          pushHistoryMarker(`files:${path}`);
        }
        return path;
      });
    },
    [pushHistoryMarker]
  );

  const setGalleryFolder = useCallback(
    (path: string) => {
      setGalleryFolderState((prev) => {
        if (path && path !== prev && path.length > prev.length) {
          pushHistoryMarker(`gallery:${path}`);
        }
        return path;
      });
    },
    [pushHistoryMarker]
  );

  const [logs, setLogs] = useState<AppLogEntry[]>(() => [
    {
      id: generateId('log'),
      timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
      level: 'INFO',
      message: 'Nexora Cloud mandiri siap (Web Worker + Multi-Index IndexedDB + Encrypted Vault).',
    },
  ]);

  const addLog = useCallback((level: AppLogEntry['level'], message: string) => {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    setLogs((prev) =>
      [...prev, { id: generateId('log'), timestamp, level, message }].slice(-250)
    );
  }, []);

  const clearLogs = useCallback(() => setLogs([]), []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // Hydrate encrypted credential vault & isolated channel indexes from IndexedDB asynchronously
  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      try {
        const [vault, indexes] = await Promise.all([
          loadEncryptedVault<EncryptedVaultSecrets>(VAULT_KEY),
          loadAllChannelIndexes(),
        ]);
        if (!active) return;

        if (vault) {
          setTgConfigState({ ...DEFAULT_TG_CONFIG, ...(vault.tgConfig ?? {}) });
          setLinkConfig({ ...DEFAULT_LINK_CONFIG, ...(vault.linkConfig ?? {}) });
          setBackendConfig({
            ...DEFAULT_BACKEND_CONFIG,
            ...(vault.backendConfig ?? {}),
            enabledProviders: {
              ...DEFAULT_BACKEND_CONFIG.enabledProviders,
              ...(vault.backendConfig?.enabledProviders ?? {}),
            },
          });
          if (vault.safePinHash && vault.safePinSalt) {
            setSafePinHash(vault.safePinHash);
            setSafePinSalt(vault.safePinSalt);
          }
          if (vault.autoBackupRules?.length) {
            setAutoBackupRules(vault.autoBackupRules);
          }
          if (vault.fabPosition) {
            setSettings((prev) => ({ ...prev, fabPosition: vault.fabPosition ?? prev.fabPosition }));
          }
          if (typeof vault.startupBackupPrompt === 'boolean') {
            setSettings((prev) => ({ ...prev, startupBackupPrompt: vault.startupBackupPrompt! }));
          }
          if (vault.savedAt) {
            setVaultLastSavedAt(vault.savedAt);
          }
        } else {
          // One-time migration from legacy v1 localStorage if present
          try {
            const legacyRaw = localStorage.getItem('nexora_cloud_state_v1');
            if (legacyRaw) {
              const legacy = JSON.parse(legacyRaw) as Partial<EncryptedVaultSecrets>;
              if (legacy.tgConfig) setTgConfigState({ ...DEFAULT_TG_CONFIG, ...legacy.tgConfig });
              if (legacy.linkConfig) setLinkConfig({ ...DEFAULT_LINK_CONFIG, ...legacy.linkConfig });
              if (legacy.backendConfig) setBackendConfig({ ...DEFAULT_BACKEND_CONFIG, ...legacy.backendConfig });
            }
          } catch {
            // ignore
          }
        }

        if (indexes.length > 0) {
          const map: Record<string, ChannelIndexRecord> = {};
          for (const rec of indexes) {
            map[rec.indexKey] = rec;
          }
          setChannelIndexes(map);
        }
      } finally {
        if (active) setVaultHydrated(true);
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  // Persist credentials & PIN hash encrypted into IndexedDB vault whenever changed
  useEffect(() => {
    if (!vaultHydrated) return;
    const now = Date.now();
    const payload: EncryptedVaultSecrets = {
      tgConfig,
      linkConfig,
      backendConfig,
      safePinHash: safePinHash || undefined,
      safePinSalt: safePinSalt || undefined,
      autoBackupRules,
      fabPosition: settings.fabPosition,
      startupBackupPrompt: settings.startupBackupPrompt,
      savedAt: now,
    };
    void saveEncryptedVault(VAULT_KEY, payload)
      .then(() => setVaultLastSavedAt(now))
      .catch(() => undefined);
  }, [
    vaultHydrated,
    tgConfig,
    linkConfig,
    backendConfig,
    safePinHash,
    safePinSalt,
    autoBackupRules,
    settings.fabPosition,
    settings.startupBackupPrompt,
  ]);

  // Apply Lavender/Dark/Light & Expressive UI variables
  useEffect(() => {
    applyNexoraTheme(settings.isDark, settings.accentHex, {
      cardRadius: settings.cardRadius,
      cardOpacity: settings.cardOpacity,
      cardGap: settings.cardGap,
      uiScale: settings.uiScale,
      hasWallpaper: settings.wallpaperPreset !== 'none',
    });
  }, [
    settings.isDark,
    settings.accentHex,
    settings.cardRadius,
    settings.cardOpacity,
    settings.cardGap,
    settings.uiScale,
    settings.wallpaperPreset,
  ]);

  // Sync isolated ChannelIndexRecords whenever items/emptyFolders/channels update
  useEffect(() => {
    const grouped = new Map<string, ChannelIndexRecord>();

    // Ensure every configured Telegram channel has an isolated index slot
    for (const ch of channels) {
      const key = `tdlib:${ch.chatId}`;
      grouped.set(key, {
        indexKey: key,
        source: 'tdlib',
        channelId: ch.chatId,
        title: ch.title,
        items: [],
        emptyFolders: [],
        lastSyncedAt: channelIndexes[key]?.lastSyncedAt ?? Date.now(),
        syncCursor: channelIndexes[key]?.syncCursor ?? '',
        totalBytes: 0,
        itemCount: 0,
      });
    }

    for (const item of items) {
      const key = deriveChannelKey(item);
      if (!grouped.has(key)) {
        const chTitle =
          item.source === 'tdlib'
            ? channels.find((c) => c.chatId === (item.channelId ?? 0))?.title ??
              `Telegram Chat ${item.channelId ?? 0}`
            : sourceLabel(item.source);
        grouped.set(key, {
          indexKey: key,
          source: item.source,
          channelId: item.channelId ?? 0,
          title: chTitle,
          items: [],
          emptyFolders: [],
          lastSyncedAt: channelIndexes[key]?.lastSyncedAt ?? Date.now(),
          syncCursor: channelIndexes[key]?.syncCursor ?? '',
          totalBytes: 0,
          itemCount: 0,
        });
      }
      const rec = grouped.get(key)!;
      rec.items.push(item);
      rec.totalBytes += item.sizeBytes;
      rec.itemCount = rec.items.length;
    }

    for (const ef of emptyFolders) {
      const key = ef.source === 'tdlib' ? `tdlib:${tdAuth.activeChatId}` : `${ef.source}:default`;
      const rec = grouped.get(key);
      if (rec) rec.emptyFolders.push(ef);
    }

    const nextObj: Record<string, ChannelIndexRecord> = {};
    grouped.forEach((rec, key) => {
      nextObj[key] = rec;
      void saveChannelIndex(rec).catch(() => undefined);
    });
    setChannelIndexes(nextObj);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, emptyFolders, channels]);

  // Persist non-secret app catalog & UI state to localStorage asynchronously
  useEffect(() => {
    const timer = setTimeout(() => {
      const payload: PersistedState = {
        deviceId,
        deviceName,
        lastActiveAt,
        activeChannelKey,
        galleryScope,
        galleryMediaTab,
        otherCloudKind,
        autoBackupRules,
        items,
        emptyFolders,
        favorites: favoritesList,
        archived: archivedList,
        cached: cachedList,
        labels,
        albums,
        shareLinks,
        transfers,
        trash,
        activities,
        channels,
        tdAuth,
        settings,
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage quota warning
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [
    deviceId,
    deviceName,
    lastActiveAt,
    activeChannelKey,
    galleryScope,
    galleryMediaTab,
    otherCloudKind,
    autoBackupRules,
    items,
    emptyFolders,
    favoritesList,
    archivedList,
    cachedList,
    labels,
    albums,
    shareLinks,
    transfers,
    trash,
    activities,
    channels,
    tdAuth,
    settings,
  ]);

  const isActionBusy = useCallback((key: string) => busyActions.has(key), [busyActions]);

  const runGuarded = useCallback(
    async <T,>(key: string, fn: () => Promise<T>): Promise<T | undefined> => {
      if (busyActions.has(key)) return undefined;
      setBusyActions((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      try {
        return await fn();
      } finally {
        setBusyActions((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }
    },
    [busyActions]
  );

  const favorites = useMemo(() => new Set(favoritesList), [favoritesList]);
  const archived = useMemo(() => new Set(archivedList), [archivedList]);
  const cached = useMemo(() => new Set(cachedList), [cachedList]);

  const openPage = useCallback(
    (page: SubPageId) => {
      setDrawerOpenState(false);
      setPlusDropdownOpenState(false);
      setTopFilterCollapsed(false);
      setPageStack((prev) => {
        if (prev[prev.length - 1] === page) return prev;
        pushHistoryMarker(`page:${page}`);
        return [...prev, page];
      });
    },
    [pushHistoryMarker]
  );

  const closePage = useCallback(() => {
    setPageStack((prev) => prev.slice(0, -1));
  }, []);

  const closeAllPages = useCallback(() => {
    setPageStack([]);
  }, []);

  const subPage = pageStack.length > 0 ? pageStack[pageStack.length - 1] : null;

  const setBatchMode = useCallback(
    (on: boolean) => {
      setBatchModeState((prev) => {
        if (on && !prev) pushHistoryMarker('batch');
        return on;
      });
      if (!on) setSelectedIds(new Set());
    },
    [pushHistoryMarker]
  );

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const recordActivity = useCallback(
    (
      action: ActivityAction,
      fileName: string,
      source: NxSource,
      sizeBytes: number,
      archivePath: string
    ) => {
      const rec: ActivityRecord = {
        id: generateId('act'),
        action,
        fileName,
        source,
        sizeBytes,
        archivePath,
        createdAt: Date.now(),
      };
      setActivities((prev) => [rec, ...prev].slice(0, 500));
    },
    []
  );

  const isFav = useCallback((item: NxItem) => favorites.has(item.id), [favorites]);
  const isArchived = useCallback((item: NxItem) => archived.has(item.id), [archived]);
  const isCached = useCallback(
    (item: NxItem) => item.source === 'lokal' || cached.has(item.id),
    [cached]
  );
  const labelsOf = useCallback((item: NxItem) => labels[item.id] ?? [], [labels]);

  const updateItemMediaMeta = useCallback(
    (
      itemId: string,
      meta: {
        mediaStatus: MediaValidationStatus;
        detectedMime: string;
        detectedSignature: string;
        durationSec?: number;
        width?: number;
        height?: number;
      }
    ) => {
      setItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, ...meta } : i))
      );
      setViewerItem((prev) => (prev && prev.id === itemId ? { ...prev, ...meta } : prev));
    },
    []
  );

  const toggleFavorite = useCallback(
    (item: NxItem) => {
      setFavoritesList((prev) => {
        const exists = prev.includes(item.id);
        showToast(exists ? 'Dihapus dari Favorit.' : 'Ditambahkan ke Favorit.');
        return exists ? prev.filter((id) => id !== item.id) : [...prev, item.id];
      });
    },
    [showToast]
  );

  const toggleArchive = useCallback(
    (item: NxItem) => {
      setArchivedList((prev) => {
        const exists = prev.includes(item.id);
        showToast(exists ? 'Dikembalikan dari Arsip.' : 'Dipindahkan ke Arsip Tersembunyi.');
        return exists ? prev.filter((id) => id !== item.id) : [...prev, item.id];
      });
    },
    [showToast]
  );

  const setItemLabels = useCallback((item: NxItem, newLabels: string[]) => {
    const clean = Array.from(
      new Set(newLabels.map((l) => l.trim()).filter(Boolean))
    ).slice(0, 12);
    setLabels((prev) => ({ ...prev, [item.id]: clean }));
  }, []);

  // Custom Albums
  const createAlbum = useCallback(
    (name: string, description = ''): CustomAlbum => {
      const now = Date.now();
      const album: CustomAlbum = {
        id: generateId('alb'),
        name: name.trim() || 'Album Baru',
        description: description.trim(),
        itemIds: [],
        createdAt: now,
        updatedAt: now,
      };
      setAlbums((prev) => [album, ...prev]);
      showToast(`Album "${album.name}" dibuat.`);
      return album;
    },
    [showToast]
  );

  const addItemsToAlbum = useCallback(
    (albumId: string, targets: NxItem[]) => {
      const ids = targets.filter((t) => !t.isFolder).map((t) => t.id);
      if (!ids.length) return;
      setAlbums((prev) =>
        prev.map((a) =>
          a.id === albumId
            ? {
                ...a,
                itemIds: Array.from(new Set([...a.itemIds, ...ids])),
                updatedAt: Date.now(),
              }
            : a
        )
      );
      showToast(`${ids.length} item ditambahkan ke album.`);
    },
    [showToast]
  );

  const removeItemFromAlbum = useCallback((albumId: string, itemId: string) => {
    setAlbums((prev) =>
      prev.map((a) =>
        a.id === albumId
          ? { ...a, itemIds: a.itemIds.filter((id) => id !== itemId), updatedAt: Date.now() }
          : a
      )
    );
  }, []);

  const deleteAlbum = useCallback(
    (albumId: string) => {
      setAlbums((prev) => prev.filter((a) => a.id !== albumId));
      showToast('Album dihapus.');
    },
    [showToast]
  );

  // Local & Telegram Share Links (zero external server)
  const createShareLink = useCallback(
    (
      item: NxItem,
      shareType: 'local' | 'telegram' | 'github',
      note = ''
    ): LocalShareLink => {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://nexoracloud.local';
      const url =
        shareType === 'telegram'
          ? item.channelId && item.channelId !== 0
            ? `https://t.me/c/${String(Math.abs(item.channelId)).replace(/^100/, '')}/${item.cloudId || 1}`
            : `tg://resolve?domain=${tgConfig.shortName || 'nexoracloud'}&file=${encodeURIComponent(item.name)}`
          : shareType === 'github' && item.remoteExtra
            ? item.remoteExtra
            : `${origin}/#share/${encodeURIComponent(item.id)}?sha=${item.sha256.slice(0, 12)}`;

      const link: LocalShareLink = {
        id: generateId('shr'),
        itemId: item.id,
        fileName: item.name,
        source: item.source,
        shareType,
        url,
        note: note.trim(),
        createdAt: Date.now(),
        expiresAt: null,
        revoked: false,
      };
      setShareLinks((prev) => [link, ...prev]);
      recordActivity('share', item.name, item.source, item.sizeBytes, shareType);
      addLog('OK', `Created ${shareType} share link for ${item.name}`);
      showToast('Tautan berbagi dibuat & siap disalin.');
      return link;
    },
    [tgConfig.shortName, recordActivity, addLog, showToast]
  );

  const revokeShareLink = useCallback(
    (id: string) => {
      setShareLinks((prev) =>
        prev.map((s) => (s.id === id ? { ...s, revoked: true } : s))
      );
      showToast('Tautan berbagi dinonaktifkan.');
    },
    [showToast]
  );

  const pinOffline = useCallback(
    async (item: NxItem) => {
      if (item.source === 'lokal') {
        showToast('Berkas lokal sudah tersedia offline.');
        return;
      }
      if (cached.has(item.id)) {
        showToast('Sudah tersimpan di cache sesi.');
        return;
      }
      setCachedList((prev) => [...prev, item.id]);
      showToast(`${item.name} disimpan ke cache sesi offline.`);
      addLog('OK', `Offline cache pinned: ${item.name}`);
    },
    [cached, showToast, addLog]
  );

  const clearSessionCache = useCallback(() => {
    const count = cachedList.length;
    setCachedList([]);
    showToast(`${count} item cache sesi dibersihkan.`);
    addLog('INFO', `Cleared ${count} session cache entries.`);
  }, [cachedList.length, showToast, addLog]);

  // Filtering & sorting
  const sortItems = useCallback(
    (list: NxItem[]) => {
      const sorted = [...list];
      switch (settings.defaultSort) {
        case 'name_asc':
          sorted.sort((a, b) => a.name.localeCompare(b.name));
          break;
        case 'size_desc':
          sorted.sort((a, b) => b.sizeBytes - a.sizeBytes);
          break;
        case 'date_desc':
        default:
          sorted.sort((a, b) => (b.takenAtMs ?? b.createdAtMs) - (a.takenAtMs ?? a.createdAtMs));
          break;
      }
      return sorted;
    },
    [settings.defaultSort]
  );

  const visibleFiles = useCallback(
    (gallery: boolean): NxItem[] => {
      const folderPath = gallery ? galleryFolder : filesFolder;
      const q = query.trim().toLowerCase();
      const filtered = items.filter((f) => {
        const isArch = archived.has(f.id);
        if (!gallery && filter === 'all' && isArch) return false;
        if (activeChannelKey !== 'all') {
          if (deriveChannelKey(f) !== activeChannelKey) return false;
        }
        switch (filter) {
          case 'fav':
            if (!favorites.has(f.id)) return false;
            break;
          case 'archive':
            if (!isArch) return false;
            break;
          case 'offline':
            if (f.source !== 'lokal' && !cached.has(f.id)) return false;
            break;
          case 'tdlib':
          case 'gdrive':
          case 'gphotos':
          case 'github':
          case 'lokal':
            if (f.source !== filter) return false;
            break;
        }
        if (!q) {
          if (
            !gallery &&
            (filter === 'all' || ['tdlib', 'gdrive', 'gphotos', 'github'].includes(filter)) &&
            f.folder !== folderPath
          ) {
            return false;
          }
          if (gallery && folderPath && f.folder !== folderPath) {
            return false;
          }
        } else {
          const matchName = f.name.toLowerCase().includes(q);
          const matchFolder = f.folder.toLowerCase().includes(q);
          const matchSha = f.sha256.toLowerCase().includes(q);
          if (!matchName && !matchFolder && !matchSha) return false;
        }
        return true;
      });
      return sortItems(filtered);
    },
    [
      items,
      galleryFolder,
      filesFolder,
      query,
      archived,
      activeChannelKey,
      filter,
      favorites,
      cached,
      sortItems,
    ]
  );

  const visibleFolders = useCallback(
    (gallery: boolean): NxItem[] => {
      const folderSources: NxSource[] = ['tdlib', 'gdrive', 'gphotos', 'github'];
      if (query.trim() !== '') return [];
      if (filter !== 'all' && !folderSources.includes(filter as NxSource)) return [];
      const folderPath = gallery ? galleryFolder : filesFolder;
      const prefix = folderPath ? `${folderPath}/` : '';

      const byName = new Map<string, Set<NxSource>>();
      for (const src of folderSources) {
        if (filter !== 'all' && filter !== src) continue;
        const paths = [
          ...items
            .filter(
              (i) =>
                i.source === src &&
                (activeChannelKey === 'all' || deriveChannelKey(i) === activeChannelKey)
            )
            .map((i) => i.folder),
          ...emptyFolders.filter((e) => e.source === src).map((e) => e.path),
        ];
        for (const p of paths) {
          if (p.startsWith(prefix) && p.length > prefix.length) {
            const seg = p.slice(prefix.length).split('/')[0];
            if (seg) {
              const set = byName.get(seg) ?? new Set<NxSource>();
              set.add(src);
              byName.set(seg, set);
            }
          }
        }
      }

      return Array.from(byName.entries())
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([name, sources]) => {
          const fullPath = `${prefix}${name}`;
          const src: NxSource = sources.size === 1 ? Array.from(sources)[0] : 'mixed';
          const fileCount = items.filter(
            (i) =>
              i.source !== 'lokal' &&
              (src === 'mixed' || i.source === src) &&
              (i.folder === fullPath || i.folder.startsWith(`${fullPath}/`))
          ).length;
          return {
            id: `folder:${src}|${fullPath}`,
            isFolder: true,
            source: src,
            name,
            folder: folderPath,
            sizeBytes: 0,
            mime: 'inode/directory',
            dateText: '',
            createdAtMs: 0,
            sha256: '',
            cloudId: 0,
            localPath: null,
            fileCount,
            remoteId: '',
            remoteSha: '',
            remoteExtra: '',
          };
        });
    },
    [query, filter, galleryFolder, filesFolder, items, emptyFolders, activeChannelKey]
  );

  const selectAllVisible = useCallback(
    (gallery: boolean) => {
      const all = [...visibleFolders(gallery), ...visibleFiles(gallery)];
      const ids = all.map((i) => i.id);
      setSelectedIds((prev) => {
        const allSelected = ids.length > 0 && ids.every((id) => prev.has(id));
        return allSelected ? new Set() : new Set(ids);
      });
    },
    [visibleFolders, visibleFiles]
  );

  const toggleSelectAllIds = useCallback((ids: string[]) => {
    setSelectedIds((prev) => {
      const allSelected = ids.length > 0 && ids.every((id) => prev.has(id));
      return allSelected ? new Set() : new Set(ids);
    });
  }, []);

  const bytesBySource = useMemo(() => {
    const acc: Record<NxSource, number> = {
      tdlib: 0,
      gdrive: 0,
      gphotos: 0,
      github: 0,
      lokal: 0,
      mixed: 0,
    };
    for (const item of items) {
      acc[item.source] = (acc[item.source] ?? 0) + item.sizeBytes;
    }
    return acc;
  }, [items]);

  const backupStats = useMemo(() => {
    let backedUp = 0;
    let pending = 0;
    let uploadingCount = 0;
    let failedCount = 0;
    let progressSum = 0;
    for (const item of items) {
      if (item.isFolder) continue;
      if (item.syncStatus === 'uploading') {
        uploadingCount++;
        progressSum += item.uploadProgress ?? 40;
      } else if (item.syncStatus === 'failed') {
        failedCount++;
      }
      const targets = deriveUploadedTargets(item);
      if (item.backedUpAtMs || targets.length > 0 || item.source !== 'lokal') backedUp++;
      else pending++;
    }
    const total = backedUp + pending;
    const activeProgressPct =
      uploadingCount > 0
        ? Math.round(progressSum / uploadingCount)
        : total > 0
          ? Math.round((backedUp / total) * 100)
          : 100;
    return {
      backedUp,
      pending,
      uploadingCount,
      failedCount,
      activeProgressPct,
      syncing: Boolean(channelSyncingKey) || loading || uploadingCount > 0,
    };
  }, [items, channelSyncingKey, loading]);

  // PIN Safe Vault Actions
  const hasSafePin = Boolean(safePinHash && safePinSalt);
  const safeVaultItems = useMemo(
    () => items.filter((i) => !i.isFolder && Boolean(i.inSafeVault)),
    [items]
  );

  const setupSafePin = useCallback(
    async (pin: string) => {
      const clean = pin.replace(/\D/g, '');
      if (clean.length < 4 || clean.length > 6) {
        showToast('PIN harus terdiri dari 4 sampai 6 angka.');
        return;
      }
      const salt = generateId('salt');
      const hashed = await hashSafePin(clean, salt);
      setSafePinSalt(salt);
      setSafePinHash(hashed);
      setIsSafeUnlocked(true);
      addLog('OK', 'Safe Vault PIN created & encrypted locally.');
      showToast('PIN Folder Aman berhasil dibuat dan brankas dibuka.');
    },
    [addLog, showToast]
  );

  const verifySafePin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!safePinHash || !safePinSalt) return false;
      const hashed = await hashSafePin(pin.replace(/\D/g, ''), safePinSalt);
      const ok = hashed === safePinHash;
      if (ok) {
        setIsSafeUnlocked(true);
        addLog('INFO', 'Safe Vault unlocked via PIN.');
      }
      return ok;
    },
    [safePinHash, safePinSalt, addLog]
  );

  const changeSafePin = useCallback(
    async (oldPin: string, newPin: string): Promise<boolean> => {
      const ok = await verifySafePin(oldPin);
      if (!ok) {
        showToast('PIN lama tidak cocok.');
        return false;
      }
      await setupSafePin(newPin);
      return true;
    },
    [verifySafePin, setupSafePin, showToast]
  );

  const removeSafePin = useCallback(
    async (pin: string): Promise<boolean> => {
      const ok = await verifySafePin(pin);
      if (!ok) {
        showToast('PIN tidak cocok.');
        return false;
      }
      setSafePinHash('');
      setSafePinSalt('');
      setIsSafeUnlocked(false);
      addLog('WARN', 'Safe Vault PIN removed.');
      showToast('Kunci PIN Folder Aman dinonaktifkan.');
      return true;
    },
    [verifySafePin, addLog, showToast]
  );

  const lockSafeVault = useCallback(() => {
    setIsSafeUnlocked(false);
  }, []);

  const toggleSafeVaultItem = useCallback(
    (item: NxItem) => {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, inSafeVault: !i.inSafeVault } : i))
      );
      showToast(
        item.inSafeVault
          ? `${item.name} dikembalikan ke galeri utama.`
          : `${item.name} dipindahkan ke Folder Aman.`
      );
    },
    [showToast]
  );

  // Destination Picker Sheet & Per-Folder Auto-Backup Controls
  const openDestinationSheet = useCallback(
    (mode: 'upload' | 'backup' = 'upload', preselected: NxItem[] = [], folderHint = 'Kamera') => {
      setDestinationSheetMode(mode);
      setDestinationPreselectedItems(preselected);
      setDestinationFolderHint(folderHint);
      setDestinationSheetOpen((prev) => {
        if (!prev) pushHistoryMarker(`dest:${mode}`);
        return true;
      });
    },
    [pushHistoryMarker]
  );

  const closeDestinationSheet = useCallback(() => {
    setDestinationSheetOpen(false);
    setDestinationPreselectedItems([]);
  }, []);

  const toggleFolderAutoBackup = useCallback(
    (folderName: string, target?: NxSource) => {
      setAutoBackupRules((prev) => {
        const exists = prev.find((r) => r.folderName === folderName);
        if (exists) {
          const nextEnabled = !exists.enabled;
          showToast(
            `Auto-Backup folder "${folderName}" ${nextEnabled ? 'diaktifkan' : 'dinonaktifkan'}.`
          );
          return prev.map((r) =>
            r.folderName === folderName
              ? { ...r, enabled: nextEnabled, defaultTarget: target ?? r.defaultTarget }
              : r
          );
        }
        const added: AutoBackupRule = {
          folderName,
          enabled: true,
          defaultTarget: target ?? 'tdlib',
          defaultChatId: tdAuth.activeChatId,
        };
        showToast(`Auto-Backup folder "${folderName}" diaktifkan.`);
        return [...prev, added];
      });
    },
    [tdAuth.activeChatId, showToast]
  );

  const setFolderAutoBackupTarget = useCallback(
    (folderName: string, target: NxSource, chatId?: number) => {
      setAutoBackupRules((prev) => {
        const exists = prev.find((r) => r.folderName === folderName);
        if (exists) {
          return prev.map((r) =>
            r.folderName === folderName
              ? { ...r, defaultTarget: target, defaultChatId: chatId ?? r.defaultChatId }
              : r
          );
        }
        return [
          ...prev,
          { folderName, enabled: true, defaultTarget: target, defaultChatId: chatId },
        ];
      });
      showToast(`Tujuan Auto-Backup "${folderName}" diatur ke ${sourceLabel(target)}.`);
    },
    [showToast]
  );

  const folderChoices = useCallback(
    (source: NxSource): string[] => {
      const set = new Set<string>();
      const paths = [
        ...items.filter((i) => i.source === source).map((i) => i.folder),
        ...emptyFolders.filter((e) => e.source === source).map((e) => e.path),
      ];
      for (const p of paths) {
        let cur = '';
        for (const seg of p.split('/').filter(Boolean)) {
          cur = cur ? `${cur}/${seg}` : seg;
          set.add(cur);
        }
      }
      return ['', ...Array.from(set).sort()];
    },
    [items, emptyFolders]
  );

  const syncGitHubRepo = useCallback(
    async (signal?: AbortSignal) => {
      const repo = linkConfig.githubRepo.trim();
      const branch = linkConfig.githubBranch.trim() || 'main';
      if (!repo || !repo.includes('/')) {
        showToast('Masukkan repository GitHub dengan format owner/repo di Pengaturan.');
        return;
      }
      setLoading(true);
      try {
        const data = await fetchGitHubTree({
          repo,
          branch,
          token: linkConfig.githubToken,
          apiBase: linkConfig.githubApiBase,
          signal,
        });
        if (signal?.aborted) return;
        const tree = data.tree ?? [];
        const now = Date.now();
        const channelKey = `github:${repo}`;
        const ghItems: NxItem[] = tree
          .filter((e) => e.type === 'blob' && !e.path.endsWith('/.gitkeep'))
          .slice(0, 300)
          .map((e) => {
            const lastSlash = e.path.lastIndexOf('/');
            const name = lastSlash >= 0 ? e.path.slice(lastSlash + 1) : e.path;
            const folder = lastSlash >= 0 ? e.path.slice(0, lastSlash) : '';
            const mime = inferMimeFromName(name);
            return {
              id: `github:${repo}:${e.sha}:${e.path}`,
              isFolder: false,
              source: 'github',
              name,
              folder,
              sizeBytes: e.size ?? 0,
              mime,
              dateText: formatDateTime(now),
              createdAtMs: now,
              takenAtMs: now,
              modifiedAtMs: now,
              backedUpAtMs: now,
              sha256: '',
              cloudId: 0,
              localPath: null,
              fileCount: 0,
              remoteId: e.path,
              remoteSha: e.sha,
              remoteExtra: `https://raw.githubusercontent.com/${repo}/${branch}/${e.path}`,
              channelKey,
              syncStatus: 'uploaded',
              uploadedTargets: ['github'],
              presenceState: 'cloud_only',
            };
          });

        const ghDirs = tree
          .filter((e) => e.type === 'tree')
          .map((e) => ({ source: 'github' as NxSource, path: e.path }));

        // Delta merge preserving existing validated metadata (ignore transient errors/legacy poisoned cache)
        setItems((prev) => {
          const existingMap = new Map(prev.map((i) => [i.id, i]));
          const mergedGh = ghItems.map((n) => {
            const old = existingMap.get(n.id);
            const keepOldStatus =
              old &&
              old.mediaStatus &&
              old.mediaStatus !== 'thumb_error' &&
              !(
                old.mediaStatus === 'non_media' &&
                (!old.detectedSignature ||
                  old.detectedSignature.startsWith('Metadata Remote') ||
                  old.detectedSignature.includes('Tanpa track video valid'))
              );
            return keepOldStatus
              ? {
                  ...n,
                  mediaStatus: old.mediaStatus,
                  detectedMime: old.detectedMime,
                  detectedSignature: old.detectedSignature,
                }
              : n;
          });
          return [...prev.filter((i) => i.source !== 'github'), ...mergedGh];
        });
        setEmptyFolders((prev) => [...prev.filter((d) => d.source !== 'github'), ...ghDirs]);
        setLinkConfig((prev) => ({
          ...prev,
          githubConnected: true,
          lastTestedAt: Date.now(),
          lastHealthMessage: `Tersinkron ${ghItems.length} berkas dari ${repo}@${branch}`,
        }));
        addLog('OK', `GitHub delta sync: ${ghItems.length} files (${repo}@${branch})`);
        showToast(`${ghItems.length} berkas dari GitHub ${repo} dimuat.`);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Gagal memuat GitHub.';
        addLog('ERR', `GitHub sync error: ${msg}`);
        showToast(`Gagal sinkron GitHub: ${msg}`);
      } finally {
        setLoading(false);
      }
    },
    [
      linkConfig.githubRepo,
      linkConfig.githubBranch,
      linkConfig.githubToken,
      linkConfig.githubApiBase,
      addLog,
      showToast,
    ]
  );

  const syncLocalToGitHub = useCallback(async () => {
    const repo = linkConfig.githubRepo.trim();
    const token = linkConfig.githubToken.trim();
    if (!repo.includes('/') || !token) {
      showToast('Isi repository (owner/repo) dan GitHub PAT di Pengaturan terlebih dahulu.');
      return;
    }
    const localItems = items.filter((i) => i.source === 'lokal' && !i.isFolder);
    if (!localItems.length) {
      showToast('Tidak ada berkas di Pustaka Lokal untuk disinkronkan.');
      return;
    }
    const branch = linkConfig.githubBranch.trim() || 'main';
    setLoading(true);
    let synced = 0;
    try {
      for (const item of localItems.slice(0, 20)) {
        const blob = await getBlob(item.id).catch(() => null);
        if (!blob && !item.contentUri) continue;
        const bytes = blob ? new Uint8Array(await blob.arrayBuffer()) : undefined;
        await putGitHubFile({
          repo,
          branch,
          token,
          path: `Nexora/${item.name}`,
          bytes,
          contentUri: item.contentUri,
          message: `Nexora Cloud: sinkron ${item.name}`,
          apiBase: linkConfig.githubApiBase,
        });
        synced++;
      }
      addLog('OK', `Synced ${synced} local file(s) to GitHub ${repo}/Nexora`);
      showToast(`${synced} berkas lokal diunggah ke folder Nexora/ di GitHub.`);
      await syncGitHubRepo();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal sinkronisasi lokal ke GitHub.';
      addLog('ERR', `Sync local->GitHub failed: ${msg}`);
      showToast(msg);
    } finally {
      setLoading(false);
    }
  }, [
    linkConfig.githubRepo,
    linkConfig.githubToken,
    linkConfig.githubBranch,
    linkConfig.githubApiBase,
    items,
    addLog,
    showToast,
    syncGitHubRepo,
  ]);

  const syncGoogleDrive = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const token = linkConfig.googleAccessToken.trim();
        if (!token) {
          throw new Error('Masukkan Google Access Token atau hubungkan via OAuth Client ID di Pengaturan.');
        }
        const gItems = await listGoogleDriveFiles(token, signal);
        if (signal?.aborted) return;
        setItems((prev) => [...prev.filter((i) => i.source !== 'gdrive'), ...gItems]);
        setLinkConfig((prev) => ({ ...prev, googleConnected: true }));
        addLog('OK', `Google Drive delta sync: ${gItems.length} item(s).`);
        showToast(`${gItems.length} berkas Google Drive dimuat.`);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Gagal memuat Google Drive.';
        addLog('ERR', `Google Drive sync error: ${msg}`);
        showToast(msg);
      } finally {
        setLoading(false);
      }
    },
    [linkConfig.googleAccessToken, addLog, showToast]
  );

  const importPickedGooglePhotos = useCallback(
    (picked: NxItem[]) => {
      if (!picked.length) return;
      setItems((prev) => {
        const ids = new Set(picked.map((p) => p.id));
        return [...picked, ...prev.filter((i) => !ids.has(i.id))];
      });
      addLog('OK', `Imported ${picked.length} Google Photos items.`);
      showToast(`${picked.length} media Google Photos diimpor ke katalog.`);
    },
    [addLog, showToast]
  );

  const syncBackendFiles = useCallback(
    async (signal?: AbortSignal) => {
      if (!backendConfig.baseUrl.trim()) {
        showToast('URL Backend opsional belum diisi.');
        return;
      }
      setLoading(true);
      try {
        const bItems = await fetchBackendFiles(backendConfig, signal);
        if (signal?.aborted) return;
        setItems((prev) => [
          ...prev.filter((i) => !i.id.startsWith('tdlib:backend:')),
          ...bItems,
        ]);
        addLog('OK', `Backend catalog synced ${bItems.length} item(s).`);
        showToast(`${bItems.length} berkas Telegram dari Backend dimuat.`);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Gagal memuat katalog backend.';
        addLog('ERR', `Backend sync error: ${msg}`);
        showToast(msg);
      } finally {
        setLoading(false);
      }
    },
    [backendConfig, addLog, showToast]
  );

  // Silent Incremental Delta Sync with AbortController on channel switch
  const switchChannelIndex = useCallback(
    (channelKey: string) => {
      if (settings.autoAbortOnSwitch && channelAbortRef.current) {
        channelAbortRef.current.abort();
      }
      const ac = new AbortController();
      channelAbortRef.current = ac;

      setActiveChannelKey(channelKey);
      if (channelKey.startsWith('tdlib:')) {
        const cid = Number(channelKey.replace('tdlib:', '')) || 0;
        const ch = channels.find((c) => c.chatId === cid);
        if (ch) {
          setTdAuth((prev) => ({
            ...prev,
            activeChatId: ch.chatId,
            activeChatTitle: ch.title,
          }));
        }
      }

      // Immediately serve cached index, then silently check delta in background
      setChannelSyncingKey(channelKey);
      const cachedCount =
        channelKey === 'all'
          ? items.length
          : channelIndexes[channelKey]?.itemCount ??
            items.filter((i) => deriveChannelKey(i) === channelKey).length;

      addLog('INFO', `Switched to isolated index [${channelKey}] (${cachedCount} cached items).`);

      const runDelta = async () => {
        try {
          if (channelKey.startsWith('github:') && linkConfig.githubRepo) {
            await syncGitHubRepo(ac.signal);
          } else if (channelKey === 'gdrive:default' && linkConfig.googleAccessToken) {
            await syncGoogleDrive(ac.signal);
          } else if (channelKey.startsWith('tdlib:') && isNativeAndroid() && tdAuth.step === 'Ready') {
            const cid = Number(channelKey.replace('tdlib:', '')) || 0;
            const hist = await tdGetChatHistory(cid, 250);
            if (!ac.signal.aborted) {
              const mapped: NxItem[] = hist.items.map((h) => ({
                id: `tdlib:${cid}:${h.messageId}:${h.fileId || 0}`,
                isFolder: false,
                source: 'tdlib',
                name: h.name,
                folder: h.folder || '',
                sizeBytes: h.sizeBytes,
                mime: h.mime || inferMimeFromName(h.name),
                dateText: formatDateTime(h.dateMs || Date.now()),
                createdAtMs: h.dateMs || Date.now(),
                takenAtMs: h.dateMs || Date.now(),
                modifiedAtMs: h.dateMs || Date.now(),
                backedUpAtMs: h.dateMs || Date.now(),
                sha256: h.sha256 || '',
                cloudId: h.messageId,
                localPath: h.localPath || null,
                fileCount: 0,
                remoteId: String(h.messageId),
                remoteSha: (h.sha256 || '').slice(0, 16),
                remoteExtra: '',
                channelId: cid,
                channelKey: `tdlib:${cid}`,
                tdFileId: h.fileId,
                tdMessageId: h.messageId,
                width: h.width || undefined,
                height: h.height || undefined,
                durationSec: h.durationSec || undefined,
                syncStatus: 'uploaded',
                uploadedTargets: ['tdlib'],
                presenceState: h.localPath ? 'both' : 'cloud_only',
              }));
              setItems((prev) => {
                const existing = new Map(prev.map((p) => [p.id, p]));
                const existingByMsg = new Map(
                  prev
                    .filter((p) => p.source === 'tdlib' && (p.channelId ?? 0) === cid && p.tdMessageId)
                    .map((p) => [`${p.tdMessageId}:${p.tdFileId || 0}`, p])
                );
                const merged = mapped.map((m) => {
                  const old =
                    existing.get(m.id) ??
                    existingByMsg.get(`${m.tdMessageId}:${m.tdFileId || 0}`);
                  const keepOldStatus =
                    old &&
                    old.mediaStatus &&
                    old.mediaStatus !== 'thumb_error' &&
                    !(
                      old.mediaStatus === 'non_media' &&
                      (!old.detectedSignature ||
                        old.detectedSignature.startsWith('Metadata Remote') ||
                        old.detectedSignature.includes('Tanpa track video valid'))
                    );
                  return keepOldStatus
                    ? {
                        ...m,
                        mediaStatus: old.mediaStatus,
                        detectedMime: old.detectedMime,
                        detectedSignature: old.detectedSignature,
                      }
                    : m;
                });
                const keepOther = prev.filter(
                  (p) => !(p.source === 'tdlib' && (p.channelId ?? 0) === cid && p.tdMessageId)
                );
                return [...merged, ...keepOther];
              });
              addLog('OK', `TDLib history synced ${mapped.length} item(s) for chat ${cid}`);
            }
          } else {
            await new Promise((r) => setTimeout(r, 120));
          }
          if (!ac.signal.aborted) {
            setChannelIndexes((prev) => {
              const cur = prev[channelKey];
              if (!cur) return prev;
              const updated = { ...cur, lastSyncedAt: Date.now() };
              void saveChannelIndex(updated).catch(() => undefined);
              return { ...prev, [channelKey]: updated };
            });
          }
        } catch (err) {
          if (!ac.signal.aborted) {
            addLog('WARN', `Delta sync (${channelKey}): ${err instanceof Error ? err.message : String(err)}`);
          }
        } finally {
          if (!ac.signal.aborted) {
            setChannelSyncingKey((prev) => (prev === channelKey ? null : prev));
          }
        }
      };
      void runDelta();
    },
    [
      channels,
      items,
      channelIndexes,
      linkConfig.githubRepo,
      linkConfig.googleAccessToken,
      tdAuth.step,
      syncGitHubRepo,
      syncGoogleDrive,
      addLog,
      settings.autoAbortOnSwitch,
    ]
  );

  const rebuildSingleChannelIndex = useCallback(
    async (channelKey: string) => {
      await runGuarded(`rebuild:${channelKey}`, async () => {
        setChannelSyncingKey(channelKey);
        try {
          const targetItems = items.filter((i) => deriveChannelKey(i) === channelKey);
          for (const item of targetItems) {
            const meta = await validateAndCacheMedia(item);
            updateItemMediaMeta(item.id, {
              mediaStatus: meta.mediaStatus,
              detectedMime: meta.detectedMime,
              detectedSignature: meta.detectedSignature,
              durationSec: meta.durationSec,
              width: meta.width,
              height: meta.height,
            });
          }
          addLog('OK', `Rebuilt isolated index [${channelKey}] (${targetItems.length} items).`);
          showToast(`Indeks ${channelKey} diperbarui (${targetItems.length} berkas).`);
        } finally {
          setChannelSyncingKey(null);
        }
      });
    },
    [runGuarded, items, updateItemMediaMeta, addLog, showToast]
  );

  const clearSingleChannelIndex = useCallback(
    async (channelKey: string) => {
      await runGuarded(`clear:${channelKey}`, async () => {
        const toRemove = items.filter((i) => deriveChannelKey(i) === channelKey);
        for (const f of toRemove) {
          await deleteBlob(f.id).catch(() => undefined);
        }
        await deleteChannelIndex(channelKey).catch(() => undefined);
        setItems((prev) => prev.filter((i) => deriveChannelKey(i) !== channelKey));
        addLog('WARN', `Cleared isolated index [${channelKey}].`);
        showToast(`Cache indeks ${channelKey} dibersihkan.`);
      });
    },
    [runGuarded, items, addLog, showToast]
  );

  const refreshCatalog = useCallback(async () => {
    await runGuarded('refresh_catalog', async () => {
      setLoading(true);
      try {
        if (linkConfig.githubConnected && linkConfig.githubRepo) {
          await syncGitHubRepo();
        } else if (linkConfig.googleAccessToken.trim()) {
          await syncGoogleDrive();
        } else if (backendConfig.baseUrl.trim() && backendConfig.apiKey.trim()) {
          await syncBackendFiles();
        } else {
          await new Promise((r) => setTimeout(r, 220));
          addLog('INFO', `Delta sync selesai (${items.length} item terindeks).`);
          showToast('Sinkronisasi delta selesai.');
        }
      } finally {
        setLoading(false);
      }
    });
  }, [
    runGuarded,
    linkConfig.githubConnected,
    linkConfig.githubRepo,
    linkConfig.googleAccessToken,
    syncGitHubRepo,
    syncGoogleDrive,
    backendConfig.baseUrl,
    backendConfig.apiKey,
    syncBackendFiles,
    items.length,
    addLog,
    showToast,
  ]);

  const performRealCloudUpload = useCallback(
    async (params: {
      targetSrc: NxSource;
      fileName: string;
      mime: string;
      folder: string;
      blob?: Blob | null;
      contentUri?: string;
      sha256?: string;
      sizeBytes: number;
      chatId?: number;
      transferId: string;
    }): Promise<{
      cloudId: number;
      remoteId: string;
      remoteSha: string;
      remoteExtra: string;
      sha256: string;
      locationName: string;
      tdFileId?: number;
      tdMessageId?: number;
    }> => {
      const {
        targetSrc,
        fileName,
        mime,
        folder,
        blob,
        contentUri,
        sha256 = '',
        sizeBytes,
        chatId,
        transferId,
      } = params;

      if (targetSrc === 'tdlib') {
        const targetChatId = chatId ?? tdAuth.activeChatId;
        const locName =
          channels.find((c) => c.chatId === targetChatId)?.title ?? tdAuth.activeChatTitle;

        if (isNativeAndroid()) {
          if (tdAuth.step !== 'Ready') {
            throw new Error(
              'Akun Telegram TDLib belum login. Buka Pengaturan -> Login Telegram terlebih dahulu.'
            );
          }
          let base64Data: string | undefined;
          if (!contentUri) {
            if (!blob) throw new Error('Berkas tidak ditemukan di perangkat.');
            base64Data = await blobToBase64(blob);
          }
          const res = await tdUploadFile({
            chatId: targetChatId,
            contentUri,
            base64Data,
            fileName,
            folder,
            sha256,
            transferId,
          });
          return {
            cloudId: res.messageId,
            remoteId: String(res.messageId),
            remoteSha: (res.sha256 || sha256).slice(0, 16),
            remoteExtra: '',
            sha256: res.sha256 || sha256,
            locationName: locName,
            tdFileId: res.fileId,
            tdMessageId: res.messageId,
          };
        }

        // Browser fallback: real Telegram Bot API sendDocument when botToken & channel ID configured
        if (tgConfig.botToken.trim() && targetChatId !== 0 && blob) {
          const fd = new FormData();
          fd.append('chat_id', String(targetChatId));
          fd.append('document', blob, fileName);
          fd.append('caption', `NEXORA CLOUD\nFolder: ${folder || '/'}\nFile: ${fileName}`);
          const resp = await fetch(
            `https://api.telegram.org/bot${tgConfig.botToken.trim()}/sendDocument`,
            { method: 'POST', body: fd }
          );
          const txt = await resp.text();
          if (!resp.ok) {
            throw new Error(`Telegram Bot upload gagal (HTTP ${resp.status}): ${txt.slice(0, 120)}`);
          }
          const parsed = JSON.parse(txt) as { result?: { message_id?: number; document?: { file_id?: string } } };
          const msgId = parsed.result?.message_id ?? Math.floor(Date.now() % 100000000);
          return {
            cloudId: msgId,
            remoteId: parsed.result?.document?.file_id ?? String(msgId),
            remoteSha: sha256.slice(0, 16),
            remoteExtra: '',
            sha256,
            locationName: locName,
            tdMessageId: msgId,
          };
        }

        throw new Error(
          'TDLib MTProto berjalan native di APK Android, atau isi Bot Token + Channel Chat ID (-100...) untuk unggahan web.'
        );
      }

      if (targetSrc === 'gdrive') {
        const token = linkConfig.googleAccessToken.trim();
        if (!token) {
          throw new Error('Google Access Token belum diisi di Pengaturan -> Google Drive.');
        }
        const bytes = !contentUri && blob ? new Uint8Array(await blob.arrayBuffer()) : undefined;
        const uploaded = await uploadGoogleDriveFile({
          accessToken: token,
          fileName,
          mime,
          folder,
          bytes,
          contentUri,
          sizeBytes,
        });
        return {
          cloudId: 0,
          remoteId: uploaded.id,
          remoteSha: sha256.slice(0, 16),
          remoteExtra: '',
          sha256,
          locationName: 'Google Drive',
        };
      }

      if (targetSrc === 'gphotos') {
        const token = linkConfig.googleAccessToken.trim();
        if (!token) {
          throw new Error('Google Access Token belum diisi di Pengaturan -> Google Photos.');
        }
        const bytes = !contentUri && blob ? new Uint8Array(await blob.arrayBuffer()) : undefined;
        const uploaded = await uploadGooglePhotosFile({
          accessToken: token,
          fileName,
          mime,
          bytes,
          contentUri,
        });
        return {
          cloudId: 0,
          remoteId: uploaded.id,
          remoteSha: sha256.slice(0, 16),
          remoteExtra: uploaded.baseUrl,
          sha256,
          locationName: 'Google Photos',
        };
      }

      if (targetSrc === 'github') {
        const repo = linkConfig.githubRepo.trim();
        const token = linkConfig.githubToken.trim();
        const branch = linkConfig.githubBranch.trim() || 'main';
        if (!repo.includes('/') || !token) {
          throw new Error('Repository GitHub (owner/repo) dan Token PAT wajib diisi di Pengaturan.');
        }
        const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
        const repoPath = `${cleanFolder || 'Nexora'}/${fileName}`;
        const bytes = !contentUri && blob ? new Uint8Array(await blob.arrayBuffer()) : undefined;
        const uploaded = await putGitHubFile({
          repo,
          branch,
          token,
          path: repoPath,
          bytes,
          contentUri,
          message: `Nexora Cloud: upload ${fileName}`,
          apiBase: linkConfig.githubApiBase,
        });
        return {
          cloudId: 0,
          remoteId: repoPath,
          remoteSha: uploaded.sha,
          remoteExtra: `https://raw.githubusercontent.com/${repo}/${branch}/${repoPath}`,
          sha256,
          locationName: repo,
        };
      }

      throw new Error(`Destinasi ${sourceLabel(targetSrc)} belum mendukung unggahan langsung.`);
    },
    [tdAuth, channels, tgConfig.botToken, linkConfig]
  );

  // Background & Foreground transfer coordination (Android Foreground Service + Web PWA Sync)
  const transferCancelledRef = useRef(false);
  const activeFgTransferCountRef = useRef(0);
  const lastFgNotifyAtRef = useRef(0);
  const fgTransferMetaRef = useRef<{
    mode: 'backup' | 'upload' | 'download';
    title: string;
    subtitle: string;
  }>({ mode: 'upload', title: 'Nexora Cloud', subtitle: 'Menyiapkan transfer...' });

  const beginForegroundTransfer = useCallback(
    (mode: 'backup' | 'upload' | 'download', title: string, subtitle: string) => {
      if (activeFgTransferCountRef.current === 0) {
        transferCancelledRef.current = false;
      }
      activeFgTransferCountRef.current += 1;
      fgTransferMetaRef.current = { mode, title, subtitle };
      if (isNativeAndroid()) {
        if (activeFgTransferCountRef.current === 1) {
          void deviceRequestNotifPermission().catch(() => undefined);
        }
        void deviceStartTransferService({
          mode,
          title,
          subtitle,
          progress: 0,
          indeterminate: true,
        }).catch(() => undefined);
      } else {
        void requestWebNotificationPermission().catch(() => undefined);
      }
    },
    []
  );

  const progressForegroundTransfer = useCallback(
    (
      mode: 'backup' | 'upload' | 'download',
      title: string,
      subtitle: string,
      progressPct?: number,
      indeterminate = false,
      force = false
    ) => {
      fgTransferMetaRef.current = { mode, title, subtitle };
      if (!isNativeAndroid()) return;
      const now = Date.now();
      if (!force && now - lastFgNotifyAtRef.current < 350 && (progressPct ?? 0) < 100) {
        return;
      }
      lastFgNotifyAtRef.current = now;
      void deviceUpdateTransferService({
        mode,
        title,
        subtitle,
        progress: progressPct,
        indeterminate,
      }).catch(() => undefined);
    },
    []
  );

  const endForegroundTransfer = useCallback(() => {
    activeFgTransferCountRef.current = Math.max(0, activeFgTransferCountRef.current - 1);
    if (activeFgTransferCountRef.current === 0 && isNativeAndroid()) {
      void deviceStopTransferService().catch(() => undefined);
    }
  }, []);

  const buildBgSyncJob = useCallback(
    (params: {
      id: string;
      itemId: string;
      kind: 'upload' | 'download';
      targetSource: NxSource;
      fileName: string;
      mime: string;
      folder: string;
      sizeBytes: number;
      chatId?: number;
      remoteId?: string;
      downloadUrl?: string;
    }): BgSyncTransferJob | null => {
      if (params.targetSource === 'mixed' || params.targetSource === 'lokal') return null;
      const cleanFolder = params.folder.replace(/^\/+|\/+$/g, '');
      const now = Date.now();
      return {
        id: params.id,
        itemId: params.itemId,
        kind: params.kind,
        targetSource: params.targetSource,
        fileName: params.fileName,
        mime: params.mime,
        folder: cleanFolder,
        sizeBytes: params.sizeBytes,
        accessToken: linkConfig.googleAccessToken.trim() || undefined,
        githubRepo: linkConfig.githubRepo.trim() || undefined,
        githubBranch: linkConfig.githubBranch.trim() || 'main',
        githubToken: linkConfig.githubToken.trim() || undefined,
        githubApiBase: linkConfig.githubApiBase || 'https://api.github.com',
        githubPath: `${cleanFolder || 'Nexora'}/${params.fileName}`,
        downloadUrl: params.downloadUrl,
        remoteId: params.remoteId,
        botToken: tgConfig.botToken.trim() || undefined,
        chatId: params.chatId,
        status: 'queued',
        createdAt: now,
        updatedAt: now,
      };
    },
    [
      linkConfig.googleAccessToken,
      linkConfig.githubRepo,
      linkConfig.githubBranch,
      linkConfig.githubToken,
      linkConfig.githubApiBase,
      tgConfig.botToken,
    ]
  );

  const uploadFiles = useCallback(
    async (
      files: File[],
      source: NxSource,
      folder: string,
      useArchivePattern = false
    ) => {
      if (!files.length) return;
      const maxBytes = settings.maxUploadMb * 1024 * 1024;
      let okCount = 0;
      const isCloudBatch = source !== 'lokal';
      if (isCloudBatch) {
        beginForegroundTransfer(
          'upload',
          `Mengunggah ke ${sourceLabel(source)}`,
          `0 / ${files.length} berkas`
        );
      }

      try {
        for (let idx = 0; idx < files.length; idx++) {
          if (isCloudBatch && transferCancelledRef.current) {
            addLog('WARN', 'Batch upload stopped by user from background notification.');
            break;
          }
          const file = files[idx];
          if (file.size > maxBytes) {
            showToast(`${file.name} melebihi batas unggah ${settings.maxUploadMb} MB.`);
            addLog('WARN', `Upload rejected (size limit): ${file.name}`);
            continue;
          }
          const transferId = generateId('tx');
          const now = Date.now();
          const takenAtMs = file.lastModified && file.lastModified > 0 ? file.lastModified : now;
          const resolvedFolder =
            useArchivePattern && !folder
              ? buildArchiveFolder(settings.archivePattern, now)
              : folder.replace(/^\/+|\/+$/g, '');

          const newTx: TransferRecord = {
            id: transferId,
            direction: 'upload',
            fileName: file.name,
            source,
            target: resolvedFolder || 'Root',
            sizeBytes: file.size,
            transferredBytes: 0,
            status: 'Berjalan',
            createdAt: now,
            updatedAt: now,
          };
          setTransfers((prev) => [newTx, ...prev]);

          const sha256 = await runSha256OffThread(file);
          const itemId = `${source}:${generateId('f')}`;
          await putBlob(itemId, file);

          const mime = file.type || inferMimeFromName(file.name);
          const chId = source === 'tdlib' ? tdAuth.activeChatId : undefined;
          const channelKey = deriveChannelKey({ source, channelId: chId });
          const isCloud = source !== 'lokal';

          const draftItem: NxItem = {
            id: itemId,
            isFolder: false,
            source,
            name: file.name,
            folder: source === 'lokal' ? '' : resolvedFolder,
            sizeBytes: file.size,
            mime,
            dateText: formatDateTime(takenAtMs),
            createdAtMs: now,
            takenAtMs,
            modifiedAtMs: file.lastModified || now,
            backedUpAtMs: null,
            sha256,
            cloudId: 0,
            localPath: `berkas/${file.name}`,
            fileCount: 0,
            remoteId: '',
            remoteSha: sha256.slice(0, 16),
            remoteExtra: '',
            channelId: chId,
            channelKey,
            mediaStatus: 'pending',
            syncStatus: isCloud ? 'uploading' : 'idle',
            uploadProgress: isCloud ? 12 : undefined,
            activeUploadTarget: isCloud ? sourceLabel(source) : undefined,
            presenceState: 'local_only',
          };

          const meta = await validateAndCacheMedia(draftItem, file);
          const baseItem: NxItem = {
            ...draftItem,
            mediaStatus: meta.mediaStatus,
            detectedMime: meta.detectedMime,
            detectedSignature: meta.detectedSignature,
            durationSec: meta.durationSec,
            width: meta.width,
            height: meta.height,
          };

          setItems((prev) => [baseItem, ...prev]);
          setCachedList((prev) => [...prev, itemId]);

          if (isCloud) {
            progressForegroundTransfer(
              'upload',
              `Mengunggah ke ${sourceLabel(source)} (${idx + 1}/${files.length})`,
              file.name,
              Math.round((idx / Math.max(1, files.length)) * 100),
              false,
              true
            );
          }

          let queuedForWebBg = false;
          try {
            if (isCloud) {
              if (!isNativeAndroid()) {
                const bgJob = buildBgSyncJob({
                  id: transferId,
                  itemId,
                  kind: 'upload',
                  targetSource: source,
                  fileName: file.name,
                  mime,
                  folder: resolvedFolder,
                  sizeBytes: file.size,
                  chatId: chId,
                });
                if (bgJob) {
                  await queueWebBackgroundTransfer(bgJob).catch(() => undefined);
                  queuedForWebBg = true;
                }
              }

              const remote = await performRealCloudUpload({
                targetSrc: source,
                fileName: file.name,
                mime,
                folder: resolvedFolder,
                blob: file,
                sha256,
                sizeBytes: file.size,
                chatId: chId,
                transferId,
              });
              if (queuedForWebBg) {
                void completeWebBackgroundTransfer(transferId).catch(() => undefined);
              }
              setItems((prev) =>
                prev.map((x) =>
                  x.id === itemId
                    ? {
                        ...x,
                        cloudId: remote.cloudId,
                        remoteId: remote.remoteId,
                        remoteSha: remote.remoteSha,
                        remoteExtra: remote.remoteExtra,
                        tdFileId: remote.tdFileId,
                        tdMessageId: remote.tdMessageId,
                        backedUpAtMs: Date.now(),
                        syncStatus: 'uploaded',
                        uploadProgress: 100,
                        activeUploadTarget: undefined,
                        uploadedTargets: [source],
                        uploadedLocations: [remote.locationName],
                        presenceState: 'both',
                      }
                    : x
                )
              );
            }

            setTransfers((prev) =>
              prev.map((t) =>
                t.id === transferId
                  ? {
                      ...t,
                      transferredBytes: file.size,
                      status: 'Selesai',
                      updatedAt: Date.now(),
                      itemId,
                    }
                  : t
              )
            );
            recordActivity('upload', file.name, source, file.size, resolvedFolder);
            addLog('OK', `Uploaded ${file.name} -> ${sourceLabel(source)} (${meta.mediaStatus})`);
            okCount++;
          } catch (err) {
            const offlineTransient =
              typeof navigator !== 'undefined' && navigator.onLine === false;
            if (queuedForWebBg && !offlineTransient) {
              void completeWebBackgroundTransfer(transferId).catch(() => undefined);
            }
            const msg = err instanceof Error ? err.message : 'Upload gagal';
            setItems((prev) =>
              prev.map((x) =>
                x.id === itemId
                  ? {
                      ...x,
                      syncStatus: offlineTransient && queuedForWebBg ? 'uploading' : 'failed',
                      uploadProgress: offlineTransient && queuedForWebBg ? 15 : undefined,
                      activeUploadTarget: undefined,
                      failedTarget: source,
                      failedReason: msg,
                    }
                  : x
              )
            );
            setTransfers((prev) =>
              prev.map((t) =>
                t.id === transferId
                  ? {
                      ...t,
                      status: offlineTransient && queuedForWebBg ? 'Menunggu' : 'Gagal',
                      error: msg,
                      updatedAt: Date.now(),
                      itemId,
                    }
                  : t
              )
            );
            addLog('ERR', `Upload failed for ${file.name}: ${msg}`);
            showToast(
              offlineTransient && queuedForWebBg
                ? `${file.name} dijadwalkan di Background Sync hingga jaringan pulih.`
                : msg
            );
          }
        }
        if (okCount > 0) {
          showToast(`${okCount} berkas berhasil diunggah.`);
        }
      } finally {
        if (isCloudBatch) {
          endForegroundTransfer();
        }
      }
    },
    [
      settings.maxUploadMb,
      settings.archivePattern,
      tdAuth.activeChatId,
      beginForegroundTransfer,
      progressForegroundTransfer,
      endForegroundTransfer,
      buildBgSyncJob,
      performRealCloudUpload,
      recordActivity,
      addLog,
      showToast,
    ]
  );

  const createFolder = useCallback(
    (parent: string, name: string, source?: NxSource) => {
      const clean = name.trim().replace(/^\/+|\/+$/g, '');
      if (!clean) return;
      const targetSource: NxSource =
        source ??
        (filter === 'github' || filter === 'gdrive' || filter === 'gphotos' ? filter : 'tdlib');
      const path = parent ? `${parent}/${clean}` : clean;
      setEmptyFolders((prev) => {
        if (prev.some((f) => f.source === targetSource && f.path === path)) return prev;
        return [...prev, { source: targetSource, path }];
      });
      recordActivity('create', clean, targetSource, 0, path);
      addLog('OK', `Folder created: ${targetSource}:${path}`);
      showToast(`Folder "${clean}" dibuat.`);
    },
    [filter, recordActivity, addLog, showToast]
  );

  const createTextFile = useCallback(
    async (parent: string, name: string, body: string, source?: NxSource) => {
      const safe = name.trim().replace(/[\\/:*?"<>|]/g, '_');
      if (!safe) return;
      const targetSource: NxSource =
        source ??
        (filter === 'github' || filter === 'gdrive' || filter === 'lokal' ? filter : 'tdlib');
      const mime = inferMimeFromName(safe);
      const blob = new Blob([body], { type: mime });
      const file = new File([blob], safe, { type: mime });
      await uploadFiles([file], targetSource, parent, false);
    },
    [filter, uploadFiles]
  );

  const saveInlineText = useCallback(
    async (item: NxItem, text: string) => {
      const blob = new Blob([text], { type: item.mime || 'text/plain' });
      const sha256 = await computeSha256(blob);
      await putBlob(item.id, blob);
      const now = Date.now();
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id
            ? {
                ...i,
                sizeBytes: blob.size,
                sha256,
                dateText: formatDateTime(now),
                modifiedAtMs: now,
              }
            : i
        )
      );
      setViewerItem((prev) =>
        prev && prev.id === item.id
          ? { ...prev, sizeBytes: blob.size, sha256, dateText: formatDateTime(now), modifiedAtMs: now }
          : prev
      );
      addLog('OK', `Saved inline edits for ${item.name}`);
      showToast('Perubahan teks disimpan.');
    },
    [addLog, showToast]
  );

  const expandFolderItems = useCallback(
    (targets: NxItem[]): NxItem[] => {
      const out = new Map<string, NxItem>();
      for (const t of targets) {
        if (!t.isFolder) {
          out.set(t.id, t);
        } else {
          const [, fullPath] = t.id.replace('folder:', '').split('|');
          const src = t.source;
          for (const item of items) {
            if (
              item.source !== 'lokal' &&
              (src === 'mixed' || item.source === src) &&
              (item.folder === fullPath || item.folder.startsWith(`${fullPath}/`))
            ) {
              out.set(item.id, item);
            }
          }
        }
      }
      return Array.from(out.values());
    },
    [items]
  );

  const renameItem = useCallback(
    (item: NxItem, newName: string) => {
      const clean = newName.trim();
      if (!clean) return;
      if (item.isFolder) {
        const oldPath = item.folder ? `${item.folder}/${item.name}` : item.name;
        const newPath = item.folder ? `${item.folder}/${clean}` : clean;
        setItems((prev) =>
          prev.map((f) => {
            if (item.source !== 'mixed' && f.source !== item.source) return f;
            if (f.folder === oldPath || f.folder.startsWith(`${oldPath}/`)) {
              return { ...f, folder: newPath + f.folder.slice(oldPath.length) };
            }
            return f;
          })
        );
        setEmptyFolders((prev) =>
          prev.map((ef) => {
            if (item.source !== 'mixed' && ef.source !== item.source) return ef;
            if (ef.path === oldPath || ef.path.startsWith(`${oldPath}/`)) {
              return { ...ef, path: newPath + ef.path.slice(oldPath.length) };
            }
            return ef;
          })
        );
        recordActivity('rename', `${oldPath} → ${newPath}`, item.source, 0, newPath);
        showToast(`Folder diubah nama menjadi "${clean}".`);
      } else {
        setItems((prev) =>
          prev.map((f) =>
            f.id === item.id
              ? { ...f, name: clean, mime: inferMimeFromName(clean), modifiedAtMs: Date.now() }
              : f
          )
        );
        recordActivity('rename', `${item.name} → ${clean}`, item.source, item.sizeBytes, item.folder);
        showToast(`Nama diubah menjadi "${clean}".`);
      }
      addLog('OK', `Renamed ${item.name} to ${clean}`);
    },
    [recordActivity, addLog, showToast]
  );

  const trashItems = useCallback(
    (targets: NxItem[]) => {
      const files = expandFolderItems(targets);
      const idsToTrash = new Set(files.map((f) => f.id));
      const now = Date.now();
      const newTrash: TrashRecord[] = files.map((f) => ({
        id: generateId('tr'),
        item: f,
        deletedAt: now,
        originalSource: f.source,
        originalFolder: f.folder,
      }));
      setTrash((prev) => [...newTrash, ...prev]);
      setItems((prev) => prev.filter((i) => !idsToTrash.has(i.id)));
      for (const f of files) {
        recordActivity('delete', f.name, f.source, f.sizeBytes, f.folder);
      }
      setBatchMode(false);
      if (viewerItem && idsToTrash.has(viewerItem.id)) setViewerItem(null);
      addLog('INFO', `Moved ${files.length} item(s) to Trash.`);
      showToast(`${files.length} item dipindahkan ke Sampah.`);
    },
    [expandFolderItems, recordActivity, setBatchMode, viewerItem, addLog, showToast]
  );

  const purgeItems = useCallback(
    async (targets: NxItem[]) => {
      const files = expandFolderItems(targets);
      const idsToPurge = new Set(files.map((f) => f.id));
      if (isNativeAndroid() && tdAuth.step === 'Ready') {
        const byChat = new Map<number, number[]>();
        for (const f of files) {
          if (f.source === 'tdlib' && f.tdMessageId) {
            const cid = f.channelId ?? 0;
            byChat.set(cid, [...(byChat.get(cid) ?? []), f.tdMessageId]);
          }
        }
        for (const [cid, msgIds] of byChat.entries()) {
          await tdDeleteMessages(cid, msgIds).catch(() => undefined);
        }
      }
      for (const f of files) {
        await deleteBlob(f.id).catch(() => undefined);
      }
      setItems((prev) => prev.filter((i) => !idsToPurge.has(i.id)));
      setFavoritesList((prev) => prev.filter((id) => !idsToPurge.has(id)));
      setArchivedList((prev) => prev.filter((id) => !idsToPurge.has(id)));
      setCachedList((prev) => prev.filter((id) => !idsToPurge.has(id)));
      setBatchMode(false);
      if (viewerItem && idsToPurge.has(viewerItem.id)) setViewerItem(null);
      addLog('WARN', `Permanently purged ${files.length} item(s).`);
      showToast(`${files.length} item dihapus permanen.`);
    },
    [expandFolderItems, tdAuth.step, setBatchMode, viewerItem, addLog, showToast]
  );

  const restoreTrashItem = useCallback(
    (trashId: string) => {
      const target = trash.find((t) => t.id === trashId);
      if (!target) return;
      setItems((prev) => [target.item, ...prev]);
      setTrash((prev) => prev.filter((t) => t.id !== trashId));
      recordActivity(
        'restore',
        target.item.name,
        target.originalSource,
        target.item.sizeBytes,
        target.originalFolder
      );
      addLog('OK', `Restored ${target.item.name} from Trash.`);
      showToast(`${target.item.name} dipulihkan.`);
    },
    [trash, recordActivity, addLog, showToast]
  );

  const purgeTrashItem = useCallback(
    async (trashId: string) => {
      const target = trash.find((t) => t.id === trashId);
      if (target) {
        await deleteBlob(target.item.id).catch(() => undefined);
      }
      setTrash((prev) => prev.filter((t) => t.id !== trashId));
      showToast('Item dihapus permanen dari Sampah.');
    },
    [trash, showToast]
  );

  const emptyTrash = useCallback(async () => {
    for (const t of trash) {
      await deleteBlob(t.item.id).catch(() => undefined);
    }
    setTrash([]);
    addLog('WARN', 'Emptied Trash permanently.');
    showToast('Sampah dikosongkan permanen.');
  }, [trash, addLog, showToast]);

  const transferItems = useCallback(
    async (targets: NxItem[], dest: NxTarget, move: boolean) => {
      const files = expandFolderItems(targets);
      if (!files.length) {
        showToast('Tidak ada berkas di folder tersebut.');
        return;
      }
      const targetSource: NxSource = dest.source === 'device' ? 'lokal' : dest.source;
      const destFolder = dest.folder.replace(/^\/+|\/+$/g, '');
      const now = Date.now();

      for (const f of files) {
        if (move && f.source === targetSource && f.folder === destFolder) continue;
        const txId = generateId('tx');
        const newId = move ? f.id : `${targetSource}:${generateId('f')}`;
        const blob = await getBlob(f.id);
        if (blob && !move) {
          await putBlob(newId, blob);
        }

        const chId = targetSource === 'tdlib' ? dest.chatId : f.channelId;
        const updated: NxItem = {
          ...f,
          id: newId,
          source: targetSource,
          folder: targetSource === 'lokal' ? '' : destFolder,
          localPath: targetSource === 'lokal' ? `berkas/${f.name}` : null,
          channelId: chId,
          channelKey: deriveChannelKey({ source: targetSource, channelId: chId }),
          backedUpAtMs: targetSource !== 'lokal' ? now : f.backedUpAtMs,
        };

        if (move) {
          setItems((prev) => prev.map((i) => (i.id === f.id ? updated : i)));
        } else {
          setItems((prev) => [updated, ...prev]);
        }

        setTransfers((prev) => [
          {
            id: txId,
            direction: 'copy',
            fileName: f.name,
            source: f.source,
            target: `${targetSource}:${destFolder || 'Root'}`,
            sizeBytes: f.sizeBytes,
            transferredBytes: f.sizeBytes,
            status: 'Selesai',
            createdAt: now,
            updatedAt: Date.now(),
            itemId: newId,
          },
          ...prev,
        ]);
        recordActivity('move', f.name, targetSource, f.sizeBytes, destFolder);
      }

      setBatchMode(false);
      addLog('OK', `${move ? 'Moved' : 'Copied'} ${files.length} item(s) to ${targetSource}`);
      showToast(
        `${files.length} item ${move ? 'dipindahkan' : 'disalin'} ke ${targetSource}.`
      );
    },
    [expandFolderItems, recordActivity, setBatchMode, addLog, showToast]
  );

  const backupItemsToDestination = useCallback(
    async (
      targets: NxItem[],
      dest: { source: NxSource; chatId?: number; folder?: string; setFolderAutoBackup?: boolean }
    ) => {
      const files = expandFolderItems(targets).filter((f) => !f.isFolder);
      if (!files.length) {
        showToast('Pilih minimal satu berkas untuk dicadangkan.');
        return;
      }
      const targetSrc = dest.source === 'lokal' ? 'tdlib' : dest.source;
      const targetLabel = sourceLabel(targetSrc);
      const chId = targetSrc === 'tdlib' ? (dest.chatId ?? tdAuth.activeChatId) : undefined;
      const ids = new Set(files.map((f) => f.id));

      setItems((prev) =>
        prev.map((i) =>
          ids.has(i.id)
            ? {
                ...i,
                syncStatus: 'uploading',
                uploadProgress: 8,
                activeUploadTarget: targetLabel,
                failedTarget: undefined,
                failedReason: undefined,
              }
            : i
        )
      );

      if (dest.setFolderAutoBackup && files[0]?.localFolder) {
        setFolderAutoBackupTarget(files[0].localFolder, targetSrc, chId);
      }

      beginForegroundTransfer(
        'backup',
        `Cadangkan ke ${targetLabel}`,
        `0 / ${files.length} berkas`
      );

      let successCount = 0;
      let lastErr = '';

      try {
        for (let idx = 0; idx < files.length; idx++) {
          if (transferCancelledRef.current) {
            addLog('WARN', 'Backup batch stopped by user from background notification.');
            break;
          }
          const item = files[idx];
          const txId = generateId('bkp');
          const now = Date.now();
          setTransfers((prev) => [
            {
              id: txId,
              direction: 'upload',
              fileName: item.name,
              source: targetSrc,
              target: targetLabel,
              sizeBytes: item.sizeBytes,
              transferredBytes: 0,
              status: 'Berjalan',
              createdAt: now,
              updatedAt: now,
              itemId: item.id,
            },
            ...prev,
          ]);

          progressForegroundTransfer(
            'backup',
            `Cadangkan ke ${targetLabel} (${idx + 1}/${files.length})`,
            item.name,
            Math.round((idx / Math.max(1, files.length)) * 100),
            false,
            true
          );

          let queuedForWebBg = false;
          try {
            const blob = await getBlob(item.id).catch(() => null);
            if (!blob && !item.contentUri) {
              throw new Error('Berkas sumber tidak tersedia di perangkat.');
            }
            if (!isNativeAndroid() && blob) {
              const bgJob = buildBgSyncJob({
                id: txId,
                itemId: item.id,
                kind: 'upload',
                targetSource: targetSrc,
                fileName: item.name,
                mime: item.mime || inferMimeFromName(item.name),
                folder: dest.folder || item.localFolder || item.folder || '',
                sizeBytes: item.sizeBytes,
                chatId: chId,
              });
              if (bgJob) {
                await queueWebBackgroundTransfer(bgJob).catch(() => undefined);
                queuedForWebBg = true;
              }
            }

            const remote = await performRealCloudUpload({
              targetSrc,
              fileName: item.name,
              mime: item.mime || inferMimeFromName(item.name),
              folder: dest.folder || item.localFolder || item.folder || '',
              blob,
              contentUri: item.contentUri,
              sha256: item.sha256,
              sizeBytes: item.sizeBytes,
              chatId: chId,
              transferId: txId,
            });

            if (queuedForWebBg) {
              void completeWebBackgroundTransfer(txId).catch(() => undefined);
            }

            const doneAt = Date.now();
            const hasLocal = Boolean(item.localPath || item.contentUri) || item.source === 'lokal';
            setItems((prev) =>
              prev.map((i) => {
                if (i.id !== item.id) return i;
                const nextTargets = Array.from(new Set([...deriveUploadedTargets(i), targetSrc]));
                const nextLocs = Array.from(
                  new Set([...(i.uploadedLocations ?? []), remote.locationName])
                );
                return {
                  ...i,
                  backedUpAtMs: doneAt,
                  syncStatus: 'uploaded',
                  uploadProgress: 100,
                  activeUploadTarget: undefined,
                  failedTarget: undefined,
                  failedReason: undefined,
                  uploadedTargets: nextTargets,
                  uploadedLocations: nextLocs,
                  presenceState: hasLocal ? 'both' : 'cloud_only',
                  channelId: chId ?? i.channelId,
                  cloudId: remote.cloudId || i.cloudId,
                  remoteId: remote.remoteId || i.remoteId,
                  remoteSha: remote.remoteSha || i.remoteSha,
                  remoteExtra: remote.remoteExtra || i.remoteExtra,
                  tdFileId: remote.tdFileId ?? i.tdFileId,
                  tdMessageId: remote.tdMessageId ?? i.tdMessageId,
                };
              })
            );
            setViewerItem((prev) => {
              if (!prev || prev.id !== item.id) return prev;
              const nextTargets = Array.from(new Set([...deriveUploadedTargets(prev), targetSrc]));
              return {
                ...prev,
                backedUpAtMs: doneAt,
                syncStatus: 'uploaded',
                uploadProgress: 100,
                uploadedTargets: nextTargets,
                presenceState: hasLocal ? 'both' : 'cloud_only',
                tdFileId: remote.tdFileId ?? prev.tdFileId,
                tdMessageId: remote.tdMessageId ?? prev.tdMessageId,
              };
            });
            setTransfers((prev) =>
              prev.map((t) =>
                t.id === txId
                  ? { ...t, transferredBytes: item.sizeBytes, status: 'Selesai', updatedAt: doneAt }
                  : t
              )
            );
            recordActivity(
              'backup',
              item.name,
              targetSrc,
              item.sizeBytes,
              dest.folder || remote.locationName
            );
            addLog('OK', `Backed up ${item.name} -> ${remote.locationName}`);
            successCount++;
          } catch (err) {
            const offlineTransient =
              typeof navigator !== 'undefined' && navigator.onLine === false;
            if (queuedForWebBg && !offlineTransient) {
              void completeWebBackgroundTransfer(txId).catch(() => undefined);
            }
            const msg = err instanceof Error ? err.message : 'Gagal mencadangkan berkas.';
            lastErr = msg;
            setItems((prev) =>
              prev.map((i) =>
                i.id === item.id
                  ? {
                      ...i,
                      syncStatus: offlineTransient && queuedForWebBg ? 'uploading' : 'failed',
                      uploadProgress: offlineTransient && queuedForWebBg ? 15 : undefined,
                      activeUploadTarget: undefined,
                      failedTarget: targetSrc,
                      failedReason: msg,
                    }
                  : i
              )
            );
            setTransfers((prev) =>
              prev.map((t) =>
                t.id === txId
                  ? {
                      ...t,
                      status: offlineTransient && queuedForWebBg ? 'Menunggu' : 'Gagal',
                      error: msg,
                      updatedAt: Date.now(),
                    }
                  : t
              )
            );
            addLog('ERR', `Backup failed for ${item.name} (${targetLabel}): ${msg}`);
          }
        }
      } finally {
        endForegroundTransfer();
      }

      setBatchMode(false);
      if (successCount > 0) {
        showToast(`${successCount} item berhasil dicadangkan ke ${targetLabel}.`);
      } else if (lastErr) {
        showToast(lastErr);
      }
    },
    [
      expandFolderItems,
      tdAuth.activeChatId,
      beginForegroundTransfer,
      progressForegroundTransfer,
      endForegroundTransfer,
      buildBgSyncJob,
      performRealCloudUpload,
      setFolderAutoBackupTarget,
      recordActivity,
      setBatchMode,
      addLog,
      showToast,
    ]
  );

  const backupItemsNow = useCallback(
    async (targets: NxItem[]) => {
      const files = expandFolderItems(targets).filter((f) => !f.isFolder);
      if (!files.length) {
        showToast('Pilih minimal satu berkas untuk dicadangkan.');
        return;
      }
      await runGuarded('backup_now', async () => {
        await backupItemsToDestination(files, {
          source: 'tdlib',
          chatId: tdAuth.activeChatId,
          folder: tdAuth.activeChatTitle,
        });
      });
    },
    [expandFolderItems, runGuarded, backupItemsToDestination, tdAuth.activeChatId, tdAuth.activeChatTitle, showToast]
  );

  const retryItemUpload = useCallback(
    async (itemId: string) => {
      const targetItem = items.find((i) => i.id === itemId);
      if (!targetItem) return;
      const retryDest = targetItem.failedTarget ?? 'tdlib';
      await backupItemsToDestination([targetItem], {
        source: retryDest,
        chatId: targetItem.channelId ?? tdAuth.activeChatId,
        folder: targetItem.folder || tdAuth.activeChatTitle,
      });
    },
    [items, backupItemsToDestination, tdAuth.activeChatId, tdAuth.activeChatTitle]
  );

  const retryAllFailedUploads = useCallback(async () => {
    const failedItems = items.filter((i) => !i.isFolder && i.syncStatus === 'failed');
    if (!failedItems.length) {
      showToast('Tidak ada unggahan gagal untuk diulang.');
      return;
    }
    for (const fi of failedItems) {
      await retryItemUpload(fi.id);
    }
  }, [items, retryItemUpload, showToast]);

  const uploadFilesToDestination = useCallback(
    async (
      files: File[],
      dest: {
        source: NxSource;
        chatId?: number;
        folder?: string;
        localFolder?: string;
        setFolderAutoBackup?: boolean;
      }
    ) => {
      if (!files.length) return;
      const localFolderName = dest.localFolder || 'Kamera';
      if (dest.setFolderAutoBackup && dest.source !== 'lokal') {
        setFolderAutoBackupTarget(localFolderName, dest.source, dest.chatId);
      }

      const maxBytes = settings.maxUploadMb * 1024 * 1024;
      let okCount = 0;
      const hasAutoRule =
        dest.source !== 'lokal' ||
        autoBackupRules.some((r) => r.folderName === localFolderName && r.enabled);
      if (hasAutoRule) {
        beginForegroundTransfer(
          'upload',
          `Unggah & Cadangkan (${sourceLabel(dest.source)})`,
          `0 / ${files.length} berkas`
        );
      }

      try {
        for (let idx = 0; idx < files.length; idx++) {
          if (hasAutoRule && transferCancelledRef.current) {
            addLog('WARN', 'Upload to destination stopped by user from notification.');
            break;
          }
          const file = files[idx];
          if (file.size > maxBytes) {
            showToast(`${file.name} melebihi batas unggah ${settings.maxUploadMb} MB.`);
            addLog('WARN', `Upload rejected (size limit): ${file.name}`);
            continue;
          }
          const transferId = generateId('tx');
          const now = Date.now();
          const resolvedFolder =
            dest.folder?.replace(/^\/+|\/+$/g, '') || buildArchiveFolder(settings.archivePattern, now);
          const destSource = dest.source;
          const chId = destSource === 'tdlib' ? (dest.chatId ?? tdAuth.activeChatId) : undefined;
          const channelKey = deriveChannelKey({ source: destSource, channelId: chId });
          const targetLabel =
            destSource === 'tdlib'
              ? channels.find((c) => c.chatId === chId)?.title ?? tdAuth.activeChatTitle
              : sourceLabel(destSource);

          setTransfers((prev) => [
            {
              id: transferId,
              direction: 'upload',
              fileName: file.name,
              source: destSource,
              target: targetLabel,
              sizeBytes: file.size,
              transferredBytes: 0,
              status: 'Berjalan',
              createdAt: now,
              updatedAt: now,
            },
            ...prev,
          ]);

          const sha256 = await runSha256OffThread(file);
          const itemId = `${destSource}:${generateId('f')}`;
          await putBlob(itemId, file);
          const mime = file.type || inferMimeFromName(file.name);

          const isCloud = destSource !== 'lokal';
          const autoRule = autoBackupRules.find((r) => r.folderName === localFolderName && r.enabled);
          const targetCloud = isCloud ? destSource : autoRule?.defaultTarget;
          const takenAtMs = file.lastModified && file.lastModified > 0 ? file.lastModified : now;

          const draftItem: NxItem = {
            id: itemId,
            isFolder: false,
            source: destSource,
            name: file.name,
            folder: destSource === 'lokal' ? localFolderName : resolvedFolder,
            localFolder: localFolderName,
            sizeBytes: file.size,
            mime,
            dateText: formatDateTime(takenAtMs),
            createdAtMs: now,
            takenAtMs,
            modifiedAtMs: file.lastModified || now,
            backedUpAtMs: null,
            sha256,
            cloudId: 0,
            localPath: `${localFolderName}/${file.name}`,
            fileCount: 0,
            remoteId: '',
            remoteSha: sha256.slice(0, 16),
            remoteExtra: '',
            channelId: chId,
            channelKey,
            mediaStatus: 'pending',
            syncStatus: targetCloud ? 'uploading' : 'idle',
            uploadProgress: targetCloud ? 10 : undefined,
            activeUploadTarget: targetCloud ? sourceLabel(targetCloud) : undefined,
            uploadedTargets: [],
            uploadedLocations: [],
            presenceState: 'local_only',
          };

          const meta = await validateAndCacheMedia(draftItem, file);
          const finalItem: NxItem = {
            ...draftItem,
            mediaStatus: meta.mediaStatus,
            detectedMime: meta.detectedMime,
            detectedSignature: meta.detectedSignature,
            durationSec: meta.durationSec,
            width: meta.width,
            height: meta.height,
          };

          setItems((prev) => [finalItem, ...prev]);
          setCachedList((prev) => [...prev, itemId]);

          if (targetCloud) {
            progressForegroundTransfer(
              'upload',
              `Mengunggah ke ${targetLabel} (${idx + 1}/${files.length})`,
              file.name,
              Math.round((idx / Math.max(1, files.length)) * 100),
              false,
              true
            );
          }

          let queuedForWebBg = false;
          try {
            if (targetCloud) {
              if (!isNativeAndroid()) {
                const bgJob = buildBgSyncJob({
                  id: transferId,
                  itemId,
                  kind: 'upload',
                  targetSource: targetCloud,
                  fileName: file.name,
                  mime,
                  folder: resolvedFolder,
                  sizeBytes: file.size,
                  chatId: chId,
                });
                if (bgJob) {
                  await queueWebBackgroundTransfer(bgJob).catch(() => undefined);
                  queuedForWebBg = true;
                }
              }

              const remote = await performRealCloudUpload({
                targetSrc: targetCloud,
                fileName: file.name,
                mime,
                folder: resolvedFolder,
                blob: file,
                sha256,
                sizeBytes: file.size,
                chatId: chId,
                transferId,
              });
              if (queuedForWebBg) {
                void completeWebBackgroundTransfer(transferId).catch(() => undefined);
              }
              setItems((prev) =>
                prev.map((x) =>
                  x.id === itemId
                    ? {
                        ...x,
                        cloudId: remote.cloudId || x.cloudId,
                        remoteId: remote.remoteId || x.remoteId,
                        remoteSha: remote.remoteSha || x.remoteSha,
                        remoteExtra: remote.remoteExtra || x.remoteExtra,
                        tdFileId: remote.tdFileId,
                        tdMessageId: remote.tdMessageId,
                        backedUpAtMs: Date.now(),
                        syncStatus: 'uploaded',
                        uploadProgress: 100,
                        activeUploadTarget: undefined,
                        uploadedTargets: Array.from(new Set([...(x.uploadedTargets ?? []), targetCloud])),
                        uploadedLocations: Array.from(
                          new Set([...(x.uploadedLocations ?? []), remote.locationName])
                        ),
                        presenceState: 'both',
                      }
                    : x
                )
              );
            }

            setTransfers((prev) =>
              prev.map((t) =>
                t.id === transferId
                  ? {
                      ...t,
                      transferredBytes: file.size,
                      status: 'Selesai',
                      updatedAt: Date.now(),
                      itemId,
                    }
                  : t
              )
            );
            recordActivity('upload', file.name, destSource, file.size, targetLabel);
            addLog('OK', `Uploaded ${file.name} -> ${targetLabel} (${meta.mediaStatus})`);
            okCount++;
          } catch (err) {
            const offlineTransient =
              typeof navigator !== 'undefined' && navigator.onLine === false;
            if (queuedForWebBg && !offlineTransient) {
              void completeWebBackgroundTransfer(transferId).catch(() => undefined);
            }
            const msg = err instanceof Error ? err.message : 'Unggahan cloud gagal.';
            setItems((prev) =>
              prev.map((x) =>
                x.id === itemId
                  ? {
                      ...x,
                      syncStatus: offlineTransient && queuedForWebBg ? 'uploading' : 'failed',
                      uploadProgress: offlineTransient && queuedForWebBg ? 15 : undefined,
                      activeUploadTarget: undefined,
                      failedTarget: targetCloud,
                      failedReason: msg,
                    }
                  : x
              )
            );
            setTransfers((prev) =>
              prev.map((t) =>
                t.id === transferId
                  ? {
                      ...t,
                      status: offlineTransient && queuedForWebBg ? 'Menunggu' : 'Gagal',
                      error: msg,
                      updatedAt: Date.now(),
                      itemId,
                    }
                  : t
              )
            );
            addLog('ERR', `Upload failed for ${file.name}: ${msg}`);
            showToast(
              offlineTransient && queuedForWebBg
                ? `${file.name} dijadwalkan di Background Sync hingga jaringan pulih.`
                : msg
            );
          }
        }
        if (okCount > 0) {
          showToast(`${okCount} berkas berhasil diunggah.`);
        }
      } finally {
        if (hasAutoRule) {
          endForegroundTransfer();
        }
      }
    },
    [
      setFolderAutoBackupTarget,
      settings.maxUploadMb,
      settings.archivePattern,
      tdAuth.activeChatId,
      tdAuth.activeChatTitle,
      channels,
      autoBackupRules,
      beginForegroundTransfer,
      progressForegroundTransfer,
      endForegroundTransfer,
      buildBgSyncJob,
      performRealCloudUpload,
      recordActivity,
      addLog,
      showToast,
    ]
  );

  const freeUpBackedUpSpace = useCallback(async () => {
    await runGuarded('free_space', async () => {
      const backed = items.filter((i) => !i.isFolder && Boolean(i.backedUpAtMs));
      let freedBytes = 0;
      let cleared = 0;
      for (const item of backed) {
        const b = await getBlob(item.id).catch(() => null);
        if (b && item.source !== 'lokal') {
          freedBytes += b.size;
          await deleteBlob(item.id).catch(() => undefined);
          cleared++;
        }
      }
      setCachedList((prev) =>
        prev.filter((id) => !backed.some((b) => b.id === id && b.source !== 'lokal'))
      );
      addLog('OK', `Freed ${freedBytes} bytes across ${cleared} backed-up items.`);
      showToast(
        cleared > 0
          ? `${cleared} cache biner dibebaskan (indeks & status cadangan tetap aman).`
          : 'Tidak ada cache lokal berlebih yang perlu dibebaskan.'
      );
    });
  }, [runGuarded, items, addLog, showToast]);

  const extractZipHere = useCallback(
    async (item: NxItem) => {
      const blob = await getBlob(item.id);
      if (!blob) {
        showToast('Konten berkas ZIP tidak ditemukan di cache lokal.');
        return;
      }
      try {
        const entries = await extractZipBlob(blob);
        if (!entries.length) {
          showToast('Arsip ZIP kosong atau tidak valid.');
          return;
        }
        const baseName = item.name.replace(/\.(zip|zip\.mp4)$/i, '');
        const now = Date.now();
        const extractedItems: NxItem[] = [];
        for (const e of entries) {
          const newId = `${item.source}:${generateId('zip')}`;
          await putBlob(newId, e.blob);
          const targetFolder = [item.folder, baseName, e.relativeFolder]
            .filter(Boolean)
            .join('/');
          const draft: NxItem = {
            id: newId,
            isFolder: false,
            source: item.source,
            name: e.name,
            folder: item.source === 'lokal' ? '' : targetFolder,
            sizeBytes: e.sizeBytes,
            mime: inferMimeFromName(e.name),
            dateText: formatDateTime(now),
            createdAtMs: now,
            takenAtMs: now,
            modifiedAtMs: now,
            backedUpAtMs: item.backedUpAtMs ?? now,
            sha256: e.sha256,
            cloudId: item.source === 'tdlib' ? Math.floor(now % 100000000) : 0,
            localPath: item.source === 'lokal' ? `berkas/${e.name}` : null,
            fileCount: 0,
            remoteId: newId,
            remoteSha: e.sha256.slice(0, 16),
            remoteExtra: '',
            channelId: item.channelId,
            channelKey: deriveChannelKey(item),
          };
          const meta = await validateAndCacheMedia(draft, e.blob);
          extractedItems.push({ ...draft, ...meta });
        }
        setItems((prev) => [...extractedItems, ...prev]);
        recordActivity(
          'create',
          `${item.name} (${entries.length} files)`,
          item.source,
          item.sizeBytes,
          item.folder
        );
        addLog('OK', `Extracted ${entries.length} file(s) from ${item.name}`);
        showToast(`${entries.length} berkas berhasil diekstrak ke folder ${baseName}.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Ekstrak ZIP gagal.';
        addLog('ERR', `ZIP extract error: ${msg}`);
        showToast(msg);
      }
    },
    [recordActivity, addLog, showToast]
  );

  const resolveItemBlob = useCallback(
    async (item: NxItem): Promise<Blob | null> => {
      const localBlob = await getBlob(item.id).catch(() => null);
      if (localBlob) return localBlob;
      if (item.contentUri && isNativeAndroid()) {
        const read = await deviceReadBytes(item.contentUri, 25 * 1024 * 1024).catch(() => null);
        if (read) {
          return base64ToBlob(read.base64Data, item.mime || 'application/octet-stream');
        }
      }
      if (item.source === 'gdrive' && item.remoteId && linkConfig.googleAccessToken.trim()) {
        const b = await downloadGoogleDriveFile(
          linkConfig.googleAccessToken.trim(),
          item.remoteId,
          item.mime
        );
        await putBlob(item.id, b).catch(() => undefined);
        return b;
      }
      if (item.source === 'github' && item.remoteExtra) {
        const b = await downloadGitHubRawFile(
          item.remoteExtra,
          linkConfig.githubToken,
          item.mime || 'application/octet-stream'
        );
        await putBlob(item.id, b).catch(() => undefined);
        return b;
      }
      return null;
    },
    [linkConfig.googleAccessToken, linkConfig.githubToken]
  );

  const downloadItem = useCallback(
    async (item: NxItem) => {
      const txId = generateId('dl');
      const now = Date.now();
      setTransfers((prev) => [
        {
          id: txId,
          direction: 'download',
          fileName: item.name,
          source: item.source,
          target: 'Perangkat (Downloads/Nexora Cloud)',
          sizeBytes: item.sizeBytes,
          transferredBytes: 0,
          status: 'Berjalan',
          createdAt: now,
          updatedAt: now,
          itemId: item.id,
        },
        ...prev,
      ]);

      beginForegroundTransfer('download', 'Mengunduh dari Nexora Cloud', item.name);
      let queuedForWebBg = false;

      try {
        if (isNativeAndroid()) {
          if (item.source === 'tdlib' && item.tdFileId) {
            const res = await tdDownloadFile({
              fileId: item.tdFileId,
              fileName: item.name,
              mimeType: item.mime,
              saveToDownloads: true,
              transferId: txId,
            });
            setTransfers((prev) =>
              prev.map((t) =>
                t.id === txId
                  ? { ...t, transferredBytes: res.sizeBytes, status: 'Selesai', updatedAt: Date.now() }
                  : t
              )
            );
            recordActivity('download', item.name, item.source, res.sizeBytes, item.folder);
            addLog('OK', `Downloaded TDLib file to ${res.downloadsUri}`);
            showToast(`Tersimpan di Downloads/Nexora Cloud/${item.name}`);
            return;
          }
          if (item.contentUri) {
            await deviceSaveToDownloads({
              fileName: item.name,
              mimeType: item.mime,
              contentUri: item.contentUri,
            });
            setTransfers((prev) =>
              prev.map((t) =>
                t.id === txId
                  ? { ...t, transferredBytes: item.sizeBytes, status: 'Selesai', updatedAt: Date.now() }
                  : t
              )
            );
            recordActivity('download', item.name, item.source, item.sizeBytes, item.folder);
            showToast(`Tersimpan di Downloads/Nexora Cloud/${item.name}`);
            return;
          }
        } else if (item.source === 'gdrive' || item.source === 'github') {
          const bgJob = buildBgSyncJob({
            id: txId,
            itemId: item.id,
            kind: 'download',
            targetSource: item.source,
            fileName: item.name,
            mime: item.mime || 'application/octet-stream',
            folder: item.folder,
            sizeBytes: item.sizeBytes,
            remoteId: item.remoteId,
            downloadUrl: item.source === 'github' ? item.remoteExtra : undefined,
          });
          if (bgJob) {
            await queueWebBackgroundTransfer(bgJob).catch(() => undefined);
            queuedForWebBg = true;
          }
        }

        const blob = await resolveItemBlob(item);
        if (!blob) {
          throw new Error('Konten berkas tidak tersedia untuk diunduh.');
        }
        if (queuedForWebBg) {
          void completeWebBackgroundTransfer(txId).catch(() => undefined);
        }
        if (isNativeAndroid()) {
          const b64 = await blobToBase64(blob);
          await deviceSaveToDownloads({
            fileName: item.name,
            mimeType: item.mime,
            base64Data: b64,
          });
          showToast(`Tersimpan di Downloads/Nexora Cloud/${item.name}`);
        } else {
          triggerBrowserDownload(blob, item.name);
          showToast(`Mengunduh ${item.name}…`);
        }
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === txId
              ? { ...t, transferredBytes: blob.size, status: 'Selesai', updatedAt: Date.now() }
              : t
          )
        );
        recordActivity('download', item.name, item.source, item.sizeBytes, item.folder);
        addLog('OK', `Downloaded ${item.name}`);
      } catch (err) {
        const offlineTransient =
          typeof navigator !== 'undefined' && navigator.onLine === false;
        if (queuedForWebBg && !offlineTransient) {
          void completeWebBackgroundTransfer(txId).catch(() => undefined);
        }
        const msg = err instanceof Error ? err.message : 'Unduhan gagal.';
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === txId
              ? {
                  ...t,
                  status: offlineTransient && queuedForWebBg ? 'Menunggu' : 'Gagal',
                  error: msg,
                  updatedAt: Date.now(),
                }
              : t
          )
        );
        addLog('ERR', `Download failed: ${item.name} (${msg})`);
        showToast(
          offlineTransient && queuedForWebBg
            ? `${item.name} menunggu jaringan untuk diunduh di Background Sync.`
            : msg
        );
      } finally {
        endForegroundTransfer();
      }
    },
    [
      beginForegroundTransfer,
      endForegroundTransfer,
      buildBgSyncJob,
      resolveItemBlob,
      recordActivity,
      addLog,
      showToast,
    ]
  );

  const downloadBatch = useCallback(
    async (targets: NxItem[]) => {
      const files = expandFolderItems(targets);
      if (!files.length) {
        showToast('Tidak ada berkas untuk diunduh.');
        return;
      }
      beginForegroundTransfer(
        'download',
        'Mengemas Unduhan Batch ZIP',
        `0 / ${files.length} berkas`
      );
      const packed: Array<{ path: string; blob: Blob }> = [];
      try {
        for (let idx = 0; idx < files.length; idx++) {
          if (transferCancelledRef.current) {
            showToast('Unduhan batch dihentikan dari notifikasi.');
            return;
          }
          const f = files[idx];
          progressForegroundTransfer(
            'download',
            `Mengunduh Batch (${idx + 1}/${files.length})`,
            f.name,
            Math.round((idx / Math.max(1, files.length)) * 100),
            false,
            true
          );
          const b = await resolveItemBlob(f);
          if (b) {
            const path = f.folder ? `${f.folder}/${f.name}` : f.name;
            packed.push({ path, blob: b });
          }
        }
        if (!packed.length) {
          showToast('Berkas tidak tersedia di cache lokal untuk dikemas ZIP.');
          return;
        }
        const zipBlob = await createZipFromBlobs(packed);
        triggerBrowserDownload(zipBlob, `nexora-batch-${Date.now()}.zip`);
        recordActivity('download', `Batch (${packed.length} files)`, 'mixed', zipBlob.size, '');
        setBatchMode(false);
        showToast(`${packed.length} berkas diunduh sebagai arsip ZIP.`);
      } finally {
        endForegroundTransfer();
      }
    },
    [
      expandFolderItems,
      beginForegroundTransfer,
      progressForegroundTransfer,
      endForegroundTransfer,
      resolveItemBlob,
      recordActivity,
      setBatchMode,
      showToast,
    ]
  );

  // Sample workspace generator demonstrating:
  // 1) Real PNG photos across second-precision timestamps
  // 2) Real decodable WebM video (if MediaRecorder supported)
  // 3) Real ZIP archive disguised as "arsip-rahasia-backup.zip.mp4" (to showcase empty thumbnail + "Non-Video / Arsip")
  // 4) Isolated per-channel storage items & cross-cloud duplicate
  const loadSampleWorkspace = useCallback(async () => {
    await runGuarded('load_samples', async () => {
      const now = Date.now();
      const todayMorning = now - 6 * 3600 * 1000 - 15 * 60 * 1000;
      const todayAfternoon = now - 2 * 3600 * 1000 - 41 * 60 * 1000;
      const yesterdayEvening = now - 28 * 3600 * 1000;
      const archivePath = buildArchiveFolder(settings.archivePattern, now);

      const [photo1, photo2, photo3, photo4, photo5, sampleVideo] = await Promise.all([
        createCanvasSamplePng('Senja Lavender', '4 Des · 08:15:20', '#5b21b6', '#a78bfa'),
        createCanvasSamplePng('Arsitektur Awan', '4 Des · 14:32:05', '#312e81', '#7c4dff'),
        createCanvasSamplePng('Panorama Malam', 'Kemarin · 20:10:45', '#1e1b4b', '#6d28d9'),
        createCanvasSamplePng('Puncak Merapi', '4 Des · 16:08:12', '#0f766e', '#5eead4'),
        createCanvasSamplePng('Studio Kopi Pagi', 'Kemarin · 09:24:30', '#7c2d12', '#f59e0b'),
        createSampleAnimatedWebM(),
      ]);

      const notesContent = `# Nexora Cloud Workspace Notes\n\nMandiri 100% tanpa server Nexora Link.\n- Archive path: ${archivePath}\n- Multi-Index per Channel & Magic-Byte Media Validation aktif.\n`;
      const disguisedZipBlob = await createZipFromBlobs([
        { path: 'rahasia/readme.txt', blob: new Blob(['Isi arsip ZIP asli yang diberi nama .mp4!'], { type: 'text/plain' }) },
        { path: 'rahasia/config.json', blob: new Blob(['{"secure":true,"engine":"nexora"}'], { type: 'application/json' }) },
      ]);

      const filesToCreate: Array<{
        name: string;
        source: NxSource;
        folder: string;
        localFolder?: string;
        channelId?: number;
        takenAtMs: number;
        backedUp: boolean;
        blob: Blob;
        claimedMime?: string;
        syncStatus?: NxItem['syncStatus'];
        failedTarget?: NxSource;
        failedReason?: string;
        uploadedTargets?: NxSource[];
        uploadedLocations?: string[];
        presenceState?: NxItem['presenceState'];
        localPath?: string | null;
      }> = [
        {
          name: 'senja-lavender-01.png',
          source: 'tdlib',
          folder: 'Galeri/Utama',
          localFolder: 'Kamera',
          channelId: 0,
          takenAtMs: todayMorning,
          backedUp: true,
          blob: photo1.blob,
          syncStatus: 'uploaded',
          uploadedTargets: ['tdlib', 'gdrive'],
          uploadedLocations: ['Saved Messages (Pribadi)', 'Google Drive'],
          presenceState: 'both',
          localPath: 'Kamera/senja-lavender-01.png',
        },
        {
          name: 'arsitektur-awan-02.png',
          source: 'tdlib',
          folder: 'Galeri/Utama',
          localFolder: 'Kamera',
          channelId: -10099887766,
          takenAtMs: todayAfternoon,
          backedUp: true,
          blob: photo2.blob,
          syncStatus: 'uploaded',
          uploadedTargets: ['tdlib'],
          uploadedLocations: ['Channel Arsip Media Utama'],
          presenceState: 'cloud_only',
          localPath: null,
        },
        {
          name: 'puncak-merapi-04.png',
          source: 'gdrive',
          folder: 'Nexora/Kamera',
          localFolder: 'Kamera',
          takenAtMs: todayAfternoon + 120000,
          backedUp: true,
          blob: photo4.blob,
          syncStatus: 'uploaded',
          uploadedTargets: ['gdrive'],
          uploadedLocations: ['Google Drive'],
          presenceState: 'both',
          localPath: 'Kamera/puncak-merapi-04.png',
        },
        {
          name: 'studio-kopi-05.png',
          source: 'gphotos',
          folder: 'Albums/Favorit',
          localFolder: 'Kamera',
          takenAtMs: yesterdayEvening + 420000,
          backedUp: false,
          blob: photo5.blob,
          syncStatus: 'failed',
          failedTarget: 'gphotos',
          failedReason: 'Sesi OAuth perlu disegarkan',
          uploadedTargets: [],
          presenceState: 'local_only',
          localPath: 'Kamera/studio-kopi-05.png',
        },
        {
          name: 'panorama-malam-03.png',
          source: 'lokal',
          folder: 'Screenshot',
          localFolder: 'Screenshot',
          takenAtMs: yesterdayEvening,
          backedUp: false,
          blob: photo3.blob,
          syncStatus: 'idle',
          uploadedTargets: [],
          presenceState: 'local_only',
          localPath: 'Screenshot/panorama-malam-03.png',
        },
        {
          name: 'arsip-project-backup.zip.mp4',
          source: 'tdlib',
          folder: 'Arsip/Penting',
          localFolder: 'Dokumen',
          channelId: 0,
          takenAtMs: now - 1800 * 1000,
          backedUp: true,
          blob: disguisedZipBlob,
          claimedMime: 'video/mp4',
          syncStatus: 'uploaded',
          uploadedTargets: ['tdlib', 'github'],
          uploadedLocations: ['Saved Messages (Pribadi)', 'GitHub Repo'],
          presenceState: 'both',
          localPath: 'Dokumen/arsip-project-backup.zip.mp4',
        },
        {
          name: 'catatan-arsip.md',
          source: 'github',
          folder: 'docs',
          localFolder: 'Dokumen',
          takenAtMs: now - 900 * 1000,
          backedUp: true,
          blob: new Blob([notesContent], { type: 'text/markdown' }),
          syncStatus: 'uploaded',
          uploadedTargets: ['github'],
          uploadedLocations: ['GitHub Repo'],
          presenceState: 'both',
          localPath: 'Dokumen/catatan-arsip.md',
        },
      ];

      if (sampleVideo) {
        filesToCreate.push({
          name: 'klip-demo-asli.webm',
          source: 'tdlib',
          folder: 'Video/Demo',
          localFolder: 'Kamera',
          channelId: -10099887766,
          takenAtMs: now - 300 * 1000,
          backedUp: true,
          blob: sampleVideo,
          claimedMime: 'video/webm',
          syncStatus: 'uploaded',
          uploadedTargets: ['tdlib'],
          uploadedLocations: ['Channel Arsip Media Utama'],
          presenceState: 'both',
          localPath: 'Kamera/klip-demo-asli.webm',
        });
      }

      const created: NxItem[] = [];
      for (const entry of filesToCreate) {
        const sha256 = await runSha256OffThread(entry.blob);
        const id = `${entry.source}:${generateId('sample')}`;
        await putBlob(id, entry.blob);
        const draft: NxItem = {
          id,
          isFolder: false,
          source: entry.source,
          name: entry.name,
          folder: entry.folder,
          localFolder: entry.localFolder ?? 'Kamera',
          sizeBytes: entry.blob.size,
          mime: entry.claimedMime || inferMimeFromName(entry.name),
          dateText: formatDateTime(entry.takenAtMs),
          createdAtMs: entry.takenAtMs,
          takenAtMs: entry.takenAtMs,
          modifiedAtMs: entry.takenAtMs,
          backedUpAtMs: entry.backedUp ? now : null,
          sha256,
          cloudId: entry.source === 'tdlib' ? Math.floor((now + created.length) % 100000000) : 0,
          localPath: entry.localPath === undefined ? `berkas/${entry.name}` : entry.localPath,
          fileCount: 0,
          remoteId: entry.presenceState !== 'local_only' ? id : '',
          remoteSha: sha256.slice(0, 16),
          remoteExtra: '',
          channelId: entry.channelId,
          channelKey: deriveChannelKey({ source: entry.source, channelId: entry.channelId }),
          syncStatus: entry.syncStatus,
          failedTarget: entry.failedTarget,
          failedReason: entry.failedReason,
          uploadedTargets: entry.uploadedTargets,
          uploadedLocations: entry.uploadedLocations,
          presenceState: entry.presenceState,
        };
        const meta = await validateAndCacheMedia(draft, entry.blob);
        created.push({
          ...draft,
          mediaStatus: meta.mediaStatus,
          detectedMime: meta.detectedMime,
          detectedSignature: meta.detectedSignature,
          durationSec: meta.durationSec,
          width: meta.width,
          height: meta.height,
        });
      }

      setItems((prev) => [...created, ...prev]);
      setCachedList((prev) => [...prev, ...created.map((c) => c.id)]);
      addLog(
        'OK',
        `Loaded ${created.length} multi-cloud sample items (Local, Telegram, Drive, Photos, GitHub & .zip.mp4).`
      );
      showToast(`${created.length} sampel galeri multi-cloud & .zip.mp4 dimuat.`);
    });
  }, [runGuarded, settings.archivePattern, addLog, showToast]);

  // Transfer queue controls
  const pauseTransfer = useCallback((id: string) => {
    setTransfers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: 'Dijeda', updatedAt: Date.now() } : t))
    );
  }, []);

  const resumeTransfer = useCallback((id: string) => {
    setTransfers((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, status: 'Selesai', transferredBytes: t.sizeBytes, updatedAt: Date.now() }
          : t
      )
    );
  }, []);

  const cancelTransfer = useCallback((id: string) => {
    setTransfers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: 'Dibatalkan', updatedAt: Date.now() } : t))
    );
  }, []);

  const retryTransfer = useCallback(
    (id: string) => {
      const tx = transfers.find((t) => t.id === id);
      if (!tx) return;
      if (tx.itemId) {
        const item = items.find((i) => i.id === tx.itemId);
        if (item && tx.direction === 'download') {
          void downloadItem(item);
          return;
        }
      }
      setTransfers((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: 'Selesai',
                transferredBytes: t.sizeBytes,
                error: undefined,
                updatedAt: Date.now(),
              }
            : t
        )
      );
      showToast(`Mengulang transfer ${tx.fileName}.`);
    },
    [transfers, items, downloadItem, showToast]
  );

  const clearCompletedTransfers = useCallback(() => {
    setTransfers((prev) =>
      prev.filter((t) => t.status === 'Menunggu' || t.status === 'Berjalan' || t.status === 'Dijeda')
    );
    showToast('Riwayat transfer selesai/gagal dibersihkan.');
  }, [showToast]);

  // Activity CSV Export with UTF-8 BOM
  const exportActivityCsv = useCallback(
    (actionFilter: string, startDate: string, endDate: string) => {
      const startMs = startDate ? new Date(`${startDate}T00:00:00`).getTime() : 0;
      const endMs = endDate ? new Date(`${endDate}T23:59:59`).getTime() : Number.MAX_SAFE_INTEGER;
      const filtered = activities.filter((a) => {
        if (actionFilter !== 'all' && a.action !== actionFilter) return false;
        if (a.createdAt < startMs || a.createdAt > endMs) return false;
        return true;
      });
      const header = 'ID,Timestamp,Action,FileName,Source,SizeBytes,ArchivePath\n';
      const rows = filtered
        .map((a) => {
          const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
          return [
            esc(a.id),
            esc(formatDateTime(a.createdAt)),
            esc(a.action),
            esc(a.fileName),
            esc(a.source),
            String(a.sizeBytes),
            esc(a.archivePath),
          ].join(',');
        })
        .join('\n');
      const bom = '\uFEFF';
      const blob = new Blob([bom + header + rows], { type: 'text/csv;charset=utf-8;' });
      triggerBrowserDownload(blob, `nexora-activity-${Date.now()}.csv`);
      showToast(`${filtered.length} baris aktivitas diekspor ke CSV.`);
    },
    [activities, showToast]
  );

  const duplicateGroups = useCallback(
    (mode: 'sha256' | 'name' | 'cross' | 'media'): DuplicateGroup[] => {
      if (mode === 'media') {
        const mediaFiles = items.filter(
          (i) =>
            i.mediaStatus === 'verified_photo' ||
            i.mediaStatus === 'verified_video' ||
            inferKind(i.mime, i.name) === 'photo'
        );
        const map = new Map<string, NxItem[]>();
        for (const f of mediaFiles) {
          const k = `${f.sizeBytes}|${f.mediaStatus || inferKind(f.mime, f.name)}`;
          map.set(k, [...(map.get(k) ?? []), f]);
        }
        return Array.from(map.entries())
          .filter(([, g]) => g.length > 1)
          .map(([k, g]) => ({ key: k, reason: 'Ukuran & tipe media identik', items: g }));
      }
      if (mode === 'sha256') {
        const map = new Map<string, NxItem[]>();
        for (const f of items) {
          if (!f.sha256) continue;
          map.set(f.sha256, [...(map.get(f.sha256) ?? []), f]);
        }
        return Array.from(map.entries())
          .filter(([, g]) => g.length > 1)
          .map(([k, g]) => ({ key: k, reason: `SHA-256: ${k.slice(0, 14)}…`, items: g }));
      }
      if (mode === 'name') {
        const map = new Map<string, NxItem[]>();
        for (const f of items) {
          const k = `${f.name.toLowerCase()}|${f.sizeBytes}`;
          map.set(k, [...(map.get(k) ?? []), f]);
        }
        return Array.from(map.entries())
          .filter(([, g]) => g.length > 1)
          .map(([k, g]) => ({ key: k, reason: `Nama & ukuran sama`, items: g }));
      }
      const map = new Map<string, NxItem[]>();
      for (const f of items) {
        const k = f.sha256 || `${f.name.toLowerCase()}|${f.sizeBytes}`;
        map.set(k, [...(map.get(k) ?? []), f]);
      }
      return Array.from(map.entries())
        .filter(([, g]) => new Set(g.map((x) => x.source)).size > 1)
        .map(([k, g]) => ({ key: k, reason: 'Tersimpan di lebih dari satu penyedia', items: g }));
    },
    [items]
  );

  // Channels
  const selectChannel = useCallback(
    (chatId: number) => {
      const ch = channels.find((c) => c.chatId === chatId);
      if (!ch) return;
      setTdAuth((prev) => ({ ...prev, activeChatId: ch.chatId, activeChatTitle: ch.title }));
      switchChannelIndex(`tdlib:${chatId}`);
      showToast(`Chat penyimpanan aktif: ${ch.title}`);
    },
    [channels, switchChannelIndex, showToast]
  );

  const syncTdChats = useCallback(async () => {
    if (!isNativeAndroid()) return;
    try {
      const res = await tdGetChats(100);
      if (res.chats.length > 0) {
        setChannels(
          res.chats.map((c) => ({
            chatId: c.chatId,
            title: c.title,
            type: c.type,
            memberCount: c.memberCount,
            canPost: c.canPost,
            forumTopics: c.forumTopics ?? [],
          }))
        );
        addLog('OK', `TDLib chats loaded: ${res.chats.length} chat/channel`);
      }
    } catch (err) {
      addLog('WARN', `TDLib getChats: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [addLog]);

  const createStorageChannel = useCallback(
    (title: string) => {
      const clean = title.trim();
      if (!clean) return;
      if (isNativeAndroid()) {
        if (tdAuth.step !== 'Ready') {
          showToast('Masuk ke Telegram TDLib terlebih dahulu untuk membuat channel asli.');
          return;
        }
        void (async () => {
          try {
            const created = await tdCreatePrivateChannel(clean);
            const newCh: TdChannelInfo = {
              chatId: created.chatId,
              title: created.title,
              type: 'channel',
              memberCount: 1,
              canPost: true,
              forumTopics: [],
            };
            setChannels((prev) => [newCh, ...prev.filter((c) => c.chatId !== newCh.chatId)]);
            setTdAuth((prev) => ({
              ...prev,
              activeChatId: newCh.chatId,
              activeChatTitle: newCh.title,
            }));
            addLog('OK', `Created real Telegram private channel: ${newCh.title} (${newCh.chatId})`);
            showToast(`Channel Telegram "${newCh.title}" dibuat & diaktifkan.`);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Gagal membuat channel Telegram.';
            addLog('ERR', msg);
            showToast(msg);
          }
        })();
        return;
      }

      const newCh: TdChannelInfo = {
        chatId: -1000000000 - Math.floor(Math.random() * 900000),
        title: clean,
        type: 'channel',
        memberCount: 1,
        canPost: true,
        forumTopics: ['Dokumen', 'Media', 'Arsip'],
      };
      setChannels((prev) => [...prev, newCh]);
      setTdAuth((prev) => ({ ...prev, activeChatId: newCh.chatId, activeChatTitle: newCh.title }));
      addLog('OK', `Created Telegram channel entry: ${clean}`);
      showToast(`Channel penyimpanan "${clean}" dibuat & diaktifkan.`);
    },
    [tdAuth.step, addLog, showToast]
  );

  const connectManualChannel = useCallback(
    (chatIdInput: string, titleInput?: string) => {
      const raw = chatIdInput.trim();
      if (!raw) return;
      if (isNativeAndroid() && tdAuth.step === 'Ready') {
        void (async () => {
          try {
            const found = await tdSearchChat(raw);
            const newCh: TdChannelInfo = {
              chatId: found.chatId,
              title: titleInput?.trim() || found.title || raw,
              type: found.type || 'channel',
              memberCount: found.memberCount || 1,
              canPost: found.canPost,
              forumTopics: found.forumTopics ?? [],
            };
            setChannels((prev) => {
              if (prev.some((c) => c.chatId === newCh.chatId)) return prev;
              return [...prev, newCh];
            });
            setTdAuth((prev) => ({
              ...prev,
              activeChatId: newCh.chatId,
              activeChatTitle: newCh.title,
            }));
            addLog('OK', `Connected TDLib chat: ${newCh.title} (${newCh.chatId})`);
            showToast(`Chat Telegram "${newCh.title}" terhubung & aktif.`);
            switchChannelIndex(`tdlib:${newCh.chatId}`);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Chat tidak ditemukan di Telegram.';
            addLog('ERR', msg);
            showToast(msg);
          }
        })();
        return;
      }

      const numeric = Number(raw);
      const chatId =
        Number.isFinite(numeric) && /^-?\d+$/.test(raw)
          ? numeric
          : -1000000000 - Math.abs(raw.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9999999);
      const title = titleInput?.trim() || (raw.startsWith('@') ? raw : `Chat ${raw}`);
      setChannels((prev) => {
        if (prev.some((c) => c.chatId === chatId)) return prev;
        return [
          ...prev,
          {
            chatId,
            title,
            type: 'channel',
            memberCount: 1,
            canPost: true,
            forumTopics: [],
          },
        ];
      });
      setTdAuth((prev) => ({ ...prev, activeChatId: chatId, activeChatTitle: title }));
      addLog('OK', `Connected storage chat target: ${title} (${chatId})`);
      showToast(`Chat penyimpanan "${title}" terhubung & aktif.`);
    },
    [tdAuth.step, switchChannelIndex, addLog, showToast]
  );

  const importForumTopics = useCallback(
    (chatId: number) => {
      const ch = channels.find((c) => c.chatId === chatId);
      if (!ch || ch.forumTopics.length === 0) {
        showToast('Channel ini tidak memiliki topik forum.');
        return;
      }
      setEmptyFolders((prev) => {
        const next = [...prev];
        for (const topic of ch.forumTopics) {
          if (!next.some((f) => f.source === 'tdlib' && f.path === topic)) {
            next.push({ source: 'tdlib', path: topic });
          }
        }
        return next;
      });
      showToast(`${ch.forumTopics.length} topik forum diimpor sebagai folder virtual.`);
    },
    [channels, showToast]
  );

  const setTgConfig = useCallback(
    (cfg: TelegramAppConfig) => {
      setTgConfigState(cfg);
      addLog('OK', 'TelegramAppConfiguration saved to encrypted device vault.');
      showToast('Konfigurasi Telegram disimpan terenkripsi.');
    },
    [addLog, showToast]
  );

  const resetTgConfig = useCallback(() => {
    setTgConfigState(DEFAULT_TG_CONFIG);
    addLog('INFO', 'TelegramAppConfiguration reset to factory defaults.');
    showToast('Konfigurasi Telegram dikembalikan ke bawaan.');
  }, [addLog, showToast]);

  const testBackendHealth = useCallback(async () => {
    const base = backendConfig.baseUrl.trim().replace(/\/+$/, '');
    if (!base) {
      showToast('URL Backend opsional belum diisi.');
      return;
    }
    try {
      const res = await fetch(`${base}/health`, {
        headers: backendConfig.apiKey ? { 'x-api-key': backendConfig.apiKey } : undefined,
      });
      const text = await res.text();
      setBackendConfig((prev) => ({
        ...prev,
        lastHealthOk: res.ok,
        lastCheckedAt: Date.now(),
        lastMessage: `HTTP ${res.status}: ${text.slice(0, 120)}`,
      }));
      addLog(res.ok ? 'OK' : 'WARN', `Backend /health HTTP ${res.status}`);
      showToast(`Backend merespons HTTP ${res.status}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network/CORS error';
      setBackendConfig((prev) => ({
        ...prev,
        lastHealthOk: false,
        lastCheckedAt: Date.now(),
        lastMessage: `Gagal: ${msg}`,
      }));
      addLog('ERR', `Backend /health failed: ${msg}`);
      showToast(`Gagal memeriksa backend: ${msg}`);
    }
  }, [backendConfig.baseUrl, backendConfig.apiKey, addLog, showToast]);

  const toggleProviderEnabled = useCallback((id: CloudProviderId) => {
    setBackendConfig((prev) => ({
      ...prev,
      enabledProviders: {
        ...prev.enabledProviders,
        [id]: !prev.enabledProviders[id],
      },
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<NxSettingsState>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetAppearanceAndBehavior = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    addLog('INFO', 'Appearance and sync behavior reset to Lavender Photos defaults.');
    showToast('Tema Lavender & preferensi dikembalikan ke bawaan.');
  }, [addLog, showToast]);

  const toggleTheme = useCallback(() => {
    setSettings((prev) => ({ ...prev, isDark: !prev.isDark }));
  }, []);

  const saveCredentialsToVault = useCallback(
    async (
      nextTg?: TelegramAppConfig,
      nextLink?: NexoraLinkConfig,
      nextBackend?: BackendConfig
    ) => {
      const mergedTg = nextTg ?? tgConfig;
      const mergedLink = nextLink ?? linkConfig;
      const mergedBackend = nextBackend ?? backendConfig;
      if (nextTg) setTgConfigState(mergedTg);
      if (nextLink) setLinkConfig(mergedLink);
      if (nextBackend) setBackendConfig(mergedBackend);

      const now = Date.now();
      const payload: EncryptedVaultSecrets = {
        tgConfig: mergedTg,
        linkConfig: mergedLink,
        backendConfig: mergedBackend,
        safePinHash: safePinHash || undefined,
        safePinSalt: safePinSalt || undefined,
        autoBackupRules,
        fabPosition: settings.fabPosition,
        startupBackupPrompt: settings.startupBackupPrompt,
        savedAt: now,
      };
      await saveEncryptedVault(VAULT_KEY, payload);
      setVaultLastSavedAt(now);
      addLog('OK', 'Credentials & backup rules saved to AES-256-GCM IndexedDB vault.');
      showToast('Kredensial & aturan berhasil disimpan ke Database Lokal (Terenkripsi).');
    },
    [
      tgConfig,
      linkConfig,
      backendConfig,
      safePinHash,
      safePinSalt,
      autoBackupRules,
      settings.fabPosition,
      settings.startupBackupPrompt,
      addLog,
      showToast,
    ]
  );

  const testServiceConnection = useCallback(
    async (
      service: 'telegram' | 'google' | 'github',
      overrides?: { tg?: TelegramAppConfig; link?: NexoraLinkConfig }
    ): Promise<{ ok: boolean; message: string }> => {
      const tg = overrides?.tg ?? tgConfig;
      const link = overrides?.link ?? linkConfig;

      if (service === 'telegram') {
        const apiIdOk = /^\d+$/.test(tg.apiId.trim()) && Number(tg.apiId.trim()) > 0;
        const apiHashOk = /^[a-fA-F0-9]{32}$/.test(tg.apiHash.trim());
        const botToken = tg.botToken.trim();
        const nativeParts: string[] = [];
        if (isNativeAndroid()) {
          try {
            const tRes = await tdTestConnection(tg.apiId.trim(), tg.apiHash.trim());
            nativeParts.push(tRes.message);
            if (!tRes.ok && !botToken) {
              addLog('ERR', tRes.message);
              return { ok: false, message: tRes.message };
            }
          } catch (err) {
            nativeParts.push(err instanceof Error ? err.message : 'TDLib native gagal');
          }
        }
        if (!botToken) {
          if (apiIdOk && apiHashOk) {
            const msg = nativeParts.length
              ? nativeParts.join(' · ')
              : `Format API ID (${tg.apiId.trim()}) & API Hash (32 hex) valid. Isi Bot Token untuk uji Bot API.`;
            addLog('OK', msg);
            return { ok: true, message: msg };
          }
          const msg = 'API ID harus angka positif & API Hash 32 karakter hex (atau isi Bot Token untuk tes API langsung).';
          addLog('WARN', msg);
          return { ok: false, message: msg };
        }
        try {
          const res = (await callTelegramBotDirect(botToken, 'getMe')) as {
            ok?: boolean;
            result?: { username?: string; first_name?: string; id?: number };
          };
          const botName = res.result?.username ? `@${res.result.username}` : res.result?.first_name || 'Bot';
          const msg = `Terhubung ke Bot ${botName} (ID: ${res.result?.id ?? '—'})${nativeParts.length ? ` · ${nativeParts.join(' ')}` : ''}`;
          addLog('OK', msg);
          return { ok: true, message: msg };
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Gagal menghubungi Telegram Bot API.';
          addLog('ERR', msg);
          return { ok: false, message: msg };
        }
      }

      if (service === 'google') {
        const clientId = link.googleClientId.trim();
        const token = link.googleAccessToken.trim();
        if (!clientId && !token) {
          return { ok: false, message: 'Masukkan Google Client ID atau Access Token terlebih dahulu.' };
        }
        if (token) {
          try {
            const info = await testGoogleDriveToken(token);
            setLinkConfig((prev) => ({ ...prev, googleConnected: true, googleEmail: info.email }));
            const msg = `Terhubung ke Google Drive: ${info.email}`;
            addLog('OK', msg);
            return { ok: true, message: msg };
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Token Google tidak valid / kedaluwarsa.';
            addLog('ERR', msg);
            return { ok: false, message: msg };
          }
        }
        const looksLikeClientId = clientId.includes('.apps.googleusercontent.com');
        const msg = looksLikeClientId
          ? `Google Client ID valid (${clientId.slice(0, 18)}…). Siap untuk alur OAuth browser.`
          : 'Client ID tersimpan (format standar: *.apps.googleusercontent.com).';
        addLog('OK', msg);
        return { ok: looksLikeClientId, message: msg };
      }

      // GitHub test
      const repo = link.githubRepo.trim();
      const token = link.githubToken.trim();
      const apiBase = (link.githubApiBase || 'https://api.github.com').replace(/\/+$/, '');
      if (!repo && !token) {
        return { ok: false, message: 'Masukkan GitHub PAT atau nama repo (username/nama-repo).' };
      }
      try {
        if (repo.includes('/')) {
          const res = await verifyGitHubRepo(repo, token, apiBase);
          setLinkConfig((prev) => ({
            ...prev,
            githubConnected: true,
            githubBranch: prev.githubBranch.trim() || res.defaultBranch,
            lastTestedAt: Date.now(),
            lastHealthMessage: res.summary,
          }));
          addLog('OK', res.summary);
          return { ok: true, message: res.summary };
        }
        const user = await verifyGitHubUser(token, apiBase);
        const msg = `PAT valid untuk akun GitHub @${user.login ?? 'user'}. Tambahkan username/nama-repo untuk sinkron berkas.`;
        setLinkConfig((prev) => ({
          ...prev,
          githubConnected: true,
          githubOwner: user.login ?? prev.githubOwner,
          lastTestedAt: Date.now(),
          lastHealthMessage: msg,
        }));
        addLog('OK', msg);
        return { ok: true, message: msg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Koneksi GitHub gagal.';
        addLog('ERR', msg);
        return { ok: false, message: msg };
      }
    },
    [tgConfig, linkConfig, addLog]
  );

  // ======================================================================
  // Real Android Native Controllers (MediaStore, Storage, TDLib, Biometric)
  // ======================================================================

  const refreshDeviceStorageStats = useCallback(async () => {
    if (!isNativeAndroid()) return;
    try {
      const stats = await deviceGetStorageStats();
      setDeviceStorageStats(stats);
    } catch {
      // ignore
    }
  }, []);

  const scanDeviceMediaNow = useCallback(
    async (requestPermission = true): Promise<number> => {
      if (!isNativeAndroid()) {
        showToast('Pemindaian MediaStore otomatis tersedia di APK Android.');
        return 0;
      }
      try {
        let granted = (await deviceCheckPerms()).granted;
        if (!granted && requestPermission) {
          granted = (await deviceRequestPerms()).granted;
        }
        if (!granted) {
          showToast('Izin akses foto & video perangkat ditolak.');
          return 0;
        }
        const res = await deviceScanMedia(400);
        const scanned: NxItem[] = res.items.map((m) => {
          const isDisguisedName = /\.(zip|rar|7z|tar|gz|apk)\.(mp4|mov|mkv|avi|jpg|png)$/i.test(
            m.name
          );
          return {
            id: `lokal:ms:${m.mediaId}`,
            isFolder: false,
            source: 'lokal',
            name: m.name,
            folder: m.bucket || 'Kamera',
            localFolder: m.bucket || 'Kamera',
            sizeBytes: m.sizeBytes,
            mime: m.mime || inferMimeFromName(m.name),
            dateText: formatDateTime(m.takenAtMs),
            createdAtMs: m.takenAtMs,
            takenAtMs: m.takenAtMs,
            modifiedAtMs: m.modifiedAtMs || m.takenAtMs,
            backedUpAtMs: null,
            sha256: '',
            cloudId: 0,
            localPath: m.localPath || `${m.bucket}/${m.name}`,
            contentUri: m.contentUri,
            fileCount: 0,
            remoteId: '',
            remoteSha: '',
            remoteExtra: '',
            channelKey: 'lokal:device',
            // Defer real classification to ≥32-byte magic bytes validator (except explicit disguised archive names)
            mediaStatus: isDisguisedName ? 'disguised_archive' : 'pending',
            detectedMime: isDisguisedName ? 'application/zip' : '',
            detectedSignature: isDisguisedName ? 'ZIP Disguised' : '',
            width: m.width || undefined,
            height: m.height || undefined,
            durationSec: m.durationSec || undefined,
            syncStatus: 'idle',
            uploadedTargets: [],
            presenceState: 'local_only',
          };
        });

        setItems((prev) => {
          const existingMap = new Map(prev.map((i) => [i.id, i]));
          const mergedScanned = scanned.map((s) => {
            const old = existingMap.get(s.id);
            if (!old) return s;
            const keepOldStatus =
              old.mediaStatus &&
              old.mediaStatus !== 'pending' &&
              old.mediaStatus !== 'thumb_error' &&
              !(
                old.mediaStatus === 'non_media' &&
                (!old.detectedSignature ||
                  old.detectedSignature.startsWith('Metadata Remote') ||
                  old.detectedSignature.includes('Tanpa track video valid'))
              );
            return {
              ...s,
              mediaStatus: keepOldStatus ? old.mediaStatus : s.mediaStatus,
              detectedMime: keepOldStatus ? old.detectedMime : s.detectedMime,
              detectedSignature: keepOldStatus ? old.detectedSignature : s.detectedSignature,
              backedUpAtMs: old.backedUpAtMs,
              syncStatus: old.syncStatus,
              uploadedTargets: old.uploadedTargets,
              uploadedLocations: old.uploadedLocations,
              presenceState: old.presenceState,
              inSafeVault: old.inSafeVault,
              channelId: old.channelId,
              tdFileId: old.tdFileId,
              tdMessageId: old.tdMessageId,
              sha256: old.sha256,
            };
          });
          const nonMediaStore = prev.filter((i) => !i.id.startsWith('lokal:ms:'));
          return [...mergedScanned, ...nonMediaStore];
        });
        addLog('OK', `Android MediaStore scanned ${scanned.length} local photo/video items.`);
        if (requestPermission) {
          showToast(`${scanned.length} foto & video perangkat dimuat.`);
        }
        return scanned.length;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memindai media perangkat.';
        addLog('ERR', msg);
        if (requestPermission) showToast(msg);
        return 0;
      }
    },
    [addLog, showToast]
  );

  const startNativeTdlib = useCallback(async () => {
    if (!isNativeAndroid()) {
      showToast('TDLib MTProto native berjalan di APK Android.');
      return;
    }
    try {
      const status = await tdStart({
        apiId: tgConfig.apiId,
        apiHash: tgConfig.apiHash,
        useTestDc: tgConfig.useTestDc,
        proxyType: tgConfig.proxyType,
        proxyHost: tgConfig.proxyHost,
        proxyPort: tgConfig.proxyPort,
        proxySecret: tgConfig.proxySecret,
        proxyUser: tgConfig.proxyUser,
        proxyPass: tgConfig.proxyPass,
      });
      setTdAuth((prev) => ({
        ...prev,
        step: (status.step as TdAuthSession['step']) || prev.step,
        displayName: status.displayName || prev.displayName,
        username: status.username || prev.username,
        phone: status.phone || prev.phone,
        qrLink: status.qrLink || prev.qrLink,
        passwordHint: status.passwordHint || prev.passwordHint,
        error: status.error || '',
        nativeLinked: status.linked,
      }));
      addLog('OK', `TDLib native started (${status.step}, linked=${status.linked})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memulai TDLib.';
      addLog('ERR', msg);
      showToast(msg);
    }
  }, [tgConfig, addLog, showToast]);

  const submitTdPhone = useCallback(
    async (phone: string) => {
      if (!isNativeAndroid()) {
        setTdAuth((prev) => ({ ...prev, step: 'WaitCode', phone }));
        return;
      }
      await tdStart({
        apiId: tgConfig.apiId,
        apiHash: tgConfig.apiHash,
        useTestDc: tgConfig.useTestDc,
        proxyType: tgConfig.proxyType,
        proxyHost: tgConfig.proxyHost,
        proxyPort: tgConfig.proxyPort,
        proxySecret: tgConfig.proxySecret,
        proxyUser: tgConfig.proxyUser,
        proxyPass: tgConfig.proxyPass,
      }).catch(() => undefined);
      const status = await tdSubmitPhone(phone);
      setTdAuth((prev) => ({
        ...prev,
        step: (status.step as TdAuthSession['step']) || 'WaitCode',
        phone: status.phone || phone,
      }));
      addLog('INFO', `TDLib OTP requested for ${phone}`);
    },
    [tgConfig, addLog]
  );

  const submitTdCode = useCallback(
    async (code: string) => {
      if (!isNativeAndroid()) {
        setTdAuth((prev) => ({ ...prev, step: 'Ready', displayName: prev.displayName || 'Telegram Web' }));
        return;
      }
      const status = await tdSubmitCode(code);
      setTdAuth((prev) => ({
        ...prev,
        step: (status.step as TdAuthSession['step']) || prev.step,
        displayName: status.displayName || prev.displayName,
        username: status.username || prev.username,
        passwordHint: status.passwordHint || prev.passwordHint,
      }));
      if (status.step === 'Ready') await syncTdChats();
    },
    [syncTdChats]
  );

  const submitTdPassword = useCallback(
    async (password: string) => {
      if (!isNativeAndroid()) {
        setTdAuth((prev) => ({ ...prev, step: 'Ready' }));
        return;
      }
      const status = await tdSubmitPassword(password);
      setTdAuth((prev) => ({
        ...prev,
        step: (status.step as TdAuthSession['step']) || prev.step,
        displayName: status.displayName || prev.displayName,
        username: status.username || prev.username,
      }));
      if (status.step === 'Ready') await syncTdChats();
    },
    [syncTdChats]
  );

  const requestTdQr = useCallback(async () => {
    if (!isNativeAndroid()) {
      showToast('Login QR MTProto native tersedia di APK Android.');
      return;
    }
    await tdStart({
      apiId: tgConfig.apiId,
      apiHash: tgConfig.apiHash,
      useTestDc: tgConfig.useTestDc,
      proxyType: tgConfig.proxyType,
      proxyHost: tgConfig.proxyHost,
      proxyPort: tgConfig.proxyPort,
      proxySecret: tgConfig.proxySecret,
      proxyUser: tgConfig.proxyUser,
      proxyPass: tgConfig.proxyPass,
    }).catch(() => undefined);
    const status = await tdRequestQr();
    setTdAuth((prev) => ({
      ...prev,
      step: (status.step as TdAuthSession['step']) || 'WaitQr',
      qrLink: status.qrLink || prev.qrLink,
    }));
  }, [tgConfig, showToast]);

  const registerTdUser = useCallback(
    async (firstName: string, lastName = '') => {
      if (!isNativeAndroid()) {
        setTdAuth((prev) => ({
          ...prev,
          step: 'Ready',
          displayName: `${firstName} ${lastName}`.trim(),
        }));
        return;
      }
      const status = await tdRegisterUser(firstName, lastName);
      setTdAuth((prev) => ({
        ...prev,
        step: (status.step as TdAuthSession['step']) || 'Ready',
        displayName: status.displayName || `${firstName} ${lastName}`.trim(),
      }));
      if (status.step === 'Ready') await syncTdChats();
    },
    [syncTdChats]
  );

  const syncTdChannelHistory = useCallback(
    async (chatId: number, signal?: AbortSignal) => {
      if (!isNativeAndroid() || tdAuth.step !== 'Ready') return;
      const hist = await tdGetChatHistory(chatId, 250);
      if (signal?.aborted) return;
      const mapped: NxItem[] = hist.items.map((h) => ({
        id: `tdlib:${chatId}:${h.messageId}:${h.fileId || 0}`,
        isFolder: false,
        source: 'tdlib',
        name: h.name,
        folder: h.folder || '',
        sizeBytes: h.sizeBytes,
        mime: h.mime || inferMimeFromName(h.name),
        dateText: formatDateTime(h.dateMs || Date.now()),
        createdAtMs: h.dateMs || Date.now(),
        takenAtMs: h.dateMs || Date.now(),
        modifiedAtMs: h.dateMs || Date.now(),
        backedUpAtMs: h.dateMs || Date.now(),
        sha256: h.sha256 || '',
        cloudId: h.messageId,
        localPath: h.localPath || null,
        fileCount: 0,
        remoteId: String(h.messageId),
        remoteSha: (h.sha256 || '').slice(0, 16),
        remoteExtra: '',
        channelId: chatId,
        channelKey: `tdlib:${chatId}`,
        tdFileId: h.fileId,
        tdMessageId: h.messageId,
        width: h.width || undefined,
        height: h.height || undefined,
        durationSec: h.durationSec || undefined,
        syncStatus: 'uploaded',
        uploadedTargets: ['tdlib'],
        presenceState: h.localPath ? 'both' : 'cloud_only',
      }));
      setItems((prev) => {
        const existingByMsg = new Map(
          prev
            .filter((p) => p.source === 'tdlib' && (p.channelId ?? 0) === chatId && p.tdMessageId)
            .map((p) => [`${p.tdMessageId}:${p.tdFileId || 0}`, p])
        );
        const merged = mapped.map((m) => {
          const old = existingByMsg.get(`${m.tdMessageId}:${m.tdFileId || 0}`);
          const keepOldStatus =
            old &&
            old.mediaStatus &&
            old.mediaStatus !== 'thumb_error' &&
            !(
              old.mediaStatus === 'non_media' &&
              (!old.detectedSignature ||
                old.detectedSignature.startsWith('Metadata Remote') ||
                old.detectedSignature.includes('Tanpa track video valid'))
            );
          return keepOldStatus
            ? {
                ...m,
                mediaStatus: old.mediaStatus,
                detectedMime: old.detectedMime,
                detectedSignature: old.detectedSignature,
              }
            : m;
        });
        const keep = prev.filter((p) => !(p.source === 'tdlib' && (p.channelId ?? 0) === chatId && p.tdMessageId));
        return [...merged, ...keep];
      });
    },
    [tdAuth.step]
  );

  const logoutTdlib = useCallback(async () => {
    if (isNativeAndroid()) {
      await tdLogout().catch(() => undefined);
    }
    setTdAuth(DEFAULT_TD_AUTH);
    showToast('Keluar dari sesi Telegram.');
  }, [showToast]);

  const resetTdlibSession = useCallback(async () => {
    if (isNativeAndroid()) {
      await tdResetSession().catch(() => undefined);
    }
    setTdAuth(DEFAULT_TD_AUTH);
    showToast('Database sesi TDLib lokal dibersihkan.');
  }, [showToast]);

  const unlockSafeWithBiometric = useCallback(async (): Promise<boolean> => {
    if (!isNativeAndroid()) return false;
    const res = await deviceAuthenticateBiometric(
      'Buka Folder Aman',
      'Gunakan sidik jari atau biometrik perangkat untuk membuka brankas'
    );
    if (res.authenticated) {
      setIsSafeUnlocked(true);
      addLog('INFO', 'Safe Vault unlocked via Android BiometricPrompt.');
      showToast('Folder Aman dibuka dengan biometrik.');
      return true;
    }
    return false;
  }, [addLog, showToast]);

  // Native Android listeners (TDLib Auth + Real Progress + Foreground Service Cancel + MediaStore scan)
  useEffect(() => {
    if (!vaultHydrated || !isNativeAndroid()) return;
    let alive = true;
    let authHandle: { remove: () => Promise<void> } | null = null;
    let progHandle: { remove: () => Promise<void> } | null = null;
    let cancelHandle: { remove: () => Promise<void> } | null = null;

    const boot = async () => {
      authHandle = await onTdAuthUpdate((status) => {
        if (!alive) return;
        setTdAuth((prev) => ({
          ...prev,
          step: (status.step as TdAuthSession['step']) || prev.step,
          displayName: status.displayName || prev.displayName,
          username: status.username || prev.username,
          phone: status.phone || prev.phone,
          qrLink: status.qrLink ?? prev.qrLink,
          passwordHint: status.passwordHint ?? prev.passwordHint,
          error: status.error || '',
          nativeLinked: status.linked,
        }));
        if (status.step === 'Ready') {
          void syncTdChats();
        }
      }).catch(() => null);

      progHandle = await onTdTransferProgress((p) => {
        if (!alive) return;
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === p.transferId
              ? { ...t, transferredBytes: p.bytesDone, sizeBytes: p.bytesTotal || t.sizeBytes }
              : t
          )
        );
        setItems((prev) =>
          prev.map((it) =>
            it.syncStatus === 'uploading' && (it.tdFileId === p.fileId || p.transferId.includes(it.id))
              ? { ...it, uploadProgress: Math.max(5, Math.min(99, p.progressPct)) }
              : it
          )
        );
        if (activeFgTransferCountRef.current > 0) {
          progressForegroundTransfer(
            fgTransferMetaRef.current.mode,
            fgTransferMetaRef.current.title,
            fgTransferMetaRef.current.subtitle,
            Math.max(1, Math.min(99, Math.round(p.progressPct))),
            false
          );
        }
      }).catch(() => null);

      cancelHandle = await onDeviceTransferCancelled(() => {
        if (!alive) return;
        transferCancelledRef.current = true;
        addLog('WARN', 'Background transfer stopped from notification action.');
        showToast('Transfer latar belakang dihentikan dari notifikasi.');
      }).catch(() => null);

      if (!nativeBootstrappedRef.current) {
        nativeBootstrappedRef.current = true;
        void refreshDeviceStorageStats();
        void scanDeviceMediaNow(true);
        if (tgConfig.apiId.trim() && tgConfig.apiHash.trim().length === 32) {
          const st = await tdGetStatus().catch(() => null);
          if (!st || st.step === 'LoggedOut') {
            void startNativeTdlib();
          } else if (st.step === 'Ready') {
            void syncTdChats();
          }
        }
      }
    };

    void boot();
    return () => {
      alive = false;
      void authHandle?.remove();
      void progHandle?.remove();
      void cancelHandle?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vaultHydrated]);

  // Web PWA Service Worker registration & Background Sync completion listener
  useEffect(() => {
    if (!vaultHydrated || isNativeAndroid()) return;
    const dispose = initWebPwaSync((msg: SwBgSyncMessage) => {
      const doneAt = Date.now();
      if (msg.status === 'completed') {
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === msg.jobId
              ? { ...t, transferredBytes: t.sizeBytes, status: 'Selesai', updatedAt: doneAt }
              : t
          )
        );
        if (msg.kind === 'upload') {
          setItems((prev) =>
            prev.map((it) => {
              if (it.id !== msg.itemId) return it;
              const nextTargets = Array.from(
                new Set([...deriveUploadedTargets(it), msg.targetSource])
              );
              return {
                ...it,
                backedUpAtMs: doneAt,
                syncStatus: 'uploaded',
                uploadProgress: 100,
                activeUploadTarget: undefined,
                failedTarget: undefined,
                failedReason: undefined,
                uploadedTargets: nextTargets,
                presenceState: 'both',
              };
            })
          );
          addLog('OK', `Web Background Sync completed upload: ${msg.fileName}`);
        } else {
          addLog('OK', `Web Background Sync downloaded: ${msg.fileName}`);
        }
        showToast(`Sinkronisasi latar belakang selesai: ${msg.fileName}`);
      } else {
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === msg.jobId
              ? { ...t, status: 'Gagal', error: msg.errorMessage || 'Gagal sync', updatedAt: doneAt }
              : t
          )
        );
        addLog('WARN', `Web Background Sync error (${msg.fileName}): ${msg.errorMessage ?? ''}`);
      }
    });
    return dispose;
  }, [vaultHydrated, addLog, showToast]);

  const dismissStartupPrompt = useCallback(() => {
    setStartupPromptDismissed(true);
  }, []);

  const exportBackup = useCallback(
    async (
      passphrase: string,
      includeConfig: boolean,
      includeSecrets = false,
      format: 'nexora' | 'json' = passphrase.trim() ? 'nexora' : 'json'
    ) => {
      const allowSecrets = Boolean(includeSecrets);
      const isEncrypted = format === 'nexora' && Boolean(passphrase.trim());
      const payload: Record<string, unknown> = {
        format: 'nexora-backup-v1',
        exportedAt: new Date().toISOString(),
        version: '5.1.1-alpha',
        storageTitle: tdAuth.activeChatTitle || 'Saved Messages',
        storageChatId: tdAuth.activeChatId,
        channels,
        channelIndexes,
        autoBackupRules,
        items,
        emptyFolders,
        favorites: favoritesList,
        archived: archivedList,
        labels,
        albums,
        shareLinks,
        settings,
      };
      if (includeConfig) {
        payload.tgConfig = {
          ...tgConfig,
          apiHash: allowSecrets ? tgConfig.apiHash : '',
          botToken: allowSecrets ? tgConfig.botToken : '',
          proxySecret: allowSecrets ? tgConfig.proxySecret : '',
          proxyPass: allowSecrets ? tgConfig.proxyPass : '',
        };
        payload.backendConfig = {
          ...backendConfig,
          apiKey: allowSecrets ? backendConfig.apiKey : '',
        };
        payload.linkConfig = {
          ...linkConfig,
          googleClientSecret: allowSecrets ? linkConfig.googleClientSecret : '',
          githubToken: allowSecrets ? linkConfig.githubToken : '',
          googleAccessToken: allowSecrets ? linkConfig.googleAccessToken : '',
        };
      }
      if (allowSecrets) {
        payload.secrets = {
          telegram_app_api_id: tgConfig.apiId,
          telegram_app_api_hash: tgConfig.apiHash,
          telegram_bot_token: tgConfig.botToken,
          google_client_id: linkConfig.googleClientId,
          google_client_secret: linkConfig.googleClientSecret,
          google_access_token: linkConfig.googleAccessToken,
          github_pat: linkConfig.githubToken,
          github_repo: linkConfig.githubRepo,
          proxy_secret: tgConfig.proxySecret,
          proxy_password: tgConfig.proxyPass,
          backend_api_key: backendConfig.apiKey,
        };
      }
      const encoded = await encodeBackupPayload(payload, isEncrypted ? passphrase : '');
      const ext = isEncrypted ? 'nexora' : 'json';
      const blob = new Blob([encoded], { type: 'application/json' });
      triggerBrowserDownload(blob, `nexora-config-${Date.now()}.${ext}`);
      addLog(
        'OK',
        `Exported .${ext} configuration (${items.length} items${isEncrypted ? ', AES-GCM encrypted' : ', plain JSON'}).`
      );
      showToast(
        isEncrypted
          ? 'Konfigurasi terenkripsi (.nexora) berhasil diunduh.'
          : 'Konfigurasi JSON (.json) berhasil diunduh.'
      );
    },
    [
      tdAuth.activeChatTitle,
      tdAuth.activeChatId,
      channels,
      channelIndexes,
      autoBackupRules,
      items,
      emptyFolders,
      favoritesList,
      archivedList,
      labels,
      albums,
      shareLinks,
      settings,
      tgConfig,
      backendConfig,
      linkConfig,
      addLog,
      showToast,
    ]
  );

  const inspectBackup = useCallback(
    async (file: File, passphrase: string): Promise<BackupSummary> => {
      const text = await file.text();
      const data = await decodeBackupPayload(text, passphrase);
      return {
        createdAt: String(data.exportedAt ?? data.created_at ?? 'Tidak diketahui'),
        appVersion: String(data.version ?? data.app_version ?? '1.0'),
        storageTitle: String(data.storageTitle ?? 'Saved Messages'),
        itemCount: Array.isArray(data.items) ? data.items.length : 0,
        folderCount: Array.isArray(data.emptyFolders) ? data.emptyFolders.length : 0,
        settingsCount:
          data.settings && typeof data.settings === 'object'
            ? Object.keys(data.settings).length
            : 0,
        hasSecrets: Boolean(data.secrets),
      };
    },
    []
  );

  const importBackup = useCallback(
    async (file: File, passphrase: string): Promise<string[]> => {
      const text = await file.text();
      const data = await decodeBackupPayload(text, passphrase);
      const lines: string[] = [];
      let nextTg = tgConfig;
      let nextLink = linkConfig;
      let nextBackend = backendConfig;
      let nextRules = autoBackupRules;
      let nextSettings = settings;

      if (Array.isArray(data.items)) {
        setItems(data.items as NxItem[]);
        lines.push(`${data.items.length} item katalog dipulihkan`);
      }
      if (Array.isArray(data.emptyFolders)) {
        setEmptyFolders(data.emptyFolders as Array<{ source: NxSource; path: string }>);
        lines.push(`${data.emptyFolders.length} folder virtual dipulihkan`);
      }
      if (Array.isArray(data.channels)) {
        setChannels(data.channels as TdChannelInfo[]);
      }
      if (Array.isArray(data.autoBackupRules)) {
        nextRules = data.autoBackupRules as AutoBackupRule[];
        setAutoBackupRules(nextRules);
        lines.push(`${nextRules.length} aturan auto-backup dipulihkan`);
      }
      if (Array.isArray(data.albums)) {
        setAlbums(data.albums as CustomAlbum[]);
        lines.push(`${data.albums.length} album kustom dipulihkan`);
      }
      if (Array.isArray(data.shareLinks)) {
        setShareLinks(data.shareLinks as LocalShareLink[]);
      }
      if (typeof data.storageChatId === 'number') {
        setTdAuth((prev) => ({
          ...prev,
          activeChatId: data.storageChatId as number,
          activeChatTitle: String(data.storageTitle ?? prev.activeChatTitle),
        }));
      }
      if (Array.isArray(data.favorites)) {
        setFavoritesList(data.favorites as string[]);
        lines.push(`${data.favorites.length} favorit dipulihkan`);
      }
      if (Array.isArray(data.archived)) {
        setArchivedList(data.archived as string[]);
      }
      if (data.labels && typeof data.labels === 'object') {
        setLabels(data.labels as Record<string, string[]>);
      }
      if (data.settings && typeof data.settings === 'object') {
        nextSettings = { ...settings, ...(data.settings as Partial<NxSettingsState>) };
        setSettings(nextSettings);
        lines.push('Preferensi tema & kustomisasi UI dipulihkan');
      }
      if (data.tgConfig && typeof data.tgConfig === 'object') {
        nextTg = { ...nextTg, ...(data.tgConfig as Partial<TelegramAppConfig>) };
        lines.push('Konfigurasi Telegram dipulihkan');
      }
      if (data.linkConfig && typeof data.linkConfig === 'object') {
        nextLink = { ...nextLink, ...(data.linkConfig as Partial<NexoraLinkConfig>) };
        lines.push('Konfigurasi Google & GitHub dipulihkan');
      }
      if (data.backendConfig && typeof data.backendConfig === 'object') {
        nextBackend = { ...nextBackend, ...(data.backendConfig as Partial<BackendConfig>) };
      }
      if (data.secrets && typeof data.secrets === 'object') {
        const sec = data.secrets as Record<string, string>;
        nextTg = {
          ...nextTg,
          ...(sec.telegram_app_api_id ? { apiId: sec.telegram_app_api_id } : {}),
          ...(sec.telegram_app_api_hash ? { apiHash: sec.telegram_app_api_hash } : {}),
          ...(sec.telegram_bot_token ? { botToken: sec.telegram_bot_token } : {}),
          ...(sec.proxy_secret ? { proxySecret: sec.proxy_secret } : {}),
          ...(sec.proxy_password ? { proxyPass: sec.proxy_password } : {}),
        };
        nextLink = {
          ...nextLink,
          ...(sec.google_client_id ? { googleClientId: sec.google_client_id } : {}),
          ...(sec.google_client_secret ? { googleClientSecret: sec.google_client_secret } : {}),
          ...(sec.google_access_token
            ? { googleAccessToken: sec.google_access_token, googleConnected: true }
            : {}),
          ...(sec.github_pat ? { githubToken: sec.github_pat, githubConnected: true } : {}),
          ...(sec.github_repo ? { githubRepo: sec.github_repo } : {}),
        };
        if (sec.backend_api_key) {
          nextBackend = { ...nextBackend, apiKey: sec.backend_api_key };
        }
        lines.push('Seluruh kredensial & token rahasia dipulihkan');
      }

      setTgConfigState(nextTg);
      setLinkConfig(nextLink);
      setBackendConfig(nextBackend);

      const now = Date.now();
      await saveEncryptedVault(VAULT_KEY, {
        tgConfig: nextTg,
        linkConfig: nextLink,
        backendConfig: nextBackend,
        safePinHash: safePinHash || undefined,
        safePinSalt: safePinSalt || undefined,
        autoBackupRules: nextRules,
        fabPosition: nextSettings.fabPosition,
        startupBackupPrompt: nextSettings.startupBackupPrompt,
        savedAt: now,
      });
      setVaultLastSavedAt(now);

      addLog('OK', `Imported config backup: ${lines.join(', ')}`);
      showToast('Konfigurasi & akun berhasil dipulihkan ke Database Lokal.');
      return lines;
    },
    [
      tgConfig,
      linkConfig,
      backendConfig,
      autoBackupRules,
      settings,
      safePinHash,
      safePinSalt,
      addLog,
      showToast,
    ]
  );

  const logoutAll = useCallback(() => {
    setTdAuth(DEFAULT_TD_AUTH);
    setLinkConfig(DEFAULT_LINK_CONFIG);
    setCachedList([]);
    clearAllBlobs().catch(() => undefined);
    addLog('WARN', 'Signed out of all connected cloud sessions and cleared local blob cache.');
    showToast('Semua sesi dan token tersimpan telah diputus.');
  }, [addLog, showToast]);

  const openViewer = useCallback(
    (item: NxItem) => {
      setViewerItem((prev) => {
        if (!prev) pushHistoryMarker(`viewer:${item.id}`);
        return item;
      });
    },
    [pushHistoryMarker]
  );

  const closeViewer = useCallback(() => {
    setViewerItem(null);
  }, []);

  // Latest reactive navigation snapshot so global Back listener never becomes stale
  const navStateRef = useRef({
    tab,
    pageStack,
    drawerOpen,
    viewerItem,
    destinationSheetOpen,
    batchMode,
    filesFolder,
    galleryFolder,
  });
  navStateRef.current = {
    tab,
    pageStack,
    drawerOpen,
    viewerItem,
    destinationSheetOpen,
    batchMode,
    filesFolder,
    galleryFolder,
  };

  const handleAppBack = useCallback((): 'HANDLED' | 'EXIT' => {
    // 1. Custom registered modals/overlays/drill-downs sorted highest priority first
    const handlers = Array.from(backHandlersRef.current.values()).sort(
      (a, b) => b.priority - a.priority
    );
    for (const h of handlers) {
      try {
        if (h.fn()) return 'HANDLED';
      } catch {
        // continue to next layer
      }
    }

    const s = navStateRef.current;

    // 2. Destination sheet
    if (s.destinationSheetOpen) {
      closeDestinationSheet();
      return 'HANDLED';
    }

    // 3. Mobile navigation drawer
    if (s.drawerOpen) {
      setDrawerOpenState(false);
      return 'HANDLED';
    }

    // 4. Fullscreen media viewer
    if (s.viewerItem) {
      setViewerItem(null);
      return 'HANDLED';
    }

    // 5. Batch select mode
    if (s.batchMode) {
      setBatchModeState(false);
      setSelectedIds(new Set());
      return 'HANDLED';
    }

    // 6. Nested folders inside Explorer or Gallery
    if (s.tab === 'files' && s.filesFolder) {
      const parent = s.filesFolder.split('/').filter(Boolean).slice(0, -1).join('/');
      setFilesFolderState(parent);
      return 'HANDLED';
    }
    if (s.tab === 'photos' && s.galleryFolder) {
      const parent = s.galleryFolder.split('/').filter(Boolean).slice(0, -1).join('/');
      setGalleryFolderState(parent);
      return 'HANDLED';
    }

    // 7. Sub-pages stack (e.g., Login, Transfers, Settings subpages, Trash, Duplicates)
    if (s.pageStack.length > 0) {
      setPageStack((prev) => prev.slice(0, -1));
      return 'HANDLED';
    }

    // 8. Previous tabs stack
    if (tabHistoryRef.current.length > 0) {
      const prevTab = tabHistoryRef.current.pop()!;
      setTabState(prevTab);
      if (prevTab !== 'aman') setIsSafeUnlocked(false);
      return 'HANDLED';
    }

    // 9. Return to root Home ('photos') if currently on another tab without history
    if (s.tab !== 'photos') {
      setTabState('photos');
      setIsSafeUnlocked(false);
      return 'HANDLED';
    }

    // 10. Double-back press at root Home to prevent accidental exit
    const now = Date.now();
    if (now - lastExitAttemptRef.current > 2000) {
      lastExitAttemptRef.current = now;
      showToast('Tekan kembali sekali lagi untuk keluar.');
      return 'HANDLED';
    }
    return 'EXIT';
  }, [closeDestinationSheet, showToast]);

  // Mount global Android hardware back hook + Browser History API popstate guard
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      __nexoraHandleBack?: () => 'HANDLED' | 'EXIT';
    };
    win.__nexoraHandleBack = handleAppBack;

    try {
      window.history.replaceState({ nxRoot: true }, '');
      window.history.pushState({ nxGuard: 1 }, '');
    } catch {
      // ignore
    }

    const onPopState = () => {
      if (suppressPopStateRef.current) {
        suppressPopStateRef.current = false;
        return;
      }
      const res = handleAppBack();
      if (res === 'HANDLED') {
        try {
          window.history.pushState({ nxDepth: ++navDepthRef.current, nxGuard: true }, '');
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (win.__nexoraHandleBack === handleAppBack) {
        delete win.__nexoraHandleBack;
      }
    };
  }, [handleAppBack]);

  const value: NexoraContextValue = {
    tab,
    setTab,
    subPage,
    pageStack,
    openPage,
    closePage,
    closeAllPages,
    drawerOpen,
    setDrawerOpen,
    plusDropdownOpen,
    setPlusDropdownOpen,
    createAlbumDialogOpen,
    setCreateAlbumDialogOpen,
    topFilterCollapsed,
    setTopFilterCollapsed,
    onboardingOpen,
    onboardingStep,
    setOnboardingStep,
    startOnboarding,
    completeOnboarding,
    registerBackHandler,
    toast,
    showToast,
    galleryScope,
    setGalleryScope,
    galleryMediaTab,
    setGalleryMediaTab,
    otherCloudKind,
    setOtherCloudKind,
    statusFilter,
    setStatusFilter,
    hasSafePin,
    isSafeUnlocked,
    setupSafePin,
    verifySafePin,
    changeSafePin,
    removeSafePin,
    lockSafeVault,
    toggleSafeVaultItem,
    safeVaultItems,
    destinationSheetOpen,
    destinationSheetMode,
    destinationPreselectedItems,
    destinationFolderHint,
    openDestinationSheet,
    closeDestinationSheet,
    autoBackupRules,
    toggleFolderAutoBackup,
    setFolderAutoBackupTarget,
    busyActions,
    isActionBusy,
    runGuarded,
    channelIndexes,
    activeChannelKey,
    channelSyncingKey,
    switchChannelIndex,
    rebuildSingleChannelIndex,
    clearSingleChannelIndex,
    filter,
    setFilter,
    query,
    setQuery,
    filesFolder,
    setFilesFolder,
    galleryFolder,
    setGalleryFolder,
    batchMode,
    setBatchMode,
    selectedIds,
    toggleSelect,
    selectAllVisible,
    toggleSelectAllIds,
    loading,
    refreshCatalog,
    items,
    visibleFolders,
    visibleFiles,
    bytesBySource,
    folderChoices,
    updateItemMediaMeta,
    favorites,
    archived,
    cached,
    labels,
    albums,
    createAlbum,
    addItemsToAlbum,
    removeItemFromAlbum,
    deleteAlbum,
    isFav,
    isArchived,
    isCached,
    labelsOf,
    toggleFavorite,
    toggleArchive,
    setItemLabels,
    pinOffline,
    clearSessionCache,
    shareLinks,
    createShareLink,
    revokeShareLink,
    backupItemsNow,
    backupItemsToDestination,
    retryItemUpload,
    retryAllFailedUploads,
    freeUpBackedUpSpace,
    backupStats,
    viewerItem,
    openViewer,
    closeViewer,
    detailItem,
    setDetailItem,
    uploadFiles,
    uploadFilesToDestination,
    createFolder,
    createTextFile,
    saveInlineText,
    renameItem,
    trashItems,
    purgeItems,
    restoreTrashItem,
    purgeTrashItem,
    emptyTrash,
    transferItems,
    extractZipHere,
    downloadItem,
    downloadBatch,
    loadSampleWorkspace,
    transfers,
    pauseTransfer,
    resumeTransfer,
    cancelTransfer,
    retryTransfer,
    clearCompletedTransfers,
    trash,
    activities,
    exportActivityCsv,
    duplicateGroups,
    channels,
    tdAuth,
    setTdAuth,
    selectChannel,
    createStorageChannel,
    connectManualChannel,
    importForumTopics,
    tgConfig,
    setTgConfig,
    resetTgConfig,
    linkConfig,
    setLinkConfig,
    syncGitHubRepo,
    syncLocalToGitHub,
    syncGoogleDrive,
    importPickedGooglePhotos,
    syncBackendFiles,
    backendConfig,
    setBackendConfig,
    testBackendHealth,
    toggleProviderEnabled,
    vaultHydrated,
    vaultLastSavedAt,
    saveCredentialsToVault,
    testServiceConnection,
    startupPromptDismissed,
    dismissStartupPrompt,
    settings,
    updateSettings,
    resetAppearanceAndBehavior,
    toggleTheme,
    exportBackup,
    inspectBackup,
    importBackup,
    logoutAll,
    deviceId,
    deviceName,
    setDeviceName,
    lastActiveAt,
    logs,
    addLog,
    clearLogs,
    nativeAndroid,
    deviceStorageStats,
    scanDeviceMediaNow,
    refreshDeviceStorageStats,
    startNativeTdlib,
    submitTdPhone,
    submitTdCode,
    submitTdPassword,
    requestTdQr,
    registerTdUser,
    syncTdChats,
    syncTdChannelHistory,
    logoutTdlib,
    resetTdlibSession,
    unlockSafeWithBiometric,
  };

  return <NexoraContext.Provider value={value}>{children}</NexoraContext.Provider>;
};

export function useNexora(): NexoraContextValue {
  const ctx = useContext(NexoraContext);
  if (!ctx) {
    throw new Error('useNexora must be used inside NexoraProvider');
  }
  return ctx;
}
