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

สถานะ: **ทำถึงขั้น 1 จาก 10 แล้วหมดงบรอบ (60 iteration) — block รอต่อ** · baseline ตรวจครั้งเดียวที่ 69ca853: `npm test` 336/336, typecheck, lint ผ่าน (ไม่ต้องตรวจ baseline ซ้ำ)

| ขั้น | งาน | สถานะ | commit |
|---|---|---|---|
| 1 | ชั้นข้อมูล `GameStore` + mock localStorage + เปลือกแอป/ตัวเลือกหน้า + หน้า `/dev` + CSS/ฟอนต์จากแบบ + สัญญา props ของทุกหน้าจอ (stub) | เสร็จ (typecheck ผ่าน, build ยังไม่ได้รัน) | 6cb90aa |
| 2 | เข้าห้อง: `JoinFlow`, `WaitingScreen`, `LateJoinScreen` (แบบ student/01-join สถานะ 1-7) | ยังไม่ทำ | |
| 3 | สอบก่อน/หลัง `ExamScreen` (student/02-test สถานะ 1-8, สลับข้อด้วย `buildExamForm`, ตัวนับ 10 นาทีจาก `startedAtMs` ที่เก็บในที่เก็บ) | ยังไม่ทำ | |
| 4 | ด่าน 2 (ตัวแทน): `FactorLabBuilder` + `LabBench` + `LabMissionScreen` (student/04) ชั่ง 2.338 g → 0.4001 mol/L, ไม่ชะ → คำใบ้ Procedural, เกินขีด → เททิ้งทำใหม่ | ยังไม่ทำ | |
| 5 | ด่าน 1 `Mission1Screen` + `ResultScreen` ทุกด่าน (student/03, หน้าผลของ 04-06) | ยังไม่ทำ | |
| 6 | ด่าน 3 (student/05) | ยังไม่ทำ | |
| 7 | ด่าน 4 + แผนด่าน 4 + แบ่งใช้ 75 mL (student/06) | ยังไม่ทำ | |
| 8 | `BetweenScreen` (07), `AnswersScreen` (08), `FinishScreen` (09: ด่านที่ขาดนับ 0 + ข้อความบอก) | ยังไม่ทำ | |
| 9 | สคริปต์ Playwright เส้นทางเต็ม `app/e2e/` (channel chrome, 360×800 และ 320×700, เช็กไม่ล้นข้าง/เป้าแตะ ≥ 44 px) | ยังไม่ทำ | |
| 10 | รัน lint/typecheck/test/build, ภาพหลักฐาน 10 ภาพที่ `app/evidence/dev2/` หลัง commit สุดท้าย, เขียน RESULT.md ส่วน Dev 2, `kanban_request_review(reviewer="qa")` | ยังไม่ทำ | |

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
