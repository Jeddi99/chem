"use client";
/**
 * ภาพขยายปิเปตต์ (อ่านท้องน้ำเทียบขีด) — ใช้ร่วมด่าน 1 (ตวง 10.00 mL) และด่าน 3-4 (ตวงสารเข้มข้น)
 * ไม่แสดงตัวเลขระดับน้ำ ผู้เล่นต้องอ่านเทียบขีดเอง; ค่าที่ตั้งเก็บเป็น mL (ละเอียด 0.001)
 */
import { useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Icon } from "@/ui/icons";
import { BackToBench, SceneView, Sub, useHold } from "./parts";
import { stepPip } from "./lab-logic";
import { TUBE_MARK_Y, TUBE_PX_PER_ML, tubeScene } from "./svg-kit";

const pc = (y: number) => `${((y / 420) * 100).toFixed(2)}%`;

export function PipetteView({
  header,
  banner,
  goal,
  base,
  markLabel,
  value,
  onValue,
  heading,
  small,
  confirmLabel,
  onConfirm,
  onBack,
  tint,
}: {
  header: ReactNode;
  banner?: ReactNode;
  goal: ReactNode;
  /** ค่า (mL) ของขีดหนา */
  base: number;
  /** ข้อความที่ขีด (HTML สั้น ๆ จากโค้ดเรา เช่น "ขีด<br>10.00 mL") */
  markLabel: string;
  value: number;
  /** บันทึกค่า (เรียกตอนปล่อยปุ่มกดค้าง และทุกครั้งที่กดปรับละเอียด) */
  onValue: (v: number) => void;
  heading: string;
  small: string;
  confirmLabel: string;
  onConfirm: (v: number) => void;
  onBack: () => void;
  tint?: string;
}) {
  const scene = useMemo(() => tubeScene(base, tint), [base, tint]);
  const [v, setV] = useState(value);
  const ref = useRef(value);
  const apply = (d: number) => {
    ref.current = stepPip(ref.current, d, base);
    setV(ref.current);
  };
  const persist = () => onValue(ref.current);
  const up = useHold((t) => apply(t > 12 ? 0.1 : 0.02), persist, 80);
  const down = useHold((t) => apply(t > 12 ? -0.1 : -0.02), persist, 80);
  const fine = (d: number) => {
    apply(d);
    persist();
  };
  const plvl = -(v - base) * TUBE_PX_PER_ML;
  return (
    <>
      {header}
      {banner}
      {goal}
      <SceneView scene={scene} style={{ ["--plvl" as string]: `${plvl.toFixed(1)}px` } as CSSProperties} testId="pipette-scene">
        <span className="neck-lbl" style={{ left: 6, top: pc(TUBE_MARK_Y - 44), width: 96, textAlign: "right" }} dangerouslySetInnerHTML={{ __html: markLabel }} />
        <span className="neck-lbl" style={{ left: 6, top: pc(TUBE_MARK_Y + 70), width: 104, textAlign: "right", color: "var(--ink-2)", fontWeight: 500 }}>
          <Icon name="eye" size={14} />
          <br />
          มองระดับสายตา
          <br />
          อ่านที่จุดต่ำสุด
          <br />
          ของท้องน้ำโค้งเว้า
        </span>
        <BackToBench onClick={onBack} />
      </SceneView>
      <div className="a-sheet" style={{ gap: 6 }}>
        <div className="sheet-h">
          <h2>
            <Sub text={heading} />
          </h2>
          <small>{small}</small>
        </div>
        <div className="acts">
          <button className="act primary pour" type="button" data-pip-hold="1" aria-label="ดูดสารละลายขึ้นในปิเปตต์ กดค้างเพื่อเพิ่ม" {...up}>
            ดูดสารขึ้น กดค้าง
          </button>
          <button className="act pour" type="button" data-pip-hold="-1" aria-label="ดันสารละลายลง กดค้างเพื่อลด" {...down}>
            ดันสารลง กดค้าง
          </button>
        </div>
        <div className="fine" role="group" aria-label="ปรับละเอียด ปริมาตร mL">
          <button className="act" type="button" data-pip="-0.1" onClick={() => fine(-0.1)}>
            −0.10
          </button>
          <button className="act" type="button" data-pip="-0.01" onClick={() => fine(-0.01)}>
            −0.01
          </button>
          <button className="act" type="button" data-pip="0.01" onClick={() => fine(0.01)}>
            +0.01
          </button>
          <button className="act" type="button" data-pip="0.1" onClick={() => fine(0.1)}>
            +0.10
          </button>
        </div>
        <div className="acts">
          <button className="act primary wide" type="button" data-testid="pipette-confirm" onClick={() => onConfirm(ref.current)} style={{ justifyContent: "center", minHeight: 52 }}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </>
  );
}
