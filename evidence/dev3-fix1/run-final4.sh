#!/bin/bash
# รอบสุดท้ายของ Dev 3 fix 1b บนโค้ดสุดท้าย (เรียกจาก app/): gates -> build -> เซิร์ฟเวอร์ 3400 (next start) + 3100 (next dev) -> probe -> e2e
# join-exam x3 รันแยกก่อนหน้า (e2e-final-join-exam-{1,2,3}.log) บน src เดียวกัน
cd /Users/jeddilok/c/allproject/เคมี/app || exit 1
E=evidence/dev3-fix1
P=$E/run-final4.progress
: > $P
log() { echo "[$(date +%H:%M:%S)] $*" >> $P; }
log start
# --- gates ---
npm run lint > $E/lint.log 2>&1; log "lint exit=$?"
npm run typecheck > $E/typecheck.log 2>&1; log "typecheck exit=$?"
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run > $E/test-pg.log 2>&1; log "vitest+pg exit=$?"
npx vitest run > $E/test-nopg.log 2>&1; log "vitest nopg exit=$?"
# --- build (ปิดเซิร์ฟเวอร์ทดสอบของงานนี้ก่อน) ---
pkill -f "next start -p 3400"; pkill -f "next dev -p 3100"; sleep 2
npm run build > $E/build-final.log 2>&1; log "build exit=$?"
(TEACHER_CODE=probe-teacher-code TEACHER_SESSION_SECRET=probe-secret-0123456789abcdef nohup npx next start -p 3400 > $E/server-mock-final.log 2>&1 &)
(TEACHER_CODE=chem-demo-2026 TEACHER_SESSION_SECRET=dev-secret-0123456789abcdef nohup npx next dev -p 3100 > $E/server-dev.log 2>&1 &)
sleep 15
curl -s -o /dev/null http://localhost:3100/dev; curl -s -o /dev/null http://localhost:3100/
# --- probe 3 แท็บ ---
export BASE_URL=http://localhost:3400
MODE=locked node e2e/probe-mock-multitab.mjs > $E/final-probe-locked.log 2>&1; log "probe locked exit=$?"
MODE=fallback node e2e/probe-mock-multitab.mjs > $E/final-probe-fallback.log 2>&1; log "probe fallback exit=$?"
SS="SESSION_TEACHER_CODE=probe-teacher-code"
# --- session A + full-route ขนานกัน ---
( env $SS BASE_URL=http://localhost:3400 node e2e/dev3-session.mjs > $E/e2e-session-final-A.log 2>&1; log "session A exit=$?" ) &
( BASE_URL=http://localhost:3100 node e2e/full-route.mjs > $E/e2e-full-route.log 2>&1; log "full-route exit=$?" ) &
wait
# --- session B (หลัง A จบ) + สคริปต์ของ Dev 3 ที่ใช้ /dev ---
( env $SS BASE_URL=http://localhost:3400 node e2e/dev3-session.mjs > $E/e2e-session-final-B.log 2>&1; log "session B exit=$?" ) &
( for s in dev3-teacher dev3-projector dev3-results; do BASE_URL=http://localhost:3100 node e2e/$s.mjs > $E/e2e-$s.log 2>&1; log "$s exit=$?"; done ) &
wait
log ALLDONE
