"use client";
/**
 * หน้าหลังครูปิดด่าน (แบบ student/07-between สถานะ 4-5)
 *  - ผู้เล่นมีครั้งที่ไม่เสร็จ: บอกตรง ๆ ว่า ไม่เสร็จ (ครั้งที่ได้ผลแล้วยังนับ ไม่ใช่ความผิดของผู้เล่น)
 *  - ไม่มี: รอครูเปิดด่านถัดไป
 *  - หน้านี้เปลี่ยนเองเมื่อครูเปิดขั้นถัดไป (Router ส่งกลับ main) ไม่มีปุ่มข้ามขั้น
 * ระหว่างครูนับถอยหลังปิดด่านไม่มีหน้านี้ — ผู้เล่นอยู่หน้าเดิมและเห็นแถบเล็กด้านบน (ClosingFrame / ClosingBanner)
 */
import type { MissionId } from "@/core";
import { Icon } from "@/ui/icons";
import { WaitArt } from "@/ui/wait-art";
import { useStudent } from "../context";
import { buildBetweenModel } from "../between-logic";
import { MISSION_TITLE } from "../result-logic";
import { BIG_BTN_STYLE, PlainHeader } from "../ui";

export function BetweenScreen(props: { mission: MissionId; onOpenAnswers: (m: MissionId) => void }) {
  const { mission, onOpenAnswers } = props;
  const { session, attempts } = useStudent();
  const model = buildBetweenModel(mission, attempts);
  const head = <PlainHeader title={MISSION_TITLE[mission]} line={`เลขที่ ${session.studentNumber} ห้อง ${session.classroom}`} />;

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
