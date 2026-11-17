"use client";
/**
 * ชิ้นส่วนหน้าจอของคะแนนด่านและคำใบ้ (การ์ด Dev 7c; แบบ design/r3-hints/student/03-result, 05-answers) — แสดงผลจากโมเดลใน score-logic เท่านั้น
 */
import { Icon } from "@/ui/icons";
import type { AnswerHintBox, ResultHintPanel, ScoreCardModel } from "./score-logic";

export function ScoreCard({ m }: { m: ScoreCardModel }) {
  return (
    <div className="sc-card" role="group" aria-label="คะแนนด่าน" data-testid="score-card" data-hinted={m.hinted ? "1" : "0"}>
      <span className="lbl">คะแนนด่านนี้</span>
      <span className="v">
        <span data-testid="score-value">{m.score}</span>
        <small>จาก 100</small>
      </span>
      <div className="sc-two">
        <div>
          <span className="k">คะแนนความคิด</span>
          <b data-testid="score-cog">{m.cognitive}</b>
          {m.cognitiveBefore ? <span className="b4">{m.cognitiveBefore}</span> : null}
        </div>
        <div>
          <span className="k">คะแนนทักษะปฏิบัติ</span>
          <b data-testid="score-proc">{m.procedural}</b>
          {m.proceduralBefore ? <span className="b4">{m.proceduralBefore}</span> : null}
        </div>
      </div>
      <p className="sc-f" data-testid="score-formula">
        {m.formula}
      </p>
      {m.noHint ? (
        <p className="sc-f" data-testid="score-nohint">
          {m.noHint}
        </p>
      ) : null}
    </div>
  );
}

/** แผงคำใบ้ที่ใช้ในครั้งที่ทำนี้ (หน้าผล) — เรียกชื่อเฉพาะข้อที่ได้คะแนนแล้ว */
export function ResultHints({ m }: { m: ResultHintPanel }) {
  return (
    <div className="dd" role="group" aria-label="คำใบ้ที่ใช้" data-testid="result-hints" data-count={m.count}>
      <h3>
        <Icon name="bulb" size={20} />
        {m.title}
      </h3>
      {m.rows.map((r) => (
        <div className="row" key={r.rowId} data-testid="result-hint-row">
          <div>
            <div className="nm">{r.name}</div>
            <div className="lv3">{r.level}</div>
          </div>
          <div className="cut">
            {r.cut}
            <small>{r.remain}</small>
          </div>
        </div>
      ))}
      {m.hiddenNote ? (
        <p className="none" data-testid="result-hint-hidden">
          {m.hiddenNote}
        </p>
      ) : null}
      {m.total ? (
        <div className="sum" data-testid="result-hint-sum">
          <span>คะแนนข้อที่ถูกหักรวม</span>
          <span>{m.total}</span>
        </div>
      ) : null}
      {m.carriedNote ? (
        <p className="none" data-testid="result-hint-carried">
          {m.carriedNote}
        </p>
      ) : null}
      {m.none ? (
        <p className="none" data-testid="result-hint-none">
          {m.none}
        </p>
      ) : null}
    </div>
  );
}

/** กล่อง "คำใบ้ที่เธอเปิดในด่านนี้" ในเฉลย (หลังครูปิดด่าน เรียกชื่อข้อได้) */
export function AnswerHints({ box }: { box: AnswerHintBox }) {
  return (
    <div className="sec" data-testid="answers-hints" data-count={box.count}>
      <h2 className="h3">
        คำใบ้ที่เธอเปิดในด่านนี้{" "}
        {box.count > 0 ? (
          <span className="pill-h">
            <Icon name="bulb" size={14} />
            {box.count} ข้อ
          </span>
        ) : null}
      </h2>
      <div className="dd">
        {box.none ? <p className="none">{box.none}</p> : null}
        {box.rows.map((r) => (
          <div className="row" key={r.rowId} data-testid="answers-hint-row">
            <div>
              <div className="nm">{r.name}</div>
              <div className="lv3">{r.level}</div>
            </div>
            <div className="cut">
              {r.cut}
              <small>{r.remain}</small>
            </div>
          </div>
        ))}
        {box.sumLabel && box.sumValue ? (
          <div className="sum">
            <span>{box.sumLabel}</span>
            <span>{box.sumValue}</span>
          </div>
        ) : null}
        {box.footer ? <p className="none">{box.footer}</p> : null}
      </div>
    </div>
  );
}
