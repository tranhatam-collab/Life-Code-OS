#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# prepare-pages.sh — Strict allowlist bundle builder for Cloudflare Pages
# Closes LC-AUD-05: Replaces fragile rsync --exclude with explicit allowlist manifest.
# ==============================================================================

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"

rm -rf "$DIST_DIR"
mkdir -p "$DIST_DIR"

ALLOWLIST=(
  "_headers"
  "robots.txt"
  "sitemap.xml"
  "armillary.jpg"
  "lc-home.css"
  "lc-v2.js"
  "manifest.webmanifest"
  "sw.js"
  "style.css"
  "site.js"
  "app.js"
  "index.html"
  "gioi-thieu.html"
  "he-thong-life-code.html"
  "9-levels-life-code.html"
  "life-code-index.html"
  "timeline-cuoc-doi.html"
  "bao-cao-life-code.html"
  "du-an-life-code.html"
  "bat-dau.html"
  "dashboard.html"
  "account.html"
  "cau-hoi-thuong-gap.html"
  "lien-he.html"
  "chinh-sach-bao-mat.html"
  "dieu-khoan-su-dung.html"
  "ban-quyen-so-huu-tri-tue.html"
)

# 1. Copy only explicit allowlisted files into dist/
for item in "${ALLOWLIST[@]}"; do
  src="$ROOT_DIR/$item"
  if [ ! -f "$src" ]; then
    echo "SECURITY BUILD ERROR: Required allowlist file missing from root: $item" >&2
    exit 1
  fi
  cp "$src" "$DIST_DIR/$item"
done

# 2. Strict post-build verification:
# Verify that dist/ contains EXACTLY the allowlisted files.
# Any unexpected file, dotfile, symlink, or internal directory causes immediate failure (exit 1).
for file in "$DIST_DIR"/*; do
  [ -e "$file" ] || continue
  filename="$(basename "$file")"
  found=0
  for allowed in "${ALLOWLIST[@]}"; do
    if [ "$filename" = "$allowed" ]; then
      found=1
      break
    fi
  done
  if [ "$found" -ne 1 ]; then
    echo "SECURITY INTEGRITY ERROR: Unlisted file detected in dist/: $filename" >&2
    exit 1
  fi
  if [ -L "$file" ]; then
    echo "SECURITY INTEGRITY ERROR: Symlink detected in dist/: $filename" >&2
    exit 1
  fi
done

# Verify no hidden files exist in dist/
shopt -s nullglob
hidden=("$DIST_DIR"/.*)
for h in "${hidden[@]}"; do
  b="$(basename "$h")"
  if [ "$b" != "." ] && [ "$b" != ".." ]; then
    echo "SECURITY INTEGRITY ERROR: Hidden file detected in dist/: $b" >&2
    exit 1
  fi
done

echo "OK: dist/ prepared successfully with exactly ${#ALLOWLIST[@]} verified allowlisted files."
