package il.mymortgai.mashkantapro;

import android.os.Bundle;
import android.view.WindowManager;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        SplashScreen.installSplashScreen(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        registerPlugin(DeviceVaultPlugin.class);
        super.onCreate(state);
    }
}
