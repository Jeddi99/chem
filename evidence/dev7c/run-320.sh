#!/bin/bash
# regression ที่ 320x700 ส่วนที่เหลือของ Dev 7c (ต่อจาก run-checks.sh ที่ถูกตัดเวลา)
cd "$(dirname "$0")/../.."
OUT=evidence/dev7c
for s in dev5-closing-bar dev6-leave dev7b-hints; do
  node e2e/$s.mjs 320 700 > $OUT/regress-$s-320x700.log 2>&1
  echo "$s 320x700 exit $?" >> $OUT/checks-summary.txt
done
echo done >> $OUT/checks-summary.txt
