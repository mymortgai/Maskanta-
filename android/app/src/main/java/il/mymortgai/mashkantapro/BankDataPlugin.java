package il.mymortgai.mashkantapro;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

@CapacitorPlugin(name = "BankData")
public final class BankDataPlugin extends Plugin {
    private static final String ORIGIN = "https://www.boi.org.il";
    private static final int MAX_BYTES = 2 * 1024 * 1024;
    private final ExecutorService requests = Executors.newFixedThreadPool(2);

    @PluginMethod
    public void readCache(PluginCall call) {
        var prefs = getContext().getSharedPreferences("boi_public_data", Context.MODE_PRIVATE);
        call.resolve(new JSObject().put("data", prefs.getString("snapshot", "")));
    }

    @PluginMethod
    public void writeCache(PluginCall call) {
        String data = call.getString("data", "");
        if (data.length() > 4096) {
            call.reject("Bank data cache exceeds size limit");
            return;
        }
        var prefs = getContext().getSharedPreferences("boi_public_data", Context.MODE_PRIVATE);
        if (prefs.edit().putString("snapshot", data).commit()) call.resolve();
        else call.reject("Bank data cache could not be saved");
    }

    @PluginMethod
    public void ratePage(PluginCall call) {
        page(call, "/");
    }

    @PluginMethod
    public void directivePage(PluginCall call) {
        page(call, "/18044?culture=he");
    }

    @PluginMethod
    public void directiveHash(PluginCall call) {
        String path = call.getString("path", "");
        if (!path.matches("/media/[a-zA-Z0-9_-]{1,40}/[a-zA-Z0-9_-]{1,100}\\.pdf")) {
            call.reject("Unrecognized Bank of Israel document path");
            return;
        }
        requests.execute(() -> {
            try {
                byte[] bytes = download(path);
                if (bytes.length < 5 || !new String(bytes, 0, 5, StandardCharsets.US_ASCII).equals("%PDF-")) {
                    throw new IllegalStateException("Expected PDF");
                }
                byte[] digest = MessageDigest.getInstance("SHA-256").digest(bytes);
                StringBuilder hex = new StringBuilder(64);
                for (byte value : digest) {
                    hex.append(Character.forDigit((value >> 4) & 15, 16));
                    hex.append(Character.forDigit(value & 15, 16));
                }
                call.resolve(new JSObject().put("sha256", hex.toString()));
            } catch (Exception error) {
                call.reject("Bank of Israel document could not be verified");
            }
        });
    }

    private void page(PluginCall call, String path) {
        requests.execute(() -> {
            try {
                call.resolve(new JSObject().put("html", new String(download(path), StandardCharsets.UTF_8)));
            } catch (Exception error) {
                call.reject("Bank of Israel page is unavailable");
            }
        });
    }

    private static byte[] download(String path) throws Exception {
        HttpsURLConnection connection = (HttpsURLConnection) new URL(ORIGIN + path).openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(6000);
            connection.setReadTimeout(6000);
            connection.setUseCaches(false);
            connection.setRequestMethod("GET");
            connection.setRequestProperty("User-Agent", "Mashkanta-PRO");
            if (connection.getResponseCode() != 200 || connection.getContentLength() > MAX_BYTES) {
                throw new IllegalStateException("Unexpected Bank of Israel response");
            }
            try (var in = connection.getInputStream(); var result = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                for (int count; (count = in.read(buffer)) != -1;) {
                    if (result.size() + count > MAX_BYTES) throw new IllegalStateException("Response too large");
                    result.write(buffer, 0, count);
                }
                return result.toByteArray();
            }
        } finally {
            connection.disconnect();
        }
    }

    @Override
    protected void handleOnDestroy() {
        requests.shutdownNow();
    }
}
