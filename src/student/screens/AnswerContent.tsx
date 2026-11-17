"use client";
/**
 * ตัวแสดงเฉลยวิธีคิดรายด่าน (แบบ student/08-answers สถานะ 1-4) — DOM/คลาสเหมือนเดิมทุกอย่าง
 * เนื้อหา (ข้อความ ตัวเลข การคำนวณ หมายเหตุ) ไม่อยู่ในไฟล์นี้อีกแล้ว (Dev 8): มาจาก `doc` ที่เซิร์ฟเวอร์ส่งให้หลังครูปิดด่านเท่านั้น (GameStore.getMissionAnswer → core/answer-docs.ts)
 * แถว Molecular X-Ray (ด่าน 3-4) มาจาก prop `xray` ที่ AnswersScreen ส่งให้เมื่อ FEATURE_FLAGS.xray เปิดเท่านั้น (ปิด = ไม่มีแถวนี้)
 */
import { Fragment, createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { AnswerBlock, AnswerDoc, AnswerFraction, AnswerRich } from "@/core";
import { Icon } from "@/ui/icons";
import type { MineRow } from "../answers-logic";
import type { AnswerHintBox } from "../score-logic";
import { AnswerHints } from "../score-parts";

const HintBoxCtx = createContext<AnswerHintBox | null>(null);

/** KMnO4 → KMnO₄ (ตัวห้อย) */
function Sub({ text }: { text: string }) {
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

/** ข้อความ Rich: `_{…}` ตัวห้อย · `^{…}` ตัวยก · KMnO4 → KMnO₄ */
export function Rich({ text }: { text: AnswerRich }) {
  const parts = text.split(/(_\{[^}]*\}|\^\{[^}]*\})/);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("_{")) return <sub key={i}>{p.slice(2, -1)}</sub>;
        if (p.startsWith("^{")) return <sup key={i}>{p.slice(2, -1)}</sup>;
        return <Sub key={i} text={p} />;
      })}
    </>
  );
}

/** เศษส่วนแบบเดียวกับตัวต่อบล็อก; cn/cd = หน่วยถูกตัด (ขีดฆ่า) */
function Fr({ nv, nu, dv, du, cn, cd }: AnswerFraction) {
  const n = (
    <span className="n">
      <Rich text={nv} />{" "}
      <span className={`u${cn ? " cx" : ""}`}>
        <Sub text={nu} />
      </span>
    </span>
  );
  if (dv === undefined) return <span className="fr single">{n}</span>;
  return (
    <span className="fr">
      {n}
      <span className="bar" />
      <span className="d">
        <Rich text={dv} />{" "}
        <span className={`u${cd ? " cx" : ""}`}>
          <Sub text={du ?? ""} />
        </span>
      </span>
    </span>
  );
}

const X = (
  <span className="times" aria-hidden="true">
    ×
  </span>
);

function Calc({ parts, res }: { parts: AnswerFraction[]; res: AnswerRich }) {
  return (
    <div className="calc" role="group" aria-label="การคำนวณ">
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 ? X : null}
          <Fr {...p} />
        </Fragment>
      ))}
      <span className="eq" aria-hidden="true">
        =
      </span>
      <span className="res">
        <Rich text={res} />
      </span>
    </div>
  );
}

function Steps({ items }: { items: AnswerRich[] }) {
  return (
    <ol className="steps">
      {items.map((t, i) => (
        <li key={i}>
          <div>
            <Rich text={t} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function Sec({ title, children }: { title: AnswerRich; children: ReactNode }) {
  return (
    <div className="sec">
      <h2 className="h3">
        <Rich text={title} />
      </h2>
      {children}
    </div>
  );
}

function Block({ b, xray }: { b: AnswerBlock; xray?: ReactNode }) {
  switch (b.t) {
    case "p":
      return (
        <p style={{ margin: 0 }}>
          <Rich text={b.text} />
        </p>
      );
    case "sub":
      return (
        <p className="sub">
          <Rich text={b.text} />
        </p>
      );
    case "calc":
      return <Calc parts={b.parts} res={b.res} />;
    case "steps":
      return <Steps items={b.items} />;
    case "facts":
      return (
        <dl className="facts-row">
          {b.rows.map(([dt, dd]) => (
            <Fragment key={dt}>
              <dt>{dt}</dt>
              <dd>{dd}</dd>
            </Fragment>
          ))}
        </dl>
      );
    case "xray":
      return <>{xray}</>;
  }
}

function Mine({ rows }: { rows: MineRow[] }) {
  const hintBox = useContext(HintBoxCtx);
  return (
    <>
      <div className="sec" data-testid="answers-mine">
        <h2 className="h3">สิ่งที่พบในครั้งแรกของเธอ</h2>
        <div className="mine">
          {rows.map((r) => (
            <div className="row" key={r.axis}>
              <span className="axis">{r.axis}</span>
              <span>{r.text}</span>
            </div>
          ))}
        </div>
      </div>
      {hintBox ? <AnswerHints box={hintBox} /> : null}
    </>
  );
}

function ClosedBadge({ mission }: { mission: number }) {
  return (
    <span className="st-badge ok">
      <Icon name="check" size={16} sw={3} />
      ด่าน {mission} ปิดแล้ว
    </span>
  );
}

function Note({ mission, text }: { mission: number; text: AnswerRich | null }) {
  if (!text) return null;
  return (
    <div className="note" role="note" data-testid="answers-note">
      <Icon name="info" size={22} />
      <div>
        <strong>{mission === 4 ? "หมายเหตุจากคู่มือครู" : "หมายเหตุ"}</strong>
        <br />
        <Sub text={text} />
      </div>
    </div>
  );
}

/** `xray` = แถวเปิด Molecular X-Ray (ด่าน 3-4 เท่านั้น ผู้เรียกส่งมาเมื่อธงเปิด) แทรกในหัวข้อที่แบบกำหนด · `hints` = กล่อง "คำใบ้ที่เธอเปิดในด่านนี้" (การ์ด Dev 7c) วางต่อจากกล่อง "สิ่งที่พบในครั้งแรกของเธอ" */
export function AnswerContent({ doc, mine, xray, hints }: { doc: AnswerDoc; mine: MineRow[]; xray?: ReactNode; hints?: AnswerHintBox | null }) {
  return (
    <HintBoxCtx.Provider value={hints ?? null}>
      <ClosedBadge mission={doc.mission} />
      <h1 className="h2">
        <Rich text={doc.title} />
      </h1>
      <Mine rows={mine} />
      {doc.sections.map((s, i) => (
        <Sec key={i} title={s.title}>
          {s.blocks.map((b, k) => (
            <Block key={k} b={b} xray={xray} />
          ))}
        </Sec>
      ))}
      <Note mission={doc.mission} text={doc.note} />
      <p className="sub">อ้างอิง: {doc.source}</p>
    </HintBoxCtx.Provider>
  );
}
