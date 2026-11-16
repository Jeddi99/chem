#!/bin/bash
# QA รอบ 2 (Dev 3 fix 1b) ตรวจเองบน HEAD f63a275 — เรียกจาก app/
cd "/Users/jeddilok/c/allproject/เคมี/app" || exit 1
E=evidence/qa-dev3-fix1
P=$E/progress.log
: > $P
log() { echo "[$(date +%H:%M:%S)] $*" >> $P; }
log "start HEAD=$(git rev-parse --short HEAD) dirty=$(git status --porcelain | wc -l | tr -d ' ')"
npm run lint > $E/lint.log 2>&1; log "lint exit=$?"
npm run typecheck > $E/typecheck.log 2>&1; log "typecheck exit=$?"
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run > $E/test-pg.log 2>&1; log "vitest+pg exit=$?"
npx vitest run > $E/test-nopg.log 2>&1; log "vitest nopg exit=$?"
pkill -f "next start -p 3400"; pkill -f "next dev -p 3100"; sleep 2
npm run build > $E/build.log 2>&1; log "build exit=$?"
(TEACHER_CODE=probe-teacher-code TEACHER_SESSION_SECRET=probe-secret-0123456789abcdef nohup npx next start -p 3400 > $E/server-3400.log 2>&1 &)
(TEACHER_CODE=chem-demo-2026 TEACHER_SESSION_SECRET=dev-secret-0123456789abcdef nohup npx next dev -p 3100 > $E/server-3100.log 2>&1 &)
sleep 15
curl -s -o /dev/null http://localhost:3100/dev; curl -s -o /dev/null http://localhost:3100/; curl -s -o /dev/null http://localhost:3400/
export BASE_URL=http://localhost:3400
MODE=locked node e2e/probe-mock-multitab.mjs > $E/probe-locked.log 2>&1; log "probe locked exit=$?"
MODE=fallback node e2e/probe-mock-multitab.mjs > $E/probe-fallback.log 2>&1; log "probe fallback exit=$?"
# join-exam x3 ติดกัน (dev :3100 เหมือนที่ dev รัน)
for i in 1 2 3; do BASE_URL=http://localhost:3100 node e2e/join-exam.mjs > $E/join-exam-$i.log 2>&1; log "join-exam $i exit=$?"; done
SS="SESSION_TEACHER_CODE=probe-teacher-code"
( env $SS BASE_URL=http://localhost:3400 node e2e/dev3-session.mjs > $E/session-A.log 2>&1; log "session A exit=$?" ) &
( BASE_URL=http://localhost:3100 node e2e/full-route.mjs > $E/full-route.log 2>&1; log "full-route exit=$?" ) &
wait
env $SS BASE_URL=http://localhost:3400 node e2e/dev3-session.mjs > $E/session-B.log 2>&1; log "session B exit=$?"
pkill -f "next start -p 3400"; pkill -f "next dev -p 3100"; sleep 2
log "ports after stop: $(lsof -nP -iTCP:3100 -iTCP:3400 -sTCP:LISTEN | wc -l | tr -d ' ') listeners; 3210 alive=$(lsof -nP -iTCP:3210 -sTCP:LISTEN | grep -c LISTEN)"
log ALLDONE
