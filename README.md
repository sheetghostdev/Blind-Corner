# Blind Corner

Top-down arena shooter where you only see what's in your vision cone, and your gun fires on its own when an enemy enters its firing cone. Free for all or teams, bots, and room codes to play with friends.

## Install with Obtainium

Add this app in Obtainium with the URL:

    https://github.com/sheetghostdev/Blind-Corner

Every push to `main` builds a signed APK and publishes it as a new GitHub release, which Obtainium picks up as an update.

## Layout

- `web/index.html` – the whole game (one file)
- `android/` – a full-screen, landscape-only WebView wrapper
- `.github/workflows/build.yml` – builds and releases the APK

Multiplayer in the app connects phones directly: the first phone to enter a room code hosts that room (via the free PeerJS signalling server).

Note: the signing key is committed so builds stay update-compatible. Move it to a GitHub secret if the repo ever goes commercial.
