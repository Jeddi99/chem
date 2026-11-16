"use client";
/**
 * ด่านแล็บ 2-4: ต่อบล็อก (FactorLabBuilder) → โต๊ะแล็บ (LabBench) → ยืนยันส่งผล → หน้าผล (ResultScreen)
 * ข้อมูลของด่านอยู่ใน builder-data.ts / MISSION_UI — ด่าน 3-4 (การ์ด Dev 2c) เพิ่มข้อมูลโดยไม่แก้ไฟล์นี้มาก
 * ทุกการกระทำและสถานะหน้าจอบันทึกลงครั้งที่ทำทันที (attempt.ui.view/builder/bench) → รีเฟรชแล้วทำต่อจากจุดเดิม
 */
import { useState } from "react";
import { useStudent } from "../context";
import { finishAttempt, labOf, recordAction } from "../attempts";
import { FactorLabBuilder } from "../lab/FactorLabBuilder";
import { LabBench } from "../lab/LabBench";
import { BUILDER_DATA } from "../lab/builder-data";
import { buildCalcSubmission, fmtOwn, ownValueOf, restoreBuilderState } from "../lab/builder-logic";
import { ClosingBanner, ConfirmSheet, LabHeader } from "../lab/parts";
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

export function LabMissionScreen({ mission, closing }: { mission: 2 | 3 | 4; closing: { endsAtMs: number } | null }) {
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
  return <LabMission key={mission} mission={mission} closing={closing} />;
}

function LabMission({ mission, closing }: { mission: 2 | 3 | 4; closing: { endsAtMs: number } | null }) {
  const ctx = useStudent();
  const { session, room, now } = ctx;
  const data = BUILDER_DATA[mission]!;
  const mui = MISSION_UI[mission];
  const at = useMissionAttempts(mission, { view: "builder" });
  const [confirming, setConfirming] = useState(false);
  const { current, result, commit, patchUi, latest, startNew } = at;

  const banner = closing ? <ClosingBanner mission={mission} endsAtMs={closing.endsAtMs} /> : null;

  // ทำจบแล้ว → หน้าผล (ทุกด่านใช้ร่วม)
  if (!current && result) {
    return (
      <ResultScreen
        attempt={result}
        canRepeat={!closing && !room.closedMissions.includes(mission)}
        onRepeat={() => startNew({ ui: { view: "builder" } })}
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
  const view: "builder" | "bench" | "review" = over ? "bench" : rawView === "bench" || rawView === "review" ? rawView : "builder";
  const player = `เลขที่ ${session.studentNumber}`;
  const ownValue = ownValueOf(data, bstate);

  if (view === "builder" || view === "review") {
    const review = view === "review";
    return (
      <section className="screen" data-active aria-label={`${mui.title} ต่อบล็อก`} data-testid="mission-builder">
        <FactorLabBuilder
          data={data}
          state={bstate}
          onState={(s) => patchUi({ builder: s })}
          readOnly={review}
          header={<LabHeader title={mui.title} line={review ? `${player} คำนวณก่อนเข้าแล็บ ครั้งที่ ${current.attemptNo}` : `${player} คำนวณก่อนเข้าแล็บ`} onBack={review ? () => patchUi({ view: "bench" }) : undefined} backLabel="กลับโต๊ะแล็บ" />}
          banner={banner}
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
      banner={banner}
      onSubmitRequest={() => setConfirming(true)}
      onDiscard={() => startNew({ keepCalc: true, ui: { view: "bench", builder: uiBag.builder } })}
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
