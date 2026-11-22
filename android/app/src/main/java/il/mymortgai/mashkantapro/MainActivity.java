package il.mymortgai.mashkantapro;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(DeviceVaultPlugin.class);
        registerPlugin(BankDataPlugin.class);
        super.onCreate(state);
    }
}
