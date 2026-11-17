#!/bin/bash
# QA Dev 7d: e2e ทั้งชุดที่ HEAD (ต้องมี next dev :3100 โหมด mock TEACHER_CODE=chem-demo-2026)
cd "$(dirname "$0")/../.."
L=evidence/qa-dev7d/logs; S=evidence/qa-dev7d/shots; mkdir -p $L $S
SUM=$L/e2e-summary.txt; : > $SUM
for sz in "360 800" "320 700"; do set -- $sz
  for t in full-route dev5-closing-bar dev6-leave dev7b-hints dev7c-results missions-1-2 missions-3-4 join-exam; do
    SHOTS_DIR=$S/$t-$1x$2 node e2e/$t.mjs $1 $2 > $L/e2e-$t-$1x$2.log 2>&1; echo "$t $1x$2 exit $?" >> $SUM
  done
done
for t in dev3-session dev3-teacher dev3-results dev7d-teacher dev3-projector dev4-xray; do
  SHOTS_DIR=$S/$t TEACHER_CODE=chem-demo-2026 node e2e/$t.mjs > $L/e2e-$t.log 2>&1; echo "$t exit $?" >> $SUM
done
echo done >> $SUM
