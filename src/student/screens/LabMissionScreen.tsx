"use client";
/**
 * ด่านแล็บ 2-4: ต่อบล็อก (FactorLabBuilder) → โต๊ะแล็บ (LabBench) → ยืนยันส่งผล → หน้าผล (ResultScreen)
 * ข้อมูลของด่านอยู่ใน builder-data.ts / MISSION_UI — ด่าน 3-4 (การ์ด Dev 2c) เพิ่มข้อมูลโดยไม่แก้ไฟล์นี้มาก
 * ทุกการกระทำและสถานะหน้าจอบันทึกลงครั้งที่ทำทันที (attempt.ui.view/builder/bench) → รีเฟรชแล้วทำต่อจากจุดเดิม
 */
import { useMemo, useState } from "react";
import { createRng, shuffle } from "@/core";
import { STAGE4_PLANS } from "@/content/addendum";
import { useStudent } from "../context";
import { finishAttempt, labOf, recordAction, recordActions } from "../attempts";
import { FactorLabBuilder } from "../lab/FactorLabBuilder";
import { LabBench } from "../lab/LabBench";
import { PlanView } from "../lab/PlanView";
import { BUILDER_DATA } from "../lab/builder-data";
import { buildCalcSubmission, fmtOwn, ownValueOf, restoreBuilderState } from "../lab/builder-logic";
import { planActions, readPlan } from "../lab/mission4";
import { ConfirmSheet, GoalStrip, LabHeader } from "../lab/parts";
import { activeClosing } from "../closing-logic";
import { useMissionAttempts } from "../lab/use-attempts";
import { ResultScreen } from "./ResultScreen";
import { withCalc, withUi } from "../attempts";

interface MissionUi {
  title: string;
  goal: { label: string; strong: string; sub: string };
  ownLabel: string;
  ownUnit: string;
}

const MISSION_UI: Record<2 | 3 | 4, MissionUi> = {
  2: { title: "ด่าน 2 เตรียม NaCl", goal: { label: "เป้าหมายของด่าน", strong: "NaCl 0.40 mol/L", sub: "ปริมาตร 100 mL จากผลึก" }, ownLabel: "มวลที่เธอคำนวณ", ownUnit: "g" },
  3: { title: "ด่าน 3 เจือจาง NaCl", goal: { label: "เป้าหมายของด่าน", strong: "NaCl 0.040 mol/L", sub: "100 mL จาก 0.4001 mol/L" }, ownLabel: "ปิเปตต์ที่เธอคำนวณ", ownUnit: "mL" },
  4: { title: "ด่าน 4 เตรียม KMnO4", goal: { label: "เป้าหมายของด่าน", strong: "KMnO4 0.003 mol/L", sub: "75 mL จาก 0.050 mol/L" }, ownLabel: "สารตั้งต้นที่เธอคำนวณ", ownUnit: "mL" },
};

export function LabMissionScreen({ mission }: { mission: 2 | 3 | 4 }) {
  if (!BUILDER_DATA[mission]) {
    return (
      <section className="screen" data-active aria-label="ด่านแล็บ">
        <div className="col">
          <h1 className="h1">{MISSION_UI[mission].title}</h1>
          <p className="lead">ด่านนี้ยังไม่เปิดให้เล่นในรุ่นนี้</p>
        </div>
      </section>
    );
  }
  return <LabMission key={mission} mission={mission} />;
}

function LabMission({ mission }: { mission: 2 | 3 | 4 }) {
  const ctx = useStudent();
  const { session, room, now } = ctx;
  const data = BUILDER_DATA[mission]!;
  const mui = MISSION_UI[mission];
  const at = useMissionAttempts(mission, { view: mission === 4 ? "plan" : "builder" });
  const [confirming, setConfirming] = useState(false);
  const { current, result, commit, patchUi, latest, startNew } = at;
  // ด่าน 4: ตัวเลือกแผนสลับต่อผู้เล่นด้วย seed (ไม่เน้นข้อใด) — hook ต้องอยู่ก่อน early return
  const planOptions = useMemo(() => shuffle(STAGE4_PLANS, createRng(`${session.roomId}:${session.studentNumber}:m4:plans`)).map((p) => ({ id: p.id, textTh: p.textTh })), [session.roomId, session.studentNumber]);
  const firstView = mission === 4 ? "plan" : "builder";

  // ทำจบแล้ว → หน้าผล (ทุกด่านใช้ร่วม)
  if (!current && result) {
    return (
      <ResultScreen
        attempt={result}
        canRepeat={activeClosing(room) === null && !room.closedMissions.includes(mission)}
        onRepeat={() => startNew({ ui: { view: firstView } })}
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
  const over = at.redo !== null; // เกินขีดแล้ว รอเททิ้งทำใหม่
  const rawView = uiBag.view;
  const view: "plan" | "builder" | "bench" | "review" = over ? "bench" : mission === 4 && rawView === "plan" ? "plan" : rawView === "bench" || rawView === "review" ? rawView : "builder";
  const player = `เลขที่ ${session.studentNumber}`;
  const ownValue = ownValueOf(data, bstate);
  const plan = readPlan(uiBag.plan);

  if (view === "plan") {
    return (
      <section className="screen" data-active aria-label={`${mui.title} วางแผน`} data-testid="mission-plan">
        <PlanView
          header={<LabHeader title={mui.title} line={`${player} วางแผนก่อนคำนวณ`} hintMission={mission} />}
          goalStrip={<GoalStrip goal={mui.goal} />}
          options={planOptions}
          value={plan}
          onChange={(id) => patchUi({ plan: id })}
          onConfirm={() => {
            const c = latest();
            if (!c || !plan) return;
            // แผน → ภาชนะสุดท้ายตัวแรกของครั้งที่ทำ (ดู lab/mission4.ts)
            commit(recordActions(withUi(c, { view: "builder", plan }), planActions(plan), now()));
          }}
        />
      </section>
    );
  }

  if (view === "builder" || view === "review") {
    const review = view === "review";
    return (
      <section className="screen" data-active aria-label={`${mui.title} ต่อบล็อก`} data-testid="mission-builder">
        <FactorLabBuilder
          data={data}
          state={bstate}
          onState={(s) => {
            // ที่ที่เก็บต้องเห็นสิ่งที่ต่อไว้ ณ ตอนนี้ (ด่าน 2-4 ที่ยังต่อไม่เสร็จก็ส่งเท่าที่ต่อไว้) เพื่อให้ระบบเลือกข้อคำใบ้จากสถานะจริง — ไม่ใช่ตัวส่งผล (ผลคิดตอนกดส่งผลจากครั้งที่ทำเต็ม)
            const c = latest();
            if (!c) return;
            if (review) return patchUi({ builder: s });
            commit(withCalc(withUi(c, { builder: s }), buildCalcSubmission(data, s)));
          }}
          readOnly={review}
          header={<LabHeader title={mui.title} line={review ? `${player} คำนวณก่อนเข้าแล็บ ครั้งที่ ${current.attemptNo}` : `${player} คำนวณก่อนเข้าแล็บ`} onBack={review ? () => patchUi({ view: "bench" }) : undefined} backLabel="กลับโต๊ะแล็บ" hintMission={mission} />}
          onEnter={() => {
            const c = latest();
            if (!c) return;
            if (review) return patchUi({ view: "bench" });
            commit(withUi(withCalc(c, buildCalcSubmission(data, bstate)), { view: "bench" }));
          }}
        />
      </section>
    );
  }

  const lab = labOf(current);
  const benchUi = (uiBag.bench && typeof uiBag.bench === "object" ? uiBag.bench : {}) as Record<string, unknown>;

  return (
    <LabBench
      mission={mission}
      lab={lab}
      ui={benchUi}
      onUi={(patch) => {
        const c = latest();
        if (!c) return;
        const prev = c.ui?.bench && typeof c.ui.bench === "object" ? (c.ui.bench as Record<string, unknown>) : {};
        commit(withUi(c, { bench: { ...prev, ...patch } }));
      }}
      dispatch={(action) => {
        const c = latest();
        if (c && c.inProgress) commit(recordAction(c, action, now()));
      }}
      title={mui.title}
      subtitle={`${player} ครั้งที่ ${current.attemptNo}`}
      goal={mui.goal}
      own={{ label: mui.ownLabel, value: fmtOwn(ownValue, mui.ownUnit) }}
      ownValue={ownValue}
      onSubmitRequest={() => setConfirming(true)}
      onDiscard={() => startNew({ keepCalc: true, ui: { view: "bench", builder: uiBag.builder, plan: uiBag.plan }, actions: planActions(plan) })}
      onExit={() => patchUi({ view: "review" })}
      overlay={
        confirming && !over ? (
          <ConfirmSheet
            title="ส่งผลครั้งนี้ตอนนี้ใช่ไหม"
            detail="ส่งแล้วครั้งนี้จบ แก้ไม่ได้ จะทำด่านนี้ซ้ำอีกครั้งก็ได้ ทุกครั้งถูกเก็บ"
            stay="ยังไม่ส่ง ทำต่อ"
            go="ส่งผล"
            onStay={() => setConfirming(false)}
            onGo={() => {
              const c = latest();
              setConfirming(false);
              if (c && c.inProgress) commit(finishAttempt(c, now()));
            }}
          />
        ) : null
      }
    />
  );
}
