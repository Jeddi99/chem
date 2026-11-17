"use client";
/**
 * เนื้อหาเฉลยวิธีคิดรายด่าน (แบบ student/08-answers สถานะ 1-4) — ข้อความและตัวเลขตรงแบบที่อนุมัติ + หมายเหตุจาก docs/CONTENT-ADDENDUM.md ข้อ 4
 * ตัวเลขทุกค่าถูกตรวจกับ core (`referenceSolution`) ใน answers.test.ts · แถว Molecular X-Ray (ด่าน 3-4) มาจาก prop `xray` ที่ AnswersScreen ส่งให้เมื่อ FEATURE_FLAGS.xray เปิดเท่านั้น (ปิด = ไม่มีแถวนี้)
 */
import { Fragment, createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { MissionId } from "@/core";
import { Icon } from "@/ui/icons";
import { ANSWER_NOTES } from "@/content/addendum";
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

/** เศษส่วนแบบเดียวกับตัวต่อบล็อก; cn/cd = หน่วยถูกตัด (ขีดฆ่า) */
function Fr({ nv, nu, dv, du, cn, cd }: { nv: ReactNode; nu: string; dv?: ReactNode; du?: string; cn?: boolean; cd?: boolean }) {
  const n = (
    <span className="n">
      {nv}{" "}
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
        {dv}{" "}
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

function Calc({ parts, res }: { parts: ReactNode[]; res: ReactNode }) {
  return (
    <div className="calc" role="group" aria-label="การคำนวณ">
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 ? X : null}
          {p}
        </Fragment>
      ))}
      <span className="eq" aria-hidden="true">
        =
      </span>
      <span className="res">{res}</span>
    </div>
  );
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="steps">
      {items.map((t, i) => (
        <li key={i}>
          <div>{t}</div>
        </li>
      ))}
    </ol>
  );
}

function Sec({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="sec">
      <h2 className="h3">{title}</h2>
      {children}
    </div>
  );
}

const Src = ({ t }: { t: string }) => <p className="sub">อ้างอิง: {t}</p>;
const P = ({ children }: { children: ReactNode }) => <p style={{ margin: 0 }}>{children}</p>;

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

function ClosedBadge({ mission }: { mission: MissionId }) {
  return (
    <span className="st-badge ok">
      <Icon name="check" size={16} sw={3} />
      ด่าน {mission} ปิดแล้ว
    </span>
  );
}

function Note({ mission }: { mission: MissionId }) {
  const t = ANSWER_NOTES[mission];
  if (!t) return null;
  return (
    <div className="note" role="note" data-testid="answers-note">
      <Icon name="info" size={22} />
      <div>
        <strong>{mission === 4 ? "หมายเหตุจากคู่มือครู" : "หมายเหตุ"}</strong>
        <br />
        <Sub text={t} />
      </div>
    </div>
  );
}

function Mission1({ mine }: { mine: MineRow[] }) {
  return (
    <>
      <ClosedBadge mission={1} />
      <h1 className="h2">ตวง NaCl 10.00 mL ให้แม่นยำ: ใช้ปิเปตต์</h1>
      <Mine rows={mine} />
      <Sec title="วิธีคิด">
        <P>ปิเปตต์มีขีดบอกปริมาตรที่ละเอียด จึงตวงได้แม่นกว่า ส่วนบีกเกอร์บอกปริมาตรได้โดยประมาณ ถ้าต้องการ 10.00 mL ที่ถูกต้องแม่นยำ ให้ใช้ปิเปตต์</P>
      </Sec>
      <Sec title="การอ่านท้องน้ำ">
        <Steps items={["ให้สายตาอยู่ระดับเดียวกับขีด", "ท้องน้ำของน้ำในหลอดแก้วโค้งเว้า ขอบติดผนังสูง ตรงกลางต่ำ", "อ่านที่จุดต่ำสุดของท้องน้ำ ไม่อ่านที่ขอบที่ติดผนัง"]} />
      </Sec>
      <Note mission={1} />
      <Src t="คู่มือครู สสวท. เคมี เล่ม 2 หน้า 62 ข้อ 6 (ตรวจสอบความรู้ก่อนเรียน)" />
    </>
  );
}

function Mission2({ mine }: { mine: MineRow[] }) {
  return (
    <>
      <ClosedBadge mission={2} />
      <h1 className="h2">เตรียม NaCl 0.40 mol/L 100 mL จากผลึก</h1>
      <Mine rows={mine} />
      <Sec title="วิธีคิด หามวล NaCl">
        <P>มวลต่อโมลของ NaCl = 58.44 g/mol หน่วยที่ตัดกันแล้วเหลือ g NaCl</P>
        <Calc
          parts={[<Fr key="a" nv="0.40" nu="mol NaCl" dv="1" du="L sol" cn cd />, <Fr key="b" nv="100" nu="mL sol" cn />, <Fr key="c" nv="58.44" nu="g NaCl" dv="1" du="mol NaCl" cd />, <Fr key="d" nv="1" nu="L sol" dv="1000" du="mL sol" cn cd />]}
          res="2.3 g NaCl"
        />
        <p className="sub">ตัวอย่างในคู่มือชั่งได้จริง 2.338 g ได้ความเข้มข้น 0.4001 mol/L ถ้าชั่ง 2.300 g พอดี จะได้ 0.3936 mol/L (ความแม่นยำ 98.4 %)</p>
      </Sec>
      <Sec title="วิธีเตรียม">
        <Steps
          items={[
            "ชั่ง NaCl แล้วละลายด้วยน้ำกลั่นในบีกเกอร์ให้หมด",
            "เทสารละลายลงขวดกำหนดปริมาตร 100 mL ผ่านกรวย",
            "ชะบีกเกอร์และแท่งแก้วคนด้วยน้ำกลั่น แล้วเทลงขวด",
            "หมุนวนขวด",
            "เติมน้ำกลั่นเป็นช่วง ๆ ไม่เติมครั้งเดียวจนถึงขีด เพราะที่ว่างเหลือน้อย เขย่าไม่สะดวก",
            "ปรับท้องน้ำด้วยหลอดหยดให้จุดต่ำสุดตรงขีด",
          ]}
        />
      </Sec>
      <Sec title="ถ้าข้ามบางขั้น (ค่าจำลองในเกม)">
        <dl className="facts-row">
          <dt>ไม่ชะบีกเกอร์</dt>
          <dd>ตัวละลายหาย 2.0 %</dd>
          <dt>ไม่ชะแท่งแก้วคน</dt>
          <dd>หาย 0.5 %</dd>
          <dt>ไม่ละลายให้หมดก่อนเท</dt>
          <dd>หาย 3.0 %</dd>
          <dt>ไม่ใช้กรวย</dt>
          <dd>หาย 1.0 %</dd>
        </dl>
        <p className="sub">ถ้าปรับปริมาตรเกินขีด ความเข้มข้นจะน้อยกว่าที่ต้องการ และคำนวณความเข้มข้นที่ถูกต้องไม่ได้</p>
      </Sec>
      <Note mission={2} />
      <Src t="คู่มือครู สสวท. เคมี เล่ม 2 หน้า 76 ถึง 78 กิจกรรม 5.1 ตอนที่ 1" />
    </>
  );
}

function Mission3({ mine, xray }: { mine: MineRow[]; xray?: ReactNode }) {
  return (
    <>
      <ClosedBadge mission={3} />
      <h1 className="h2">เจือจาง NaCl 0.4001 mol/L เป็น 0.040 mol/L 100 mL</h1>
      <Mine rows={mine} />
      <Sec title="ขั้นที่ 1 หาจำนวนโมลที่ต้องมี">
        <Calc parts={[<Fr key="a" nv="0.040" nu="mol NaCl" dv="1000" du="mL sol" cd />, <Fr key="b" nv="100" nu="mL sol" cn />]} res="0.0040 mol NaCl" />
      </Sec>
      <Sec title="ขั้นที่ 2 หาปริมาตรสารละลายเข้มข้น">
        <Calc parts={[<Fr key="a" nv="0.0040" nu="mol NaCl" cn />, <Fr key="b" nv="1000" nu="mL sol" dv="0.4001" du="mol NaCl" cd />]} res="10 mL sol" />
        <p className="sub">ปิเปตต์ NaCl 0.4001 mol/L ปริมาตร 10 mL ลงขวดกำหนดปริมาตร 100 mL แล้วปรับปริมาตรด้วยน้ำกลั่น</p>
      </Sec>
      <Sec
        title={
          <>
            อีกวิธี M<sub>1</sub>V<sub>1</sub> = M<sub>2</sub>V<sub>2</sub>
          </>
        }
      >
        <P>
          0.4001 × V<sub>1</sub> = 0.040 × 100 ได้ V<sub>1</sub> ≈ 10 mL ได้คำตอบเดียวกัน
        </P>
      </Sec>
      <Sec title="ทำไมความเข้มข้นลดลง">
        <P>การเจือจางทำให้จำนวนโมลตัวละลายคงที่ แต่เติมตัวทำละลายจนปริมาตรเพิ่มขึ้น ความเข้มข้นจึงลดลง</P>
        {xray}
      </Sec>
      <Sec title="วิธีปฏิบัติ">
        <Steps
          items={[
            "ปิเปตต์สารละลายเข้มข้น 10 mL ปล่อยลงขวดกำหนดปริมาตร 100 mL โดยตรง",
            "หมุนวนขวด",
            "เติมน้ำกลั่นเป็นช่วง ๆ ไม่เติมครั้งเดียวจนถึงขีด",
            "ปรับท้องน้ำด้วยหลอดหยดให้จุดต่ำสุดตรงขีด ถ้าเกินขีด ความเข้มข้นจะน้อยกว่าที่ต้องการ ต้องทำใหม่",
          ]}
        />
      </Sec>
      <Note mission={3} />
      <Src t="คู่มือครู สสวท. เคมี เล่ม 2 หน้า 79 และ 81 กิจกรรม 5.1 ตอนที่ 2" />
    </>
  );
}

function Mission4({ mine, xray }: { mine: MineRow[]; xray?: ReactNode }) {
  return (
    <>
      <ClosedBadge mission={4} />
      <h1 className="h2">
        เตรียม <Sub text="KMnO4" /> 0.003 mol/L 75 mL จาก 0.050 mol/L
      </h1>
      <Mine rows={mine} />
      <Sec title="ตัดสินใจเรื่องขนาดขวด">
        <P>ไม่มีขวดกำหนดปริมาตรขนาด 75 mL จึงต้องเตรียมสารละลายเกินกว่าที่ต้องการ คือ 100 mL แล้วแบ่งมาใช้ 75 mL</P>
      </Sec>
      <Sec title="ขั้นที่ 1 จำนวนโมลในสารละลาย 100 mL">
        <Calc
          parts={[<Fr key="a" nv="0.003" nu="mol KMnO4" dv="1000" du="mL sol" cd />, <Fr key="b" nv="100" nu="mL sol" cn />]}
          res={
            <>
              3 × 10<sup>−4</sup> mol <Sub text="KMnO4" />
            </>
          }
        />
      </Sec>
      <Sec title="ขั้นที่ 2 ปริมาตรสารตั้งต้น 0.050 mol/L">
        <Calc
          parts={[
            <Fr
              key="a"
              nv={
                <>
                  3 × 10<sup>−4</sup>
                </>
              }
              nu="mol KMnO4"
              cn
            />,
            <Fr key="b" nv="1000" nu="mL sol" dv="0.050" du="mol KMnO4" cd />,
          ]}
          res="6 mL sol"
        />
        <p className="sub">ถ้าคำนวณจาก 75 mL จะได้ 4.5 mL แต่ขวด 75 mL ไม่มี จึงไม่ใช่วิธีที่ทำได้จริง</p>
      </Sec>
      <Sec title="วิธีเตรียม">
        <P>
          ปิเปตต์ <Sub text="KMnO4" /> 0.050 mol/L ปริมาตร 6 mL ใส่ลงในขวดกำหนดปริมาตรขนาด 100 mL แล้วเติมน้ำกลั่นจนสารละลายมีปริมาตรเป็น 100 mL จากนั้นแบ่งมาใช้ปริมาตร 75 mL
        </P>
        <P>
          อีกวิธี M<sub>1</sub>V<sub>1</sub> = M<sub>2</sub>V<sub>2</sub>: 0.050 × V<sub>1</sub> = 0.003 × 100 ได้ V<sub>1</sub> = 6 mL
        </P>
        {xray}
      </Sec>
      <Note mission={4} />
      <Src t="คู่มือครู สสวท. เคมี เล่ม 2 หน้า 80 ถึง 81 ตรวจสอบความเข้าใจ ข้อ 3" />
    </>
  );
}

/** `xray` = แถวเปิด Molecular X-Ray (ด่าน 3-4 เท่านั้น ผู้เรียกส่งมาเมื่อธงเปิด) แทรกในหัวข้อที่แบบกำหนด · `hints` = กล่อง "คำใบ้ที่เธอเปิดในด่านนี้" (การ์ด Dev 7c) วางต่อจากกล่อง "สิ่งที่พบในครั้งแรกของเธอ" */
export function AnswerContent({ mission, mine, xray, hints }: { mission: MissionId; mine: MineRow[]; xray?: ReactNode; hints?: AnswerHintBox | null }) {
  return <HintBoxCtx.Provider value={hints ?? null}>{content(mission, mine, xray)}</HintBoxCtx.Provider>;
}

function content(mission: MissionId, mine: MineRow[], xray?: ReactNode) {
  switch (mission) {
    case 1:
      return <Mission1 mine={mine} />;
    case 2:
      return <Mission2 mine={mine} />;
    case 3:
      return <Mission3 mine={mine} xray={xray} />;
    case 4:
      return <Mission4 mine={mine} xray={xray} />;
  }
}
