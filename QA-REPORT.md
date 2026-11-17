# QA-REPORT — ChemCraft Dev 1 แกนคำนวณเคมีและคะแนน (การ์ด t_b534d336)

ผู้ตรวจ: มะลิ·QA วันที่ 2026-11-16 (รอบ 1, lens: artifact → execution)
โค้ดที่ตรวจ: commit `e9eb040` (โค้ด) / HEAD ตอนรับงาน `b2444fec1fb5c0a59de9497366b450f7da01f3db` (ต่างจาก e9eb040 เฉพาะ RESULT.md + PROGRESS.md — ตรวจด้วย `git diff --stat e9eb040 HEAD`)
ทรีสะอาดตอนรับงาน (`git status` ว่าง) ไม่มีการแก้โค้ดโดย QA — QA เพิ่มเฉพาะ `src/core/qa-edge.test.ts` และไฟล์นี้

## ผลตัดสิน: ✅ ผ่าน (อนุมัติ)
ไม่พบ 🔴 Critical / 🟠 High / 🟡 Medium มีเฉพาะ ⚪ Low/ข้อสังเกต (ด้านล่าง) ซึ่งไม่ขวางการใช้ core ในการ์ดถัดไป
การผ่าน QA ไม่ใช่สิทธิ์ push/deploy — ยังอยู่ local เท่านั้น และคำถาม Q1/Q2/Q4/Q5/Q11/Q12 ใน OPEN-QUESTIONS.md ยังรอเจ้าของ/CTO ตัดสิน (ไม่ใช่ข้อบกพร่องของโค้ด แต่ค่าคะแนนที่นักเรียนเห็นอาจเปลี่ยนเมื่อตัดสิน)

## คำสั่งที่รันเองและผลจริง (บนเครื่องนี้)
| คำสั่ง | ผล |
|---|---|
| `git rev-parse HEAD` | b2444fec… |
| `npm run typecheck` (tsc --noEmit) | ผ่าน ไม่มี error |
| `npm run lint` (eslint) | ผ่าน 0 warning (รวมไฟล์เทสต์ของ QA) |
| `npx vitest run` ก่อนเพิ่มเทสต์ QA | 9 ไฟล์ 247/247 ผ่าน |
| `npx vitest run` หลังเพิ่ม `qa-edge.test.ts` | 10 ไฟล์ **336/336 ผ่าน** (247 Dev + 89 QA) |
| `npm run build` (Next.js 16.4.6) | ผ่าน route `/` และ `/_not-found` static |

## 1. เทียบค่าคงที่ `scoring-config.ts` กับ docs/SCORING.md ทีละค่า
ตรวจด้วยตาทีละแถว + เทสต์ `config.test.ts` (Dev) + `qa-edge.test.ts` (ข้อความข้อ 6 ตรงตัวอักษร)
- ด่าน 1: 60 / 40 / 100 (±0.05 เต็ม, ±0.20 = 50) รหัส E-BEAKER, C-REASON, P-READ — ตรง
- ด่าน 2: 50 (C-FACTOR, C-UNIT, C-MM) / 30 C-ANSWER / 20 (E-VESSEL, E-SIZE) / 20 P-WEIGH / 10 P-DISSOLVE / 10 P-FUNNEL / 12 P-RINSE-B / 8 P-RINSE-R / 10 P-SWIRL / 10 P-ONESHOT / 20 (P-UNDER, P-OVER) — ตรง ผลรวม Cognitive 100, Procedural 100
- ด่าน 3: 25 C-MOL / 25 C-FACTOR / 30 C-ANSWER / 20 (E-BEAKER, E-VESSEL, E-SIZE) / 35 / 10 / 10 / 15 / 30 — ตรง
- ด่าน 4: 30 E-NO75 / 15 C-MOL / 25 (C-ANSWER, C-V75) / 10 E-BEAKER / 20 P-NOSPLIT / Procedural เหมือนด่าน 3 — ตรง
- ช่วงคลาดเคลื่อน: ชั่ง ±0.05 เต็ม ±0.10 ครึ่ง (ข้อ 9), ปิเปตต์ ±0.05/±0.20, ท้องน้ำ ±0.1/±0.3, อ่านด่าน 1 ±0.05/±0.20 — ตรง
- ตัวละลายที่หาย (ข้อ 3): 2.0% / 0.5% / 3.0% / 1.0% — ตรง
- คำตอบที่รับ: 2.3, 2.34, 2.338; 10; 6; C-V75 = 4.5; โมล 0.004 / 3e-4 — ตรง (ส่วนที่รับเพิ่ม 2.3376 / 9.9975 / 9.998 เป็น ASSUMPTION Q4 ปิดได้ด้วย flag เดียว)
- คำแนะนำข้อ 6: 8 แถว ข้อความตรงตัวอักษรทุกแถว (เทสต์ QA เทียบ string ทั้งก้อน)
- ค่าที่ SCORING.md ไม่กำหนด แยกไว้ใน `ASSUMPTION` ชัดเจนพร้อมเลข Q — ตามเกณฑ์การ์ด

## 2. คำนวณมือซ้ำต่อด่าน (ตัวเลขจากคู่มือ ไม่ลอกจากโปรแกรม) — อยู่ใน `qa-edge.test.ts` describe "คำนวณมือซ้ำ"
- ด่าน 2: 0.40 × 0.100 L × 58.44 = **2.3376 g**; ชั่ง 2.3376 → 0.4000 mol/L → 100% ✓; ชั่ง 2.338 → 0.400068 → 99.983% ✓; คำนวณ 2.3 ชั่ง 2.300 → 0.39357 (ปัด 0.3936) → 98.39% ชั่งเต็ม 20/20 ไม่มีรหัส ✓ (ตรงตัวอย่างข้อ 9)
- ด่าน 3: 0.040 × 0.100 = 0.0040 mol ÷ 0.4001 = **9.9975 mL**; ปิเปตต์ 10.00 → 0.004001 mol / 0.1 L = 0.04001 → 99.975% ✓
- ด่าน 4: 0.003 × 0.100 = 3×10⁻⁴ mol × 1000/0.050 = **6 mL** → 0.0030 → 100% ✓; คิดจาก 75 mL → 4.5 mL → 0.00225 → 75% รหัส C-MOL + C-V75 และปิเปตต์ 4.5 ตรงที่ตนคำนวณ → ไม่มี P-PIPETTE ✓
- ด่าน 1: ปิเปตต์ 10.00 → 100/100/100% ✓

## 3. กรณีขอบที่ QA เพิ่ม (89 กรณี ผ่านทั้งหมด) — สรุปหมวด
- ขอบทุกช่วง (เต็ม/ครึ่ง/ศูนย์) ของ ชั่ง / ปิเปตต์ / ท้องน้ำ ด่าน 2 และ 3-4 / อ่านด่าน 1 ทั้งสองด้านของขอบ (เช่น 2.35 เต็ม, 2.351 ครึ่ง, 2.40 ครึ่ง, 2.401 ศูนย์; ระดับ 100.1 เต็ม, 100.11 → redo P-OVER ไม่มีความแม่นยำ; 99.89 ครึ่ง, 99.69 ศูนย์)
- ไม่นับซ้ำ: คำนวณผิดแต่มือตรงที่ตนคำนวณ → ไม่มี P-WEIGH/P-PIPETTE; ไม่กรอกคำตอบใช้ผลคูณ chain; ไม่มี calc เลยเทียบค่าจริง; ชั่ง/ปิเปตต์หลายครั้งรวมกัน
- ตัวละลายที่หายแบบซ้อน (เทสองรอบ รอบสองไม่ละลาย = 3% เฉพาะมวลรอบสอง; ชะก่อนเทไม่นับ); ขวด 50 mL → E-SIZE ความแม่นยำ 0 ไม่ติดลบ; ไม่เลือกภาชนะ → จบได้ ความแม่นยำ 0 ไม่ล้ม
- ด่าน 4: split 74.5/75.5 รับ, 74.49/75.51 ไม่รับ → P-NOSPLIT; ขวด 250 → E-NO75 (ไม่ใช่ E-SIZE); บีกเกอร์ขีด 75 คลาดตาม seed
- ข้อมูลเสีย 30 แบบ (null, string, NaN, Infinity, ติดลบ, 1e7, `__proto__`/`constructor` เป็น vessel, unit ปลอม) ใส่ก่อน/หลัง action ปกติทุกด่าน → ไม่โยน ไม่ NaN; calc ขยะ 8 แบบ → ไม่ล้ม คะแนนอยู่ใน 0-100; ด่านไม่มีอยู่ → RangeError ตามที่ระบุ
- isAcceptedAnswer ขอบ (2.33/2.35/2.4/23/0.23 ไม่รับ; 9.99/10.1 ไม่รับ)
- อันดับ: เสมอ→เวลา, เสมอทั้งคู่→อันดับเดียวกัน (1,1,3,4), ต่าง 1e-9 ถือว่าเสมอ, เวลา null อยู่ท้าย, redo/incomplete ไม่ติดอันดับ, อันดับรวมด่านที่ไม่มีผล = 0, รายการว่าง
- สรุปข้อผิดพลาด: นับครั้งแรกเท่านั้น, ครั้งแรก redo นับ P-OVER, ทุกรหัสของด่านมีแถว (รวม 0), รหัสไม่มีคำแนะนำ → advice null + fallback
- ข้อสอบ: 6 seed (รวม "", 0, อีโมจิ) ครบ 10 ข้อไม่ซ้ำ ตัวเลือกเป็น permutation ข้อความตรงข้อมูล ซ้ำ seed ได้ผลเดิม ฟอร์มไม่มี correctIndex; เฉลย "ค ข ข ก ค ข ค ง ก ค" ตรง TEST-ITEMS.md; ตรวจซ้ำใช้หลังสุด, itemId/optionId แปลก, `null` → ไม่ล้ม
- Excel: ทุกแถวมี key ตรง *_COLUMNS ไม่เกินไม่ขาด, สถานะ เสร็จ/ไม่เสร็จ/ไม่ได้ทำ, ครั้งแรก redo → ความแม่นยำครั้งแรกว่าง
- ตรรกะหมุนวน/เติมเป็นช่วง: หมุนวนหลังเติมครั้งสุดท้าย → P-SWIRL; เติมครั้งเดียว หรือจบด้วย add-water → P-ONESHOT; หยด 2 ครั้งผ่าน; เติมน้ำก่อนใส่สารไม่นับ; แฟกเตอร์กลับด้าน → C-FACTOR ไม่ใช่ C-UNIT

## 4. ข้อสังเกต (ไม่ขวางการอนุมัติ)
- ⚪ Low (ประสิทธิภาพ): `applyAction` ใช้ `structuredClone` ทั้ง state ทุก action ทำให้เวลาโต O(n²) ตามจำนวน action — วัดจริง 2,100 action ≈ 0.8 s, 5,000 action ≈ 3.9 s; การเล่นจริงมีหลักสิบ action จึงไม่กระทบตอนนี้ แต่ถ้าหน้าจอส่ง action ถี่ (เช่น หยดทีละหยดหลายร้อยครั้ง) หรือ grade ฝั่งเซิร์ฟเวอร์จำนวนมาก ควรเปลี่ยนเป็น shallow copy เฉพาะส่วนที่แก้ — เก็บไว้ทำเมื่อมีหน้าจอ
- ⚪ Low (ตีความ): `summarizeErrors` นับจาก attemptNo น้อยสุด ถ้าครั้งแรกเป็น `incomplete` (ไม่มี result) ผู้เล่นนั้นจะไม่ถูกนับในด่านนั้นเลย แม้ครั้งถัดไปมีรหัส (มีเทสต์ล็อกพฤติกรรมไว้ใน qa-edge) — จะมีผลก็ต่อเมื่อระบบบันทึก attempt ที่ไม่เสร็จลงฐานข้อมูล ให้ CTO ตัดสินตอนออกแบบ Supabase ว่าจะเก็บ incomplete หรือไม่
- ⚪ Low (ความหมายรหัส): ด่าน 1 ถ้าไม่ตวงเลยแล้วสั่งจบ จะติด E-BEAKER (ตารางมีรหัสเดียวในแถวนั้น) และ P-READ — ถ้อยคำ "ใช้บีกเกอร์" ไม่ตรงพฤติกรรม "ไม่ได้ทำ" แต่ไม่มีรหัสอื่นในตาราง; หน้าจอน่าจะบังคับให้ตวงก่อนจบอยู่แล้ว
- ⚪ Low (ตีความ, Dev แจ้งแล้วใน Q10): ตวงด้วยบีกเกอร์ในด่าน 3-4 ติดทั้ง E-BEAKER และ P-PIPETTE (ปริมาตรคลาด ≥5% เกินช่วงครึ่ง) — เป็นการหักสองด้านจากการเลือกเดียว ควรให้เจ้าของยืนยันพร้อม Q-list
- ⚪ ข้อสังเกต: ครั้งที่ redo ในด่าน 4 จะติด P-NOSPLIT ด้วยเสมอ (แบ่งไม่ได้เพราะขวดเสีย) ทำให้สถิติ P-NOSPLIT รวมคนที่เกินขีด — สอดคล้อง Q18 แต่ควรรู้ตอนอ่านสรุปข้อผิดพลาด
- ข้อสอบ/คำแนะนำ: 8 รหัสไม่มีคำแนะนำในตารางข้อ 6 (Q12) โค้ดคืน `advice = null` + fallback ไม่เดาข้อความ — ถูกต้องตามกฎ "ห้ามเดา" ต้องการข้อความจากเจ้าของ/CTO

## 5. สิ่งที่ยังไม่ได้ตรวจ / ข้อจำกัด
- ไม่ได้ตรวจหน้าจอ (ไม่มีตามขอบเขต) ไม่ได้ตรวจการเขียนไฟล์ .xlsx (นอกขอบเขต)
- `npm audit` พบ moderate ใน dev-deps ของ scaffold (Dev แจ้งไว้) — ไม่ใช่โค้ด runtime ของ core ยังไม่แก้ในการ์ดนี้
- เนื้อหาข้อสอบยังไม่ผ่านผู้เชี่ยวชาญ (ตามสถานะใน TEST-ITEMS.md) — QA ตรวจเฉพาะว่าข้อมูล/เฉลยตรงเอกสาร

## ไฟล์ที่ QA เพิ่ม
- `src/core/qa-edge.test.ts` (89 กรณี) — รันรวมใน `npm test`
- `QA-REPORT.md` (ไฟล์นี้)

---

# QA-REPORT — ChemCraft Dev 2 หน้าจอฝั่งนักเรียน (การ์ด 2a-2d, same-card QA ที่ t_aeab9967)

ผู้ตรวจ: มะลิ·QA วันที่ 2026-11-16 (รอบ 1, lens: artifact → execution)
โค้ดที่ตรวจ: commit `ada8901` (โค้ด) / HEAD ตอนรับงาน `fa0b3139950f6f1df665ab39da5e387757e01e75` (ต่างจาก ada8901 เฉพาะ RESULT.md, PROGRESS.md, evidence/dev2/ — ตรวจด้วย `git diff --stat ada8901 HEAD`)
ทรีสะอาดตอนรับงาน (`git status` ว่าง) · ไม่มีไฟล์นอก `app/` (design/, docs/, handoffs/, REQUIREMENTS.md, STATUS.md) ถูกแก้หลัง commit ของ Dev (`find -newer`) · QA ไม่แก้โค้ด เพิ่มเฉพาะ `evidence/qa-dev2/` และไฟล์นี้

## ผลตัดสิน: ✅ ผ่าน (อนุมัติ)
ไม่พบ 🔴 Critical / 🟠 High / 🟡 Medium ที่ขวางการอนุมัติ มีเฉพาะ ⚪ Low/ข้อสังเกตด้านล่าง ซึ่งผูกกับคำถามเปิด Q19/Q30/Q34/Q35 ที่รอเจ้าของ/CTO
การผ่าน QA ไม่ใช่สิทธิ์ push/deploy — งานยังอยู่ local เท่านั้น ทดสอบเฉพาะโหมด mock (localStorage) บน Chrome จริงของเครื่องนี้ ยังไม่ได้ทดสอบมือถือจริง/Supabase

## คำสั่งที่รันเองและผลจริง (บนเครื่องนี้ ที่ HEAD fa0b313)
| คำสั่ง | ผล |
|---|---|
| `npm run lint` | ผ่าน 0 error 0 warning (รวมสคริปต์ของ QA ใน evidence/qa-dev2) |
| `npm run typecheck` | ผ่าน |
| `npm test` | 17 ไฟล์ **418/418 ผ่าน** (336 เดิม + 82 ของ Dev 2) |
| `npm run build` | ผ่าน route `/` และ `/_not-found` เท่านั้น |
| `grep -rl "DevPanel\|dev-bots" .next/server .next/static` | ไม่พบ |
| `next start -p 3200` → `curl /dev` / `curl /` | **404** / 200 (หน้า /dev ไม่อยู่ใน production build) |
| `node e2e/full-route.mjs 360 800` (dev server :3100, Chrome channel) | ผ่านทุกขั้น 20/20 — log `evidence/qa-dev2/fr360.log` |
| `node e2e/full-route.mjs 320 700` | ผ่านทุกขั้น 20/20 (ไม่ล้นข้าง เป้าแตะ ≥ 44 px ทุกหน้า) — log `evidence/qa-dev2/fr320.log` |
| `node evidence/qa-dev2/wrong-steps.mjs` (ทำผิด 10 แบบ ด่าน 1-2) | ผล `evidence/qa-dev2/wrong-steps.log` ตรง SCORING.md ทุกแถว (ตาราง 1) |
| `node evidence/qa-dev2/probe2.mjs` (เกินขีด/รีเฟรช/ปิดแท็บ/ด่าน 3-4 ทำผิด) | ผล `evidence/qa-dev2/probe2.log` (ตาราง 2) |

## 1. ทำผิดขั้นตอนผ่าน UI จริง เทียบ docs/SCORING.md (อ่านผลจาก localStorage ที่ core ให้คะแนน ไม่ใช่จากข้อความบนจอ)
| กรณี | รหัสที่ได้ | คะแนน/ความแม่นยำ | ตรง SCORING? |
|---|---|---|---|
| ด่าน 1 เลือกบีกเกอร์ + เหตุผลผิด | E-BEAKER, C-REASON, P-READ | Cog 0 (0/60, 0/40) Proc 0; ปริมาตรสุ่ม ±5-10 % จากค่าที่อ่าน | ✓ ข้อ 2 |
| ด่าน 1 ปิเปตต์ อ่านท้องน้ำห่าง 0.28 mL | P-READ | Proc 0/100 (เกิน ±0.20), ความแม่นยำ 97.20 | ✓ (±0.05 เต็ม, ±0.20 ครึ่ง) |
| ด่าน 2 ควบคุม (ถูกทุกขั้น ชั่ง 2.338 g) | — | 100/100, **0.4001 mol/L** ความแม่นยำ 99.98 | ✓ เกณฑ์ผ่านการ์ด |
| ด่าน 2 ไม่ชะบีกเกอร์ | P-RINSE-B | Proc 88 (−12), ความแม่นยำ 98.02 (หาย 2.0 %) | ✓ |
| ด่าน 2 ไม่ละลายก่อนเท | P-DISSOLVE | Proc 90 (−10), 97.02 (หาย 3.0 %) | ✓ |
| ด่าน 2 ไม่ใช้กรวย | P-FUNNEL | Proc 90 (−10), 99.02 (หาย 1.0 %) | ✓ |
| ด่าน 2 ไม่หมุนวน + ไม่ชะแท่งแก้ว | P-SWIRL, P-RINSE-R | Proc 82 (−10, −8), 99.52 (หาย 0.5 %) | ✓ |
| ด่าน 2 เติมน้ำถึงขีดทีเดียว ไม่ใช้หลอดหยด | P-ONESHOT | Proc 90 (−10) | ✓ |
| ด่าน 2 ต่ำกว่าขีด 0.25 mL | P-UNDER | Proc 90 (ครึ่ง 10/20), ปริมาตร 99.75 mL, 99.73 | ✓ (±0.1 เต็ม, ±0.3 ครึ่ง) |
| ด่าน 2 ชั่ง 2.400 g (ตนคำนวณ 2.3 g ห่าง 0.10) | P-WEIGH | Proc 90 (ครึ่ง 10/20), 97.33 | ✓ ±0.05 เต็ม/±0.10 ครึ่ง (ข้อ 9) |
| ด่าน 2 ลืม mL→L (conc×vol×mm) | C-UNIT, C-ANSWER, P-WEIGH | Cog 20 (เหลือแถวขวด 20), Proc 80 (ชั่งเทียบค่าที่ตนคำนวณ 2338 g) | ✓ ข้อ 3 + หลักข้อ 1 |
| ด่าน 2 หยดเกินขีด (100.25 mL) | P-OVER | status `redo`, accuracy null; UI: แถบ "ต้องเททิ้งแล้วทำใหม่", ปุ่มส่งผลปิด, ปุ่มหยดหาย เหลือ "เททิ้ง ทำใหม่"; กดแล้วได้ครั้งที่ 2 ใช้ค่าคำนวณเดิม เริ่มที่โต๊ะแล็บ | ✓ หลักข้อ 1 |
| ด่าน 3 คำนวณผิดขั้น 2 (ได้ 100 mL) | C-FACTOR, C-ANSWER, P-PIPETTE | Cog 45 (25 โมล + 20 อุปกรณ์), Proc 65, ความแม่นยำ 0 | ✓ ข้อ 4 |
| ด่าน 3 คำนวณถูก ปิเปตต์ 9.72 mL (ห่าง 0.28) | P-PIPETTE | Proc 65 (0/35), 0.03890 mol/L = 97.25 | ✓ |
| ด่าน 4 แผนบีกเกอร์ 75 mL + ไม่แบ่งใช้ | E-NO75, P-NOSPLIT | Cog 50 (0/30, 0/20), Proc 100, ปริมาตรจริง 68.76 mL (สุ่มบีกเกอร์) | ✓ ข้อ 5 (ดู Q30) |

## 2. รีเฟรช / ปิดเปิดแท็บกลางด่าน
- ชั่งถึง 2.338 g (ยังไม่กดยกบีกเกอร์) → `reload` → ยังอยู่หน้าชั่ง ค่า 2.338 ✓ → ปิดแท็บ เปิดแท็บใหม่ไปที่ `/` → เข้าหน้าชั่งเดิมโดยไม่ถามเลขที่ ค่า 2.338 ✓
- รีเฟรชบนหน้าเกินขีด → ยังเป็นหน้าเกินขีด (ปุ่มเททิ้ง) ✓ · full-route ของ Dev ตรวจรีเฟรชหน้ารอ/จบเกมแล้ว ✓ (ผ่านในรันของ QA)

## 3. เทียบภาพกับแบบที่อนุมัติ
- ดู `evidence/dev2/compare/*.png` (แบบ | แอป) ทีละภาพ 20 ภาพ (9 ไฟล์แบบ + 10-xray เป็นหลักฐานไม่มีปุ่ม) และภาพ 320×700 ที่ QA ถ่ายเอง (`evidence/qa-dev2/qa-320x700-*.png`): โครง หัวจอ แท็บ ตาราง ปุ่มใหญ่ล่าง สี ตรงแบบ ต่างเฉพาะข้อมูลผู้เล่น, ปุ่มย้อนที่หัวจอเฉลย (Dev แจ้งแล้ว), ไอคอนกุญแจบนแท็บที่ยังล็อก (ตรงแบบสถานะ 08-0), การ์ดอันดับสีเน้นเมื่ออยู่บนแท่น, 09-finish-2 ตามคำตอบเจ้าของ (มีอันดับรวม ด่านที่ขาดนับ 0)
- 320×700: ข้อความกรณีขาดด่านอ่านครบ ไม่ตัดคำกลางคำ ตารางไม่ล้น

## 4. ข้อห้ามในหน้าแล็บ
- e2e ทั้งสองขนาดตรวจ regex ทุกหน้าแล็บ: ไม่มีชื่อนักเรียน (นาย/นางสาว/ชื่อ-สกุล) ไม่มีนาฬิกา (`\d{1,2}:\d{2}`) ไม่มีข้อความลำดับขั้นตอน ✓ — เวลาที่ใช้แสดงเฉพาะหน้าผล/จบเกมตามแบบ; แถบนับถอยหลังปิดด่าน (07-1) เป็นของแบบ
- เฉลยล็อกจนกว่าครูปิดด่าน (`isAnswerUnlocked`: closedMissions หรือ phase closed) ปุ่มเข้าเฉลยมีเฉพาะหน้ารอหลังปิดด่าน/หน้าจบเกม ✓

## 5. ⚪ Low / ข้อสังเกต (ไม่ขวางการอนุมัติ — ส่ง CTO/เจ้าของพร้อมคำถามเปิด)
1. **ด่าน 3-4 ขีดปิเปตต์ = ค่าที่ผู้เล่นคำนวณ (ตามแบบ SPEC บรรทัด 84)** ถ้าคำนวณผิดมาก (เช่น 100 mL) ภาพขยายเขียน "ปิเปตต์แบบใช้ตวง 10 mL" แต่ขีดอยู่ที่ 100 mL และดูดได้ ~99 mL ลงขวด 100 mL — ผู้เล่นยังจบด่านได้ (ไม่เติมน้ำ หยดถึงขีด) ไม่ใช่ทางตัน แต่ความหมายทางกายภาพแปลก เป็นข้อที่สืบจากแบบ ไม่ใช่งานแก้ของ Dev — เสนอเจ้าของ/UX ตัดสิน (จำกัดช่วงปิเปตต์ไว้ 0-10 mL หรือคงตามแบบ)
2. **หน้าผลด่าน 4 เมื่อเลือกแผนบีกเกอร์**: แถว "เตรียม 100 mL แบ่งใช้ — ยังไม่ได้แบ่ง" เป็นข้อความตายตัวใน `result-logic.ts` บรรทัด 113 ขณะที่ปริมาตรจริง 68.76 mL ในบีกเกอร์ — ผูกกับ Q30 (แผนบีกเกอร์ → ภาชนะใน core, ฉากยังวาดขวด) ให้แก้พร้อมกันเมื่อ Q30 ตัดสิน
3. ข้อความใหม่ที่ทีมเขียน ("ด่าน 4 เป็นไม่เสร็จ", "ค่าว่าง นับเป็น 0", หน้ารอกรณีขอบ Q33) อ่านเข้าใจแต่ยังไม่ผ่านเจ้าของ — ตาม Dev แจ้ง
4. Q19/Q34(ข): เฉลยข้อสอบ/เฉลยด่านอยู่ในบันเดิลฝั่งผู้เล่น (ล็อกด้วยหน้าจอเท่านั้น) — ความเสี่ยงที่รู้อยู่แล้ว ต้องตัดสินก่อนใช้กับนักเรียนจริง (การ์ด Dev 3/Supabase ควรย้ายเฉลยไปฝั่งเซิร์ฟเวอร์หรือยอมรับ)
5. e2e `full-route.mjs` ใช้เวลา ~3-4 นาที/ขนาด เพราะรอนับถอยหลังจริง 30 วินาที 2 ครั้ง — ยอมรับได้ แต่ถ้าจะใช้ซ้ำบ่อยควรมี env ย่นเวลา (ข้อเสนอ ไม่บังคับ)

## 6. สิ่งที่ยังไม่ได้ตรวจ / ข้อจำกัด
- ไม่ได้ทดสอบมือถือจริง, Safari/iOS, หลายเครื่องพร้อมกัน, Supabase (นอกขอบเขตการ์ด)
- ไม่ได้ไล่เทียบภาพทุกสถานะย่อยของด่าน 1-4 (การ์ด 2a-2c เทียบไว้แล้วและ QA สุ่มดู 20 ภาพของ 2d + ภาพ 320 ที่ถ่ายเอง)
- ภาพสุ่มบีกเกอร์ (ด่าน 1/ด่าน 4 แผนบีกเกอร์) เป็น noise ของ core ที่ QA Dev 1 ตรวจแล้ว ไม่ตรวจซ้ำ

## ไฟล์ที่ QA เพิ่ม
- `evidence/qa-dev2/wrong-steps.mjs`, `probe2.mjs` (สคริปต์ Playwright ของ QA; รัน `node evidence/qa-dev2/<ไฟล์>` ขณะ `npm run dev -- -p 3100`), `wrong-steps.log`, `probe2.log`, `fr360.log`, `fr320.log`, `qa-320x700-07-between-2.png`, `qa-320x700-09-finish-2.png`

---

# QA-REPORT — ChemCraft Dev 3 ห้องเกม realtime · จอโปรเจกเตอร์ · หน้าครู · Export Excel (same-card QA ที่ t_eeb9677a)

- ผู้ตรวจ: มะลิ·QA · วันที่ 2026-11-17 · รอบ 1 (lens: artifact + execution, เน้นความปลอดภัย)
- candidate: โค้ด `d4050a2`, HEAD `013627a` (app/ git, local เท่านั้น) · ตรวจในเครื่องเท่านั้น ไม่ใช่สิทธิ์ push/deploy · **QA ไม่ได้แก้โค้ด** (เพิ่มเฉพาะ `evidence/qa-dev3/` + รายงานนี้)
- หลักฐานทั้งหมดอยู่ใน `evidence/qa-dev3/` (log ทุกคำสั่ง, สคริปต์ probe, ภาพหน้าจอที่ถ่ายเอง, ไฟล์ .xlsx ที่ส่งออกจริง)

## ผลตัดสิน: ❌ ยังไม่ผ่าน — ส่งกลับ Dev (1 🟠 High, 1 🟡 Medium) · ส่วนความปลอดภัยฝั่งเซิร์ฟเวอร์/SQL/RLS ไม่พบข้อบกพร่อง

## คำสั่งที่รันเองและผลจริง (HEAD 013627a, Node v26.12.0, PostgreSQL 18 ในเครื่อง 127.0.0.1:54329)
| คำสั่ง | ผล | log |
|---|---|---|
| `npm run lint` | 0 error 0 warning | `lint.log` |
| `npm run typecheck` | ผ่าน | `typecheck.log` |
| `npx vitest run` (ไม่มี TEST_DATABASE_URL) | 698 ผ่าน / 90 ข้าม | `test-nopg.log` |
| `TEST_DATABASE_URL=… npx vitest run` | 29 ไฟล์ **788/788** ผ่าน (รวม pg-store.integration 90 เคส) | `test-pg.log` |
| `npm run build` (ไม่มี ENV ใด ๆ) | ผ่าน; routes `/ /_not-found /api/play /api/teacher/{login,logout,op,session} /projector /teacher /teacher/control /teacher/results` | `build.log` |
| `TEACHER_CODE=<canary> TEACHER_SESSION_SECRET=<canary> npm run build` → `CHECK_TEACHER_CODE=<canary> CHECK_SECRETS=<canary> node scripts/check-client-bundle.mjs` | ผ่าน 66 ไฟล์; grep ตรงๆ ใน `.next/static` + `.next/server` ก็ไม่พบ canary / `cc_teacher` | `build-canary.log`, `client-bundle-canary.log` |
| `npm run load-sim -- --players 100` (mock, seed 1) | **Realtime พีค 53/วินาที**, progress-http+Realtime พีค **82** (เพดาน 100), การเชื่อมต่อสูงสุด **104** (เพดาน 200), Presence **0** → ผ่านทุกเกณฑ์ ตรงกับที่ Dev รายงาน | `load-sim-100.log/.json` |
| `TEACHER_CODE=<canary> npx next start -p 3400` + `node e2e/dev3-session.mjs` (production build, mock, ครู+จอ+ผู้เล่น 3 แท็บ, นับถอยหลังจริง 4 ครั้ง) | **ล้ม 1 ขั้น** (ด่าน 1 "ครูเห็นยังไม่เสร็จ 0" timeout 90 วินาที) ขั้นอื่นผ่านทั้งหมด — ดู 🟠 H1 | `e2e-session.log`, `shots/` |
| `node e2e/dev3-results.mjs` (next dev :3100 ของ Dev ที่ยังรันอยู่, บอท 38 คน + ผู้เล่นพิเศษ 3) | ผ่านทุกขั้น 25/25 (สรุป 3 ด้าน, คำแนะนำครบ 24 รหัส เทียบเอกสารจริง, ตารางรายบุคคล, Export อ่านกลับ, ไม่มีสกรอลล์แนวนอน, guard ครู) | `e2e-results.log`, `shots-results/` |
| `evidence/qa-dev3/probe-http-pg.ts` (ของ QA: ยิงผ่าน `handlePlayerOp/handleTeacherOp` จริง + PgStore + PG ฐานใหม่) | **30/30 PASS** (รายละเอียดข้อ 1) | `probe-http-pg.log` |
| `evidence/qa-dev3/probe-localstorage-race.mjs` (ของ QA: 3 แท็บ Chrome อ่าน-แก้-เขียน localStorage คีย์เดียว 200 รอบ/แท็บ) | เขียนหาย **203 / 202 / 205 จาก 600** (~34%) ทั้ง 3 รอบ — ยืนยันสาเหตุ H1 | `probe-localstorage-race.log` |

## 1. ความปลอดภัย (SQL/RLS, รหัสครู, คะแนน, เลขที่ซ้ำ) — ✅ ไม่พบข้อบกพร่อง
อ่าน `supabase/migrations/0001_chemcraft_init.sql`, `src/server/{http,dispatch,pg-store,teacher-auth,env,validate,broadcast}.ts`, `src/store/teacher-client.ts` แล้วยิงจริง (`probe-http-pg.ts`):
- เรียก `/api/teacher/op` โดยไม่มีคุกกี้ → 401 (createRoom, deleteRoom ห้องยังอยู่), คุกกี้ปลอม HMAC → 401, คุกกี้จริงแต่ `Origin` ต่างโฮสต์ → 403, รหัสผิด → 401 (+ throttle 10 ครั้ง/5 นาที/IP มีเทสต์), ไม่ตั้ง `TEACHER_CODE` → 503 fail-closed
- รหัสครู/secret ไม่อยู่ใน bundle (canary build + grep เอง) และ `src/server/*` ไม่ถูก import จากฝั่ง client (ตรวจด้วย needle `cc_teacher`/`teacher.v1.`)
- **client ปลอมคะแนนไม่ได้**: ส่ง attempt ที่ actions ผิด (ใช้บีกเกอร์แทนปิเปตต์) แต่อ้าง `result accuracy 100 / seed "hacker" / durationSec 1 / status completed` → เซิร์ฟเวอร์เก็บผลจาก `scoreAttempt` เอง (E-BEAKER, P-READ), seed = ของเซิร์ฟเวอร์, duration ≥ จำนวนการกระทำ
- **อ่าน/เขียนของคนอื่นไม่ได้**: token ของ B + เลขที่ของ A → saveAttempt 403, listMyAttempts 403, saveExamDraft 403; `getStandings` คืนเฉพาะ rank/of ของตัวเอง ไม่มีเลขที่/คะแนนคนอื่น; เขียนด่านที่ยังไม่เปิด → ไม่สร้างแถว
- **เลขที่ซ้ำ**: เครื่องที่ 2 → `number-taken`; ครู `unlockNumber` → เครื่องเก่า `validateSession = unlocked` และเขียนต่อได้ 403, เครื่องใหม่เข้าได้ (`resumed`) เห็นครั้งที่ทำเดิมครบ, เครื่องเก่ากลับมาเข้าซ้ำ → `number-taken`
- **RLS**: `set role anon` select ทั้ง 4 ตาราง → permission denied; ไม่มีตารางใน publication `supabase_realtime`; ไม่มีคอลัมน์ชื่อ (เทสต์ Dev ตรวจ) ; `attempts_id_shape` CHECK ผูก id กับ (ห้อง, เลขที่, ด่าน, ครั้งที่) กันเขียนทับ id คนอื่น
- Broadcast = กริ่ง rev เท่านั้น ผู้รับไปอ่านจากเซิร์ฟเวอร์เสมอ (ปลอมกริ่งได้แค่ทำให้อ่านซ้ำ) ; anon key ใช้ subscribe/broadcast ช่องสาธารณะเท่านั้น

## 2. 🟠 High — H1: โหมด mock หลายแท็บ "เขียนทับกัน" ทำให้ครั้งที่ทำ/คำตอบที่ส่งแล้วหายเงียบ ๆ (เกณฑ์ผ่านข้อ "เดินครบคาบ 3 แท็บ มีสคริปต์ Playwright" ยังไม่ผ่านแบบทำซ้ำได้)
- **อาการที่เห็นจริง (รอบนี้)**: `e2e/dev3-session.mjs` ด่าน 1 (3 แท็บเล่นพร้อมกัน `all(play)`) → ครูเห็น "ยังไม่เสร็จ" ไม่ลงเป็น 0 จน timeout; จอโพเดียมด่าน 1 มีแค่เลขที่ 5, 12 (`shots/projector-03-podium.png`); ไฟล์ Export จริง `export-session.xlsx` แถวเลขที่ 21 ด่าน 1 = ค่าว่าง + "ไม่เสร็จ" ทั้งที่แท็บนั้นเล่นจนส่งผลแล้ว (ด่าน 2-4 ที่เล่นทีละแท็บครบทุกคน) — Dev เองก็เจอใน run 2 (คะแนนสอบหาย) และเลี่ยงด้วยการสอบทีละแท็บ (RESULT.md บรรทัด "สันนิษฐาน… ยังไม่ยืนยัน")
- **สาเหตุ (ยืนยันแล้ว)**: `src/store/mock-store.ts` `mutate()` = `readDb()` → แก้ → `writeDb()` ทั้งก้อนในคีย์เดียว `chemcraft:mock:v1`; Chromium ไม่รับประกันว่า localStorage ของแท็บอื่นอัปเดตแบบ synchronous → การอ่าน-แก้-เขียนจากหลายแท็บทับกัน (`probe-localstorage-race.mjs`: 3 แท็บ เขียนหาย ~34% ทุกรอบ) ไม่ใช่ความบังเอิญของเทสต์
- **ผลกระทบ**: โหมด mock = โหมด zero-config ที่ใช้เดโม/ทดลองในเครื่องเดียว เมื่อผู้เล่น ≥ 2 แท็บส่งผลใกล้เวลากัน ผลที่ส่งแล้วหาย ครูปิดด่านไม่ได้ตามจำนวน และ Export ผิดจากที่เล่น · **โหมด Supabase ไม่กระทบ** (PgStore ใช้ธุรกรรม + `for share`/advisory lock ตรวจแล้วในข้อ 1 และ integration test "บันทึกพร้อมกัน 30 คน")
- **ที่ต้องแก้ (ขั้นต่ำ)**: ทำให้การเขียน mock-store ข้ามแท็บไม่ทับกัน เช่น ห่อ `mutate` ด้วย Web Locks API (`navigator.locks.request("chemcraft:mock", …)` แล้วอ่านสดในล็อกก่อนแก้ — `GameStore` เป็น async อยู่แล้ว) หรือแยกคีย์ต่อระเบียน (attempt/exam ต่อคน) ให้แต่ละแท็บเขียนเฉพาะของตัวเอง; เพิ่มเทสต์/probe ที่ 3 แท็บเขียนพร้อมกันแล้วไม่มีระเบียนหาย; **ห้ามแก้ด้วยการทำให้ e2e เล่นทีละแท็บ** (นั่นคือซ่อนบั๊ก) — `dev3-session.mjs` ต้องผ่านครบทุกขั้นโดยด่าน 1 และสอบยังเล่นพร้อมกันได้ และแนบ log รันผ่าน ≥ 2 รอบติด

## 3. 🟡 Medium — M1: README สองไฟล์ยังรายงานตัวเลขงบ realtime "ไม่ผ่าน" ของรอบก่อนปรับ ขัดกับโค้ด/RESULT.md/ผลที่ QA วัดได้
- `supabase/README.md` §"ตัวเลขจริงจาก load-sim" ตาราง + bullet: "2 ห้อง × 50 กดพร้อมกัน … Realtime รวม **106** (เกิน 100 ✗)", "เกณฑ์ … ไม่ผ่านที่ 100 คนทั้งสองแบบ (207 / 110) และไม่ผ่านที่ห้องเดียว 50 คน (103)", "BELL_JITTER_MS … ตอนนี้ 1 วินาที", "validateSession ทุก 3 วินาที … ~65% ของคำขอ HTTP"
- `scripts/load-sim/README.md` §"ผลที่วัดได้จริง" ตารางเดียวกัน (106 ✗ / 207 ✗ / 110 ✗ / 103 ✗) และ "ทางลดที่ยังไม่ได้ทำ … BELL_JITTER_MS จาก 1 → ~3 วินาที"
- ความจริงที่ HEAD: `remote-store.ts` `BELL_JITTER_MS = 3000`, `NEW_ATTEMPT_JITTER_MS = 6000`, `VALIDATE_TTL_MS = 10000`, `BellLimiter` 1 วินาที; `last-run.json` และการรันของ QA = 53 / 82 / 104 / 0 ผ่านทุกเกณฑ์; RESULT.md ก็รายงานค่าใหม่ — การ์ดกำหนดให้ "เขียนการคำนวณงบไว้ใน README" จึงต้องให้ README ตรงกับของที่ส่งจริง (ตารางฉากเหลื่อม 5 วินาที/1 ห้อง 50/1 ห้อง 32 ก็ต้องวัดใหม่หลังปรับ ไม่ใช่คัดค่าเดิม) และระบุว่ายังไม่ได้เทียบกับตัวนับของ Supabase จริง

## 4. สิ่งที่ตรวจแล้วผ่าน (นอกเหนือจากข้อ 1)
- Export .xlsx อ่านกลับจากไฟล์จริง (`export-session.xlsx`): 4 แผ่น `รายบุคคล | ทุกครั้งที่ทำ | ข้อสอบ | สรุปข้อผิดพลาด`; คอลัมน์รายบุคคลตรง docs/SCORING.md ข้อ 7 ทุกคอลัมน์ (ห้องเรียน, เลขที่, สอบก่อน/หลัง, ด่าน 1-4 × {Cognitive/Procedural/ความแม่นยำ ครั้งแรก, ครั้งดีสุด, จำนวนครั้ง, เวลาครั้งแรก, สถานะ}); แผ่นครั้งที่ทำ/ข้อสอบ/สรุปข้อผิดพลาดตรงข้อ 7; ด่านที่ขาด = เซลล์ว่าง (null) ตัวเลขเป็น number; ไม่มีคอลัมน์ชื่อ; ค่าแถว 5/12 ตรงกับที่เล่น (ด่าน 2 ชั่ง 2.338 g → 99.9829%, ด่าน 3 99.975%)
- จอโปรเจกเตอร์: โพเดียมรายด่าน/รวม ≤ 3 ช่อง เฉพาะเลขที่ ไม่มี % ไม่มีชื่อ (e2e assert + ภาพ `shots/projector-03-podium*.png`), 1920×1080 ไม่มีสกรอลล์แนวนอน; เทียบแบบ `design/r2-full/shots/projector/01-lobby-1`, `03-podium-1` และ `teacher/02-control-1`, `03-dashboard-1` โครง/ข้อความ/สีตรง (ต่างเฉพาะข้อมูลจริง)
- หน้าครู: ไม่มีคุกกี้ → `/projector`, `/teacher/control`, `/teacher/results` เด้งให้ใส่รหัส; ปิดด่านมียืนยัน → นับถอยหลังจริง 30.2-30.4 วินาที ไม่มีปุ่มยกเลิก; ปลดล็อกเลขที่ผ่าน UI; ลบห้องมียืนยัน (dev3-teacher/results e2e ของ Dev + เดินเอง)
- build ไม่มี ENV = mock (`/api/teacher/session` → mode mock); `handlePlayerOp` ไม่มี store → 503 ชัดเจน

## 5. ⚪ Low / ข้อสังเกต (ไม่ขวาง — ส่ง CTO/เจ้าของ)
- L1 `sameOrigin()` เชื่อ `x-forwarded-host` ก่อน `host` — บน Vercel แพลตฟอร์มตั้งให้ ยอมรับได้ แต่ถ้าย้ายไป reverse proxy อื่นต้องแน่ใจว่าทับค่าจาก client
- L2 throttle ล็อกอินครู/ค้น PIN และ `BellLimiter` อยู่ในหน่วยความจำต่ออินสแตนซ์ (Dev ระบุแล้ว) — บน serverless หลายอินสแตนซ์ไม่จำกัดร่วมกัน
- L3 `getRoom(roomId)` อ่านสถานะห้อง (PIN, ชื่อห้องเรียน, ขั้น) ได้โดยไม่ต้องยืนยัน ถ้ารู้ uuid — uuid ได้จาก PIN อยู่แล้ว และไม่มีคะแนน/เลขที่ จึงยอมรับได้
- L4 ภาพ `evidence/dev3/teacher-03-dashboard.png` ของ Dev เป็นสถานะว่าง (ผู้เล่นเล่นถูกหมด) — สถานะมีข้อมูลดูได้จาก `evidence/qa-dev3/shots-results/` (dev3-results.mjs) ; "หลุดเน็ต" ในแบบไม่มี (ต้องใช้ Presence — เจ้าของตัดสิน ตาม RESULT.md)
- L5 มี `next-server` ค้าง 2 ตัวจากรอบ Dev (พอร์ต 3100 `next dev`, 3300 `next start`) และฐาน `chemcraft_it_*`/`chemcraft_sim_*`/`chemcraft_qa_*` ใน PG ทดสอบ — ไม่กระทบโค้ด ควรเก็บกวาด
- L6 `xlsx` 0.18.5 มี advisory ฝั่งอ่าน (แอปเขียนอย่างเดียว) — ค้างให้เจ้าของตัดสินตาม RESULT.md

## 6. ยังตรวจไม่ได้เพราะไม่มี Supabase จริง (ต้องตรวจเมื่อมีบัญชี — ตรงกับรายการใน `supabase/README.md`)
- เชื่อม pooler จริง (SSL `no-verify` ค่าเริ่มต้น, advisory lock ผ่าน pooler โหมด transaction), REST broadcast ด้วย anon key บนช่องสาธารณะได้ 202 และ supabase-js ฝั่งผู้เล่นได้รับกริ่งจริง, การนับข้อความของ Supabase เทียบ load-sim, PostgREST ปฏิเสธ anon ทุกตาราง (เคยยืนยันแค่ `set role anon` ใน PG ในเครื่อง), ตารางไม่อยู่ใน publication บนโครงการจริง, `--env supabase` ของ load-sim, cold start/จำนวนการเชื่อมต่อของ pooler, โทรศัพท์จริง/หลายเครื่องจริง

## ไฟล์ที่ QA เพิ่ม (`evidence/qa-dev3/`)
- `probe-http-pg.ts` (รัน `TEST_DATABASE_URL=… TEACHER_CODE=… npx tsx evidence/qa-dev3/probe-http-pg.ts` จาก `app/`), `probe-localstorage-race.mjs` (รัน `BASE_URL=… node …` ขณะมีเซิร์ฟเวอร์), log ทุกคำสั่งข้างต้น, `shots/` (e2e session ของ QA), `shots-results/` (dev3-results), `export-session.xlsx`, `load-sim-100.json`

---

# QA-REPORT — ChemCraft Dev 3 fix 1 / 1b: H1 mock-store หลายแท็บ + M1 README load-sim (same-card QA รอบ 2 ที่ t_1065ee8e; รอบ 1 ที่ t_eeb9677a/c6f72c2)

- ผู้ตรวจ: มะลิ·QA · วันที่ 2026-11-17 · รอบ 2 (lens: artifact อ่าน diff ก่อนอ่านสรุป Dev + execution รันทุกอย่างเอง)
- candidate: โค้ด `5c42fd8`, HEAD `f63a275` (app/ git, local เท่านั้น; ต้นทาง `bc68d40`, `00b9f43` จากการ์ด t_5a9af65a) · ตรวจในเครื่องเท่านั้น ไม่ใช่สิทธิ์ push/deploy · **QA ไม่ได้แก้โค้ด** (เพิ่มเฉพาะ `evidence/qa-dev3-fix1/` + ส่วนนี้)
- หลักฐานทั้งหมดอยู่ใน `evidence/qa-dev3-fix1/` (`run-qa.sh` = ลำดับคำสั่งที่รันจริง, `progress.log` = เวลาและ exit code ทุกขั้น, log ต่อคำสั่ง)

## ผลตัดสิน: ✅ ผ่าน — H1 และ M1 ปิดตามเกณฑ์ใน handoffs/DEV3-FIX1-CARD.md · ไม่มี Critical/High/Medium ค้าง · ไม่แตะฝั่งเซิร์ฟเวอร์ที่ผ่านรอบ 1

## คำสั่งที่รันเองและผลจริง (HEAD f63a275, Node v26.12.0, PostgreSQL 18 ในเครื่อง 127.0.0.1:54329, Chromium headless ของ Playwright)
| คำสั่ง | ผล | log |
|---|---|---|
| `git diff c6f72c2 --stat -- src/server supabase/migrations` | **ว่าง** (ไม่มีไฟล์เซิร์ฟเวอร์/migration เปลี่ยนจากรอบที่ QA ผ่านแล้ว) | — |
| `npm run lint` | 0 problems | `lint.log` |
| `npm run typecheck` | ผ่าน | `typecheck.log` |
| `TEST_DATABASE_URL=… npx vitest run` | 31 ไฟล์ **809/809** ผ่าน | `test-pg.log` |
| `npx vitest run` (ไม่มี PG) | 719 ผ่าน / 90 ข้าม | `test-nopg.log` |
| `npm run build` | ผ่าน (Compiled successfully, 13/13 หน้า) | `build.log` |
| `MODE=locked node e2e/probe-mock-multitab.mjs` (next start :3400, 3 แท็บ × 200 รอบ) | ครั้งที่ทำในฐาน 600/600 · หาย **0 จาก 600** · ร่างข้อสอบถอยหลัง/หาย 0/3 · กุญแจเช่าค้าง=ไม่มี → PASS | `probe-locked.log` |
| `MODE=fallback node e2e/probe-mock-multitab.mjs` (ไม่มี Web Locks → ทางสำรอง) | **0 จาก 600** หาย → PASS | `probe-fallback.log` |
| `node e2e/join-exam.mjs` × 3 รอบติดกัน (next dev :3100) | **18/18 ผ่านทุกขั้น ทั้ง 3 รอบ** (รวมขั้น "รีเฟรช/ปิดแล้วเปิดแท็บใหม่กลางสอบ: กลับที่ข้อเดิม คำตอบอยู่ครบ เวลาไม่เริ่มใหม่") | `join-exam-{1,2,3}.log` |
| `node e2e/dev3-session.mjs` × 2 รอบติดกัน (next start :3400, ครู+จอ+ผู้เล่น 3 แท็บ; รอบ A รันขนานกับ full-route) | **24/24 ผ่านทุกขั้น ทั้ง A และ B** — สอบก่อน/หลังเรียน "ผู้เล่น 3 คนสอบและส่ง" ทำผ่าน `all()` = Promise.all **พร้อมกัน 3 แท็บ** (ตรวจที่ `dev3-session.mjs` บรรทัด 132, 197 ไม่ใช่ทีละแท็บ) ด่าน 1 `all(play)` พร้อมกัน; ครูเห็นยังไม่เสร็จ 0; Export 4 แผ่น | `session-A.log`, `session-B.log` |
| `node e2e/full-route.mjs` (next dev :3100) | 20/20 ผ่านทุกขั้น (เส้นทาง Dev 2 ไม่ถดถอย) | `full-route.log` |
| `node evidence/qa-dev3-fix1/readme-vs-json.mjs` (ของ QA: ดึง verdict/peak จาก `last-run*.json` ทั้ง 6 ไฟล์) | ตรงกับตารางทั้งใน `scripts/load-sim/README.md` และ `supabase/README.md` ทุกช่อง: 2×50 ค่าเริ่มต้น 32(4.16)/52/53/82/104 · ไม่มีตัวจำกัด 40(4.15)/104/106/146/104 · เหลื่อม 5 วิ 23(4.10)/52/53/73/104 · 1×50 18(2.10)/52/53/70/52 · 1×32 12(1.34)/34/35/47/34 · local-pg 26/30/24/Presence 0/HTTP 4,009 (13.54, พีค 69) | `readme-vs-json.log` |
| `grep LOCALPG_PLACEHOLDER` ใน README/RESULT/PROGRESS | ไม่พบ (ส่วน local-pg กรอกจากการรันที่จบครบ 295 วินาที, `last-run-local-pg.json` allPass=true) | — |
| หลังรัน: `lsof -iTCP:3100 -iTCP:3400` | ไม่มี listener; พอร์ต 3210 (พรีวิวของเจ้าของ) ยังอยู่ ไม่ถูกแตะ; พอร์ต 3300 ที่ค้างจากรอบ 1 (L5) ก็ไม่เหลือแล้ว | `progress.log` |

## 1. H1 (High รอบ 1) — ✅ ปิด
- **ที่แก้ (อ่าน diff `00b9f43..5c42fd8` เอง)**: `src/store/mock-store.ts` แยกเป็น 2 ชนิดตามคำตัดสิน CTO — `saveAttempt` / `saveExamDraft` / `submitExam` (ระเบียนเจ้าของเดียว) อ่านด้วย `getRecord` จาก localStorage สด แล้วเขียนผ่าน `putRecord()` **synchronous** ที่คีย์ `attempt:<id>` / `exam:<room:no:phase>` ไม่ผ่านคิวล็อก (เขียนเฉพาะเมื่อค่าต่าง + `announce()`); มี `await ensureMigrated()` เฉพาะเมื่อยังมีก้อน v1 ค้าง (`legacyPending()`) · ระเบียนใช้ร่วม (ห้อง/ผู้เล่น/meta/การกระทำครู) ยังผ่าน `mutate()` + ล็อกข้ามแท็บ (Web Locks + ทางสำรองใน `mock-lock.ts`) · `whenWritesSettled`/`settleReads` ถูกลบจริง (grep ใน src/e2e/scripts = 0)
- ตรวจว่าชนิด 1 ปลอดภัยจริง: ผู้เขียนคีย์ `exam:*` มีแค่ `ExamScreen.tsx` ของผู้เล่นคนนั้น (`submitExam(…, "player"|"timeout")`, `saveExamDraft`) ไม่มีเส้นทางฝั่งครูเขียนคีย์นี้; คีย์ `attempt:<id>` ผูกกับ (ห้อง, เลขที่) ของ session · ยังคงกฎ "ด่านที่ครูปิดแล้วห้ามเขียนทับ" (อ่าน `closedMissions` สดก่อนเขียน) — ช่องแข่งขัน <1 ms ระหว่าง `closeMission` (ล็อก) กับ `saveAttempt` (ไม่ล็อก) เป็นความเสี่ยงที่ CTO ยอมรับแล้วในการ์ด (โหมด mock = สาธิตเครื่องเดียว) บันทึกไว้เป็น Low
- เทสต์ที่ Dev เพิ่ม `mock-store-multitab.test.ts` 3 เคส (read-your-writes โดยไม่ await, ปิดแท็บทันทีแล้วแท็บใหม่เห็นค่า, เขียนเจ้าของเดียวได้ขณะล็อกถูกถือ) อ่านแล้ว assert พฤติกรรมจริง ไม่ใช่ snapshot; รันผ่านใน vitest 809
- `e2e/join-exam.mjs` ข้อ assert เฉลย: **ไม่ได้ลบ** — เปลี่ยนจากตรวจ body ทั้งหน้าเป็น `revealText()` (โคลน body แล้วตัด `#exam-q` และ `[role=radiogroup]` ออก ซึ่งมีอยู่จริงใน `ExamScreen.tsx` บรรทัด 104/107) ยังคง `doesNotMatch /ถูกต้อง|ผิด|เฉลย:/` และเพิ่มการนับ `.opt.correct/.wrong/[data-correct]…` ต้องเป็น 0 → ตรงโจทย์ข้อ 2 ของการ์ด
- ผลวัดเอง: probe 0/600 ทั้ง locked และ fallback; join-exam 3/3; dev3-session 2/2 โดยสอบพร้อมกัน 3 แท็บ (เกณฑ์ "ห้ามแก้ให้เล่นทีละแท็บ" ผ่าน)

## 2. M1 (Medium รอบ 1) — ✅ ปิด
- README ทั้ง `scripts/load-sim/README.md` และ `supabase/README.md` ตรง `last-run*.json` ที่รันใหม่ทุกช่อง (ตารางข้างบน) ทั้งสองไฟล์ระบุชัดว่า "ยังไม่ได้เทียบกับตัวนับของ Supabase จริง" และฉาก 2 ห้องไม่มีตัวจำกัดร่วมรายงานเป็น ✗ ตรงกับ `allPass=false` ไม่ซ่อน
- ส่วน `--env local-pg` ไม่มี placeholder ค้าง ตัวเลขตรง json (30/26/24/0, HTTP 4,009) และเขียนขอบเขตถูกต้องว่าเป็นการยืนยันเส้นทาง SQL ครบคาบ ไม่ใช่งบ 100 คน
- `RESULT.md` บรรทัดเก่าที่ว่า "สอบทีละแท็บ" ถูกแก้แล้ว (บรรทัด 178) + ส่วน "Dev 3 fix 1" ใหม่ (บรรทัด 183-) · `PROGRESS.md` มีส่วนปิดงาน fix 1/1b

## 3. ⚪ Low / ข้อสังเกต (ไม่ขวาง — ส่ง CTO)
- L1 ช่องแข่งขัน <1 ms `closeMission` (ล็อก) vs `saveAttempt` (ไม่ล็อก) ในโหมด mock = last write wins — CTO ยอมรับแล้วตามการ์ด; โหมด Supabase ไม่กระทบ (PgStore ใช้ธุรกรรม ตรวจรอบ 1)
- L2 join-exam e2e รันกับ `next dev` (:3100) ตามที่ Dev รัน ไม่ใช่ production build (dev3-session รันกับ `next start` แล้ว) — ยอมรับได้ โค้ดที่ต่างคือ mock-store ฝั่ง client เหมือนกันทั้งสองโหมด
- L3 `evidence/dev3-fix1/` มี log ของความพยายามก่อนหน้า (attempt0/1, probe-control-*) ปนกับรอบสุดท้าย — มี `run-final4.sh`/`.progress` ชี้ชุดสุดท้ายไว้แล้ว ไม่ต้องแก้

## ไฟล์ที่ QA เพิ่ม (`evidence/qa-dev3-fix1/`)
- `run-qa.sh` (ลำดับคำสั่งทั้งหมด), `progress.log`, `readme-vs-json.mjs/.log`, log ของ lint/typecheck/test-pg/test-nopg/build/probe-locked/probe-fallback/join-exam-1..3/session-A/B/full-route/server-3100/server-3400

---

# QA — Dev 4: Molecular X-Ray (ส่วนที่ตัดออกได้) (การ์ด t_278963cf, รอบ 1, lens: artifact + execution)

ผู้ตรวจ: มะลิ·QA · ตรวจในเครื่องเท่านั้น ไม่ใช่สิทธิ์ push/deploy · **ไม่ได้แก้โค้ด** (เพิ่มเฉพาะ `evidence/qa-dev4/`) · candidate: โค้ด `b20008e` / HEAD `3a926f1`

## ผลตัดสิน: ✅ ผ่าน — ครบเกณฑ์การ์ดทุกข้อ ไม่มี Critical/High/Medium

## อ่าน diff เอง (`git diff acda93c 3a926f1`) ก่อนอ่านสรุปของ Dev
- ธงเดียว `NEXT_PUBLIC_FEATURE_XRAY` (`src/content/feature-flags.ts` + `env` ใน `next.config.ts`) ค่าเริ่มต้นปิด; เงื่อนไขซ้ำใน `xray-entry.tsx` เพื่อให้ Turbopack ตัด `import()` — เหตุผลสมเหตุผลและพิสูจน์ด้วย bundle scan (ข้างล่าง)
- จุดเปิด 4 จุดตาม SPEC ข้อ 5: `ResultScreen` (ด่าน 3-4 ใต้คำใบ้ เหนือข้อความล็อกเฉลย) และ `AnswerContent` ผ่าน prop `xray` (ด่าน 3 ใน "ทำไมความเข้มข้นลดลง", ด่าน 4 ท้าย "วิธีเตรียม") · ด่าน 1-2 ไม่มี · ไม่เปิดระหว่างทำแล็บ
- `xray-logic.ts` อ่านอย่างเดียว: `runLab(mission, actions, seed)` ของครั้งที่จบล่าสุด → `soluteMol`, `facts.transferredMl`, `finalVolumeMl`; จุด = round(โมล ÷ โมลต่อจุด) ไม่ใช่ค่าตายตัว; ไม่เรียก `saveAttempt`/`recordAction`; ไม่แตะ `src/server`/`supabase` (`git diff acda93c --stat -- src/server supabase` ว่าง)
- `XrayScreen` เป็น dialog (`role=dialog aria-modal`) portal ไป `#phone`, inert หน้าข้างล่าง, Esc/✕ ปิด, คืนโฟกัสปุ่มเปิด; ภาพเป็น HTML/CSS (`.xr-*`) ไม่มีไลบรารี; `@media (prefers-reduced-motion: reduce){.xr-dot{animation:none}}` (`student.css` บรรทัด 366)
- `xray.test.ts` 28 ข้อ assert พฤติกรรม (โมล/จุด/ปริมาตรจาก lab, 5 สถานะ, แบ่งใช้, ธง, read-only/คะแนนไม่เปลี่ยน, ตำแหน่งจุดตรงแบบ) ไม่ใช่ snapshot
- `e2e/dev4-xray.mjs` คำนวณโมล/จุดฝั่งสคริปต์เอง (`pip × STOCK / 1000`, `round(mol / PER_DOT)`) จากค่าปิเปตต์ที่หน้าผลแสดง ไม่ใช้โค้ดแอป → ตรวจ "ตัวเลขตรงสถานะแล็บ" ได้จริง 2 กรณีต่อด่าน

## คำสั่งที่รันเองและผลจริง (HEAD 3a926f1 · `bash evidence/qa-dev4/run-qa.sh` · log ใน `evidence/qa-dev4/logs/`)
| คำสั่ง | ผล | log |
|---|---|---|
| `npm run lint` | 0 problems | `lint.log` |
| `npx tsc --noEmit` | ผ่าน | `typecheck.log` |
| `npx vitest run` (ไม่มี PG) | **747 ผ่าน / 90 ข้าม** (31 ไฟล์) — เทสต์เดิมทั้งหมดยังผ่าน | `vitest.log` |
| `NEXT_PUBLIC_FEATURE_XRAY=1 npm run build` → `node scripts/check-xray-bundle.mjs on` | build ผ่าน · พบ marker ครบ 4 ตัว (ปุ่ม 1 chunk `2irt5qj2abs7d.js`, หน้าต่าง 1 chunk `081jmxf5f1mrw.js` แยกกัน) | `build-on.log`, `bundle-on.log` |
| `npm run build` (ธงปิด) → `check-xray-bundle.mjs off` | build ผ่าน · marker ทั้ง 4 พบใน **0 จาก 31 ไฟล์** ของ `.next/static` → ธงปิด = ไม่มีโค้ด X-Ray ใน build | `build-off.log`, `bundle-off.log` |
| `e2e/dev4-xray.mjs on` 360×800 (next dev :3600 ธงเปิด) | **12/12 ผ่าน** — ด่าน 3: 10 mL → 16 จุด = 0.0040 mol (0.40/0.10/0.040 ที่ 10/40/100 mL), 11.4 mL → 18 จุด · ด่าน 4: 6 mL → 12 จุด = 3×10⁻⁴ mol 0.0030, แบ่งใช้ 75 mL 9/3 จุด (วัดตำแหน่งจริงใต้/เหนือเส้นประ, เส้นที่ 0.75), 4.7 mL → 9 จุด (แบ่งใช้ 7/2) · จุดเปิดครบ 4 จุด ด่าน 1-2 ไม่มี · โค้ดหน้าต่างโหลดหลังกดเท่านั้น · Esc/✕/โฟกัสกลับ/inert · reduced-motion → animation none · attempts ก่อน/หลังเปิดเท่ากัน (JSON เท่ากัน) · การกระทำมีเฉพาะชนิดของแล็บ · ไม่ล้นข้าง/เป้าแตะ ≥ 44 | `e2e-on-360x800.log` |
| `e2e/dev4-xray.mjs on` 320×700 | **12/12 ผ่าน** ไม่ล้นด้านข้าง (ภาพ `evidence/qa-dev4/320x700/`) | `e2e-on-320x700.log` |
| `e2e/dev4-xray.mjs off` 360×800 และ 320×700 (next dev :3610 ไม่ตั้งธง) | ผ่านทุกขั้น — ไม่มี `[data-optional=xray]`/ข้อความ X-Ray ที่ผลและเฉลยด่าน 3-4 · สคริปต์ที่เบราว์เซอร์โหลดไม่มี marker `data-xray-screen` · เฉลยยังมีเนื้อหา M1V1 เดิม | `e2e-off-*.log` |
| `e2e/full-route.mjs` 360×800 และ 320×700 (ธงปิด) | **ผ่านทุกขั้น 20/20** — เส้นทางเต็ม Dev 2 ไม่ถดถอย | `full-route-off-*.log` |
| (เพิ่มเอง) `e2e/full-route.mjs` 360×800 **ธงเปิด** (:3620) | 19/20 — ขั้นเดียวที่ล้มคือ assert ของ Dev 2 ที่บอกว่า "ไม่มีปุ่ม X-Ray (flag ปิด)" ซึ่งเป็นผลที่คาดไว้เมื่อเปิดธง; ขั้นอื่นทั้งหมด (สอบ/4 ด่าน/เข้าสาย/ปิดด่าน/จบเกม/เฉลย) ยังผ่าน → ปุ่ม X-Ray ไม่รบกวนเส้นทางเดิม | `full-route-ON-360x800.log` |
| ภาพเทียบแบบ `evidence/dev4/compare/10-xray-1..5.png` (ดูเองทั้ง 5 ภาพ) | ตรงแบบทั้ง 5 สถานะ: ข้อความ ตัวเลข จำนวนจุด ตำแหน่งจุด ขนาดกล่องโตตามปริมาตร เส้นแบ่ง 75 mL กล่องสถิติ ป้ายปุ่ม · ความต่างที่ยอมรับได้: แท็บด่านที่ยังไม่จบเป็นปุ่มปิดสีเทา + บรรทัด "ด่าน 4 จะดูได้หลังทำด่านนั้นจบ" (แบบวาดเป็นลิงก์เพราะมีข้อมูลทั้งสองด่าน) | — |
| หลังรัน `lsof` พอร์ต 3600/3610/3620 | ปิดหมด | — |

## เกณฑ์ผ่านของการ์ด → หลักฐาน
- lint/typecheck/test/build ผ่าน เทสต์เดิมผ่าน → ตารางแถว 1-5
- ธงเปิด: ครบ 5 สถานะตรงแบบ + ตัวเลขโมล/ปริมาตรตรงสถานะแล็บ (2 กรณี/ด่าน) → e2e on 12/12 ทั้งสองขนาด + ภาพเทียบ 5 ภาพ
- ธงปิด: ไม่มีปุ่ม ไม่มีโค้ด X-Ray ถูกเรียก, เส้นทางเต็ม Dev 2 ผ่าน → bundle-off 0 ไฟล์, e2e off, full-route 20/20
- 320×700 ไม่ล้นข้าง → `layoutProblems` ว่างทุกขั้น + ภาพ 320x700
- ภาพจริงเทียบแบบ 5 ภาพที่ `evidence/dev4/` → มี (compare + raw + 320x700)
- ไม่กระทบคะแนน/ไม่บันทึกการกระทำ → e2e เทียบ attempts JSON ก่อน/หลัง + vitest "อ่านอย่างเดียว"

## ⚪ Low / ข้อสังเกต (ไม่ขวาง — ส่ง CTO)
- L1 e2e รันบน `next dev` (ต้องใช้หน้า `/dev` ซึ่งไม่มีใน production) เหมือนรอบก่อน ๆ; production build ยืนยันด้วย build+bundle scan ทั้งสองธงเท่านั้น ไม่ได้เล่น Playwright บน `next start` ธงเปิด
- L2 `e2e/full-route.mjs` ฝัง assert "ไม่มี X-Ray" ไว้ตายตัว (สัญญาของ Dev 2) — ถ้าวันหน้าจะเปิดธงเป็นค่าเริ่มต้น ต้องให้สคริปต์รับโหมดธง ไม่ใช่งานรอบนี้
- L3 เมื่อธงเปิด ปุ่ม X-Ray เป็น lazy chunk ขึ้นช้ากว่าหน้าผลไม่กี่ ms (ไม่มีช่องว่างสำรองที่) — Dev แจ้งไว้แล้ว ไม่เห็นกระพริบในภาพ ยอมรับได้
- L4 ไม่ได้รันชุด PostgreSQL รอบนี้ — ยืนยันแล้วว่า diff ไม่แตะ `src/server`/`supabase`

## ไฟล์ที่ QA เพิ่ม (`evidence/qa-dev4/`)
- `run-qa.sh`, `run-qa.out`, `logs/` (lint/typecheck/vitest/build-on/off/bundle-on/off/e2e-on/off ×2 ขนาด/full-route-off ×2/full-route-ON/server-*), ภาพ `raw/` (360×800) และ `320x700/`

---

# QA — Dev 5: ครูปิดด่าน แถบเล็กแทนหน้านับถอยหลังเต็มจอ (การ์ด t_6b286e65, รอบ 1, lens: artifact + execution)

ผู้ตรวจ: มะลิ·QA · ตรวจในเครื่องเท่านั้น ไม่ใช่สิทธิ์ push/deploy · **ไม่ได้แก้โค้ด** (เพิ่มเฉพาะ `evidence/qa-dev5/` + ส่วนนี้) · candidate: โค้ด `6bba5af` / HEAD `07b4add` (ฐาน `8c209a6`) · UX ถูกข้ามตามเหตุผล CTO ในการ์ด (เจ้าของสั่งเองพร้อมภาพ ใช้ `ClosingBanner` เดิม)

## ผลตัดสิน: ✅ ผ่าน — ครบเกณฑ์การ์ดทุกข้อ ไม่มี Critical/High/Medium · ข้อสังเกตของ Dev (หัวจอหน้าหยดปรับ 320×700) วินิจฉัยแล้วว่าไม่ใช่ข้อบกพร่องของแถบ (ดู L1)

## อ่าน diff เอง (`git diff 8c209a6 6bba5af`, 20 ไฟล์ +665/−228) ก่อนอ่านสรุปของ Dev
- `Router` (StudentApp.tsx) คืน `<ClosingFrame closing={activeClosing(room)}>` เสมอ ครอบ `NetBar` + หน้าทุกหน้า; แถบเป็น child ที่ `null ↔ <ClosingBanner>` ตำแหน่งเดิม ส่วน `#stu-body` อยู่ตำแหน่งถัดไปคงที่ → หน้าข้างล่างไม่ถูก mount ใหม่ (ยืนยันด้วย marker `__dev5`/`__qa` บน node ใน e2e และ probe ของฉัน)
- `activeClosing()` (closing-logic.ts) คืนแถบเฉพาะ `closing.mission === missionOfPhase(phase)` และด่านยังไม่อยู่ใน `closedMissions`; ขั้น lobby/pretest/posttest/closed → null (เทสต์ 6 ข้อใน `closing-logic.test.ts` assert พฤติกรรมจริง)
- ลบจริง ไม่ทิ้งโค้ดตาย: `backToLab`/`onBackToLab`/`between-back`/`between-count`/`kind:"countdown"`/`keptLine`/prop `banner` ของ Builder, LabBench (4 view), PipetteView, PlanView, Mission1/LabMissionScreen · CSS `.cd .n/.u` ของผู้เล่น (grep ใน src/e2e = 0; `.cd` ที่เหลือเป็นของหน้าครู `control.css` ไม่เกี่ยว) · `openAttempt` ยังมีผู้ใช้ (`use-attempts.ts`) ไม่ใช่โค้ดตาย
- `ResultScreen.canRepeat` ใช้ `activeClosing(room) === null && !closed` = ความหมายเดิม (ระหว่างนับไม่มีปุ่มทำซ้ำ)
- แถบ: `role=status aria-live=polite aria-atomic` + `span.sr` (class มีจริง student.css:41) ประกาศเป็นช่วง 30/20/10/5/0 (`closingAnnounceSec`) ตัวเลขบนจอ `aria-hidden` ไม่มี element โฟกัสได้ในแถบ → ไม่แย่งโฟกัส · ความสูงคงที่ (tabular-nums, ข้อความคงที่)
- X-Ray portal ย้ายไป `#stu-body` (fallback `#phone`) → หน้าต่างทับเปิดใต้แถบ; `ConfirmSheet` อยู่ใน `.screen` ใต้แถบอยู่แล้ว
- e2e: `full-route.mjs` ไม่ได้ลบการตรวจทิ้ง — เปลี่ยนจาก between countdown/`between-back` เป็น "อยู่หน้า Builder เดิม + แถบ + ไม่มี between/ปุ่มเดิม + รีเฟรชแล้วเวลาต่อเนื่อง" และขั้น "หมดเวลา → ไม่เสร็จ (07-4)" คงเดิม; `dev3-session.mjs` เพิ่มตรวจแถบที่แท็บผู้เล่นระหว่างครูจริงนับ + waiting-next หลังหมดเวลา
- ไม่แตะ `src/server`, `supabase`, หน้าครู/จอโปรเจกเตอร์, `design/ docs/ handoffs/` (diffstat); ไม่ push (branch local เท่านั้น)

## คำสั่งที่รันเองและผลจริง (HEAD 07b4add, next dev :3100 โหมด mock `TEACHER_CODE=chem-demo-2026`; :3500 ธง X-Ray · log ใน `evidence/qa-dev5/logs/`)
| คำสั่ง | ผล | log |
|---|---|---|
| `npx eslint .` | 0 problems | `lint.log` |
| `npx tsc --noEmit` | ผ่าน | `tsc.log` |
| `npx vitest run` (ไม่มี PG) | **750 ผ่าน / 90 ข้าม** (32 ไฟล์) | `vitest.log` |
| `npm run build` | ผ่าน | `build.log` |
| `node e2e/dev5-closing-bar.mjs 360 800` / `320 700` (ธงปิด) | ผ่านทุกขั้น 11/11 ทั้งสองขนาด (13 หน้า/สถานะ รวมด่าน 1 เลือก/เหตุผล/ปิเปตต์/ผล, ด่าน 2 Builder/โต๊ะ/ชั่ง, ด่าน 3 ปิเปตต์/หยด/ยืนยัน/ผล, ด่าน 4 แผน/Builder, เข้าสาย; นับจริง 30 วิ A ส่งทัน=นับ, B ไม่ส่ง=ไม่เสร็จ; แถบสูงคงที่ตลอด 30 วิ) | `dev5-closing-bar-{360x800,320x700}.log` |
| `BASE_URL=:3500 node e2e/dev5-closing-bar.mjs 320 700` (`NEXT_PUBLIC_FEATURE_XRAY=1`) | ผ่าน 11/11 รวมแถว 'ด่าน 3 Molecular X-Ray' (หน้าต่างเปิดใต้แถบ Esc ปิดได้) | `dev5-closing-bar-xray-on-320x700.log` |
| `node e2e/full-route.mjs 320 700` | 19/19 ผ่านทุกขั้น | `full-route-320x700.log` |
| `node e2e/dev3-session.mjs` (ครูจริง + จอ + ผู้เล่น 3) | ผ่านทุกขั้น (แถบที่แท็บผู้เล่นระหว่างครูนับจริง, waiting-next หลังหมดเวลา, Export 4 แผ่น, ไม่มี pageerror) | `dev3-session.log` |
| **ของ QA** `node evidence/qa-dev5/qa-probe.mjs 320 700` — ผู้เล่น 6 คน **6 หน้าต่างกัน** ของด่าน 3 (Builder, โต๊ะแล็บ, ปิเปตต์, หยดปรับ, หน้าผล, หน้าต่างยืนยันเปิดค้าง) ครูกดปิดด่านจริง (`dev-close`, นับ 30 วิจริง) | ผ่าน 4/4: ทุกคน node เดิม · ไม่มี between · dialog ไม่เพิ่ม (ยืนยันยังเปิดอยู่) · แถบ top 0 สูง 48 ไม่ล้น · หัวจอ `header.a-top` top = 48 ทุกหน้า (ไม่ถูกบัง) · ไม่มี element ถูกเลื่อน · โฟกัสเดิม · ปุ่มที่กดโดนก่อน (7/17/9/7/0/2 ปุ่ม) ยังกดโดนตัวเองทุกปุ่ม หลุดจอ 0 · หยดปรับ+ยืนยัน ส่งผลทันโดยไม่กดปุ่มใดก่อน → `completed` acc 99.975 · Builder/โต๊ะ/ปิเปตต์ → `incomplete` หน้า "ไม่เสร็จ" · หน้าผล → รอด่านถัดไป · แถบหายหลังปิด | `qa-probe-320x700.log`, ภาพ `qa-closing-{31..36}-*-320x700.png`, `qa-after-*.png` |
| **ของ QA** `node evidence/qa-dev5/qa-drip-scroll.mjs 320 700` (วินิจฉัยข้อสังเกต Dev) | หน้าหยดปรับก่อนแถบ `.screen` scrollTop 0 (scrollH 700 = clientH 700) → หลังแถบ scrollTop **0** headerTop **48** (scrollH 672 / clientH 652) ทั้งจากสถานะเดิมและหลัง reset — แถบไม่เลื่อนเนื้อหา | `qa-drip-scroll-320x700.log` |
| ดูภาพ `evidence/dev5/closing-*-{360x800,320x700}.png` (8 ภาพ ถ่าย 10:35-10:37 หลัง `6bba5af` 10:34, `logs/code-commit.txt`=6bba5af) + ภาพของฉัน | แถบอ่านได้ครบที่ 320 ข้อความ 2 บรรทัดไม่ล้น ตัวเลข+“วินาที” อยู่ในแถบ; Builder 320 ปุ่ม "ไปขั้นที่ 2" ยังเห็นเต็ม; หน้าต่างยืนยัน scrim อยู่ใต้แถบ | — |
| หลังรัน: `lsof :3100 :3500` | ไม่มี listener; พอร์ต 3210 (พรีวิวเจ้าของ) ไม่ถูกแตะ | — |

## เทียบเกณฑ์ผ่านของการ์ด
- ✅ ระหว่างนับ ผู้เล่นอยู่หน้าเดิม ทำต่อได้ทันทีโดยไม่กดปุ่มใด (probe: หยดปรับกด "ส่งผล" ได้ทันที; e2e: ด่าน 1 แตะปิเปตต์ทันที, โต๊ะแล็บแตะตาชั่งทันที) · ส่งทันก่อนหมดเวลาแล้วถูกนับ (DB `completed` acc 99.975) · ไม่ทัน → `incomplete` + หน้า "ไม่เสร็จ"
- ✅ ใช้กับทุกหน้าในรายการ: Builder, แผนด่าน 4, โต๊ะแล็บ, ชั่ง, ปิเปตต์, หยดปรับ, ด่าน 1 (เลือก/เหตุผล/อ่านท้องน้ำ), หน้าผล, หน้าต่างยืนยัน, X-Ray (ธงเปิด), เข้าสาย/ยังไม่เริ่ม
- ✅ แถบไม่ทำเนื้อหากระโดด (สูง 48 คงที่ตลอด 30 วิ; ดันลง 48 px ครั้งเดียวตอนโผล่) ไม่บังปุ่ม (elementFromPoint ทุกปุ่ม 2 ชุดอิสระ) ที่ 320 ไม่ล้น
- ✅ aria-live polite ไม่แย่งโฟกัส (DOM ตรวจแล้ว; **ไม่ได้ฟังด้วยโปรแกรมอ่านจอจริง** — Dev ระบุเช่นกัน)
- ✅ หลัง 30 วิ พฤติกรรมเดิม (ไม่เสร็จ / รอด่านถัดไป) ทั้ง e2e 3 ชุดและ probe
- ✅ ลบโค้ดเต็มจอ/backToLab หมด · ✅ e2e ปรับโดยมีสิ่งทดแทน · ✅ lint/tsc/vitest/build · ✅ ภาพ 4 หน้า × 2 ขนาด ถ่ายหลัง commit สุดท้าย · ✅ RESULT.md ส่วน Dev 5 (บรรทัด 258-) + PROGRESS.md (156-) commit `07b4add`

## ⚪ Low / ข้อสังเกต (ไม่ขวาง — ส่ง CTO)
- **L1 ข้อสังเกตของ Dev "หยดปรับ 320×700 หัวจอเลื่อนขึ้นใต้แถบ ~15px"**: ไม่ใช่ผลของแถบ — ในสคริปต์ของ Dev ด่าน 3 นับถอยหลังต่อเนื่องจากหน้าปิเปตต์โดยไม่ล้าง ทำให้ `.screen` ของหน้าแล็บสูงเกินพื้นที่ 20 px (672/652) ตั้งแต่ก่อนถึงหน้าหยด แล้วการคลิกของ Playwright (scrollIntoViewIfNeeded บนปุ่มล่างสุดของแผ่น/น้ำ) เลื่อน `.screen` ไว้ ~15 px ก่อนถ่ายภาพ; ภาพจึงเป็นหน้าแล็บที่ถูกเลื่อนปกติใต้แถบ (แถบไม่ได้ทับหัวจอ) ผู้เล่นจริงที่ไม่ได้เลื่อนเห็นหัวจอครบ (probe ของฉัน headerTop 48, scrollTop 0) · ผลข้างเคียงเดียวคือที่ 320×700 หน้าหยดปรับเลื่อนได้ 20 px เมื่อมีแถบ — ยอมรับได้
- L2 Builder 360×800 ปุ่ม 1 ปุ่มถูกดันลงต่ำกว่าจอ (เลื่อนถึง, ไม่ถูกบัง) ตามที่ Dev รายงาน — เป็นผลจำเป็นของแถบสูง 48 px; ที่ 320×700 ไม่มีปุ่มหลุดในทั้ง 6 หน้าของ probe
- L3 แถบไม่ถูกทำมืดโดย scrim ของหน้าต่างยืนยัน/X-Ray (อยู่คนละชั้น) — ตั้งใจให้เห็นวินาทีตลอด ตรงเจตนาเจ้าของ
- L4 ไม่ได้รัน vitest กับ PostgreSQL / Supabase จริง (ฝั่งเซิร์ฟเวอร์ไม่ถูกแก้ diffstat ยืนยัน) — เหมือนรอบ Dev 4

## ไฟล์ที่ QA เพิ่ม (`evidence/qa-dev5/`)
- `qa-probe.mjs` (6 ผู้เล่น 6 หน้า ครูปิดจริง), `qa-drip-scroll.mjs` (วินิจฉัย L1), ภาพ `qa-closing-*`, `qa-after-*`, `closing-*` (จาก dev5-closing-bar ของรอบ QA), `logs/*`

# QA — Dev 6: ปุ่ม "กลับไปหน้าแรก" ที่หน้าจบเกม + หน้าต่างยืนยัน (การ์ด t_2a97d27d, รอบ 1, lens: artifact + execution)

ผู้ตรวจ: มะลิ·QA · ตรวจในเครื่องเท่านั้น ไม่ใช่สิทธิ์ push/deploy · **ไม่ได้แก้โค้ด** (เพิ่มเฉพาะ `evidence/qa-dev6/` + ส่วนนี้) · candidate: โค้ด `12af533` / HEAD `018d29c` (ฐาน `08ba7ad`) · UX ถูกข้ามตามเหตุผล CTO ในการ์ด (เจ้าของสั่งเองและตอบรายละเอียด ใช้ `ConfirmSheet` เดิม)

## ผลตัดสิน: ✅ ผ่าน — ครบเกณฑ์การ์ดทุกข้อ ไม่มี Critical/High/Medium · มี Low 2 ข้อ + เรื่องให้เจ้าของตัดสิน 1 ข้อ (ชื่อหัวหน้าต่างที่ Dev ตั้งเอง)

## อ่าน diff เอง (`git diff 08ba7ad 12af533`, 7 ไฟล์ src + e2e ใหม่) ก่อนอ่านสรุปของ Dev
- `FinishScreen.tsx`: ปุ่มหลัก `finish-answers` (`act primary`) คงเดิม; ปุ่มรอง `finish-leave` (`act wide`, `MID_BTN_STYLE`) อยู่ถัดลงมาใน grid เดียวกัน · state `leaving` อยู่ในหน้านี้หน้าเดียว · เปิดแล้ว `.col` เป็น `inert` (React 19 รองรับ prop boolean) และ `useOverlayLock(rootRef, leaving, true)` เลื่อนขึ้นบน/คืนตำแหน่งตอนปิด · `onGo={leave}` = `clearSession()` + `onLeave()` ของ context เดิม (ทางเดียวกับห้องถูกลบ/ครูปลดล็อก) → **ไม่มี method ใหม่ใน GameStore** จึงไม่มีเรื่อง mock/Supabase แยกฝั่ง
- `clearSession()` (`store/client-session.ts:58`) ล้างเฉพาะ `rec.session` และ `rec.flags` ของ `chemcraft:device:<name>` — `token` คงอยู่ (การจองเลขที่ไม่ถูกปลด) · `flags` มีแค่ `late:<room>:<number>` (ธงรับทราบเข้าสาย) ล้างได้ไม่กระทบข้อมูลคะแนน · ไม่แตะที่เก็บ mock/PG
- `ConfirmSheet` (`lab/parts.tsx`): prop ใหม่ทั้งหมดมีค่าเริ่มต้นเท่าของเดิม (`label="ยืนยันส่งผล"`, `testId="confirm-sheet"`, `goTestId="confirm-go"`, `modal=false`) → หน้าต่างยืนยันส่งผลของแล็บไม่เปลี่ยน (vitest assert + dev5-closing-bar ผ่าน) · `useModalDialog` (`modal-dialog.ts` ใหม่): โฟกัสแรกที่ `[data-autofocus]` = "อยู่ต่อ", Tab/Shift+Tab วนรอบด้วย `nextTabTarget`, Esc (capture) → `onStay`, cleanup คืนโฟกัสให้ `returnFocusTo` (ปุ่มเปิด) — cleanup ของ `useEffect` รันหลัง DOM ถอด `inert` แล้ว จึงคืนโฟกัสได้ (ยืนยันจริงใน e2e + probe)
- `StudentApp.onLeave` ตัด `?pin=` ด้วย `urlWithoutPin` (`history.replaceState`) ก่อนกลับหน้า join — ใช้ร่วมกับทางออกเดิม (ห้องถูกลบ/ปลดล็อก) ซึ่งเป็นผลข้างเคียงที่สมเหตุผล (ลิงก์ QR ไม่เติม PIN ห้องเก่าเอง)
- ข้อความ `LEAVE_ROOM.detail`/ปุ่ม ตรงคำสั่งเจ้าของตามตัวอักษร (vitest `leave-room.test.ts` เทียบ string ตรง) · `title` "ออกจากห้องเกมนี้ใช่ไหม" Dev ตั้งเอง (เจ้าของไม่ได้ให้) — ดู ⚪ ข้อ O1
- ปุ่มมีเฉพาะหน้าจบเกม: vitest สแกน src ว่า `finish-leave`/`LEAVE_ROOM`/`modal` ใช้ที่ FinishScreen ที่เดียว + e2e/probe ตรวจหน้าจริง (รอครู, สอบ, ผลด่าน 1, เฉลย, between/Builder ด่าน 2, ผู้เล่นที่ไม่เล่น)
- diffstat: ไม่แตะ `src/server`, `supabase`, หน้าครู/จอโปรเจกเตอร์, SQL, `design/ docs/ handoffs/` · ไม่ push · พอร์ต 3210 ไม่ถูกแตะ

## คำสั่งที่รันเองและผลจริง (HEAD 018d29c, next dev :3100 โหมด mock `TEACHER_CODE=chem-demo-2026` · log ใน `evidence/qa-dev6/logs/`)
| คำสั่ง | ผล | log |
|---|---|---|
| `npx eslint .` | 0 errors / 1 warning เดิม (`evidence/qa-dev5/qa-probe.mjs` ไม่ใช่ของ Dev 6) exit 0 | `lint.log` |
| `npx tsc --noEmit` | exit 0 | `tsc.log` |
| `npx vitest run` (ไม่มี PG) | **760 ผ่าน / 90 ข้าม** (33 ไฟล์ + 1 ข้าม) รวม `leave-room.test.ts` 10 ข้อ | `vitest.log` |
| `npm run build` | exit 0 (check:client-bundle ผ่าน) | — (รันแล้ว ผลใน terminal) |
| `node e2e/dev6-leave.mjs 320 700` (ของ Dev, ถ่ายภาพใหม่ลง `evidence/qa-dev6/`) | **ผ่านทุกขั้น 15/15** — หน้าจบเกมสูง 835/700 เลื่อน 135 px คืนตำแหน่งจริง · หน้าต่างสูง 190 px ไม่ล้น · อยู่ต่อ/Esc ไม่เปลี่ยนอะไร โฟกัสกลับปุ่ม · ยืนยัน → PIN, session null token เดิม, ที่เก็บเหมือนเดิมทุกไบต์, รีเฟรชยังอยู่ PIN · Export .xlsx จริง: เลขที่ 14 ยังอยู่ (8 ช่องคะแนนด่าน 1, 4 แถวครั้งที่ทำ) · ?pin= ถูกตัด | `e2e-dev6-leave-320x700.log` |
| `node e2e/full-route.mjs 360 800` | 19/19 ผ่านทุกขั้น (ถดถอยทั้งเส้นทาง รวมหน้าจบเกม 2 แบบ + เฉลย) | `e2e-full-route-360x800.log` |
| `node e2e/dev5-closing-bar.mjs 360 800` (ถดถอย ConfirmSheet ค่าเริ่มต้น + แถบปิดด่าน) | รอบ 1 **ไม่ผ่าน 1 ขั้น** (ตัวเลขของ B เพิ่มขึ้น 1 ตัวอย่างคร่อมตอน B รีเฟรช) · รอบ 2 **ผ่าน 11/11** — ดู L2 (flake ของเทสต์เดิม ไม่ใช่โค้ด Dev 6) · ทั้งสองรอบ: หน้าต่างยืนยันส่งผลของด่าน 3 (ConfirmSheet ค่าเริ่มต้น) ทำงานเดิม A ส่งทัน = completed | `e2e-dev5-closing-bar-360x800.log`, `-run2.log` |
| **ของ QA** `node evidence/qa-dev6/qa-probe.mjs 320 700` (สิ่งที่ e2e ของ Dev ไม่ได้ตรวจ) | **ผ่าน 7/7**: หน้า Builder/between ของเลขที่ 14 และผู้เล่นที่ไม่เล่น (16) ไม่มีปุ่ม/ข้อความ · scrim ครอบ 320×700 เต็ม สี rgba(20,35,43,.45) และอยู่บนสุดที่ 5 จุดตรวจ (elementFromPoint) · **คลิก scrim 3 ครั้ง**: หน้าต่างยังอยู่ ไม่ออกห้อง, Tab/Shift+Tab หลังคลิกเข้าหน้าต่างเท่านั้น (leave-stay ↔ leave-go), Esc จาก body = อยู่ต่อ โฟกัสกลับปุ่ม · `focus()` ปุ่มเฉลยใต้หน้าต่างไม่ติด (inert) ส่วนหัวไม่มีปุ่ม · Enter ที่ "อยู่ต่อ" ปิด โฟกัสกลับปุ่ม · **dblclick "ออกจากห้องเกม"** → PIN ไม่มี pageerror/console error ที่เก็บเหมือนเดิม ผู้เล่น 14 ยังอยู่ · เครื่อง c ยังอยู่หน้าจบเกม Esc เมื่อไม่มีหน้าต่างไม่ทำอะไร | `qa-probe-320x700.log` |
| ดูภาพ `evidence/dev6/leave-{1,2,3}-*-{360x800,320x700}.png` (ถ่าย 11:25:37-55 หลังโค้ด `12af533` 11:25:01, `code-commit.txt`=12af533) + ภาพของฉัน `evidence/qa-dev6/leave-*-320x700.png` | 320: หัว/ข้อความ 3 บรรทัด/สองปุ่มอ่านครบ ไม่ตัดขอบ พื้นหลังมืดจาง ปุ่ม "อยู่ต่อ" ซ้ายเป็นปุ่มหลัก ตามแบบหน้าต่างส่งผล | — |
| หลังรัน: `lsof :3100` | ปิด dev server ของ QA แล้ว; พอร์ต 3210 ไม่ถูกแตะ | — |

## เทียบเกณฑ์ผ่านของการ์ด
- ✅ กด "อยู่ต่อ" ไม่มีอะไรเปลี่ยน (localStorage/ที่เก็บ/ที่อยู่/เนื้อหา/ตำแหน่งเลื่อน) · ✅ ยืนยันแล้วอยู่หน้า PIN · ✅ รีเฟรชยังอยู่หน้า PIN · ✅ ข้อมูลคะแนน/ครั้งที่ทำ/คำตอบสอบของเลขที่ 14 ยังอยู่และออกใน Export จริง · ✅ การจองเลขที่ไม่ถูกปลด (token เดิม, vitest: เครื่องอื่นได้ number-taken)
- ✅ โฟกัสถูกกักในหน้าต่าง (Tab วน, พื้นหลัง inert, คลิก scrim แล้วคีย์บอร์ดยังเข้าได้แค่หน้าต่าง) · ✅ Esc = อยู่ต่อ · ✅ 320 px ข้อความไม่ล้น (layoutProblems = [] + ดูภาพ)
- ✅ ปุ่มรองใต้ปุ่มเฉลย ปุ่มหลักยังเป็นเฉลย · ✅ มีเฉพาะหน้าจบเกม · ✅ mock/Supabase ใช้ทางเดียวกัน (client-only ไม่มี method ใหม่)
- ✅ lint/tsc/vitest/build/e2e full-route · ✅ ภาพ 360 + 320 ที่ `evidence/dev6/` ถ่ายหลังโค้ดสุดท้าย · ✅ RESULT.md ส่วน Dev 6 (บรรทัด 298-) + PROGRESS.md commit `018d29c`

## ⚪ Low / ข้อสังเกต (ไม่ขวาง — ส่ง CTO)
- **O1 (ให้เจ้าของตัดสิน)** หัวหน้าต่าง "ออกจากห้องเกมนี้ใช่ไหม" Dev ตั้งเอง เพราะเจ้าของให้เฉพาะข้อความและชื่อปุ่ม — แก้ได้ที่ `LEAVE_ROOM.title` จุดเดียว
- **L1** คลิกพื้นหลัง (scrim) แล้วโฟกัสไปพักที่ `body` ไม่ถูกดึงกลับเข้าหน้าต่างทันที (comment ใน `modal-dialog.ts` เขียนว่าดึงกลับ — เกินจริงสำหรับกรณีนี้ เพราะ `focusin` ไม่เกิดเมื่อโฟกัสตกไป body) ผลใช้งานจริง: Tab/Shift+Tab ถัดไปเข้าหน้าต่างเท่านั้น, Esc ยังใช้ได้, Enter ต้องกด Tab ก่อน 1 ครั้ง — พฤติกรรมเดียวกับ `<dialog>` native ยอมรับได้ ถ้าจะให้เป๊ะเพิ่ม `focusout` → `relatedTarget == null` ดึงกลับ `home()` (1 บรรทัด ไม่ขอเป็น rework)
- **L2** `e2e/dev5-closing-bar.mjs 360 800` flake 1/2 รอบที่ขั้น "ตัวเลขต้องไม่เพิ่ม" ของ B (sample 500 ms คร่อมตอน B รีเฟรช ตัวเลขขึ้น 1 ก่อน sync เวลาเซิร์ฟเวอร์) — โค้ดนับถอยหลัง/แถบไม่ถูกแตะใน Dev 6 (diffstat) และรอบ Dev 5 ผ่าน จึงเป็น flake ของเทสต์เดิม ควรให้เทสต์ตัดตัวอย่างในช่วง reload หรือยอม +1 หนึ่งครั้ง (การ์ดเล็กภายหลัง)
- **L3** ไม่ได้รัน PG/Supabase จริง (ฝั่งเซิร์ฟเวอร์ไม่ถูกแก้) · ไม่ได้ทดสอบโปรแกรมอ่านจอ/Safari-iOS (Dev ระบุเช่นกัน) · probe ของฉันนับแถว attempts ของเลขที่ 14 ด้วยชื่อฟิลด์ผิดจึงแสดง 0 — ไม่ใช่ข้อบกพร่องของระบบ (e2e ของ Dev อ่าน Export ได้ 4 แถว และที่เก็บเท่ากันทุกไบต์ก่อน/หลังออก)

## ไฟล์ที่ QA เพิ่ม (`evidence/qa-dev6/`)
- `qa-probe.mjs` (scrim/คลิกพื้นหลัง/between/dblclick), ภาพ `leave-*-320x700.png` (จากการรัน e2e ของ Dev รอบ QA), `logs/*`

---

# QA — Dev 7d: คำใบ้แลกคะแนน หน้าครู/จอโปรเจกเตอร์/Excel/เซิร์ฟเวอร์ + QA ทั้งชุด 7a-7d (การ์ด t_7faff219, รอบ 1, lens: artifact → execution)

ผู้ตรวจ: มะลิ·QA · ตรวจในเครื่องเท่านั้น ไม่ใช่สิทธิ์ push/deploy · **ไม่ได้แก้โค้ด** (เพิ่มเฉพาะ `evidence/qa-dev7d/` + ส่วนนี้) · candidate HEAD `a733dd4` (ฐาน `8b0e732`) · ข้อกำหนด `handoffs/DEV7-HINTS-SPEC.md` หัวข้อ 7d + "QA ที่ 7d"

## ผลตัดสิน: ❌ ขอแก้ (CHANGES REQUESTED) — 🟠 High 1 ข้อ (ปลอมให้ไม่ถูกหักคำใบ้ได้) + 🟡 Medium 1 ข้อ (ตารางครูล้นที่ 1366 ผิดแบบ) · ส่วนอื่นผ่าน

## 🟠 H1 — ผู้เล่นปลอมให้ "ไม่ถูกหักคำใบ้" ได้ ด้วยการเลือกเลขครั้งที่ทำ (ผิดเกณฑ์ 7d ข้อ "ผู้เล่นปลอมว่าไม่ได้เปิดคำใบ้ไม่ได้")
- ที่มา: `stampHintLevels` → `hintLevelsAt(records, mission, a.attemptNo)` นับเฉพาะบันทึกที่ `attemptNo ≤` ครั้งนั้น และ `saveAttempt` (`pg-store.ts:376`) ไม่บังคับลำดับครั้งที่ทำ (สร้างครั้งที่ N ใดก็ได้ 1-200 และปิดครั้งก่อนหน้าที่ยังค้างได้แม้มีครั้งหลังกว่าอยู่) · `openHint` รับ `attemptNo` จาก client ได้ทุกครั้งที่ค้างอยู่
- ทำซ้ำได้ 2 แบบ (PostgreSQL จริง `evidence/qa-dev7d/probe-hint-forge.test.ts`, log `logs/probe-hint-forge.log`):
  - A: บันทึกครั้งที่ 1 และ 2 ค้างไว้ → เปิดคำใบ้ระดับ 1-3 ผ่าน `{mission:2, attemptNo:2}` → ปิดครั้งที่ 1 ด้วยคำตอบถูก → ครั้งที่ 1 `hintLevels` ว่าง **คะแนนด่าน 100** (ควร 97)
  - B: เริ่มที่ครั้งที่ 50 เปิดคำใบ้ระดับ 3 → ส่งครั้งที่ 1 ใหม่ที่ถูกทั้งหมด → **คะแนนด่าน 100**
  - control (เปิดในครั้งที่ 1 แล้วปิดครั้งที่ 1) = 97 ถูกต้อง
- ยืนยันผ่าน HTTP จริง: `next start :3610` โหมด supabase ต่อ PostgreSQL ในเครื่อง (ฐานชั่วคราว ลบแล้ว) `evidence/qa-dev7d/http-forge-probe.ts` → `logs/http-forge-probe.log`: ผู้เล่นซื่อตรง 97 อันดับ 2 · **ผู้เล่นปลอม 100 อันดับ 1** หลังได้ข้อความคำใบ้ครบ 3 ระดับ · `getSnapshot` ของครู: ครั้งที่ 1 ของผู้ปลอม `hintLevels: null` (นับเป็น "ทำถูกเอง" ใน 3 กลุ่มและ Excel ด้วย)
- ผลกระทบ: อันดับ/แท่นรางวัล/ข้อมูลวิจัย (3 กลุ่ม, Excel คะแนนด่าน/ระดับคำใบ้) ผิดได้โดยคนที่ยิงคำขอเอง ไม่มีทางผ่านหน้าจอปกติ — จึงเป็น High ไม่ใช่ Critical
- ที่ต้องได้ (Dev เลือกวิธีเอง): ระดับคำใบ้ของครั้งที่ทำต้องรวมทุกคำใบ้ในด่านนั้นที่เปิด **ก่อนครั้งนั้นปิด** ไม่ว่าเลขครั้งจะเป็นเท่าไร หรือบังคับที่เซิร์ฟเวอร์ว่าเปิดคำใบ้/สร้างครั้งใหม่ได้เฉพาะครั้งล่าสุด (ครั้งใหม่ = max+1 และครั้งก่อนต้องปิดแล้ว) · เพิ่มเทสต์ PG กรณี A และ B (ใช้ probe ของ QA เป็นต้นแบบได้) ให้ได้ < 100 · ให้ mock store ใช้กติกาเดียวกัน · ห้ามทำให้กรณีปกติเปลี่ยน (สะสมข้ามครั้ง, ครั้งที่ "ทำใหม่" ยังสะสม, คำใบ้ที่เปิดครั้งหลังไม่ย้อนไปหักครั้งก่อนที่ปิดแล้ว)

## 🟡 M1 — ตารางคะแนนรายบุคคลหน้าครูล้นที่ 1366×768 (ผิด SPEC 5.9 "ไม่ล้นที่ 1366 px" และแบบสถานะ 4-5)
- `ScoresTable.tsx` colgroup คงที่ 66+63+63 + 4×(118+62+54) + 230 = **1358 px** ในกรอบ ~1316 → หัว "ผิด และ ทำถูกหลังใช้คำใบ้ (ครั้ง…" ถูกตัด ป้ายใบที่ 2 และ "+N" มองไม่เห็นจนกว่าจะเลื่อนข้าง (ภาพ `evidence/dev7d/teacher-scores-best.png` เทียบ `design/r3-hints/shots/teacher/01-dashboard-5.png` ที่ทั้งตารางพอดี)
- แบบใช้ colgroup 64/52/74 + 4×(92/68/54) + คอลัมน์สุดท้ายยืดเอง (`design/r3-hints/teacher/01-dashboard.html`) = 1046 + ที่เหลือ → ไม่ต้องรอ UX ตัดสิน (Q40 ข้อ ช) แค่ทำตามแบบ · ก่อน 7d ตารางพอดี (978 + คอลัมน์ยืด) จึงเป็น regression ของการ์ดนี้
- ที่ต้องได้: ที่ 1366×768 `scrollWidth ≤ clientWidth` ของ `.tbscroll` ทั้ง "ครั้งแรก" และ "ครั้งดีสุด" หัวคอลัมน์สุดท้ายอ่านครบ เห็นป้าย 2 ใบ + "+N" · เพิ่มขั้นนี้ใน e2e dev7d-teacher + ภาพใหม่

## คำสั่งที่รันเองและผลจริง (HEAD a733dd4 · log ใน `evidence/qa-dev7d/logs/`)
| คำสั่ง | ผล | log |
|---|---|---|
| `npm run lint` | exit 0 · 0 error / 1 warning เดิม | `lint.log` |
| `npx tsc --noEmit` | exit 0 | `tsc.log` |
| `TEST_DATABASE_URL=…54329 npx vitest run` | **40 ไฟล์ 976 ผ่าน** (รวม PG + pg-store-hints 15 ข้อ) | `vitest.log` |
| `npm run build` + `check:client-bundle` | exit 0 / ผ่าน (66 ไฟล์ ไม่พบความลับ) | `build.log`, `check-client-bundle.log` |
| `npx tsx scripts/load-sim/run.ts --players 100` (mock) | ผ่านทุกเพดาน 82/100 msg/s, 104/200 conn | `load-sim-100.log` |
| e2e นักเรียน 8 สคริปต์ × 360×800 และ 320×700 (full-route, dev5, dev6, dev7b-hints, dev7c-results, missions-1-2, missions-3-4, join-exam) บน `next dev :3100` mock | **16/16 exit 0** ทุกขั้นผ่าน | `e2e-*-360x800.log`, `e2e-*-320x700.log`, `e2e-summary.txt` |
| e2e ครู/จอ: dev3-session 24, dev3-teacher 32, dev3-results 25, dev7d-teacher 13, dev3-projector 16 ขั้น | ทั้งหมดผ่าน (projector ไม่ flake รอบนี้) | `e2e-dev3-*.log`, `e2e-dev7d-teacher.log` |
| `dev4-xray.mjs off 360 800` | ผ่าน (ธงปิด ไม่มีปุ่ม X-Ray) — รอบแรกฉันลืมใส่อาร์กิวเมนต์ `off` สคริปต์จึงรันโหมดเปิดธงบนเซิร์ฟเวอร์ธงปิดและล้ม = ความผิดของคำสั่ง QA ไม่ใช่โค้ด | `e2e-dev4-xray-off.log` |
| migration 0002 รันซ้ำบน DB ที่มีแล้ว | ผ่าน (if not exists / drop trigger if exists) | — |
| **ของ QA** `probe-hint-forge.test.ts` (PG) | control ผ่าน · A, B **ล้ม** = H1 | `probe-hint-forge.log` |
| **ของ QA** `http-forge-probe.ts` (HTTP จริง) | BYPASS CONFIRMED = H1 | `http-forge-probe.log` |
| **ของ QA** `hand-cases.ts` คิดมือ 3 กรณี SCORING ข้อ 10 | 3/3 ตรง (ดูด้านล่าง) | `hand-cases.log` |
| **ของ QA** `excel-check.ts` ส่งออกด้วยโค้ดแอป → อ่านกลับ + `unzip -t` | เปิดได้ 4 แผ่น คอลัมน์ครบ ค่าตรง | `excel-check.log`, `qa-export.xlsx` |

## คิดมือ 3 กรณี (SCORING ข้อ 10, เขียนค่าคาดก่อนรัน)
1. ด่าน 2 เปิด P-RINSE-B ระดับ 3: 12×0.5 = 6 → P 94, C 100, ด่าน (100+94)/2 = **97** ✅ (core + PG + HTTP ได้ 97)
2. ด่าน 3 ถูกหมด เปิดคำตอบ 10 mL (30) ระดับ 1 → เหลือ 25.5 · ปิเปตต์ (35) ระดับ 2 → 24.5 → C 95.5, P 89.5, ด่าน **92.5** แสดง "92.5" ✅
3. ด่าน 4 ท้องน้ำ 99.8 mL ได้ครึ่ง 15/30 + ระดับ 3 → 7.5 · จำนวนโมล (15) ระดับ 1 → 12.75 → C 97.75, P 77.5, ด่าน **87.625** แสดง "87.6" (ไม่ปัดตอนจัดอันดับ Excel เก็บ 87.625) ✅

## เทียบเกณฑ์ QA ที่ 7d
- ✅ ชุดตรวจ lint/tsc/vitest+PG/build/e2e ทั้งหมด/load-sim — รันเองผ่าน
- ✅ เล่นครบ 4 ด่านทั้งแบบเปิดและไม่เปิดคำใบ้ผ่าน UI จริงใน Chrome (full-route = ไม่เปิด, dev7c-results = ด่าน 1 เปิดแล้วทำซ้ำ ด่าน 2-4 ไม่เปิด, dev7b-hints = เปิดทุกระดับ/สะสม/รีเฟรช) ทั้ง 360 และ 320 · ไม่ได้เล่นมือแยกเพิ่ม (จะเล่นในรอบตรวจซ้ำบนโหมด PG)
- ✅ คิดมือ 3 กรณีตรง
- ❌ ปลอมระดับคำใบ้จากฝั่งผู้เล่นไม่ได้ → **H1** (ส่ง hintLevels ปลอม/แก้ระดับ/ข้ามระดับ/token คนอื่น ถูกกันแล้วตามเทสต์ของ Dev แต่ลำดับครั้งที่ทำยังรั่ว)
- ✅ ไม่รั่วรายการหัวข้อคำใบ้/จำนวนข้อที่ขาด: คำตอบ `peekHint/openHint` มีแค่ kind/level/texts/firstAttemptNo ไม่มีชื่อหรือรหัสข้อ · แผ่นคำใบ้ (ภาพ `shots/dev7b-hints-*`) ไม่ระบุชื่อข้อ ตรงแบบ student/02 · หน้าผลไม่เรียกชื่อข้อที่ได้ 0 (assert ใน dev7c-results) · แท่นรางวัลมีแต่เลขที่ ไม่มีคะแนน/คำใบ้
- ✅ Excel เปิดได้และคอลัมน์ครบ: รายบุคคล + คะแนนด่าน/จำนวนข้อที่เปิดครั้งแรกและครั้งดีสุดทุกด่าน · ทุกครั้งที่ทำ + คะแนนด่าน/จำนวนข้อที่เปิดคำใบ้/ระดับคำใบ้รายข้อ · สรุปข้อผิดพลาด + ข้อให้คะแนน/3 กลุ่ม · Cognitive/Procedural เป็นค่าก่อนหัก (ไม่ได้เปิดด้วยแอป Excel จริง — อ่านด้วยแพ็กเกจ xlsx + zip test)
- ⚠️ เทียบแบบ 360/320: หน้าครูสรุป 3 กลุ่ม/KPI/คำแนะนำ ตรงแบบ 01-dashboard-1 · แผ่นคำใบ้ ตรง student/02 · จอโปรเจกเตอร์ป้าย+บรรทัดเกณฑ์ตรง · **ตารางรายบุคคลไม่ตรง → M1**

## ⚪ Low / ข้อสังเกต (ไม่ขวาง — ส่ง CTO)
- **L1 (โน้ต CTO ข้อ 1)** หน้าจบเกม 320×700 "100.00 %" ตัด "%" ขึ้นบรรทัดใหม่ และหัว "ความ/แม่นยำ" "คะแนน/ด่าน" หักสองบรรทัด (`evidence/dev7c/finish-1-320x700.png`) · แบบ student/04 วาดที่ 360 เท่านั้น ที่ 360 แอปอยู่บรรทัดเดียวตรงแบบ · ไม่ตัดขอบ อ่านได้ ไม่ล้น → Low · แก้ได้ด้วย `white-space:nowrap` ที่เซลล์ความแม่นยำ (ไม่ขวาง)
- **L2** load-sim ไม่มีการเปิดคำใบ้ในโปรไฟล์โหลด (คำขอคำใบ้เป็น HTTP ไม่ส่ง Realtime จึงไม่กระทบเพดานข้อความ) แต่ `getStandings`/`listMyAttempts` ตอนนี้อ่าน `hint_opens` ทั้งห้องทุกครั้ง — ยังไม่ได้วัดในโหมด `--env local-pg`
- **L3** ยังไม่ได้รันกับ Supabase จริง (Dev ระบุเช่นกัน) · dev4-xray โหมดเปิดธงไม่ได้รัน (ต้องมีเซิร์ฟเวอร์ธงเปิด ฟีเจอร์ตัดออกได้) · ไม่ได้ทดสอบโปรแกรมอ่านจอ/Safari-iOS
- **ข้อสังเกต** ระหว่างคิดมือ ตัวช่วยเทสต์ `dilActions(4,{finalLevel:100.2})` ให้ท้องน้ำ 0/30 (เกินขีดถือเป็น P-OVER ทั้งหมด ตาม SCORING ข้อ 1 "เกินขีดต้องทำใหม่") — ไม่ใช่ข้อบกพร่อง ใช้ 99.8 แทน

## ไฟล์ที่ QA เพิ่ม (`evidence/qa-dev7d/`)
- `probe-hint-forge.test.ts` + `vitest.qa.config.ts` (`TEST_DATABASE_URL=… npx vitest run --config evidence/qa-dev7d/vitest.qa.config.ts`), `http-forge-probe.ts`, `hand-cases.ts`, `excel-check.ts`, `qa-export.xlsx`, `run-e2e.sh`, `shots/`, `logs/`

# QA — Dev 7d รอบ 2 (ตรวจซ้ำหลังแก้ H1/M1) · การ์ด t_7faff219 · lens: execution

ผู้ตรวจ: มะลิ·QA · ตรวจในเครื่องเท่านั้น ไม่ใช่สิทธิ์ push/deploy · **ไม่ได้แก้โค้ดแอป** (เพิ่ม `evidence/qa-dev7d-r2/` + ส่วนนี้ + ใส่ eslint-disable บรรทัดแรกในสคริปต์ QA รอบ 1 `evidence/qa-dev7d/http-forge-probe.ts` ให้ `npm run lint` ทั้ง repo ผ่าน) · candidate HEAD `47b5730` (ฐาน QA `35b356d`)

## ผลตัดสิน: ✅ ผ่าน (APPROVED) — H1 และ M1 ปิดแล้ว ไม่มี Critical/High/Medium ค้าง

## H1 (ปลอมลำดับครั้งที่ทำเพื่อเลี่ยงการหักคำใบ้) — ปิด ✅
- วิธีแก้: `hintLevelsForAttempt` (core) นับคำใบ้ของด่านเมื่อ (เลขครั้ง ≤ ครั้งนี้) หรือ (ครั้งนี้ยังไม่จบ) หรือ (เปิดก่อน/พร้อมเวลาปิดของครั้งนี้) · ใน PG เวลาปิด `ended_at_ms` และเวลาเปิดคำใบ้ `opened_at_ms` มาจาก `clock_timestamp()` ของฐานทั้งคู่ (ผู้เล่นปลอมไม่ได้) · ครั้งที่ปิดแล้วแก้ได้แค่ `ui` (`pg-store.ts:394`)
- probe QA รอบ 1 (PG) ที่ HEAD: control 97 · A **97** · B **97** (เดิม 100/100) → `logs/probe-r1-rerun.log`
- HTTP จริง (`next start :3610` โหมด supabase + PG ฐานชั่วคราว ลบแล้ว) `http-forge-probe-r2.ts` (รอบ 1 + เพิ่มกรณี B): ซื่อตรง 97 · ปลอม A **97** · ปลอม B **97** · สแนปช็อตครูครั้งที่ 1 ของผู้ปลอมทั้งสองติด `hintLevels {"s2.rinseBeaker":3}` (เดิม null) → `logs/http-forge-probe-r2.log`
- ทางปลอมใหม่ที่ Dev ไม่ได้เทสต์ (`probe-hint-forge-r2.test.ts`, PG): **C** ปิดครั้งที่ 1 ผิดก่อน → เปิดคำใบ้ผ่านครั้งที่ 2 → ส่งครั้งที่ 1 ใหม่ด้วยคำตอบถูก = คงเดิม 94 (แก้ครั้งที่ปิดแล้วไม่ได้) ✅ · **C2** เปิดคำใบ้ผ่านครั้งที่เลขน้อยกว่าที่ค้าง แล้วปิดครั้งนั้น = 97 ✅ · **D** race ×12 เปิดคำใบ้พร้อมปิดครั้งที่ 1: ทุกรอบคำใบ้มีเวลา ≤ เวลาปิด → ถูกหัก (99.1) และ assert ว่า "ได้ 100 ต่อเมื่อเปิดหลังปิดจริง" ผ่าน ✅ · **E** คำใบ้ด่าน 2 ไม่หักด่าน 3 (100) ✅ · **F** ปกติ: สะสมข้ามครั้ง ครั้งที่ 1 ติดระดับ 1 ครั้งที่ 2 ติดระดับ 2 ✅ → `logs/probe-r2.log` 5/5
- RED ทำซ้ำเอง: worktree ชั่วคราวที่ HEAD ถอดกติกา 2/3 ใน `stampHintLevels` → เทสต์ PG ของ Dev A/B ล้ม 2 ข้อ (17 ผ่าน), probe QA A/B ล้ม + D ล้ม; ที่ HEAD ไม่แก้ = ผ่านทั้งหมด (worktree ลบแล้ว)

## M1 (ตารางคะแนนรายบุคคลล้นที่ 1366) — ปิด ✅
- colgroup = 64/52/74 + 4×(92/68/54) + คอลัมน์ท้ายยืด ตรงแบบ r3 · e2e dev7d-teacher (รันเอง) ทั้ง "ครั้งแรก"/"ครั้งดีสุด": เนื้อหา 1316 = กรอบ 1316 · หัวคอลัมน์ท้ายขวา 1341 = กรอบขวา 1341 · ป้ายสูงสุด 3 ใบ/แถว ถูกตัด 0 · ภาพ `evidence/dev7d-r2/teacher-scores-{first,best}.png` ตรวจด้วยตา: หัวทุกคอลัมน์ไม่ซ้อน ป้าย 2 ใบ + "+N" เห็นครบ ไม่มีแถบเลื่อนแนวนอน

## คำสั่งที่รันเองและผลจริง (HEAD 47b5730 · log ใน `evidence/qa-dev7d-r2/logs/`)
| คำสั่ง | ผล | log |
|---|---|---|
| `npx tsc --noEmit` | exit 0 | `tsc.log` |
| `npx eslint src e2e scripts` / `npm run lint` | exit 0 / exit 0 (0 error, 4 warning ในไฟล์ evidence เดิม) | `eslint.log`, `lint.log` |
| `TEST_DATABASE_URL=…54329 npx vitest run` | **40 ไฟล์ 988 ผ่าน** | `vitest.log` |
| `npm run build` + `check:client-bundle` | exit 0 / ผ่าน (66 ไฟล์ ไม่พบความลับ) | `build.log`, `check-client-bundle.log` |
| probe QA รอบ 1 + รอบ 2 (PG) | 3/3 + 5/5 | `probe-r1-rerun.log`, `probe-r2.log` |
| HTTP forge probe (next start supabase + PG) | FIXED: A/B ถูกหัก | `http-forge-probe-r2.log` |
| e2e นักเรียน 8 สคริปต์ × 360×800 / 320×700 (next dev :3100 mock) | **16/16 exit 0** | `e2e-*.log`, `e2e-summary.txt` |
| e2e dev7d-teacher / dev3-results / dev3-teacher | exit 0 ทั้งหมด | `e2e-dev7d-teacher.log` ฯลฯ |
| e2e dev3-projector × 3 รอบ | รอบ 1 และ 3 ล้ม 1 ขั้น (ดู L4) รอบ 2 ผ่าน 16/16 · ขั้นอื่นผ่านทุกรอบ | `e2e-dev3-projector*.log` |
| load-sim 100 | ไม่ได้รันซ้ำ — รอบ 2 ไม่แตะเส้นทาง realtime/โหลด (รันเองแล้วรอบ 1 ที่ a733dd4 ผ่าน, Dev รันที่ HEAD ผ่าน) | — |

## ⚪ Low / ข้อสังเกต (ไม่ขวาง — ส่ง CTO)
- **L1-L3** จากรอบ 1 ยังคงอยู่ (100.00 % หักบรรทัดที่ 320, load-sim ไม่มีการเปิดคำใบ้/ยังไม่วัด local-pg, ยังไม่รัน Supabase จริง/Safari)
- **L4 (ใหม่)** e2e `dev3-projector` ขั้น "lobby → สอบก่อน" ล้ม 2 ใน 3 รอบ: อ่าน `stat-done` ทันทีที่ `data-status="exam"` ได้ "0 จาก 41" ก่อนผลสอบของบอตมาถึง (คาด 23) — เป็นการรอในเทสต์ไม่พอ (`e2e/dev3-projector.mjs:199` ไม่เปลี่ยนตั้งแต่ Dev 3 `bf6f37d`) โค้ดจอส่วนนี้ 7d ไม่ได้แตะ (7d เปลี่ยนแค่ป้ายแท่น) ไม่ใช่ regression · แนะนำเปลี่ยนเป็น `waitForFunction` รอข้อความ "23จาก41คน" (การ์ดถัดไป)
- **L5 (ใหม่)** กติกาข้อ 3 (นับคำใบ้ที่เปิดก่อนเวลาปิด) อาจหักเกินในกรณีแคบมาก: การปิดครั้งที่ 1 ส่งไม่สำเร็จ **สองรอบ** (openHint เรียก `flushAll` ก่อนเสมอ) ระหว่างที่ผู้เล่นกด "ทำใหม่" และเปิดคำใบ้ในครั้งที่ 2 สำเร็จ → ครั้งที่ 1 ถูกหักด้วย · เป็นทิศทางปลอดภัย (ไม่เปิดช่องโกง) ไม่ต้องแก้ตอนนี้ บันทึกไว้ให้ CTO
- ไม่ได้เล่นผ่าน UI ในโหมด PG/Supabase (ฝั่ง client โหมดนี้ต้องมี Supabase Realtime จริง) — เส้นทางเซิร์ฟเวอร์ยืนยันด้วย HTTP probe + PG tests แทน

## ไฟล์ที่ QA เพิ่ม (`evidence/qa-dev7d-r2/`)
- `probe-hint-forge-r2.test.ts` + `vitest.qa.config.ts` (`TEST_DATABASE_URL=… npx vitest run --config evidence/qa-dev7d-r2/vitest.qa.config.ts`), `http-forge-probe-r2.ts`, `run-e2e.sh`, `logs/`, `shots/`

---

# QA Dev 8 (8a + 8b รวม) — ตรวจในการ์ด Dev 8b (same-card โดย Dev; **ไม่ใช่ QA อิสระ — ต้องให้ QA ตรวจซ้ำ**)
HEAD ที่ตรวจ: ดู `git log` ของ `app/` (ฐาน 8a = 03211f4 → 8b) · ไม่ push/deploy · ไม่แตะ design/ docs/ handoffs/ พอร์ต 3210
วิธี: ลองดึงเฉลย/คำใบ้และส่งสอบหลังหมดเวลาแบบนักเรียน 4 ทาง — (1) อ่าน bundle (2) เรียกฐานข้อมูล/ฟังก์ชันด้วยบทบาท anon ตรง ๆ (3) เรียก HTTP จริงของแอป (`next start :3620` โหมด Supabase ENV หลอก ต่อ PostgreSQL ในเครื่อง ฐานชั่วคราวสร้าง+ลบเอง) ด้วยสคริปต์ `evidence/dev8b/qa-http-probe.ts` (4) เทสต์ PG `secrets.integration.test.ts` + `exam-clock.integration.test.ts`

| วิธีโจมตี | หลักฐาน | ผล |
|---|---|---|
| อ่าน bundle: ค้นเหตุผลเฉลยข้อสอบ/คำใบ้ทุกระดับ/เฉลยวิธีคิด/ตัวระบุฝั่งเฉลยใน `.next/static` + หน้าเรนเดอร์ล่วงหน้า | `npm run check:secrets` exit 0 (`check-secrets-green.log`) · RED ของ 8a: ใส่กลับ → exit 1 พบ 148 · probe 1.1 ดาวน์โหลดสคริปต์ 10 ไฟล์ (730 KB) ที่หน้าแรกโหลดจริงจากเซิร์ฟเวอร์แล้วค้นสตริงลับ/โค้ด mock | ✅ ไม่พบ |
| เรียก API/RPC ด้วย anon ตรง ๆ (อ่าน/เขียนทุกตารางทุกคอลัมน์ เรียกฟังก์ชันใน public) | `secrets.integration.test.ts` 21 เคส (PG, อยู่ใน vitest เต็ม 1063 ผ่าน) · mutation ถอดเกต → 9 ล้ม (8a) | ✅ ถูกปฏิเสธทั้งหมด |
| API ของแอปไม่มีคุกกี้ครู / คำสั่งที่ไม่มี (`getAnswerKey`) | probe 0.1–0.3 | ✅ 401 / 400 |
| ส่งสถานะปลอม/ชี้ข้อเองขอคำใบ้ข้ออื่น, ข้ามระดับ (3 ก่อน 1-2), ครั้งที่ทำที่ไม่มี, ด่านที่ยังไม่เล่น, session ปลอมของเลขที่อื่น | probe 5.1–5.9 | ✅ refused/unavailable/403 · ข้อความที่ได้ = ข้อเดียวกับคนซื่อตรง ไม่รั่วระดับที่ยังไม่เปิดและไม่รั่วข้ามผู้เล่น |
| ขอเฉลยก่อนเวลา: ด่าน 1-4 ก่อนครูปิด, ด่านที่ไม่มี (9), ผลสอบก่อนเรียนระหว่างสอบ/หลังเรียนก่อนถึงขั้น, token ปลอม | probe 4.1–4.5, 6.1–6.4 | ✅ locked / 400 / 403 · เลยขั้นสอบก่อนเรียนแล้วได้เฉพาะคะแนน (ไม่มีเฉลยรายข้อ) · เฉลยรายข้อได้เมื่อห้องจบเกม (closed) เท่านั้น (6.7) |
| ส่ง/บันทึกคำตอบสอบหลังหมดเวลา, ส่ง `startedAtMs` ปลอม (+1 ชม./ปี 2000), เข้าสายแล้วส่ง, เลยจุดหมด 1 วิ vs 4 วิ, ย้อนไปส่งชุดก่อนเรียนหลังเลยขั้นนั้น | probe 3.1–3.14, 6.5–6.6 + `exam-clock.integration.test.ts` 16 เคส | ✅ เลยจุดหมด >3 วิ → 403 "หมดเวลาสอบแล้ว" (ทั้ง submit และ saveDraft) · ภายใน 1 วิ ยังรับ · เวลาเครื่องปลอมไม่ขยับจุดหมดของห้อง · เข้าสาย 6 นาที เห็นเหลือ ≈ 4 นาที · สองเครื่องเห็น endsAtMs เดียวกัน · รีเฟรชแล้วนาฬิกาไม่เริ่มใหม่ · ร่างที่ค้างถูกปิดเป็น `timeout` ด้วยคำตอบที่เลือกไว้ (ข้อว่าง = ค่าว่าง) ทุกเครื่องพร้อมกัน |

**ผล probe จริง:** `สรุป: ผ่าน 42 · ล้ม 0` (`evidence/dev8b/qa-http-probe.log`) — รอบแรกที่รันไม่ได้เพราะสคริปต์เองสร้างพาธจาก `URL.pathname` (ชื่อโฟลเดอร์ไทยถูก URL-encode → ENOENT) แก้เป็น `fileURLToPath` แล้วรันซ้ำผ่าน.

## ข้อสังเกตจากการตรวจ (ไม่ขวางการส่งมอบ)
- **พบและแก้ regression ของ 8a (โหมด mock):** `mock-store.snapshotOf` ไม่ใส่ `score` ของข้อสอบหลังตัดคะแนนออกจาก client → e2e `dev3-results` ล้ม 3 ขั้น (KPI สอบเฉลี่ย "–"). แก้ + เทสต์ (RED เมื่อถอดการแก้ → exit 1, GREEN exit 0) + e2e รันซ้ำผ่าน. โหมด Supabase ไม่โดน (คะแนนมาจากเซิร์ฟเวอร์).
- **ครูข้ามขั้นสอบก่อนหมดเวลา (OPEN-QUESTIONS 8b-2):** ร่างที่ค้างจะถูกปิดเป็น `timeout` ตอนมีการอ่านสถานะครั้งถัดไปหลังจุดสิ้นสุดของห้อง ไม่ใช่ทันทีที่ครูข้าม — ต้องให้เจ้าของตัดสินถ้าต้องการให้ปิดทันที.
- **ห้องสร้างก่อน migration 0004 ไม่มีนาฬิกา (8b-5):** ไม่ถูกบังคับเวลา (ห้องเก่าที่ค้างอยู่ในขั้นสอบตอนอัปเกรด) — ห้องใหม่ทุกห้องมีนาฬิกา.
- **หน้าครู/จอโปรเจกเตอร์ไม่มีช่องเวลาที่เหลือในแบบ (8b-3):** ไม่เพิ่มตามข้อห้าม — บันทึกใน OPEN-QUESTIONS.
- **ที่ไม่ได้ทดสอบ:** Supabase/PostgREST จริง (ใช้ role จำลอง anon/authenticated ใน PG ที่ตั้งตาม Supabase) · migration 0004 กับโครงการ Supabase จริง · Safari/iOS · นาฬิกาเซิร์ฟเวอร์หลายตัวคลาดกัน (ใช้ `clock_timestamp()` ของ PG ตัวเดียว).

## คำสั่งทำซ้ำ
`npm run check:secrets` (build Supabase + สแกน) → `npx tsx evidence/dev8b/qa-http-probe.ts` · `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run src/server/secrets.integration.test.ts src/server/exam-clock.integration.test.ts`

---

# QA อิสระ — Dev 8 (8a + 8b รวม) รอบ 1 · การ์ด t_a197ef9b · lens: artifact (+ probe โจมตีแบบนักเรียน)

ตรวจโดย มะลิ·QA ที่ HEAD `7644fea` (ฐาน 8a `03211f4`) ในเครื่องเท่านั้น ไม่ได้แก้โค้ดแอป ไม่ push/deploy ไม่แตะพอร์ต 3210 (process นั้นรันจาก `preview-dev3/` ไม่ใช่ `app/`)

## ผลตัดสิน: ❌ ส่งกลับแก้ (CHANGES REQUESTED) — พบ 🟠 High 1 ข้อ

## 🟠 H1 — ครูปิดสอบหลังเรียนก่อนหมดเวลา → เฉลยเต็มออกแล้ว แต่เซิร์ฟเวอร์ยังรับคำตอบสอบชุดนั้น → คัดลอกเฉลยไปส่งได้ 10/10
- ที่มา: `src/server/pg-store.ts` `examGate()` (บรรทัด ~557) ตรวจแค่ "ห้องถึงขั้นสอบแล้ว" ส่วน `saveExamDraft`/`submitExam` ปฏิเสธเฉพาะ `examExpired` (เลย 10 นาที+3 วิ) ขณะที่ `getExamResult(post)` คืน `kind:"full"` (correctOptionId + rationale ทั้ง 10 ข้อ) ทันทีที่ `room.phase === "closed"`
- ทำซ้ำ (PG จริง, `evidence/qa-dev8/qa-close-early.integration.test.ts.txt` → คัดลอกไป `src/server/` แล้วรันด้วย `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run`):
  1. ห้องขั้น posttest, A ส่งแล้ว, B เปิดหน้าสอบค้างไว้ · ผ่านไป 3 นาที ครูกดปิด → `closed`
  2. A `getExamResult("post")` → `full` 10 ข้อ (มีตัวเลือกที่ถูก)
  3. B `saveExamDraft` ด้วยเฉลยของ A → **ACCEPTED**, `submitExam` → **ACCEPTED**, คะแนนในฐาน **10/10 by player**
  - ผลจริง: `P1 B draft: ACCEPTED | submit: ACCEPTED | B row score: 10 / 10 by player | B result: full 10`
- ทาง HTTP: `dispatch.ts` บรรทัด 78-83 ส่งต่อ `saveExamDraft/submitExam/getExamResult` ตรงเข้า store ไม่มีเกตเพิ่ม → ผลเดียวกันผ่าน `/api/play` (ไม่ได้รันซ้ำทาง HTTP รอบนี้)
- ทำไมขัดการ์ด: ส่วน A ข้อ 2 "คะแนนสอบและเฉลยส่งกลับได้ต่อเมื่อครูปิดขั้นสอบนั้นแล้ว" + จุดประสงค์ "กันนักเรียนแอบดู" — เฉลยที่ปล่อยแล้วต้องไม่ใช้กับคำตอบที่ยังรับได้ · ด่าน 1-4 ทำถูกอยู่แล้ว (ปิดด่าน = ปิดครั้งที่ค้าง + ห้ามเขียน, `pg-store.ts:429`) แต่ข้อสอบไม่สอดคล้อง
- กรณีเดียวกันกับชุดก่อนเรียน: ถ้าครูเดินทั้งเกมจบภายใน 10 นาทีหลังเปิด pretest เฉลยชุดเดียวกันออกขณะ pre ยังรับคำตอบ (โอกาสน้อย แต่รากเดียวกัน) · และ `P2`: ครูปิด pretest ตอน 2 นาที → B ยังส่ง pre ระหว่างด่าน 1 ได้ (ACCEPTED) — ไม่รั่วเฉลย แต่เป็นรากเดียวกัน
- ผลที่ต้องการ (เลือกวิธีได้ ขอให้ CTO/Dev ตัดสิน): **ไม่มีช่วงเวลาใดที่เฉลยรายข้อของชุดข้อสอบออกได้ ขณะที่เซิร์ฟเวอร์ยังรับคำตอบชุดนั้นจากใครก็ได้ในห้อง** เช่น (ก) เมื่อห้องเลยขั้นสอบนั้น ปิดร่างที่ค้างเป็น timeout ตามคำตอบที่บันทึกไว้แล้วปฏิเสธการเขียน (เหมือนด่าน — แก้ 8b-2 ไปด้วย) หรือ (ข) ไม่ส่ง `full` จนกว่าทั้ง pre และ post จะ `examExpired` แล้ว · ต้องมีเทสต์ PG สำหรับเส้นทาง P1 (RED บนโค้ดปัจจุบัน → GREEN)

## ⚪ Low / ข้อสังเกต (ไม่ขวาง)
- L1 (design-inherited): CSS ที่ส่งถึงนักเรียนมี `--mass:2.338` (`src/styles/student.css:24`, `src/projector/projector.css:37` มาจาก design/r2-full) = หนึ่งในคำตอบที่รับของด่าน 2 (`missions-key.ts:24`) ไม่ใช่ JS และไม่อยู่ในบริบทเฉลย จึงไม่ขัดเกณฑ์ข้อ 7 ตรงตัว และค่าคำนวณได้จากโจทย์ — ถ้าจะเก็บให้หมดจด เปลี่ยนค่าเริ่มเป็น 0 (LabBench ตั้งค่าจริงแบบ inline อยู่แล้ว)
- L2: `getExamResult` ของคนที่ยังไม่ส่งตอนครูปิดก่อนเวลาได้ `none` จนกว่านาฬิกาห้องหมด (ผลของ 8b-2) — ถ้าเลือกวิธี (ก) ข้อนี้หายไปด้วย

## ตรวจแล้วผ่าน (รันเอง · log ใน `evidence/qa-dev8/`)
- `npx tsc --noEmit` exit 0 · `npm run lint` exit 0 (0 error, 5 warning เดิม)
- `TEST_DATABASE_URL=… npx vitest run` → 44 ไฟล์ **1063 ผ่าน** (exam-clock.integration 16, secrets.integration 21, pg-store-hints 19, pg-store 90 รันจริง ไม่ skip)
- `npm run check:secrets` exit 0 (build โหมด Supabase, สแกน 66 ไฟล์ 1849 KB) · ค้นเอง `.next/static`: `correctIndex`/`answerKey`/`gradeExam`/`correctOptionId`/`isCorrect` = 0 ไฟล์; `2.338` พบเฉพาะ CSS var (L1)
- ขอบเวลา (P3, PG): ร่างที่ ends+2.5 วิ รับ · ร่าง/ส่งที่ ends+3.5 วิ ปฏิเสธ "หมดเวลาสอบแล้ว" · แถวปิดเป็น `timeout` ด้วย 3 คำตอบที่บันทึกก่อนหมด (คำตอบหลังหมดไม่เข้า)
- อ่านโค้ดนาฬิกา: จุดเริ่ม = `clock_timestamp()` ตอน `openNextPhase` เก็บถาวรต่อชุด (migration 0004, คอลัมน์ใน `rooms` ที่ RLS ไม่มี policy) · เทียบหมดเวลาด้วย `now_ms` ของ DB ทั้งคู่ (นาฬิกาเดียวกัน) · ฝั่งเครื่องหักล้าง offset ด้วย `serverNowMs` · `startedAtMs` จากเครื่องไม่ถูกใช้ตัดสิน
- ทบทวน `evidence/dev8b/qa-http-probe.log` (42/0): anon/คุกกี้ครู, getAnswerKey ไม่มี, เฉลยด่านก่อนปิด locked, คำใบ้ข้ามระดับ/สถานะปลอม/session ปลอม refused/403 — **แต่ไม่มีเคส "ครูปิดก่อนเวลาแล้วใช้เฉลย" (H1)**
- ไม่ได้รันซ้ำเอง: e2e ทั้งชุด, load-sim 100 (อ่าน log ของ Dev แล้ว ตัวเลขตรงกับ handoff), Supabase จริง, Safari/iOS

## ไฟล์ที่ QA เพิ่ม (`evidence/qa-dev8/`)
- `qa-close-early.integration.test.ts.txt` (probe P1-P3, นามสกุล .txt เพื่อไม่ให้ tsc ของแอปรวม), `tsc.log`, `lint.log`, `vitest-pg.log`, `check-secrets.log`


---

# Dev ตอบ QA อิสระ รอบ 1 — H1 แก้แล้ว (รอ QA ตรวจรอบ 2) · การ์ด t_a197ef9b
**H1:** แก้ที่ต้นเหตุตามทาง (ก): ห้องเลยขั้นสอบ → ชุดนั้นปิดรับ (ปิดร่างเป็น timeout + 403) จึงไม่มีช่วงที่เฉลยรายข้อออกขณะที่ชุดนั้นยังรับคำตอบ ทั้งชุดหลังเรียน (P1) และก่อนเรียน (P2) และห้องเก่าไม่มีนาฬิกา; ปิด 8b-2 และ QA L2 ไปด้วย.
หลักฐาน: PG RED 6 ล้ม → GREEN 21 ผ่าน (`evidence/dev8b/h1-red.log`, `h1-green.log`) · เคสค่าคงที่ "full ⇒ เขียนไม่ได้" วนทุกขั้น×ทั้งสองชุด · probe HTTP 7.1-7.7 ผ่าน (49/0) · vitest+PG 1069 ผ่าน · check:secrets exit 0 · tsc 0 · lint 0 error.
**L1:** ไม่แก้ (บันทึก OPEN-QUESTIONS 8b-7 — เปลี่ยนค่าเริ่มเป็น 0 อาจกระทบฉากเครื่องชั่งนอก LabBench ต้องให้ UX ตัดสิน).
ให้ QA ตรวจรอบ 2: คัดลอก `evidence/qa-dev8/qa-close-early.integration.test.ts.txt` ไปรันซ้ำ (ควรได้ ACCEPTED → REJECTED) · ผลรัน e2e/load-sim/build ดูตารางใน RESULT.md ส่วน "แก้ตาม QA Dev 8 รอบ 1".

# QA Dev 8 (8a+8b) อิสระ รอบ 2 — มะลิ·QA · lens execution · HEAD b98fdb5 · **อนุมัติ**

ตรวจในเครื่องเท่านั้น ไม่ได้แก้โค้ดแอป ไม่ใช่สิทธิ์ push/deploy

**H1 ปิดแล้ว** — รัน probe ของ QA รอบ 1 (`evidence/qa-dev8/qa-close-early.integration.test.ts.txt`) ใน git worktree แยกที่ scratch ทั้งสองรุ่น:
- 7644fea (ก่อนแก้): P1 B บันทึก/ส่งตามเฉลย **ACCEPTED** ได้ 10/10 · P2 ส่งชุดก่อนเรียนระหว่างด่าน 1 ACCEPTED
- b98fdb5 (HEAD): P1 B **REJECTED "หมดเวลาสอบแล้ว"** ทั้งร่างและส่ง แถว B = 0/10 by timeout · P2 REJECTED · คนเข้าสายหลังจบเกม refused room-closed · ขอบเวลา +2.5 วิรับ / +3.5 วิปฏิเสธ คงเดิม
- RED ของ Dev ทำซ้ำเอง: คัดลอกเทสต์ HEAD (`exam-clock.integration.test.ts`, `store/exam-clock.test.ts`) ไปรันบน 7644fea → **7 ล้ม** (PG 6 + mock 1) · บน HEAD ผ่านครบ
- อ่าน diff: `examClosed = examPassed || examExpired` ใช้ทั้ง save/submit/getExamState/getExamResult/getSnapshot; phase เดินหน้าอย่างเดียว (`PHASE_ORDER[i+1]`) จึงเปิดชุดที่ปิดแล้วกลับไม่ได้; เทสต์เดิม 2 จุดที่ปรับ (pg-store, secrets) เปลี่ยนตามพฤติกรรมที่ H1 สั่ง ไม่ได้ลดสิ่งที่ตรวจ (secrets ยังตรวจ dump ฐานหลังเล่นครบ)

ผลรันเอง (log ใน `evidence/qa-dev8-r2/`):
- `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run` → 45 ไฟล์ 1070 ผ่าน 2 skip (skip เดิมใน core; +3 คือ probe QA)
- `tsc --noEmit` exit 0 · `eslint .` 0 error
- `npm run check:secrets` exit 0 (66 ไฟล์ ไม่พบเนื้อหาลับ)
- `npx tsx evidence/dev8b/qa-http-probe.ts` → **49 ผ่าน 0 ล้ม** (7.2/7.3 = 403 "หมดเวลาสอบแล้ว" ผ่าน HTTP จริง)
- e2e mock (next dev :3130, 360×800): dev8b-exam-clock, join-exam, full-route, dev3-results exit 0 ทั้งหมด
- load-sim: อ่าน `evidence/dev8b/h1-load-sim-100.json` (generatedAt หลัง commit แก้) peak 82/100, Realtime 53/100, conn 104/200 ตรงกับที่รายงาน

ค้าง (ไม่ขวาง ส่งเจ้าของ/CTO): OPEN-QUESTIONS 8b-2 (คำตอบสุดท้ายที่ยังไม่บันทึกหายเมื่อครูข้ามขั้น), 8b-7/L1 `--mass:2.338` (UX), 8b-3 ไม่มีช่องเวลาหน้าครู/จอ · ไม่ได้ตรวจ: Supabase จริง, Safari/iOS
