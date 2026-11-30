#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"

rm -rf "$DIST_DIR"
mkdir -p "$DIST_DIR"

EXCLUDES=(
  ".git"
  ".gitignore"
  ".github"
  ".wrangler"
  "node_modules"
  "dist"
  "scripts"
  "package.json"
  "package-lock.json"
  "README.md"
  "PROJECT_STATUS_MASTER.md"
  "docs"
  "workers"
  ".DS_Store"
)

if command -v rsync >/dev/null 2>&1; then
  RSYNC_EXCLUDES=()
  for item in "${EXCLUDES[@]}"; do
    RSYNC_EXCLUDES+=(--exclude="${item}")
    RSYNC_EXCLUDES+=(--exclude="${item}/")
  done
  rsync -a "${RSYNC_EXCLUDES[@]}" "$ROOT_DIR/" "$DIST_DIR/"
else
  # Portable fallback when rsync is unavailable (common on minimal agent images).
  shopt -s dotglob nullglob
  for entry in "$ROOT_DIR"/*; do
    name="$(basename "$entry")"
    skip=0
    for item in "${EXCLUDES[@]}"; do
      if [[ "$name" == "$item" ]]; then
        skip=1
        break
      fi
    done
    if [[ "$skip" -eq 1 ]]; then
      continue
    fi
    cp -a "$entry" "$DIST_DIR/"
  done
fi

test -f "$DIST_DIR/index.html"
test -f "$DIST_DIR/_headers"
echo "prepare-pages: wrote $DIST_DIR"
