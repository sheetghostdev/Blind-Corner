import Foundation
import WebKit

/// Serves the game files that are bundled in the app's "Web" folder under a
/// fixed custom origin, blindcorner://localhost/.
///
/// Why a custom scheme instead of loadFileURL: the origin never changes, so
/// localStorage (settings, profile, credits, layouts) stays tied to
/// "blindcorner://localhost" across app updates and reinstalls of new builds,
/// and WebKit treats a custom-scheme page whose host is "localhost" as a
/// secure context. Missing files answer 404, so the page's own fallback
/// (PeerJS from the CDN) kicks in.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let root: URL?

    init(folder: String) {
        root = Bundle.main.resourceURL?.appendingPathComponent(folder, isDirectory: true).standardizedFileURL
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }
        guard let data = fileData(for: url) else {
            urlSchemeTask.didReceive(Self.response(url: url, status: 404, mime: "text/plain", length: 0))
            urlSchemeTask.didFinish()
            return
        }
        let mime = Self.mimeType(for: url.pathExtension)
        urlSchemeTask.didReceive(Self.response(url: url, status: 200, mime: mime, length: data.count))
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        // Files are answered synchronously in start, so there is nothing to cancel.
    }

    private func fileData(for url: URL) -> Data? {
        guard let root = root else { return nil }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let relative = String(path.drop(while: { $0 == "/" }))
        let file = root.appendingPathComponent(relative).standardizedFileURL
        // Never serve anything outside the Web folder (no "../" tricks).
        guard file.path.hasPrefix(root.path + "/") else { return nil }
        return try? Data(contentsOf: file)
    }

    private static func response(url: URL, status: Int, mime: String, length: Int) -> URLResponse {
        let headers = [
            "Content-Type": mime,
            "Content-Length": String(length),
            "Cache-Control": "no-cache",
        ]
        if let http = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) {
            return http
        }
        return URLResponse(url: url, mimeType: mime.components(separatedBy: ";").first, expectedContentLength: length, textEncodingName: nil)
    }

    private static func mimeType(for ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "webmanifest": return "application/manifest+json"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "svg": return "image/svg+xml"
        case "wasm": return "application/wasm"
        case "mp3": return "audio/mpeg"
        case "ogg": return "audio/ogg"
        case "wav": return "audio/wav"
        case "woff2": return "font/woff2"
        default: return "application/octet-stream"
        }
    }
}
