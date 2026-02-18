#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UI_DIR="$ROOT_DIR/ui"

RPC_URL="${RPC_URL:-https://api.mainnet-beta.solana.com}"
PROGRAM_ID="${PROGRAM_ID:-}"
HAIL_MINT="${HAIL_MINT:-}"
WARN_MIN_MAIN_POT="${WARN_MIN_MAIN_POT:-}"
WARN_MIN_WEEKLY_POT="${WARN_MIN_WEEKLY_POT:-}"

if [[ -z "$PROGRAM_ID" || -z "$HAIL_MINT" ]]; then
  echo "[launch-check] Missing required env vars."
  echo "Set PROGRAM_ID and HAIL_MINT before running."
  echo "Example:"
  echo "  export PROGRAM_ID=..."
  echo "  export HAIL_MINT=6xqzVsbU9s7yTdDz5xChyqGEiwYwL4SoEF9xiDZav9JY"
  exit 1
fi

echo "==> 1) Program tests/build/IDL"
cd "$ROOT_DIR"
cargo test
anchor build
ANCHOR_LOG=true anchor idl build

echo "==> 2) Sync IDL to UI + UI build"
cp "$ROOT_DIR/target/idl/hail_last_play.json" "$UI_DIR/idl/hail_last_play.json"
cd "$UI_DIR"
npm run build

echo "==> 3) Monitoring preflight"
cd "$ROOT_DIR"
MON_ARGS=(
  --rpc "$RPC_URL"
  --program-id "$PROGRAM_ID"
  --hail-mint "$HAIL_MINT"
)

if [[ -n "$WARN_MIN_MAIN_POT" ]]; then
  MON_ARGS+=(--warn-min-main-pot "$WARN_MIN_MAIN_POT")
fi
if [[ -n "$WARN_MIN_WEEKLY_POT" ]]; then
  MON_ARGS+=(--warn-min-weekly-pot "$WARN_MIN_WEEKLY_POT")
fi

node "$ROOT_DIR/scripts/monitor.js" "${MON_ARGS[@]}"

echo ""
echo "[launch-check] ✅ All checks passed."
