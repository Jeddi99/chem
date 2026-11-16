"use client";
/**
 * จบเกม (แบบ student/09-finish) — อันดับรวม 4 ด่านของผู้เล่นคนนี้เท่านั้น + ตารางรายด่าน + ผลรวม/เวลารวม
 * ต่างจากแบบตามคำตอบเจ้าของ (handoffs/OWNER_UX_R2_APPROVAL.md): ผู้เล่นที่ขาดด่านมีอันดับรวม โดยด่านที่ขาดนับ 0 พร้อมข้อความบอก
 * ไม่แสดงคะแนนสอบก่อน/หลังเรียน
 */
import type { MissionId } from "@/core";
import { useStudent } from "../context";
import { buildFinishModel } from "../finish-logic";
import { BIG_BTN_STYLE, PlainHeader } from "../ui";

export function FinishScreen(props: { onOpenAnswers: (m: MissionId) => void }) {
  const { onOpenAnswers } = props;
  const { session, standings, attempts } = useStudent();
  const head = <PlainHeader title="จบเกม" line={`เลขที่ ${session.studentNumber} ห้อง ${session.classroom}`} />;
  if (!standings) {
    return (
      <section className="screen" data-active aria-busy="true" aria-label="จบเกม กำลังคำนวณอันดับ" data-testid="finish-loading">
        {head}
        <div className="col">
          <p className="lead">กำลังคำนวณอันดับ</p>
        </div>
      </section>
    );
  }
  const m = buildFinishModel(session.studentNumber, standings, attempts);
  return (
    <section className="screen" data-active aria-label="จบเกม" data-testid="finish" data-missing={m.missing.length}>
      {head}
      <div className="col">
        <div className="rank-card" data-testid="finish-rank" style={m.podium ? { background: "var(--accent-soft)", borderColor: "var(--accent)" } : undefined}>
          <span className="lbl" style={{ fontSize: "var(--text-sm)", color: m.podium ? "var(--ink-2)" : "var(--muted)" }}>
            {m.rankLabel}
          </span>
          <span className="v" data-testid="finish-rank-value" style={m.bigIsText ? { fontSize: "2rem", lineHeight: 1.2 } : undefined}>
            {m.big}
            {m.bigSuffix ? <small>{m.bigSuffix}</small> : null}
          </span>
          <span className="sub" style={m.podium ? { color: "var(--ink)" } : undefined}>
            {m.podiumLine ?? m.sub}
          </span>
        </div>
        {m.missingNote ? (
          <div className="note" role="note" data-testid="finish-missing-note">
            <span style={{ flex: 1 }}>{m.missingNote}</span>
          </div>
        ) : null}
        <table className="tbl" data-testid="finish-table">
          <caption className="sr">ผลรายด่านของเลขที่ {session.studentNumber}</caption>
          <thead>
            <tr>
              <th scope="col">ด่าน</th>
              <th scope="col">ความแม่นยำ</th>
              <th scope="col">อันดับด่าน</th>
              <th scope="col">ครั้งที่ทำ</th>
            </tr>
          </thead>
          <tbody>
            {m.rows.map((r) =>
              r.kind === "result" ? (
                <tr key={r.mission} data-row={r.kind}>
                  <td>{r.name}</td>
                  <td>{r.accuracy}</td>
                  <td>{r.rank}</td>
                  <td>{r.tries}</td>
                </tr>
              ) : (
                <tr key={r.mission} data-row={r.kind}>
                  <td>{r.name}</td>
                  <td className="na" colSpan={3}>
                    {r.note}
                  </td>
                </tr>
              ),
            )}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>{m.totalLabel}</td>
              <td colSpan={2} data-testid="finish-total">
                {m.totalValue}
              </td>
            </tr>
            {m.timeLabel ? (
              <tr>
                <td colSpan={2}>{m.timeLabel}</td>
                <td colSpan={2}>{m.timeValue}</td>
              </tr>
            ) : null}
          </tfoot>
        </table>
        <p className="sub">{m.rule}</p>
        <button className="act primary wide push" type="button" style={BIG_BTN_STYLE} data-testid="finish-answers" onClick={() => onOpenAnswers(m.answersStart)}>
          {m.answersLabel}
        </button>
      </div>
    </section>
  );
}
