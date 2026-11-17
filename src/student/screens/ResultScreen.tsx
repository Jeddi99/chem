"use client";
/**
 * หน้าผลหลังจบครั้งที่ทำ (ใช้ร่วมทุกด่าน) — แบบ student/04 สถานะ 6, 03 สถานะ 4/4b, 05, 06
 * ใบรายงานผล + เทียบเป้าหมาย + คำใบ้ 3 ด้าน (คำและไอคอน ยังไม่เฉลย) + ล็อกเฉลยจนครูปิดด่าน + ปุ่มทำซ้ำ (ซ่อนเมื่อครูปิด/กำลังปิดด่าน)
 */
import { Icon } from "@/ui/icons";
import { FEATURE_FLAGS } from "@/content/feature-flags";
import { useStudent } from "../context";
import { MISSION_TITLE, buildResultModel } from "../result-logic";
import type { HintRow } from "../result-logic";
import type { StoredAttempt } from "@/store";
import { LabHeader, Sub } from "../lab/parts";
import { ScoreCard, ResultHints } from "../score-parts";
import { buildResultHintPanel, buildScoreCard } from "../score-logic";
import { XrayEntry } from "../xray/xray-entry";

function Hint({ row }: { row: HintRow }) {
  return (
    <div className="hint-row" data-hint={row.kind}>
      <span className="t">{row.label}</span>
      {row.kind === "ok" ? (
        <span className="badge ok">
          <Icon name="check" size={14} sw={3} />
          ผ่าน
        </span>
      ) : row.kind === "look" ? (
        <span className="badge look">ควรทบทวน</span>
      ) : (
        <span className="badge" style={{ background: "var(--card-2)", color: "var(--ink-2)", border: "1px solid var(--rule)" }}>
          ยังไม่มีผลด้านนี้
        </span>
      )}
    </div>
  );
}

export function ResultScreen(props: {
  /** ครั้งที่จบมีผล (status "completed") */
  attempt: StoredAttempt;
  /** ครูปิดด่านแล้วหรือกำลังนับถอยหลังปิด → ไม่แสดงปุ่มทำซ้ำ */
  canRepeat: boolean;
  onRepeat: () => void;
  /** ปุ่มย้อนที่หัวจอ (ไม่ส่ง = ไม่แสดงปุ่ม) */
  onExit?: () => void;
}) {
  const { attempt, canRepeat, onRepeat, onExit } = props;
  const { session, standings, hintOpens } = useStudent();
  const model = buildResultModel(attempt, standings?.byMission[attempt.mission]);
  const card = buildScoreCard(attempt);
  const panel = buildResultHintPanel(attempt, hintOpens);
  const title = MISSION_TITLE[attempt.mission];
  return (
    <section className="screen" data-active aria-label={`${title} ผลครั้งที่ ${attempt.attemptNo}`} data-testid="result">
      <LabHeader title={title} line={`เลขที่ ${session.studentNumber} ผลหลังจบครั้งที่ทำ`} onBack={onExit} />
      <div className="res-wrap">
        <ScoreCard m={card} />
        <ResultHints m={panel} />
        <div className="slip" role="group" aria-label="ใบรายงานผล">
          <h2>{model.title}</h2>
          <p className="sub">
            <Sub text={model.sub} />
          </p>
          <div className="big">
            <span className="v" data-testid="result-value">
              {model.big}
            </span>
            <span className="u">{model.unit}</span>
          </div>
          <div className="cmp-l">
            <span>{model.targetLabel}</span>
          </div>
          <div className="cmp" aria-hidden="true">
            <div className="track" />
            <div className="tgt" />
            <div className="got" style={{ left: `${model.pos.toFixed(1)}%` }} />
          </div>
          <div className="cmp-l">
            <span>ต่ำกว่า</span>
            <span>เป้าหมาย</span>
            <span>สูงกว่า</span>
          </div>
          <dl className="facts" data-testid="result-facts">
            {model.facts.map(([k, v]) => (
              <div key={k} style={{ display: "contents" }}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="hint" style={{ marginTop: 8 }} data-testid="result-rank-note">
            อันดับจัดตามคะแนนด่าน ใช้ครั้งที่ได้คะแนนด่านสูงสุดของเธอ
          </p>
        </div>
        <div className="hints" aria-label="ภาพรวมรายด้าน" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {model.hints.map((h) => (
            <Hint key={h.label} row={h} />
          ))}
        </div>
        {FEATURE_FLAGS.xray && (attempt.mission === 3 || attempt.mission === 4) ? <XrayEntry mission={attempt.mission} /> : null}
        <div className="locked">
          <Icon name="lock" size={20} />
          <span>เฉลยเต็มจะเปิดเมื่อครูปิดด่าน</span>
        </div>
        <div className="res-cta">
          {canRepeat ? (
            <>
              <button className="act primary" type="button" data-testid="repeat" onClick={onRepeat}>
                ทำซ้ำด่านนี้
              </button>
              <p className="hint" style={{ textAlign: "center" }} data-testid="repeat-note">
                {panel.count > 0 ? "ทำซ้ำได้ คำใบ้ที่เปิดแล้วยังนับในทุกครั้งที่ทำด่านนี้" : "ทำซ้ำได้ ทุกครั้งถูกเก็บ"}
              </p>
            </>
          ) : (
            <p className="sub" role="status" style={{ textAlign: "center" }}>
              ครูปิดด่านนี้แล้ว หรือกำลังปิดด่าน จึงทำซ้ำไม่ได้
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
