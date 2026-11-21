package il.mymortgai.mashkantapro;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.hardware.biometrics.BiometricManager.Authenticators;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.CancellationSignal;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "DeviceVault")
public class DeviceVaultPlugin extends Plugin {
    private static final int MAX_BYTES = 4 * 1024 * 1024;
    private static final int MAX_VAULT_BYTES = 1024 * 1024;
    private volatile boolean unlocked;
    private volatile boolean picking;
    private volatile CancellationSignal authentication;
    private VaultDatabase database;

    @Override
    public void load() {
        database = new VaultDatabase(getContext());
    }

    @PluginMethod
    public void unlock(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (authentication != null) {
                call.reject("כבר מתבצע אימות מכשיר.");
                return;
            }
            KeyguardManager keyguard = getContext().getSystemService(KeyguardManager.class);
            if (!keyguard.isDeviceSecure()) {
                call.reject("יש להגדיר קוד נעילה או אמצעי אימות בהגדרות Android.");
                return;
            }
            CancellationSignal signal = new CancellationSignal();
            authentication = signal;
            try {
                new BiometricPrompt.Builder(getActivity())
                    .setTitle("פתיחת התיקים השמורים")
                    .setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG | Authenticators.DEVICE_CREDENTIAL)
                    .build().authenticate(signal, getActivity().getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                            if (authentication != signal) {
                                call.reject("האימות הופסק.");
                                return;
                            }
                            authentication = null;
                            unlocked = true;
                            call.resolve();
                        }

                        @Override
                        public void onAuthenticationError(int code, CharSequence message) {
                            if (authentication == signal) authentication = null;
                            call.reject("אימות המכשיר בוטל או לא הצליח.");
                        }
                    });
            } catch (RuntimeException error) {
                authentication = null;
                call.reject("לא ניתן להפעיל את אימות המכשיר.");
            }
        });
    }

    @PluginMethod
    public void lock(PluginCall call) {
        closeSession();
        call.resolve();
    }

    @Override
    protected void handleOnStop() {
        if (!picking && authentication == null) closeSession();
    }

    @Override
    protected void handleOnResume() {
        if (getContext().getSystemService(KeyguardManager.class).isDeviceLocked()) closeSession();
    }

    private void closeSession() {
        boolean wasUnlocked = unlocked;
        unlocked = false;
        CancellationSignal signal = authentication;
        authentication = null;
        if (signal != null) signal.cancel();
        if (wasUnlocked || signal != null) notifyListeners("locked", new JSObject());
    }

    private boolean requireUnlocked(PluginCall call) {
        if (unlocked && !getContext().getSystemService(KeyguardManager.class).isDeviceLocked()) return true;
        call.reject("התיקים נעולים. יש לבצע אימות מחדש.");
        return false;
    }

    @PluginMethod
    public void read(PluginCall call) {
        if (!requireUnlocked(call)) return;
        try {
            String data = database.read();
            if (!requireUnlocked(call)) return;
            JSObject result = new JSObject();
            if (data != null) result.put("data", data);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("לא ניתן לקרוא את מסד התיקים.");
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        if (!requireUnlocked(call)) return;
        String data = call.getString("data");
        if (data == null || data.getBytes(StandardCharsets.UTF_8).length > MAX_VAULT_BYTES) {
            call.reject("נתוני התיקים גדולים מדי.");
            return;
        }
        try {
            database.write(data);
            call.resolve();
        } catch (Exception error) {
            call.reject("שמירת התיקים נכשלה.");
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        if (!requireUnlocked(call)) return;
        try {
            database.clear();
            call.resolve();
        } catch (Exception error) {
            call.reject("מחיקת התיקים נכשלה.");
        }
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        if (!requireUnlocked(call)) return;
        String content = call.getString("content");
        if (content == null || content.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            call.reject("הקובץ גדול מדי.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json").putExtra(Intent.EXTRA_TITLE, call.getString("name", "mashkanta-backup.json"));
        pick(call, intent, "saveResult");
    }

    @PluginMethod
    public void chooseFile(PluginCall call) {
        if (!requireUnlocked(call)) return;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        pick(call, intent, "readResult");
    }

    private void pick(PluginCall call, Intent intent, String callback) {
        if (picking) {
            call.reject("כבר נפתחה בחירת קובץ.");
            return;
        }
        picking = true;
        try {
            startActivityForResult(call, intent, callback);
        } catch (RuntimeException error) {
            picking = false;
            call.reject("לא ניתן לפתוח את בוחר הקבצים.");
        }
    }

    private Uri selectedUri(ActivityResult result) {
        return result.getResultCode() == Activity.RESULT_OK && result.getData() != null
            ? result.getData().getData() : null;
    }

    @ActivityCallback
    private void saveResult(PluginCall call, ActivityResult result) {
        picking = false;
        if (call == null || !requireUnlocked(call)) return;
        Uri uri = selectedUri(result);
        if (uri == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        getBridge().execute(() -> {
            if (!requireUnlocked(call)) return;
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IllegalStateException();
                out.write(call.getString("content", "").getBytes(StandardCharsets.UTF_8));
            } catch (Exception error) {
                call.reject("כתיבת הקובץ ליעד שנבחר נכשלה.");
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        });
    }

    @ActivityCallback
    private void readResult(PluginCall call, ActivityResult result) {
        picking = false;
        if (call == null || !requireUnlocked(call)) return;
        Uri uri = selectedUri(result);
        if (uri == null) {
            call.resolve();
            return;
        }
        getBridge().execute(() -> {
            if (!requireUnlocked(call)) return;
            try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                if (in == null) throw new IllegalStateException();
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                for (int count; (count = in.read(buffer)) != -1;) {
                    if (bytes.size() + count > MAX_BYTES) throw new IllegalStateException();
                    bytes.write(buffer, 0, count);
                }
                if (!requireUnlocked(call)) return;
                call.resolve(new JSObject().put("content", bytes.toString(StandardCharsets.UTF_8.name())));
            } catch (Exception error) {
                call.reject("לא ניתן לקרוא את הקובץ, או שהקובץ גדול מדי.");
            }
        });
    }
}
