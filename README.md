# Blind Corner

Top-down arena shooter in the style of Bullet Echo: the camera turns with you, you only see what's in your vision cone, and your gun fires on its own when an enemy enters its firing cone.

Inspired by Bullet Echo and Stick Arena: weapons and melee on the map (Boomer, Beam, Torch, Bat, Blade, Ripper), themed arenas (Sky Island with drop-offs, Sewer water, Office glass, Yard with breakable crates), a map editor with shareable codes, spinners and pets bought with credits, rank badges, chat, and host match settings with kick and rematch.

Versus modes: Squad Showdown (one life a round, revive downed teammates, gun mods, closing zone), Solo Showdown, Free for all and Crown (loadout only, no pickups beyond ammo and health), plus a Daily challenge. The Hunted: one player each round is a clawed monster that can sense the others through walls; everyone takes a turn. Co-op modes: Zombies (board the windows, earn cash, open wings, turn on the power, buy guns, perks, upgrades and door traps, grab power-up drops, survive the Butcher) and Delve (clear floors, pick a perk or a cursed perk each floor, shop every third floor, optional daily run). Heroes, bushes, footsteps, backstabs, thirteen arenas, a map editor, cosmetics and rival stats.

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
