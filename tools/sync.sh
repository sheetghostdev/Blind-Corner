#!/bin/sh
# Copy the built game to the Android/web copy and the GitHub Pages copy.
set -e
cd "$(dirname "$0")/.."
mkdir -p web docs
cp /home/claude/bc-new.html web/index.html
cp /home/claude/bc-new.html docs/index.html
# offline play for the web page only (never into web/, the apps' copy)
cp /home/claude/bc2/sw.js docs/sw.js
# the arcade demo (Zombies alone, for web arcades): same sources, own page
mkdir -p docs/arcade
bash /home/claude/bc2/arcade.sh "$PWD/docs/arcade/index.html"
cp /home/claude/bc2/arcade/README.txt /home/claude/bc2/arcade/cover.png /home/claude/bc2/arcade/marquee.png docs/arcade/
echo "synced web/index.html and docs/index.html"
