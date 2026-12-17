#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
source atelier/find-blender.sh
if [[ "$BLENDER_BIN" == *.app/Contents/MacOS/Blender ]]; then
    exec open -a "${BLENDER_BIN%/Contents/MacOS/Blender}" "$PWD/Yunding-1000.blend"
fi
exec "$BLENDER_BIN" "$PWD/Yunding-1000.blend"
