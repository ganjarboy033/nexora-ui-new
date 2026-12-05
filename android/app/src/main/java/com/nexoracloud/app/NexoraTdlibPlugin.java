package com.nexoracloud.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.drinkless.tdlib.Client;
import org.drinkless.tdlib.TdApi;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "NexoraTdlib")
public class NexoraTdlibPlugin extends Plugin {

    private static final String PREFS_NAME = "nexora_tdlib_prefs";
    private static final String KEY_DB_AES = "tdlib_db_aes_b64";

    private final Object lock = new Object();
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final AtomicBoolean parametersSent = new AtomicBoolean(false);
    private final ConcurrentHashMap<Long, SendWaiter> sendWaiters = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, SendOutcome> earlyOutcomes = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Integer, String> activeTransferIds = new ConcurrentHashMap<>();

    private volatile Client client = null;
    private volatile boolean needParameters = false;
    private volatile boolean wipeOnClose = false;
    private volatile boolean restartOnClose = true;

    private volatile String currentStep = "LoggedOut";
    private volatile String displayName = "";
    private volatile String username = "";
    private volatile String phone = "";
    private volatile String qrLink = "";
    private volatile String passwordHint = "";
    private volatile String lastError = "";

    private volatile int cfgApiId = 0;
    private volatile String cfgApiHash = "";
    private volatile boolean cfgUseTestDc = false;
    private volatile long selfChatId = 0L;

    private static final class SendOutcome {
        final TdApi.Message message;
        final String error;

        SendOutcome(TdApi.Message message, String error) {
            this.message = message;
            this.error = error;
        }
    }

    private static final class SendWaiter {
        final int fileId;
        final String transferId;
        final CountDownLatch latch = new CountDownLatch(1);
        volatile SendOutcome outcome;

        SendWaiter(int fileId, String transferId) {
            this.fileId = fileId;
            this.transferId = transferId;
        }

        void finish(SendOutcome out) {
            this.outcome = out;
            latch.countDown();
        }
    }

    private boolean isNativeLinked() {
        try {
            Class.forName("org.drinkless.tdlib.Client");
            Class.forName("org.drinkless.tdlib.TdApi");
            System.loadLibrary("tdjni");
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    private byte[] getOrCreateDbKey(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String saved = prefs.getString(KEY_DB_AES, "");
        if (saved != null && !saved.isEmpty()) {
            try {
                byte[] decoded = Base64.decode(saved, Base64.NO_WRAP);
                if (decoded.length == 32) return decoded;
            } catch (Throwable ignored) {}
        }
        byte[] fresh = new byte[32];
        new SecureRandom().nextBytes(fresh);
        prefs.edit().putString(KEY_DB_AES, Base64.encodeToString(fresh, Base64.NO_WRAP)).apply();
        return fresh;
    }

    private void emitAuthState() {
        JSObject payload = buildStatusObject();
        notifyListeners("tdAuthUpdate", payload);
    }

    private JSObject buildStatusObject() {
        JSObject obj = new JSObject();
        obj.put("linked", isNativeLinked());
        obj.put("step", currentStep);
        obj.put("displayName", displayName);
        obj.put("username", username);
        obj.put("phone", phone);
        obj.put("qrLink", qrLink);
        obj.put("passwordHint", passwordHint);
        obj.put("error", lastError);
        obj.put("selfChatId", selfChatId);
        return obj;
    }

    private void onUpdate(TdApi.Object update) {
        if (update instanceof TdApi.UpdateAuthorizationState) {
            handleAuthorization(((TdApi.UpdateAuthorizationState) update).authorizationState);
            return;
        }
        if (update instanceof TdApi.UpdateFile) {
            TdApi.File f = ((TdApi.UpdateFile) update).file;
            if (f != null) {
                long total = f.size > 0L ? f.size : f.expectedSize;
                long uploaded = f.remote != null ? f.remote.uploadedSize : 0L;
                long downloaded = f.local != null ? f.local.downloadedSize : 0L;
                for (SendWaiter w : sendWaiters.values()) {
                    if (w.fileId == f.id && total > 0L) {
                        JSObject p = new JSObject();
                        p.put("transferId", w.transferId);
                        p.put("fileId", f.id);
                        p.put("direction", "upload");
                        p.put("bytesDone", uploaded);
                        p.put("bytesTotal", total);
                        p.put("progressPct", (int) Math.min(99, (uploaded * 100L) / total));
                        notifyListeners("tdTransferProgress", p);
                    }
                }
                String dlTx = activeTransferIds.get(f.id);
                if (dlTx != null && total > 0L) {
                    JSObject p = new JSObject();
                    p.put("transferId", dlTx);
                    p.put("fileId", f.id);
                    p.put("direction", "download");
                    p.put("bytesDone", downloaded);
                    p.put("bytesTotal", total);
                    p.put("progressPct", (int) Math.min(100, (downloaded * 100L) / total));
                    notifyListeners("tdTransferProgress", p);
                }
            }
            return;
        }
        if (update instanceof TdApi.UpdateMessageSendSucceeded) {
            TdApi.UpdateMessageSendSucceeded ok = (TdApi.UpdateMessageSendSucceeded) update;
            deliverSendOutcome(ok.oldMessageId, new SendOutcome(ok.message, null));
            return;
        }
        if (update instanceof TdApi.UpdateMessageSendFailed) {
            TdApi.UpdateMessageSendFailed fail = (TdApi.UpdateMessageSendFailed) update;
            String msg = fail.error != null ? fail.error.message : "Telegram menolak unggahan.";
            deliverSendOutcome(fail.oldMessageId, new SendOutcome(null, msg));
        }
    }

    private void deliverSendOutcome(long oldMsgId, SendOutcome outcome) {
        SendWaiter waiter = sendWaiters.get(oldMsgId);
        if (waiter != null) {
            waiter.finish(outcome);
        } else {
            earlyOutcomes.put(oldMsgId, outcome);
        }
    }

    private void handleAuthorization(TdApi.AuthorizationState authState) {
        lastError = "";
        if (authState instanceof TdApi.AuthorizationStateWaitTdlibParameters) {
            needParameters = true;
            trySendParameters();
        } else if (authState instanceof TdApi.AuthorizationStateWaitPhoneNumber) {
            currentStep = "WaitPhoneNumber";
            qrLink = "";
            emitAuthState();
        } else if (authState instanceof TdApi.AuthorizationStateWaitCode) {
            TdApi.AuthorizationStateWaitCode waitCode = (TdApi.AuthorizationStateWaitCode) authState;
            currentStep = "WaitCode";
            if (waitCode.codeInfo != null && waitCode.codeInfo.phoneNumber != null) {
                phone = waitCode.codeInfo.phoneNumber;
            }
            emitAuthState();
        } else if (authState instanceof TdApi.AuthorizationStateWaitOtherDeviceConfirmation) {
            TdApi.AuthorizationStateWaitOtherDeviceConfirmation qr = (TdApi.AuthorizationStateWaitOtherDeviceConfirmation) authState;
            currentStep = "WaitQr";
            qrLink = qr.link != null ? qr.link : "";
            emitAuthState();
        } else if (authState instanceof TdApi.AuthorizationStateWaitPassword) {
            TdApi.AuthorizationStateWaitPassword wp = (TdApi.AuthorizationStateWaitPassword) authState;
            currentStep = "WaitPassword";
            passwordHint = wp.passwordHint != null ? wp.passwordHint : "";
            emitAuthState();
        } else if (authState instanceof TdApi.AuthorizationStateWaitRegistration) {
            currentStep = "WaitRegistration";
            emitAuthState();
        } else if (authState instanceof TdApi.AuthorizationStateReady) {
            currentStep = "Ready";
            qrLink = "";
            emitAuthState();
            Client active = client;
            if (active != null) {
                active.send(new TdApi.GetMe(), res -> {
                    if (res instanceof TdApi.User) {
                        TdApi.User u = (TdApi.User) res;
                        String full = ((u.firstName != null ? u.firstName : "") + " " + (u.lastName != null ? u.lastName : "")).trim();
                        displayName = full.isEmpty() ? "Telegram User" : full;
                        if (u.usernames != null && u.usernames.editableUsername != null && !u.usernames.editableUsername.isEmpty()) {
                            username = "@" + u.usernames.editableUsername;
                        }
                        active.send(new TdApi.CreatePrivateChat(u.id, false), chatRes -> {
                            if (chatRes instanceof TdApi.Chat) {
                                selfChatId = ((TdApi.Chat) chatRes).id;
                            }
                            emitAuthState();
                        });
                    }
                });
            }
        } else if (authState instanceof TdApi.AuthorizationStateLoggingOut) {
            currentStep = "LoggingOut";
            emitAuthState();
        } else if (authState instanceof TdApi.AuthorizationStateClosed) {
            onClosed();
        }
    }

    private void onClosed() {
        synchronized (lock) {
            client = null;
            needParameters = false;
            parametersSent.set(false);
        }
        Context ctx = getContext();
        if (wipeOnClose && ctx != null) {
            wipeOnClose = false;
            deleteRecursive(new File(ctx.getFilesDir(), "tdlib"));
        }
        if (restartOnClose && ctx != null && cfgApiId > 0 && cfgApiHash.length() == 32) {
            startInternal(ctx);
        } else {
            currentStep = "LoggedOut";
            displayName = "";
            username = "";
            selfChatId = 0L;
            emitAuthState();
        }
    }

    private void trySendParameters() {
        Client active = client;
        Context ctx = getContext();
        if (active == null || ctx == null) return;
        if (!needParameters || !parametersSent.compareAndSet(false, true)) return;
        if (cfgApiId <= 0 || cfgApiHash == null || cfgApiHash.trim().length() != 32) {
            lastError = "API ID atau API Hash Telegram belum valid.";
            currentStep = "MissingCredentials";
            emitAuthState();
            return;
        }
        File root = new File(ctx.getFilesDir(), "tdlib");
        String suffix = cfgUseTestDc ? "_test" : "";
        File dbDir = new File(root, "db" + suffix);
        File filesDir = new File(root, "files" + suffix);
        dbDir.mkdirs();
        filesDir.mkdirs();

        TdApi.SetTdlibParameters params = new TdApi.SetTdlibParameters();
        params.useTestDc = cfgUseTestDc;
        params.databaseDirectory = dbDir.getAbsolutePath();
        params.filesDirectory = filesDir.getAbsolutePath();
        params.databaseEncryptionKey = getOrCreateDbKey(ctx);
        params.useFileDatabase = true;
        params.useChatInfoDatabase = true;
        params.useMessageDatabase = true;
        params.useSecretChats = false;
        params.apiId = cfgApiId;
        params.apiHash = cfgApiHash.trim();
        params.systemLanguageCode = Locale.getDefault().getLanguage();
        params.deviceModel = Build.MODEL != null ? Build.MODEL : "Android";
        params.systemVersion = Build.VERSION.RELEASE != null ? Build.VERSION.RELEASE : "14";
        params.applicationVersion = "5.2.0";

        active.send(params, res -> {
            if (res instanceof TdApi.Error) {
                TdApi.Error err = (TdApi.Error) res;
                if (err.code == 401 || (err.message != null && err.message.toLowerCase(Locale.US).contains("encryption"))) {
                    wipeOnClose = true;
                    active.send(new TdApi.Close(), r -> {});
                } else {
                    lastError = err.message != null ? err.message : "Gagal SetTdlibParameters";
                    currentStep = "Error";
                    emitAuthState();
                }
            }
        });
    }

    private void startInternal(Context ctx) {
        synchronized (lock) {
            if (client != null) {
                trySendParameters();
                return;
            }
            if (!isNativeLinked()) {
                lastError = "Native libtdjni.so tidak tersedia untuk ABI perangkat (" + Arrays.toString(Build.SUPPORTED_ABIS) + ").";
                currentStep = "NativeUnavailable";
                emitAuthState();
                return;
            }
            needParameters = false;
            parametersSent.set(false);
            restartOnClose = true;
            try {
                client = Client.create(this::onUpdate, null, null);
                TdApi.SetLogVerbosityLevel lvl = new TdApi.SetLogVerbosityLevel();
                lvl.newVerbosityLevel = 1;
                client.send(lvl, r -> {});
            } catch (Throwable t) {
                client = null;
                lastError = t.getMessage() != null ? t.getMessage() : t.getClass().getSimpleName();
                currentStep = "Error";
                emitAuthState();
                return;
            }
        }
        trySendParameters();
    }

    private TdApi.Object callSync(TdApi.Function<?> fn, long timeoutSeconds) throws Exception {
        Client active = client;
        if (active == null) throw new IllegalStateException("TDLib belum aktif.");
        CountDownLatch latch = new CountDownLatch(1);
        final TdApi.Object[] box = new TdApi.Object[1];
        active.send(fn, res -> {
            box[0] = res;
            latch.countDown();
        });
        if (!latch.await(timeoutSeconds, TimeUnit.SECONDS)) {
            throw new IOException("Permintaan TDLib timeout (" + timeoutSeconds + "s).");
        }
        TdApi.Object res = box[0];
        if (res == null) throw new IOException("Respons TDLib kosong.");
        if (res instanceof TdApi.Error) {
            TdApi.Error err = (TdApi.Error) res;
            throw new IOException("Telegram [" + err.code + "]: " + err.message);
        }
        return res;
    }

    private long resolveTargetChatId(long chatId) throws Exception {
        if (chatId != 0L) return chatId;
        if (selfChatId != 0L) return selfChatId;
        TdApi.User me = (TdApi.User) callSync(new TdApi.GetMe(), 30);
        TdApi.Chat chat = (TdApi.Chat) callSync(new TdApi.CreatePrivateChat(me.id, false), 30);
        selfChatId = chat.id;
        return selfChatId;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void start(PluginCall call) {
        String apiIdRaw = call.getString("apiId", "");
        String apiHash = call.getString("apiHash", "");
        boolean useTestDc = Boolean.TRUE.equals(call.getBoolean("useTestDc", false));
        int parsedApiId = 0;
        try {
            parsedApiId = Integer.parseInt(apiIdRaw != null ? apiIdRaw.trim() : "0");
        } catch (NumberFormatException ignored) {}

        if (parsedApiId <= 0 || apiHash == null || apiHash.trim().length() != 32) {
            call.reject("Telegram API ID (angka) & API Hash (32 karakter hex) wajib diisi.");
            return;
        }

        cfgApiId = parsedApiId;
        cfgApiHash = apiHash.trim();
        cfgUseTestDc = useTestDc;

        executor.execute(() -> {
            startInternal(getContext().getApplicationContext());
            String proxyType = call.getString("proxyType", "none");
            String proxyHost = call.getString("proxyHost", "");
            int proxyPort = 1080;
            try {
                String p = call.getString("proxyPort", "1080");
                if (p != null && !p.isEmpty()) proxyPort = Integer.parseInt(p.trim());
            } catch (NumberFormatException ignored) {}
            if (client != null && proxyHost != null && !proxyHost.trim().isEmpty()) {
                try {
                    if ("socks5".equals(proxyType)) {
                        String u = call.getString("proxyUser", "");
                        String pw = call.getString("proxyPass", "");
                        callSync(new TdApi.AddProxy(new TdApi.Proxy(proxyHost.trim(), proxyPort, new TdApi.ProxyTypeSocks5(u, pw)), true, "Nexora"), 15);
                    } else if ("mtproto".equals(proxyType)) {
                        String sec = call.getString("proxySecret", "");
                        callSync(new TdApi.AddProxy(new TdApi.Proxy(proxyHost.trim(), proxyPort, new TdApi.ProxyTypeMtproto(sec)), true, "Nexora"), 15);
                    }
                } catch (Throwable ignored) {}
            }
            call.resolve(buildStatusObject());
        });
    }

    @PluginMethod
    public void submitPhone(PluginCall call) {
        String phoneNumber = call.getString("phone", "");
        if (phoneNumber == null || phoneNumber.trim().isEmpty()) {
            call.reject("Nomor telepon wajib diisi.");
            return;
        }
        phone = phoneNumber.trim();
        executor.execute(() -> {
            try {
                callSync(new TdApi.SetAuthenticationPhoneNumber(phone, null), 45);
                call.resolve(buildStatusObject());
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void submitCode(PluginCall call) {
        String code = call.getString("code", "");
        if (code == null || code.trim().isEmpty()) {
            call.reject("Kode OTP wajib diisi.");
            return;
        }
        executor.execute(() -> {
            try {
                callSync(new TdApi.CheckAuthenticationCode(code.trim()), 45);
                call.resolve(buildStatusObject());
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void submitPassword(PluginCall call) {
        String password = call.getString("password", "");
        if (password == null || password.isEmpty()) {
            call.reject("Kata sandi 2FA wajib diisi.");
            return;
        }
        executor.execute(() -> {
            try {
                callSync(new TdApi.CheckAuthenticationPassword(password), 45);
                call.resolve(buildStatusObject());
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void requestQr(PluginCall call) {
        executor.execute(() -> {
            try {
                callSync(new TdApi.RequestQrCodeAuthentication(new long[0]), 45);
                call.resolve(buildStatusObject());
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void registerUser(PluginCall call) {
        String first = call.getString("firstName", "");
        String last = call.getString("lastName", "");
        if (first == null || first.trim().isEmpty()) {
            call.reject("Nama depan wajib diisi.");
            return;
        }
        executor.execute(() -> {
            try {
                callSync(new TdApi.RegisterUser(first.trim(), last != null ? last.trim() : "", false), 45);
                call.resolve(buildStatusObject());
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void logout(PluginCall call) {
        executor.execute(() -> {
            try {
                callSync(new TdApi.LogOut(), 45);
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void resetSession(PluginCall call) {
        executor.execute(() -> {
            wipeOnClose = true;
            Client active = client;
            if (active != null) {
                active.send(new TdApi.Close(), r -> {});
            } else {
                deleteRecursive(new File(getContext().getFilesDir(), "tdlib"));
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void testConnection(PluginCall call) {
        String apiIdRaw = call.getString("apiId", "");
        String apiHash = call.getString("apiHash", "");
        executor.execute(() -> {
            if (!isNativeLinked()) {
                JSObject out = new JSObject();
                out.put("ok", false);
                out.put("message", "Library native libtdjni.so belum tersedia untuk ABI perangkat ini.");
                call.resolve(out);
                return;
            }
            try {
                if (client == null && apiIdRaw != null && !apiIdRaw.trim().isEmpty() && apiHash != null && apiHash.trim().length() == 32) {
                    cfgApiId = Integer.parseInt(apiIdRaw.trim());
                    cfgApiHash = apiHash.trim();
                    startInternal(getContext().getApplicationContext());
                    Thread.sleep(500);
                }
                if (client != null) {
                    callSync(new TdApi.TestNetwork(), 20);
                }
                JSObject out = new JSObject();
                out.put("ok", true);
                out.put("message", "TDLib native MTProto siap (" + currentStep + ").");
                call.resolve(out);
            } catch (Exception e) {
                JSObject out = new JSObject();
                out.put("ok", false);
                out.put("message", e.getMessage());
                call.resolve(out);
            }
        });
    }

    @PluginMethod
    public void getChats(PluginCall call) {
        Integer limitObj = call.getInt("limit", 100);
        int limit = limitObj != null ? Math.max(10, Math.min(300, limitObj)) : 100;
        executor.execute(() -> {
            try {
                try {
                    callSync(new TdApi.LoadChats(new TdApi.ChatListMain(), limit), 30);
                } catch (Exception ignored) {}
                TdApi.Chats chats = (TdApi.Chats) callSync(new TdApi.GetChats(new TdApi.ChatListMain(), limit), 45);
                long selfId = 0L;
                try {
                    selfId = resolveTargetChatId(0L);
                } catch (Exception ignored) {}

                JSArray list = new JSArray();
                JSObject saved = new JSObject();
                saved.put("chatId", 0L);
                saved.put("realChatId", selfId);
                saved.put("title", "Saved Messages (Pribadi)");
                saved.put("type", "saved");
                saved.put("memberCount", 1);
                saved.put("canPost", true);
                saved.put("forumTopics", new JSArray());
                list.put(saved);

                for (long cid : chats.chatIds) {
                    if (selfId != 0L && cid == selfId) continue;
                    try {
                        TdApi.Chat c = (TdApi.Chat) callSync(new TdApi.GetChat(cid), 15);
                        String typeStr = "channel";
                        boolean canPost = false;
                        int members = 1;
                        JSArray topicsArr = new JSArray();
                        if (c.type instanceof TdApi.ChatTypeSupergroup) {
                            TdApi.ChatTypeSupergroup sgRef = (TdApi.ChatTypeSupergroup) c.type;
                            TdApi.Supergroup sg = (TdApi.Supergroup) callSync(new TdApi.GetSupergroup(sgRef.supergroupId), 15);
                            members = sg.memberCount;
                            boolean isForum = sg.isForum;
                            typeStr = isForum ? "forum" : (sgRef.isChannel ? "channel" : "supergroup");
                            if (sg.status instanceof TdApi.ChatMemberStatusCreator) {
                                canPost = true;
                            } else if (sg.status instanceof TdApi.ChatMemberStatusAdministrator) {
                                TdApi.ChatMemberStatusAdministrator adm = (TdApi.ChatMemberStatusAdministrator) sg.status;
                                canPost = !sgRef.isChannel || (adm.rights != null && adm.rights.canPostMessages);
                            } else if (sg.status instanceof TdApi.ChatMemberStatusMember) {
                                canPost = !sgRef.isChannel;
                            }
                            if (isForum) {
                                try {
                                    TdApi.ForumTopics ft = (TdApi.ForumTopics) callSync(new TdApi.GetForumTopics(cid, "", 0, 0L, 0, 50), 15);
                                    if (ft.topics != null) {
                                        for (TdApi.ForumTopic topic : ft.topics) {
                                            if (topic.info != null && topic.info.name != null) {
                                                topicsArr.put(topic.info.name);
                                            }
                                        }
                                    }
                                } catch (Exception ignored) {}
                            }
                        } else if (c.type instanceof TdApi.ChatTypeBasicGroup) {
                            typeStr = "supergroup";
                            canPost = true;
                        } else {
                            typeStr = "saved";
                            canPost = true;
                        }
                        if (!canPost) continue;

                        JSObject row = new JSObject();
                        row.put("chatId", c.id);
                        row.put("title", c.title != null && !c.title.isEmpty() ? c.title : "Chat " + c.id);
                        row.put("type", typeStr);
                        row.put("memberCount", members);
                        row.put("canPost", canPost);
                        row.put("forumTopics", topicsArr);
                        list.put(row);
                    } catch (Exception ignored) {}
                }
                JSObject result = new JSObject();
                result.put("chats", list);
                call.resolve(result);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void createPrivateChannel(PluginCall call) {
        String title = call.getString("title", "Nexora Cloud");
        String cleanTitle = title != null && !title.trim().isEmpty() ? title.trim() : "Nexora Cloud";
        executor.execute(() -> {
            try {
                TdApi.Chat created = (TdApi.Chat) callSync(
                        new TdApi.CreateNewSupergroupChat(cleanTitle, false, true, "NEXORA CLOUD private storage", null, 0, false),
                        45
                );
                JSObject res = new JSObject();
                res.put("chatId", created.id);
                res.put("title", created.title);
                res.put("type", "channel");
                res.put("canPost", true);
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void searchChat(PluginCall call) {
        String ref = call.getString("reference", "");
        if (ref == null || ref.trim().isEmpty()) {
            call.reject("Referensi chat tidak valid.");
            return;
        }
        String clean = ref.trim();
        executor.execute(() -> {
            try {
                TdApi.Chat chat;
                if (clean.matches("^-?\\d+$")) {
                    chat = (TdApi.Chat) callSync(new TdApi.GetChat(Long.parseLong(clean)), 30);
                } else {
                    String uname = clean.replace("https://t.me/", "").replace("@", "");
                    chat = (TdApi.Chat) callSync(new TdApi.SearchPublicChat(uname), 30);
                }
                JSObject res = new JSObject();
                res.put("chatId", chat.id);
                res.put("title", chat.title);
                res.put("type", "channel");
                res.put("canPost", true);
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void getChatHistory(PluginCall call) {
        long chatId = call.getLong("chatId", 0L);
        Integer limitObj = call.getInt("limit", 200);
        int maxItems = limitObj != null ? Math.max(20, Math.min(1000, limitObj)) : 200;

        executor.execute(() -> {
            try {
                long tdChatId = resolveTargetChatId(chatId);
                Set<Long> seen = new HashSet<>();
                List<TdApi.Message> collected = new ArrayList<>();
                long fromId = 0L;
                int pages = 0;
                while (pages++ < 15 && collected.size() < maxItems) {
                    TdApi.Messages page = (TdApi.Messages) callSync(new TdApi.GetChatHistory(tdChatId, fromId, 0, 100, false), 60);
                    if (page.messages == null || page.messages.length == 0) break;
                    int added = 0;
                    long minId = Long.MAX_VALUE;
                    for (TdApi.Message m : page.messages) {
                        if (m.id < minId) minId = m.id;
                        if (seen.add(m.id)) {
                            collected.add(m);
                            added++;
                        }
                    }
                    if (added == 0 || minId == Long.MAX_VALUE) break;
                    fromId = minId;
                }

                JSArray items = new JSArray();
                for (TdApi.Message msg : collected) {
                    TdApi.File tdFile = null;
                    String rawName = null;
                    String rawMime = null;
                    String captionText = "";
                    int width = 0;
                    int height = 0;
                    int durationSec = 0;

                    if (msg.content instanceof TdApi.MessageDocument) {
                        TdApi.MessageDocument md = (TdApi.MessageDocument) msg.content;
                        tdFile = md.document.document;
                        rawName = md.document.fileName;
                        rawMime = md.document.mimeType;
                        captionText = md.caption != null && md.caption.text != null ? md.caption.text : "";
                    } else if (msg.content instanceof TdApi.MessageVideo) {
                        TdApi.MessageVideo mv = (TdApi.MessageVideo) msg.content;
                        tdFile = mv.video.video;
                        rawName = mv.video.fileName;
                        rawMime = mv.video.mimeType != null && !mv.video.mimeType.isEmpty() ? mv.video.mimeType : "video/mp4";
                        width = mv.video.width;
                        height = mv.video.height;
                        durationSec = mv.video.duration;
                        captionText = mv.caption != null && mv.caption.text != null ? mv.caption.text : "";
                    } else if (msg.content instanceof TdApi.MessageAudio) {
                        TdApi.MessageAudio ma = (TdApi.MessageAudio) msg.content;
                        tdFile = ma.audio.audio;
                        rawName = ma.audio.fileName;
                        rawMime = ma.audio.mimeType != null && !ma.audio.mimeType.isEmpty() ? ma.audio.mimeType : "audio/mpeg";
                        durationSec = ma.audio.duration;
                        captionText = ma.caption != null && ma.caption.text != null ? ma.caption.text : "";
                    } else if (msg.content instanceof TdApi.MessagePhoto) {
                        TdApi.MessagePhoto mp = (TdApi.MessagePhoto) msg.content;
                        if (mp.photo != null && mp.photo.sizes != null && mp.photo.sizes.length > 0) {
                            TdApi.PhotoSize best = mp.photo.sizes[0];
                            for (TdApi.PhotoSize ps : mp.photo.sizes) {
                                if ((long) ps.width * ps.height > (long) best.width * best.height) best = ps;
                            }
                            tdFile = best.photo;
                            width = best.width;
                            height = best.height;
                        }
                        rawName = "photo-" + msg.id + ".jpg";
                        rawMime = "image/jpeg";
                        captionText = mp.caption != null && mp.caption.text != null ? mp.caption.text : "";
                    }

                    if (tdFile == null) continue;

                    String capFolder = null;
                    String capFile = null;
                    String capSha = "";
                    for (String rawLine : captionText.split("\n")) {
                        String line = rawLine.trim();
                        if (line.startsWith("Folder:")) {
                            String v = line.substring("Folder:".length()).trim().replaceAll("^/+|/+$", "");
                            capFolder = "-".equals(v) ? "" : v;
                        } else if (line.startsWith("File:")) {
                            capFile = line.substring("File:".length()).trim();
                        } else if (line.startsWith("SHA256:")) {
                            capSha = line.substring("SHA256:".length()).trim();
                        }
                    }

                    String fileName = (capFile != null && !capFile.isEmpty()) ? capFile
                            : (rawName != null && !rawName.isEmpty() ? rawName : "telegram-file-" + msg.id);
                    long sizeBytes = tdFile.size > 0L ? tdFile.size : tdFile.expectedSize;
                    String localPath = tdFile.local != null && tdFile.local.isDownloadingCompleted ? tdFile.local.path : "";

                    JSObject item = new JSObject();
                    item.put("messageId", msg.id);
                    item.put("fileId", tdFile.id);
                    item.put("chatId", chatId);
                    item.put("name", fileName);
                    item.put("mime", rawMime != null ? rawMime : "application/octet-stream");
                    item.put("sizeBytes", sizeBytes);
                    item.put("dateMs", msg.date * 1000L);
                    item.put("folder", capFolder != null ? capFolder : "");
                    item.put("sha256", capSha);
                    item.put("width", width);
                    item.put("height", height);
                    item.put("durationSec", durationSec);
                    item.put("localPath", localPath);
                    items.put(item);
                }

                JSObject res = new JSObject();
                res.put("items", items);
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void uploadFile(PluginCall call) {
        long chatId = call.getLong("chatId", 0L);
        String contentUri = call.getString("contentUri", "");
        String base64Data = call.getString("base64Data", "");
        String fileName = call.getString("fileName", "upload.bin");
        String folder = call.getString("folder", "");
        String sha256Arg = call.getString("sha256", "");
        String transferId = call.getString("transferId", "tx_" + System.currentTimeMillis());

        executor.execute(() -> {
            File stageDir = new File(getContext().getCacheDir(), "td_upload_stage");
            stageDir.mkdirs();
            String safeName = (fileName != null && !fileName.isEmpty() ? fileName : "file.bin").replaceAll("[\\\\/:*?\"<>|]", "_");
            File tempFile = new File(stageDir, System.currentTimeMillis() + "_" + safeName);

            try {
                long tdChatId = resolveTargetChatId(chatId);
                MessageDigest md = MessageDigest.getInstance("SHA-256");

                if (contentUri != null && !contentUri.isEmpty()) {
                    Uri uri = Uri.parse(contentUri);
                    try (InputStream in = getContext().getContentResolver().openInputStream(uri);
                         OutputStream out = new FileOutputStream(tempFile)) {
                        if (in == null) throw new IOException("Tidak dapat membuka berkas lokal.");
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            out.write(buf, 0, n);
                            md.update(buf, 0, n);
                        }
                    }
                } else if (base64Data != null && !base64Data.isEmpty()) {
                    byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                    md.update(bytes);
                    try (FileOutputStream out = new FileOutputStream(tempFile)) {
                        out.write(bytes);
                    }
                } else {
                    throw new IllegalArgumentException("Sumber data unggahan kosong.");
                }

                String shaHex = sha256Arg != null && !sha256Arg.isEmpty() ? sha256Arg : toHex(md.digest());
                String cleanFolder = folder != null ? folder.trim().replaceAll("^/+|/+$", "") : "";
                String caption = "NEXORA CLOUD\nFolder: " + (cleanFolder.isEmpty() ? "/" : cleanFolder)
                        + "\nFile: " + safeName
                        + "\nSHA256: " + shaHex;

                TdApi.InputDocument doc = new TdApi.InputDocument(new TdApi.InputFileLocal(tempFile.getAbsolutePath()), null, false);
                TdApi.InputMessageDocument content = new TdApi.InputMessageDocument(doc, new TdApi.FormattedText(caption, new TdApi.TextEntity[0]));
                TdApi.Message pending = (TdApi.Message) callSync(new TdApi.SendMessage(tdChatId, null, null, null, null, content), 60);

                int docFileId = 0;
                if (pending.content instanceof TdApi.MessageDocument) {
                    docFileId = ((TdApi.MessageDocument) pending.content).document.document.id;
                }
                SendWaiter waiter = new SendWaiter(docFileId, transferId);
                sendWaiters.put(pending.id, waiter);
                SendOutcome early = earlyOutcomes.remove(pending.id);
                if (early != null) waiter.finish(early);

                try {
                    boolean done = waiter.latch.await(2, TimeUnit.HOURS);
                    if (!done) throw new IOException("Unggahan Telegram timeout.");
                } finally {
                    sendWaiters.remove(pending.id);
                }

                if (waiter.outcome == null) throw new IOException("Status unggahan Telegram tidak diketahui.");
                if (waiter.outcome.error != null) throw new IOException(waiter.outcome.error);

                TdApi.Message sentMsg = waiter.outcome.message;
                int finalFileId = docFileId;
                if (sentMsg != null && sentMsg.content instanceof TdApi.MessageDocument) {
                    finalFileId = ((TdApi.MessageDocument) sentMsg.content).document.document.id;
                }

                JSObject res = new JSObject();
                res.put("messageId", sentMsg != null ? sentMsg.id : pending.id);
                res.put("fileId", finalFileId);
                res.put("sha256", shaHex);
                res.put("sizeBytes", tempFile.length());
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage());
            } finally {
                // Keep a short cleanup delay only after send finished
                tempFile.delete();
            }
        });
    }

    @PluginMethod
    public void downloadFile(PluginCall call) {
        Integer fileIdObj = call.getInt("fileId", 0);
        int fileId = fileIdObj != null ? fileIdObj : 0;
        String fileName = call.getString("fileName", "nexora-file");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        boolean saveToDownloads = Boolean.TRUE.equals(call.getBoolean("saveToDownloads", false));
        String transferId = call.getString("transferId", "dl_" + fileId);

        if (fileId <= 0) {
            call.reject("TDLib fileId tidak valid.");
            return;
        }

        executor.execute(() -> {
            activeTransferIds.put(fileId, transferId);
            try {
                TdApi.File tdFile = (TdApi.File) callSync(new TdApi.DownloadFile(fileId, 32, 0L, 0L, true), 3600);
                String localPath = tdFile.local != null ? tdFile.local.path : "";
                if (localPath == null || localPath.isEmpty()) {
                    throw new IOException("Berkas hasil unduhan TDLib belum tersedia di disk.");
                }
                File f = new File(localPath);
                if (!f.isFile()) throw new IOException("Berkas TDLib tidak ditemukan: " + localPath);

                String savedUri = "";
                if (saveToDownloads) {
                    savedUri = copyFileToDownloads(getContext(), f, fileName, mimeType);
                }

                JSObject res = new JSObject();
                res.put("localPath", f.getAbsolutePath());
                res.put("fileUri", Uri.fromFile(f).toString());
                res.put("downloadsUri", savedUri);
                res.put("sizeBytes", f.length());
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage());
            } finally {
                activeTransferIds.remove(fileId);
            }
        });
    }

    @PluginMethod
    public void peekFileHeader(PluginCall call) {
        Integer fileIdObj = call.getInt("fileId", 0);
        int fileId = fileIdObj != null ? fileIdObj : 0;
        Integer headerBytesObj = call.getInt("headerBytes", 65536);
        int headerBytes = headerBytesObj != null ? Math.max(64, Math.min(262144, headerBytesObj)) : 65536;

        if (fileId <= 0) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("error", "TDLib fileId tidak valid.");
            call.resolve(out);
            return;
        }

        executor.execute(() -> {
            try {
                TdApi.File tdFile = (TdApi.File) callSync(new TdApi.GetFile(fileId), 15);
                boolean hasChunk = tdFile.local != null
                        && tdFile.local.path != null
                        && !tdFile.local.path.isEmpty()
                        && (tdFile.local.isDownloadingCompleted || tdFile.local.downloadedSize >= 64L);
                if (!hasChunk) {
                    tdFile = (TdApi.File) callSync(new TdApi.DownloadFile(fileId, 32, 0L, (long) headerBytes, true), 25);
                }

                String localPath = tdFile.local != null ? tdFile.local.path : "";
                boolean isComplete = tdFile.local != null && tdFile.local.isDownloadingCompleted;
                long dlSize = tdFile.local != null ? tdFile.local.downloadedSize : 0L;
                if (localPath == null || localPath.isEmpty()) {
                    JSObject out = new JSObject();
                    out.put("ok", false);
                    out.put("error", "Chunk awal TDLib belum tersedia.");
                    call.resolve(out);
                    return;
                }

                File f = new File(localPath);
                if (!f.isFile() || (!isComplete && dlSize < 32L) || f.length() < 32L) {
                    JSObject out = new JSObject();
                    out.put("ok", false);
                    out.put("error", "Chunk awal TDLib belum mencapai 32 byte.");
                    call.resolve(out);
                    return;
                }

                byte[] buf = new byte[Math.min(headerBytes, (int) f.length())];
                int totalRead = 0;
                try (InputStream in = new FileInputStream(f)) {
                    while (totalRead < buf.length) {
                        int n = in.read(buf, totalRead, buf.length - totalRead);
                        if (n <= 0) break;
                        totalRead += n;
                    }
                }

                if (totalRead < 32) {
                    JSObject out = new JSObject();
                    out.put("ok", false);
                    out.put("error", "Pembacaan header TDLib kurang dari 32 byte.");
                    call.resolve(out);
                    return;
                }

                JSObject res = new JSObject();
                res.put("ok", true);
                res.put("base64Data", Base64.encodeToString(buf, 0, totalRead, Base64.NO_WRAP));
                res.put("bytesRead", totalRead);
                res.put("isComplete", isComplete);
                res.put("localPath", f.getAbsolutePath());
                call.resolve(res);
            } catch (Exception e) {
                JSObject out = new JSObject();
                out.put("ok", false);
                out.put("error", e.getMessage() != null ? e.getMessage() : "Gagal mengunduh chunk TDLib.");
                call.resolve(out);
            }
        });
    }

    @PluginMethod
    public void deleteMessages(PluginCall call) {
        long chatId = call.getLong("chatId", 0L);
        JSArray idsArr = call.getArray("messageIds");
        if (idsArr == null || idsArr.length() == 0) {
            call.resolve();
            return;
        }
        executor.execute(() -> {
            try {
                long tdChatId = resolveTargetChatId(chatId);
                long[] ids = new long[idsArr.length()];
                for (int i = 0; i < idsArr.length(); i++) {
                    ids[i] = idsArr.getLong(i);
                }
                callSync(new TdApi.DeleteMessages(tdChatId, ids, true), 45);
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    private static String copyFileToDownloads(Context ctx, File src, String fileName, String mimeType) throws IOException {
        String safeName = (fileName != null && !fileName.isEmpty()) ? fileName : src.getName();
        String mime = (mimeType != null && !mimeType.isEmpty()) ? mimeType : "application/octet-stream";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
            cv.put(MediaStore.Downloads.MIME_TYPE, mime);
            cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Nexora Cloud");
            ContentResolver cr = ctx.getContentResolver();
            Uri outUri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (outUri == null) throw new IOException("Gagal membuat file di Downloads.");
            try (InputStream in = new FileInputStream(src); OutputStream out = cr.openOutputStream(outUri)) {
                if (out == null) throw new IOException("Gagal membuka output stream Downloads.");
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            }
            return outUri.toString();
        } else {
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Nexora Cloud");
            dir.mkdirs();
            File dst = new File(dir, safeName);
            try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            }
            return Uri.fromFile(dst).toString();
        }
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        File[] children = f.listFiles();
        if (children != null) {
            for (File c : children) deleteRecursive(c);
        }
        f.delete();
    }
}
