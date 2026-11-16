#!/bin/bash
# รอบสุดท้ายหลังแก้ lint: local-pg load-sim + e2e สคริปต์ของ Dev 3 / join-exam ที่แก้ตัวแปรที่ไม่ใช้ (เรียกจาก app/; dev server 3100 ยังรันอยู่)
cd /Users/jeddilok/c/allproject/เคมี/app || exit 1
E=evidence/dev3-fix1
P=$E/run-final2.progress
: > $P
log() { echo "[$(date +%H:%M:%S)] $*" >> $P; }
( TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres /usr/bin/time -p npx tsx scripts/load-sim/run.ts --env local-pg --players 20 --per-room 10 --lesson-scale 0.05 --out scripts/load-sim/last-run-local-pg.json > $E/load-sim-local-pg.log 2>&1; log "local-pg exit=$?" ) &
( for s in join-exam join-exam dev3-teacher dev3-projector dev3-results; do n=$s; [ -f $E/e2e2-$n.log ] && n=$s-b; BASE_URL=http://localhost:3100 node e2e/$s.mjs > $E/e2e2-$n.log 2>&1; log "$n exit=$?"; done ) &
wait
log ALLDONE
