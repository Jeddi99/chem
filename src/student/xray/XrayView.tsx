"use client";
/**
 * Molecular X-Ray (หัวข้อ 5.1 ความเข้มข้นของสารละลาย) — ส่วนแสดงผลล้วน ๆ
 * แสดงความหนาแน่นของอนุภาคตัวละลายต่อปริมาณตัวทำละลาย/สารละลาย
 */
import { Fragment } from "react";
import type { CSSProperties, Ref } from "react";
import { Icon } from "@/ui/icons";
import { XRAY_CONFIG, XRAY_MISSIONS, boxSidePx, concAt, dotLayout, fmtConc, fmtVol, molParts, perDotParts, volumeAt } from "./xray-logic";
import type { MolParts, XrayMission, XrayModel } from "./xray-logic";

function U({ t }: { t: string }) {
  return (
    <>
      {t.split(/(C6H12O6|HNO3)/).map((p, i) =>
        p === "C6H12O6" ? (
          <Fragment key={i}>
            C<sub>6</sub>H<sub>12</sub>O<sub>6</sub>
          </Fragment>
        ) : p === "HNO3" ? (
          <Fragment key={i}>
            HNO<sub>3</sub>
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
  models: Partial<Record<XrayMission, XrayModel>>;
  mission: XrayMission;
  slider: number;
  split: boolean;
  onMission: (m: XrayMission) => void;
  onSlider: (v: number) => void;
  onSplit: () => void;
  onClose: () => void;
  closeRef?: Ref<HTMLButtonElement>;
}

export function XrayView(props: XrayViewProps) {
  const { models, mission, slider, onMission, onSlider, onClose, closeRef } = props;
  const m = models[mission];
  if (!m) return null;
  const cfg = XRAY_CONFIG[mission];
  const v = volumeAt(m, slider);
  const conc = concAt(m, v);
  const side = boxSidePx(m, v);
  const dots = dotLayout(mission, m.dots, 0, 0);
  const molP = molParts(m.soluteMol);
  const perP = perDotParts(m.perDotMol);
  const otherMissing = XRAY_MISSIONS.filter((x) => !models[x]);
  const inputId = "xray-volume";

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
      data-split="0"
    >
      <header className="a-top">
        <div className="a-title" style={{ paddingLeft: 12 }}>
          <strong>Molecular X-Ray</strong>
          <span>มองความหนาแน่นของตัวละลาย</span>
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
          ปริมาณอ้างอิง <b className="num">{fmtVol(v)} {cfg.baseUnit}</b> · ตัวละลาย <U t={cfg.unit} />
        </p>
        <div className="xr-wrap">
          <div
            className="xr-box"
            role="img"
            aria-label={`ภาพจำลองสารละลาย ${fmtVol(v)} ${cfg.baseUnit} มีตัวละลาย ${m.dots} จุด`}
            style={{ ["--bw" as string]: `${side.toFixed(0)}px`, ["--bh" as string]: `${side.toFixed(0)}px` } as CSSProperties}
            data-testid="xray-box"
          >
            {dots.map((d, i) => (
              <span
                key={i}
                className={`xr-dot ${cfg.accent}`}
                data-xr-dot=""
                style={{
                  left: `${(d.u * 100).toFixed(1)}%`,
                  top: `${((1 - d.v) * 100).toFixed(1)}%`,
                  width: cfg.dotPx,
                  height: cfg.dotPx,
                  margin: `-${cfg.dotPx / 2}px 0 0 -${cfg.dotPx / 2}px`,
                  animationDelay: `-${(i * 0.37).toFixed(2)}s`,
                }}
              />
            ))}
          </div>
        </div>
        <div>
          <label htmlFor={inputId} style={{ fontWeight: 600, display: "block" }}>
            เลื่อนเพื่อเปลี่ยนปริมาณตัวทำละลาย/สารละลาย:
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
            aria-valuetext={`${fmtVol(v)} ${cfg.baseUnit}`}
            data-testid="xray-slider"
            onChange={(e) => onSlider(Number(e.target.value))}
          />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--text-sm)", color: "var(--muted)" }}>
            <span>{fmtVol(m.vStartMl)} {cfg.baseUnit} (เข้มข้นกว่า)</span>
            <span>{fmtVol(m.vEndMl)} {cfg.baseUnit} (ตามโจทย์)</span>
          </div>
        </div>
        <div className="xr-stats" data-testid="xray-stats">
          <div className="xr-stat hold" data-testid="xray-stat-mol">
            <span className="k">จำนวนโมลตัวละลาย (คงที่)</span>
            <b>
              {m.dots} จุด = <Mol p={molP} /> mol
            </b>
          </div>
          <div className="xr-stat" data-testid="xray-stat-conc">
            <span className="k">ความเข้มข้นตอนนี้ ({cfg.concUnit})</span>
            <b>{fmtConc(conc)}</b>
          </div>
        </div>
        <p className="sub">
          ภาพแทนความคิด: 1 จุด = <Mol p={perP} /> mol เมื่อปริมาณตัวทำละลายหรือสารละลายเพิ่มขึ้นแต่จำนวนโมลตัวละลายคงที่ ความหนาแน่นของอนุภาคและความเข้มข้นจะลดลง
        </p>
      </div>
    </section>
  );
}
