"use client";
/**
 * โต๊ะแล็บ (LabBench) — ใช้ซ้ำด่าน 2-4 ด้วยข้อมูลด่าน (`mission`) ตามแบบ student/04 สถานะ 2-5c
 * - ฉากโต๊ะ 9 ชิ้น ปุ่มเดียวต่ออุปกรณ์ ไม่มีเลขลำดับ/ลูกศร/ไฮไลต์/เช็กลิสต์/นาฬิกา; การกระทำของอุปกรณ์เรียงตามตัวอักษร (ไม่ใช่ลำดับที่ต้องทำ)
 * - ทุกการกระทำของผู้เล่นส่งเป็น LabAction ของ core ผ่าน dispatch (ผู้เรียกบันทึกทุกครั้ง); ที่นี่ไม่มีสูตรคะแนน
 * - สถานะหน้าจอที่ต้องกู้คืนหลังรีเฟรช (หน้าไหน/อุปกรณ์ที่เลือก/กรวย/ค่าบนจอเครื่องชั่ง) เก็บผ่าน onUi → attempt.ui.bench
 */
import { useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { markOf } from "@/core";
import type { LabAction, LabState } from "@/core";
import { Icon } from "@/ui/icons";
import { PipetteView } from "./PipetteView";
import { BackToBench, GoalStrip, LabHeader, SceneView, Sub, useHold, useOverlayLock } from "./parts";
import { OBJECT_NAMES, WATER_STEPS_ML, actionsFor, alphaItems, dripView, fmtMass, holdStepMg, objectTarget, pipetteCopy, readBenchUi, sheetActs, startPip, stepMass, vesselTitle } from "./lab-logic";
import type { BenchUi, Intent, ObjKey, SheetAct } from "./lab-logic";
import { splitSummary } from "./mission4";
import { NECK_MARK_Y, S_PERM, benchScene, flaskSurfY, neckScene, splitScene, weighScene } from "./svg-kit";

export interface LabBenchProps {
  mission: 2 | 3 | 4;
  /** สถานะแล็บจาก core (labOf(attempt)) อ่านอย่างเดียว */
  lab: LabState;
  /** สถานะหน้าจอที่ต้องกู้คืนหลังรีเฟรช (เก็บใน attempt.ui.bench โดยผู้เรียก) */
  ui: Record<string, unknown>;
  onUi: (patch: Record<string, unknown>) => void;
  /** ทุกการกระทำของผู้เล่น → ส่ง LabAction ของ core ให้ผู้เรียกบันทึก (recordAction) */
  dispatch: (action: LabAction) => void;
  /** แถบหัวจอ: ชื่อด่าน + บรรทัดรอง (เช่น "เลขที่ 14 ครั้งที่ 1") */
  title: string;
  subtitle: string;
  /** การ์ดเป้าหมาย */
  goal: { label: string; strong: string; sub: string };
  own: { label: string; value: string };
  /** ค่าที่ผู้เล่นคำนวณเอง (ตัวเลข): ด่าน 2 = มวล g, ด่าน 3-4 = ปริมาตรปิเปตต์ mL — ใช้วาดขีดหนาบนปิเปตต์ */
  ownValue: number | null;
  /** แถบนับถอยหลังปิดด่านที่ต้องแสดงเหนือหน้าแล็บ (ถ้ามี) */
  banner?: ReactNode;
  onSubmitRequest: () => void;
  /** กด "เททิ้ง ทำใหม่" (ท้องน้ำเกินขีด หรือผู้เล่นเทสารละลายทิ้งเอง) */
  onDiscard: () => void;
  onExit: () => void;
  /** ครอบทับ (หน้าต่างยืนยันส่งผล) */
  overlay?: ReactNode;
}

const pc = (y: number) => `${((y / 420) * 100).toFixed(2)}%`;

export function LabBench(props: LabBenchProps) {
  const { mission, lab, onUi, dispatch, title, subtitle, goal, own, ownValue, banner, onSubmitRequest, onDiscard, onExit, overlay } = props;
  const ui: BenchUi = useMemo(() => readBenchUi(props.ui), [props.ui]);
  const drip = dripView(lab);
  const over = drip.over;
  const view = over ? "drip" : ui.view;
  const rootRef = useRef<HTMLElement | null>(null);
  useOverlayLock(rootRef, !!overlay);
  const patchUi = (p: Partial<BenchUi>) => onUi(p as Record<string, unknown>);

  const header = (
    <LabHeader title={title} line={subtitle} onBack={onExit} submit={{ onClick: onSubmitRequest, disabled: over }} />
  );
  const goalStrip = <GoalStrip goal={goal} own={own} />;
  const ignoredLast = lab.ignored.length > 0 && lab.ignored[lab.ignored.length - 1].index === lab.actionCount - 1;
  const note = ui.note ?? (ignoredLast ? "ทำแล้ว แต่ตอนนี้ยังไม่มีอะไรเปลี่ยนกับสารละลาย" : null);

  const run = (intent: Intent) => {
    for (const a of actionsFor(lab, intent)) dispatch(a);
  };

  let body: ReactNode;
  if (view === "weigh") {
    body = <WeighView key="weigh" {...{ header, banner, goalStrip, ui, lab, run, patchUi }} />;
  } else if (view === "drip") {
    body = <DripScreen key="drip" {...{ header, banner, goalStrip, lab, over, drip, ui, run, patchUi, onDiscard, mission }} />;
  } else if (view === "pipette") {
    const base = ownValue ?? 10;
    const copy = pipetteCopy(mission === 4 ? 4 : 3, base, lab.vessel);
    body = (
      <PipetteView
        key="pip"
        header={header}
        banner={banner}
        goal={goalStrip}
        base={base}
        markLabel={copy.markLabel}
        value={ui.pipMl ?? startPip(base)}
        onValue={(v) => patchUi({ pipMl: v })}
        heading={copy.heading}
        small={copy.small}
        confirmLabel={copy.confirmLabel}
        onConfirm={(v) => {
          run({ kind: "pipette-transfer", ml: v });
          patchUi({ view: "bench", pipMl: null, selected: null });
        }}
        onBack={() => patchUi({ view: "bench" })}
        tint={mission === 4 ? S_PERM.liq : undefined}
      />
    );
  } else {
    body = <BenchSheetView key="bench" {...{ header, banner, goalStrip, mission, lab, ui, run, patchUi, onDiscard, note, onSubmitRequest }} />;
  }

  return (
    <section ref={rootRef} className={`screen${over ? " lab-over" : ""}`} data-active aria-label={`${title} โต๊ะแล็บ`} data-testid="lab-bench" data-view={view}>
      {body}
      {overlay}
    </section>
  );
}

// ───────── โต๊ะอุปกรณ์ + แผ่นการกระทำ ─────────
function BenchSheetView({
  header,
  banner,
  goalStrip,
  mission,
  lab,
  ui,
  run,
  patchUi,
  onDiscard,
  note,
  onSubmitRequest,
}: {
  header: ReactNode;
  banner?: ReactNode;
  goalStrip: ReactNode;
  mission: 2 | 3 | 4;
  lab: LabState;
  ui: BenchUi;
  run: (i: Intent) => void;
  patchUi: (p: Partial<BenchUi>) => void;
  onDiscard: () => void;
  note: string | null;
  onSubmitRequest: () => void;
}) {
  const split = useMemo(() => (mission === 4 ? splitSummary(lab) : null), [mission, lab]);
  const scene = useMemo(
    () =>
      split
        ? splitScene({ flaskSurf: flaskSurfY(split.leftMl, markOf(lab)), beakerLevel: Math.min(1, split.usedMl / 120) })
        : benchScene({
            mission,
            selected: ui.selected,
            flaskSurf: flaskSurfY(lab.flask.levelMl, markOf(lab)),
            funnelOn: ui.funnelOn,
            beakerLevel: Math.max(0, Math.min(1, lab.beaker.liquidMl / 100)),
            beakerCrystals: lab.beaker.soluteG > 0 && !lab.beaker.dissolved,
          }),
    [mission, ui.selected, ui.funnelOn, lab, split],
  );

  const pick = (key: string) => {
    const k = key as ObjKey;
    const target = objectTarget(mission, k);
    if (target) return patchUi({ ...target, note: null, waterOpen: false });
    patchUi({ selected: ui.selected === k ? null : k, waterOpen: false, note: null });
  };

  const doAct = (a: SheetAct) => {
    if ("discard" in a) return onDiscard();
    if ("ui" in a) return patchUi({ ...a.ui, note: null });
    const intent: Intent = a.intent.kind === "pour" ? { kind: "pour", funnelOn: ui.funnelOn } : a.intent;
    run(intent);
    patchUi({ note: a.note ?? null, ...(a.after ?? {}) });
  };

  const acts = ui.selected ? sheetActs(mission, ui.selected) : [];
  const flaskTitle = ui.selected === "flask" ? vesselTitle(lab) : ui.selected ? OBJECT_NAMES[ui.selected] : "";

  return (
    <>
      {header}
      {banner}
      {goalStrip}
      <SceneView scene={scene} onObj={pick} selected={ui.selected} testId="bench-scene" />
      {ui.waterOpen ? (
        <div className="a-sheet" style={{ gap: 6 }} data-testid="water-sheet">
          <div className="sheet-h">
            <h2>เติมน้ำกลั่นลงขวดกำหนดปริมาตร</h2>
            <small>เลือกปริมาตรต่อครั้ง</small>
          </div>
          <p className="hint">เติมได้กี่ครั้งก็ได้ ระบบไม่ห้าม</p>
          <div className="acts" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
            {WATER_STEPS_ML.map((ml) => (
              <button
                key={ml}
                className="act"
                type="button"
                data-water={ml}
                onClick={() => {
                  run({ kind: "add-water", ml });
                  patchUi({ note: null });
                }}
                style={{ justifyContent: "center", textAlign: "center", padding: "6px 4px" }}
              >
                {ml} mL
              </button>
            ))}
          </div>
          <div className="acts">
            <button className="act wide" type="button" onClick={() => patchUi({ waterOpen: false })} style={{ justifyContent: "center" }}>
              ปิดแผ่นนี้
            </button>
          </div>
        </div>
      ) : ui.selected ? (
        <div className="a-sheet" style={{ gap: 6 }} data-testid="object-sheet" data-object={ui.selected}>
          <div className="sheet-h">
            <h2>{flaskTitle}</h2>
            <small>เลือกการกระทำ</small>
          </div>
          <p className="hint">เรียงตามตัวอักษร ไม่ใช่ลำดับที่ต้องทำ</p>
          {note ? (
            <p className="hint" role="status" data-testid="bench-note" style={{ color: "var(--ink)" }}>
              {note}
            </p>
          ) : null}
          <div className="acts">
            {acts.map((a) => (
              <button key={a.id} className="act" type="button" data-act-id={a.id} onClick={() => doAct(a)}>
                {a.label}
              </button>
            ))}
            <button className="act wide" type="button" data-testid="close-sheet" onClick={() => patchUi({ selected: null, note: null })} style={{ justifyContent: "center" }}>
              กลับไปดูโต๊ะ
            </button>
          </div>
        </div>
      ) : split ? (
        <div className="a-sheet" style={{ gap: 8 }} data-testid="split-sheet">
          <div className="sheet-h">
            <h2>แบ่งใช้ {split.usedMl} mL แล้ว</h2>
            <small>ความเข้มข้นเท่าเดิมทั้งสองส่วน</small>
          </div>
          <dl className="facts-row">
            <dt>ส่วนที่แบ่งใช้ (บีกเกอร์)</dt>
            <dd>{split.usedMl} mL</dd>
            <dt>ที่เหลือในขวด</dt>
            <dd>{split.leftMl} mL</dd>
          </dl>
          <div className="acts">
            <button className="act" type="button" data-testid="split-back" onClick={() => patchUi({ selected: "flask", note: null })} style={{ justifyContent: "center" }}>
              กลับไปที่ขวด
            </button>
            <button className="act primary" type="button" data-testid="split-submit" onClick={onSubmitRequest} style={{ justifyContent: "center" }}>
              ส่งผลด่านนี้
            </button>
          </div>
        </div>
      ) : (
        <div className="a-sheet" style={{ gap: 6 }} data-testid="bench-start-sheet">
          <div className="sheet-h">
            <h2>โต๊ะอุปกรณ์</h2>
            <small>{lab.actionCount === 0 ? "ยังไม่ได้ทำอะไร" : "ทำต่อได้ทุกอย่าง"}</small>
          </div>
          <p style={{ margin: 0, fontSize: "var(--text-md)", lineHeight: 1.4 }}>แตะอุปกรณ์บนโต๊ะ เพื่อดูว่าทำอะไรกับมันได้ ทำผิดได้ ระบบไม่ห้าม และทำซ้ำทั้งด่านได้</p>
          {note ? (
            <p className="hint" role="status" data-testid="bench-note" style={{ color: "var(--ink)" }}>
              {note}
            </p>
          ) : null}
          <p className="hint">หรือเลือกจากรายการ เรียงตามตัวอักษร</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6 }}>
            {alphaItems(mission).map((it) => (
              <button
                key={it.key + it.label}
                className="act"
                type="button"
                data-obj-list={it.key}
                onClick={() => pick(it.key)}
                style={{ justifyContent: "center", textAlign: "center", minHeight: 44, padding: "6px 6px", fontSize: "var(--text-sm)" }}
              >
                <span>
                  <Sub text={it.label} />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

// ───────── เครื่องชั่ง ─────────
function WeighView({
  header,
  banner,
  goalStrip,
  ui,
  lab,
  run,
  patchUi,
}: {
  header: ReactNode;
  banner?: ReactNode;
  goalStrip: ReactNode;
  ui: BenchUi;
  lab: LabState;
  run: (i: Intent) => void;
  patchUi: (p: Partial<BenchUi>) => void;
}) {
  const { scene, lcd } = useMemo(() => weighScene(), []);
  const [mass, setMass] = useState(ui.massMg);
  const ref = useRef(ui.massMg);
  const apply = (d: number) => {
    ref.current = stepMass(ref.current, d);
    setMass(ref.current);
  };
  const persist = () => patchUi({ massMg: ref.current });
  const add = useHold((t) => apply(holdStepMg(t)), persist, 70);
  const sub = useHold((t) => apply(-holdStepMg(t)), persist, 70);
  const fine = (d: number) => {
    apply(d);
    persist();
  };
  /** ตั้งศูนย์/ยกบีกเกอร์ออก: ค่าที่ชั่งอยู่ถูกบันทึกเป็นการกระทำ "weigh" (ผลึกอยู่ในบีกเกอร์) แล้วจอกลับเป็น 0 */
  const commit = (then: Partial<BenchUi>) => {
    run({ kind: "commit-weigh", massMg: ref.current });
    ref.current = 0;
    setMass(0);
    patchUi({ massMg: 0, ...then });
  };
  const gInBeaker = lab.beaker.soluteG;
  return (
    <>
      {header}
      {banner}
      {goalStrip}
      <SceneView scene={scene} style={{ ["--mass" as string]: gInBeaker + mass / 1000 } as CSSProperties} testId="weigh-scene">
        <div style={{ position: "absolute", left: lcd.left, top: lcd.top, width: lcd.width, height: lcd.height, display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: "5%", gap: 4 }}>
          <span className="lcd num" data-testid="scale-reading" aria-label={`เครื่องชั่งอ่านได้ ${fmtMass(mass)} กรัม`} style={{ fontWeight: 600, fontSize: 46, lineHeight: 1, color: "var(--lcd-ink)", letterSpacing: 2 }}>
            {fmtMass(mass)}
          </span>
          <span style={{ fontSize: 20, fontWeight: 600, color: "var(--lcd-ink)", alignSelf: "flex-end", paddingBottom: 6 }}>g</span>
        </div>
        <BackToBench onClick={() => commit({ view: "bench" })} />
        <span className="sel-name" style={{ left: "auto", right: 10 }}>
          เครื่องชั่ง มีบีกเกอร์วางอยู่
        </span>
      </SceneView>
      <div className="a-sheet">
        <div className="sheet-h">
          <h2>ชั่งสาร</h2>
          <small>อ่านทศนิยม 3 ตำแหน่ง</small>
        </div>
        <div className="acts">
          <button className="act primary pour" type="button" data-hold="1" aria-label="ตักผลึก NaCl ใส่บีกเกอร์ กดค้างเพื่อเพิ่ม" {...add}>
            ตักผลึกใส่ กดค้าง
          </button>
          <button className="act pour" type="button" data-hold="-1" aria-label="เอาผลึกออก กดค้างเพื่อลด" {...sub}>
            เอาออก กดค้าง
          </button>
        </div>
        <div className="fine" role="group" aria-label="ปรับละเอียด">
          {[-10, -1, 1, 10].map((d) => (
            <button key={d} className="act" type="button" data-dm={d / 1000} onClick={() => fine(d)}>
              {d < 0 ? "−" : "+"}
              {Math.abs(d / 1000).toFixed(d === 1 || d === -1 ? 3 : 2)}
            </button>
          ))}
        </div>
        <div className="acts">
          <button className="act" type="button" data-tare onClick={() => commit({})}>
            ตั้งศูนย์ (Tare)
          </button>
          <button className="act" type="button" data-testid="lift-beaker" onClick={() => commit({ view: "bench" })}>
            ยกบีกเกอร์ออก
          </button>
        </div>
      </div>
    </>
  );
}

// ───────── หยดปรับท้องน้ำ ─────────
function DripScreen({
  header,
  banner,
  goalStrip,
  lab,
  over,
  drip,
  ui,
  run,
  patchUi,
  onDiscard,
  mission,
}: {
  header: ReactNode;
  banner?: ReactNode;
  goalStrip: ReactNode;
  lab: LabState;
  over: boolean;
  drip: ReturnType<typeof dripView>;
  ui: BenchUi;
  run: (i: Intent) => void;
  patchUi: (p: Partial<BenchUi>) => void;
  onDiscard: () => void;
  mission: 2 | 3 | 4;
}) {
  const scene = useMemo(() => neckScene(mission === 4 ? S_PERM.liq : undefined), [mission]);
  const mark = markOf(lab);
  const M = NECK_MARK_Y;
  return (
    <>
      {header}
      {banner}
      {goalStrip}
      <SceneView scene={scene} style={{ ["--lvl" as string]: `${drip.lvlPx.toFixed(1)}px` } as CSSProperties} testId="neck-scene">
        <span className="neck-lbl" style={{ left: 8, top: pc(M - 44), width: 86, textAlign: "right" }}>
          ขีด
          <br />
          {mark} mL
        </span>
        <span className="neck-lbl" style={{ right: 6, top: pc(M - 34), width: 96, color: "var(--ink-2)", fontWeight: 500, display: "flex", alignItems: "center", gap: 4 }}>
          <Icon name="eye" size={14} />
          มองระดับสายตา
        </span>
        <span className="neck-lbl" style={{ left: 8, top: pc(M + 50), width: 92, textAlign: "right", color: "var(--ink-2)", fontWeight: 500 }}>
          ท้องน้ำโค้งเว้า
          <br />
          อ่านที่จุดต่ำสุด
        </span>
        {over ? null : <BackToBench onClick={() => patchUi({ view: "bench" })} />}
      </SceneView>
      <div className="a-sheet">
        <div className="sheet-h">
          <h2>หลอดหยด ปรับท้องน้ำให้ตรงขีด</h2>
        </div>
        <div className="over-banner" role="alert" data-testid="over-banner">
          <Icon name="warn" size={24} style={{ flex: "none", marginTop: 2 }} />
          <div>
            <strong>ท้องน้ำเกินขีดแล้ว</strong>
            <span>ต้องเททิ้งแล้วทำใหม่ ครั้งนี้ยังนับเป็นครั้งที่ทำ</span>
          </div>
        </div>
        <div className="not-over acts">
          <button className="act primary pour" type="button" data-drop="1" onClick={() => run({ kind: "drops", n: 1 })}>
            หยด 1 หยด
          </button>
          <button className="act pour" type="button" data-drop="5" onClick={() => run({ kind: "drops", n: 5 })}>
            หยด 5 หยด
          </button>
        </div>
        <div className="acts">
          <button className="act" type="button" data-hold-none onClick={() => patchUi({ note: "น้ำกลั่นอยู่ในหลอดหยดแล้ว" })}>
            ดูดน้ำกลั่นใส่หลอด
          </button>
          <button className="act warn" type="button" data-discard data-testid="discard" onClick={onDiscard}>
            เททิ้ง ทำใหม่
          </button>
        </div>
        {ui.note && !over ? (
          <p className="hint" role="status">
            {ui.note}
          </p>
        ) : null}
        {over ? null : <span className="sr" aria-live="polite" />}
      </div>
    </>
  );
}
