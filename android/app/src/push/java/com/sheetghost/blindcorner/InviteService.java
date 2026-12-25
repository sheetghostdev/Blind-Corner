package com.sheetghost.blindcorner;

import androidx.annotation.NonNull;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** Firebase's way in. While the app is in the background the system shows the notification by itself and this is not called. */
public class InviteService extends FirebaseMessagingService {
    @Override
    public void onRegistered(@NonNull String installationId) {
        Push.fid(installationId);
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        if ("inv".equals(message.getData().get("k"))) Push.came();
    }
}
