"use client";
/**
 * Molecular X-Ray — หน้าต่างเต็มจอ (แบบ student/10-xray สถานะ 1-5) ส่วนแสดงผลล้วน ๆ: รับโมเดลที่คำนวณจากสถานะแล็บจริง + ค่าที่ควบคุมจากข้างนอก
 * ไม่อ่าน context/store ไม่บันทึกอะไร (เปิด/ปิด/เลื่อนไม่เป็นการกระทำในแล็บ ไม่กระทบคะแนน)
 * ภาพวาดด้วย HTML/CSS ล้วน (.xr-* ใน styles/student.css) ขยับเบา ๆ ด้วย keyframes `jig` และหยุดเมื่อผู้ใช้ตั้ง prefers-reduced-motion
 */
import { Fragment } from "react";
import type { CSSProperties, Ref } from "react";
import { Icon } from "@/ui/icons";
import { XRAY_CONFIG, XRAY_MISSIONS, boxSidePx, concAt, dotLayout, fmtConc, fmtVol, molParts, perDotParts, splitFraction, volumeAt } from "./xray-logic";
import type { MolParts, XrayMission, XrayModel } from "./xray-logic";

/** KMnO4 → KMnO₄ */
function U({ t }: { t: string }) {
  return (
    <>
      {t.split(/(KMnO4)/).map((p, i) =>
        p === "KMnO4" ? (
          <Fragment key={i}>
            KMnO<sub>4</sub>
          </Fragment>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

function Mol({ p }: { p: MolParts }) {
  return p.sci ? (
    <>
      {p.sci.mant} × 10<sup>{`−${Math.abs(p.sci.exp)}`}</sup>
    </>
  ) : (
    <>{p.text}</>
  );
}

export interface XrayViewProps {
  /** โมเดลของแต่ละด่านที่มีข้อมูล (ด่านที่ไม่มี = ปุ่มด่านนั้นกดไม่ได้) */
  models: Partial<Record<XrayMission, XrayModel>>;
  mission: XrayMission;
  /** ค่าบนแถบเลื่อน (จำนวนเต็ม mL ระหว่าง sliderMin-sliderMax ของโมเดล) */
  slider: number;
  /** ด่าน 4: ดูแบบแบ่งใช้ 75 mL (ใช้ได้เฉพาะเมื่อแถบอยู่ปลายสุด) */
  split: boolean;
  onMission: (m: XrayMission) => void;
  onSlider: (v: number) => void;
  onSplit: () => void;
  onClose: () => void;
  closeRef?: Ref<HTMLButtonElement>;
}

export function XrayView(props: XrayViewProps) {
  const { models, mission, slider, split, onMission, onSlider, onSplit, onClose, closeRef } = props;
  const m = models[mission];
  if (!m) return null;
  const cfg = XRAY_CONFIG[mission];
  const v = volumeAt(m, slider);
  const atMax = slider >= m.sliderMax;
  const frac = splitFraction(m);
  const splitting = split && atMax && m.splitMl !== null;
  const conc = concAt(m, v);
  const side = boxSidePx(m, v);
  const dots = dotLayout(mission, m.dots, m.inPart, frac);
  const molP = molParts(m.soluteMol);
  const perP = perDotParts(m.perDotMol);
  const otherMissing = XRAY_MISSIONS.filter((x) => !models[x]);
  const inputId = "xray-volume";
  const splitMl = m.splitMl ?? 0;

  return (
    <section
      className="screen"
      data-active
      role="dialog"
      aria-modal="true"
      aria-label="Molecular X-Ray"
      data-testid="xray"
      data-xray-screen="1"
      data-mission={mission}
      data-dots={m.dots}
      data-mol={m.soluteMol}
      data-v={v}
      data-split={splitting ? "1" : "0"}
    >
      <header className="a-top">
        <div className="a-title" style={{ paddingLeft: 12 }}>
          <strong>Molecular X-Ray</strong>
          <span>มองเข้าไปในสารละลาย</span>
        </div>
        <button className="ibtn" type="button" aria-label="ปิด Molecular X-Ray" data-xray-close data-testid="xray-close" ref={closeRef} onClick={onClose}>
          <Icon name="close" size={22} />
        </button>
      </header>
      <div className="col" style={{ gap: 10 }}>
        <div className="legend" role="group" aria-label="เลือกด่าน">
          {XRAY_MISSIONS.map((x) => {
            const has = !!models[x];
            return (
              <button
                key={x}
                type="button"
                className={`act${x === mission ? " primary" : ""}`}
                style={{ minHeight: 44, flex: 1, justifyContent: "center" }}
                aria-pressed={x === mission}
                disabled={!has}
                data-testid={`xray-tab-${x}`}
                onClick={() => onMission(x)}
              >
                <span>
                  <U t={XRAY_CONFIG[x].tab} />
                </span>
              </button>
            );
          })}
        </div>
        {otherMissing.length > 0 ? (
          <p className="sub" data-testid="xray-missing">
            {otherMissing.map((x) => `ด่าน ${x}`).join(" และ ")} จะดูได้หลังทำด่านนั้นจบ
          </p>
        ) : null}
        <p className="sub" style={{ fontSize: "var(--text-md)", color: "var(--ink)" }} data-testid="xray-volume-line">
          ปริมาตร <b className="num">{fmtVol(v)} mL</b> <U t={cfg.unit} />
          {splitting ? ` (แบ่งใช้ ${fmtVol(splitMl)} mL)` : ""}
        </p>
        <div className="xr-wrap">
          <div className="xr-box" role="img" aria-label={`ภาพตัดขวางสารละลาย ${fmtVol(v)} mL มีตัวละลาย ${m.dots} จุด`} style={{ ["--bw" as string]: `${side.toFixed(0)}px`, ["--bh" as string]: `${side.toFixed(0)}px` } as CSSProperties} data-testid="xray-box">
            {splitting ? (
              <>
                <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${(frac * 100).toFixed(1)}%`, background: "var(--accent-soft)", opacity: 0.7 }} />
                <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: `${((1 - frac) * 100).toFixed(1)}%`, borderTop: "2px dashed var(--ink)" }} />
              </>
            ) : null}
            {dots.map((d, i) => (
              <span
                key={i}
                className={`xr-dot ${cfg.accent}`}
                data-xr-dot=""
                style={{ left: `${(d.u * 100).toFixed(1)}%`, top: `${((1 - d.v) * 100).toFixed(1)}%`, width: cfg.dotPx, height: cfg.dotPx, margin: `-${cfg.dotPx / 2}px 0 0 -${cfg.dotPx / 2}px`, animationDelay: `-${(i * 0.37).toFixed(2)}s` }}
              />
            ))}
          </div>
        </div>
        <div>
          <label htmlFor={inputId} style={{ fontWeight: 600, display: "block" }}>
            ปริมาตรสารละลาย: เลื่อนเพื่อเติมน้ำ
          </label>
          <input
            id={inputId}
            className="xr-range"
            type="range"
            min={m.sliderMin}
            max={m.sliderMax}
            step={1}
            value={slider}
            disabled={m.sliderMin >= m.sliderMax}
            aria-valuetext={`${fmtVol(v)} มิลลิลิตร`}
            data-testid="xray-slider"
            onChange={(e) => onSlider(Number(e.target.value))}
          />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--text-sm)", color: "var(--muted)" }}>
            <span>{fmtVol(m.vStartMl)} mL (ก่อนเติมน้ำ)</span>
            <span>
              {fmtVol(m.vEndMl)} mL ({m.atMark ? "ถึงขีด" : "ปริมาตรสุดท้ายของเธอ"})
            </span>
          </div>
        </div>
        <div className="xr-stats" data-testid="xray-stats">
          {splitting ? (
            <>
              <div className="xr-stat hold" data-testid="xray-stat-use">
                <span className="k">ส่วนที่แบ่งใช้ {fmtVol(splitMl)} mL</span>
                <b>{m.inPart} จุด</b>
                <span className="k">{fmtConc(conc)} mol/L</span>
              </div>
              <div className="xr-stat" data-testid="xray-stat-rest">
                <span className="k">ส่วนที่เหลือ {fmtVol(m.vEndMl - splitMl)} mL</span>
                <b>{m.dots - m.inPart} จุด</b>
                <span className="k">{fmtConc(conc)} mol/L</span>
              </div>
            </>
          ) : (
            <>
              <div className="xr-stat hold" data-testid="xray-stat-mol">
                <span className="k">ตัวละลาย (คงที่ ไม่เปลี่ยน)</span>
                <b>
                  {m.dots} จุด = <Mol p={molP} /> mol
                </b>
              </div>
              <div className="xr-stat" data-testid="xray-stat-conc">
                <span className="k">ความเข้มข้นตอนนี้ (mol/L)</span>
                <b>{fmtConc(conc)}</b>
              </div>
            </>
          )}
        </div>
        {mission === 4 && m.splitMl !== null && atMax ? (
          <button className="act wide" type="button" data-xr-split data-testid="xray-split" style={{ justifyContent: "center", minHeight: 48 }} onClick={onSplit}>
            {splitting ? `ดูทั้งขวด ${fmtVol(m.vEndMl)} mL` : `แบ่งใช้ ${fmtVol(splitMl)} mL`}
          </button>
        ) : null}
        <p className="sub">
          ภาพแทนความคิด: 1 จุด = <Mol p={perP} /> mol ไม่ใช่โมเลกุลจริงและไม่ได้วัดขนาดตามจริง กล่องโตตามปริมาตร จำนวนจุดคงที่ เพราะจำนวนโมลตัวละลายคงที่
        </p>
      </div>
    </section>
  );
}
