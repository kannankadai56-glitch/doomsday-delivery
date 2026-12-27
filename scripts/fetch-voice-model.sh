#!/usr/bin/env bash
# Downloads the offline English model (~40 MB, Apache-2.0) used to hear "STOP".
set -euo pipefail
NAME=vosk-model-small-en-us-0.15
OUT="$(cd "$(dirname "$0")/.." && pwd)/client/public/models"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
curl -fL "https://alphacephei.com/vosk/models/$NAME.zip" -o "$TMP/model.zip"
unzip -q "$TMP/model.zip" -d "$TMP"
mkdir -p "$OUT"
tar -czf "$OUT/vosk-model-small-en-us.tar.gz" -C "$TMP" "$NAME"
echo "Voice model saved to $OUT"
