#!/usr/bin/env bash
# Restores a dump made by backup.sh into the database in MONGODB_URI. Existing documents are replaced.
# Afterwards, reapply removal decisions from the support process and run `db:indexes` before reopening traffic.
set -euo pipefail

: "${MONGODB_URI:?MONGODB_URI is not set}"
file="${1:?usage: restore.sh <archive.gz>}"
[ -f "$file" ] || { echo "no such file: $file" >&2; exit 1; }
read -r -p "Replace data in the target database from $file? Type yes: " answer
[ "$answer" = "yes" ] || { echo "aborted" >&2; exit 1; }
mongorestore --uri="$MONGODB_URI" --gzip --archive="$file" --drop
