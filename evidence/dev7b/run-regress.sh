#!/bin/bash
# regression e2e ของการ์ด Dev 7b (LabHeader เปลี่ยนโครงปุ่ม + มีปุ่มคำใบ้เพิ่ม) — ต้องมี npm run dev -- -p 3100 รันอยู่
cd "$(dirname "$0")/../.."
OUT=evidence/dev7b
rm -f $OUT/regress-summary.txt
for s in full-route dev5-closing-bar dev6-leave; do
  node e2e/$s.mjs > $OUT/regress-$s-360x800.log 2>&1
  echo "$s 360x800 exit $?" >> $OUT/regress-summary.txt
done
node e2e/dev5-closing-bar.mjs 320 700 > $OUT/regress-dev5-closing-bar-320x700.log 2>&1
echo "dev5-closing-bar 320x700 exit $?" >> $OUT/regress-summary.txt
echo done >> $OUT/regress-summary.txt
