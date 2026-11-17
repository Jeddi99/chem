#!/bin/bash
# mutation เล็ก ๆ ของ Dev 7c: ใส่บั๊ก 4 จุดทีละจุด รัน vitest แถว store+student ต้องล้ม แล้วคืนค่า (git checkout)
cd "$(dirname "$0")/../.."
OUT=evidence/dev7c/mutation.log
: > $OUT
run() { # name file perl-expr
  name="$1"; file="$2"; expr="$3"
  cp "$file" /tmp/mut.bak 2>/dev/null || cp "$file" "$TMPDIR/mut.bak"
  perl -0pi -e "$expr" "$file"
  if git diff --quiet -- "$file"; then echo "$name: MUTATION NOT APPLIED" >> $OUT; return; fi
  npx vitest run src/store src/student > /tmp/mut-run.log 2>&1
  code=$?
  fails=$(grep -E "^\s+Tests " /tmp/mut-run.log | tr -s ' ')
  echo "$name: vitest exit $code ($fails)" >> $OUT
  git checkout -q -- "$file"
}
run "M1 คะแนนด่านในอันดับใช้ความแม่นยำแทน (derive score)" src/store/derive.ts 's/score: entry\.score,/score: entry.accuracyPct,/'
run "M2 รวมจบเกมคำใบ้เป็น 0 เสมอ (finish hintCount)" src/student/finish-logic.ts 's/const n = hintCount\(best\?\.hintLevels\);/const n = 0 * hintCount(best?.hintLevels);/'
run "M3 ข้อที่ยังได้ 0 ถูกเรียกชื่อบนหน้าเฉลยเป็นถูกหัก (ตัดกิ่ง earned<=EPS)" src/student/score-logic.ts 's/if \(d\.earned <= EPS\) return \{[^\n]*\n//'
run "M4 ครึ่งคะแนนเขียนว่าทำถูก (full เสมอ)" src/student/score-logic.ts 's/const full = d\.earned >= d\.maxPoints - EPS;/const full = true;/'
git status --short -- src | head -5 >> $OUT
echo "restored: $(git status --short -- src | wc -l) src files modified" >> $OUT
