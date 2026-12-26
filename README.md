# Blind Corner

Top-down arena shooter in the style of Bullet Echo: the camera turns with you, you only see what's in your vision cone, and your gun fires on its own when an enemy enters its firing cone.

Modes: Zombies, Delve, Squad Showdown, Free for all, Battle Royale, Survival Games, and Four Doors, a new daily that is the same for everybody. Play alone, with friends in a private room, or in a quick match. There is a daily leaderboard, a friends list with invites, a map editor, and looks you earn by playing.

## Play in a browser

No download or account needed (works on iPhone Safari). Open https://sheetghostdev.github.io/Blind-Corner/ and play. To invite friends, host a room and tap Invite: the link carries the room code, so they land on the Join screen and tap Join. On iPhone, tap Share, then Add to Home Screen for full screen.

One-time setup: repo Settings, Pages, Deploy from a branch, `main`, folder `/docs`. After that, run `tools/sync.sh` and push to update the page.

Note: `docs/peerjs.min.js` is not in the repo yet; the page then loads PeerJS from the jsDelivr CDN. To host it yourself, download https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js into `docs/`.

## Install with Obtainium

Add this app in Obtainium with the URL:

    https://github.com/sheetghostdev/Blind-Corner

Every push to `main` builds a signed APK and publishes it as a new GitHub release, which Obtainium picks up as an update.

## Layout

- `web/index.html` – the whole game (one file)
- `docs/` – the same game for GitHub Pages (plus manifest and icon)
- `tools/sync.sh` – copies the built game into `web/` and `docs/`
- `android/` – a full-screen, landscape-only WebView wrapper
- `.github/workflows/build.yml` – builds and releases the APK
- `ios/` and `codemagic.yaml` – iPhone/iPad app, built and sent to TestFlight by Codemagic (steps in `ios/README.md`)

Multiplayer in the app connects phones directly: the first phone to enter a room code hosts that room (via the free PeerJS signaling server).

Note: the signing key is committed so builds stay update-compatible. Move it to a GitHub secret if the repo ever goes commercial.
