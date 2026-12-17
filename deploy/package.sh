#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node deploy/credits.mjs
npm run build
node deploy/offline.mjs
python3 deploy/package.py "$@"
