#!/usr/bin/env bash
# Compressed dump of the kbog database. Reads MONGODB_URI from the environment, never from arguments,
# so the connection string stays out of process listings and shell history.
set -euo pipefail

: "${MONGODB_URI:?MONGODB_URI is not set}"
out="${1:-backups}"
mkdir -p "$out"
file="$out/kbog-$(date -u +%Y%m%dT%H%M%SZ).archive.gz"
umask 077
mongodump --uri="$MONGODB_URI" --gzip --archive="$file"
echo "wrote $file"
