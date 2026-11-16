"use client";
/** มุมมอง "คะแนนรายบุคคล": แถวละ 1 เลขที่ (ไม่มีชื่อ) ครั้งแรก/ครั้งดีสุด ต่อด่าน — ด่านที่ไม่ได้ทำเป็นค่าว่าง ต่างจาก "ไม่เสร็จ" */
import { ERROR_CODE_INFO, MISSION_IDS } from "@/core";
import { DOMAIN_META } from "./model";
import { RIcon } from "./icons";
import type { AttemptView, IndividualRow, MissionCell } from "./model";

const MAX_CHIPS = 3;
const fmtScore = (n: number): string => String(Number.isInteger(n) ? n : Number(n.toFixed(1)));

function MissionCells({ cell, mission, studentNumber }: { cell: MissionCell; mission: number; studentNumber: number }) {
  const id = `r${studentNumber}-m${mission}`;
  switch (cell.kind) {
    case "score":
      return (
        <>
          <td className="n l" data-testid={`${id}-cog`}>
            {fmtScore(cell.cognitive as number)}
          </td>
          <td className="n" data-testid={`${id}-proc`}>
            {fmtScore(cell.procedural as number)}
          </td>
        </>
      );
    case "incomplete":
      return (
        <td className="ce l" colSpan={2} data-testid={`${id}-state`} data-state="incomplete">
          <span className="pill warn">ไม่เสร็จ</span>
        </td>
      );
    case "working":
      return (
        <td className="ce l" colSpan={2} data-testid={`${id}-state`} data-state="working">
          <span className="pill no">กำลังทำ</span>
        </td>
      );
    case "blank":
      return (
        <td className="ce l na" colSpan={2} data-testid={`${id}-state`} data-state="blank">
          ค่าว่าง
        </td>
      );
  }
}

function Codes({ codes }: { codes: IndividualRow["codes"] }) {
  const shown = codes.slice(0, MAX_CHIPS);
  const rest = codes.length - shown.length;
  return (
    <div className="codes" title={codes.join(", ")} data-testid="codes">
      {shown.map((c) => (
        <span key={c} className={`tag3 ${DOMAIN_META[ERROR_CODE_INFO[c].domain].letter}`}>
          {c}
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
          <colgroup>
            <col style={{ width: 70 }} />
            <col style={{ width: 72 }} />
            <col style={{ width: 84 }} />
            {MISSION_IDS.flatMap((m) => [<col key={`${m}a`} style={{ width: 94 }} />, <col key={`${m}b`} style={{ width: 94 }} />])}
            <col />
          </colgroup>
          <thead>
            <tr className="g">
              <th rowSpan={2} className="n" style={{ borderLeft: 0 }}>
                เลขที่ <RIcon name="sort" size={16} />
              </th>
              <th colSpan={2}>สอบ (จาก 10)</th>
              {MISSION_IDS.map((m) => (
                <th key={m} colSpan={2}>
                  ด่าน {m}
                </th>
              ))}
              <th rowSpan={2} className="l">
                ข้อผิดพลาดที่พบ (ครั้งแรก ทุกด่าน)
              </th>
            </tr>
            <tr className="s">
              <th className="n l">ก่อน</th>
              <th className="n">หลัง</th>
              {MISSION_IDS.flatMap((m) => [
                <th key={`${m}c`} className="n l">
                  Cognitive
                </th>,
                <th key={`${m}p`} className="n">
                  Procedural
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
                  <Codes codes={r.codes} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tfoot">
        <span>
          แสดงคะแนน {view === "first" ? "ครั้งแรก" : "ครั้งดีสุด"} ของแต่ละด่าน (Cognitive, Procedural เต็ม 100) เรียงตามเลขที่ เลื่อนดูทั้ง {rows.length} แถว
        </span>
        <span>ไม่เสร็จ = เริ่มแล้วไม่ได้ผลก่อนปิดด่าน, ค่าว่าง = ไม่ได้ทำ, – = ยังไม่ส่งข้อสอบ</span>
      </div>
    </section>
  );
}
