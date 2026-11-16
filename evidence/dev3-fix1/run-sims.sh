#!/bin/bash
# รัน load-sim ใหม่ทุกฉากบนโค้ดสุดท้าย (เรียกจาก app/) — ผลเขียนทับ scripts/load-sim/last-run*.json ทุกไฟล์
cd /Users/jeddilok/c/allproject/เคมี/app || exit 1
E=evidence/dev3-fix1
P=$E/run-sims.progress
: > $P
run_sim() { name=$1; shift; { /usr/bin/time -p npx tsx scripts/load-sim/run.ts "$@"; echo "exit=$?"; } > $E/load-sim-$name.log 2>&1; echo "[$(date +%H:%M:%S)] $name done" >> $P; }
run_sim 2rooms-simul --players 100 &
run_sim 2rooms-stagger5 --players 100 --stagger-rooms-s 5 --out scripts/load-sim/last-run-staggered.json &
run_sim 2rooms-simul-nolimiter --players 100 --bell-spacing-ms 0 --out scripts/load-sim/last-run-nolimiter.json &
run_sim 1room-50 --players 50 --per-room 50 --out scripts/load-sim/last-run-1room-50.json &
run_sim 1room-32 --players 32 --per-room 60 --out scripts/load-sim/last-run-1room-32.json &
wait
echo "[$(date +%H:%M:%S)] ALLDONE" >> $P
