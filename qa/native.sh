#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source atelier/find-blender.sh
if [[ -z "${NATIVE_DIR:-}" ]]; then
    scratch="${OSSTACK_SCRATCH_ROOT:-${TMPDIR:-/tmp}/osstack}"
    mkdir -p "$scratch"
    export NATIVE_DIR="$(mktemp -d "$scratch/iskiing-cycles-XXXXXX")"
fi
echo "Cycles frames: $NATIVE_DIR"
echo "Use a fresh directory after editing the scene. Existing frame files are retained."
"$BLENDER_BIN" --background "$PWD/Yunding-1000.blend" -t "${BLENDER_THREADS:-5}" \
  --disable-autoexec --python-exit-code 1 --python qa/render.py
node --import tsx qa/native.mjs
