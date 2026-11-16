"use client";
/**
 * Factor-Label Builder (ใช้ซ้ำด่าน 2-4 ด้วยข้อมูลด่าน `BuilderData`) — แบบ student/04 สถานะ 1
 * ไม่มีเครื่องหมายถูก/ผิด แสดงเฉพาะหน่วยที่ตัดกัน (ขีดฆ่า) หน่วยที่ยังเหลือ และผลตอนนี้ ปุ่มเข้าแล็บกดได้เสมอ
 * ด่านที่มีหลายขั้น: ขั้นหลังเริ่มด้วยบล็อก "ยกมา" = ผลของผู้เล่นเองจากขั้นก่อน (ผิดก็ส่งต่อ ตาม ADR 0002)
 */
import { useState } from "react";
import type { ReactNode } from "react";
import { Sub } from "./parts";
import { CARRY_ID, carryFor, fmtValue, resolveChain, viewChain } from "./builder-logic";
import type { BlockDef, BuilderData, BuilderState, ChainItem, QDef, ResolvedBlock } from "./builder-logic";

function Unit({ text, cx }: { text: string; cx?: boolean }) {
  return (
    <span className={`u${cx ? " cx" : ""}`}>
      <Sub text={text} />
    </span>
  );
}

function Frac({ n, d, nc, dc }: { n: QDef; d?: QDef; nc?: boolean; dc?: boolean }) {
  return (
    <span className={`fr${d ? "" : " single"}`}>
      <span className="n">
        {n.label} <Unit text={n.unitText} cx={nc} />
      </span>
      {d ? (
        <>
          <span className="bar" />
          <span className="d">
            {d.label} <Unit text={d.unitText} cx={dc} />
          </span>
        </>
      ) : null}
    </span>
  );
}

export function FactorLabBuilder({
  data,
  state,
  onState,
  header,
  banner,
  readOnly = false,
  onEnter,
}: {
  data: BuilderData;
  state: BuilderState;
  onState: (s: BuilderState) => void;
  header: ReactNode;
  banner?: ReactNode;
  /** อ่านอย่างเดียว (หลังเข้าแล็บแล้ว ค่าที่คำนวณถูกล็อก) */
  readOnly?: boolean;
  /** กดปุ่มหลักของขั้นสุดท้าย (เข้าแล็บ/กลับเข้าแล็บ) */
  onEnter: () => void;
}) {
  const stepIdx = Math.min(state.step, data.steps.length - 1);
  const step = data.steps[stepIdx];
  const last = stepIdx === data.steps.length - 1;
  const [sel, setSel] = useState<number | null>(null);

  const carry: BlockDef | null = carryFor(data, state, stepIdx);
  const items = state.chains[stepIdx] ?? [];
  // ขั้นหลังเริ่มด้วยบล็อกที่ยกมาเสมอ (ล็อก ลบไม่ได้)
  const shown: ChainItem[] = stepIdx > 0 && carry ? [{ id: CARRY_ID }, ...items.filter((i) => i.id !== CARRY_ID)] : items;
  const res: ResolvedBlock[] = resolveChain(data, shown, carry);
  const view = viewChain(res);
  const selIdx = sel !== null && sel < shown.length ? sel : null;

  const setItems = (next: ChainItem[]) => {
    const chains = state.chains.map((c, i) => (i === stepIdx ? next.filter((x) => x.id !== CARRY_ID) : c));
    onState({ ...state, chains });
  };
  // index ใน shown → index ใน items (ตัดบล็อกยกมาออก)
  const offset = shown.length - items.length;

  const add = (id: string) => {
    if (readOnly || items.some((c) => c.id === id)) return;
    setItems([...items, { id }]);
    setSel(shown.length);
  };
  const remove = () => {
    if (selIdx === null || selIdx < offset) return;
    setItems(items.filter((_, i) => i !== selIdx - offset));
    setSel(null);
  };
  const flip = () => {
    if (selIdx === null || selIdx < offset) return;
    const i = selIdx - offset;
    const def = data.blocks[items[i].id];
    if (!def?.d) return;
    setItems(items.map((c, k) => (k === i ? (c.flip ? { id: c.id } : { id: c.id, flip: true }) : c)));
  };

  const tokenOf = (blockIdx: number, side: "n" | "d") => view.tokens.find((t) => t.block === blockIdx && t.side === side);
  const selBlock = selIdx !== null ? res[selIdx] : null;
  const selLocked = selIdx !== null && selIdx < offset;
  const canFlip = !!selBlock && !!(selBlock.id === CARRY_ID ? false : data.blocks[selBlock.id]?.d);

  const goNext = () => {
    setSel(null);
    onState({ ...state, step: stepIdx + 1 });
  };

  return (
    <div style={{ display: "contents" }} data-testid="builder" data-step={stepIdx}>
      {header}
      {banner}
      <div className="a-b-wrap">
        {data.steps.length > 1 ? (
          <div style={{ display: "flex", gap: 8 }} role="group" aria-label="ขั้นของการคำนวณ">
            {data.steps.map((s, i) => (
              <span
                key={i}
                style={{
                  flex: 1,
                  padding: "6px 10px",
                  borderRadius: 10,
                  fontSize: "var(--text-sm)",
                  fontWeight: 600,
                  background: i === stepIdx ? "var(--ink)" : "var(--card-2)",
                  color: i === stepIdx ? "var(--paper)" : "var(--ink-2)",
                  border: `1px solid ${i === stepIdx ? "var(--ink)" : "var(--rule)"}`,
                }}
              >
                {s.pill ?? `ขั้น ${i + 1}`}
              </span>
            ))}
          </div>
        ) : null}
        <div className="prob">
          <span className="lbl">{step.problemLabel}</span>
          <p>
            <Sub text={step.problem} />
          </p>
        </div>
        <div className="nb" aria-label="สมุดคำนวณ">
          <h3>
            <Sub text={step.title} />
          </h3>
          <div className="chain" data-testid="chain">
            {shown.map((it, i) => {
              const b = res[i];
              if (!b) return null;
              const nt = tokenOf(i, "n");
              const dt = b.d ? tokenOf(i, "d") : undefined;
              const locked = it.id === CARRY_ID;
              return (
                <span className="pair" key={`${it.id}-${i}`}>
                  {i ? (
                    <span className="times" aria-hidden="true">
                      ×
                    </span>
                  ) : null}
                  <button
                    className={`blk${locked ? " locked" : ""}`}
                    type="button"
                    aria-pressed={selIdx === i}
                    aria-label={locked ? "ผลจากขั้นที่ 1 ของเธอ" : `เลือกบล็อกที่ ${i + 1}`}
                    data-block={it.id}
                    onClick={() => !readOnly && setSel(selIdx === i ? null : i)}
                  >
                    <Frac n={b.n} d={b.d} nc={nt?.cancelled} dc={dt?.cancelled} />
                  </button>
                </span>
              );
            })}
            {readOnly ? null : (
              <span className="pair">
                {shown.length ? (
                  <span className="times" aria-hidden="true">
                    ×
                  </span>
                ) : null}
                <span className="blk empty">แตะบล็อกเพื่อต่อ</span>
              </span>
            )}
          </div>
          {!readOnly && selBlock ? (
            <div className="selbar on" data-testid="selbar">
              <span className="selname">
                <span>บล็อกที่เลือก</span>
                <span>
                  <Frac n={selBlock.n} d={selBlock.d} />
                </span>
              </span>
              <button className="act" type="button" data-act="flip" disabled={!canFlip || selLocked} onClick={flip}>
                กลับด้าน
              </button>
              <button className="act" type="button" data-act="rm" disabled={selLocked} onClick={remove}>
                เอาออก
              </button>
            </div>
          ) : null}
          <div className="readout" aria-live="polite" data-testid="readout">
            <span className="k">ผลตอนนี้ =</span>
            <b className="num rd-num" data-testid="readout-value">
              {view.value === null ? "0" : fmtValue(view.value)}
            </b>
            {res.length === 0 ? null : view.resN.length === 0 && view.resD.length === 0 ? (
              <span className="fr single">
                <span className="n">ไม่มีหน่วย</span>
              </span>
            ) : view.resD.length === 0 ? (
              <b data-testid="readout-units">
                {view.resN.map((u, i) => (
                  <span key={i}>
                    {i ? " × " : ""}
                    <Sub text={u} />
                  </span>
                ))}
              </b>
            ) : (
              <span className="fr" data-testid="readout-units">
                <span className="n">
                  {view.resN.length ? view.resN.map((u, i) => <span key={i}>{i ? " × " : ""}<Sub text={u} /></span>) : "1"}
                </span>
                <span className="bar" />
                <span className="d">
                  {view.resD.map((u, i) => (
                    <span key={i}>
                      {i ? " × " : ""}
                      <Sub text={u} />
                    </span>
                  ))}
                </span>
              </span>
            )}
          </div>
        </div>
        {readOnly ? null : (
          <div>
            <div className="tray-h">
              <h3>บล็อกที่มี</h3>
              <small>{step.hint}</small>
            </div>
            <div className="tray" data-testid="tray">
              {step.tray.map((id) => {
                const def = data.blocks[id];
                if (!def) return null;
                const used = items.some((c) => c.id === id);
                return (
                  <button key={id} className={`tag${used ? " used" : ""}`} type="button" disabled={used} data-add={id} onClick={() => add(id)}>
                    <Frac n={def.n} d={def.d} />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <div className="cta">
        {last || readOnly ? (
          <>
            <button className="act primary" type="button" data-testid="enter-lab" onClick={onEnter}>
              {readOnly ? "กลับเข้าแล็บ" : step.ctaLabel}
            </button>
            <small>{readOnly ? "ค่าที่คำนวณถูกล็อกแล้ว แก้ไม่ได้" : step.ctaNote}</small>
          </>
        ) : (
          <>
            <button className="act primary" type="button" data-testid="next-step" onClick={goNext}>
              {step.ctaLabel}
            </button>
            <small>{step.ctaNote}</small>
          </>
        )}
      </div>
    </div>
  );
}
