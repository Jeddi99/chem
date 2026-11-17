// QA hand-check 3 กรณี SCORING ข้อ 10 (ค่าที่คาดคิดด้วยมือเขียนไว้ก่อนรัน)
import { applyHints, formatMissionScore } from "../../src/core/hints";
import { realAttempt, s2Actions, dilActions } from "../../src/core/test-helpers";
function show(label: string, a: ReturnType<typeof realAttempt>, levels: Record<string, 1 | 2 | 3>, expect: { cog: number; proc: number; score: number; text: string }) {
  const h = applyHints(a.result!, levels);
  console.log(label, "raw C/P", a.result!.cognitive, a.result!.procedural, "breakdown", JSON.stringify(a.result!.breakdown.filter((r) => r.awarded !== r.maxPoints || levels[r.id]).map((r) => [r.id, r.awarded, r.maxPoints])));
  const got = { cog: h.cognitive, proc: h.procedural, score: h.missionScore, text: formatMissionScore(h.missionScore) };
  const ok = Math.abs(got.cog - expect.cog) < 1e-9 && Math.abs(got.proc - expect.proc) < 1e-9 && Math.abs(got.score - expect.score) < 1e-9 && got.text === expect.text;
  console.log(label, "got", JSON.stringify(got), "expect", JSON.stringify(expect), ok ? "PASS" : "FAIL");
}
async function main() {
  // กรณี 1: ตัวอย่าง SCORING ข้อ 10 ด่าน 2 P-RINSE-B ระดับ 3: 12×0.5=6 → P 94, C 100, ด่าน (100+94)/2 = 97
  show("C1", realAttempt({ no: 1, mission: 2, actions: s2Actions() }), { "s2.rinseBeaker": 3 }, { cog: 100, proc: 94, score: 97, text: "97" });
  // กรณี 2: ด่าน 3 ถูกหมด เปิด C-ANSWER (30) ระดับ 1 → เหลือ 25.5 (หัก 4.5) ; ปิเปตต์ (35) ระดับ 2 → 24.5 (หัก 10.5) ; C 95.5, P 89.5, ด่าน 92.5
  show("C2", realAttempt({ no: 2, mission: 3, actions: dilActions(3) }), { "s3.answer": 1, "s3.pipette": 2 }, { cog: 95.5, proc: 89.5, score: 92.5, text: "92.5" });
  // กรณี 3: ด่าน 4 ท้องน้ำ 99.8 mL (ได้ครึ่ง 15/30) เปิดระดับ 3 → 7.5 ; C-MOL (15) ระดับ 1 → 12.75
  //   P raw 85 → 77.5 ; C 100 → 97.75 ; ด่าน (97.75+77.5)/2 = 87.625 → แสดง "87.6"
  show("C3", realAttempt({ no: 3, mission: 4, actions: dilActions(4, { finalLevel: 99.8 }) }), { "s4.meniscus": 3, "s4.moles": 1 }, { cog: 97.75, proc: 77.5, score: 87.625, text: "87.6" });
}
main();
