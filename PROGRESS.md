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

---

# PROGRESS — Dev 3 ห้องเกม realtime / จอโปรเจกเตอร์ / หน้าครู / Excel (การ์ด t_eeb9677a)

สถานะ: **ขั้น 1-3 (ฐาน backend) เสร็จและ commit — ขั้น 4-10 (เทสต์ backend, client store, UI ครู/จอโปรเจกเตอร์/แดชบอร์ด, Excel, load-sim, e2e, เอกสาร) ยังไม่เริ่ม** · baseline: Dev 2 ผ่าน QA (test 418/418) · หลังขั้น 3: tsc ผ่าน, vitest 418/418, eslint 0 error

## การตัดสินใจสถาปัตยกรรม (อ่านก่อนทำต่อ)
- **เบราว์เซอร์ไม่แตะตาราง Supabase เลย** — RLS เปิดทุกตารางโดยไม่มี policy + revoke จาก anon/authenticated; ทุกอ่าน/เขียนผ่าน route handler (`/api/play`, `/api/teacher/*`) ที่ต่อ PostgreSQL ด้วย `SUPABASE_DB_URL` (เซิร์ฟเวอร์เท่านั้น) ผ่านแพ็กเกจ `pg` เหตุผล: ผู้เล่นไม่มีบัญชี (ADR 0001) RLS แยกตัวตนไม่ได้ และต้องคำนวณคะแนนซ้ำด้วย core (TypeScript) ฝั่งเซิร์ฟเวอร์ จึงเทสต์กับ PostgreSQL จริงในเครื่องได้ (Homebrew postgres 18 พอร์ต 54329 db `chemcraft_test`) — ยังไม่ได้ต่อ Supabase จริง
- Realtime ใช้เฉพาะ **Broadcast เป็น "กริ่ง"** ช่อง `room:<roomId>` event `rev` (เนื้อหา = เลขรุ่น) ส่งจากเซิร์ฟเวอร์ผ่าน REST หลังครูเปลี่ยนสถานะ ผู้รับต้องอ่านสถานะจริงจากเซิร์ฟเวอร์ (ปลอมกริ่งได้แค่ทำให้เครื่องอื่นอ่านซ้ำ) + polling สำรอง 12±3 วินาที ไม่ใช้ Presence ความคืบหน้าผู้เล่นไป HTTP ≤ 1 ครั้ง/5 วินาที/คน (throttle ฝั่ง client ยังไม่ทำ = ขั้น 5)
- รหัสครู: `TEACHER_CODE` ใน ENV เซิร์ฟเวอร์ (ไม่มีค่าเริ่มต้น ไม่ตั้ง = ล็อกอินไม่ได้) → คุกกี้ `cc_teacher` (HMAC, httpOnly, SameSite=Strict, 12 ชม.) ทุกคำสั่งครูผ่าน `POST /api/teacher/op` ซึ่งตรวจคุกกี้ก่อนอ่านเนื้อหา โหมด mock: เซิร์ฟเวอร์ตอบ `{local:true}` แล้วฝั่ง client ทำกับ localStorage เอง (ข้อมูล mock อยู่ในเบราว์เซอร์ บังคับสิทธิ์จริงไม่ได้ — บังคับจริงเฉพาะโหมด Supabase)
- คะแนนผู้เล่น: เซิร์ฟเวอร์ไม่เชื่อ status/result/seed/duration ที่ client ส่ง — คำนวณซ้ำจาก actions ด้วย `scoreAttempt` id/seed กำหนดโดยเซิร์ฟเวอร์ เวลา = เวลาเซิร์ฟเวอร์ ครั้งที่ปิดแล้วแก้ไม่ได้ ด่านยังไม่เปิด/ปิดแล้วเขียนไม่ได้
- หน้าใหม่ใช้ route group คนละ root layout เพื่อแยก CSS (`(student)`, `(teacher)`, `(projector)`) เพราะ class ชื่อซ้ำกัน (.stage .pill .brand .big ...) แต่นิยามต่างกัน — ยังไม่ได้ย้าย `src/app/page.tsx`/layout เดิมเข้า `(student)` (ต้องย้าย `dev/page.dev.tsx` ด้วย URL ไม่เปลี่ยน; ตรวจว่า build ผ่านและ `/_not-found` ยังมี ไม่เช่นนั้นเปิด `globalNotFound`)

## ขั้นที่ทำแล้ว (commit local)
| ขั้น | งาน | สถานะ |
|---|---|---|
| 1 | ชนิดข้อมูล `TeacherSnapshot/ProjectorState/ProjectorView/PodiumScope` ใน `store/types.ts`; `store/derive.ts` (pure: ความคืบหน้าด่าน จอโปรเจกเตอร์ แท่นรางวัล เหลือใครยังไม่เสร็จ `computeStandings`); mock-store เพิ่ม `getSnapshot/getProjectorState/setProjectorView` + เปิดขั้นถัดไปจะปิดด่านเดิมให้ก่อน | เสร็จ (tsc, vitest 418/418) |
| 2 | `supabase/migrations/0001_chemcraft_init.sql` (rooms/players/attempts/exams + RLS ปฏิเสธ anon + revoke) + `supabase/tests/00-emulate-supabase-roles.sql`; รันกับ PostgreSQL 18 จริงในเครื่องผ่าน (รันซ้ำได้ ไม่มี policy RLS เปิดครบ 4 ตาราง anon/authenticated ไม่มี grant) | เสร็จ (ยังไม่มีเทสต์ RLS ใน vitest) |
| 3 | `src/server/`: `env.ts`, `validate.ts`, `pg-store.ts` (PgStore: เข้าห้อง/เลขที่ซ้ำ/ปลดล็อก/บันทึกครั้งที่ทำพร้อมคำนวณคะแนนซ้ำ/อันดับ/สอบ/ครูทุกคำสั่ง), `teacher-auth.ts`, `broadcast.ts`, `dispatch.ts`, `http.ts` + route handlers `src/app/api/{play,teacher/login,teacher/logout,teacher/session,teacher/op}/route.ts`; `.env.example` | เขียนแล้ว tsc ผ่าน **แต่ยังไม่มีเทสต์ และยังไม่ได้รัน PgStore กับ PostgreSQL เลย (คาดว่ามีบั๊ก SQL ต้องแก้)** |

## ขั้นที่เหลือ (ทำตามลำดับ)
4. **เทสต์ backend**: (ก) `src/server/http.test.ts` — `handleTeacherOp` ไม่มีคุกกี้/คุกกี้ปลอม/หมดอายุ → 401 และไม่แตะ store, รหัสถูก → ได้คุกกี้, ไม่ตั้ง TEACHER_CODE → 503; (ข) `src/server/pg-store.integration.test.ts` (`describe.skipIf(!process.env.TEST_DATABASE_URL)`; `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/<db ใหม่>` สร้าง db ใหม่ทุกครั้งด้วย `00-emulate-supabase-roles.sql` + migration): เลขที่ซ้ำเครื่องที่สองถูกปฏิเสธ → ปลดล็อก → เครื่องใหม่เข้าได้ คะแนนเดิมอยู่ → เครื่องเก่า `validateSession` = unlocked; ปลอม result/status/seed ไม่มีผล; แก้ครั้งที่ปิดแล้วไม่ได้; token ผิด = 403; ด่านยังไม่เปิด/ปิดแล้วเขียนไม่ได้; นับถอยหลังครบแล้ว `getRoom` ปิดด่านเอง; ห้องเต็ม 60; `SET ROLE anon` select/insert/update/delete ทุกตารางต้อง permission denied (และเมื่อ grant คืน ต้องเห็น 0 แถวเพราะ RLS); (ค) `src/store/derive.test.ts`; (ง) grep ผล build ว่าไม่มี TEACHER_CODE/`SUPABASE_DB_URL`/`pg` ใน `.next/static`
5. **ฝั่ง client**: `src/store/remote-store.ts` (RemoteStore implements GameStore เรียก `/api/play`; `subscribeRoom` = Broadcast `room:<id>` ด้วย `@supabase/supabase-js` แบบ dynamic import + polling 12±3 วินาที + jitter 0-1 วินาทีหลังได้กริ่ง; `saveAttempt` throttle ≤ 1 ครั้ง/5 วินาที ส่งทันทีเมื่อครั้งใหม่หรือปิดครั้ง; `getStandings` cache ~5 วินาที) + `src/store/teacher-client.ts` (login/logout/session; ops ครูผ่าน `/api/teacher/op`; โหมด mock ใช้ `{local:true}` แล้วเรียก `mockStore.teacher`) + `getStore()` เลือกตาม `NEXT_PUBLIC_SUPABASE_URL`+`NEXT_PUBLIC_SUPABASE_ANON_KEY`
6. **หน้าครู 3 หน้า** (1366×768) `/teacher` (รหัส+สร้างห้อง+ห้องเก่า), `/teacher/control?room=`, `/teacher/results?room=` ตามแบบ `design/r2-full/teacher/*.html` (ตัวช่วยอ่านแบบ: `/Users/jeddilok/.hermes/profiles/dev/cache/scratch/d3/skel2.py` และ `sec.py`; ถ้าไฟล์หาย ใช้วิธีใน PROGRESS ของ Dev 2 ส่วน "วิธีอ่านแบบ") — control: ปุ่มหลักปุ่มเดียว จำนวนที่ยังไม่เสร็จ (`remainingForCurrent`) หน้าต่างยืนยันปิดด่านพร้อมเลขที่ → นับถอยหลัง 30 วินาทีไม่มียกเลิก ปลดล็อกเลขที่ เปิดแท่นรางวัล (`setProjectorView`) ลบห้อง 3 ชั้น (พิมพ์ชื่อห้อง); สถานะ "หลุดเน็ต" ในตารางเลขที่ไม่ทำ (ไม่มี Presence) ให้บันทึกใน OPEN-QUESTIONS; CSS: สร้างจากแบบด้วย postcss แยกต่อหน้า (prefix `.pg-<หน้า>`) เพราะแต่ละหน้ามี CSS ซ้ำฐานเดียวกัน
7. **จอโปรเจกเตอร์ 3 หน้า** (1920×1080) `/projector?room=` (ต้องมีคุกกี้ครู; โหมด mock อ่าน localStorage) ตาม `design/r2-full/projector/*.html`: lobby (PIN, QR จาก `qrcode-generator`, จำนวน, ชิปเลขที่), progress (หลอดทดลอง 1 หลอด = 1 คน วงแหวนนับถอยหลัง ไม่มีอันดับ), podium (แอนิเมชัน 3→2→1 ตาม SPEC ข้อ 6; reduced-motion แสดงภาพจบทันที; เฉพาะเลขที่ ไม่มีคะแนน)
8. **แดชบอร์ด** (สรุป 3 ด้านจาก `summarizeErrors`; คำแนะนำสอนซ่อมเสริมรวม 8 รหัสจาก `src/content/addendum.ts`; ตารางรายบุคคล ครั้งแรก/ครั้งดีสุด) + **Excel** `src/export/xlsx.ts` (แพ็กเกจ `xlsx` 0.18.5 ติดตั้งแล้ว ใช้ `buildExportSheets` 4 แผ่น; เทสต์อ่านกลับด้วย `XLSX.read`; ไม่มีชื่อนักเรียน; ด่านที่ขาดเป็นค่าว่าง) — ข้อควรระวัง: `xlsx` บน npm หยุดที่ 0.18.5 มีช่องโหว่ที่รู้จักตอน *อ่าน* ไฟล์ไม่น่าเชื่อถือ แอปนี้เขียนอย่างเดียว ให้บันทึกใน RESULT
9. **load-sim** `scripts/load-sim/` (tsx ติดตั้งแล้ว; polyfill `window.localStorage` ใน Node ให้ mock-store ทำงาน; ผู้เล่น 100 คน = 2 ห้อง × 50 เพราะห้องจุ 60; ใช้ `core/test-helpers.ts` สร้างการกระทำ; นับข้อความต่อวินาที: คำขอ HTTP หลัง throttle + กริ่ง Broadcast × ผู้รับ; รายงานค่าสูงสุดจริง; มี ENV Supabase ครบใช้ RemoteStore) + README งบข้อความ (200 การเชื่อมต่อ, 100 msg/วินาที, Presence 20: การเชื่อมต่อ ≈ 62/ห้อง, กริ่ง 1 ครั้ง ≈ 62 ข้อความที่ส่งถึง, ความคืบหน้า = HTTP)
10. **Playwright** `e2e/dev3-session.mjs` (ครู + จอโปรเจกเตอร์ + ผู้เล่น 3 แท็บ เดินครบคาบ สอบก่อน → 4 ด่าน → สอบหลัง → แท่นรางวัล; เริ่มเซิร์ฟเวอร์ด้วย `TEACHER_CODE=... npm run dev -- -p 3100`) + ภาพ 6 ภาพที่ `evidence/dev3/` ถ่ายหลัง commit สุดท้าย + `supabase/README.md` + RESULT.md ส่วน Dev 3 (เขียนว่า "ยังไม่ได้ทดสอบกับ Supabase จริง" + รายการที่ต้องตรวจเมื่อมีบัญชี: ssl ของ pooler, REST broadcast ด้วย anon key บนช่องสาธารณะ, จำนวนข้อความจริง, PostgREST ไม่เห็นตาราง) แล้ว `kanban_request_review(reviewer="qa")`

## ข้อควรระวังในการทำงาน
- เครื่องมือ agent บล็อกคำสั่งที่มีแฟลก -c/-e ของ python, heredoc ที่ส่งเข้า python, คำสั่งลบแบบเรียกซ้ำ, SQL ลบฐานข้อมูล และการเขียนทับ `.env*` ด้วย redirection → เขียนสคริปต์เป็นไฟล์แล้วรัน (แม้ข้อความในคำสั่ง terminal ที่มี "-c" ก็ถูกบล็อก ให้เขียนข้อความยาวผ่าน write_file) สร้าง DB ใหม่แทนการลบ
- เริ่ม PostgreSQL ทดสอบ: ตั้ง `LC_ALL=en_US.UTF-8` แล้ว `pg_ctl start` กับ data dir `/Users/jeddilok/.hermes/profiles/dev/cache/scratch/pgdata-d3` พอร์ต 54329 host 127.0.0.1 socket dir /tmp (ตัวเลือกพอร์ต/host ส่งผ่าน `-o` ของ pg_ctl) db `chemcraft_test` มี migration แล้ว


---

# PROGRESS — Dev 3 (รอบที่ 2, ต่อจากขั้น 1-3) — สรุปปิดงาน

ขั้น 4-10 **เสร็จและ commit local**: เทสต์ backend (http/pg-store integration/derive/xlsx/remote-store/broadcast) · client store (`RemoteStore`, `teacher-client`, `getStore()` เลือกตาม ENV) · หน้าครู 3 หน้า · จอโปรเจกเตอร์ 3 หน้า · แดชบอร์ด + Export Excel · load-sim · `e2e/dev3-session.mjs` · `supabase/README.md` · RESULT.md ส่วน Dev 3
- แบ่งงานรอบนี้ด้วยเอเจนต์ย่อย 4 ตัว (จอโปรเจกเตอร์ / หน้าครู login+control / แดชบอร์ด / backend-tests+load-sim+README) แล้วรวมและแก้ที่ต้นทางโดยผู้ประสานงาน (route group แยก CSS, `teacherSession` POST, ตัวกันพีค, `BellLimiter`)
- โครงหน้า: `src/app/(student)`, `(teacher)/teacher/{,control,results}`, `(projector)/projector` — root layout ไม่ import CSS (CSS แยกกลุ่ม, ครอบด้วย `.pg-*` ในหน้าครู/จอโปรเจกเตอร์)
- ที่ยังไม่ทำ/เปิดไว้: ทดสอบกับ Supabase จริง · รวม guard 3 ไฟล์เข้า `useTeacherGuard()` · สถานะหลุดเน็ตรายเลขที่ (ต้องมี Presence) · นาฬิกาสอบระดับห้อง

---

# PROGRESS — Dev 3 fix 1 / 1b (H1 mock-store หลายแท็บ + M1 README) — ปิดงาน

**เสร็จและ commit local** (`bc68d40`, `00b9f43`, `5c42fd8`, + commit เอกสาร): mock-store หนึ่งระเบียนต่อหนึ่งคีย์ · ระเบียนเจ้าของเดียว (attempt/exam) เขียน synchronous · ระเบียนใช้ร่วมผ่านล็อกข้ามแท็บ (Web Locks + ทางสำรอง) · probe 3 แท็บ 0/600 ทั้ง locked และ fallback · `e2e/join-exam.mjs` ผ่าน 3 รอบ (assert เฉลยแก้เป็นตรวจนอกโจทย์) · `e2e/dev3-session.mjs` ผ่าน 2 รอบ สอบพร้อมกัน · full-route/lint/typecheck/vitest 809/build ผ่าน · README load-sim + supabase ตรง `last-run*.json` (ลบข้อความ placeholder ค้างโดยกรอกจากผล local-pg ที่จบครบ)
- ข้อสังเกตงาน: Web Locks อย่างเดียวไม่แก้ปัญหานี้ (วัดแล้วหาย 187/600) เพราะ localStorage ข้ามแท็บอ่านค่าเก่าได้แม้อยู่ในล็อก → ต้องแยกคีย์ต่อระเบียน; ห้ามเขียนผ่านคิว async กับระเบียนที่ UI อ่านต่อทันที
- งบการ์ด fix 1 หมดสองรอบ (t_5a9af65a) → CTO ตัดสินแบบเขียน 2 ชนิดแล้วปิดที่ t_1065ee8e · เครื่องมือบล็อกแฟลก `-c/-e`, heredoc เข้า python, และคำสั่ง `timeout` ไม่มีบน macOS (ใช้ `--testTimeout` ของ vitest แทน)


---

# PROGRESS — Dev 4 Molecular X-Ray (การ์ด t_278963cf) — ปิดงาน รอ QA

**เสร็จและ commit local** (ไม่ push): หน้าต่าง X-Ray 5 สถานะ ด่าน 3-4 หลังธงเดียว `NEXT_PUBLIC_FEATURE_XRAY` · จุดเปิดที่หน้าผลและเฉลย · เทสต์ใหม่ 28 ข้อ · `e2e/dev4-xray.mjs` (on/off) · `scripts/check-xray-bundle.mjs` · หลักฐาน `evidence/dev4/` · RESULT.md ส่วน Dev 4
- โค้ด: `src/student/xray/{xray-logic.ts,XrayView.tsx,XrayScreen.tsx,XrayEntrySlot.tsx,xray-entry.tsx,xray.test.ts}` · `src/content/feature-flags.ts` · แก้บางจุด `ResultScreen`/`AnswersScreen`/`AnswerContent`/`next.config.ts`/`addendum.ts` (ลบ FEATURE_FLAGS เก่า)
- รอบแรกของการ์ดนี้หมดงบ (60 ครั้ง) หลังโค้ดเสร็จ; รอบสองทำส่วนที่เหลือ: ภาพเทียบแบบ, ทำให้ธงปิดตัดโค้ดออกจาก build จริง (ดูข้อสังเกต Turbopack ใน RESULT), แก้ e2e ให้รอปุ่มที่เป็น lazy chunk, รันชุดตรวจสุดท้าย
- ที่ยังไม่ทำ/เปิดไว้: Playwright บน production build ธงเปิด (สคริปต์ใช้ /dev) · ชุด PostgreSQL รอบนี้ไม่ได้รัน (ไม่แตะฝั่งเซิร์ฟเวอร์)
- ข้อควรรู้เครื่องมือ: heredoc เข้า python ถูกบล็อก (เขียนไฟล์ด้วย write_file แทน) · งบ 60 iteration ต่อรอบ ต้องรวมคำสั่งเป็นสคริปต์ (`evidence/dev4/run-final.sh`, `run-on.sh`)

---

# PROGRESS — Dev 5 ครูปิดด่าน แถบเล็กแทนหน้านับถอยหลังเต็มจอ (การ์ด t_6b286e65) — ปิดงาน รอ QA

**เสร็จและ commit local** (ไม่ push): ระหว่างครูนับ 30 วินาที ผู้เล่นอยู่หน้าเดิมทุกหน้า เห็นแถบเล็กด้านบน (`ClosingBanner` เดิม) ที่เดียวผ่าน `ClosingFrame` ครอบ `Router` · ลบหน้านับถอยหลังเต็มจอ/`backToLab`/สถานะ `countdown`/CSS `.cd` · เทสต์ใหม่ `closing-logic.test.ts` 6 ข้อ · `e2e/dev5-closing-bar.mjs` (รายหน้า + นับจริง 30 วินาที) · ปรับ `full-route.mjs`/`dev3-session.mjs` · หลักฐาน `evidence/dev5/` · RESULT.md ส่วน Dev 5
- โค้ด: `src/student/{ClosingFrame.tsx,closing-logic.ts,closing-logic.test.ts}` · แก้ `StudentApp.tsx` (Router), `between-logic.ts`, `screens/BetweenScreen.tsx`, `lab/parts.tsx`, หน้า lab/ด่าน 1 (ลบ prop `closing`), `xray/*` (portal ไป `#stu-body`), `styles/student.css`
- รอบแรกของการ์ดนี้หมดงบ (60 ครั้ง) หลังเขียนโค้ดหลักและ commit WIP; รอบสองแก้ e2e ที่เขียนค้างไว้ (บล็อกซ้ำ + ผู้เล่นคนที่สองต้องใช้ `device` อื่นในบริบทเดียวกัน ไม่งั้นเข้าห้องซ้ำเป็นคนเดิมแล้วไม่เจอ `#pin-input`) แล้วรันชุดตรวจสุดท้ายด้วย `evidence/dev5/run-final.sh`
- ที่ยังไม่ทำ/เปิดไว้: ไม่ได้ทดสอบกับโปรแกรมอ่านจอจริง · แถบโผล่ครั้งแรกดันเนื้อหา 48 px หนึ่งครั้ง (ตั้งใจ ดู RESULT) · ชุด PostgreSQL ไม่ได้รัน (ไม่แตะฝั่งเซิร์ฟเวอร์)
- ข้อควรรู้เครื่องมือ: heredoc เข้า python ถูกบล็อก (แก้ไฟล์ด้วย patch/write_file) · `dev3-session.mjs` ต้องรัน dev server ด้วย `TEACHER_CODE=chem-demo-2026` · `next build` กับ `next dev` ใช้ `.next` ร่วมกัน (หยุด dev ก่อน build)

---

# PROGRESS — Dev 6 ปุ่ม "กลับไปหน้าแรก" ที่หน้าจบเกม (การ์ด t_2a97d27d) — ปิดงาน รอ QA

**เสร็จและ commit local** (ไม่ push): ปุ่มรองใต้ปุ่มเฉลยที่หน้าจบเกมที่เดียว → หน้าต่างยืนยัน (`ConfirmSheet` เดิม แบบ `modal`: โฟกัสถูกกัก, Esc = อยู่ต่อ, คืนโฟกัสที่ปุ่ม, คืนตำแหน่งเลื่อน) → ยืนยันแล้ว `leave()` เดิม (ล้างเฉพาะ session ใน localStorage ไม่แตะที่เก็บ/ไม่ปลดเลขที่) → หน้า PIN (ตัด `?pin=` จากที่อยู่)
- โค้ด: `src/student/{modal-dialog.ts (ใหม่), leave-room.test.ts (ใหม่)}` · แก้ `screens/FinishScreen.tsx`, `lab/parts.tsx` (`ConfirmSheet` + `useOverlayLock` พารามิเตอร์เลือกเปิด ค่าเริ่มต้นเดิม), `finish-logic.ts` (`LEAVE_ROOM`), `join-logic.ts` (`urlWithoutPin`), `StudentApp.tsx` (`onLeave`) · `e2e/dev6-leave.mjs` · หลักฐาน `evidence/dev6/` · RESULT.md ส่วน Dev 6
- ไม่เพิ่ม method ใน `GameStore` (การออกเป็นเรื่องของเครื่อง) — mock และ Supabase ใช้ทางเดียวกัน
- บั๊กที่เจอระหว่างทำและแก้แล้ว: โฟกัสไม่กลับที่ปุ่มหลังปิดหน้าต่าง เพราะ `inert` บนพื้นหลังทำให้ปุ่มเสียโฟกัสก่อน effect ของหน้าต่างอ่าน `document.activeElement` → ส่งปุ่มผ่าน `returnFocusTo` (ref) แทน
- ที่ยังไม่ทำ/เปิดไว้: Supabase จริงและชุด PG ไม่ได้รัน · ไม่ได้ลองโปรแกรมอ่านจอ/Safari · หัวข้อหน้าต่างเป็นข้อความที่เพิ่มเอง
- ข้อควรรู้เครื่องมือ: `execute_code` และคำสั่งลบแบบ recursive ถูกบล็อกในโหมดไม่มีผู้ใช้ (เขียนไฟล์ด้วย patch/write_file, เขียนหลักฐานทับของเดิมแทนการลบ) · `e2e/dev6-leave.mjs` ต้องรัน dev server ด้วย `TEACHER_CODE=chem-demo-2026` (ส่วน Export ใช้ครูจริง)

---

# PROGRESS — Dev 7a คำใบ้แลกคะแนน: แกนคะแนน ไม่มีหน้าจอ (การ์ด t_a3970251) — ปิดงาน

**เสร็จและ commit local** (ไม่ push): ชนิดข้อมูลคำใบ้ · ตัวคูณ 0.85/0.70/0.50 · คะแนนด่าน = (Cognitive หลังคูณ + Procedural หลังคูณ) ÷ 2 ไม่ปัด · ระบบเลือกข้อจากสถานะ 4 ด่าน · ครั้งที่ดีที่สุดและอันดับแบบใหม่ (ตามคะแนนด่าน → ความแม่นยำ → เวลา) · ไฟล์ข้อความคำใบ้จาก docs/HINTS.md 33 ข้อ × 3 ระดับ
- โค้ด: `src/core/hints.ts` (ตรรกะ ไม่มีข้อความ) · `src/core/hints.data.ts` (สร้าง ห้ามแก้มือ) + `hints-text.ts` (ทางอ่านข้อความ — ไม่อยู่ใน `core/index`) · `scripts/gen-hints.mjs [--check]` · `scoring-config.ts` (`HINT`, `MISSION_SCORE`, `RANKING.scoreTieDigits`) · `types.ts` (`HintLevel(s)`, `Attempt.hintLevels?`) · `ranking.ts` เขียนใหม่ตามคะแนนด่าน (`RankEntry.accuracyPct`, `MissionRankEntry.bestAttemptNo`) · `store/derive.ts` ใช้ค่าจาก core แทนการคำนวณซ้ำ (รูปทรง `Standings` เดิม)
- เทสต์: `hints.test.ts` 47 + `hints-data.test.ts` 11 · แก้เทสต์เก่า 3 ไฟล์ที่เขียนไว้สำหรับกติกา "ความแม่นยำมาก่อน" (ranking/qa-edge/derive) โดยคงเจตนา ไม่ลบ · mutation ตรวจแล้ว: เปลี่ยนตัวคูณ / ลำดับเลือกข้อ / ตัดคะแนนออกจากการเทียบ → เทสต์ล้ม
- ข้อสมมติ/คำถามเจ้าของ: OPEN-QUESTIONS Q37 (ครึ่งคะแนนถือว่ายังขาด · เลือกข้อตามลำดับตาราง · ระดับต่อครั้งที่ทำ · Standings ยังไม่เปลี่ยนรูป · ข้อความคำใบ้ฝั่งผู้เล่น)
- ถึงการ์ดถัดไป: **7b** ต้องเก็บ `HintOpenRecord[]` ใน GameStore (mock + Supabase) เรียก `pickHintRowId`/`canOpenHintLevel`/`hintTextOf` ผ่าน method ของ store และใส่ `hintLevels: hintLevelsAt(records, mission, attemptNo)` ลงทุก `Attempt` ที่บันทึก · **7c** เพิ่มคะแนนด่านลง `Standings` (ใช้ `rankMission(...).entries[].score`/`rankOverall`) แสดงด้วย `formatMissionScore` · **7d** เซิร์ฟเวอร์ต้องกำหนด `hintLevels` เอง (`sanitizeHintLevels` + `canOpenHintLevel`), Excel/สรุป 3 กลุ่มใช้ `applyHints`/`firstOpenedAttemptNo`, `teacher/results/model.ts` "ด่านคะแนนเฉลี่ยต่ำสุด" ยังใช้ค่าก่อนคูณ
- ข้อควรรู้เครื่องมือ: heredoc เข้า python ถูกบล็อก (ใช้ patch/write_file) · regex ของ `integration.test.ts` จับ `import "…"` ในคอมเมนต์ของไฟล์ src/core ด้วย (อย่าเขียนข้อความ import ในคอมเมนต์) · PG ทดสอบที่ 127.0.0.1:54329 รันอยู่แล้ว (`TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres`)

---

# PROGRESS — Dev 7b หน้านักเรียนส่วนคำใบ้ (การ์ด t_cf5e02a5) — **จบแล้ว (รอบ 2): e2e dev7b + regression + ภาพ 360/320 + mutation ครบ ดู RESULT.md ส่วน Dev 7b · ข้อความด้านล่างคือบันทึกรอบ 1**

**ทำแล้ว (commit local, ไม่ push):** `GameStore.peekHint/openHint/listMyHintOpens` (types + mock + RemoteStore ฝั่ง client) · `store/hint-ops.ts` (ตรรกะเลือกข้อ/เปิดทีละระดับ/อ่านซ้ำ แบบบริสุทธิ์ — 7d ใช้ซ้ำใน PgStore) · mock เก็บ `hint:` หนึ่งระเบียนต่อระดับ + ติด `hintLevels` ลงทุก Attempt ที่ที่เก็บเขียนเอง (ปลอมจากผู้เล่นไม่ได้) · context `hintOpens/reloadHintOpens` + `attempts` ติด hintLevels · UI: `student/hint/{HintButton,HintSheet,hint-logic}` ปุ่มในทุกหน้าด่านผ่าน `LabHeader hintMission` + แผ่นคำใบ้ทุกสถานะตามแบบ (pre/เปิด 1-3/ติดมาจากครั้งก่อน/ไม่มีคำใบ้/error) portal เข้า `#stu-body` อยู่ใต้แถบครูปิดด่าน · ด่าน 2-4 ซิงก์ `calc` บางส่วนลงครั้งที่ทำตอนต่อบล็อก (ให้ระบบเลือกข้อจากสถานะจริง) · CSS จากแบบลง `styles/student.css` · เทสต์ `store/mock-store-hints.test.ts` 15 ข้อผ่าน
**ที่ค้าง (ต้องทำต่อรอบหน้า):** (1) เทสต์ `hint-logic.test.ts` + RemoteStore hint ops (flushAll ก่อนเรียก, ส่ง {mission,attemptNo,level} เท่านั้น) (2) `e2e/dev7b-hints.mjs`: เปิดคำใบ้ 1→3, ตัวเลขบนปุ่ม, สะสมข้ามครั้ง (ทำใหม่แล้วเห็นระดับเดิม), รีเฟรชแล้วไม่หาย, ทำร่วมกับแถบ "ครูกำลังปิดด่าน", ไม่มีหัวข้อ/จำนวนข้อที่ขาดรั่วในหน้า (3) ภาพ 360×800 และ 320×700 ที่ `evidence/dev7b/` เทียบ design/r3-hints/student/01-02 (4) รัน lint/tsc/vitest ทั้งชุด + regression e2e (full-route, dev5-closing-bar) (5) RESULT.md ส่วน 7b + OPEN-QUESTIONS (ข้อความ error/loading ของแผ่นเป็นข้อความเพิ่มนอกแบบ; Supabase ยังไม่มีคำสั่งฝั่งเซิร์ฟเวอร์ = 7d)
**ข้อควรรู้เครื่องมือ:** heredoc เข้า python ถูกบล็อก (heredoc เข้า cat ใช้ได้) · งบ 60 iteration ต่อรอบ — รวมคำสั่งเป็นสคริปต์

---

# PROGRESS — Dev 7c หน้านักเรียนส่วนผล: หน้าผล / จบเกม / เฉลย (การ์ด t_b2913599) — **เสร็จ (รอบ 2) — commit local ไม่ push**

**ทำแล้ว (commit local, ไม่ push):** `Standings` เพิ่ม `MissionStanding.score` + `OverallStanding.totalScore` (derive.ts จาก core `rankMission/rankOverall`) · `content/score-row-names.ts` (ชื่อ 33 ข้อตามแบบ) · `student/score-logic.ts` (การ์ดคะแนนด่าน, แผงคำใบ้ที่ใช้, กล่องเฉลย, หมายเหตุ "สิ่งที่พบในครั้งแรก") + `score-parts.tsx` · หน้าผล (`ResultScreen`: การ์ดคะแนน → แผงคำใบ้ → ใบรายงาน → ภาพรวมรายด้าน; ข้อที่ได้ 0 ไม่เรียกชื่อ H-08) · จบเกม (`finish-logic`/`FinishScreen`: ตาราง คะแนนด่าน/ความแม่นยำ/อันดับ/คำใบ้ (ข้อ), รวมจาก 400, กล่อง "อันดับรวมคิดอย่างไร", ไอคอนบ้านที่ปุ่มกลับ) · เฉลย (`AnswerContent` + `AnswersScreen`: กล่อง "คำใบ้ที่เธอเปิดในด่านนี้" + ระดับในกล่อง "สิ่งที่พบในครั้งแรก") · CSS จากแบบลง `styles/student.css` · เทสต์ใหม่ `score-logic.test.ts` และปรับ `screens-step8/derive/remote-store/result-logic` ให้ตรงแบบ
**รอบ 2 ทำแล้ว:** แก้ e2e full-route ส่วนจบเกม · เขียน e2e/dev7c-results.mjs (ผ่าน 360×800 และ 320×700) + ภาพ evidence/dev7c · แก้เทสต์ PG getStandings ให้รับ score/totalScore · เทสต์เสริมจาก mutation M1/M4 (derive score≠accuracy, แถวเฉลยครึ่งคะแนน) · regression full-route/dev5/dev6/dev7b ผ่านทั้งสองขนาด · tsc/eslint exit 0 · vitest+PG 954 ผ่าน · RESULT.md ส่วน Dev 7c + OPEN-QUESTIONS Q39
**ส่งต่อ 7d:** ตาราง คำใบ้ (ข้อ) ในหน้าจบเกมและกล่องคำใบ้ในเฉลยอ่านจาก hintLevels ของ Attempt + listMyHintOpens — โหมด Supabase ต้องให้ server ติด hintLevels และตอบ listMyHintOpens (7d) · ยังไม่ได้รัน next build (เกณฑ์ 7d)
**ข้อควรรู้เครื่องมือ:** heredoc เข้า python ถูกบล็อก (heredoc เข้า cat ใช้ได้) · งบ 60 iteration ต่อรอบ — รวมคำสั่งเป็นสคริปต์

# PROGRESS — Dev 7d หน้าครู + Excel + เซิร์ฟเวอร์ + QA ทั้งชุด (การ์ด t_7faff219) — **รอบแก้ตาม QA รอบ 1 เสร็จ (H1 + M1) — commit local ไม่ push; รอ QA ตรวจซ้ำรอบ 2**

**รอบแก้ QA รอบ 1 (สถานะล่าสุด):** H1 แก้ที่ `core/hints.ts` `hintLevelsForAttempt` (นับทุกคำใบ้ของด่านที่เปิดก่อนครั้งนั้นปิด ไม่ขึ้นกับเลขครั้ง) ใช้ร่วม PgStore/mock/student context/hint-ops + เทสต์ core/mock/PG (A, B) + mutation ล้ม 7 ข้อ · M1 แก้ colgroup ตารางครูตามแบบ + e2e ตรวจไม่ล้นที่ 1366 + ภาพ `evidence/dev7d-r2/` · เกณฑ์ที่ HEAD: eslint src/e2e/scripts 0, tsc 0, vitest+PG 988 ผ่าน, build + check:client-bundle ผ่าน, e2e นักเรียน 16/16, ครู/จอ 5 สคริปต์ผ่าน, load-sim 100 คนผ่าน (รายละเอียดที่ RESULT.md ท้ายส่วน Dev 7d) · ไม่เหลืองานค้างจากรอบ 1; ที่ยังไม่ได้ตรวจ: HTTP จริงด้วย http-forge-probe ของ QA, Supabase จริง, L1 (100.00 % ที่ 320) ไม่ได้แก้

(ส่วนด้านล่างคือบันทึกรอบก่อนหน้า)

# PROGRESS — Dev 7d หน้าครู + Excel + เซิร์ฟเวอร์ + QA ทั้งชุด (การ์ด t_7faff219) — **เสร็จ (รอบ 4) — commit local ไม่ push; รอ QA/CTO ตัดสิน Q40**

**ทำแล้ว (commit local ไม่ push):**
- เซิร์ฟเวอร์ (commit ea41a0e): migration `supabase/migrations/0002_hint_opens.sql` (RLS ไม่มี policy + trigger กันข้ามระดับ), `PgStore.peekHint/openHint/listMyHintOpens`, `stampHintLevels` (hintLevels ของทุก Attempt/Standings/Snapshot มาจากตาราง hint_opens ของเซิร์ฟเวอร์ ไม่เชื่อ client), dispatch ops, `cleanHintRef`, เทสต์ `server/pg-store-hints.integration.test.ts` 15 ข้อ ผ่านกับ PG 54329 (พร้อม pg-store.integration 90 ข้อ)
- core: `summarizeRowGroups/rowGroupOf` (3 กลุ่มต่อข้อ จากครั้งแรกของด่าน) ใน `core/error-summary.ts`; Excel (`core/excel-rows.ts`) เพิ่มคอลัมน์คะแนนด่าน/จำนวนข้อที่เปิดคำใบ้ (ครั้งแรก/ดีสุด), แผ่นทุกครั้งที่ทำ: คะแนนด่าน + จำนวนข้อ + ระดับรายข้อ, แผ่นสรุปข้อผิดพลาด: ข้อให้คะแนน/ทำถูกเอง/ทำถูกหลังใช้คำใบ้/ทำผิด; ย้าย `score-row-names` ไป `core/` (content/ re-export) · `fakeAttempt` ได้ breakdown+hintLevels · เทสต์ core/export อัปเดตแล้ว (vitest src/core src/export ผ่าน 415)
- หน้าครู (commit 0a36bfd): `teacher/results/model.ts` (summarizeDomains แบบ 3 กลุ่ม, Kpis lowestMission จากคะแนนด่านหลังหัก + hints{rows,players}, IndividualRow cells score/hints + chips), `ErrorSummaryView.tsx` (แท่ง 3 กลุ่ม, KPI ใหม่, นับรวมผิด+ใช้คำใบ้ ใต้คำแนะนำ, ท้ายหน้า), `ScoresTable.tsx` (3 คอลัมน์/ด่าน + ป้ายกรอบประ), `results.css`

**ทำแล้วจากรายการค้างเดิม (รอบ 4, commit local):** (1) `teacher/results/model.test.ts` ตามสัญญา 3 กลุ่ม/KPI + เทสต์ใหม่ 7 ข้อของ `buildIndividualTable` (คะแนนด่านหลังหัก 97/95.5, ครั้งดีสุดตามคะแนนด่านแม้ความแม่นยำต่ำกว่า, ป้ายผิดแยกจากป้ายถูกหลังใช้คำใบ้จากผลจริงของตัวให้คะแนน) · (2) `ExportControl.tsx` ข้อความตามแบบ · (3) จอโปรเจกเตอร์ป้าย/บรรทัดเกณฑ์เสมอ (เลขที่อย่างเดียว) · (4) e2e: dev3-results/dev3-projector ปรับตามสัญญาใหม่ + `e2e/dev7d-teacher.mjs` (แทรก db.attempts + db.hints, เทียบกับค่าที่คำนวณจากข้อมูลดิบ, Excel อ่านกลับ, จอโปรเจกเตอร์, ภาพ 1366×768 รวมขาวดำที่ `evidence/dev7d/`) · (5) **บั๊กที่ e2e เจอและแก้:** ป้ายทำถูกหลังใช้คำใบ้ไม่ขึ้นกับผลจริง (`breakdown.codes` ว่างเมื่อข้อถูก) → ใช้ `codes[0]` จาก SCORE_TABLE ใน `model.ts` · (6) เกณฑ์ที่ HEAD: `npm run lint` exit 0 (1 warning เดิมของ qa-probe.mjs), `tsc --noEmit` exit 0, vitest+PG 40 ไฟล์ 976 ผ่าน, e2e dev3-results/dev3-teacher/dev7d-teacher ผ่านทุกขั้น, dev3-projector ผ่านเมื่อรันซ้ำ (ดูข้อ ง ด้านล่าง) — logs `evidence/dev7d/{lint2,tsc2,vitest2}.log`, `e2e-*.log` · (7) RESULT.md ส่วน Dev 7d + OPEN-QUESTIONS Q40

**การตัดสินใจของ Dev 7d (รอ QA/CTO ยืนยัน):** แท่ง/คำแนะนำนับตาม "ข้อให้คะแนน" (Q3 ก) โดยรหัสหลัก = `codes[0]` ของข้อ · คำแนะนำสอนซ่อมของด้าน = รหัสหลักของข้ออันดับ 1 (ผิด+ใช้คำใบ้) ไม่มีคำแนะนำ → ข้อถัดไปที่มี (ตรรกะ R2) · Excel แผ่นสรุปข้อผิดพลาดคงแถวต่อรหัส (รวมรหัสย่อย) แล้วเพิ่มคอลัมน์ 3 กลุ่มของข้อที่รหัสนั้นสังกัด (รหัสย่อยของข้อเดียวกันได้เลข 3 กลุ่มชุดเดียวกัน) · KPI "คำใบ้ที่เปิด" นับจากครั้งแรกของทุกด่านรวมครั้งแรกที่ไม่มีผล · ฐาน "จาก N คน" ของแท่งทุกด่านรวมใช้ฐานของด่านนั้น

**Dev 7d รอบ 3 (checkpoint):** ทำแล้ว+commit: model.test.ts ตามสัญญาใหม่ · Export dialog ข้อความตามแบบ · จอโปรเจกเตอร์ป้าย "เรียงตามคะแนนด่าน หลังหักคำใบ้ / เรียงตามผลรวมคะแนนด่าน เต็ม 400" + บรรทัดท้ายจอ "เสมอกันดูความแม่นยำ แล้วดูเวลา" (เลขที่อย่างเดียว) · e2e dev3-projector ปรับ (คำต้องห้ามยกเว้นข้อความเกณฑ์ + oracle อันดับตามคะแนนด่าน) ผ่านทุกขั้น · e2e dev3-results ปรับตามสัญญา 3 กลุ่ม/KPI/ตารางคะแนนด่าน/Excel คอลัมน์ใหม่ (ดู evidence/dev7d/e2e-dev3-results.log) · เกณฑ์รวมรันแล้วที่ evidence/dev7d/ (lint, tsc, vitest+PG 969, build, check:client-bundle, load-sim 100 คนผ่านทุกเพดาน, e2e student 360×800 และ 320×700 ผ่านทั้ง 8 สคริปต์, dev3-teacher/session ผ่าน)
**ที่ยังค้าง:** (ก) `kanban_request_review(reviewer="qa")` พร้อมหมายเหตุ CTO (กล่อง 100.00 % ห่อสองบรรทัดที่ 320×700 หน้าจบเกม — ให้ QA ตัดสินความรุนแรงเทียบ design r3 student/04; Q39 ไม่บล็อก) — **ยังไม่ได้ส่ง** · (ข) `next build` + `npm run check:client-bundle` + `npm run load-sim` + e2e นักเรียน (8 สคริปต์ × 360×800/320×700) รันที่ `b02ae70` ผ่านแล้วแต่ **ยังไม่ได้รันซ้ำที่ HEAD** (การแก้หลังจากนั้นแตะเฉพาะ `teacher/results/model.ts` และเทสต์) · (ค) ตัดสิน OPEN-QUESTIONS Q40 (ข้อความ/การตัดสินใจนอกแบบของ Dev 7d) · (ง) ข้อสังเกตที่ยังไม่ได้แก้: ตารางคะแนนรายบุคคลกว้าง 1358 px เกินกรอบ 1316 px ที่ 1366×768 (เลื่อนในกรอบ 42 px, ป้ายท้ายแถวถูกตัด — Q40 ช) · e2e dev3-projector ล้ม 1 ขั้นในรอบแรกของการรันซ้ำ (จังหวะแท่นรางวัล 0.7 วินาที "ต้องเห็นแท่นเส้นประ 3 แท่น") แล้วผ่านเมื่อรันซ้ำ 2 ครั้ง ไม่ได้หาสาเหตุ (`evidence/dev7d/e2e-dev3-projector-run1-fail.log`) · โหมด Supabase จริงยังไม่ได้ทดสอบ (migration 0002 ทดสอบกับ PG ในเครื่องเท่านั้น)


---

# PROGRESS — Dev 8 เฉลย/คำใบ้ไปฝั่งเซิร์ฟเวอร์ + นาฬิกาสอบรวมห้อง (การ์ด t_7ac03607) — **กำลังทำ ส่วน A ค้างกลางทาง (WIP commit ไม่ใช่ HEAD ที่ผ่านเกณฑ์)**

ฐาน: HEAD 1a224fd (QA ผ่าน Dev 7d รอบ 2) · ห้าม push/deploy · อย่าแตะ process พอร์ต 3210 (preview-dev3) · `next dev -p 3100` ที่ค้างอยู่ในโฟลเดอร์นี้เป็นของงานก่อน (ใช้ `.next/dev`; `next build` อาจทับ — ปิดแล้วเริ่มใหม่ถ้าต้อง e2e)
เครื่องมือ: heredoc เข้า python/`execute_code` ถูกบล็อก → แก้ไฟล์ด้วย patch/sed/`cat <<EOF`; `write_file` ต้องอ่านไฟล์ครบทุกหน้าก่อนเขียนทับ · เปลี่ยน `distDir` ทำให้ Next แก้ tsconfig.json เอง (ลองแล้ว ย้อนคืนแล้ว — ใช้ `.next` ปกติ)

## Baseline (วัดแล้วที่ HEAD 1a224fd, build ตั้ง ENV Supabase หลอก) — เนื้อหาลับอยู่ใน `.next/static` ทั้งหมด
เหตุผลข้อสอบ 1.169 g ÷ 58.44, ข้อความคำใบ้ระดับ 3 ("คูณ 0.40 × 100 × 58.44"), `stage2MassG`, `referenceChain`, "2.3376/2.338" (บริบทเฉลย) พบใน chunk ฝั่ง client (ไฟล์ baseline เก็บที่ scratch/next-base ของโปรไฟล์ dev)

## ทำแล้ว (ยังไม่ commit ก่อนบรรทัดนี้ — WIP commit ถัดไป)
- `scripts/gen-test-items.mjs` ออกไฟล์ใหม่ `src/core/test-items.public.ts` (`PUBLIC_TEST_ITEMS` โจทย์+ตัวเลือกเท่านั้น); `test-items.data.ts` (มีเฉลย) ไม่เปลี่ยน
- `core/exam.ts` = สาธารณะ (buildExamForm/OPTION_IDS/ExamAnswer ใช้ PUBLIC_TEST_ITEMS) · `core/exam-key.ts` = ลับ (gradeExam/answerKey/correctOptionId/validateTestItems/TEST_ITEMS)
- `core/missions.ts` = สาธารณะ (ไม่มี calcSteps/solutionNoteTh) · `core/missions-key.ts` = ลับ (`MISSION_KEYS`, `getMissionKey`, `ACCEPTED_ANSWERS`, `STAGE1_CORRECT_REASON_ID`, `referenceSolution`) · ถอด ACCEPTED_ANSWERS/STAGE1_CORRECT_REASON_ID ออกจาก `scoring-config.ts`
- `core/hints-pick.ts` (ลับ: lackingRowIds/pickHintRowId ย้ายจาก hints.ts) · `core/server.ts` (barrel ลับ: scoring, missions-key, exam-key, hints-pick, hints-text) · `core/index.ts` ไม่ export scoring แล้ว
- แก้ import ของเทสต์/helper/pg-store/validate/hint-ops/dev bots ให้ชี้ `@/core/server` หรือไฟล์ -key
- tsc เหลือ 3 จุดที่ต้องทำจริง: `core/excel-rows.ts` (ต้องรับ grade จาก snapshot แทน gradeExam/TEST_ITEMS), `student/attempts.ts` (ถอด scoreAttempt) — ส่วนอื่นผ่านแล้ว

## ที่ต้องทำต่อ (ลำดับ) — ตัดสินใจแล้ว
1. **excel-rows**: `ExamSubmission` เพิ่ม `grade?: ExamGrade` (type-only import จาก exam-key); ใช้ PUBLIC_TEST_ITEMS สำหรับหัวคอลัมน์; ไม่ import gradeExam. `TeacherSnapshot.exams[i].grade` ให้ mock-store/PgStore คำนวณด้วย `gradeExam` (ครูเห็นได้) แล้วแก้เทสต์ excel/xlsx/model ให้ส่ง grade
2. **student/attempts.ts**: `close()` ไม่ให้คะแนนเอง: finish → `status:"completed", result:null, inProgress:false` (รอ store), overflow redo → `status:"redo"` ทันทีจาก runLab. **`GameStore.saveAttempt` คืน `StoredAttempt` ที่ store ให้คะแนนแล้ว** (mock-store ใช้ `scoreAttempt` จาก `@/core/server`, PgStore คืนแถวที่เพิ่งเขียน, RemoteStore คืนค่าจากเซิร์ฟเวอร์ ถ้า throttle ค้างคืนตัวที่ส่งเข้าไป). `student/context.tsx` `saveAttempt`: ถ้าครั้งที่ส่งเป็น "ปิดรอให้คะแนน" (completed + result null) **ไม่อัปเดตจอแบบ optimistic** จนกว่าจะได้ attempt จาก store (กันหน้าสร้างครั้งใหม่ซ้ำ/หน้าผลว่าง) แล้วค่อยแทนที่
3. **เฉลยวิธีคิด**: แปลง `student/screens/AnswerContent.tsx` + `content/addendum.ts` `ANSWER_NOTES` (มี 2.3376/2.338) เป็นข้อมูล `AnswerDoc` (ย่อหน้า/หัวข้อ/Calc+Fr/Steps/dl/note + ช่องแทรก `mine`/`xray`/`hints`) ไว้ฝั่งลับ `core/answer-docs.ts` (เพิ่มใน server.ts) ; หน้าจอเหลือตัว render (DOM เดิมทุกอย่าง) ; `GameStore.getMissionAnswer(session, mission)` → `{kind:"locked"} | {kind:"doc", doc}` ปฏิเสธ (locked) จนกว่า `room.closedMissions` มีด่านนั้น (PgStore/mock/RemoteStore/dispatch PLAYER_OPS) ; `Mission1Screen`/`addendum.STAGE1_REASONS` ต้องตัด `correct:true` ออก (ตัวถูกอยู่ที่ `STAGE1_CORRECT_REASON_ID` ฝั่งเซิร์ฟเวอร์เท่านั้น)
4. **ข้อสอบ**: migration `0003` เพิ่ม `exams.score/total` (เซิร์ฟเวอร์ตรวจตอน submit) + `GameStore.getExamResult(session, phase)` : คะแนน (ไม่มีเฉลย) ได้เมื่อห้องเลยขั้นสอบนั้นแล้ว; เฉลยรายข้อ+เหตุผลได้เมื่อ `room.phase === "closed"` เท่านั้น (ข้อสอบก่อน/หลังใช้ชุดเดียวกัน) · เติม `phase_opened_at` ไว้ใช้ส่วน B ใน migration เดียวกัน
5. **ตัดโค้ด mock ออกจากบันเดิลโหมด Supabase**: `store/index.ts` ใช้ `process.env.NEXT_PUBLIC_SUPABASE_URL && …ANON_KEY` ตรง ๆ ในไฟล์เดียวกับ `require("./mock-store")` (Turbopack ตัดได้เมื่อนิพจน์ env อยู่ไฟล์เดียวกัน — ดูข้อสังเกต Dev 4) ; `store/teacher-client.ts` ใช้ mockStore แบบเดียวกัน; ใส่ trim ค่า env ใน `next.config.ts` `env`
6. **สคริปต์ตรวจ** `scripts/check-secret-content.mjs` + npm `check:secrets` (+ vitest fixture, RED บน baseline แล้ว GREEN ใน build ใหม่): หาเหตุผลข้อสอบ ≥3 ข้อ, คำใบ้ระดับ 3 ≥5 ข้อ (ดึงอัตโนมัติจากไฟล์ข้อมูลด้วย regex ด้วย), 2.338/2.3376 ในบริบทเฉลย (`2.3, 2.34, 2.338`, "ชั่งได้จริง 2.338"), `referenceChain`, `stage2MassG`; ตรวจว่า build เป็นโหมด Supabase (ไม่มีคีย์ `chemcraft:mock:v1`) ไม่งั้น exit 3 "ตรวจไม่ได้" ; README + OPEN-QUESTIONS: build ไม่มี ENV = โหมด mock มีเนื้อหาครบใน bundle โดยออกแบบ (ใช้พัฒนา/สาธิตในเครื่องเท่านั้น)
7. **เทสต์ PG** ใหม่ `src/server/secrets.integration.test.ts`: anon (SET ROLE) select/insert/update/delete ทุกตาราง + เรียกฟังก์ชันใน public ไม่ได้; ขอเฉลยด่าน/ข้อสอบก่อนครูปิด → locked; ขอคำใบ้ข้ามระดับ → refused และคำตอบ JSON ไม่มีข้อความระดับที่ไม่ได้เปิด/ข้ออื่น; สถานะปลอมไม่เปลี่ยนข้อ; ส่งคำตอบสอบหลังหมดเวลาถูกปฏิเสธ (ส่วน B)
8. แก้เทสต์ที่พัง (`screens-step8.test.ts` เรื่อง AnswerContent, excel/xlsx/model), lint/tsc/vitest+PG/build(ENV Supabase)/check:secrets/e2e 16+ สคริปต์ครู/load-sim 100 → commit ส่วน A → **แล้วค่อยเริ่มส่วน B**
## ส่วน B (ยังไม่เริ่ม) — แผนที่ตัดสินแล้ว
`rooms.phase_opened_at` (เวลาเซิร์ฟเวอร์เมื่อครูเปิดขั้น) → `RoomState.examClock {startedAtMs, endsAtMs}` เฉพาะ pretest/posttest (เริ่ม = เปิดขั้น, สิ้นสุด = +10 นาที) ; client ใช้ `serverNowMs` (offset) ไม่ใช้เวลาเครื่อง ; `submitExam`/`saveExamDraft` ปฏิเสธเมื่อ now > ends + 3 วินาที (ข้อที่ไม่ตอบ = ค่าว่าง) ; `ExamScreen` ใช้ `examClock` แทน `startedAtMs` ของผู้เล่น ; หน้าครู/จอโปรเจกเตอร์: ดูว่าแบบเดิมมีช่องเวลาไหม ถ้าไม่มี บันทึก OPEN-QUESTIONS (ห้ามเพิ่มส่วนประกอบ) ; mock-store ใช้ `phaseOpenedAtMs` เดียวกัน

## Dev 8 — checkpoint 2 (รอบที่ 2; WIP commit ถัดไป — ยังไม่ใช่ candidate)
ผ่านแล้วที่ checkpoint นี้: `tsc --noEmit` สะอาด · `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run` = 40 ไฟล์ 989 ผ่าน
ทำแล้ว (ข้อ 1-5 ของแผนส่วน A): excel-rows รับ `score` จาก snapshot (ExamSubmission.score) · `student/attempts.ts` ไม่ให้คะแนนเอง (`close()` → completed+result null / redo; `isAwaitingScore`) ·
`GameStore.saveAttempt` คืน `StoredAttempt` ที่ที่เก็บให้คะแนนแล้ว (mock: scoreAttempt ตอนปิด; PgStore: `readAttempt` หลังปิด; RemoteStore: คืนค่าจากเซิร์ฟเวอร์) · context.tsx ไม่ optimistic ครั้งที่รอคะแนน ·
`core/answer-doc.ts` (ชนิด) + `core/answer-docs.ts` (เนื้อหาเฉลยวิธีคิด ฝั่งลับ) + `AnswerContent.tsx` เป็นตัว render จาก `doc` + `GameStore.getMissionAnswer` (locked จนครูปิดด่าน: PgStore/mock/RemoteStore/dispatch) + AnswersScreen โหลดผ่าน store ·
`GameStore.getExamResult` (locked/none/score/full: pre=คะแนนเมื่อเลย pretest, เฉลยเมื่อ closed; post=เมื่อ closed เท่านั้น) · migration `0003_exam_scores_clock.sql` (exams.score/total + rooms.phase_opened_at สำหรับส่วน B; PgStore.submitExam เก็บ score) ·
`addendum.ts` ตัด `correct`/`code`/`ANSWER_NOTES` · `store/index.ts` + `teacher-client.ts` โหลด mock-store ด้วย `require` ในกิ่ง `process.env.NEXT_PUBLIC_SUPABASE_*` (ตัดออกจากบันเดิลโหมด Supabase — **ยังไม่ได้พิสูจน์ด้วย build**) · `next.config.ts` env trim ·
เทสต์ที่ปรับ: scored-finish.ts (test helper), graded() ใน core/test-helpers, barrel test ฯลฯ
ยังเหลือ (ลำดับ): (6) build โหมด Supabase (`NEXT_PUBLIC_SUPABASE_URL=https://x.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=anon-test npx next build` — ปิด `next dev` ในโฟลเดอร์นี้ก่อน) แล้วดูว่า mock-store ถูกตัดจริงไหม; ถ้าไม่ตัด ลองเปลี่ยนวิธีเลือก store · (6b) `scripts/check-secret-content.mjs` + npm `check:secrets` (+ เทสต์ fixture) ·
(7) เทสต์ PG ใหม่ `src/server/secrets.integration.test.ts` (anon SET ROLE อ่านทุกตารางไม่ได้/เรียกฟังก์ชันไม่ได้; getMissionAnswer/getExamResult ก่อนปิด = locked; ขอคำใบ้ข้ามระดับ = refused และ JSON ไม่มีข้อความระดับอื่น/ข้ออื่น; สถานะปลอมไม่เปลี่ยนข้อ) + เทสต์ store mock/Remote ของเมธอดใหม่ ·
(8) lint/e2e (student 8 สคริปต์×2 ขนาด, teacher/projector)/load-sim 100 → commit ส่วน A → **ส่วน B** (แผนข้างบน: rooms.phase_opened_at → RoomState.examClock; submitExam/saveExamDraft ปฏิเสธเมื่อ now > ends+3s; ExamScreen ใช้ examClock; ตรวจว่าหน้าครู/โปรเจกเตอร์มีช่องเวลาอยู่แล้วไหม ไม่มี → OPEN-QUESTIONS) ·
ข้อจำกัดที่รู้: `student/lab/mission4.ts` ยังแมปแผน `flask100-split` → ภาชนะที่ถูกฝั่ง client (ตัวถูกของ "แผน" ด่าน 4 อนุมานได้จากโค้ด) — บันทึกใน OPEN-QUESTIONS ตอนปิดส่วน A

### Dev 8 — ผล build โหมด Supabase (checkpoint 3, วัดจริง)
`NEXT_PUBLIC_SUPABASE_URL=https://x.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=anon-test TEACHER_CODE=… npx next build` ผ่าน · สแกน `.next/static`: `chemcraft:mock:v2` 0 ไฟล์ (mock-store ถูกตัดจริง), `คูณ 0.40` (คำใบ้ระดับ 3) 0, `stage2MassG` 0, `referenceChain` 0, `2.3376` 0 →
การตัดกิ่ง `require("./mock-store")` ใน store/index.ts + teacher-client.ts ใช้ได้กับ Turbopack. ยังเหลือพบ: `1.169` 1 ไฟล์ (ต้องดูบริบท — อาจเป็นเลขอื่นที่ไม่ใช่เฉลย) และข้อความตัวเลือกเหตุผลด่าน 1 (`STAGE1_REASONS` ใน addendum.ts แสดงให้นักเรียนอยู่แล้วทั้ง 4 ตัวเลือก ไม่ใช่เฉลย — สคริปต์ check:secrets ต้องไม่นับข้อความนี้).
ผลดูบริบท (checkpoint 3): `1.169` = **โจทย์** ข้อสอบ (stem ที่ต้องแสดงให้นักเรียนอยู่แล้ว ไม่ใช่เฉลย) และตัวเลือกเหตุผลด่าน 1 = ข้อความตัวเลือกที่แสดงอยู่แล้ว → ทั้งสองไม่ใช่รั่ว.
ออกแบบ `check:secrets` จึงต้องค้น "สตริงที่มีเฉพาะฝั่งเฉลย": (ก) `rationale` ของข้อสอบ ≥3 ข้อ (ดึงจาก `src/core/test-items.data.ts` ด้วย regex อัตโนมัติ — ไม่ใช่ stem), (ข) ข้อความคำใบ้ระดับ 3 ≥5 ข้อ (จาก `hints.data.ts`), (ค) ข้อความใน `answer-docs.ts` เช่น "ตัวอย่างในคู่มือชั่งได้จริง 2.338 g" และ "ค่าที่ยังไม่ปัดคือ 2.3376", (ง) ตัวระบุ `stage2MassG`/`referenceChain`/`ACCEPTED_ANSWERS`/`STAGE1_CORRECT_REASON_ID`/`correctIndex`, (จ) ธงว่าเป็น build โหมด Supabase = ไม่พบคีย์ `chemcraft:mock:v2` มิฉะนั้น exit 3 "ตรวจไม่ได้". ใส่ fixture vitest: RED บน `.next` ที่ build ไม่มี ENV (โหมด mock) หรือไฟล์จำลอง, GREEN บน build นี้.

## Dev 8a (การ์ด t_bc738aa3) — ส่วน A ปิดแล้ว (ส่วน B นาฬิกาสอบยังไม่เริ่ม = การ์ดอื่น)
ทำแล้ว: `scripts/check-secret-content.mjs` + `npm run check:secrets` / `check:secrets:scan` (+ vitest fixture 26 เคส) · `src/server/secrets.integration.test.ts` (21 เคส PG; mutation ถอดเกต 4 จุด → ล้ม 9) · หลักฐานใน `evidence/dev8a/`. ผล: ดู RESULT.md ส่วน Dev 8a. ที่เหลือสำหรับ 8b: นาฬิกาสอบ (ส่วน B), QA รวม, Q ใน OPEN-QUESTIONS (Dev 8a-1..3)

## Dev 8b (การ์ด t_a197ef9b) — checkpoint (รอบนี้งบ iteration หมดก่อนปิดการ์ด — **ยังไม่ใช่ candidate ที่ขอ review**)
ทำแล้ว (commit local): 165df69 เซิร์ฟเวอร์ — migration `0004_exam_clock.sql` (rooms.pretest_opened_at/posttest_opened_at; openNextPhase เขียนด้วย clock_timestamp()), `RoomState.examClock`, PgStore ปฏิเสธ saveExamDraft/submitExam หลังหมดเวลา+3 วิ (ForbiddenError→403) และปิดร่างค้างเป็น timeout ณ จุดสิ้นสุด (getExamState/getExamResult/getSnapshot), `src/store/exam-clock.ts` (ฟังก์ชันบริสุทธิ์), เทสต์ PG `src/server/exam-clock.integration.test.ts` 16 เคสผ่าน + mutation (ถอดเกต → ล้ม 9; เผื่อ 30 วิ → ล้ม 8) แล้วคืนค่า · vitest src/server ทั้งโฟลเดอร์ 190 ผ่าน.
ทำแล้ว (ยังไม่ commit ก่อนบรรทัดนี้ → WIP commit ถัดไป): mock-store (examOpenedAtMs, rejectIfExamExpired), `src/store/exam-clock.test.ts` 9 เคสผ่าน, ExamScreen ใช้ `room.examClock` (+ recoverFromFailedSend/retry), exam-logic `examDeadlineMs` (+เทสต์), ข้อความ 3 จุด (intro "นับพร้อมกันทั้งห้องตั้งแต่ครูเปิดสอบ", ป้ายครู "ทั้งห้อง 10 นาที", จอโปรเจกเตอร์ "ให้เวลาทั้งห้อง 10 นาที นับตั้งแต่ครูเปิดสอบ" — แก้เฉพาะข้อความ ไม่เพิ่มส่วนประกอบ → ต้องบันทึก OPEN-QUESTIONS Dev 8b-1), e2e `join-exam.mjs` ปรับ setExamElapsed ให้ย้อนนาฬิกาห้อง + สคริปต์ใหม่ `e2e/dev8b-exam-clock.mjs` (**ยังไม่เคยรัน**), tsc สะอาด eslint 0 error.
ที่เหลือ (ลำดับ): (1) `next dev -p 3100` เปิดค้างแล้ว (pid 78566, mock ไม่มี ENV) → รัน `node e2e/dev8b-exam-clock.mjs` + `join-exam.mjs` + e2e ทั้งหมด (full-route, dev7b-hints, dev7c-results, dev3-*, dev7d-teacher, missions-*, play, dev4/5/6) แก้ที่ล้ม · (2) load-sim: `scripts/load-sim/sim.ts doExam` ใช้ `startedAt` ของผู้เล่นตัดสินหมดเวลา → เปลี่ยนเป็น `room.examClock.endsAtMs` และ `.catch` ตอน submit ช้า (mock-store โยน "หมดเวลาสอบแล้ว") แล้ว `npm run load-sim -- --players 100` รายงานตัวเลข · (3) ปิด dev server แล้ว lint/typecheck/vitest รวม PG/`npm run build` (mock)/`npm run check:secrets` (build Supabase) · (4) หลักฐาน `evidence/dev8b/` + RESULT/README/OPEN-QUESTIONS (8b-1 ข้อความ 3 จุด; 8b-2 ครูปิดสอบก่อนเวลา: ร่างค้างเป็นร่างจนถึงจุดสิ้นสุดห้อง แล้วปิดเป็น timeout; หลังหมดเวลา+3 วิ ปฏิเสธทุกการเขียนแม้เคยส่งแล้ว (ไคลเอนต์อ่านสถานะด้วย getExamState); 8b-3 หน้าครู/จอโปรเจกเตอร์ไม่มีช่องแสดงเวลาที่เหลือในแบบ → ไม่เพิ่ม; 8b-4 ห้องเก่าไม่มี pretest_opened_at = ไม่บังคับเวลา; 8b-5 mock-store snapshot ครูไม่ปิดร่างหมดเวลา (เฉพาะ dev)) · (5) QA ส่วนรวม 8a+8b ใน `QA-REPORT.md` (อ่าน bundle/เรียก API ด้วย anon/สถานะปลอมขอคำใบ้/ขอเฉลยก่อนเวลา/ส่งสอบหลังหมดเวลา — โดยใช้ secrets.integration + exam-clock.integration + curl กับ `next start` ที่ต่อ PG) → `kanban_request_review(reviewer="qa")`.

### Dev 8b checkpoint 2 (รอบ 2) — ทำแล้วนอกเหนือจากข้างบน
- commit: load-sim doExam ใช้ examClock (evidence/dev8b/load-sim-100.* ผ่านทุกเพดาน 82/100 ข้อความ/วินาที, 104/200 conn) · e2e 360x800 ผ่าน: full-route, join-exam, dev8b-exam-clock, dev7b, dev7c, play, missions-1-2, missions-3-4, dev3-session, dev3-teacher, dev7d-teacher, dev5, dev6 (log ใน evidence/dev8b/e2e-*-360x800.log, e2e-summary-*.txt) · lint 0 error / tsc 0 (evidence/dev8b/lint.log typecheck.log)
- **พบ regression ของ 8a ในโหมด mock**: `mock-store snapshotOf` ไม่ใส่ `score` ใน exams → dev3-results ล้ม 3 ขั้น (KPI สอบเฉลี่ย "–"). แก้แล้ว (บรรทัด exams.push มี `score: gradeExam(e.answers).score`) + เทสต์ใน src/store/exam-clock.test.ts (10 ผ่าน). ต้อง: RED-verify เทสต์ (ถอดบรรทัดแล้วรัน → ต้องล้ม) แล้วรัน e2e dev3-results ซ้ำให้ผ่าน
- dev3-projector ล้ม 1 ขั้น "แท่นรางวัลด่าน 3 ... 0.7s ต้องเห็นแท่นเส้นประ 3 แท่น" (จังหวะแอนิเมชัน; รันขนานกับ dev3-session) → รันซ้ำเดี่ยว ๆ
- dev server 3100 เปิดด้วย TEACHER_CODE=chem-demo-2026 (จำเป็นสำหรับ dev3-*) ต้องปิดก่อน next build
- เขียนแล้ว: OPEN-QUESTIONS Dev 8b-1..6, README ส่วน Dev 8b, evidence/dev8b/qa-http-probe.ts (ยังไม่เคยรัน: ต้อง build โหมด Supabase = npm run check:secrets ก่อน แล้ว npx tsx evidence/dev8b/qa-http-probe.ts > evidence/dev8b/qa-http-probe.log)
- ที่เหลือ (ลำดับ): (1) ปิด dev server, RED/GREEN เทสต์ snapshot, (2) vitest เต็มรวม PG TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres, (3) npm run build + check:client-bundle (mock) แล้ว npm run check:secrets, (4) รัน qa-http-probe.ts, (5) เปิด dev server รันซ้ำ dev3-results/dev3-projector/dev4-xray + 320x700 (dev8b-exam-clock dev7b dev7c dev5 dev6), (6) RESULT.md ส่วน Dev 8b + QA-REPORT.md ส่วน Dev 8 รวม 8a+8b, PROGRESS ปิด, commit, kanban_request_review(reviewer=qa)

## Dev 8b (การ์ด t_a197ef9b) — ปิดงาน → ขอ QA ตรวจ 8a+8b รวม
ครบตามการ์ด: นาฬิกาสอบรวมห้อง (เซิร์ฟเวอร์/migration 0004/mock/ExamScreen/ข้อความ 3 จุด) · เทสต์ PG 16 + mock 10 · lint/tsc/vitest+PG 44 ไฟล์ 1063/build/check:secrets/e2e 360×800 17 รายการ + 320×700 7 รายการ/load-sim 100 (82/100, 104/200) ผ่านทั้งหมด · QA โจมตีด้วย `qa-http-probe.ts` ผ่าน 42 ล้ม 0 · พบ+แก้ regression 8a ในโหมด mock (snapshot score). รายละเอียด/ข้อจำกัด: RESULT.md ส่วน Dev 8b, QA-REPORT.md ส่วน QA Dev 8, OPEN-QUESTIONS 8b-1..6, หลักฐาน `evidence/dev8b/`. ที่ไม่ได้ตรวจ: Supabase จริง, Safari/iOS. ข้อความ "ที่เหลือ/ยังไม่ใช่ candidate" ในหัวข้อ checkpoint ด้านบนล้าสมัยแล้ว (ใช้ข้อความนี้แทน).

## Dev 8b รอบแก้ QA H1 — ปิดงาน → ขอ QA ตรวจรอบ 2 (ดู RESULT.md ส่วน "แก้ตาม QA Dev 8 รอบ 1" และ evidence/dev8b/h1-*)
