#!/bin/bash
# lane runner สำหรับ gate Dev 7d: run-e2e-lane.sh <lane-name> <W> <H> script1 script2 ...  (W/H = - สำหรับสคริปต์ที่ไม่มี viewport arg)
cd "$(dirname "$0")/../.."
OUT=evidence/dev7d
LANE=$1; W=$2; H=$3; shift 3
for s in "$@"; do
  if [ "$W" = "-" ]; then SUF=""; ARGS=""; LBL="(no viewport)"; else SUF="-${W}x${H}"; ARGS="$W $H"; LBL="${W}x${H}"; fi
  START=$(date +%s)
  TEACHER_CODE=chem-demo-2026 node e2e/$s.mjs $ARGS > $OUT/e2e-$s$SUF.log 2>&1
  EC=$?
  echo "$s $LBL exit $EC ($(( $(date +%s) - START ))s)" >> $OUT/e2e-summary-$LANE.txt
done
echo done >> $OUT/e2e-summary-$LANE.txt
