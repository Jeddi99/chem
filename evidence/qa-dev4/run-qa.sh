#!/bin/bash
# QA (มะลิ·QA) ชุดตรวจ Dev 4 Molecular X-Ray รันเองจาก app/: bash evidence/qa-dev4/run-qa.sh
cd "$(dirname "$0")/../.." || exit 2
L=evidence/qa-dev4/logs
NEXT="node node_modules/next/dist/bin/next"
echo "HEAD $(git rev-parse --short HEAD) $(date)" | tee "$L/head.log"
echo "=== gates"
npm run lint > "$L/lint.log" 2>&1; echo "lint exit=$?"
npx tsc --noEmit > "$L/typecheck.log" 2>&1; echo "typecheck exit=$?"
npx vitest run > "$L/vitest.log" 2>&1; echo "vitest exit=$?"
echo "=== A1 flag on build + bundle"
NEXT_PUBLIC_FEATURE_XRAY=1 npm run build > "$L/build-on.log" 2>&1; echo "build-on exit=$?"
node scripts/check-xray-bundle.mjs on > "$L/bundle-on.log" 2>&1; echo "bundle-on exit=$?"
echo "=== A2 flag off build + bundle"
npm run build > "$L/build-off.log" 2>&1; echo "build-off exit=$?"
node scripts/check-xray-bundle.mjs off > "$L/bundle-off.log" 2>&1; echo "bundle-off exit=$?"
start_dev() { PORT=$1; $NEXT dev -p "$1" > "$L/server-$1.log" 2>&1 & SPID=$!; for _ in $(seq 1 120); do curl -sf -o /dev/null "http://localhost:$1/" && return 0; sleep 0.5; done; echo "server $1 ไม่ขึ้น" >&2; return 1; }
stop_dev() { kill "$SPID" 2>/dev/null; wait "$SPID" 2>/dev/null; lsof -ti "tcp:$PORT" -sTCP:LISTEN 2>/dev/null | xargs kill 2>/dev/null; }
echo "=== B1 flag on e2e :3600"
NEXT_PUBLIC_FEATURE_XRAY=1 start_dev 3600 || exit 1
BASE_URL=http://localhost:3600 SHOTS_DIR=evidence/qa-dev4/raw node e2e/dev4-xray.mjs on 360 800 > "$L/e2e-on-360x800.log" 2>&1; echo "e2e-on 360x800 exit=$?"
BASE_URL=http://localhost:3600 SHOTS_DIR=evidence/qa-dev4/320x700 node e2e/dev4-xray.mjs on 320 700 > "$L/e2e-on-320x700.log" 2>&1; echo "e2e-on 320x700 exit=$?"
stop_dev
echo "=== B2 flag off e2e + full-route :3610"
start_dev 3610 || exit 1
BASE_URL=http://localhost:3610 node e2e/dev4-xray.mjs off 360 800 > "$L/e2e-off-360x800.log" 2>&1; echo "e2e-off 360x800 exit=$?"
BASE_URL=http://localhost:3610 node e2e/dev4-xray.mjs off 320 700 > "$L/e2e-off-320x700.log" 2>&1; echo "e2e-off 320x700 exit=$?"
BASE_URL=http://localhost:3610 node e2e/full-route.mjs 360 800 > "$L/full-route-off-360x800.log" 2>&1; echo "full-route-off 360x800 exit=$?"
BASE_URL=http://localhost:3610 node e2e/full-route.mjs 320 700 > "$L/full-route-off-320x700.log" 2>&1; echo "full-route-off 320x700 exit=$?"
stop_dev
echo "=== จบ $(date)"
