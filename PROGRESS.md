# PROGRESS — Dev 1 แกนคำนวณเคมีและคะแนน (การ์ด t_b534d336)

อัปเดตหลังทุกขั้น ดูรายละเอียดผลรันใน RESULT.md เมื่อส่งงาน

| ขั้น | งาน | สถานะ | commit |
|---|---|---|---|
| 0 | scaffold Next.js (App Router) + TypeScript + Tailwind + Vitest, หน้าแรกว่าง, `npm run build` ผ่าน | เสร็จ | (ดู git log) |
| 1 | types.ts, error-codes.ts, scoring-config.ts (+ config.test.ts) | เสร็จ | (ดู git log) |
| 2 | factor-label.ts + missions.ts (นิยามด่าน/chain เฉลย) + rng.ts (+ factor-label.test.ts) | เสร็จ | (ดู git log) |
| 3 | ตัวจำลองแล็บ lab-sim.ts (+ lab-sim.test.ts, fuzz) | เสร็จ | (ดู git log) |
| 4 | ตัวให้คะแนน scoring.ts (+ scoring.test.ts ครบทุกแถวตาราง/ทุกรหัส) | เสร็จ | (ดู git log) |
| 5 | ranking.ts + error-summary.ts (+ tests) | เสร็จ | (ดู git log) |
| 6 | exam.ts + test-items.data.ts (สร้างจาก docs/TEST-ITEMS.md ด้วย scripts/gen-test-items.mjs) (+ exam.test.ts) | เสร็จ | (ดู git log) |
| 7 | excel-rows.ts (+ test), index.ts, integration.test.ts | เสร็จ | (ดู git log) |
| 8 | ทนข้อมูลเสีย + RESULT.md + ส่ง QA | เสร็จ (รอ QA) | e9eb040 (โค้ด) |

หมายเหตุขั้น 0: แทนที่ฟอนต์ `next/font/google` (ดึงจากอินเทอร์เน็ตตอน build) ด้วยฟอนต์ระบบ เพื่อไม่ใช้บริการภายนอก

---

# PROGRESS — Dev 2 หน้าจอฝั่งนักเรียน (การ์ด t_de3c820c)

สถานะ: **ขั้น 1-7 เสร็จ (การ์ด Dev 2a/2b/2c ปิดแล้ว) — ขั้น 8-10 อยู่ในการ์ด 2d** · baseline ตรวจครั้งเดียวที่ 69ca853: `npm test` 336/336, typecheck, lint ผ่าน (ไม่ต้องตรวจ baseline ซ้ำ)

| ขั้น | งาน | สถานะ | commit |
|---|---|---|---|
| 1 | ชั้นข้อมูล `GameStore` + mock localStorage + เปลือกแอป/ตัวเลือกหน้า + หน้า `/dev` + CSS/ฟอนต์จากแบบ + สัญญา props ของทุกหน้าจอ (stub) | เสร็จ (typecheck ผ่าน, build ยังไม่ได้รัน) | 6cb90aa |
| 2 | เข้าห้อง: `JoinFlow`, `WaitingScreen`, `LateJoinScreen` (แบบ student/01-join สถานะ 1-7) | เสร็จ (เทสต์ + e2e 360×800 และ 320×700 ผ่าน, ภาพเทียบแบบแล้ว) | 86e3931, b2fb361 |
| 3 | สอบก่อน/หลัง `ExamScreen` (student/02-test สถานะ 1-8, สลับข้อด้วย `buildExamForm`, ตัวนับ 10 นาทีจาก `startedAtMs` ที่เก็บในที่เก็บ) | เสร็จ (เทสต์ + e2e ผ่าน, ภาพเทียบแบบแล้ว) | 86e3931, b2fb361 |
| 4 | ด่าน 2 (ตัวแทน): `FactorLabBuilder` + `LabBench` + `LabMissionScreen` (student/04) ชั่ง 2.338 g → 0.4001 mol/L, ไม่ชะ → คำใบ้ Procedural, เกินขีด → เททิ้งทำใหม่ | เสร็จ (เทสต์ 20 + e2e `missions-1-2.mjs` 360×800 และ 320×700 ผ่าน, ภาพเทียบแบบแล้ว) — การ์ด Dev 2b | ดู git log (feat(student): FactorLabBuilder…) |
| 5 | ด่าน 1 `Mission1Screen` + `ResultScreen` ทุกด่าน (student/03, หน้าผลของ 04-06) | เสร็จ (เทสต์ 5 + e2e ผ่าน) — การ์ด Dev 2b | ดู git log |
| 6 | ด่าน 3 (student/05): Builder 2 ขั้น (`BUILDER_M3`), ปิเปตต์ 10 mL ได้ 0.04001 mol/L, ข้อความหน้าปิเปตต์ตามแบบ, แก้ "ดูดออกด้วยปิเปตต์" ไม่เติมสารลงขวด (Q32) | เสร็จ (เทสต์ `mission34.test.ts` 19 ข้อ + e2e `missions-3-4.mjs` 360×800 และ 320×700 ผ่าน, ภาพเทียบแบบแล้ว) — การ์ด Dev 2c | ดู git log (feat(student): ด่าน 3 และ 4) |
| 7 | ด่าน 4 (student/06): หน้าแผน `PlanView` (3 ตัวเลือกสลับด้วย seed, Q30-31), `BUILDER_M4`, แบ่งใช้ 75 mL (`split-off`) + ฉากหลังแบ่ง, ภาชนะตามแผน | เสร็จ (เทสต์+e2e เดียวกับขั้น 6) — การ์ด Dev 2c | ดู git log (feat(student): ด่าน 3 และ 4) |
| 8 | `BetweenScreen` (07), `AnswersScreen` (08), `FinishScreen` (09: ด่านที่ขาดนับ 0 + ข้อความบอก) — เทสต์ 20 ข้อ `screens-step8.test.ts`, OPEN-QUESTIONS Q33-Q35 | เสร็จ | 3bc9c93 |
| 9 | สคริปต์ Playwright เส้นทางเต็ม `e2e/full-route.mjs` (+`play.mjs`; ผู้เล่น 2 คน นับถอยหลังปิดด่านจริง; channel chrome, 360×800 และ 320×700, ไม่ล้นข้าง/เป้าแตะ ≥ 44 px) | เสร็จ (ผ่านทุกขั้นทั้งสองขนาด) | ada8901 |
| 10 | lint 0/0, typecheck, test 418/418, build ผ่าน (/dev = 404 ใน production), ภาพหลักฐานที่ `evidence/dev2/` (+`320x700/`, `compare/`) ถ่ายหลัง ada8901, RESULT.md ส่วน Dev 2, ส่ง QA (`kanban_request_review`) | เสร็จ | ada8901 (โค้ด) + commit เอกสาร/ภาพถัดมา |

## สรุปการ์ด Dev 2a (ขั้น 2-3: เข้าห้อง + สอบ) — เสร็จ
- ไฟล์: `screens/JoinFlow.tsx` (PIN → เลขที่ → เข้าห้อง, มาจาก QR `?pin=`, เลขที่ซ้ำ, ห้องเต็ม/ปิด/เน็ตขัดข้องตอนเข้า), `screens/WaitingScreen.tsx` (รอครู เน็ตหลุด กลับเข้าเอง + `LateJoinScreen` เข้าสาย), `screens/ExamScreen.tsx` (อธิบาย → 10 ข้อ → สรุปก่อนส่ง → ยืนยัน → ส่งแล้ว/หมดเวลา; ก่อนและหลังเรียนใช้ส่วนประกอบเดียว), `join-logic.ts`, `exam-logic.ts` (ฟังก์ชันบริสุทธิ์), `ui.tsx` (Brand/RoomChip/NetBanner ใช้ซ้ำ), `hooks.ts` (`useNetStatus`, `useRemainingSec`), `src/ui/wait-art.tsx` (ภาพโต๊ะแล็บว่างจากแบบ), `context.tsx` เพิ่ม `net`, `StudentApp.tsx` ใช้ `NetBanner` (ไม่แสดงซ้ำบนหน้ารอครู)
- พฤติกรรมสำคัญ: ตัวนับสอบเริ่มเมื่อกดเริ่ม (เก็บ `startedAtMs` ในที่เก็บ รีเฟรชแล้วไม่เริ่มใหม่) หมดเวลาส่งให้เอง (`submittedBy: "timeout"`) ทุกการเลือกคำตอบ/เลื่อนข้อบันทึกลงที่เก็บทันที ลำดับข้อและตัวเลือกมาจาก core `buildExamForm` ด้วย seed `ห้อง:เลขที่:pre|post` ไม่แสดงคะแนน/เฉลย
- เทสต์ใหม่ 23 ข้อ (`src/student/*.test.ts`, `src/store/mock-store.test.ts`) รวม 359/359 · `e2e/join-exam.mjs` ผ่านทุกขั้นที่ 360×800 และ 320×700 (ไม่ล้นด้านข้าง เป้าแตะ ≥ 44 px ทุกหน้า) · ภาพเทียบแบบทั้ง 19 สถานะ (01-join 1,1b,2,2q,3,4,5,6,7 · 02-test 1,1p,2,3,4,5,5b,6,7,8) ตรงแบบ ต่างเฉพาะข้อมูลที่เปลี่ยนตามผู้เล่น (ลำดับข้อสลับ จำนวนข้อที่ตอบ) และกรอบโฟกัสของช่องที่โฟกัสอัตโนมัติ
- `npm run build` ผ่าน: route มีเฉพาะ `/` และ `/_not-found`; `next start` → `/dev` ตอบ 404, `/` ตอบ 200; ไม่พบโค้ด DevPanel ใน `.next/server` และ `.next/static` (พบเฉพาะใน `.next/dev` ซึ่งเป็นแคชของ `next dev`)
- วิธีรัน e2e: `npm run dev -- -p 3100` ค้างไว้ แล้ว `node e2e/join-exam.mjs 360 800` (หรือ `320 700`; ตั้ง `SHOTS_DIR=<โฟลเดอร์>` เพื่อบันทึกภาพตามชื่อภาพในแบบ) ตัวช่วยใช้ซ้ำอยู่ใน `e2e/helpers.mjs` (`Dev` ควบคุมหน้า /dev, `layoutProblems`, `shot`, `step`) การ์ด 2d ต่อเส้นทางด่าน 1-4/เฉลย/จบเกมจากไฟล์นี้ได้ (เลขที่ 21 ขึ้นไปเป็นผู้เล่นจำลอง ใช้เลขที่อื่นเมื่อสร้างผู้เล่นเพิ่ม)
- ข้อสังเกตสำหรับการ์ดถัดไป: Router (`StudentApp.tsx`) ส่ง `closing` ให้ Mission1Screen/LabMissionScreen อยู่แล้ว หน้าด่านต้องแสดงแถบนับถอยหลังเอง; `useRemainingSec(endsAtMs, now)` ใช้กับนับถอยหลัง 30 วินาทีได้ · คำถามเปิดใหม่ Q19-Q24 ใน OPEN-QUESTIONS.md (เฉลยข้อสอบอยู่ในบันเดิลฝั่งผู้เล่น = ควรตัดสินก่อนใช้จริง)
- ยังเหลือ lint warning 5 รายการ (`props` ไม่ได้ใช้) ใน stub ของขั้น 4-8 ซึ่งหายเมื่อแทนที่ stub

## สิ่งที่ขั้น 1 วางไว้ (อ่านก่อนทำต่อ)
- `src/store/types.ts` — interface `GameStore` (+ `TeacherOps`, `MockSimulation`), `RoomState`, `PlayerSession`, `StoredAttempt` (= core `Attempt` + `inProgress` + `ui`), `ExamState`, `Standings` · `src/store/mock-store.ts` — implementation localStorage คีย์ `chemcraft:mock:v1` (หลายแท็บซิงก์ด้วย storage/BroadcastChannel) · `src/store/client-session.ts` — token เครื่อง + เซสชันผู้เล่น (`?device=b` = เครื่องอื่น) · `src/store/index.ts` — `getStore()` (การ์ด Dev 3 เพิ่ม Supabase ที่นี่)
- `src/student/attempts.ts` — `createAttempt/recordAction/finishAttempt/labOf/openAttempt/...` ให้คะแนนผ่าน core `scoreAttempt` เท่านั้น (บันทึกทุกการกระทำด้วย `ctx.saveAttempt`) · `src/student/context.tsx` — `useStudent()` · `src/student/StudentApp.tsx` — ตัวเลือกหน้าจากขั้นห้อง · `src/content/addendum.ts` — ข้อความ CONTENT-ADDENDUM (เหตุผลด่าน 1, แผนด่าน 4, คำแนะนำ 8 รหัส, หมายเหตุเฉลย, flag X-Ray ปิด)
- `/dev`: `src/dev/DevPanel.tsx` + `src/dev/bots.ts` ผ่าน `src/app/dev/page.dev.tsx`; `next.config.ts` เปิดนามสกุล `dev.tsx` เฉพาะนอก production → route ไม่ถูก build (ต้องยืนยันด้วยผล `npm run build` + `next start` ได้ 404)
- `src/student/screens/*.tsx` — **stub พร้อมสัญญา props ที่ตกลงแล้ว** (JoinFlow, WaitingScreen+LateJoinScreen, ExamScreen, Mission1Screen, LabMissionScreen, LabBench [interface `LabBenchProps` ครบ], ResultScreen, BetweenScreen, AnswersScreen, FinishScreen) แทนที่ทั้งไฟล์ได้เลยโดยคงชื่อ export/ชนิด props → `StudentApp.tsx` ไม่ต้องแก้
- CSS/ฟอนต์: `src/styles/student.css` สกัดจากแบบ (class เดียวกับแบบ: `.screen .col .act .net .slip .tray ...`), `src/styles/app.css` ปรับเฟรมมือถือเป็นเต็มจอ, ฟอนต์ OFL ใน `public/fonts/`
- ไอคอน: `src/ui/icons.tsx` (17 ตัวจากแบบ) · เวลา/อันดับ/คะแนนทั้งหมดมาจาก core

## วิธีอ่านแบบ (ไฟล์ design/r2-full/student/*.html ใหญ่ 100-200 KB เพราะฟอนต์+SVG ฝังในไฟล์)
- `scripts/design-ref/strip.py <student/NN-name.html>` ตัดฟอนต์ base64 · `scripts/design-ref/skel.py <NN-name>` สร้าง skeleton HTML (ย่อ SVG เป็น placeholder) + แยก CSS/JS ของแบบ (แก้ path `scratch` ในสคริปต์ก่อนใช้) · อ่าน generator ต้นทาง `design/r2-full/_src/*.py` (lab.py, kit2.py, fl.py, student_*.py) และ `design/r1-lab/_src/svgkit.py` เพื่อพอร์ตภาพโต๊ะแล็บ (SVG) เป็น TS · ภาพสถานะ: `design/r2-full/shots/student/*.png`
- ข้อความบนจอต่อสถานะ: `design/r2-full/SPEC.md` ภาคผนวก A (ตัดที่ 260 ตัวอักษร — ข้อความเต็มอ่านจาก skeleton)

## ข้อควรระวังที่เจอแล้ว
- `next.config.ts` เปิด `cacheComponents` → ห้ามใช้ `Date.now()/Math.random()` ใน server component, `useSearchParams` ต้องอยู่ใน Suspense (ตอนนี้อ่าน `window.location.search` ใน effect)
- ESLint (eslint-config-next 16) มีกฎ `react-hooks/set-state-in-effect`: ห้ามเรียก setState ตรง ๆ ใน effect ให้ทำใน async IIFE แล้ว `if (alive) set...` หรือใช้ event/subscribe
- คำสั่ง `python3 - <<EOF` และ execute_code ถูกบล็อกในโหมด headless: เขียนสคริปต์เป็นไฟล์แล้วรัน `python3 file.py`
- Playwright ใช้จาก `/Users/jeddilok/.hermes/hermes-agent/node_modules/playwright` + `/Applications/Google Chrome.app` (ไม่เพิ่ม dependency ใน package.json)
- `next dev` รันได้ทีละ instance ต่อโฟลเดอร์ (พอร์ต 3100 ถูกเปิดไว้ตอนทำขั้น 1 อาจยังค้างอยู่ → `lsof -i :3100` แล้วปิดก่อนเริ่มใหม่)

## ข้อที่ต้องเขียนลง OPEN-QUESTIONS.md ตอนทำ (ยังไม่ได้เขียน)
1. ตัวเลือกแผนด่าน 4 ข้อ "เตรียมในขวด 100 mL เติมน้ำ 3/4" ไม่มี action ใน core → ต้องแมปเป็น `select-vessel` ที่ทำให้ `vesselChoice != "ok"` (E-NO75 ตาม scoring.ts บรรทัด 203) และ given-block ของ Builder ขั้น 1 ตามแผน (100 หรือ 75 mL)
2. ฟอนต์ IBM Plex Sans Thai ของแบบเป็นชุดย่อย (23 KB) — ข้อความใหม่จาก CONTENT-ADDENDUM/ข้อสอบอาจใช้ฟอนต์สำรองบางตัวอักษร
3. กติกาเมื่อเกินขีด: ครั้งที่เกินขีดบันทึก status `redo` แล้วเริ่มครั้งใหม่ด้วย calc เดิม (ข้อความในแบบ "ครั้งนี้ยังนับเป็นครั้งที่ทำ")
4. ระยะเวลา: การ์ดนี้ใหญ่เกินงบ 1 รอบ (60 iteration) ควรแตกเป็น 3-4 การ์ดตามขั้น 2-3 / 4-7 / 8-10

## แผนแบ่งงานที่เตรียมไว้ (ถ้าจะใช้ delegate/แตกการ์ด)
A เข้าห้อง+รอ+เข้าสาย · B สอบ · C ด่าน 1 + `ResultScreen` · D `FactorLabBuilder` + `LabMissionScreen` (ต่อเส้นทาง builder → bench → ยืนยันส่ง → ผล) · E `LabBench` (ภาพโต๊ะแล็บ SVG + แผ่นการกระทำ + ปิเปตต์/หลอดหยดภาพขยาย) · F รอ/เฉลย/จบเกม — ทุกชิ้นใช้ `useStudent()` และ `attempts.ts` ห้ามแตะ `StudentApp.tsx`/store (ถ้าต้องแก้สัญญา ให้แจ้ง)

## สรุปการ์ด Dev 2b (ขั้น 4-5: ด่าน 2 เต็ม + ด่าน 1 + หน้าผล) — เสร็จ
- ไฟล์ใหม่ `src/student/lab/`: `builder-logic.ts` (ตรรกะ Builder บริสุทธิ์: ตัดหน่วย หน่วยเหลือ ผลตอนนี้ บล็อกยกมาของขั้นหลัง แปลงเป็น `CalcSubmission`) · `builder-data.ts` (บล็อก/ถาด/ข้อความต่อด่าน — ตอนนี้มี `BUILDER_M2`; ด่าน 3-4 เพิ่มข้อมูลที่นี่ตัวเดียวแล้วเติม `BUILDER_DATA[3|4]` + `MISSION_UI` ใน LabMissionScreen) · `FactorLabBuilder.tsx` · `lab-logic.ts` (สถานะหน้าจอที่กู้คืนได้, แผ่นการกระทำของอุปกรณ์เรียงตามตัวอักษร, ความตั้งใจ → `LabAction`, ค่าเครื่องชั่ง/ปิเปตต์/ท้องน้ำ) · `svg-kit.ts` (พอร์ตภาพแล็บ SVG จากแบบ: โต๊ะ 9 ชิ้น ชั่ง คอขวดหยดปรับ ปิเปตต์ขยาย) · `LabBench.tsx` (ใช้ซ้ำด่าน 2-4 ด้วย prop `mission`; มี view โต๊ะ/ชั่ง/หยด/ปิเปตต์) · `PipetteView.tsx` (ใช้ร่วมด่าน 1 และ 3-4) · `parts.tsx` (หัวจอ การ์ดเป้าหมาย ฉาก แถบนับถอยหลังปิดด่าน หน้าต่างยืนยัน กดค้าง) · `use-attempts.ts` (หาครั้งที่ทำ สร้างครั้งแรกเมื่อเข้าด่าน บันทึกทุกการกระทำ)
- หน้าจอ: `screens/LabMissionScreen.tsx` (ต่อบล็อก → แล็บ → ยืนยันส่ง → ผล; ด่าน 3-4 ที่ยังไม่มีข้อมูลแสดงข้อความ "ยังไม่เปิดให้เล่น" จนกว่าการ์ด 2c เพิ่ม `BUILDER_DATA`), `screens/Mission1Screen.tsx` (เลือกอุปกรณ์ → เหตุผล 4 ข้อสลับด้วย seed → อ่านท้องน้ำ → ผล), `screens/ResultScreen.tsx` (ใช้ร่วมทุกด่าน; โมเดลข้อความ `src/student/result-logic.ts`), `screens/LabBench.tsx` เป็น re-export, `attempts.ts` เพิ่ม `recordActions/pendingRedo/abandonAttempt`
- พฤติกรรมสำคัญ: เครื่องชั่งบันทึกเป็นการกระทำ `weigh` เมื่อกด "ตั้งศูนย์"/"ยกบีกเกอร์ออก" (ค่าบนจอที่ยังไม่บันทึกเก็บใน `attempt.ui.bench.massMg` รีเฟรชแล้วอยู่) · ใช้ขวดครั้งแรกบันทึก `select-vessel volumetric-100` ให้ก่อน (Q25) · เกินขีด = core ปิดครั้งนั้นเป็น `redo` ทันที หน้าจอแสดงแถบเตือน ซ่อนปุ่มหยด ปิดปุ่มส่งผล เหลือ "เททิ้ง ทำใหม่" (ครั้งใหม่ใช้ค่าคำนวณเดิม) · ค่าคำนวณถูกล็อกเมื่อเข้าแล็บ (Q28) · คำตอบของ Builder = ค่าที่เห็นในแถบ "ผลตอนนี้" 2 นัยสำคัญ (Q27) · หน้าผลแสดงเวลาที่ใช้ที่นี่ที่เดียว ไม่มีนาฬิกาในแล็บ
- ตรวจแล้ว: `npm test` 379/379 (359 เดิม + 15 ตรรกะแล็บ/Builder + 5 หน้าผล) · `npm run typecheck` ผ่าน · `npm run lint` 0 errors, 3 warnings (stub ขั้น 8: Between/Answers/Finish) · `node e2e/missions-1-2.mjs 360 800` และ `320 700` ผ่านทุกขั้น (ไม่ล้นด้านข้าง เป้าแตะ ≥ 44 px ทุกหน้า, ไม่มีนาฬิกา/ลำดับ/ชื่อในหน้าแล็บ, ชั่ง 2.338 g → 0.4001 mol/L ความแม่นยำ 99.98, ไม่ชะ → ขั้นตอนปฏิบัติ "ควรทบทวน", เกินขีด → เททิ้งทำใหม่ครั้งที่ 3 ใช้ค่าเดิม, รีเฟรชกลางต่อบล็อก/หน้าชั่ง/หน้าเกินขีดแล้วทำต่อได้) · `node e2e/join-exam.mjs 360 800` ของเดิมยังผ่าน · ภาพ 13 ภาพ (03-m1-equipment 1,2,3,4,4b · 04-m2-nacl 1,2,3,4,5,5b,5c,6) เทียบแบบแล้วตรง ต่างที่ข้อมูลผู้เล่น/ปุ่มย้อนในหน้าผล (Q28) และแผ่นเลือกปริมาตรน้ำ (Q26)
- วิธีรัน e2e: `npm run dev -- -p 3100` ค้างไว้ แล้ว `node e2e/missions-1-2.mjs 360 800` (หรือ `320 700`; `SHOTS_DIR=<โฟลเดอร์>` เพื่อบันทึกภาพตามชื่อในแบบ) — เส้นทางด่าน 3-4/ระหว่างด่าน/เฉลย/จบเกมต่อจากสคริปต์นี้ (การ์ด 2c/2d)
- ข้อสังเกตสำหรับการ์ดถัดไป: ด่าน 3-4 ใช้ `LabBench` (`mission` 3|4) และ `FactorLabBuilder` ได้เลยโดยเพิ่ม `BUILDER_DATA[3|4]` (2 ขั้น มี `pill`; ขั้นหลังเริ่มด้วยบล็อกยกมาอัตโนมัติ) · มุมมองปิเปตต์ใน `LabBench` ส่ง `measure-liquid pipette into flask` เมื่อยืนยัน; แผนด่าน 4 (เลือก 100 mL/75 mL), `split-off` 75 mL และ `select-vessel` ที่ไม่ใช่ขวด 100 mL ยังไม่ทำ (การ์ด 2c) · `ClosingBanner` แสดงเหนือการ์ดเป้าหมายเมื่อมี `closing` (ส่งผ่าน prop `banner`) แต่หน้าผลไม่มีแถบนี้ (Router ส่งไปหน้ารอระหว่างด่านเมื่อกำลังปิด)
- ไฟล์ที่ชนกันง่าย (hotspot): `src/student/lab/LabBench.tsx` และ `lab-logic.ts` — ด่าน 3-4 จะเพิ่มแผ่นการกระทำ/มุมมองลงที่เดียวกัน ถ้าต้องเพิ่มมากให้แยกไฟล์ต่อด่าน

## สรุปการ์ด Dev 2c (ขั้น 6-7: ด่าน 3 และด่าน 4) — เสร็จ
- ไฟล์ใหม่/แก้ใน `src/student/lab/`: `builder-data.ts` (+`BUILDER_M3`, `BUILDER_M4`: 2 ขั้น ขั้นหลังเริ่มด้วยบล็อกยกมา) · `PlanView.tsx` (หน้าแผนด่าน 4) · `mission4.ts` (แผน → การกระทำ `select-vessel`, `splitSummary`) · `lab-logic.ts` (`pipetteCopy`, `vesselTitle`, แผ่นการกระทำ "แบ่งใช้ 75 mL" ด่าน 4, `after` ปิดแผ่นขวดหลังแบ่ง) · `LabBench.tsx` (หน้าแผ่น `split-sheet` + ฉากหลังแบ่ง `splitScene` ใน `svg-kit.ts`) · `screens/LabMissionScreen.tsx` (ด่าน 3-4: แผน → Builder → แล็บ) · `use-attempts.ts` · `mission34.test.ts`
- พฤติกรรมสำคัญ: ด่าน 3 ปิเปตต์ 10 mL + เติมน้ำถึง 100 mL → 0.04001 mol/L ความแม่นยำ 99.98 · ด่าน 4 เลือกแผนก่อนคำนวณ (ลำดับสลับด้วย seed ไม่บอกถูกผิด รีเฟรชแล้วแผนยังอยู่) → Builder 2 ขั้น (3 × 10⁻⁴ mol → 6 mL) → ปิเปตต์ 6 mL → เติมถึง 100 mL → แบ่งใช้ 75 mL (เหลือ 25 mL) → ส่งผล · แผนบีกเกอร์/ไม่ถึงขีดบันทึก `select-vessel beaker` ทุกครั้งที่ทำใหม่ → ผล E-NO75 ด้านอุปกรณ์ "ควรทบทวน" (Q30) · แบ่งใช้ก่อนเตรียมเสร็จ = ไม่มีอะไรเปลี่ยน · "ดูดออกด้วยปิเปตต์" ไม่เติมสารลงขวดอีกต่อไป (Q32) · Q30-Q32 ใน OPEN-QUESTIONS.md รอเจ้าของตัดสิน
- ตรวจแล้ว (ที่ HEAD ของการ์ดนี้): `npm run lint` 0 errors (4 warnings: stub Between/Answers/Finish ขั้น 8 + ตัวแปร `view` ไม่ใช้ใน missions-1-2.mjs ของ 2b) · `npm run typecheck` ผ่าน · `npm run build` ผ่าน (routes `/` และ `/_not-found`) · `npm test` 398/398 (336 เดิม + ของ 2b + 19 ของ 2c; เทสต์ core `qa-edge` "2,100 action" ใช้ 2-6 วินาทีตามโหลดเครื่อง หลุดค่าเริ่มต้น 5 วินาทีตอนเครื่องโหลดสูง จึงตั้ง `testTimeout: 30000` ใน vitest.config.ts — ไม่ได้แก้ core) · `node e2e/missions-3-4.mjs` 360×800 และ 320×700 ผ่านทุกขั้น (14 ขั้น: ไม่ล้นด้านข้าง เป้าแตะ ≥ 44 px ทุกหน้า ไม่มีนาฬิกา/ลำดับขั้นตอน/ชื่อในหน้าแล็บ) · `node e2e/missions-1-2.mjs` 360×800 และ 320×700 ผ่าน (ปรับขั้น "กดค้าง" ให้รอจนค่า > 0.5 g แทนรอ 1.8 วินาทีตายตัว เพราะเครื่องโหลดสูงทำให้ตั้งเวลาช้าจนได้ 380-480 mg) · `node e2e/join-exam.mjs 360 800` ผ่าน · ภาพหน้าแผน (06-m4-kmno4-1) และหน้าแบ่งใช้ (06-m4-kmno4-8b) เทียบแบบแล้วตรง ต่างที่ลำดับแผน (สลับด้วย seed ตามแบบ) และระยะห่างในแผ่นแบ่งใช้เล็กน้อย
- วิธีรัน e2e: `npm run dev -- -p 3100` ค้างไว้ แล้ว `node e2e/missions-3-4.mjs 360 800` (หรือ `320 700`; `SHOTS_DIR=<โฟลเดอร์>` บันทึกภาพชื่อ 05-m3-dilute-1…7, 06-m4-kmno4-1…9 ตามแบบ)
- ที่เหลือให้การ์ด 2d: ขั้น 8 (Between/Answers/Finish) · ขั้น 9 (เส้นทางเต็ม 4 ด่านต่อจาก `missions-1-2.mjs` + `missions-3-4.mjs` ได้เลย แต่ละสคริปต์เริ่มห้องใหม่เอง) · ขั้น 10 (ภาพหลักฐาน `app/evidence/dev2/`, RESULT.md ส่วน Dev 2, ส่ง QA)
- hotspot: `LabBench.tsx` (464 บรรทัด) และ `lab-logic.ts` — ด่าน 2-4 ใช้ร่วมกันด้วย prop `mission` ถ้าเพิ่มอีกควรแยกต่อด่าน
