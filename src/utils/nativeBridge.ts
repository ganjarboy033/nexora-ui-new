import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { DeviceStorageStats } from '../types/nexora';

export interface TdNativeStatus {
  linked: boolean;
  step: string;
  displayName: string;
  username: string;
  phone: string;
  qrLink: string;
  passwordHint: string;
  error: string;
  selfChatId: number;
}

export interface TdNativeTransferProgress {
  transferId: string;
  fileId: number;
  direction: 'upload' | 'download';
  bytesDone: number;
  bytesTotal: number;
  progressPct: number;
}

export interface TdNativeChatRow {
  chatId: number;
  realChatId?: number;
  title: string;
  type: 'saved' | 'channel' | 'supergroup' | 'forum';
  memberCount: number;
  canPost: boolean;
  forumTopics: string[];
}

export interface TdNativeHistoryItem {
  messageId: number;
  fileId: number;
  chatId: number;
  name: string;
  mime: string;
  sizeBytes: number;
  dateMs: number;
  folder: string;
  sha256: string;
  width: number;
  height: number;
  durationSec: number;
  localPath: string;
}

export interface NativeMediaEntry {
  mediaId: number;
  contentUri: string;
  name: string;
  mime: string;
  sizeBytes: number;
  takenAtMs: number;
  modifiedAtMs: number;
  bucket: string;
  width: number;
  height: number;
  durationSec: number;
  localPath: string;
}

export interface NativeHttpResponse {
  status: number;
  headers: Record<string, string>;
  body?: string;
  bodyBase64?: string;
}

interface NexoraTdlibPluginInterface {
  getStatus(): Promise<TdNativeStatus>;
  start(options: {
    apiId: string;
    apiHash: string;
    useTestDc?: boolean;
    proxyType?: 'none' | 'mtproto' | 'socks5';
    proxyHost?: string;
    proxyPort?: string;
    proxySecret?: string;
    proxyUser?: string;
    proxyPass?: string;
  }): Promise<TdNativeStatus>;
  submitPhone(options: { phone: string }): Promise<TdNativeStatus>;
  submitCode(options: { code: string }): Promise<TdNativeStatus>;
  submitPassword(options: { password: string }): Promise<TdNativeStatus>;
  requestQr(): Promise<TdNativeStatus>;
  registerUser(options: { firstName: string; lastName?: string }): Promise<TdNativeStatus>;
  logout(): Promise<void>;
  resetSession(): Promise<void>;
  testConnection(options: { apiId?: string; apiHash?: string }): Promise<{ ok: boolean; message: string }>;
  getChats(options?: { limit?: number }): Promise<{ chats: TdNativeChatRow[] }>;
  createPrivateChannel(options: { title: string }): Promise<TdNativeChatRow>;
  searchChat(options: { reference: string }): Promise<TdNativeChatRow>;
  getChatHistory(options: { chatId: number; limit?: number }): Promise<{ items: TdNativeHistoryItem[] }>;
  uploadFile(options: {
    chatId: number;
    contentUri?: string;
    base64Data?: string;
    fileName: string;
    folder?: string;
    sha256?: string;
    transferId?: string;
  }): Promise<{ messageId: number; fileId: number; sha256: string; sizeBytes: number }>;
  downloadFile(options: {
    fileId: number;
    fileName?: string;
    mimeType?: string;
    saveToDownloads?: boolean;
    transferId?: string;
  }): Promise<{ localPath: string; fileUri: string; downloadsUri: string; sizeBytes: number }>;
  peekFileHeader(options: {
    fileId: number;
    headerBytes?: number;
  }): Promise<{
    ok: boolean;
    base64Data?: string;
    bytesRead?: number;
    isComplete?: boolean;
    localPath?: string;
    error?: string;
  }>;
  deleteMessages(options: { chatId: number; messageIds: number[] }): Promise<void>;
  addListener(
    eventName: 'tdAuthUpdate',
    listenerFunc: (status: TdNativeStatus) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'tdTransferProgress',
    listenerFunc: (progress: TdNativeTransferProgress) => void
  ): Promise<PluginListenerHandle>;
}

interface NexoraDevicePluginInterface {
  checkMediaPermissions(): Promise<{ granted: boolean; sdkInt: number }>;
  requestMediaPermissions(): Promise<{ granted: boolean }>;
  scanDeviceMedia(options?: { limit?: number }): Promise<{ items: NativeMediaEntry[]; count: number }>;
  getMediaThumbnail(options: { contentUri: string; maxSize?: number }): Promise<{ dataUrl: string }>;
  readContentHeader(options: {
    contentUri: string;
    maxBytes?: number;
  }): Promise<{ base64Data: string; bytesRead: number }>;
  extractLocalThumbnail(options: {
    localPath: string;
    isVideo?: boolean;
    maxSize?: number;
  }): Promise<{ dataUrl: string; durationSec?: number; width?: number; height?: number; error?: string }>;
  readContentBytes(options: {
    contentUri: string;
    maxBytes?: number;
  }): Promise<{ base64Data: string; sizeBytes: number }>;
  getStorageStats(): Promise<DeviceStorageStats>;
  saveBase64ToDownloads(options: {
    fileName: string;
    mimeType?: string;
    base64Data?: string;
    contentUri?: string;
  }): Promise<{ uri: string }>;
  authenticateBiometric(options?: {
    title?: string;
    subtitle?: string;
  }): Promise<{ authenticated: boolean; fallbackPin?: boolean; unsupported?: boolean; error?: string }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  startTransferForegroundService(options: {
    title: string;
    subtitle: string;
    progress?: number;
    indeterminate?: boolean;
    mode?: 'backup' | 'upload' | 'download';
  }): Promise<{ started: boolean; error?: string }>;
  updateTransferForegroundService(options: {
    title: string;
    subtitle: string;
    progress?: number;
    indeterminate?: boolean;
    mode?: 'backup' | 'upload' | 'download';
  }): Promise<void>;
  stopTransferForegroundService(): Promise<void>;
  addListener(
    eventName: 'transferCancelled',
    listenerFunc: (payload: { reason?: string }) => void
  ): Promise<PluginListenerHandle>;
}

interface NexoraCloudHttpPluginInterface {
  request(options: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: string;
    bodyBase64?: string;
    contentUri?: string;
    responseBase64?: boolean;
    timeoutMs?: number;
  }): Promise<NativeHttpResponse>;
}

const NexoraTdlib = registerPlugin<NexoraTdlibPluginInterface>('NexoraTdlib');
const NexoraDevice = registerPlugin<NexoraDevicePluginInterface>('NexoraDevice');
const NexoraCloudHttp = registerPlugin<NexoraCloudHttpPluginInterface>('NexoraCloudHttp');

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function convertNativeFileSrc(pathOrUri: string): string {
  try {
    return Capacitor.convertFileSrc(pathOrUri);
  } catch {
    return pathOrUri;
  }
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < buf.length; i += chunkSize) {
    const slice = buf.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBlob(base64: string, mime = 'application/octet-stream'): Blob {
  const clean = base64.replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function tdStart(options: Parameters<NexoraTdlibPluginInterface['start']>[0]) {
  return NexoraTdlib.start(options);
}

export function tdGetStatus() {
  return NexoraTdlib.getStatus();
}

export function tdSubmitPhone(phone: string) {
  return NexoraTdlib.submitPhone({ phone });
}

export function tdSubmitCode(code: string) {
  return NexoraTdlib.submitCode({ code });
}

export function tdSubmitPassword(password: string) {
  return NexoraTdlib.submitPassword({ password });
}

export function tdRequestQr() {
  return NexoraTdlib.requestQr();
}

export function tdRegisterUser(firstName: string, lastName = '') {
  return NexoraTdlib.registerUser({ firstName, lastName });
}

export function tdLogout() {
  return NexoraTdlib.logout();
}

export function tdResetSession() {
  return NexoraTdlib.resetSession();
}

export function tdTestConnection(apiId?: string, apiHash?: string) {
  return NexoraTdlib.testConnection({ apiId, apiHash });
}

export function tdGetChats(limit = 100) {
  return NexoraTdlib.getChats({ limit });
}

export function tdCreatePrivateChannel(title: string) {
  return NexoraTdlib.createPrivateChannel({ title });
}

export function tdSearchChat(reference: string) {
  return NexoraTdlib.searchChat({ reference });
}

export function tdGetChatHistory(chatId: number, limit = 250) {
  return NexoraTdlib.getChatHistory({ chatId, limit });
}

export function tdUploadFile(options: Parameters<NexoraTdlibPluginInterface['uploadFile']>[0]) {
  return NexoraTdlib.uploadFile(options);
}

export function tdDownloadFile(options: Parameters<NexoraTdlibPluginInterface['downloadFile']>[0]) {
  return NexoraTdlib.downloadFile(options);
}

export function tdPeekFileHeader(fileId: number, headerBytes = 65536) {
  return NexoraTdlib.peekFileHeader({ fileId, headerBytes });
}

export function tdDeleteMessages(chatId: number, messageIds: number[]) {
  return NexoraTdlib.deleteMessages({ chatId, messageIds });
}

export function onTdAuthUpdate(cb: (status: TdNativeStatus) => void) {
  return NexoraTdlib.addListener('tdAuthUpdate', cb);
}

export function onTdTransferProgress(cb: (progress: TdNativeTransferProgress) => void) {
  return NexoraTdlib.addListener('tdTransferProgress', cb);
}

export function deviceCheckPerms() {
  return NexoraDevice.checkMediaPermissions();
}

export function deviceRequestPerms() {
  return NexoraDevice.requestMediaPermissions();
}

export function deviceScanMedia(limit = 400) {
  return NexoraDevice.scanDeviceMedia({ limit });
}

export function deviceGetThumb(contentUri: string, maxSize = 360) {
  return NexoraDevice.getMediaThumbnail({ contentUri, maxSize });
}

export function deviceReadHeader(contentUri: string, maxBytes = 65536) {
  return NexoraDevice.readContentHeader({ contentUri, maxBytes });
}

export function deviceExtractLocalThumb(localPath: string, isVideo = true, maxSize = 360) {
  return NexoraDevice.extractLocalThumbnail({ localPath, isVideo, maxSize });
}

export function deviceReadBytes(contentUri: string, maxBytes = 25 * 1024 * 1024) {
  return NexoraDevice.readContentBytes({ contentUri, maxBytes });
}

export function deviceGetStorageStats() {
  return NexoraDevice.getStorageStats();
}

export function deviceSaveToDownloads(options: Parameters<NexoraDevicePluginInterface['saveBase64ToDownloads']>[0]) {
  return NexoraDevice.saveBase64ToDownloads(options);
}

export function deviceAuthenticateBiometric(title?: string, subtitle?: string) {
  return NexoraDevice.authenticateBiometric({ title, subtitle });
}

export function deviceRequestNotifPermission() {
  return NexoraDevice.requestNotificationPermission();
}

export function deviceStartTransferService(options: {
  title: string;
  subtitle: string;
  progress?: number;
  indeterminate?: boolean;
  mode?: 'backup' | 'upload' | 'download';
}) {
  return NexoraDevice.startTransferForegroundService(options);
}

export function deviceUpdateTransferService(options: {
  title: string;
  subtitle: string;
  progress?: number;
  indeterminate?: boolean;
  mode?: 'backup' | 'upload' | 'download';
}) {
  return NexoraDevice.updateTransferForegroundService(options);
}

export function deviceStopTransferService() {
  return NexoraDevice.stopTransferForegroundService();
}

export function onDeviceTransferCancelled(cb: (payload: { reason?: string }) => void) {
  return NexoraDevice.addListener('transferCancelled', cb);
}

export function nativeHttpRequest(options: Parameters<NexoraCloudHttpPluginInterface['request']>[0]) {
  return NexoraCloudHttp.request(options);
}
