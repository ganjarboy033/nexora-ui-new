export type CloudProviderId =
  | 'telegram'
  | 'google_drive'
  | 'github'
  | 'onedrive'
  | 'webdav'
  | 's3';

export type ProviderIntegrationStatus =
  | 'IMPLEMENTED'
  | 'PLANNED'
  | 'CONFIGURATION_REQUIRED'
  | 'CONNECTED'
  | 'ERROR';

export interface ProviderCapabilities {
  listFiles: boolean;
  upload: boolean;
  download: boolean;
  delete: boolean;
  restore: boolean;
  serverSideSearch: boolean;
}

export interface CloudProviderDescriptor {
  id: CloudProviderId;
  key: string;
  displayName: string;
  status: ProviderIntegrationStatus;
  capabilities: ProviderCapabilities;
  description: string;
}

export type NxSource = 'tdlib' | 'gdrive' | 'gphotos' | 'github' | 'lokal' | 'mixed';

export type NxKind =
  | 'folder'
  | 'photo'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'doc'
  | 'zip'
  | 'code'
  | 'other';

export type MediaValidationStatus =
  | 'pending'
  | 'verified_photo'
  | 'verified_video'
  | 'disguised_archive'
  | 'non_media'
  | 'thumb_error';

export type GalleryScope = 'local' | 'telegram' | 'other_clouds' | 'all';
export type GalleryMediaTab = 'all' | 'videos' | 'photos' | 'albums';
export type OtherCloudKind = 'gphotos' | 'gdrive' | 'github';
export type StatusFilterMode =
  | 'all'
  | 'uploading'
  | 'failed'
  | 'local_only'
  | 'cloud_only'
  | 'both';

export type ItemSyncStatus = 'idle' | 'uploading' | 'failed' | 'uploaded';
export type ItemPresenceState = 'local_only' | 'cloud_only' | 'both';

export interface AutoBackupRule {
  folderName: string;
  enabled: boolean;
  defaultTarget: NxSource;
  defaultChatId?: number;
}

export interface NxItem {
  id: string;
  isFolder: boolean;
  source: NxSource;
  name: string;
  folder: string;
  localFolder?: string;
  sizeBytes: number;
  mime: string;
  dateText: string;
  createdAtMs: number;
  sha256: string;
  cloudId: number;
  localPath: string | null;
  fileCount: number;
  remoteId: string;
  remoteSha: string;
  remoteExtra: string;
  channelId?: number;
  channelKey?: string;
  // Media magic-byte & EXIF validation metadata
  mediaStatus?: MediaValidationStatus;
  detectedMime?: string;
  detectedSignature?: string;
  durationSec?: number;
  width?: number;
  height?: number;
  takenAtMs?: number;
  modifiedAtMs?: number;
  backedUpAtMs?: number | null;
  // Multi-cloud sync & physical presence tracking
  syncStatus?: ItemSyncStatus;
  uploadProgress?: number;
  activeUploadTarget?: string;
  failedTarget?: NxSource;
  failedReason?: string;
  uploadedTargets?: NxSource[];
  uploadedLocations?: string[];
  presenceState?: ItemPresenceState;
  inSafeVault?: boolean;
  // Real Android native references (MediaStore content:// & TDLib IDs)
  contentUri?: string;
  tdFileId?: number;
  tdMessageId?: number;
}

export interface ChannelIndexRecord {
  indexKey: string;
  source: NxSource;
  channelId: number;
  title: string;
  items: NxItem[];
  emptyFolders: Array<{ source: NxSource; path: string }>;
  lastSyncedAt: number;
  syncCursor: string;
  totalBytes: number;
  itemCount: number;
}

export interface CustomAlbum {
  id: string;
  name: string;
  description: string;
  itemIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface LocalShareLink {
  id: string;
  itemId: string;
  fileName: string;
  source: NxSource;
  shareType: 'local' | 'telegram' | 'github';
  url: string;
  note: string;
  createdAt: number;
  expiresAt: number | null;
  revoked: boolean;
}

export interface NxTarget {
  source: NxSource | 'device';
  folder: string;
  chatId: number;
}

export type TransferStatus =
  | 'Menunggu'
  | 'Berjalan'
  | 'Dijeda'
  | 'Selesai'
  | 'Gagal'
  | 'Dibatalkan';

export interface TransferRecord {
  id: string;
  direction: 'upload' | 'download' | 'copy';
  fileName: string;
  source: NxSource;
  target: string;
  sizeBytes: number;
  transferredBytes: number;
  status: TransferStatus;
  error?: string;
  createdAt: number;
  updatedAt: number;
  itemId?: string;
}

export interface TrashRecord {
  id: string;
  item: NxItem;
  deletedAt: number;
  originalSource: NxSource;
  originalFolder: string;
}

export type ActivityAction =
  | 'upload'
  | 'download'
  | 'delete'
  | 'restore'
  | 'rename'
  | 'move'
  | 'create'
  | 'backup'
  | 'share';

export interface ActivityRecord {
  id: string;
  action: ActivityAction;
  fileName: string;
  source: NxSource;
  sizeBytes: number;
  archivePath: string;
  createdAt: number;
}

export interface TdChannelInfo {
  chatId: number;
  title: string;
  type: 'saved' | 'channel' | 'supergroup' | 'forum';
  memberCount: number;
  canPost: boolean;
  forumTopics: string[];
}

export type TdAuthStep =
  | 'LoggedOut'
  | 'WaitPhoneNumber'
  | 'WaitCode'
  | 'WaitPassword'
  | 'WaitQr'
  | 'WaitRegistration'
  | 'Ready';

export interface TdAuthSession {
  step: TdAuthStep;
  displayName: string;
  username: string;
  phone: string;
  activeChatId: number;
  activeChatTitle: string;
  qrLink?: string;
  passwordHint?: string;
  error?: string;
  nativeLinked?: boolean;
}

export interface DeviceStorageVolume {
  id: string;
  label: string;
  kind: string;
  totalBytes?: number;
  availableBytes?: number;
  usedBytes?: number;
}

export interface DeviceStorageStats {
  internalTotalBytes: number;
  internalAvailableBytes: number;
  internalUsedBytes: number;
  volumes: DeviceStorageVolume[];
}

export interface TelegramAppConfig {
  appTitle: string;
  shortName: string;
  platform: string;
  url: string;
  apiId: string;
  apiHash: string;
  botToken: string;
  dc2Test: string;
  dc2Prod: string;
  useTestDc: boolean;
  proxyType: 'none' | 'mtproto' | 'socks5';
  proxyHost: string;
  proxyPort: string;
  proxySecret: string;
  proxyUser: string;
  proxyPass: string;
}

export interface NexoraLinkConfig {
  // Self-contained direct cloud credentials (no external Nexora Link server required)
  googleConnected: boolean;
  googleEmail: string;
  googleClientId: string;
  googleClientSecret: string;
  googleAccessToken: string;
  githubConnected: boolean;
  githubRepo: string;
  githubOwner: string;
  githubBranch: string;
  githubToken: string;
  githubApiBase: string;
  lastTestedAt: number | null;
  lastHealthMessage: string;
}

export interface BackendConfig {
  baseUrl: string;
  apiKey: string;
  enabledProviders: Record<CloudProviderId, boolean>;
  lastHealthOk: boolean | null;
  lastCheckedAt: number | null;
  lastMessage: string;
}

export type UiLanguage = 'id' | 'su' | 'en';
export type UiDensity = 'compact' | 'standard' | 'comfortable';
export type SortMode = 'date_desc' | 'name_asc' | 'size_desc';
export type ArchivePattern =
  | 'year/month/day/hour'
  | 'year/month/day'
  | 'year/month'
  | 'year'
  | 'flat';

export type WallpaperPreset = 'none' | 'lavender_mist' | 'aurora_soft' | 'twilight_mesh' | 'custom';
export type UiScale = 'compact' | 'normal' | 'large';
export type CardGapMode = 'tight' | 'normal' | 'airy';

export interface NxSettingsState {
  isDark: boolean;
  accentHex: string;
  glassUi: boolean;
  language: UiLanguage;
  defaultSort: SortMode;
  density: UiDensity;
  filesView: 'list' | 'grid';
  galleryColumns: 2 | 3 | 4 | 5;
  justifiedGrid: boolean;
  showThumbs: boolean;
  showTags: boolean;
  showTimeOverlay: boolean;
  showCardStatusBadges: boolean;
  timeFormat24h: boolean;
  navLabels: boolean;
  bottomNavVisible: boolean;
  topFilterVisible: boolean;
  topFilterAutoHide: boolean;
  fabVisible: boolean;
  fabLocked: boolean;
  fabPosition: { x: number; y: number } | null;
  showGooglePill: boolean;
  showTdPill: boolean;
  wifiOnly: boolean;
  confirmUploadDestination: boolean;
  startupBackupPrompt: boolean;
  autoAbortOnSwitch: boolean;
  autoRefreshStart: boolean;
  autoRefreshMinutes: number;
  maxUploadMb: number;
  chunkMb: number;
  archivePattern: ArchivePattern;
  transferNotifications: boolean;
  defaultGalleryScope: GalleryScope;
  localDbEncrypted: boolean;
  revealSecretsGlobally: boolean;
  startTab: MainTab;
  // Expressive UI & Custom Transparent Wallpaper
  cardRadius: number;
  cardOpacity: number;
  wallpaperPreset: WallpaperPreset;
  wallpaperOpacity: number;
  wallpaperBlur: number;
  uiScale: UiScale;
  cardGap: CardGapMode;
  customWallpaperVersion: number;
}

export interface BackupSummary {
  createdAt: string;
  appVersion: string;
  storageTitle: string;
  itemCount: number;
  folderCount: number;
  settingsCount: number;
  hasSecrets: boolean;
}

export interface PairedDeviceInfo {
  id: string;
  deviceName: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface AppLogEntry {
  id: string;
  timestamp: string;
  level: 'INFO' | 'OK' | 'WARN' | 'ERR';
  message: string;
}

export type MainTab =
  | 'photos'
  | 'aman'
  | 'album'
  | 'cari'
  | 'files'
  | 'sharing'
  | 'search'
  | 'library'
  | 'settings';

export type SubPageId =
  | 'transfer'
  | 'duplicates'
  | 'trash'
  | 'activity'
  | 'storage'
  | 'channels'
  | 'backup'
  | 'customize'
  | 'tgconfig'
  | 'google'
  | 'multicloud'
  | 'link'
  | 'config'
  | 'account'
  | 'personalization'
  | 'debug'
  | 'upload'
  | 'detail'
  | 'login'
  | 'cache';

export const CLOUD_PROVIDER_REGISTRY: CloudProviderDescriptor[] = [
  {
    id: 'telegram',
    key: 'telegram',
    displayName: 'Telegram Cloud (Mandiri)',
    status: 'IMPLEMENTED',
    capabilities: {
      listFiles: true,
      upload: true,
      download: true,
      delete: true,
      restore: true,
      serverSideSearch: true,
    },
    description:
      'Penyimpanan Telegram langsung menggunakan API ID/Hash & Bot Token di dalam aplikasi, lengkap dengan indeks terisolasi per channel.',
  },
  {
    id: 'google_drive',
    key: 'google_drive',
    displayName: 'Google Drive & Photos (Direct)',
    status: 'IMPLEMENTED',
    capabilities: {
      listFiles: true,
      upload: true,
      download: true,
      delete: true,
      restore: false,
      serverSideSearch: true,
    },
    description:
      'Terhubung langsung via OAuth Client ID & Access Token di Pengaturan tanpa server perantara eksternal.',
  },
  {
    id: 'github',
    key: 'github',
    displayName: 'GitHub Repository Storage',
    status: 'IMPLEMENTED',
    capabilities: {
      listFiles: true,
      upload: true,
      download: true,
      delete: true,
      restore: false,
      serverSideSearch: false,
    },
    description:
      'Menjelajah dan mengelola berkas di repositori GitHub melalui GitHub Contents REST API (repo publik atau token PAT pribadi).',
  },
  {
    id: 'onedrive',
    key: 'onedrive',
    displayName: 'Microsoft OneDrive',
    status: 'PLANNED',
    capabilities: {
      listFiles: false,
      upload: false,
      download: false,
      delete: false,
      restore: false,
      serverSideSearch: false,
    },
    description: 'Konektor Microsoft Graph dan OAuth belum tersedia.',
  },
  {
    id: 'webdav',
    key: 'webdav',
    displayName: 'WebDAV',
    status: 'PLANNED',
    capabilities: {
      listFiles: false,
      upload: false,
      download: false,
      delete: false,
      restore: false,
      serverSideSearch: false,
    },
    description: 'Konektor WebDAV dan pengelolaan kredensial belum tersedia.',
  },
  {
    id: 's3',
    key: 's3',
    displayName: 'S3 Compatible',
    status: 'PLANNED',
    capabilities: {
      listFiles: false,
      upload: false,
      download: false,
      delete: false,
      restore: false,
      serverSideSearch: false,
    },
    description: 'Konektor S3-compatible dan pengelolaan secret belum tersedia.',
  },
];
