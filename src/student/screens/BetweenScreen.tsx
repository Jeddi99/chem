"use client";
/**
 * หน้ารอระหว่างด่าน (แบบ student/07-between สถานะ 2-5; สถานะ 1 = แถบนับถอยหลังบนหน้าแล็บ อยู่ที่ ClosingBanner)
 *  - ครูกดปิดด่าน (นับถอยหลัง 30 วินาที ไม่มีปุ่มยกเลิก): มีครั้งที่ค้าง → ปุ่ม "กลับไปทำต่อ" · ไม่มีครั้งที่ค้าง → บอกให้สบายใจ
 *  - ครูปิดด่านแล้ว: ผู้เล่นมีครั้งที่ไม่เสร็จ → บอกตรง ๆ ว่า ไม่เสร็จ (ครั้งที่ได้ผลแล้วยังนับ ไม่ใช่ความผิดของผู้เล่น) · ไม่มี → รอครูเปิดด่านถัดไป
 *  - หน้านี้เปลี่ยนเองเมื่อครูเปิดขั้นถัดไป (Router ส่งกลับ main) ไม่มีปุ่มข้ามขั้น
 */
import type { CSSProperties } from "react";
import type { MissionId } from "@/core";
import { CLOSING_COUNTDOWN_MS } from "@/store";
import { Icon } from "@/ui/icons";
import { WaitArt } from "@/ui/wait-art";
import { useStudent } from "../context";
import { useRemainingSec } from "../hooks";
import { buildBetweenModel } from "../between-logic";
import { MISSION_TITLE } from "../result-logic";
import { BIG_BTN_STYLE, PlainHeader } from "../ui";

export function BetweenScreen(props: { mission: MissionId; onOpenAnswers: (m: MissionId) => void; onBackToLab: () => void }) {
  const { mission, onOpenAnswers, onBackToLab } = props;
  const { room, session, attempts, now } = useStudent();
  const closing = room.closing && room.closing.mission === mission ? room.closing : null;
  const closed = room.closedMissions.includes(mission);
  const model = buildBetweenModel(mission, attempts, { closed });
  const sec = useRemainingSec(closing ? closing.endsAtMs : null, now);
  const head = <PlainHeader title={MISSION_TITLE[mission]} line={`เลขที่ ${session.studentNumber} ห้อง ${session.classroom}`} />;
  const total = CLOSING_COUNTDOWN_MS / 1000;
  const p = sec === null ? 1 : Math.max(0, Math.min(1, sec / total));
  const bar = (
    <div className="cdbar" aria-hidden="true">
      <i style={{ ["--p" as string]: p } as CSSProperties} />
    </div>
  );

  if (model.kind === "countdown") {
    const pending = model.pendingNo !== null;
    const msg = pending
      ? `ครั้งที่ ${model.pendingNo} ของเธอยังไม่ได้ผล ถ้าส่งผลไม่ทันเมื่อหมดเวลา จะบันทึกเป็น ไม่เสร็จ`
      : model.neverStarted
        ? "ด่านนี้ยังไม่มีผลของเธอ ถ้าไม่ได้เริ่มทำก่อนหมดเวลา ด่านนี้จะเป็นค่าว่าง"
        : "ผลครั้งที่ทำของเธอถูกเก็บครบแล้ว ไม่ต้องทำอะไร";
    return (
      <section className="screen" data-active aria-label={`ครูกำลังปิดด่าน ${mission}`} data-testid="between" data-state="countdown">
        {head}
        <div className="col">
          <span className="st-badge">
            <Icon name="clock" size={16} />
            ครูกำลังปิดด่าน {mission}
          </span>
          <div className="cd" role="timer" aria-label="เวลาก่อนปิดด่าน">
            <span className="n num" data-testid="between-count">
              {sec ?? ""}
            </span>
            <span className="u">วินาทีก่อนปิดด่าน</span>
          </div>
          {bar}
          <p className="lead">{msg}</p>
          {model.keptLine ? (
            <p className="sub" style={{ textAlign: "center" }}>
              {model.keptLine}
            </p>
          ) : null}
          {pending || model.neverStarted ? (
            <button className="act primary wide push" type="button" style={BIG_BTN_STYLE} data-testid="between-back" onClick={onBackToLab}>
              {pending ? "กลับไปทำต่อ" : "เข้าไปทำด่านนี้"}
            </button>
          ) : (
            <p className="sub push" style={{ textAlign: "center" }}>
              หน้านี้จะเปลี่ยนเองเมื่อครบเวลา
            </p>
          )}
        </div>
      </section>
    );
  }

  if (model.kind === "incomplete") {
    return (
      <section className="screen" data-active aria-label={`ครูปิดด่าน ${mission} แล้ว`} data-testid="between" data-state="incomplete">
        {head}
        <div className="col">
          <span className="st-badge grey">
            <Icon name="flag" size={16} />
            ครูปิดด่าน {mission} แล้ว
          </span>
          <h1 className="h1">{model.title}</h1>
          <p className="lead">หมดเวลาก่อนได้ผลของครั้งนี้ {model.tail}</p>
          <dl className="facts-row" data-testid="between-facts">
            {model.facts.map(([k, v]) => (
              <div key={k} style={{ display: "contents" }}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="locked">
            <Icon name="lock" size={20} />
            <span>การจัดอันดับใช้ครั้งที่ดีที่สุดของด่านนี้ ครูต้องไปด่านถัดไปตามเวลาเรียน ไม่ใช่ความผิดของเธอ</span>
          </div>
          <button className="act primary wide push" type="button" style={BIG_BTN_STYLE} data-testid="between-answers" onClick={() => onOpenAnswers(mission)}>
            ดูเฉลยด่าน {mission}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="screen" data-active aria-label={`ด่าน ${mission} ปิดแล้ว`} data-testid="between" data-state="waiting-next">
      {head}
      <div className="col">
        <span className="st-badge ok">
          <Icon name="check" size={16} sw={3} />
          ด่าน {mission} ปิดแล้ว
        </span>
        <h1 className="h1">รอครูเปิด{model.nextLabel}</h1>
        <WaitArt />
        <p className="lead">
          เฉลยวิธีคิดด่าน {mission} เปิดให้ดูแล้ว ดูแท่นรางวัลของด่านนี้ได้บนจอหน้าห้อง ส่วนอันดับของเธอดูได้ที่หน้าผล
          {model.blank ? " (ด่านนี้ไม่มีผลของเธอ เป็นค่าว่าง)" : ""}
        </p>
        <button className="entry" type="button" data-testid="between-answers" onClick={() => onOpenAnswers(mission)}>
          <span>ดูเฉลยด่าน {mission}</span>
          <Icon name="chevRight" size={18} />
        </button>
        <p className="sub push" style={{ textAlign: "center" }}>
          หน้านี้จะเปลี่ยนเองเมื่อครูเปิด{model.nextLabel}
        </p>
      </div>
    </section>
  );
}
