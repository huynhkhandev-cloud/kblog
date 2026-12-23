#!/bin/sh
# Builds and tests every package. Used by the pre-push hook; run it by hand with `npm run verify`.
set -e
root="$(cd "$(dirname "$0")/.." && pwd)"
for package in api app console; do
  echo "==> $package: build"
  npm --prefix "$root/$package" run build
  echo "==> $package: test"
  npm --prefix "$root/$package" run test --if-present
done
echo "All packages built and tested."
