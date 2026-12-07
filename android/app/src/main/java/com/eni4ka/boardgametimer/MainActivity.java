package com.eni4ka.boardgametimer;

import android.os.Bundle;
import android.provider.Settings;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;
import com.google.firebase.analytics.FirebaseAnalytics;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Экран не гаснет, пока таймер открыт
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // Роботы предварительной проверки Google Play (Firebase Test Lab) устанавливают каждую тестовую сборку
        // и прокликивают интерфейс. Их не считаем: иначе они искажают метрики.
        if ("true".equals(Settings.System.getString(getContentResolver(), "firebase.test.lab"))) {
            FirebaseAnalytics.getInstance(this).setAnalyticsCollectionEnabled(false);
        }
    }
}
