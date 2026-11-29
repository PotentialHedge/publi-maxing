#!/usr/bin/env bash
# Create .env.production from the example and fill empty secrets.
# Never overwrites a value that is already set; safe to re-run.
set -euo pipefail
cd "$(dirname "$0")/.."
t=.env.production
[[ -f $t ]] || (umask 077 && cp .env.production.example "$t")
chmod 600 "$t"

get() { sed -n "s/^$1=//p" "$t" | tail -n 1; }

set_if_empty() {
  local k=$1 v=$2
  [[ -n $(get "$k") ]] && return 0
  local out
  out=$(awk -v k="$k" -v v="$v" 'BEGIN { FS = OFS = "=" } $1 == k && $2 == "" && !done { print k "=" v; done = 1; next } { print }' "$t")
  printf '%s\n' "$out" > "$t"
  grep -q "^$k=" "$t" || echo "$k=$v" >> "$t"
  echo "set $k"
}

set_if_empty POSTGRES_PASSWORD "$(openssl rand -hex 32)"
set_if_empty APP_SECRET "$(openssl rand -base64 32)"
set_if_empty TLSN_SHARED_SECRET "$(openssl rand -hex 32)"
set_if_empty DATABASE_URL "postgres://$(get POSTGRES_USER):$(get POSTGRES_PASSWORD)@postgres:5432/$(get POSTGRES_DB)"
