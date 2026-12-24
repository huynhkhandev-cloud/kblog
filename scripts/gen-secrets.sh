#!/usr/bin/env bash
# Prints fresh random keys for api/.env. Nothing is written to disk; copy the lines you need.
set -euo pipefail

for name in CURSOR_SECRET RATE_LIMIT_KEY MAIL_ENCRYPTION_KEY STORAGE_SIGNING_KEY; do
  printf '%s=%s\n' "$name" "$(openssl rand -base64 32)"
done
