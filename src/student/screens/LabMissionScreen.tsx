"use client";
/**
 * หน้าจอด่าน 1-4 (หัวข้อ 5.1 ความเข้มข้นของสารละลาย):
 * ขั้นที่ 1 วิเคราะห์แนวคิดและความหมายหน่วย (Cognitive) → ขั้นที่ 2 ต่อบล็อกแฟกเตอร์เปลี่ยนหน่วย (Procedural) → ยืนยันส่งผล → หน้าผล
 * ทุกการกระทำและสถานะหน้าจอบันทึกลงครั้งที่ทำทันที → รีเฟรชแล้วทำต่อจากจุดเดิม
 */
import { useMemo, useState } from "react";
import { createRng, getMission, shuffle } from "@/core";
import type { MissionId } from "@/core";
import { useStudent } from "../context";
import { finishAttempt, recordAction, withCalc, withUi } from "../attempts";
import { FactorLabBuilder } from "../lab/FactorLabBuilder";
import { BUILDER_DATA } from "../lab/builder-data";
import { buildCalcSubmission, fmtOwn, ownValueOf, restoreBuilderState } from "../lab/builder-logic";
import { ConfirmSheet, GoalStrip, LabHeader, Sub } from "../lab/parts";
import { activeClosing } from "../closing-logic";
import { useMissionAttempts } from "../lab/use-attempts";
import { ResultScreen } from "./ResultScreen";

const GOAL_UI: Record<MissionId, { label: string; strong: string; sub: string }> = {
  1: { label: "เป้าหมายด่าน 1", strong: "ร้อยละ (%w/w) & ppm", sub: "วิเคราะห์ความหมายและหามวลซูโครสในสารละลาย 20 %w/w" },
  2: { label: "เป้าหมายด่าน 2", strong: "โมลาริตี (mol/L)", sub: "หาความเข้มข้น NaOH 8.0 g ในสารละลาย 400 mL" },
  3: { label: "เป้าหมายด่าน 3", strong: "โมแลลิตี & เศษส่วนโมล", sub: "หาความเข้มข้นกลูโคส 36 g ในน้ำ 500 g (mol/kg)" },
  4: { label: "เป้าหมายด่าน 4", strong: "เปลี่ยนหน่วยความเข้มข้น", sub: "แปลง HNO3 12.6 %w/w (d = 1.20 g/mL) เป็น mol/L" },
};

export function LabMissionScreen({ mission }: { mission: MissionId }) {
  return <LabMission key={mission} mission={mission} />;
}

function LabMission({ mission }: { mission: MissionId }) {
  const { session, room, now } = useStudent();
  const def = getMission(mission);
  const data = BUILDER_DATA[mission];
  const at = useMissionAttempts(mission, { view: "concept" });
  const [confirming, setConfirming] = useState(false);
  const { current, result, commit, patchUi, latest, startNew } = at;

  const attemptNo = current?.attemptNo ?? 1;
  const shuffledQuestions = useMemo(
    () =>
      def.conceptQuestions.map((q) => ({
        ...q,
        options: shuffle(q.options, createRng(`${session.roomId}:${session.studentNumber}:m${mission}:${q.id}:${attemptNo}`)),
      })),
    [def.conceptQuestions, session.roomId, session.studentNumber, mission, attemptNo],
  );

  if (!current && result) {
    return (
      <ResultScreen
        attempt={result}
        canRepeat={activeClosing(room) === null && !room.closedMissions.includes(mission)}
        onRepeat={() => startNew({ ui: { view: "concept" } })}
      />
    );
  }
  if (!current) {
    return (
      <section className="screen" data-active aria-busy="true" aria-label="กำลังเปิดด่าน">
        <div className="col">
          <p className="sub">กำลังเปิดด่าน</p>
        </div>
      </section>
    );
  }

  const uiBag = current.ui ?? {};
  const bstate = restoreBuilderState(data, uiBag.builder);
  const view: "concept" | "builder" = uiBag.view === "builder" ? "builder" : "concept";
  const player = `เลขที่ ${session.studentNumber}`;
  const ownValue = ownValueOf(data, bstate);

  // คำตอบแนวคิดที่เลือกไว้ล่าสุด (อ่านจาก actions ของครั้งที่ทำ)
  const selectedConcepts: Record<string, string> = {};
  for (const act of current.actions) {
    if (act.type === "select-concept") selectedConcepts[act.questionId] = act.optionId;
  }
  const allConceptsAnswered = def.conceptQuestions.every((q) => Boolean(selectedConcepts[q.id]));

  if (view === "concept") {
    return (
      <section className="screen" data-active aria-label={`${def.shortTitleTh} วิเคราะห์แนวคิด`} data-testid="mission-concept">
        <LabHeader title={def.shortTitleTh} line={`${player} ครั้งที่ ${current.attemptNo} · ขั้นที่ 1/2`} hintMission={mission} />
        <GoalStrip goal={GOAL_UI[mission]} />
        <div className="col" style={{ gap: 14, paddingBottom: 24 }}>
          {shuffledQuestions.map((q, qi) => (
            <div key={q.id} className="slip" role="group" aria-label={`ข้อ ${qi + 1}`} style={{ gap: 8 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: "var(--text-md)", lineHeight: 1.45 }}>
                {qi + 1}. <Sub text={q.promptTh} />
              </p>
              <div className="opts" role="radiogroup" aria-label={q.promptTh}>
                {q.options.map((opt, oi) => {
                  const checked = selectedConcepts[q.id] === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className="opt"
                      role="radio"
                      aria-checked={checked}
                      data-concept-q={q.id}
                      data-concept-opt={opt.id}
                      onClick={() => {
                        const c = latest();
                        if (!c || !c.inProgress) return;
                        commit(recordAction(c, { type: "select-concept", questionId: q.id, optionId: opt.id }, now()));
                      }}
                      style={{ minHeight: 48, padding: "8px 12px" }}
                    >
                      <span className="mk">{"กขคง"[oi]}</span>
                      <span className="tx">
                        <Sub text={opt.textTh} />
                      </span>
                      <svg className="ck" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M5 13l4 4 10-10" />
                      </svg>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <p className="hint" style={{ margin: 0 }}>
            ลำดับตัวเลือกแต่ละเครื่องไม่เหมือนกัน · ระบบยังไม่บอกถูกผิดจนกว่าจะส่งผลด่านนี้
          </p>
          <button
            className="act primary wide"
            type="button"
            data-testid="to-builder"
            disabled={!allConceptsAnswered}
            onClick={() => patchUi({ view: "builder" })}
            style={{ justifyContent: "center", minHeight: 50 }}
          >
            {allConceptsAnswered ? "ไปขั้นที่ 2 คำนวณด้วยแฟกเตอร์" : `ตอบแนวคิดให้ครบก่อน (${Object.keys(selectedConcepts).length}/${def.conceptQuestions.length})`}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="screen" data-active aria-label={`${def.shortTitleTh} ต่อบล็อกแฟกเตอร์`} data-testid="mission-builder">
      <FactorLabBuilder
        data={data}
        state={bstate}
        onState={(s) => {
          const c = latest();
          if (!c || !c.inProgress) return;
          commit(withCalc(withUi(c, { builder: s }), buildCalcSubmission(data, s)));
        }}
        header={
          <LabHeader
            title={def.shortTitleTh}
            line={`${player} ครั้งที่ ${current.attemptNo} · ขั้นที่ 2/2`}
            backLabel="กลับไปดูแนวคิด"
            onBack={() => patchUi({ view: "concept" })}
            hintMission={mission}
          />
        }
        onEnter={() => setConfirming(true)}
      />
      {confirming ? (
        <ConfirmSheet
          title="ยืนยันส่งผลด่านนี้"
          detail={`คำตอบที่คำนวณได้: ${fmtOwn(ownValue, def.answerUnit)} · ตอบแนวคิดครบ ${def.conceptQuestions.length} ข้อแล้ว`}
          stay="กลับไปตรวจ"
          go="ยืนยันส่งผล"
          onStay={() => setConfirming(false)}
          onGo={() => {
            setConfirming(false);
            const c = latest();
            if (!c || !c.inProgress) return;
            const calc = buildCalcSubmission(data, restoreBuilderState(data, c.ui?.builder));
            commit(finishAttempt(withCalc(c, calc), now()));
          }}
        />
      ) : null}
    </section>
  );
}
