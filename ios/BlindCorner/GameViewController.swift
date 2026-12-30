import StoreKit
import UIKit
import WebKit

/// Full-screen, landscape host for the bundled Blind Corner page.
/// Mirrors the Android wrapper (android/.../MainActivity.java):
///  - page bundled in the app, loaded from a fixed local origin
///  - " BlindCornerApp" added to the user agent (the page checks for it)
///  - window.BCNative.share(text) opens the system share sheet
///  - window.BCApp.review() asks iOS for its own rating window (the Play build of Android has the same call)
///  - screen kept awake (SceneDelegate), system bars hidden
final class GameViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {

    static let scheme = "blindcorner"
    static let startURL = URL(string: "blindcorner://localhost/index.html")!
    static let background = UIColor(red: 0x16 / 255.0, green: 0x21 / 255.0, blue: 0x1C / 255.0, alpha: 1)
    private static let bridgeName = "bcNative"

    private var webView: WKWebView!
    private var schemeHandler: BundleSchemeHandler?

    /// The page says when the screen has to stay on (a match, waiting for friends). In the menus the phone may sleep.
    static var keepAwake = true

    // Injected before the page's own scripts run. Gives the page the same
    // BCNative.share(text) call the Android app provides, and a
    // navigator.vibrate stand-in (iOS WebKit has none) that plays haptics.
    private static let bridgeJS = """
    (function () {
      if (window.BCNative) return;
      function post(m) { try { window.webkit.messageHandlers.\(bridgeName).postMessage(m); } catch (e) {} }
      window.BCNative = { share: function (t) { post({ type: 'share', text: String(t) }); }, awake: function (on) { post({ type: 'awake', on: !!on }); } };
      window.BCApp = { review: function () { post({ type: 'review' }); } };
      if (!('vibrate' in navigator)) {
        try {
          navigator.vibrate = function (p) {
            var pattern = Array.isArray(p), ms = 0;
            if (pattern) { for (var i = 0; i < p.length; i += 2) ms += (+p[i] || 0); } else { ms = +p || 0; }
            if (ms > 0) post({ type: 'vibrate', ms: ms, pattern: pattern });
            return true;
          };
        } catch (e) {}
      }
    })();
    """

    override func loadView() {
        let config = WKWebViewConfiguration()
        let handler = BundleSchemeHandler(folder: "Web")
        schemeHandler = handler
        config.setURLSchemeHandler(handler, forURLScheme: Self.scheme)
        config.websiteDataStore = .default()          // persistent localStorage
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        // Same user agent as Safari's web view plus " BlindCornerApp", like Android.
        let appName = config.applicationNameForUserAgent ?? ""
        config.applicationNameForUserAgent = appName.isEmpty ? "BlindCornerApp" : appName + " BlindCornerApp"

        let content = config.userContentController
        content.add(WeakScriptMessageHandler(self), name: Self.bridgeName)
        content.addUserScript(WKUserScript(source: Self.bridgeJS, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #if BC_PUSH
        content.addUserScript(WKUserScript(source: Push.bridgeJS, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif

        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsLinkPreview = false
        web.allowsBackForwardNavigationGestures = false
        web.isOpaque = false
        web.backgroundColor = Self.background
        web.underPageBackgroundColor = Self.background

        // The page uses viewport-fit=cover and env(safe-area-inset-*), so the
        // web view covers the whole screen and WebKit reports the notch and
        // home-indicator insets to CSS. No automatic content insets.
        let scroll = web.scrollView
        scroll.backgroundColor = Self.background
        scroll.contentInsetAdjustmentBehavior = .never
        scroll.bounces = false                         // no rubber-band
        scroll.alwaysBounceVertical = false
        scroll.alwaysBounceHorizontal = false
        scroll.bouncesZoom = false
        scroll.minimumZoomScale = 1
        scroll.maximumZoomScale = 1
        scroll.pinchGestureRecognizer?.isEnabled = false   // no pinch zoom
        scroll.showsVerticalScrollIndicator = false
        scroll.showsHorizontalScrollIndicator = false

        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif

        webView = web
        view = web
        #if BC_PUSH
        Push.shared.web = web
        #endif
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        NotificationCenter.default.addObserver(
            self, selector: #selector(keyboardDidHide),
            name: UIResponder.keyboardDidHideNotification, object: nil)
        webView.load(URLRequest(url: Self.startURL))
    }

    // After typing a name or room code, put the fixed-position page back in place.
    @objc private func keyboardDidHide() {
        webView.scrollView.setContentOffset(.zero, animated: false)
    }

    // MARK: Full-screen game presentation

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }

    // MARK: Bridge (window.BCNative and navigator.vibrate)

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == Self.bridgeName,
              message.frameInfo.securityOrigin.protocol == Self.scheme,
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }
        switch type {
        case "share":
            if let text = body["text"] as? String { share(text) }
        case "vibrate":
            let ms = (body["ms"] as? NSNumber)?.doubleValue ?? 0
            let pattern = (body["pattern"] as? NSNumber)?.boolValue ?? false
            haptic(ms: ms, pattern: pattern)
        case "awake":
            Self.keepAwake = (body["on"] as? NSNumber)?.boolValue ?? true
            UIApplication.shared.isIdleTimerDisabled = Self.keepAwake
        case "review":
            askForReview()
        #if BC_PUSH
        case "push":
            Push.shared.page(body["do"] as? String ?? "", want: (body["want"] as? NSNumber)?.boolValue ?? false)
        #endif
        default:
            break
        }
    }

    private func share(_ text: String) {
        guard presentedViewController == nil else { return }
        let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
        if let popover = sheet.popoverPresentationController {   // iPad
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        present(sheet, animated: true)
    }

    // Apple's own rating window. iOS decides whether it shows (never in TestFlight, always in a debug build) and does not say what came of it.
    // AppStore.requestReview(in:) needs iOS 16, which is also the oldest version this app runs on (project.yml), so there is no older way beside it.
    private func askForReview() {
        guard presentedViewController == nil, let scene = view.window?.windowScene,
              scene.activationState == .foregroundActive else { return }
        AppStore.requestReview(in: scene)
    }

    private func haptic(ms: Double, pattern: Bool) {
        if pattern || ms > 50 {
            UINotificationFeedbackGenerator().notificationOccurred(.error)
        } else {
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        }
    }

    // MARK: Navigation: the game stays in the app, real links open in Safari

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url, let scheme = url.scheme?.lowercased() else {
            decisionHandler(.cancel)
            return
        }
        if scheme == Self.scheme || scheme == "about" || scheme == "blob" || scheme == "data" {
            decisionHandler(.allow)
            return
        }
        let isMainFrame = navigationAction.targetFrame?.isMainFrame ?? true
        if isMainFrame {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
        } else {
            decisionHandler(.allow)
        }
    }

    // target="_blank" and window.open: open in Safari, never a second web view.
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url, let scheme = url.scheme?.lowercased(), scheme != Self.scheme {
            UIApplication.shared.open(url)
        }
        return nil
    }

    // If iOS kills the web content process (memory pressure), reload the game.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView.url == nil {
            webView.load(URLRequest(url: Self.startURL))
        } else {
            webView.reload()
        }
    }

    // MARK: JavaScript alert/confirm (the page does not use them today)

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping @MainActor @Sendable () -> Void
    ) {
        guard presentedViewController == nil else { completionHandler(); return }
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping @MainActor @Sendable (Bool) -> Void
    ) {
        guard presentedViewController == nil else { completionHandler(false); return }
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
}

/// WKUserContentController keeps its message handlers alive; this proxy stops
/// that from keeping the view controller alive too.
final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}
