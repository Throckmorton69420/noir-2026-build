#!/bin/bash
# Usage: tools/bench/settle.sh URL [BUNDLE]  -> one JSON line (page world). NOIR_PROBE_OFF=1 for the no-Noir baseline.
cd "$(dirname "$0")/../.."
[ -n "$2" ] && export NOIR_STANDALONE="$2"
NOIR_PROBE_URL="$1" NOIR_TRACE_JS=tools/bench/settle-recorder.js NOIR_PROBE_SETTLE_MS=500 \
  ./.build/test_webkit --probe tools/bench/settle-probe.js black "$PWD" 2>/dev/null | grep 'PROBE\[pageWorld\]' | sed "s|PROBE\[pageWorld\]: |$1 |"
