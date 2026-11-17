// QA: สร้างไฟล์ Excel ด้วยโค้ดส่งออกของแอป (ข้อมูลที่มีคำใบ้) แล้วอ่านกลับ ตรวจคอลัมน์ตาม SCORING ข้อ 10
import { writeFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { workbookBytes } from "../../src/export/xlsx";
import { realAttempt, s2Actions, dilActions } from "../../src/core/test-helpers";
async function main() {
  const attempts = [
    realAttempt({ no: 1, mission: 2, actions: s2Actions(), hintLevels: { "s2.rinseBeaker": 3 } }),
    realAttempt({ no: 1, mission: 3, actions: dilActions(3), hintLevels: { "s3.answer": 1, "s3.pipette": 2 } }),
    realAttempt({ no: 2, mission: 4, actions: dilActions(4, { finalLevel: 99.8 }), hintLevels: { "s4.meniscus": 3, "s4.moles": 1 } }),
    realAttempt({ no: 2, mission: 2, actions: s2Actions() }),
  ];
  const players = [1, 2].map((n) => ({ classroom: "ม.4/2", studentNumber: n }));
  const bytes = workbookBytes({ players, attempts, exams: [] } as never);
  const out = "evidence/qa-dev7d/qa-export.xlsx";
  writeFileSync(out, bytes);
  const wb = XLSX.readFile(out);
  console.log("sheets", wb.SheetNames.join(" | "));
  for (const n of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[n], { defval: null });
    const head = (XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 })[0] as string[]) ?? [];
    console.log(`\n[${n}] ${rows.length} rows, ${head.length} cols`);
    console.log(" hint/score cols:", head.filter((h) => /คะแนนด่าน|คำใบ้|ทำถูก|ทำผิด|ข้อให้คะแนน/.test(h)).join(" | "));
    if (/ทุกครั้ง/.test(n)) for (const r of rows) console.log("  ", r["เลขที่"], r["ด่าน"], "C", r["Cognitive"], "P", r["Procedural"], "คะแนนด่าน", r["คะแนนด่าน"], "เปิด", r["จำนวนข้อที่เปิดคำใบ้"], "|", r["ระดับคำใบ้รายข้อ"]);
    if (/ข้อผิดพลาด/.test(n)) for (const r of rows) console.log("  ", JSON.stringify(r));
  }
}
main();
