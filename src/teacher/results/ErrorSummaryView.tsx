"use client";
/** มุมมอง "สรุปข้อผิดพลาด": ตัวเลข 4 ช่อง + 3 คอลัมน์ตามด้าน (Calculation / Equipment / Procedural) + กล่องคำแนะนำสอนซ่อมเสริม */
import { ERROR_DOMAIN_ORDER, formatMissionScore } from "@/core";
import { Icon } from "@/ui/icons";
import { DOMAIN_META, fmtAvg } from "./model";
import type { AdviceBox, DomainColumn, DomainSummary, ErrorBar, Kpis, Scope } from "./model";

export function KpiCards({ kpis }: { kpis: Kpis }) {
  return (
    <div className="kpis" data-testid="kpis">
      <div className="tcard kpi" data-testid="kpi-players">
        <div className="k">ผู้เล่นในห้อง</div>
        <div className="v">
          {kpis.players}
          <small>คน · ทำครบ 4 ด่าน {kpis.completedAll}</small>
        </div>
      </div>
      <div className="tcard kpi" data-testid="kpi-exam">
        <div className="k">คะแนนสอบเฉลี่ย ก่อน / หลัง</div>
        <div className="v">
          {fmtAvg(kpis.preAvg)} / {fmtAvg(kpis.postAvg)}
          <small>จาก 10 (หลัง {kpis.postN} คน)</small>
        </div>
      </div>
      <div className="tcard kpi" data-testid="kpi-lowest">
        <div className="k">ด่านที่คะแนนด่านเฉลี่ยต่ำสุด (ครั้งแรก)</div>
        <div className="v">
          {kpis.lowestMission ? (
            <>
              ด่าน {kpis.lowestMission.mission}
              <small>เฉลี่ย {formatMissionScore(kpis.lowestMission.avg)} จาก 100</small>
            </>
          ) : (
            <>
              –<small>ยังไม่มีผล</small>
            </>
          )}
        </div>
      </div>
      <div className="tcard kpi" data-testid="kpi-hints">
        <div className="k">คำใบ้ที่เปิด ครั้งแรกทุกด่าน</div>
        <div className="v">
          {kpis.hints.rows}
          <small>
            ข้อ · {kpis.hints.players} คน จาก {kpis.players}
          </small>
        </div>
      </div>
    </div>
  );
}

function AdviceView({ advice, domain }: { advice: AdviceBox; domain: DomainColumn["domain"] }) {
  if (advice.kind === "advice") {
    return (
      <div className="sug" data-testid={`advice-${domain}`} data-code={advice.code}>
        <span className="t">
          <Icon name="flag" size={16} />
          คำแนะนำสอนซ่อมเสริม จาก {advice.code}
          {advice.viaFallback ? " (อันดับ 1 ของด้านนี้ยังไม่มีคำแนะนำ)" : ""}
        </span>
        <p>{advice.text}</p>
        <p className="cnt" data-testid={`advice-count-${domain}`}>
          นับรวมผิดกับใช้คำใบ้ <b>{advice.counts.wrong + advice.counts.hinted}</b> จาก {advice.counts.base} คน (ผิด {advice.counts.wrong} + ใช้คำใบ้ {advice.counts.hinted})
        </p>
      </div>
    );
  }
  if (advice.kind === "missing") {
    return (
      <div className="sug none" data-testid={`advice-${domain}`} data-code={advice.code}>
        <span className="t">
          <Icon name="info" size={16} />
          ยังไม่มีคำแนะนำสำหรับ {advice.code}
        </span>
        <p className="muted" style={{ fontSize: 14.5 }}>
          รหัสนี้ไม่อยู่ในตารางคำแนะนำ (SCORING ข้อ 6) และ CONTENT-ADDENDUM ต้องให้ทีมเพิ่มข้อความ
        </p>
      </div>
    );
  }
  return (
    <div className="sug none" data-testid={`advice-${domain}`} data-code="">
      <span className="t">
        <Icon name="info" size={16} />
        ยังไม่มีคำแนะนำ
      </span>
      <p className="muted" style={{ fontSize: 14.5 }}>
        ยังไม่มีผู้เล่นพลาดในด้านนี้
      </p>
    </div>
  );
}

const seg = (n: number, pct: number) => (n > 0 ? { width: `${pct.toFixed(2)}%`, minWidth: 6 } : undefined);

/** แท่งเดียว 3 ส่วน ซ้าย→ขวา: ทำผิด (ทึบ) / ทำถูกหลังใช้คำใบ้ (ลายเฉียง) / ทำถูกเอง (โล่ง) + ตัวเลขและชื่อกลุ่มเป็นตัวหนังสือ (ไม่พึ่งสี) */
function ThreeBar({ bar, letter, withMission }: { bar: ErrorBar; letter: string; withMission: boolean }) {
  const label = withMission ? `ด่าน ${bar.mission} · ${bar.name}` : bar.name;
  return (
    <div
      className={`er3 v${letter}`}
      role="group"
      aria-label={`${label} ทำผิด ${bar.wrong} คน ทำถูกหลังใช้คำใบ้ ${bar.hinted} คน ทำถูกเอง ${bar.own} คน`}
      data-testid="err-bar"
      data-code={bar.code}
      data-row={bar.rowId}
      data-mission={bar.mission}
      data-wrong={bar.wrong}
      data-hinted={bar.hinted}
      data-own={bar.own}
    >
      <div className="l">
        <b>{label}</b>
        <span>{bar.code}</span>
      </div>
      <div className="g3" aria-hidden="true">
        {bar.wrong > 0 ? <i className="wrong" style={seg(bar.wrong, bar.pct.wrong)} /> : null}
        {bar.hinted > 0 ? <i className="hint" style={seg(bar.hinted, bar.pct.hinted)} /> : null}
        {bar.own > 0 ? <i className="own" style={seg(bar.own, bar.pct.own)} /> : null}
      </div>
      <div className="st3" aria-hidden="true">
        <span className="c">
          <i className="sw3 wrong" />
          <b>{bar.wrong}</b>ทำผิด
        </span>
        <span className="c">
          <i className="sw3 hint" />
          <b>{bar.hinted}</b>ทำถูกหลังใช้คำใบ้
        </span>
        <span className="c">
          <i className="sw3 own" />
          <b>{bar.own}</b>ทำถูกเอง
        </span>
      </div>
    </div>
  );
}

function Column({ col, scope }: { col: DomainColumn; scope: Scope }) {
  const meta = DOMAIN_META[col.domain];
  return (
    <section className="tcard cat" aria-label={meta.tag} data-testid={`domain-${col.domain}`}>
      <div className="hd">
        <h2>
          <span className={`tag3 ${meta.letter}`}>{meta.tag}</span> {meta.th}
        </h2>
        <span className="muted" style={{ fontSize: 14 }}>
          ต้องช่วยมากสุด 3 ข้อ
        </span>
      </div>
      <div className="errs3">
        {col.bars.length === 0 ? <p className="none-note">ยังไม่มีข้อที่ผิดหรือใช้คำใบ้ในด้านนี้</p> : null}
        {col.bars.map((b) => (
          <ThreeBar key={b.rowId} bar={b} letter={meta.letter} withMission={scope === "all"} />
        ))}
      </div>
      <AdviceView advice={col.advice} domain={col.domain} />
    </section>
  );
}

export function ErrorSummaryView({ summary, kpis }: { summary: DomainSummary; kpis: Kpis }) {
  const byDomain = new Map(summary.columns.map((c) => [c.domain, c]));
  if (summary.scope !== "all" && summary.base === 0) {
    // เลือกด่านที่ยังไม่มีใครส่งผล (ด่านอื่นมีผลแล้ว) — ไม่แสดงกราฟเปล่า ๆ
    return (
      <>
        <KpiCards kpis={kpis} />
        <div className="empty" data-testid="scope-empty">
          <div>
            <Icon name="flask" size={56} sw={1.6} />
            <h2>ด่าน {summary.scope} ยังไม่มีผลให้สรุป</h2>
            <p className="muted" style={{ margin: 0, fontSize: 16 }}>
              ผลของด่านนี้จะขึ้นเมื่อมีผู้เล่นส่งผลด่าน {summary.scope}
            </p>
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      <KpiCards kpis={kpis} />
      <div className="cols3">
        {ERROR_DOMAIN_ORDER.map((d) => {
          const col = byDomain.get(d);
          return col ? <Column key={d} col={col} scope={summary.scope} /> : null;
        })}
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 13.5, flex: "none" }} data-testid="err-foot">
        นับผู้เล่นต่อข้อที่ให้คะแนน จากครั้งแรกของแต่ละด่าน · ฐาน {summary.base} คน
        {summary.scope === "all" ? " (ทุกด่านรวม แสดงแยกเป็นด่าน ฐานของแต่ละด่านต่างกัน)" : ""} · ข้อที่ผู้เล่นเปิดคำใบ้แล้วยังผิด นับเป็น ทำผิด
      </p>
    </>
  );
}

export const SCOPE_LABEL = (s: Scope): string => (s === "all" ? "ทุกด่านรวม" : `ด่าน ${s}`);
