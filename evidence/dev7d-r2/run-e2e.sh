#!/bin/bash
# Dev 7d รอบแก้ (H1/M1): e2e ที่ HEAD — ต้องมี next dev :3100 โหมด mock TEACHER_CODE=chem-demo-2026
#   ./run-e2e.sh student 360 800 | student 320 700 | teacher
cd "$(dirname "$0")/../.."
L=evidence/dev7d-r2/logs; S=evidence/dev7d-r2/shots; mkdir -p $L $S
case "$1" in
  student)
    SUM=$L/e2e-summary-student-$2x$3.txt; : > $SUM
    for t in full-route dev5-closing-bar dev6-leave dev7b-hints dev7c-results missions-1-2 missions-3-4 join-exam; do
      SHOTS_DIR=$S/$t-$2x$3 node e2e/$t.mjs $2 $3 > $L/e2e-$t-$2x$3.log 2>&1; echo "$t $2x$3 exit $?" >> $SUM
    done
    echo done >> $SUM ;;
  teacher)
    SUM=$L/e2e-summary-teacher.txt; : > $SUM
    for t in dev3-session dev3-teacher dev3-results dev7d-teacher dev3-projector; do
      SHOTS_DIR=$S/$t TEACHER_CODE=chem-demo-2026 node e2e/$t.mjs > $L/e2e-$t.log 2>&1; echo "$t exit $?" >> $SUM
    done
    echo done >> $SUM ;;
esac
