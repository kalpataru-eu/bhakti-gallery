#!/usr/bin/env bash
# Push .env.op (1Password is the source of truth) to Vercel. Dry run unless --apply.
set -euo pipefail
cd "$(dirname "$0")/.."
export VERCEL_TOKEN="${VERCEL_TOKEN:-$(op read op://Agents/shared.vercel/credential)}"
apply=${1:-}
while IFS='=' read -r name ref; do
  [[ $name =~ ^[A-Z_]+$ ]] || continue
  if [[ $apply != --apply ]]; then echo "would set $name"; continue; fi
  if [[ $ref == op://* ]]; then value="$(op read "$ref")"; else value=$ref; fi
  for target in production preview; do
    printf %s "$value" | vercel env add "$name" "$target" "" --force --yes >/dev/null 2>&1 \
      || { echo "FAILED $name ($target)"; exit 1; }
  done
  echo "set $name"
done < .env.op
