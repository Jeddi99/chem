#!/bin/bash
# e2e ของ Dev 3 / join-exam หลังแก้ตัวแปรที่ไม่ใช้ (dev server :3100 ต้องรันอยู่) — join-exam รัน 2 รอบเพราะข้อสอบสุ่มลำดับตามรหัสห้อง
cd /Users/jeddilok/c/allproject/เคมี/app || exit 1
E=evidence/dev3-fix1
P=$E/run-final3.progress
: > $P
log() { echo "[$(date +%H:%M:%S)] $*" >> $P; }
for i in $(seq 1 30); do curl -s -o /dev/null http://localhost:3100/dev && break; sleep 2; done
BASE_URL=http://localhost:3100 node e2e/join-exam.mjs > $E/e2e2-join-exam-1.log 2>&1; log "join-exam#1 exit=$?"
BASE_URL=http://localhost:3100 node e2e/join-exam.mjs > $E/e2e2-join-exam-2.log 2>&1; log "join-exam#2 exit=$?"
BASE_URL=http://localhost:3100 node e2e/join-exam.mjs > $E/e2e2-join-exam-3.log 2>&1; log "join-exam#3 exit=$?"
BASE_URL=http://localhost:3100 node e2e/dev3-teacher.mjs > $E/e2e2-dev3-teacher.log 2>&1; log "dev3-teacher exit=$?"
BASE_URL=http://localhost:3100 node e2e/dev3-projector.mjs > $E/e2e2-dev3-projector.log 2>&1; log "dev3-projector exit=$?"
BASE_URL=http://localhost:3100 node e2e/dev3-results.mjs > $E/e2e2-dev3-results.log 2>&1; log "dev3-results exit=$?"
log ALLDONE
