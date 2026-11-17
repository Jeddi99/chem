"use client";
/**
 * มุมมอง "คะแนนรายบุคคล": แถวละ 1 เลขที่ (ไม่มีชื่อ) ครั้งแรก/ครั้งดีสุด ต่อด่าน — ด่านที่ไม่ได้ทำเป็นค่าว่าง ต่างจาก "ไม่เสร็จ"
 * ต่อด่าน 3 คอลัมน์ (แบบ design/r3-hints/teacher/01-dashboard สถานะ 4-5): Cognitive / Procedural (ก่อนหักคำใบ้ ค่าเดียวกับ Excel),
 * คะแนนด่าน (หลังหัก ใช้จัดอันดับ) และ คำใบ้ (ข้อ) · ท้ายแถว: รหัสที่ผิด + รหัสที่ทำถูกหลังใช้คำใบ้ (ป้ายกรอบประ มีหลอดไฟ)
 */
import { ERROR_CODE_INFO, MISSION_IDS } from "@/core";
import { Icon } from "@/ui/icons";
import { DOMAIN_META, fmtMissionScore } from "./model";
import { RIcon } from "./icons";
import type { AttemptView, CodeChip, IndividualRow, MissionCell } from "./model";

const MAX_CHIPS = 2;
const fmtScore = (n: number): string => String(Number.isInteger(n) ? n : Number(n.toFixed(1)));

function MissionCells({ cell, mission, studentNumber }: { cell: MissionCell; mission: number; studentNumber: number }) {
  const id = `r${studentNumber}-m${mission}`;
  switch (cell.kind) {
    case "score":
      return (
        <>
          <td className="n l" data-testid={`${id}-cp`}>
            <span data-testid={`${id}-cog`}>{fmtScore(cell.cognitive as number)}</span> / <span data-testid={`${id}-proc`}>{fmtScore(cell.procedural as number)}</span>
          </td>
          <td className="n scr" data-testid={`${id}-score`}>
            {fmtMissionScore(cell.score as number)}
          </td>
          <td className={`n hc${cell.hints === 0 ? " z" : ""}`} data-testid={`${id}-hints`}>
            {cell.hints > 0 ? <Icon name="bulb" size={14} /> : null}
            {cell.hints}
          </td>
        </>
      );
    case "incomplete":
      return (
        <td className="ce l" colSpan={3} data-testid={`${id}-state`} data-state="incomplete">
          <span className="pill warn">ไม่เสร็จ</span>
        </td>
      );
    case "working":
      return (
        <td className="ce l" colSpan={3} data-testid={`${id}-state`} data-state="working">
          <span className="pill no">กำลังทำ</span>
        </td>
      );
    case "blank":
      return (
        <td className="ce l na" colSpan={3} data-testid={`${id}-state`} data-state="blank">
          ค่าว่าง
        </td>
      );
  }
}

function Codes({ chips }: { chips: CodeChip[] }) {
  const shown = chips.slice(0, MAX_CHIPS);
  const rest = chips.length - shown.length;
  return (
    <div className="codes" title={chips.map((c) => (c.hinted ? `${c.code} (ถูกหลังใช้คำใบ้)` : c.code)).join(", ")} data-testid="codes">
      {shown.map((c) => (
        <span key={`${c.code}${c.hinted ? "h" : ""}`} className={`tag3 ${DOMAIN_META[ERROR_CODE_INFO[c.code].domain].letter}${c.hinted ? " h" : ""}`} data-hinted={c.hinted ? "1" : "0"}>
          {c.hinted ? <Icon name="bulb" size={13} /> : null}
          {c.code}
        </span>
      ))}
      {rest > 0 ? <span className="tag3">+{rest}</span> : null}
    </div>
  );
}

export function ScoresTable({ rows, view }: { rows: IndividualRow[]; view: AttemptView }) {
  return (
    <section className="tcard tbwrap" aria-label="คะแนนรายบุคคล" data-testid="scores">
      <div className="tbscroll" tabIndex={0} role="region" aria-label="ตารางคะแนนรายบุคคล เลื่อนดูได้">
        <table className="tbl2 fixed">
          {/* ความกว้างตามแบบ r3 (design/r3-hints/teacher/01-dashboard.html): 64/52/74 + 4×(92/68/54) = 1046 px ที่เหลือยืดเป็นคอลัมน์ป้ายรหัส — ที่ 1366 px ไม่ล้น (SPEC 5.9) */}
          <colgroup>
            <col style={{ width: 64 }} />
            <col style={{ width: 52 }} />
            <col style={{ width: 74 }} />
            {MISSION_IDS.flatMap((m) => [<col key={`${m}a`} style={{ width: 92 }} />, <col key={`${m}b`} style={{ width: 68 }} />, <col key={`${m}c`} style={{ width: 54 }} />])}
            <col />
          </colgroup>
          <thead>
            <tr className="g">
              <th rowSpan={2} className="n" style={{ borderLeft: 0 }}>
                เลขที่ <RIcon name="sort" size={16} />
              </th>
              <th colSpan={2}>สอบ (จาก 10)</th>
              {MISSION_IDS.map((m) => (
                <th key={m} colSpan={3}>
                  ด่าน {m}
                </th>
              ))}
              <th rowSpan={2} className="l">
                ผิด และ ทำถูกหลังใช้คำใบ้ (ครั้งแรก)
              </th>
            </tr>
            <tr className="s">
              <th className="n l">ก่อน</th>
              <th className="n">หลัง</th>
              {MISSION_IDS.flatMap((m) => [
                <th key={`${m}c`} className="n l">
                  Cognitive / Procedural
                </th>,
                <th key={`${m}s`} className="n">
                  คะแนนด่าน
                </th>,
                <th key={`${m}h`} className="n">
                  คำใบ้ (ข้อ)
                </th>,
              ])}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.studentNumber} data-testid="score-row" data-no={r.studentNumber}>
                <td className="n">
                  <b>{r.studentNumber}</b>
                </td>
                <td className={`n l${r.pre === null ? " na" : ""}`} data-testid={`r${r.studentNumber}-pre`}>
                  {r.pre === null ? "–" : r.pre}
                </td>
                <td className={`n${r.post === null ? " na" : ""}`} data-testid={`r${r.studentNumber}-post`}>
                  {r.post === null ? "–" : r.post}
                </td>
                {MISSION_IDS.map((m) => (
                  <MissionCells key={m} cell={r.cells[m]} mission={m} studentNumber={r.studentNumber} />
                ))}
                <td className="l">
                  <Codes chips={r.chips} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tfoot">
        <span>
          แสดง {view === "first" ? "ครั้งแรก" : "ครั้งดีสุด"} ของแต่ละด่าน · Cognitive / Procedural เต็ม 100 ก่อนหักคำใบ้ (ค่าเดียวกับไฟล์ Excel) · คะแนนด่าน = หลังหักคำใบ้ ใช้จัดอันดับ · <Icon name="bulb" size={14} /> คำใบ้ = จำนวนข้อที่เปิด · เลื่อนดูทั้ง {rows.length} แถว
        </span>
        <span>กรอบประ = ทำถูกหลังใช้คำใบ้ · ไม่เสร็จ = เริ่มแล้วไม่ได้ผลก่อนปิดด่าน · ค่าว่าง = ไม่ได้ทำ · – = ยังไม่ส่งข้อสอบ</span>
      </div>
    </section>
  );
}
