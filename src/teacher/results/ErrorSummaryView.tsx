"use client";
/** มุมมอง "สรุปข้อผิดพลาด": ตัวเลข 4 ช่อง + 3 คอลัมน์ตามด้าน (Calculation / Equipment / Procedural) + กล่องคำแนะนำสอนซ่อมเสริม */
import { ERROR_DOMAIN_ORDER } from "@/core";
import { Icon } from "@/ui/icons";
import { DOMAIN_META, fmtAvg } from "./model";
import type { AdviceBox, DomainColumn, DomainSummary, Kpis, Scope } from "./model";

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
        <div className="k">ด่านที่คะแนนเฉลี่ยต่ำสุด</div>
        <div className="v">
          {kpis.lowestMission ? (
            <>
              ด่าน {kpis.lowestMission.mission}
              <small>เฉลี่ย {Math.round(kpis.lowestMission.avg)} จาก 100 (ครั้งแรก)</small>
            </>
          ) : (
            <>
              –<small>ยังไม่มีผล</small>
            </>
          )}
        </div>
      </div>
      <div className="tcard kpi" data-testid="kpi-attempts">
        <div className="k">จำนวนครั้งที่ทำ ทั้งห้อง</div>
        <div className="v">
          {kpis.attemptsTotal}
          <small>ครั้ง ทุกครั้งถูกเก็บ</small>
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

function Column({ col }: { col: DomainColumn }) {
  const meta = DOMAIN_META[col.domain];
  return (
    <section className="tcard cat" aria-label={meta.tag} data-testid={`domain-${col.domain}`}>
      <div className="hd">
        <h2>
          <span className={`tag3 ${meta.letter}`}>{meta.tag}</span> {meta.th}
        </h2>
        <span className="muted" style={{ fontSize: 14 }}>
          พบมากสุด 3 อันดับ
        </span>
      </div>
      <div className="errs">
        {col.bars.length === 0 ? <p className="none-note">ยังไม่พบข้อผิดพลาดด้านนี้</p> : null}
        {col.bars.map((b) => (
          <div className="er" key={b.code} data-testid="err-bar" data-code={b.code}>
            <div className="l">
              <b>{b.labelTh}</b>
              <span>{b.code}</span>
            </div>
            <div className="tr">
              <div className="track">
                <i className={`c${meta.letter}`} style={{ width: `${b.pct}%` }} />
              </div>
              <div className="v">
                <b>{b.playerCount}</b> คน · {b.pct}%
              </div>
            </div>
          </div>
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
          return col ? <Column key={d} col={col} /> : null;
        })}
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 13.5, flex: "none" }} data-testid="err-foot">
        นับจำนวนผู้เล่นที่พบรหัสข้อผิดพลาดนั้น จากครั้งแรกของแต่ละด่าน · ฐาน {summary.base} คน
        {summary.scope === "all" ? " (ทุกด่านรวม นับแต่ละคนครั้งเดียวต่อรหัส)" : ""}
      </p>
    </>
  );
}

export const SCOPE_LABEL = (s: Scope): string => (s === "all" ? "ทุกด่านรวม" : `ด่าน ${s}`);
