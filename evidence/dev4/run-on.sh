#!/bin/bash
# รันซ้ำเฉพาะส่วน B1 (ธงเปิด e2e) + เทียบภาพกับแบบ + vitest เต็ม — รันจาก app/:  bash evidence/dev4/run-on.sh
cd "$(dirname "$0")/../.." || exit 2
L=evidence/dev4/logs
NEXT="node node_modules/next/dist/bin/next"
# รอให้ run-final.sh จบก่อน (ถ้ายังรันอยู่)
for _ in $(seq 1 240); do grep -q "=== จบ" "$L/run-final.out" && break; sleep 2; done
NEXT_PUBLIC_FEATURE_XRAY=1 $NEXT dev -p 3500 > "$L/server-3500.log" 2>&1 &
SPID=$!
for _ in $(seq 1 120); do curl -sf -o /dev/null "http://localhost:3500/" && break; sleep 0.5; done
BASE_URL=http://localhost:3500 SHOTS_DIR=evidence/dev4/raw node e2e/dev4-xray.mjs on 360 800 > "$L/e2e-on-360x800.log" 2>&1; echo "e2e-on 360x800 exit=$?"
BASE_URL=http://localhost:3500 SHOTS_DIR=evidence/dev4/320x700 node e2e/dev4-xray.mjs on 320 700 > "$L/e2e-on-320x700.log" 2>&1; echo "e2e-on 320x700 exit=$?"
kill "$SPID" 2>/dev/null; wait "$SPID" 2>/dev/null; lsof -ti tcp:3500 -sTCP:LISTEN 2>/dev/null | xargs kill 2>/dev/null
for i in 1 2 3 4 5; do cp "evidence/dev4/raw/10-xray-$i.png" "evidence/dev4/10-xray-$i.png"; done
node scripts/compare-shots.mjs evidence/dev4/raw evidence/dev4/compare 10-xray-1 10-xray-2 10-xray-3 10-xray-4 10-xray-5 > "$L/compare.log" 2>&1; echo "compare exit=$?"
npx vitest run > "$L/vitest.log" 2>&1; echo "vitest exit=$?"
tail -6 "$L/vitest.log"
echo "=== จบ run-on"
