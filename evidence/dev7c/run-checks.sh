#!/bin/bash
# ตรวจรวมของการ์ด Dev 7c — ต้องมี npm run dev -- -p 3100 (TEACHER_CODE=chem-demo-2026) รันอยู่
cd "$(dirname "$0")/../.."
OUT=evidence/dev7c
rm -f $OUT/checks-summary.txt
npx tsc --noEmit > $OUT/tsc.log 2>&1; echo "tsc exit $?" >> $OUT/checks-summary.txt
npx eslint > $OUT/lint.log 2>&1; echo "eslint exit $?" >> $OUT/checks-summary.txt
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run > $OUT/vitest.log 2>&1; echo "vitest(+PG) exit $?" >> $OUT/checks-summary.txt
for sz in "360 800" "320 700"; do set -- $sz
  node e2e/full-route.mjs $1 $2 > $OUT/regress-full-route-$1x$2.log 2>&1; echo "full-route $1x$2 exit $?" >> $OUT/checks-summary.txt
  node e2e/dev5-closing-bar.mjs $1 $2 > $OUT/regress-dev5-closing-bar-$1x$2.log 2>&1; echo "dev5-closing-bar $1x$2 exit $?" >> $OUT/checks-summary.txt
  node e2e/dev6-leave.mjs $1 $2 > $OUT/regress-dev6-leave-$1x$2.log 2>&1; echo "dev6-leave $1x$2 exit $?" >> $OUT/checks-summary.txt
  node e2e/dev7b-hints.mjs $1 $2 > $OUT/regress-dev7b-hints-$1x$2.log 2>&1; echo "dev7b-hints $1x$2 exit $?" >> $OUT/checks-summary.txt
done
echo done >> $OUT/checks-summary.txt
