#!/bin/sh
# Prepares the iOS project for a build. Run from anywhere:
#   ios/scripts/prepare.sh
# 1. Copies the game page from web/index.html into ios/BlindCorner/Web/
#    (fresh on every build, so the app can never ship an old page).
# 2. Downloads PeerJS 1.5.4 next to it, like the Android build does
#    (if that fails the page loads PeerJS from the CDN at run time).
# 3. On a Mac, generates ios/BlindCorner.xcodeproj with XcodeGen.
set -eu
cd "$(dirname "$0")/../.."

WEB=ios/BlindCorner/Web
rm -rf "$WEB"
mkdir -p "$WEB"
cp web/index.html "$WEB/index.html"
cmp web/index.html "$WEB/index.html"
echo "Copied web/index.html ($(wc -c < web/index.html | tr -d ' ') bytes) into $WEB"

PEER="$WEB/peerjs.min.js"
if curl -fsSL --retry 2 https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js -o "$PEER" \
   || curl -fsSL --retry 2 https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js -o "$PEER"; then
  if grep -q 'Peer' "$PEER" && [ "$(wc -c < "$PEER")" -gt 20000 ]; then
    echo "Bundled PeerJS ($(wc -c < "$PEER" | tr -d ' ') bytes)"
  else
    echo "WARNING: PeerJS download looks wrong; leaving it out (the page will use the CDN)"
    rm -f "$PEER"
  fi
else
  echo "WARNING: could not download PeerJS; the page will load it from the CDN"
  rm -f "$PEER"
fi

# Notifications only when asked for: IOS_PUSH=1 (codemagic.yaml, the workflows with "push" in their name).
SPEC=project.yml
if [ "${IOS_PUSH:-0}" = "1" ]; then
  python3 ios/scripts/push_plist.py
  SPEC=push.yml
fi

if [ "$(uname)" != "Darwin" ]; then
  echo "Not a Mac: skipping XcodeGen (the web files are ready)."
  exit 0
fi

if ! command -v xcodegen >/dev/null 2>&1; then
  echo "Installing XcodeGen with Homebrew"
  HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1 HOMEBREW_NO_ENV_HINTS=1 brew install xcodegen
fi
xcodegen --version
(cd ios && xcodegen generate --spec "$SPEC")
echo "Generated ios/BlindCorner.xcodeproj from $SPEC"
