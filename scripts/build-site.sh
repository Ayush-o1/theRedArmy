#!/bin/sh
# Builds the static website in site/. Render's static-site build command runs
# this; run it locally before previewing site/index.html.
#   - screenshots come from docs/images/ (regenerate them with
#     scripts/capture-screenshots.js), so the README and the site share them;
#   - design tokens come from the application (public/css/tokens.css).
set -eu
cd "$(dirname "$0")/.."
mkdir -p site/images
cp docs/images/*.png site/images/
# AVIF copies, if scripts/capture-screenshots.js produced them (macOS only).
for f in docs/images/*.avif; do [ -e "$f" ] && cp "$f" site/images/; done
cp public/css/tokens.css site/tokens.css
echo "site/ ready: images and tokens.css copied"
