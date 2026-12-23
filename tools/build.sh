#!/bin/sh
# Rebuilds the generated files. The game itself needs no build step.
#   cd tools && npm i three@0.188 esbuild meshoptimizer && ./build.sh
set -e
cd "$(dirname "$0")"
./node_modules/.bin/esbuild vendor-entry.mjs --bundle --minify --format=iife --global-name=THREE --outfile=../vendor/three.js --legal-comments=none --target=safari15 "--banner:js=/*! three.js r188 (c) 2010-2026 three.js authors, MIT | meshoptimizer decoder (c) Arseny Kapoulkine, MIT | rebuilt by tools/build.sh */"
node sculpt.mjs "$@"
