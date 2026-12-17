#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source atelier/find-blender.sh
PY="${PYTHON:-.venv/bin/python}"
if [[ ! -x "$PY" ]]; then PY="${PYTHON:-python3}"; fi
if [[ ! -d node_modules ]]; then echo "请先运行 npm ci。" >&2; exit 1; fi
"$BLENDER_BIN" --version | sed -n '1p'
build_scene() {
    "$BLENDER_BIN" --background --factory-startup -t "${BLENDER_THREADS:-5}" \
        --python-exit-code 1 --python atelier/blender/build.py -- "$1"
}
# WebGL geometry is the source of truth for the skier-to-snow contact test.
"$PY" -u atelier/generate.py
build_scene --web-only
node atelier/pack.mjs
node --import tsx atelier/traces.mjs --schedule > build/yunding/pacing.f32
"$PY" atelier/timetable.py
node --import tsx atelier/animation.mjs
build_scene --author-only
bash qa/blender.sh
