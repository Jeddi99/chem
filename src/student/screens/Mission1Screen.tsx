"use client";
/**
 * ด่าน 1: เลือกอุปกรณ์ตวง NaCl 10.00 mL (ปิเปตต์ vs บีกเกอร์) → เลือกเหตุผล → อ่านท้องน้ำเทียบขีด → ผล — แบบ student/03
 * เหตุผลใช้ docs/CONTENT-ADDENDUM (src/content/addendum.ts) สลับลำดับต่อผู้เล่นด้วย seed; ไม่มีเลขลำดับ/นาฬิกา/ชื่อนักเรียน
 * การกระทำที่บันทึก: select-reason (ยืนยันเหตุผล) → measure-liquid (ยืนยันปริมาตร) → finish; คะแนนมาจาก core `scoreAttempt`
 */
import { useMemo, useRef } from "react";
import { createRng, shuffle } from "@/core";
import { STAGE1_REASONS, STAGE1_REASON_QUESTION } from "@/content/addendum";
import { useStudent } from "../context";
import { finishAttempt, recordAction } from "../attempts";
import { PipetteView } from "../lab/PipetteView";
import { ClosingBanner, GoalStrip, LabHeader, SceneView, useOverlayLock } from "../lab/parts";
import { startPip } from "../lab/lab-logic";
import { Scene, benchBg } from "../lab/svg-kit";
import { useMissionAttempts } from "../lab/use-attempts";
import { ResultScreen } from "./ResultScreen";

type Instrument = "pipette" | "beaker";
const NAME: Record<Instrument, string> = { pipette: "ปิเปตต์", beaker: "บีกเกอร์" };
const TARGET_ML = 10;

function m1Scene(selected: Instrument | null) {
  const sc = new Scene(360, 420);
  sc.raw(benchBg());
  if (selected === "pipette") sc.raw('<rect x="40" y="322" width="250" height="56" rx="12" fill="#CFE5E9" opacity=".85" stroke="#0F6E7D" stroke-width="2" stroke-dasharray="6 4"/>');
  if (selected === "beaker") sc.raw('<rect x="22" y="120" width="170" height="190" rx="14" fill="#CFE5E9" opacity=".85" stroke="#0F6E7D" stroke-width="2" stroke-dasharray="6 4"/>');
  sc.item("beaker", 34, 132, 1.75, { label: "บีกเกอร์", key: "beaker", piece: { level: 0 } });
  sc.item("reagent", 200, 124, 1.85, { label: "สารละลาย NaCl", key: "reagent", piece: { level: 0.72 } });
  sc.raw('<rect x="22" y="316" width="316" height="62" rx="10" fill="#B9C7CE" opacity=".6"/>');
  sc.item("pipette", 60, 336, 1.3, { label: "ปิเปตต์", key: "pipette", rot: 90, labDy: 3 });
  return sc.data();
}

export function Mission1Screen({ closing }: { closing: { endsAtMs: number } | null }) {
  const { session, room, now } = useStudent();
  const at = useMissionAttempts(1, { view: "pick" });
  const { current, result, commit, patchUi, latest, startNew } = at;
  const rootRef = useRef<HTMLElement | null>(null);
  const ui = current?.ui ?? {};
  const instrument: Instrument | null = ui.instrument === "pipette" || ui.instrument === "beaker" ? ui.instrument : null;
  const reasonOpen = ui.reasonOpen === true && instrument !== null;
  useOverlayLock(rootRef, reasonOpen);
  const attemptNo = current?.attemptNo ?? 1;
  const seed = `${session.roomId}:${session.studentNumber}:m1:reasons:${attemptNo}`;
  const reasons = useMemo(() => shuffle(STAGE1_REASONS, createRng(seed)), [seed]);
  const scene = useMemo(() => m1Scene(instrument), [instrument]);

  if (!current && result) {
    return <ResultScreen attempt={result} canRepeat={!closing && !room.closedMissions.includes(1)} onRepeat={() => startNew({ ui: { view: "pick" } })} />;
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

  const player = `เลขที่ ${session.studentNumber}`;
  const view: "pick" | "zoom" = ui.view === "zoom" && instrument ? "zoom" : "pick";
  const banner = closing ? <ClosingBanner mission={1} endsAtMs={closing.endsAtMs} /> : null;
  const header = <LabHeader title="ด่าน 1 เลือกอุปกรณ์" line={`${player} ครั้งที่ ${current.attemptNo}`} backLabel="ออกจากด่าน" />;
  const goal = <GoalStrip goal={{ label: "เป้าหมายของด่าน", strong: "ตวง NaCl 10.00 mL", sub: "ให้ถูกต้องแม่นยำที่สุด" }} />;
  const reasonId = typeof ui.reasonId === "string" ? ui.reasonId : null;

  if (view === "zoom" && instrument) {
    const pipMl = typeof ui.pipMl === "number" ? ui.pipMl : startPip(TARGET_ML);
    return (
      <section ref={rootRef} className="screen" data-active aria-label="ด่าน 1 อ่านท้องน้ำ" data-testid="m1-zoom">
        <PipetteView
          header={header}
          banner={banner}
          goal={goal}
          base={TARGET_ML}
          markLabel="ขีด<br>10.00 mL"
          value={pipMl}
          onValue={(v) => patchUi({ pipMl: v })}
          heading={`${NAME[instrument]} ตวง 10.00 mL`}
          small={instrument === "pipette" ? "ปิเปตต์แบบใช้ตวง 10 mL" : "บีกเกอร์ ขีดบอกปริมาตร"}
          confirmLabel="ยืนยันปริมาตรที่ตวงได้"
          onConfirm={(v) => {
            const c = latest();
            if (!c || !c.inProgress) return;
            const measured = recordAction(c, { type: "measure-liquid", with: instrument, volumeMl: v }, now());
            commit(finishAttempt(measured, now()));
          }}
          onBack={() => patchUi({ view: "pick", instrument: null, reasonOpen: false, reasonId: null, pipMl: null })}
        />
      </section>
    );
  }

  const pick = (key: string) => {
    if (key === "pipette" || key === "beaker") patchUi({ instrument: key, reasonOpen: true, reasonId: null });
    else patchUi({ instrument: null, reasonOpen: false, reasonId: null });
  };

  return (
    <section ref={rootRef} className="screen" data-active aria-label="ด่าน 1 เลือกอุปกรณ์" data-testid="m1-pick">
      {header}
      {banner}
      {goal}
      <SceneView scene={scene} onObj={pick} selected={instrument} testId="m1-scene" />
      <div className="a-sheet" style={{ gap: 6 }}>
        <div className="sheet-h">
          <h2>โต๊ะอุปกรณ์</h2>
          <small>{instrument ? "เลือกแล้ว" : "ยังไม่ได้เลือก"}</small>
        </div>
        <p style={{ margin: 0, fontSize: "var(--text-md)", lineHeight: 1.4 }}>แตะอุปกรณ์ที่เธอจะใช้ตวงสารละลาย 10.00 mL ให้ถูกต้องแม่นยำที่สุด</p>
        <p className="hint">หรือเลือกจากรายการ เรียงตามตัวอักษร</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6 }}>
          {[
            { key: "beaker", label: "บีกเกอร์" },
            { key: "pipette", label: "ปิเปตต์" },
            { key: "reagent", label: "สารละลาย NaCl" },
          ].map((it) => (
            <button key={it.key} className="act" type="button" data-obj-list={it.key} onClick={() => pick(it.key)} style={{ justifyContent: "center", textAlign: "center", minHeight: 48 }}>
              {it.label}
            </button>
          ))}
        </div>
      </div>
      {reasonOpen && instrument ? (
        <>
          <div className="scrim" />
          <div className="sheet-over" role="dialog" aria-label="เลือกเหตุผล" data-testid="reason-sheet" style={{ gap: 8 }}>
            <div className="sheet-h">
              <h2>{NAME[instrument]} เหตุผลที่เลือกคือ</h2>
              <small>เลือก 1 ข้อ</small>
            </div>
            <div className="opts" role="radiogroup" aria-label={`${STAGE1_REASON_QUESTION} (${NAME[instrument]})`}>
              {reasons.map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  className="opt"
                  role="radio"
                  aria-checked={reasonId === r.id}
                  data-reason={r.id}
                  onClick={() => patchUi({ reasonId: r.id })}
                  style={{ minHeight: 52, padding: "8px 12px" }}
                >
                  <span className="mk">{"กขคง"[i]}</span>
                  <span className="tx">{r.textTh}</span>
                  <svg className="ck" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 13l4 4 10-10" />
                  </svg>
                </button>
              ))}
            </div>
            <p className="hint">ลำดับเหตุผลของแต่ละเครื่องไม่เหมือนกัน</p>
            <div className="acts">
              <button className="act" type="button" data-testid="change-instrument" onClick={() => patchUi({ instrument: null, reasonOpen: false, reasonId: null })} style={{ justifyContent: "center" }}>
                เปลี่ยนอุปกรณ์
              </button>
              <button
                className="act primary"
                type="button"
                data-testid="confirm-reason"
                disabled={!reasonId}
                onClick={() => {
                  const c = latest();
                  if (!c || !reasonId) return;
                  const withReason = recordAction(c, { type: "select-reason", reasonId }, now());
                  commit({ ...withReason, ui: { ...(withReason.ui ?? {}), view: "zoom", reasonOpen: false, pipMl: null } });
                }}
                style={{ justifyContent: "center" }}
              >
                ยืนยันเหตุผล
              </button>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

