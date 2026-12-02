#!/bin/sh
# Rebuild vendor/totophetbot-skeleton.mjs from a checkout of github.com/tanDivina/totophetbot
# placed next to this repo (../totophetbot). Not part of the app at runtime.
set -e
cd "$(dirname "$0")/.."
T=../totophetbot
SHA=$(git -C "$T" rev-parse --short HEAD)
cp vendor/entry.ts.txt vendor/entry.ts
"$T/node_modules/.bin/esbuild" vendor/entry.ts --bundle --platform=node --format=esm --target=node20 \
  --outfile=vendor/totophetbot-skeleton.mjs \
  --banner:js="// Bundled from github.com/tanDivina/totophetbot skeleton/ at $SHA (MIT). Do not edit; rebuild with scripts/vendor-skeleton.sh."
rm vendor/entry.ts
