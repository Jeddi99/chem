#!/bin/bash
# รันชุดตรวจสุดท้ายของ Dev 3 fix 1 บนโค้ดสุดท้าย (เรียกจาก app/): load-sim 4 ฉาก -> build -> probe -> e2e -> gates
cd /Users/jeddilok/c/allproject/เคมี/app || exit 1
E=evidence/dev3-fix1
log() { echo "[$(date +%H:%M:%S)] $*" >> $E/run-all.progress; }
log "start"
# --- load-sim 4 ฉาก (เวลาจำลอง, ขนานกันได้) ---
run_sim() { name=$1; shift; { /usr/bin/time -p npx tsx scripts/load-sim/run.ts "$@"; echo "exit=$?"; } > $E/load-sim-$name.log 2>&1; log "load-sim $name done"; }
run_sim 2rooms-simul --players 100 &
run_sim 2rooms-stagger5 --players 100 --stagger-rooms-s 5 --out scripts/load-sim/last-run-staggered.json &
run_sim 1room-50 --players 50 --per-room 50 --out scripts/load-sim/last-run-1room-50.json &
run_sim 1room-32 --players 32 --per-room 60 --out scripts/load-sim/last-run-1room-32.json &
while pgrep -f "e2e/dev3-session.mjs" >/dev/null; do sleep 5; done
log "e2e run1 (pre-refactor build) finished"
wait
# --- build โค้ดสุดท้าย + เซิร์ฟเวอร์ ---
pkill -f "next start -p 3400"; sleep 1
npm run build > $E/build-final.log 2>&1; log "build exit=$?"
(TEACHER_CODE=probe-teacher-code TEACHER_SESSION_SECRET=probe-secret-0123456789abcdef nohup npx next start -p 3400 > $E/server-mock-final.log 2>&1 &)
(TEACHER_CODE=chem-demo-2026 TEACHER_SESSION_SECRET=dev-secret-0123456789abcdef nohup npx next dev -p 3100 > $E/server-dev.log 2>&1 &)
sleep 12
export BASE_URL=http://localhost:3400
MODE=locked node e2e/probe-mock-multitab.mjs > $E/final-probe-locked.log 2>&1; log "probe locked exit=$?"
MODE=fallback node e2e/probe-mock-multitab.mjs > $E/final-probe-fallback.log 2>&1; log "probe fallback exit=$?"
SS="SESSION_TEACHER_CODE=probe-teacher-code"
# --- e2e: session A + full-route ขนานกัน ---
( env $SS BASE_URL=http://localhost:3400 node e2e/dev3-session.mjs > $E/e2e-session-final-A.log 2>&1; log "session A exit=$?" ) &
( BASE_URL=http://localhost:3100 node e2e/full-route.mjs > $E/e2e-full-route.log 2>&1; log "full-route exit=$?" ) &
wait
# --- session B (หลัง A จบ) + สคริปต์ของ Dev 3 ที่ใช้ /dev ---
( env $SS BASE_URL=http://localhost:3400 node e2e/dev3-session.mjs > $E/e2e-session-final-B.log 2>&1; log "session B exit=$?" ) &
( for s in join-exam dev3-teacher dev3-projector dev3-results; do BASE_URL=http://localhost:3100 node e2e/$s.mjs > $E/e2e-$s.log 2>&1; log "$s exit=$?"; done ) &
wait
# --- gates ---
npm run lint > $E/lint.log 2>&1; log "lint exit=$?"
npm run typecheck > $E/typecheck.log 2>&1; log "typecheck exit=$?"
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run > $E/test-pg.log 2>&1; log "vitest+pg exit=$?"
npx vitest run > $E/test-nopg.log 2>&1; log "vitest nopg exit=$?"
log "ALLDONE"
