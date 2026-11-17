#!/bin/bash
# ชุดตรวจสุดท้ายของ Dev 5 (หลัง commit โค้ดสุดท้าย) — ต้องมี dev server พอร์ต 3100 (โหมด mock) รันอยู่แล้ว
#   cd app && TEACHER_CODE=chem-demo-2026 npm run dev -- -p 3100   แล้ว   bash evidence/dev5/run-final.sh
# ผลลัพธ์: evidence/dev5/logs/*.log + ภาพ evidence/dev5/closing-*.png (SHOTS_DIR)
# ชุดที่ใช้ธง X-Ray (พอร์ต 3500) รันแยก: NEXT_PUBLIC_FEATURE_XRAY=1 npm run dev -- -p 3500 แล้ว
#   BASE_URL=http://localhost:3500 node e2e/dev5-closing-bar.mjs [360 800 | 320 700] และ node e2e/dev4-xray.mjs on [360 800 | 320 700]
set -u
cd "$(dirname "$0")/../.."
OUT=evidence/dev5
mkdir -p "$OUT/logs"
git rev-parse --short HEAD > "$OUT/logs/code-commit.txt"
: > "$OUT/logs/summary.log"
export SHOTS_DIR="$PWD/$OUT"
for size in "360 800" "320 700"; do
  tag=${size// /x}
  node e2e/dev5-closing-bar.mjs $size > "$OUT/logs/dev5-closing-bar-$tag.log" 2>&1
  echo "dev5-closing-bar $tag exit=$?" | tee -a "$OUT/logs/summary.log"
done
unset SHOTS_DIR
for size in "360 800" "320 700"; do
  tag=${size// /x}
  node e2e/full-route.mjs $size > "$OUT/logs/full-route-$tag.log" 2>&1
  echo "full-route $tag exit=$?" | tee -a "$OUT/logs/summary.log"
done
node e2e/dev3-session.mjs > "$OUT/logs/dev3-session.log" 2>&1
echo "dev3-session exit=$?" | tee -a "$OUT/logs/summary.log"
echo ALL-DONE | tee -a "$OUT/logs/summary.log"
