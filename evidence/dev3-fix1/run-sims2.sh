#!/bin/bash
# load-sim 5 ฉาก (โหมด mock) รันใหม่บนโค้ดสุดท้ายของ Dev 3 fix 1b — mock-store เปลี่ยน (ระเบียนเจ้าของเดียวเขียน synchronous) จึงรันซ้ำให้ตัวเลขใน README มาจากโค้ดสุดท้าย
cd /Users/jeddilok/c/allproject/เคมี/app || exit 1
E=evidence/dev3-fix1
P=$E/run-sims2.progress
: > $P
log() { echo "[$(date +%H:%M:%S)] $*" >> $P; }
run_sim() { name=$1; shift; { /usr/bin/time -p npx tsx scripts/load-sim/run.ts "$@"; echo "exit=$?"; } > $E/load-sim-$name.log 2>&1; log "load-sim $name done"; }
run_sim 2rooms-simul --players 100 &
run_sim 2rooms-simul-nolimiter --players 100 --bell-spacing-ms 0 --out scripts/load-sim/last-run-nolimiter.json &
run_sim 2rooms-stagger5 --players 100 --stagger-rooms-s 5 --out scripts/load-sim/last-run-staggered.json &
run_sim 1room-50 --players 50 --per-room 50 --out scripts/load-sim/last-run-1room-50.json &
run_sim 1room-32 --players 32 --per-room 60 --out scripts/load-sim/last-run-1room-32.json &
wait
log ALLDONE
