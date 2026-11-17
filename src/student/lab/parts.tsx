"use client";
/** ส่วนประกอบหน้าแล็บที่ใช้ร่วมกัน: หัวจอ, การ์ดเป้าหมาย, ฉาก SVG, ตัวหน่วยตัวห้อย, แถบนับถอยหลังปิดด่าน, หน้าต่างยืนยัน */
import { Fragment, useEffect, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import { CLOSING_COUNTDOWN_MS } from "@/store";
import type { MissionId } from "@/core";
import { Icon } from "@/ui/icons";
import { useStudent } from "../context";
import { closingAnnounceSec } from "../closing-logic";
import { useRemainingSec } from "../hooks";
import { HintButton } from "../hint/HintButton";
import { useModalDialog } from "../modal-dialog";
import type { SceneData } from "./svg-kit";

/** KMnO4 → KMnO₄ (ตัวห้อย) */
export function Sub({ text }: { text: string }) {
  const parts = text.split(/(KMnO4)/);
  return (
    <>
      {parts.map((p, i) =>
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

/** หัวจอแล็บ: ไม่มีนาฬิกา (R2) ปุ่ม "ส่งผล" อยู่หัวจอตลอดช่วงที่อยู่ที่โต๊ะ · hintMission = มีปุ่ม "คำใบ้" (ด่าน 1-4 ทุกหน้าของด่าน ยกเว้นหน้าผล) ขวาสุดก่อนปุ่มส่งผล (Dev 7b) */
export function LabHeader({
  title,
  line,
  onBack,
  backLabel = "ออกจากด่าน",
  submit,
  hintMission,
}: {
  title: string;
  line: string;
  onBack?: () => void;
  backLabel?: string;
  submit?: { onClick: () => void; disabled?: boolean };
  hintMission?: MissionId;
}) {
  return (
    <header className="a-top">
      {onBack ? (
        <button className="ibtn" type="button" aria-label={backLabel} onClick={onBack}>
          <Icon name="chevLeft" size={22} />
        </button>
      ) : (
        <span className="ibtn" aria-hidden="true" style={{ visibility: "hidden" }} />
      )}
      <div className="a-title">
        <strong><Sub text={title} /></strong>
        <span>{line}</span>
      </div>
      {hintMission !== undefined || submit ? (
        <div className="a-right">
          {hintMission !== undefined ? <HintButton mission={hintMission} /> : null}
          {submit ? (
            <button className="act sub-btn" type="button" aria-label="ส่งผลครั้งนี้" disabled={submit.disabled} onClick={submit.onClick}>
              ส่งผล
            </button>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}

/** การ์ดเป้าหมายของด่าน + ค่าที่ผู้เล่นคำนวณเอง (own = null → ไม่แสดงช่องขวา) */
export function GoalStrip({ goal, own }: { goal: { label: string; strong: string; sub: string }; own?: { label: string; value: string } | null }) {
  return (
    <div className="a-goal">
      <div className="g1">
        <span className="lbl">{goal.label}</span>
        <strong>
          <Sub text={goal.strong} />
        </strong>
        <span className="sub">
          <Sub text={goal.sub} />
        </span>
      </div>
      {own ? (
        <div className="calc">
          <span className="lbl">{own.label}</span>
          <strong className="num">{own.value}</strong>
        </div>
      ) : null}
    </div>
  );
}

/** ฉาก SVG 360×420 + ปุ่มกดอุปกรณ์ + ป้ายชื่อ (ข้อความป้ายมาจากโค้ดเรา ไม่ใช่ข้อมูลผู้ใช้) */
export function SceneView({
  scene,
  onObj,
  selected,
  style,
  children,
  testId,
}: {
  scene: SceneData;
  onObj?: (key: string) => void;
  selected?: string | null;
  style?: CSSProperties;
  children?: ReactNode;
  testId?: string;
}) {
  return (
    <div className="a-scene" style={style} data-testid={testId}>
      <svg viewBox={`0 0 ${scene.w} ${scene.h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scene.svg }} />
      {scene.buttons.map((b) => (
        <button
          key={b.key}
          className="obj"
          type="button"
          data-obj={b.key}
          aria-label={b.label}
          aria-pressed={selected === b.key}
          onClick={() => onObj?.(b.key)}
          style={{ left: b.left, top: b.top, width: b.width, height: b.height }}
        />
      ))}
      {scene.caps.map((c, i) => (
        <span key={i} className={`cap${c.two ? " two" : ""}`} style={{ left: c.left, top: c.top, ...(c.muted ? { color: "var(--muted)" } : null) }} dangerouslySetInnerHTML={{ __html: c.html }} />
      ))}
      {children}
    </div>
  );
}

/** ปุ่ม "กลับโต๊ะ" ลอยบนซ้ายของฉากขยาย */
export function BackToBench({ onClick }: { onClick: () => void }) {
  return (
    <button className="act" type="button" onClick={onClick} style={{ position: "absolute", left: 10, top: 10, minHeight: 44, background: "var(--card)", padding: "6px 12px 6px 6px" }}>
      <Icon name="chevLeft" size={22} />
      กลับโต๊ะ
    </button>
  );
}

/**
 * แถบนับถอยหลังปิดด่าน (30 วินาที ไม่มีปุ่มยกเลิก) — แถบเล็กด้านบนจอ ผู้เล่นอยู่หน้าเดิมและทำต่อได้ทันที (ไม่มีหน้าเต็มจอ)
 * ติดตั้งที่เดียวใน ClosingFrame (StudentApp) ครอบทุกหน้าของด่าน · ความสูงคงที่ระหว่างนับ (ตัวเลขใช้ tabular-nums, ข้อความไม่เปลี่ยน) เนื้อหาใต้แถบไม่ขยับทุกวินาที
 * โปรแกรมอ่านจอ: aria-live polite ไม่แย่งโฟกัส และประกาศเป็นช่วง (30/20/10/5 วินาที) แทนการอ่านทุกวินาที — ตัวเลขบนจอซ่อนจากโปรแกรมอ่านจอ
 */
export function ClosingBanner({ mission, endsAtMs }: { mission: number; endsAtMs: number }) {
  const { now } = useStudent();
  const sec = useRemainingSec(endsAtMs, now);
  const total = CLOSING_COUNTDOWN_MS / 1000;
  const p = sec === null ? 1 : Math.max(0, Math.min(1, sec / total));
  return (
    <div className="cdbanner" role="status" aria-live="polite" aria-atomic="true" data-testid="closing-banner">
      <span className="sr" data-testid="closing-announce">
        ครูกำลังปิดด่าน {mission} เหลือไม่เกิน {closingAnnounceSec(sec)} วินาที ถ้ายังไม่ได้ผล ครั้งนี้จะบันทึกเป็น ไม่เสร็จ
      </span>
      <span className="cdb-ico" aria-hidden="true">
        <Icon name="clock" size={20} />
      </span>
      <p aria-hidden="true">
        <b>ครูกำลังปิดด่าน {mission}</b> ถ้ายังไม่ได้ผล ครั้งนี้จะบันทึกเป็น ไม่เสร็จ
      </p>
      <span className="n" aria-hidden="true" data-testid="closing-seconds">
        {sec ?? ""}
      </span>
      <span className="u" aria-hidden="true">
        วินาที
      </span>
      <div className="cdbar" aria-hidden="true">
        <i style={{ ["--p" as string]: p } as CSSProperties} />
      </div>
    </div>
  );
}

/**
 * หน้าต่างยืนยัน (ปุ่มที่ปลอดภัย "ยังไม่ส่ง ทำต่อ" อยู่ซ้าย)
 * ค่าเริ่มต้นคือหน้าต่างยืนยันส่งผลของด่านแล็บเหมือนเดิมทุกอย่าง · ส่ง modal = เปิดโฟกัสที่ปุ่มที่ปลอดภัย กักโฟกัสในหน้าต่าง กด Esc = onStay (หน้าจบเกม "ออกจากห้องเกม" การ์ด Dev 6)
 */
export function ConfirmSheet({
  title,
  detail,
  stay,
  go,
  onStay,
  onGo,
  label = "ยืนยันส่งผล",
  testId = "confirm-sheet",
  stayTestId,
  goTestId = "confirm-go",
  modal = false,
  returnFocusTo,
}: {
  title: string;
  detail: string;
  stay: string;
  go: string;
  onStay: () => void;
  onGo: () => void;
  label?: string;
  testId?: string;
  stayTestId?: string;
  goTestId?: string;
  modal?: boolean;
  /** modal: ปุ่มที่ต้องได้โฟกัสคืนเมื่อปิดหน้าต่าง (ปุ่มที่เปิดหน้าต่าง) */
  returnFocusTo?: React.RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useModalDialog(ref, modal, onStay, returnFocusTo);
  return (
    <>
      <div className="scrim" />
      <div ref={ref} className="sheet-over" role="dialog" aria-modal={modal ? true : undefined} aria-label={label} data-testid={testId}>
        <h2 className="h3">{title}</h2>
        <p className="sub" style={{ fontSize: "var(--text-md)", color: "var(--ink)" }}>
          {detail}
        </p>
        <div className="acts">
          <button className="act primary" type="button" data-autofocus={modal ? "" : undefined} data-testid={stayTestId} onClick={onStay} style={{ justifyContent: "center" }}>
            {stay}
          </button>
          <button className="act" type="button" data-testid={goTestId} onClick={onGo} style={{ justifyContent: "center" }}>
            {go}
          </button>
        </div>
      </div>
    </>
  );
}

/**
 * เมื่อมีหน้าต่างครอบ (overlay) เลื่อนหน้าจอขึ้นบนสุดและล็อกการเลื่อน เพื่อให้แผ่นยืนยันอยู่ในกรอบที่เห็น
 * restoreScroll = ปิดหน้าต่างแล้วเลื่อนกลับไปตำแหน่งเดิม (หน้ายาวอย่างหน้าจบเกม ที่ปุ่มเปิดหน้าต่างอยู่ล่างจอ) — ค่าเริ่มต้นไม่คืน เหมือนเดิม
 */
export function useOverlayLock(ref: React.RefObject<HTMLElement | null>, active: boolean, restoreScroll = false): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    const top = el.scrollTop;
    el.scrollTo({ top: 0 });
    const prev = el.style.overflowY;
    el.style.overflowY = "hidden";
    return () => {
      el.style.overflowY = prev;
      if (restoreScroll) el.scrollTo({ top });
    };
  }, [ref, active, restoreScroll]);
}

/** กดค้าง: เรียก onTick ทุก intervalMs จนปล่อย (pointer up/cancel/leave) — ติ๊กแรกเรียกทันที */
export function useHold(onTick: (tick: number) => void, onRelease: () => void, intervalMs: number) {
  const timer = useRef<number | null>(null);
  const tickRef = useRef(onTick);
  const relRef = useRef(onRelease);
  useEffect(() => {
    tickRef.current = onTick;
    relRef.current = onRelease;
  });
  const stop = () => {
    if (timer.current !== null) {
      window.clearInterval(timer.current);
      timer.current = null;
      relRef.current();
    }
  };
  useEffect(() => () => {
    if (timer.current !== null) window.clearInterval(timer.current);
  }, []);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      stop();
      let t = 0;
      tickRef.current(t);
      timer.current = window.setInterval(() => {
        t += 1;
        tickRef.current(t);
      }, intervalMs);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    // ผู้ใช้คีย์บอร์ด/โปรแกรมอ่านจอ: กด Enter/Space = 1 ติ๊ก
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        tickRef.current(0);
        relRef.current();
      }
    },
  };
}
