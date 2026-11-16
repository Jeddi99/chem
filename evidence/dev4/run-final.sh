#!/bin/bash
# ชุดตรวจสุดท้ายของ Dev 4 (Molecular X-Ray) ทั้งสองสถานะของธง — รันจาก app/:  bash evidence/dev4/run-final.sh
#   ส่วน A: production build สองแบบ + ตรวจว่ามี/ไม่มีโค้ด X-Ray ใน .next/static (ธงปิด = ไม่มีเลย)
#   ส่วน B: Playwright (Chrome จริง) บน `next dev` สองพอร์ต — e2e/dev4-xray.mjs และ e2e/full-route.mjs ใช้หน้า /dev (มีเฉพาะนอก production)
# ผลลัพธ์: evidence/dev4/logs/*.log · ภาพ: evidence/dev4/raw (360×800) และ evidence/dev4/320x700
cd "$(dirname "$0")/../.." || exit 2
L=evidence/dev4/logs
mkdir -p "$L" evidence/dev4/raw evidence/dev4/320x700
NEXT="node node_modules/next/dist/bin/next"
SPID=""
PORT=""

start_dev() { # $1 = port (ธงตามตัวแปรแวดล้อมที่ส่งมา)
  PORT=$1
  $NEXT dev -p "$1" > "$L/server-$1.log" 2>&1 &
  SPID=$!
  for _ in $(seq 1 120); do curl -sf -o /dev/null "http://localhost:$1/" && return 0; sleep 0.5; done
  echo "server $1 ไม่ขึ้น" >&2
  return 1
}
stop_dev() {
  [ -n "$SPID" ] && kill "$SPID" 2>/dev/null
  wait "$SPID" 2>/dev/null
  lsof -ti "tcp:$PORT" -sTCP:LISTEN 2>/dev/null | xargs kill 2>/dev/null
  SPID=""
}

echo "=== A1 ธงเปิด: production build + ตรวจ bundle"
NEXT_PUBLIC_FEATURE_XRAY=1 npm run build > "$L/build-on.log" 2>&1; echo "build-on exit=$?"
node scripts/check-xray-bundle.mjs on > "$L/bundle-on.log" 2>&1; echo "bundle-on exit=$?"
echo "=== A2 ธงปิด (ค่าเริ่มต้น): production build + ตรวจ bundle"
npm run build > "$L/build-off.log" 2>&1; echo "build-off exit=$?"
node scripts/check-xray-bundle.mjs off > "$L/bundle-off.log" 2>&1; echo "bundle-off exit=$?"

echo "=== B1 ธงเปิด: e2e บน next dev :3500"
NEXT_PUBLIC_FEATURE_XRAY=1 start_dev 3500 || exit 1
BASE_URL=http://localhost:3500 SHOTS_DIR=evidence/dev4/raw node e2e/dev4-xray.mjs on 360 800 > "$L/e2e-on-360x800.log" 2>&1; echo "e2e-on 360x800 exit=$?"
BASE_URL=http://localhost:3500 SHOTS_DIR=evidence/dev4/320x700 node e2e/dev4-xray.mjs on 320 700 > "$L/e2e-on-320x700.log" 2>&1; echo "e2e-on 320x700 exit=$?"
stop_dev

echo "=== B2 ธงปิด: e2e + เส้นทางเต็ม Dev 2 บน next dev :3510"
start_dev 3510 || exit 1
BASE_URL=http://localhost:3510 node e2e/dev4-xray.mjs off 360 800 > "$L/e2e-off-360x800.log" 2>&1; echo "e2e-off 360x800 exit=$?"
BASE_URL=http://localhost:3510 node e2e/dev4-xray.mjs off 320 700 > "$L/e2e-off-320x700.log" 2>&1; echo "e2e-off 320x700 exit=$?"
BASE_URL=http://localhost:3510 node e2e/full-route.mjs 360 800 > "$L/full-route-off-360x800.log" 2>&1; echo "full-route-off 360x800 exit=$?"
BASE_URL=http://localhost:3510 node e2e/full-route.mjs 320 700 > "$L/full-route-off-320x700.log" 2>&1; echo "full-route-off 320x700 exit=$?"
stop_dev
echo "=== จบ"
