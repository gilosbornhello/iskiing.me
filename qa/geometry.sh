#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
PY="${PYTHON:-.venv/bin/python}"
if [[ ! -x "$PY" ]]; then PY="${PYTHON:-python3}"; fi
"$PY" qa/clearance.py
node --import tsx qa/crowd.mjs
node --import tsx qa/boots.mjs
node --import tsx qa/orbit.mjs
for size in 1440x900 390x844 667x375 768x1024; do
    FULL=1 node --import tsx qa/sight.mjs "${size%x*}" "${size#*x}"
    FULL=1 SHOWCASE=1 node --import tsx qa/sight.mjs "${size%x*}" "${size#*x}"
done

EYES=1 SIM_RATE=1 node --import tsx qa/sight.mjs 1440 900
EYES=1 SIM_RATE=4 node --import tsx qa/sight.mjs 390 844
