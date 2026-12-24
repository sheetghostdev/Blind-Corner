#!/bin/sh
# Copy the built game to the Android/web copy and the GitHub Pages copy.
set -e
cd "$(dirname "$0")/.."
mkdir -p web docs
cp /home/claude/bc-new.html web/index.html
cp /home/claude/bc-new.html docs/index.html
# offline play for the web page only (never into web/, the apps' copy)
cp /home/claude/bc2/sw.js docs/sw.js
echo "synced web/index.html and docs/index.html"
