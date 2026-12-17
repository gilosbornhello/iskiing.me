#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node deploy/credits.mjs
npm run build
npm run build:miniature
python3 deploy/package.py "$@"
