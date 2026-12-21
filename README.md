# Blind Corner

Top-down arena shooter in the style of Bullet Echo: the camera turns with you, you only see what's in your vision cone, and your gun fires on its own when an enemy enters its firing cone.

Inspired by Bullet Echo and Stick Arena: weapons and melee on the map (Boomer, Beam, Torch, Bat, Blade, Ripper), themed arenas (Sky Island with drop-offs, Sewer water, Office glass, Yard with breakable crates), a map editor with shareable codes, spinners and pets bought with credits, rank badges, chat, and host match settings with kick and rematch.

Versus modes: Squad Showdown (one life a round, revive downed teammates, gun mods, closing zone), Solo Showdown, Free for all and Crown (loadout only, no pickups beyond ammo and health), plus a Daily challenge. Co-op modes: Zombies (a house with halls, a yard and nine areas behind buyable doors; board the windows, earn cash, reach the power around wave ten to open shortcuts, visit the trader, buy guns, perks, upgrades and door traps, grab power-up drops, survive the Butcher) and Delve (six-room dungeon floors: a room locks when someone walks in and the rest of the team is pulled in; chests, a perk or cursed perk each floor, a shop every third floor, a boss arena every fifth, optional daily run). Everyone carries two guns with a swap button and a shield that grows back; the Chrono hero slows enemy bullets around them. Heroes, breakable crates and explosive barrels for cover, footsteps, backstabs, thirteen arenas, a map editor, cosmetics and rival stats.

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

Multiplayer in the app connects phones directly: the first phone to enter a room code hosts that room (via the free PeerJS signalling server).

Note: the signing key is committed so builds stay update-compatible. Move it to a GitHub secret if the repo ever goes commercial.
