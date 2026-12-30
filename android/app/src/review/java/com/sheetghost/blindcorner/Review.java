package com.sheetghost.blindcorner;

import android.app.Activity;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

/**
 * Google Play's own rating window. Only in the Play build (see build.gradle).
 * The page calls BCApp.review() after something good (s9.js, rqTick). Google decides whether anything shows, and never says what came of it.
 */
final class Review {
    private final Activity act;

    Review(Activity a, WebView w) {
        act = a;
        w.addJavascriptInterface(new Object() {
            @JavascriptInterface public void review() {
                act.runOnUiThread(() -> ask());
            }
        }, "BCApp");
    }

    private void ask() {
        try {
            ReviewManager m = ReviewManagerFactory.create(act);
            m.requestReviewFlow().addOnCompleteListener(t -> {
                if (t.isSuccessful() && !act.isFinishing() && !act.isDestroyed()) m.launchReviewFlow(act, t.getResult());
            });
        } catch (RuntimeException e) {
            // no Play Store on this phone: nothing happens
        }
    }
}
