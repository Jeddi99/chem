#!/bin/bash
# mutation check ของที่เก็บคำใบ้ (Dev 7b): เปลี่ยนเงื่อนไขทีละจุด → เทสต์ต้องล้ม แล้วคืนไฟล์ด้วย git checkout
cd "$(dirname "$0")/../.."
OUT=evidence/dev7b/mutation.log
: > $OUT
run_mut() { # name file sed-expr
  local name="$1" file="$2" expr="$3"
  cp "$file" "$file.orig"
  sed -i '' "$expr" "$file"
  if cmp -s "$file" "$file.orig"; then echo "[$name] ไม่มีอะไรเปลี่ยน (รูปแบบไม่ตรง)" | tee -a $OUT; rm "$file.orig"; return; fi
  echo "=== [$name] $file" | tee -a $OUT
  diff "$file.orig" "$file" | tee -a $OUT
  npx vitest run src/store src/student/hint 2>&1 | grep -E "Test Files|Tests |FAIL|✗|×" | head -12 | tee -a $OUT
  mv "$file.orig" "$file"
}
run_mut "M1 ข้ามระดับได้ (ตัด canOpenHintLevel)" src/store/hint-ops.ts 's/if (!isHintLevel(level) || !canOpenHintLevel(levels, p.rowId, level))/if (!isHintLevel(level))/'
run_mut "M2 อ่านซ้ำระดับปัจจุบันก็บันทึกใหม่" src/store/hint-ops.ts 's/if (level <= hintLevelOf(levels, p.rowId))/if (level < hintLevelOf(levels, p.rowId))/'
run_mut "M3 ไม่ติด hintLevels ลง Attempt" src/store/mock-store.ts 's/Object.keys(levels).length > 0/Object.keys(levels).length > 99/'
run_mut "M4 เชื่อค่าจากผู้เล่น: ข้ามการเลือกข้อเลือกข้อสุดท้าย (pick ได้ none เสมอ)" src/store/hint-ops.ts 's/return rowId === null ? "none" : { attempt: a, rowId };/return { attempt: a, rowId: rowId ?? "s1.instrument" };/'
git status --short src | tee -a $OUT
echo "เสร็จ (ไฟล์ src ต้องไม่มีการเปลี่ยนแปลง)" | tee -a $OUT
