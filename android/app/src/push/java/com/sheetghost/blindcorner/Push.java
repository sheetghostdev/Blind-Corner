package com.sheetghost.blindcorner;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.google.firebase.messaging.FirebaseMessaging;

import java.lang.ref.WeakReference;

/**
 * Invites as notifications. Built in only when the build has Firebase values (see build.gradle).
 * The page decides (s9.js): it calls BCPush.get / ask / off / set and hears back through window.bcPush and window.bcInvite.
 * What a notification carries is only a reason to ask our own service: the page joins nothing that the service does not confirm.
 */
final class Push {
    private static final String CHANNEL = "invites";
    private static final int ASK = 71;
    private static WeakReference<Push> live = new WeakReference<>(null);

    private final Activity act;
    private final WebView web;
    private final NotificationManager nm;
    private boolean ready;      // the page is up and listening
    private String tap = "";    // room of the notification that was tapped, until the page has it

    Push(Activity a, WebView w) {
        act = a;
        web = w;
        nm = a.getSystemService(NotificationManager.class);
        live = new WeakReference<>(this);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Invites", NotificationManager.IMPORTANCE_HIGH));
        web.addJavascriptInterface(new Object() {
            /** The page is there. want = the player has notifications on: register again, as Google asks for at every start. */
            @JavascriptInterface public void get(boolean want) {
                act.runOnUiThread(() -> { ready = true; deliver(); if (want) register(); });
            }
            /** The player said yes in the game: now the system may ask. */
            @JavascriptInterface public void ask() {
                act.runOnUiThread(() -> {
                    if (nm.areNotificationsEnabled() || Build.VERSION.SDK_INT < 33) register();
                    else act.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, ASK);
                });
            }
            @JavascriptInterface public void off() {
                act.runOnUiThread(() -> { try { FirebaseMessaging.getInstance().unregister(); } catch (RuntimeException e) { /* never registered */ } });
            }
            @JavascriptInterface public void set() {
                act.runOnUiThread(() -> act.startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, act.getPackageName())));
            }
        }, "BCPush");
        intent(a.getIntent());
    }

    /** A tapped notification opens the app with the message's data in the intent. */
    void intent(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0 || !"inv".equals(i.getStringExtra("k"))) return;
        i.removeExtra("k");
        tap = clean(i.getStringExtra("r"), "[^a-z0-9]", 10);
        deliver();
    }

    /** The system's question was answered. */
    void result(int code) {
        if (code == ASK) register();
    }

    private void register() {
        if (!nm.areNotificationsEnabled()) { js("bcPush", "{st:'no'}"); return; }
        try {
            FirebaseMessaging.getInstance().register().addOnFailureListener(e -> js("bcPush", "{st:'err'}"));
        } catch (RuntimeException e) {
            js("bcPush", "{st:'err'}");
        }
    }

    private void deliver() {
        if (!ready || tap.isEmpty()) return;
        js("bcInvite", "{tap:1,r:'" + tap + "'}");
        tap = "";
    }

    private void js(String fn, String arg) {
        act.runOnUiThread(() -> web.evaluateJavascript("window." + fn + "&&window." + fn + "(" + arg + ")", null));
    }

    private static String clean(String s, String not, int max) {
        String t = s == null ? "" : s.replaceAll(not, "");
        return t.length() > max ? t.substring(0, max) : t;
    }

    // ---- from InviteService, on a thread of its own
    static void fid(String id) {
        Push p = live.get();
        String f = clean(id, "[^A-Za-z0-9_-]", 64);
        if (p != null && !f.isEmpty()) p.js("bcPush", "{st:'on',os:'a',fid:'" + f + "'}");
    }

    /** An invite came while the game is on screen: nothing is shown by the system, the page asks the service and shows it its own way. */
    static void came() {
        Push p = live.get();
        if (p != null) p.js("bcInvite", "{}");
    }
}
