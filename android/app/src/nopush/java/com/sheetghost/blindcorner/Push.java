package com.sheetghost.blindcorner;

import android.app.Activity;
import android.content.Intent;
import android.webkit.WebView;

/** Stands in for src/push when the app is built without Firebase values: no notifications, nothing in the page's reach. */
final class Push {
    Push(Activity a, WebView w) { }
    void intent(Intent i) { }
    void result(int code) { }
}
