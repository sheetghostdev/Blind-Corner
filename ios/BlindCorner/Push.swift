// Invites as notifications. Empty unless the build is made with IOS_PUSH=1 (ios/push.yml sets BC_PUSH), so the normal build has nothing of this and no Firebase.
#if BC_PUSH
import FirebaseCore
import FirebaseMessaging
import UIKit
import UserNotifications
import WebKit

/// The page decides (s9.js): it calls BCPush.get / ask / off / set and hears back through window.bcPush and window.bcInvite.
/// What a notification carries is only a reason to ask our own service: the page joins nothing that the service does not confirm.
/// Everything here runs on the main thread.
final class Push: NSObject, MessagingDelegate, UNUserNotificationCenterDelegate {
    static let shared = Push()
    weak var web: WKWebView?
    private var on = false          // Firebase has its values and is running
    private var ready = false       // the page is up and listening
    private var tap = ""            // room of the notification that was tapped, until the page has it
    private var seen = ""           // a tap can be reported twice at a cold start (scene and delegate)

    // Put into the page before its own scripts, beside window.BCNative.
    static let bridgeJS = """
    (function () {
      function p(d, w) { try { window.webkit.messageHandlers.bcNative.postMessage({ type: 'push', do: d, want: !!w }); } catch (e) {} }
      window.BCPush = { get: function (w) { p('get', w); }, ask: function () { p('ask'); }, off: function () { p('off'); }, set: function () { p('set'); } };
    })();
    """

    /// Must run before the app has finished launching, or a tap that starts the app is lost.
    func start() {
        guard let path = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist"),
              let options = FirebaseOptions(contentsOfFile: path) else { return }
        FirebaseApp.configure(options: options)
        Messaging.messaging().delegate = self
        UNUserNotificationCenter.current().delegate = self
        on = true
    }

    func page(_ what: String, want: Bool) {
        switch what {
        case "get":      // the page is there. want = the player has notifications on: register again, as Google asks for at every start
            ready = true
            deliver()
            if want { check() }
        case "ask":      // the player said yes in the game: now the system may ask
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in
                DispatchQueue.main.async { self.check() }
            }
        case "off":
            UIApplication.shared.unregisterForRemoteNotifications()
            if on { Messaging.messaging().unregister { _ in } }
        case "set":
            if let url = URL(string: UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(url) }
        default:
            break
        }
    }

    private func check() {
        UNUserNotificationCenter.current().getNotificationSettings { s in
            let ok = s.authorizationStatus == .authorized || s.authorizationStatus == .provisional
            DispatchQueue.main.async {
                if !ok { self.js("bcPush", "{st:'no'}") }
                else if self.on { UIApplication.shared.registerForRemoteNotifications() }   // answer: apns(_:) or failed()
                else { self.failed() }
            }
        }
    }

    // MARK: from AppDelegate

    func apns(_ token: Data) {
        guard on else { return }
        Messaging.messaging().apnsToken = token
        Messaging.messaging().register { error in
            if error != nil { DispatchQueue.main.async { self.failed() } }
        }
    }

    func failed() { js("bcPush", "{st:'err'}") }

    // MARK: Firebase: the id our service sends to

    func messaging(_ messaging: Messaging, didReceiveRegistration installationId: String?) {
        let id = Self.clean(installationId, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-", 64)
        if !id.isEmpty { DispatchQueue.main.async { self.js("bcPush", "{st:'on',os:'i',fid:'\(id)'}") } }
    }

    // MARK: notifications

    /// The game is on screen: the system shows nothing, the page asks the service and shows the invite its own way.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([])
        DispatchQueue.main.async { self.js("bcInvite", "{}") }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let request = response.notification.request
        DispatchQueue.main.async { self.tapped(request); completionHandler() }
    }

    func tapped(_ request: UNNotificationRequest) {
        let info = request.content.userInfo
        guard info["k"] as? String == "inv", request.identifier != seen else { return }
        seen = request.identifier
        tap = Self.clean(info["r"] as? String, "abcdefghijklmnopqrstuvwxyz0123456789", 10)
        deliver()
    }

    private func deliver() {
        guard ready, !tap.isEmpty else { return }
        js("bcInvite", "{tap:1,r:'\(tap)'}")
        tap = ""
    }

    private func js(_ fn: String, _ arg: String) {
        web?.evaluateJavaScript("window.\(fn)&&window.\(fn)(\(arg));0", completionHandler: nil)
    }

    private static func clean(_ s: String?, _ allowed: String, _ max: Int) -> String {
        String((s ?? "").filter { allowed.contains($0) }.prefix(max))
    }
}
#endif
