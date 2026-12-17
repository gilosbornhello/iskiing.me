#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source atelier/find-blender.sh
"$BLENDER_BIN" -b "$PWD/Yunding-1000.blend" -t "${BLENDER_THREADS:-5}" \
    --disable-autoexec --python-exit-code 1 --python qa/blender_test.py
