# RESULT — Dev 1 แกนคำนวณเคมีและคะแนน (การ์ด t_b534d336)

ผู้ทำ: มะลิ·Dev · โฟลเดอร์: `/Users/jeddilok/c/allproject/เคมี/app` (git local เท่านั้น ไม่ได้ push/deploy/สร้างบัญชี/ใช้บริการภายนอก)
commit ของโค้ดที่ตรวจ: **e9eb040** (commit ถัดไปมีเฉพาะ RESULT.md + PROGRESS.md — ยืนยันด้วย `git diff --stat e9eb040 HEAD`)
ไม่ได้แก้ไฟล์นอก `app/` (อ่านอย่างเดียว: REQUIREMENTS.md, GLOSSARY.md, docs/, handoffs/, design/)

## สิ่งที่ทำ (ตรงขอบเขต 8 ข้อ)
| # | งาน | ไฟล์ใน `src/core/` |
|---|---|---|
| โครง | Next.js 16 (App Router) + TypeScript + Tailwind + Vitest; หน้าแรกว่าง "ยังไม่มีหน้าจอ"; เปลี่ยน `next/font/google` เป็นฟอนต์ระบบ (ไม่ดึงจากอินเทอร์เน็ต) | `src/app/*` |
| 1 | โมเดลข้อมูลตาม GLOSSARY (ห้องเกม ผู้เล่น ด่าน ครั้งที่ทำ การกระทำในแล็บ รหัสข้อผิดพลาด 24 รหัส + ด้าน) | `types.ts`, `error-codes.ts` |
| 2 | Factor-Label: บล็อก ตัดหน่วย หน่วยเหลือ ผลคูณปัจจุบัน (ไม่มีถูกผิดระหว่างต่อ) ตรวจ chain ด่าน 2-4 + chain เฉลยตามคู่มือ | `factor-label.ts`, `missions.ts` |
| 3 | ตัวจำลองแล็บ state machine ต่อด่าน (pure, ลำดับใดก็ได้, เกินขีด=ทำใหม่, ตัวละลายหายตามข้อ 3) | `lab-sim.ts` |
| 4 | ตัวให้คะแนนต่อครั้งที่ทำ: Cognitive / Procedural / ความแม่นยำ % / รหัส+ด้าน / breakdown รายแถว; ค่าคงที่ทุกตัวอยู่ใน `scoring-config.ts` (อ้างข้อ SCORING.md) | `scoring.ts`, `scoring-config.ts` |
| 5 | อันดับ: ครั้งดีสุดต่อด่าน, รายด่าน, รวม, เสมอดูเวลา, อันดับเท่ากัน (1,2,2,4), แท่นรางวัล | `ranking.ts` |
| 6 | สรุปข้อผิดพลาดหน้าครู (ครั้งแรกของด่าน, 3 ด้าน, คำแนะนำตามข้อ 6) | `error-summary.ts` |
| 7 | ข้อสอบ 10 ข้อ (ข้อมูลสร้างจาก docs/TEST-ITEMS.md ด้วย `scripts/gen-test-items.mjs`), สลับข้อ/ตัวเลือกตาม seed, ตัวตรวจ | `exam.ts`, `test-items.data.ts` |
| 8 | แถว Excel 4 แผ่น (array ของ object, ยังไม่เขียน .xlsx) | `excel-rows.ts` |

## คำสั่งที่รันและผลจริง (จาก commit e9eb040, Node v26.12.0 / npm 11.20.0)
```
npm run lint        → eslint ไม่มี error/warning
npm run typecheck   → tsc --noEmit ผ่าน ไม่มี error
npm test            → Test Files 9 passed (9) · Tests 247 passed (247)
                       config 7, factor-label 21, lab-sim 36, scoring 115, ranking 16,
                       error-summary 11, exam 17, excel-rows 15, integration 9
npm run build       → ✓ Compiled successfully · Finished TypeScript · Route: ○ / และ ○ /_not-found (static)
```
(รอบแรกก่อนแก้ข้อมูลขาเข้าเสียมี 239 เทสต์ ผ่านหมด; เพิ่มกรณีขอบเป็น 247)

## เทียบรายการทดสอบในการ์ด
| กรณีในการ์ด | ผล | เทสต์ (ไฟล์ > ชื่อ) |
|---|---|---|
| ด่าน 2 ถูกทุกขั้น ชั่ง 2.338 g → 0.4001, ≥ 99.9% | 0.4001 mol/L, ความแม่นยำ 99.983%, Cog 100 / Proc 100, ไม่มีรหัส | scoring.test > "ตามการ์ด: ด่าน 2" |
| คำนวณ 2.3 ชั่ง 2.300 → ชั่งเต็ม 0.3936 | ชั่ง 20/20, 0.3936 mol/L, ความแม่นยำ 98.4% | เช่นเดียวกัน |
| ไม่ชะบีกเกอร์ → หาย 2.0% P-RINSE-B Proc −12 | หาย 2.0% (0.02), P-RINSE-B (procedural), Proc 88 | เช่นเดียวกัน + lab-sim.test "ตัวละลายที่หาย" |
| ชั่งคลาด 0.06 g → ครึ่ง | 10/20 + P-WEIGH, Proc 90 | เช่นเดียวกัน |
| เกินขีด → ไม่มีความแม่นยำ P-OVER | status `redo`, accuracy null, P-OVER | เช่นเดียวกัน |
| ด่าน 3 ถูก → 10 mL ได้ 0.04001 | 0.04001 mol/L, 99.975% | "ตามการ์ด: ด่าน 3 และ 4" |
| ด่าน 4: 75 mL → 4.5 → C-V75; 6 mL/100 mL → 0.0030 | C-V75 (+C-MOL, ไม่มี C-ANSWER — Q7); 0.0030 mol/L 100% | เช่นเดียวกัน |
| คำนวณผิดแต่มือตรงที่ตนคำนวณ → ไม่มี P-WEIGH/P-PIPETTE | ตอบ 3.0 ชั่ง 3.000 → มีแค่ C-ANSWER; ตอบ 5 mL ปิเปตต์ 5 → ไม่มี P-PIPETTE (ปิเปตต์ 10 → มี) | "ไม่นับซ้ำ" |
| ลำดับแปลก ๆ ไม่ล้ม | ปรับปริมาตรก่อนเท, ไม่เลือกภาชนะ, ค่า NaN/ติดลบ/ชนิดผิด/null, fuzz 1,600 ชุด (400/ด่าน) ไม่ล้ม | lab-sim.test, scoring.test |
| อันดับ เสมอ → เวลา | เสมอความแม่นยำ ใช้เวลาตัดสิน; เสมอทั้งคู่ → อันดับเดียวกัน | ranking.test, integration.test |
| ข้อสอบ seed เดิม = ผลเดิม; เฉลยตรง TEST-ITEMS.md ทั้ง 10 ข้อ | ก,ข,ข... = ค,ข,ข,ก,ค,ข,ค,ง,ก,ค; ทดสอบเทียบไฟล์ docs/TEST-ITEMS.md ทุกตัวอักษร (อ่านอย่างเดียว) | exam.test |
| ทุกค่าตาราง SCORING.md ข้อ 2-5 ≥ 1 กรณี | ตารางกรณี 86 กรณี: ทุก 33 แถวคะแนน (ด่าน 1=3, 2=11, 3=9, 4=10) มีกรณี "ผิด" และ 7 แถวมีกรณี "ครึ่ง"; ครบทั้ง 24 รหัส; ทุกด่านทำถูก = เต็มทุกแถว | scoring.test > "ทุกค่าในตาราง..." |

## จุดที่ SCORING.md กำกวม → `OPEN-QUESTIONS.md` (18 ข้อ) — ขอให้ CTO/เจ้าของดู 6 ข้อที่ **ต้องตัดสิน**
- **Q1** เกินขีดเริ่มที่ +0.1 mL (ในช่วง ±0.1 ได้เต็ม; เหนือ +0.1 = P-OVER ทำใหม่; ครึ่งคะแนนใช้ด้านต่ำกว่าขีดเท่านั้น)
- **Q2** แถวที่ได้ครึ่งคะแนนบันทึกรหัสด้วย (ชั่งคลาด 0.06 g → P-WEIGH)
- **Q4** รับค่าไม่ปัด (2.3376 g, 9.9975 mL) เพิ่มจากรายการในตาราง — สลับเป็นเข้มงวดได้ที่ `ASSUMPTION.acceptRoundingsOfExact`
- **Q5** แถวหลายรหัส/หลายเงื่อนไขได้ทั้งแถวหรือ 0
- **Q11** นิยามครั้งดีสุด/อันดับรวม (ด่านไม่มีผล = 0, ครั้งดีสุดทั้ง 3 ค่ามาจากครั้งเดียวกัน)
- **Q12** 8 รหัสไม่มีคำแนะนำในตาราง (ผลคืน `advice=null` + `fallback`)

## ยังไม่ได้ทำ / ข้อจำกัด
- ไม่มีหน้าจอ, Supabase, realtime, deploy, Molecular X-Ray (นอกขอบเขต); ไม่เขียนไฟล์ .xlsx
- เวลา (`durationSec`) ต้องส่งจากผู้เรียกใช้ core (core ไม่มีนาฬิกา); ตัวเลือกเหตุผลผิดของด่าน 1 (Q14) และพารามิเตอร์จำลองแล็บ (Q15) เป็นร่างของ Dev
- เนื้อหาข้อสอบยังไม่ผ่านผู้เชี่ยวชาญ (ตามบรรทัดสถานะใน docs/TEST-ITEMS.md)
- `npm audit` รายงานช่องโหว่ระดับ moderate ใน dev-dependency ของ scaffold — ไม่ได้แก้ (ไม่อยู่ในขอบเขต; ไม่ได้รัน audit fix)
- การ์ดนี้ข้าม UX ตามเหตุผลของ CTO; QA ไม่ถูกข้าม → ส่ง same-card QA

## ให้ QA ตรวจ (ตามการ์ด)
1. รัน `npm install && npm run build && npm test` จาก commit ที่ระบุ
2. เทียบ `src/core/scoring-config.ts` กับ docs/SCORING.md ทีละค่า (`SCORE_TABLE` = ตารางข้อ 2-5 ทุกแถว, `TOLERANCE`, `SOLUTE_LOSS`, `ACCEPTED_ANSWERS`, `REMEDIAL_ADVICE`; ส่วน `ASSUMPTION` คือค่าที่ SCORING.md ไม่ได้กำหนด)
3. คำนวณมือซ้ำ: ด่าน 2 = 0.40 × 100/1000 × 58.44 = 2.3376 g; ด่าน 3 = 0.040 × 100/1000 = 0.0040 mol → ÷ 0.4001 × 1000 = 9.9975 ≈ 10 mL; ด่าน 4 = 0.003 × 100/1000 = 3×10⁻⁴ mol → ÷ 0.050 × 1000 = 6 mL
4. เพิ่มกรณีขอบที่ Dev ไม่ได้ทำ แล้วเขียน `QA-REPORT.md` ระบุ commit sha ที่ตรวจ


---

# RESULT — Dev 2 หน้าจอฝั่งนักเรียน (การ์ด t_de3c820c → 2a t_de3c820c, 2b t_47c6d85c, 2c t_2964bdb2, 2d t_aeab9967)

ผู้ทำ: มะลิ·Dev · โฟลเดอร์ `app/` (git local เท่านั้น ไม่ push/deploy/สร้างบัญชี/เรียกบริการภายนอก ไม่แก้ไฟล์นอก `app/` ไม่แก้ `src/core/`)
**commit ของโค้ดที่ตรวจ: `ada8901`** · commit ถัดไปมีเฉพาะ RESULT.md, PROGRESS.md และ `evidence/dev2/` (ยืนยัน: `git diff --stat ada8901 HEAD`) · ภาพหลักฐานถ่ายหลัง ada8901
commit รายขั้น: ขั้น 1 `6cb90aa` · 2-3 `86e3931`,`b2fb361` · 4-5 `23fe414`,`515e3fe`,`7218196`,`42b8a92` · 6-7 `aa6972b`,`0fcd15f` · 8 `3bc9c93` · 9-10 `ada8901`

## สิ่งที่ทำ (ตามขอบเขตการ์ด Dev 2)
| ขั้น | งาน | ไฟล์หลัก |
|---|---|---|
| 1 | ชั้นข้อมูล `GameStore` + mock localStorage + `/dev` (ไม่ถูก build ใน production) | `src/store/*`, `src/dev/*` |
| 2-3 | เข้าห้อง (PIN, เลขที่, ซ้ำ, QR, รอครู, เน็ตหลุด/กลับเอง, เข้าสาย) · สอบก่อน/หลัง 10 ข้อ 10 นาที | `src/student/screens/{JoinFlow,WaitingScreen,ExamScreen}.tsx` |
| 4-5 | ด่าน 2 เต็ม (Builder → โต๊ะแล็บ → ชั่ง → หยดปรับ → ส่งผล) · ด่าน 1 · หน้าผล | `src/student/lab/*`, `screens/{LabMissionScreen,Mission1Screen,ResultScreen}.tsx` |
| 6-7 | ด่าน 3 (2 ขั้น ปิเปตต์ 10 mL) · ด่าน 4 (แผน, 2 ขั้น, ปิเปตต์ 6 mL, แบ่งใช้ 75 mL) | `lab/{PlanView,mission4,builder-data}.ts(x)` |
| 8 | หน้ารอระหว่างด่าน (07) · เฉลยรายด่าน (08) · จบเกม (09: ด่านที่ขาดนับ 0 + ข้อความบอก) | `screens/{BetweenScreen,AnswersScreen,AnswerContent,FinishScreen}.tsx`, `between-logic.ts`, `answers-logic.ts`, `finish-logic.ts` |
| 9 | สคริปต์ Playwright เส้นทางเต็ม (ผู้เล่น 2 คน นับถอยหลังปิดด่านจริง) | `e2e/full-route.mjs`, `e2e/play.mjs`, `e2e/helpers.mjs` (+`startClosing/closeNow/botsFinish`) |
| 10 | lint/typecheck/test/build · ภาพหลักฐาน · ภาพเทียบกับแบบ | `evidence/dev2/`, `scripts/compare-shots.mjs` |

## คำสั่งที่รันและผลจริง (ที่ commit ada8901)
```
npm run lint        → eslint 0 error 0 warning
npm run typecheck   → tsc --noEmit ผ่าน
npm test            → Test Files 17 passed · Tests 418 passed (418)  [336 เดิมของ core ยังผ่านทั้งหมด; ขั้น 8 เพิ่ม 20 ใน src/student/screens-step8.test.ts]
npm run build       → ✓ Compiled · Route: ○ / และ ○ /_not-found (ไม่มี /dev)
next start -p 3200  → GET /dev = 404, GET / = 200 · grep "DevPanel|dev-bots" ใน .next/server และ .next/static = ไม่พบ
node e2e/full-route.mjs 360 800  → ผ่านทุกขั้น (20 ขั้น)
node e2e/full-route.mjs 320 700  → ผ่านทุกขั้น (20 ขั้น)
```
(e2e ต้องรัน `npm run dev -- -p 3100` ค้างไว้ก่อน; ผลสองขนาดรันซ้ำอีกครั้งหลัง commit สุดท้ายเพื่อถ่ายภาพหลักฐาน ผลเหมือนกัน — ดูหัวข้อภาพหลักฐาน) ก่อนหน้านี้สคริปต์ย่อย `join-exam.mjs`, `missions-1-2.mjs`, `missions-3-4.mjs` ผ่านที่ 360×800 และ 320×700 ตามที่การ์ด 2a-2c รายงาน (ไม่ได้รันซ้ำทั้งชุดในการ์ดนี้ ยกเว้นเส้นทางเต็มที่ครอบคลุมเส้นทางเดียวกัน)

## เทียบเกณฑ์ผ่านใน handoffs/DEV2-STUDENT-CARD.md
| เกณฑ์ | ผล | หลักฐาน |
|---|---|---|
| lint/typecheck/test/build ผ่าน เทสต์เดิม 336 ข้อผ่าน | ผ่าน | ข้างบน |
| เดินครบ เข้าห้อง → สอบก่อน → ด่าน 1 → 2 → 3 → 4 → สอบหลัง → จบเกม (mock, Chrome จริง, 360×800 และมีสคริปต์ใน repo) | ผ่าน | `e2e/full-route.mjs` (+320×700) |
| ด่าน 2 เล่นถูก ชั่ง 2.338 g → 0.4001 mol/L บนจอ | ผ่าน (ความแม่นยำ 99.98) | full-route ขั้น "ด่าน 2" |
| ไม่ชะบีกเกอร์ → คำใบ้ Procedural · เกินขีดต้องเททิ้งทำใหม่ | ผ่าน | `missions-1-2.mjs` (การ์ด 2b) |
| รีเฟรชกลางด่านทำต่อจากจุดเดิม | ผ่าน | `missions-1-2.mjs`, `missions-3-4.mjs`, และ full-route (รีเฟรชกลางนับถอยหลัง/จบเกม) |
| ไม่มีข้อความลำดับขั้นตอน/นาฬิกา/ชื่อนักเรียนในหน้าแล็บ | ผ่าน | ทุกสคริปต์ (regex ตรวจทุกหน้าแล็บ; หน้าผล/จบเกมมีเวลาที่ใช้ได้ตามแบบ) |
| 320×700 ไม่ล้นด้านข้าง เป้าแตะ ≥ 44 px | ผ่านทุกหน้าใหม่ของขั้น 8 และทุกหน้าที่เดินผ่าน | `layoutProblems` ใน full-route 320×700 |
| จบเกมกรณีขาดด่านมีอันดับรวม ด่านที่ขาดนับ 0 พร้อมข้อความ | ผ่าน (เลขที่ 16: เข้าสายตอนด่าน 3, ด่าน 4 ไม่เสร็จ → "39 จาก 39 คน" รวม 99.98 จาก 400 + ข้อความ) | full-route + `screens-step8.test.ts` |
| ภาพจริงเทียบแบบ ≥ 1 ภาพต่อไฟล์แบบ | ดูหัวข้อภาพหลักฐาน (9 ไฟล์เทียบได้ + ภาพที่ 10 เป็นหลักฐานว่าไม่มีปุ่ม X-Ray ตามขอบเขต) | `evidence/dev2/`, `evidence/dev2/compare/` |

## ภาพหลักฐาน (`app/evidence/dev2/`, ถ่ายหลัง ada8901 ด้วย `SHOTS_DIR=… node e2e/full-route.mjs`)
- 360×800: `01-join-4` `02-test-2` `03-m1-equipment-4` `04-m2-nacl-6` `05-m3-dilute-7` `06-m4-kmno4-9` `07-between-1…5, 4b` `08-answers-0,1,2,3,4` `09-finish-1,2` `10-xray-flag-off` — 320×700 ชุดเดียวกันที่ `evidence/dev2/320x700/`
- `evidence/dev2/compare/*.png` = ภาพวางคู่ "แบบที่อนุมัติ | แอปจริง" (สร้างด้วย `node scripts/compare-shots.mjs`) ชื่อภาพตรงกับภาพในแบบที่ `design/r2-full/shots/student/`
- ความต่างที่ตั้งใจ/ยอมรับได้: ข้อมูลผู้เล่น (อันดับ ค่าที่ได้ เวลา) ต่างจากตัวอย่างในแบบ · หน้าเฉลยมีปุ่มย้อนที่หัวจอ (แบบเป็นหน้าลิงก์) · 07-between-1 ถ่ายตอนผู้เล่นอยู่หน้า Builder ด่าน 2 (แบบวาดบนหน้าหยดปรับของด่าน 3) แถบสีส้มเหมือนกัน · 09-finish-2 ตามคำตอบเจ้าของ (มีอันดับรวม ด่านที่ขาดนับ 0) ไม่ใช่ "ยังไม่มีอันดับรวม" ตามแบบ · 10-xray: ไม่ได้ทำ X-Ray (นอกขอบเขต) ภาพที่ 10 จึงเป็นเฉลยด่าน 3 แสดงว่าไม่มีปุ่ม (Q36)

## จุดที่ต้องให้เจ้าของ/CTO ตัดสิน (รายละเอียดใน OPEN-QUESTIONS.md Q19-Q36)
- Q19/Q34(ข): เฉลยข้อสอบและเฉลยด่านอยู่ในบันเดิลฝั่งผู้เล่น (ล็อกด้วยหน้าจอ) — ควรตัดสินก่อนใช้จริง
- Q30: แผนด่าน 4 → ภาชนะใน core (บีกเกอร์แทนขวด 100 mL ไม่ถึงขีด)
- Q35(ก): core `rankOverall` ไม่ให้อันดับผู้เล่นที่ไม่มีผลเลยแม้ด่านเดียว (หน้าจอบอก "ยังไม่มีอันดับรวม" ไม่แต่งอันดับ)
- ข้อความที่ทีมเขียนใหม่ (ด่านที่ขาดนับ 0, สิ่งที่พบในครั้งแรก, หน้ารอกรณีขอบ Q33) รอเจ้าของตรวจ

## ยังไม่ได้ทำ / ข้อจำกัด
- Molecular X-Ray (ซ่อนหลัง flag ปิด ตามขอบเขต) · หน้าครู/จอโปรเจกเตอร์/Supabase/Excel (การ์ด Dev 3)
- ทดสอบเฉพาะโหมด mock localStorage ในเบราว์เซอร์เดียว (หลายแท็บ) ยังไม่ได้ทดสอบกับมือถือจริงหรือ Supabase
- e2e เส้นทางเต็มใช้เวลา ~3-4 นาที เพราะรอนับถอยหลังปิดด่านจริง 30 วินาทีสองครั้ง
- `LabBench.tsx` (464 บรรทัด) และ `lab-logic.ts` เป็น hotspot (ด่าน 2-4 ใช้ร่วมกัน) ถ้าเพิ่มต่อให้แยกไฟล์ต่อด่าน

## ให้ QA ตรวจ (same-card ตาม handoffs/DEV2-STUDENT-CARD.md)
รัน lint/typecheck/test/build เองจาก `ada8901` · เล่นจริงครบเส้นทางที่ 360×800 และ 320×700 เทียบ `evidence/dev2/compare/` · ลองทำผิด ≥ 5 แบบแล้วตรวจคะแนน/รหัสกับ docs/SCORING.md · รีเฟรช/ปิดเปิดแท็บกลางด่าน · ตรวจไม่มีชื่อนักเรียน/ลำดับขั้นตอน/นาฬิกาในแล็บ และ `/dev` ไม่อยู่ใน production build · เขียนต่อใน `QA-REPORT.md` (ระบุ commit sha)


---

# RESULT — Dev 3: ห้องเกม realtime · จอโปรเจกเตอร์ · หน้าครู · Export Excel (การ์ด t_eeb9677a)

> **ยังไม่ได้ทดสอบกับ Supabase จริง** (ยังไม่มีบัญชี) — โหมด Supabase ทดสอบกับ PostgreSQL 18 ในเครื่อง (route handler + PgStore จริง) และ Realtime Broadcast จำลองเท่านั้น รายการที่ต้องตรวจเมื่อมีบัญชีอยู่ใน `supabase/README.md` (หัวข้อ "ยังไม่ได้ทดสอบกับ Supabase จริง")
> ทั้งหมดเป็น local commit บน `app/` git (`bf6f37d`, `d4050a2`, และ commit เอกสาร/หลักฐานท้ายสุด) — ไม่ได้ push/deploy

## สิ่งที่ส่งมอบ
- **จอโปรเจกเตอร์ 3 หน้า** `/projector?room=` (1920×1080: รอผู้เล่น / ระหว่างด่านพร้อมวงแหวนนับถอยหลัง / แท่นรางวัลรายด่านและรวม พร้อมแอนิเมชัน 3→2→1) — `src/projector/**` เฉพาะเลขที่ ≤ 3 อันดับ ไม่มีชื่อ ไม่มีคะแนน
- **หน้าครู 3 หน้า** (1366×768) `/teacher` (ใส่รหัส + สร้างห้อง + รายการห้องเก่า) · `/teacher/control?room=` (ปุ่มหลักปุ่มเดียว, จำนวนยังไม่เสร็จ, ยืนยันปิดด่าน → นับถอยหลัง 30 วินาทีไม่มีปุ่มยกเลิก, ปลดล็อกเลขที่, แท่นรางวัล, ลบห้อง 3 ชั้น) · `/teacher/results?room=` (สรุปข้อผิดพลาด 3 ด้าน, คำแนะนำสอนซ่อมเสริมรวม 24 รหัส รวม 8 รหัสจาก CONTENT-ADDENDUM, ตารางรายบุคคล, Export Excel)
- **Export .xlsx 4 แผ่น** `src/export/xlsx.ts` (แพ็กเกจ `xlsx` 0.18.5 เขียนอย่างเดียว; ตัวสร้างแถวจาก core `buildExportSheets`; ด่านที่ขาด = ช่องว่าง; ไม่มีชื่อนักเรียน) — เทสต์อ่านกลับด้วย `XLSX.read` ที่ `src/export/xlsx.test.ts`
- **GameStore แบบ Supabase** `RemoteStore` (`src/store/remote-store.ts`) เลือกอัตโนมัติใน `getStore()` เมื่อมี `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` ครบ ไม่มี = mock เดิม (`npm run build` ผ่านโดยไม่มี ENV — ตรวจแล้ว)
- **SQL + RLS** `supabase/migrations/0001_chemcraft_init.sql` + `supabase/README.md` (ตั้งค่า, ENV, งบข้อความ, รายการตรวจเมื่อมีบัญชี) · **load-sim** `scripts/load-sim/` (`npm run load-sim`)
- **เส้นทาง e2e** `e2e/dev3-session.mjs` (ครู + จอโปรเจกเตอร์ + ผู้เล่น 3 แท็บ เดินครบคาบ), `dev3-teacher.mjs`, `dev3-projector.mjs`, `dev3-results.mjs`

## ความปลอดภัย (สถาปัตยกรรม — ดู PROGRESS.md)
- เบราว์เซอร์ไม่แตะตาราง Supabase เลย: RLS เปิดทุกตารางโดยไม่มี policy + revoke จาก anon/authenticated; ทุกอ่าน/เขียนผ่าน `/api/play` และ `/api/teacher/op` ที่ต่อ PostgreSQL ด้วย `SUPABASE_DB_URL` (เซิร์ฟเวอร์เท่านั้น) — เทสต์ `SET ROLE anon/authenticated` ถูกปฏิเสธทุกตาราง (pg-store.integration.test.ts)
- รหัสครู: `TEACHER_CODE` ใน ENV เซิร์ฟเวอร์ → คุกกี้ `cc_teacher` (HMAC, httpOnly, SameSite=Strict); `/api/teacher/op` ตรวจคุกกี้ก่อนอ่านเนื้อหา คำสั่งครูทุกอย่าง (เปิดขั้น ปิดด่าน ปลดล็อก ลบ) ไม่มีรหัส = 401 (http.test.ts + e2e) · `npm run check:client-bundle` (หลัง build, ใส่ `CHECK_TEACHER_CODE=<รหัสที่ใช้ตอน build>`) ตรวจ `.next/static` ไม่พบรหัสครู/`SUPABASE_DB_URL`/service key — ผ่านทั้ง build แบบไม่มี ENV และ build ที่ตั้ง canary ENV
- คะแนน: เซิร์ฟเวอร์คำนวณซ้ำจาก actions ด้วย `scoreAttempt` ไม่เชื่อ status/result/seed/duration จาก client; ครั้งที่ปิดแล้วแก้ไม่ได้; token ผิด = 403; ผู้เล่นอ่านได้เฉพาะของตนและ `getStandings` ของตน
- เลขที่ซ้ำ: เครื่องแรกได้สิทธิ์ เครื่องที่สองถูกปฏิเสธ ครูปลดล็อก เครื่องใหม่เข้าได้ คะแนนเดิมอยู่ครบ (integration test + e2e)
- **ข้อจำกัดที่ต้องรู้:** โหมด mock เก็บข้อมูลใน localStorage ของเบราว์เซอร์ → บังคับสิทธิ์ครูจริงไม่ได้ (ผู้ใช้เปิด DevTools แก้ได้) บังคับจริงเฉพาะโหมด Supabase

## งบข้อความ realtime (ผล load-sim จริง, mock, 100 ผู้เล่น = 2 ห้อง × 50, เวลาจำลอง 49 นาที, seed 1)
| | ผล | เพดาน |
|---|---|---|
| Realtime (กริ่ง + ส่งถึงผู้รับ) พีค | **53 /วินาที** | 100 |
| progress-http + Realtime พีค (ครูสองห้องกดพร้อมกัน = แย่สุด) | **82 /วินาที** (เหลื่อม 5 วินาที: 73) | 100 |
| การเชื่อมต่อ Realtime พร้อมกันสูงสุด | **104** | 200 |
| Presence | **0** | 20 |
- ก่อนปรับ (รันแรก): Realtime พีค 106, progress+Realtime 146 → ไม่ผ่าน จึงเพิ่ม 3 ตัวกันพีค: (1) `BellLimiter` กริ่งห่าง ≥ 1 วินาที/กริ่ง รวมกริ่งซ้ำของห้องเดียวกัน (`src/server/broadcast.ts`; **ต่ออินสแตนซ์เซิร์ฟเวอร์** — หลายอินสแตนซ์ไม่ถูกจำกัดร่วมกัน) (2) ครั้งที่เพิ่งเริ่มส่งหน่วงสุ่ม 0-6 วินาที (3) แคชผล `validateSession` "ok" 10 วินาที (คำขอ validateSession ลด ~75%: 96,154 → 24,081) — หน้านักเรียนไม่ต้องแก้
- ข้อจำกัดของตัวเลข: เวลาคิดของนักเรียนเป็นข้อสมมติ; การนับ "ข้อความต่อผู้รับ" เป็นโมเดลของเรา ไม่ได้วัดจาก Supabase จริง; ผลเมื่อต่อ Supabase จริงอาจต่าง (`--env supabase` เขียนแล้วแต่ **ยังไม่เคยรัน**)

## จุดที่ต่างจากแบบ / ข้อสังเกต (เจ้าของตัดสินได้ภายหลัง)
- ไม่มีสถานะ "หลุดเน็ต" รายเลขที่ (ไม่ใช้ Presence ตามข้อ 9) · ไม่มีนาฬิกาเวลาสอบระดับห้อง (ข้อสอบนับเวลาต่อคน) → ใช้ข้อความ "คนละ 10 นาที" · จอโปรเจกเตอร์: "พักก่อนด่านถัดไป" รวมกับ "ปิดด่านแล้ว", เพิ่มหน้า "จบเกมแล้ว" และหน้าข้อความ 5 แบบ (ไม่มีแบบ) · แดชบอร์ด: "ทุกด่านรวม" นับผู้เล่นคนละ 1 ครั้งต่อรหัส (core `recommendByDomain` ไม่ระบุด่านนับผู้เล่น×ด่าน) และ KPI "ด่านคะแนนเฉลี่ยต่ำสุด" = ค่าเฉลี่ยครั้งแรกของ (Cognitive+Procedural)/2 เป็นนิยามของ Dev 3
- `xlsx` 0.18.5 (ตัวสุดท้ายบน npm) มีช่องโหว่ที่รู้จักตอน **อ่าน** ไฟล์ไม่น่าเชื่อถือ — แอปนี้เขียนอย่างเดียว (อ่านเฉพาะในเทสต์) ควรตัดสินใจเรื่อง dependency ก่อนใช้จริง
- แก้ระหว่างทาง: `teacherSession()` เดิมเรียก GET แต่ route รับ POST → แก้ที่ต้นทางแล้ว; guard ของหน้าครู 3 หน้า (`control/guard.ts`, `projector/guard.ts`, `results/guard.ts`) ซ้ำกันและแทนด้วย `useTeacherGuard()` ได้แล้ว (ยังไม่ได้รวม — งานจัดระเบียบ)
- ไฟล์ใหญ่/hotspot: `src/teacher/control/ControlApp.tsx`, `src/projector/screens.tsx`, `scripts/load-sim/*`
- Postgres ทดสอบในเครื่อง (127.0.0.1:54329) มีฐาน `chemcraft_it_*`, `chemcraft_sim_*` ค้างจากเทสต์ (เครื่องมือบล็อก DROP DATABASE) — ไม่กระทบโปรเจกต์

## ให้ QA ตรวจ (same-card — งานนี้เสี่ยงด้านความปลอดภัย)
รัน `npm run lint && npm run typecheck && npm test && npm run build` (ไม่มี ENV) · `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npm test` (integration กับ PG จริง) · `CHECK_TEACHER_CODE=<รหัส> npm run check:client-bundle` หลัง build ที่ตั้ง `TEACHER_CODE` · อ่าน `supabase/migrations/0001_chemcraft_init.sql` (RLS) และ `src/server/*` · `TEACHER_CODE=chem-demo-2026 npx next start -p 3300` แล้ว `BASE_URL=http://localhost:3300 node e2e/dev3-session.mjs` (~10 นาที) · `npm run load-sim -- --players 100` · เปิด .xlsx จริงเทียบข้อมูลที่เล่น · ลองแย่งเลขที่/ปลดล็อก · เขียนต่อใน `app/QA-REPORT.md` พร้อม commit sha และรายการที่ตรวจไม่ได้เพราะไม่มี Supabase จริง

## ผลรันจริงท้ายสุด (ก่อนส่ง QA)
- `npm run lint` 0 error (1 warning ที่แก้แล้วใน e2e) · `npm run typecheck` ผ่าน · `npm test` 788/788 ผ่าน (29 ไฟล์, รวม pg-store integration 90 เคสกับ PostgreSQL 18 ในเครื่อง; ไม่ตั้ง TEST_DATABASE_URL = ผ่าน 698 ข้าม 90) · `npm run build` ผ่านโดยไม่มี ENV (routes / /_not-found /api/* /projector /teacher /teacher/control /teacher/results) · `check:client-bundle` ผ่าน ทั้ง build ไม่มี ENV และ build ที่ตั้ง TEACHER_CODE/SUPABASE_DB_URL canary
- `e2e/dev3-session.mjs` (production build, next start :3300, mock): ผ่านทุกขั้น — **[แก้ใน Dev 3 fix 1]** บรรทัดเดิมเขียนว่ารอบที่ 2 ล้มเพราะสอบพร้อมกัน 3 แท็บแล้วให้สอบทีละแท็บ: สาเหตุที่แท้จริง (เขียนก้อน localStorage คีย์เดียวพร้อมกันทับกัน ~34% หาย) ยืนยันด้วย probe แล้วและแก้ที่ต้นทางใน mock-store; ตอนนี้ `e2e/dev3-session.mjs` ให้ผู้เล่น 3 แท็บ**สอบพร้อมกัน** และผ่านครบ 2 รอบติดกัน (ดูส่วน "Dev 3 fix 1" ด้านล่าง)
- ภาพหลักฐาน 7 ภาพที่ evidence/dev3/ (projector-01-lobby, -02-progress, -03-podium, -03-podium-overall, teacher-01-login-create, -02-control, -03-dashboard) ถ่ายจากการรัน e2e/dev3-session.mjs หลัง commit โค้ดสุดท้าย d4050a2 (commit หลังจากนี้เป็นเอกสาร/หลักฐานเท่านั้น)

---

# RESULT — Dev 3 fix 1: H1 mock-store หลายแท็บเขียนทับ + M1 README (การ์ด t_5a9af65a → ปิดที่ t_1065ee8e)

> local commit บน `app/` git (`9162ca0`, `bc68d40`, `00b9f43`, `5c42fd8` + commit เอกสารท้ายสุด) — ไม่ได้ push/deploy · ไม่มีไฟล์ `src/server/**` หรือ `supabase/migrations/**` เปลี่ยนจาก c6f72c2 (`git diff c6f72c2 --stat -- src/server supabase/migrations` ว่าง)

## H1 — สาเหตุ วิธีแก้ ข้อจำกัด
- **วัดสาเหตุจริง (Chrome จริง, 3 แท็บ × 200 รอบ):** ก้อนเดียวคีย์เดียวแบบเดิมหาย 228/600; **ห่อด้วย Web Locks อย่างเดียวก็ยังหาย 187/600** (`attempt1-weblocks-on-single-blob.log`) เพราะ localStorage ของแท็บอื่นอ่านได้ค่าเก่าแม้อยู่ในล็อก → ล็อกอย่างเดียวไม่พอ
- **แก้ (`src/store/mock-store.ts`, `mock-lock.ts`):** เก็บ**หนึ่งระเบียนต่อหนึ่งคีย์** (`chemcraft:mock:v2:…`; ก้อน v1 เดิมย้ายให้อัตโนมัติครั้งเดียว) แล้วแบ่งการเขียนตามคำตัดสินของ CTO: (1) **ระเบียนเจ้าของเดียว** (ครั้งที่ทำ `attempt`, ร่าง/คำตอบสอบ `exam` ของผู้เล่นคนเดียว): `saveAttempt/saveExamDraft/submitExam` เขียน**แบบ synchronous** ตรงที่คีย์ของตัวเอง ไม่ผ่านคิวล็อก → อ่านทันทีหลังเขียนเห็นค่าใหม่ และรีเฟรช/ปิดแท็บทันทีหลังกดไม่ทำให้เขียนหาย (2) **ระเบียนที่ใช้ร่วม** (ห้อง, ผู้เล่น/การจองเลขที่, meta, คำสั่งครู): `mutate()` ผ่านล็อกข้ามแท็บ — Web Locks เป็นทางหลัก, ไม่มี `navigator.locks` ใช้ทางสำรอง (คิวในแท็บ + กุญแจเช่าใน localStorage, รอเกิน 4 วินาทีทำต่อโดยไม่มีล็อก ไม่ให้เกมค้าง)
- **ลบของที่ไม่จำเป็น:** diff ค้าง `whenWritesSettled/settleReads` (ให้การอ่านรอคิวเขียน) **ไม่ได้เก็บ** — ข้อ 1 แก้ read-your-writes ที่ต้นเหตุแล้ว และลองแล้ว join-exam ยังล้ม 5 ขั้น
- **สาเหตุที่ join-exam (Dev 2a) เคยไม่เสถียรหลังห่อล็อกรอบแรก:** `mutate` เป็น async → (ก) อ่านที่ตามหลังเขียนทันทีเห็นค่าเก่า (ข้อสอบกระโดดกลับข้อเดิม ตัวนับเวลารีเซ็ต) (ข) เขียนที่ยังค้างในคิวหายเมื่อรีเฟรช/ปิดแท็บ — ทั้งสองหายด้วยการเขียนแบบ synchronous ข้างบน · **ข้อ assert ที่ผิดมาตั้งแต่เดิม** (body ต้องไม่มี "ถูกต้อง|ผิด|เฉลย:" ทั้งที่โจทย์ 3 ข้อมีคำว่า "ถูกต้อง" และลำดับข้อสุ่มตามรหัสห้อง → ผ่านบ้างล้มบ้าง) แก้เป็นตรวจ**ข้อความนอกโจทย์/ตัวเลือก** (`revealText`) + ตรวจว่าตัวเลือกไม่มีเครื่องหมายถูก/ผิด (`.opt.correct/.wrong/.right`, `[data-correct]`) — ไม่ได้ลบการตรวจ
- **ข้อจำกัดที่ยังเหลือ (รู้และยอมรับตามคำตัดสิน CTO):** (ก) การเขียนระเบียนเจ้าของเดียวไม่ผ่านล็อก — ครูปิดด่านจะแก้ `attempt` ของทุกคนในห้องผ่านล็อก ถ้าผู้เล่นบันทึกในช่วง < 1 มิลลิวินาทีที่ครูกำลังอ่าน-เขียน ผลสุดท้ายคือเขียนทีหลังชนะ (`saveAttempt` ยังปฏิเสธการเขียนทับครั้งที่ปิดแล้ว) (ข) ทางสำรองเมื่อไม่มี Web Locks เป็น best-effort (ไม่เข้มเท่า Web Locks) (ค) **โหมด mock เป็นโหมดสาธิตในเครื่องเดียว ไม่ใช่โหมดที่ใช้สอนจริง** — ใช้สอนจริงต้องใช้โหมด Supabase

## ผลที่รันจริง (โค้ดสุดท้าย 5c42fd8; logs ที่ `evidence/dev3-fix1/`)
| รายการ | ผล |
|---|---|
| probe 3 แท็บ × 200 รอบ Chrome จริง (`e2e/probe-mock-multitab.mjs`) | locked: **0/600 หาย** (`final-probe-locked.log`) · fallback (ไม่มี navigator.locks): **0/600** (`final-probe-fallback.log`) · 5 แท็บ 0/1000, ยิงติดกัน 0/600 (รอบก่อนหน้า `probe-locked-5tabs.log`, `-burst-nosleep.log`) · ตัวควบคุมก้อนเดียว หาย 241 / 182 (ยืนยันว่า probe จับบั๊กได้) |
| `e2e/join-exam.mjs` ×3 ติดกัน (dev server :3100) | ผ่านทุกขั้น 3/3 (`e2e-final-join-exam-{1,2,3}.log`) |
| `e2e/dev3-session.mjs` ×2 ติดกัน (production build, :3400, ผู้เล่น 3 แท็บสอบพร้อมกัน) | ผ่านทุกขั้น 2/2 (`e2e-session-final-{A,B}.log`) |
| `e2e/full-route.mjs` (Dev 2) · `dev3-teacher/projector/results.mjs` | ผ่านทั้งหมด (`e2e-full-route.log`, `e2e-dev3-*.log`) |
| lint · typecheck · build | 0 problems · ผ่าน · ผ่าน (`lint.log`, `typecheck.log`, `build-final.log`) |
| vitest + PostgreSQL ในเครื่อง | 809/809 (31 ไฟล์, `test-pg.log`) · ไม่ตั้ง TEST_DATABASE_URL: 719 ผ่าน 90 ข้าม (`test-nopg.log`) · เทสต์ใหม่ 3 ข้อใน `mock-store-multitab.test.ts` (อ่านทันทีหลังเขียน, เขียนค้างรีเฟรชแล้วไม่หาย, เขียนของเจ้าของเดียวได้ระหว่างล็อกถูกถือ) — 2 ใน 3 ล้มบนโค้ดเดิม |

## M1 — README งบ realtime
- `scripts/load-sim/README.md` และ `supabase/README.md` เขียนใหม่จาก `last-run*.json` ที่รันใหม่ทุกฉากในตาราง (5 ฉาก; เพิ่ม `--bell-spacing-ms`) และระบุว่า**ยังไม่ได้เทียบกับตัวนับของ Supabase จริง** กับ `BellLimiter` เป็นต่ออินสแตนซ์; เลขชุดเก่า (106/207/110/103) ถูกแทนที่
- รัน 5 ฉากซ้ำอีกรอบบนโค้ดสุดท้ายหลังแก้ mock-store (`run-sims2.sh`): ผลต่างจากรอบก่อนเฉพาะ `generatedAt`/`wallSec` — ตัวเลขทุกตัวเท่าเดิม (seed เดิม) · ฉากไม่มีตัวจำกัดกริ่ง exit 1 ตามคาด (106 ✗)
- ส่วน `--env local-pg` ในไฟล์ load-sim: เติมจากการรันที่จบครบ (`last-run-local-pg.json`, 20 คน เวลาจริง 295 วินาที ผ่านทุกเกณฑ์) แทนที่ข้อความค้างชั่วคราว (placeholder) เดิม

## ให้ QA ตรวจ (same-card)
H1/M1 ตามเกณฑ์ใน `handoffs/DEV3-FIX1-CARD.md`: รัน probe (`BASE_URL=… MODE=locked|fallback node e2e/probe-mock-multitab.mjs` กับ `next start`), `e2e/join-exam.mjs` ×3 (ต้อง `npm run dev -- -p 3100`), `e2e/dev3-session.mjs` ×2 (`SESSION_TEACHER_CODE`), `git diff c6f72c2 --stat` ไม่มี `src/server`/`supabase/migrations` — เขียนผลรอบ 2 ต่อใน `app/QA-REPORT.md`


---

# RESULT — Dev 4: Molecular X-Ray (ส่วนที่ตัดออกได้) (การ์ด t_278963cf)

ส่วนนี้แทนที่ข้อความใน RESULT ของ Dev 2 ที่ว่า "10-xray ไม่ได้ทำ" — ตอนนี้ทำแล้วหลังธง `NEXT_PUBLIC_FEATURE_XRAY` (ค่าเริ่มต้น = ปิด) · commit local เท่านั้น ไม่ push/deploy · ไม่แตะไฟล์นอก `app/`

## สิ่งที่ส่งมอบ
- **หน้าต่าง X-Ray ฝั่งนักเรียน 5 สถานะตามแบบ** `design/r2-full/student/10-xray.html`: ด่าน 3 ที่ 10 / 40 / 100 mL (กล่องโตตามปริมาตร จำนวนจุดคงที่ ความเข้มข้นลด) · ด่าน 4 ที่ 100 mL · ด่าน 4 แบ่งใช้ 75 mL (9 จุดในส่วนที่แบ่ง / 3 จุดในส่วนเหลือ ความเข้มข้นเท่ากัน) · M₁V₁ = M₂V₂ แสดงผ่านโมลคงที่ + ความเข้มข้นที่ลด
- **จำนวนจุด/โมล/ปริมาตรมาจากแล็บจริงของผู้เล่น** (`src/student/xray/xray-logic.ts` เล่นการกระทำของครั้งที่ทำซ้ำจาก seed เดิมด้วย core `runLab`; จุด = round(โมลจริง ÷ โมลต่อจุด)): ปิเปตต์ 10.02 mL → 16 จุด · 11.4 mL → 18 จุด · ด่าน 4 ปิเปตต์ 6 mL → 12 จุด · 4.7 mL → 9 จุด — ไม่ใช่ค่าตายตัว
- **จุดเปิด** (เฉพาะด่าน 3-4 และเฉพาะหน้าผล/เฉลย ไม่เปิดระหว่างทำแล็บ เพื่อไม่ให้ภาพเป็นตัวช่วยตอบ): ปุ่มใต้คำใบ้ 3 ด้านบนหน้าผล และแถวในเฉลย (ด่าน 3 ใต้ "ทำไมความเข้มข้นลดลง" · ด่าน 4 ท้าย "วิธีเตรียม")
- **ไม่กระทบคะแนน/ครั้งที่ทำ**: ไม่เรียก `saveAttempt/recordAction` — e2e ตรวจว่าหลังเปิด/เลื่อน/ปิดหลายรอบ ครั้งที่ทำเหลือเท่าเดิมและมีแต่การกระทำของแล็บ
- **วาดด้วย SVG/CSS ไม่ใช้ไลบรารี** · เคารพ `prefers-reduced-motion` (ปกติจุดขยับ ตั้ง reduce แล้วหยุด — e2e ตรวจ `animation: none`) · แป้นพิมพ์: Tab ถึงแถบเลื่อน ลูกศรเปลี่ยนปริมาตร Esc/✕ ปิด โฟกัสกลับที่ปุ่มเปิด หน้าข้างล่างเป็น `inert` ระหว่างเปิด
- **ธงเดียว ปิดแล้วไม่มีโค้ด X-Ray ใน build เลย**: `src/content/feature-flags.ts` (+ `env` ใน `next.config.ts`) · `src/student/xray/xray-entry.tsx` lazy-import ปุ่มเฉพาะเมื่อธงเปิด และปุ่มจะ lazy-import ตัวหน้าต่างอีกชั้นตอนกด · ลบ `FEATURE_FLAGS` เก่า (`{ xray: false }`) ออกจาก `src/content/addendum.ts`
- **ข้อสังเกตทางเทคนิค**: Turbopack ตัด chunk ได้เฉพาะเมื่อนิพจน์ `process.env.NEXT_PUBLIC_FEATURE_XRAY` อยู่ในไฟล์เดียวกับ `import()` — ลองอ้างค่าข้ามไฟล์ผ่าน `FEATURE_FLAGS` แล้ว โค้ดถูกย่อเป็น `null` แต่ chunk ยังถูกปล่อยออกมา (เงื่อนไขจึงซ้ำสองที่โดยตั้งใจ มีคอมเมนต์กำกับ) · ไม่ตั้ง env ตอน build ค่า `process.env.X` ไม่ถูกฝัง (ต้องมี `env` ใน next.config)

## ผลที่รันจริง (logs ที่ `evidence/dev4/logs/`, สคริปต์ `evidence/dev4/run-final.sh` + `run-on.sh`)
| รายการ | ผล |
|---|---|
| lint · typecheck | 0 problems · ผ่าน (`lint.log`, `typecheck.log`) |
| vitest (ไม่ตั้ง TEST_DATABASE_URL) | 747 ผ่าน / 90 ข้าม (ชุด PG) — เทสต์ใหม่ `src/student/xray/xray.test.ts` 28 ข้อ (โมล/จุด/ปริมาตรจากแล็บ, 5 สถานะ, แบ่งใช้, ธง, ไม่กระทบครั้งที่ทำ) · เทสต์เดิมทั้งหมดยังผ่าน (`vitest.log`) |
| build ธงปิด (ค่าเริ่มต้น) + `scripts/check-xray-bundle.mjs off` | ผ่าน · ข้อความ X-Ray 4 ตัวพบใน **0 ไฟล์** ของ `.next/static` (`build-off.log`, `bundle-off.log`) |
| build ธงเปิด (`NEXT_PUBLIC_FEATURE_XRAY=1`) + `check-xray-bundle.mjs on` | ผ่าน · พบครบ (ปุ่ม 1 chunk, หน้าต่าง 1 chunk แยก) (`build-on.log`, `bundle-on.log`) |
| `e2e/dev4-xray.mjs on` 360×800 และ 320×700 (next dev, ธงเปิด) | ผ่านทุกขั้น 12/12 ทั้งสองขนาด — ตัวเลขโมล/จุด/ปริมาตร/ความเข้มข้นเทียบกับค่าที่หน้าผลแสดงโดยสคริปต์คำนวณเอง 2 กรณีต่อด่าน (ด่าน 3: 10 และ 11.4 mL · ด่าน 4: 6 และ 4.7 mL) · ไม่ล้นด้านข้าง · เป้าแตะ ≥ 44 px (`e2e-on-*.log`) |
| `e2e/dev4-xray.mjs off` 360×800 และ 320×700 | ผ่านทุกขั้น — ไม่มีปุ่ม/ข้อความ X-Ray ที่ผลและเฉลยด่าน 3-4 และเบราว์เซอร์ไม่โหลดสคริปต์ที่มีโค้ด X-Ray (`e2e-off-*.log`) |
| `e2e/full-route.mjs` (เส้นทางเต็ม Dev 2) ธงปิด 360×800 และ 320×700 | ผ่านทุกขั้นทั้งสองขนาด (`full-route-off-*.log`) |
| ภาพเทียบแบบ 5 ภาพ | `evidence/dev4/compare/10-xray-1..5.png` (ซ้าย = แบบที่อนุมัติ ขวา = แอปจริง) + ภาพแอปที่ `evidence/dev4/10-xray-1..5.png` (360×800) และ `evidence/dev4/320x700/` (รวมภาพจุดเปิดที่หน้าผล/เฉลย) |

## ความต่างจากแบบ (ตั้งใจ/ยอมรับได้)
- ข้อมูลผู้เล่นต่างจากตัวอย่าง: แบบมีทั้งสองด่านพร้อมกัน แอปแสดงตามที่ผู้เล่นทำจริง — ถ้ายังไม่จบด่าน 4 แท็บด่าน 4 เป็นสีจางพร้อมข้อความ "ด่าน 4 จะดูได้หลังทำด่านนั้นจบ" (ภาพ 1-3)
- แท็บด่านที่ไม่ได้เลือกในแบบเป็นสีลิงก์ค่าเริ่มต้นของเบราว์เซอร์ (น้ำเงิน) แอปใช้สีข้อความปกติของปุ่ม
- ปุ่มเปิดเป็น lazy chunk เมื่อธงเปิด จึงขึ้นช้ากว่าหน้าผลเสี้ยววินาที (ไม่มีกรอบว่างระหว่างรอ)

## ข้อจำกัด / ยังไม่ได้ตรวจ
- e2e ใช้ `next dev` เพราะสคริปต์ใช้หน้า `/dev` (ไม่มีใน production build) — ส่วน production ตรวจด้วย build สองสถานะ + สแกน bundle เท่านั้น ไม่ได้ให้ Playwright เดินบน `next start` ธงเปิด
- ไม่ได้รันชุด PostgreSQL (`TEST_DATABASE_URL`) รอบนี้ — X-Ray ไม่แตะ `src/server`/`supabase` (`git diff acda93c --stat -- src/server supabase` ควรว่าง) · ไม่ได้ทดสอบกับ Supabase จริง
- แบบ X-Ray เป็นภาพแทนความคิด (1 จุด = 0.00025 mol / 2.5 × 10⁻⁵ mol) ไม่ใช่โมเลกุลจริง — ข้อความใต้ภาพบอกไว้แล้ว; ถ้าโมลมากจนเกิน 48 จุด จะเพิ่มโมลต่อจุดเป็นจำนวนเท่าและแจ้งค่าที่ใช้จริง

## ให้ QA ตรวจ (same-card — เขียนต่อใน `app/QA-REPORT.md`)
1. รันชุดตรวจเอง: lint / `tsc --noEmit` / `vitest run` / `npm run build` (ปิดธง) → `node scripts/check-xray-bundle.mjs off` · `NEXT_PUBLIC_FEATURE_XRAY=1 npm run build` → `check-xray-bundle.mjs on` (แล้ว build ปิดธงคืน)
2. สองสถานะของธง: `NEXT_PUBLIC_FEATURE_XRAY=1 npm run dev -- -p 3500` → `BASE_URL=http://localhost:3500 node e2e/dev4-xray.mjs on [360 800 | 320 700]` · `npm run dev -- -p 3510` (ไม่ตั้งธง) → `… e2e/dev4-xray.mjs off …` และ `e2e/full-route.mjs`
3. ตัวเลขกับสถานะแล็บ 2 กรณีต่อด่าน: ด่าน 3 ปิเปตต์ 10.02 → 16 จุด/0.0040 mol/0.040 M · 11.4 mL → 18 จุด · ด่าน 4 ปิเปตต์ 6 → 12 จุด/3×10⁻⁴ mol/0.0030 M · 4.7 → 9 จุด/2.35×10⁻⁴ mol — ลองเอง (เล่นด่านด้วยมือผ่าน UI) นอกเหนือจากสคริปต์
4. เทียบภาพ `evidence/dev4/compare/` กับแบบ · ตรวจ 320×700 ไม่ล้นข้าง · ตรวจว่าเปิด/ปิด X-Ray ไม่เพิ่มครั้งที่ทำ/การกระทำ/ไม่เปลี่ยนคะแนน (localStorage `chemcraft:mock:v2:*`)
