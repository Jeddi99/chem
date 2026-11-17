"use client";
/**
 * หน้าจอทั้ง 3 ของโปรเจกเตอร์ + หน้าข้อความ — โครง HTML/class ตรงกับ design/r2-full/projector/*.html
 * (ไม่มีชื่อนักเรียน ไม่มีคะแนน — รับเฉพาะ ProjectorState ซึ่งไม่มีสองอย่างนั้นอยู่แล้ว)
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { ProjectorState, RoomState } from "@/store/types";
import { CheckIcon, FlaskIcon, PenIcon, Tube, WifiOffIcon } from "./icons";
import {
  RING_CIRCUMFERENCE,
  RING_RADIUS,
  buildProgress,
  chipNumbers,
  closingRemainingMs,
  closingSeconds,
  joinUrl,
  pinGroups,
  pinSpaced,
  pinSpoken,
  podiumElapsedMs,
  podiumMode,
  ringDash,
  stepperOf,
  tagFontPx,
  tubeLayout,
} from "./logic";
import type { PodiumModel, PodiumRank, ProgressModel, TubeKind } from "./logic";
import { makeQrPath } from "./qr";

// ───────────────────────── ส่วนร่วม ─────────────────────────

function Header({ classroom, right }: { classroom?: string; right?: ReactNode }) {
  return (
    <header className="bar">
      <div className="brand">
        <span className="mk">
          <FlaskIcon size={36} />
        </span>
        <span>ChemCraft Lab</span>
        {classroom ? <span className="room">ห้อง {classroom}</span> : null}
      </div>
      {right}
    </header>
  );
}

function OfflineBar() {
  return (
    <div className="offline" role="alert">
      <WifiOffIcon size={40} />
      <span>ขาดการเชื่อมต่อ จอกำลังเชื่อมต่อใหม่เอง ตัวเลขที่เห็นอาจไม่เป็นปัจจุบัน</span>
    </div>
  );
}

const PinChip = ({ pin }: { pin: string }) => (
  <div className="pinchip">
    <span>PIN สำหรับคนเข้าสาย</span>
    <b className="num">{pinSpaced(pin)}</b>
  </div>
);

// ───────────────────────── 1) lobby ─────────────────────────

function QrCard({ pin }: { pin: string }) {
  // origin อ่านจากหน้าที่เปิดอยู่จริง (หน้านี้ render ฝั่ง client หลังโหลดข้อมูลเท่านั้น จึงไม่มี hydration ไม่ตรงกัน)
  const { url, host } = useMemo(() => ({ url: joinUrl(window.location.origin, pin), host: window.location.host }), [pin]);
  const qr = useMemo(() => makeQrPath(url), [url]);
  return (
    <div className="qrcard">
      <svg width="400" height="400" viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label="QR สำหรับเข้าห้องเกม" shapeRendering="crispEdges" data-url={url}>
        <rect width={qr.size} height={qr.size} fill="#fff" />
        <path d={qr.d} fill="#14232B" />
      </svg>
      <p>สแกนด้วยกล้องมือถือ</p>
      <p className="url">หรือเปิด {host}</p>
    </div>
  );
}

export function LobbyScreen({ state, offline }: { state: ProjectorState; offline: boolean }) {
  const { room } = state;
  const numbers = chipNumbers(state.joinedNumbers);
  const [g1, g2] = pinGroups(room.pin);
  return (
    <section className="screen" aria-label={`รอผู้เล่นเข้าห้อง ${numbers.length === 0 ? "ยังไม่มีใครเข้า" : `เข้าแล้ว ${numbers.length} คน`}`}>
      <div className="prj">
        <Header classroom={room.classroom} right={<span className="hdr-note">รอครูเริ่มเกม</span>} />
        {offline ? <OfflineBar /> : null}
        <div className="body">
          <div className="lobby-main">
            <div className="lobby-left">
              <h1 className="h1p">เข้าห้องเกมด้วย PIN นี้</h1>
              <div className="lcd" role="img" aria-label={pinSpoken(room.pin)} data-testid="pin">
                {g1.map((d, i) => (
                  <span className="dg" aria-hidden="true" key={`a${i}`}>
                    {d}
                  </span>
                ))}
                <span className="gap" />
                {g2.map((d, i) => (
                  <span className="dg" aria-hidden="true" key={`b${i}`}>
                    {d}
                  </span>
                ))}
              </div>
              <ol className="steps3">
                <li>
                  <span className="n">1</span>สแกน QR
                </li>
                <li>
                  <span className="n">2</span>ใส่ PIN (ถ้าไม่สแกน)
                </li>
                <li>
                  <span className="n">3</span>ใส่เลขที่ของตัวเอง
                </li>
              </ol>
            </div>
            <QrCard pin={room.pin} />
          </div>
          <div className="joinbar">
            <div className="joincount">
              <span className="lab">เข้าห้องแล้ว</span>
              <span className="big" aria-live="polite" data-testid="joined-count">
                {numbers.length}
                <span className="unit">คน</span>
              </span>
            </div>
            {numbers.length === 0 ? (
              <div className="chips-empty">ยังไม่มีใครเข้าห้อง เลขที่จะขึ้นตรงนี้เมื่อเพื่อนเข้าห้อง</div>
            ) : (
              <div className="chips" aria-label="เลขที่ที่เข้าห้องแล้ว" data-testid="chips">
                {numbers.map((n) => (
                  <span className="chip" key={n}>
                    {n}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// ───────────────────────── 2) ระหว่างด่าน / สอบ / จบเกม ─────────────────────────

function Stepper({ room }: { room: RoomState }) {
  const steps = stepperOf(room.phase);
  return (
    <ol className="stepper" aria-label="ความคืบหน้าของคาบ">
      {steps.map((s) => (
        <li className={s.status === "past" ? "past" : s.status === "now" ? "now" : ""} key={s.id} aria-current={s.status === "now" ? "step" : undefined}>
          <span className="sn">
            {s.status === "past" ? <CheckIcon size={30} stroke={3.2} /> : s.id === "pre" || s.id === "post" ? <PenIcon size={28} stroke={2.4} /> : s.id}
          </span>
          {s.label}
        </li>
      ))}
    </ol>
  );
}

function Legend({ items }: { items: Array<{ kind: TubeKind; label: string }> }) {
  return (
    <div className="legend3">
      {items.map((it) => (
        <span key={it.kind}>
          <Tube kind={it.kind} width={22} height={58} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

function legendOf(m: ProgressModel): Array<{ kind: TubeKind; label: string }> {
  const isExam = m.mission === null;
  const done = { kind: "done" as const, label: isExam ? "ส่งแล้ว" : "ส่งผลแล้ว" };
  const work = { kind: "work" as const, label: m.status === "closing" ? "ยังทำอยู่ (ใกล้หมดเวลา)" : "ยังทำอยู่" };
  if (m.status === "closed") return [done, work, { kind: "skip", label: "ไม่เสร็จ (ปิดด่านแล้ว)" }];
  if (m.status === "ended") return m.incomplete > 0 ? [done, { kind: "skip", label: "ไม่เสร็จ (ปิดห้องแล้ว)" }] : [done];
  return [done, work];
}

function Rack({ model }: { model: ProgressModel }) {
  const layout = tubeLayout(model.tubes);
  const [w, h] = layout.size === "lg" ? [52, 142] : [42, 114];
  return (
    <section className="panel rackp" aria-label="ความคืบหน้าของทั้งห้อง">
      <h2>{model.title}</h2>
      {layout.rows.length === 0 ? (
        <p className="rack-empty">ยังไม่มีผู้เล่นในห้อง</p>
      ) : (
        <div className="rack" role="img" aria-label="ผู้เล่นแต่ละคนเป็นหลอดทดลองหนึ่งหลอด ไม่มีชื่อหรือเลขที่" data-testid="rack" data-tubes={model.tubes.length}>
          {layout.rows.map((row, ri) => (
            <div className="rrow" key={ri}>
              {row.map((k, i) => (
                <Tube kind={k} width={w} height={h} key={i} />
              ))}
            </div>
          ))}
        </div>
      )}
      <Legend items={legendOf(model)} />
    </section>
  );
}

function CountdownRing({ room, nowMs, offsetMs, smooth }: { room: RoomState; nowMs: number; offsetMs: number; smooth: boolean }) {
  const closing = room.closing;
  const remaining = closing ? closingRemainingMs(closing.endsAtMs, nowMs, offsetMs) : 0;
  const secs = closingSeconds(remaining);
  const dash = ringDash(remaining, smooth);
  return (
    <div className="cdring">
      <svg viewBox="0 0 360 360" aria-hidden="true">
        <circle cx="180" cy="180" r={RING_RADIUS} fill="none" stroke="var(--paper-2)" strokeWidth="28" />
        <circle
          className="arc"
          cx="180"
          cy="180"
          r={RING_RADIUS}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="28"
          strokeLinecap="round"
          style={{ strokeDasharray: `${dash.toFixed(1)} ${RING_CIRCUMFERENCE.toFixed(1)}` }}
          transform="rotate(-90 180 180)"
        />
      </svg>
      <div className="t" role="timer" aria-label={`เหลือ ${secs} วินาที`} data-testid="closing-seconds" data-seconds={secs}>
        <span>
          {secs}
          <small>วินาที</small>
        </span>
      </div>
    </div>
  );
}

function StatBig({ model, unit }: { model: ProgressModel; unit: string }) {
  return (
    <>
      <div className="big" data-testid="stat-done">
        {model.done}
        <small>
          จาก {model.total} {unit}
        </small>
      </div>
      <div className="pbar" role="progressbar" aria-valuenow={model.pct} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${model.pct}%` }} />
      </div>
    </>
  );
}

function StatPanel({ model, state, nowMs, offsetMs, smooth }: { model: ProgressModel; state: ProjectorState; nowMs: number; offsetMs: number; smooth: boolean }) {
  const m = model.mission;
  switch (model.status) {
    case "playing":
      return (
        <section className="panel stat" aria-live="polite">
          <h2>ส่งผลด่านนี้แล้ว</h2>
          <StatBig model={model} unit="คน" />
          <p>ยังทำอยู่ {model.working} คน</p>
          <span className="pill info">
            <FlaskIcon size={30} stroke={2.2} />
            ด่านกำลังเล่น
          </span>
        </section>
      );
    case "closing":
      return (
        <section className="panel stat" aria-live="polite">
          <h2>ครูกำลังปิดด่าน {m}</h2>
          <CountdownRing room={state.room} nowMs={nowMs} offsetMs={offsetMs} smooth={smooth} />
          <div className="rows2">
            <div>
              <b>{model.done}</b>
              <span>ส่งผลแล้ว</span>
            </div>
            <div>
              <b>{model.working}</b>
              <span>ยังทำอยู่ จะบันทึกว่า ไม่เสร็จ</span>
            </div>
          </div>
        </section>
      );
    case "closed":
      return (
        <section className="panel stat" aria-live="polite">
          <h2>ด่าน {m} ปิดแล้ว</h2>
          <span className="pill ok">
            <CheckIcon size={32} stroke={3} />
            เฉลยเปิดบนมือถือแล้ว
          </span>
          <div className="rows2 mt">
            <div>
              <b>{model.done}</b>
              <span>ส่งผลแล้ว</span>
            </div>
            <div>
              <b>{model.incomplete}</b>
              <span>ไม่เสร็จ</span>
            </div>
          </div>
          <p className="mt">ดูเฉลยวิธีคิดและอันดับของตัวเองบนมือถือ รอครูเปิดขั้นถัดไป</p>
        </section>
      );
    case "exam":
      return (
        <section className="panel stat" aria-live="polite">
          <h2>ส่งข้อสอบแล้ว</h2>
          <StatBig model={model} unit="คน" />
          <p>สอบ 10 ข้อ ให้เวลาทั้งห้อง 10 นาที นับตั้งแต่ครูเปิดสอบ</p>
          <span className="pill info">
            <PenIcon size={30} stroke={2.2} />
            {model.examPhase === "pre" ? "กำลังสอบก่อนเรียน" : "กำลังสอบหลังเรียน"}
          </span>
        </section>
      );
    case "ended":
      return (
        <section className="panel stat" aria-live="polite">
          <h2>จบเกมแล้ว</h2>
          <span className="pill ok">
            <CheckIcon size={32} stroke={3} />
            ปิดห้องเกมแล้ว
          </span>
          <p className="mt">ดูผลและอันดับของตัวเองบนมือถือ</p>
        </section>
      );
  }
}

function progressLabel(model: ProgressModel): string {
  switch (model.status) {
    case "playing":
      return `ระหว่างด่าน ส่งผลแล้ว ${model.done} จาก ${model.total} คน`;
    case "closing":
      return "ครูกำลังปิดด่าน นับถอยหลัง 30 วินาที";
    case "closed":
      return `ปิดด่านแล้ว ส่งผลแล้ว ${model.done} ไม่เสร็จ ${model.incomplete}`;
    case "exam":
      return `ช่วงสอบ ส่งแล้ว ${model.done} จาก ${model.total} คน`;
    case "ended":
      return "จบเกมแล้ว";
  }
}

export function ProgressScreen({ state, offline, nowMs, offsetMs, reduced }: { state: ProjectorState; offline: boolean; nowMs: number; offsetMs: number; reduced: boolean }) {
  const model = buildProgress(state);
  return (
    <section className="screen" aria-label={progressLabel(model)} data-status={model.status}>
      <div className="prj">
        <Header classroom={state.room.classroom} right={<PinChip pin={state.room.pin} />} />
        {offline ? <OfflineBar /> : null}
        <div className="body">
          <Stepper room={state.room} />
          <div className="pmain">
            <Rack model={model} />
            <StatPanel model={model} state={state} nowMs={nowMs} offsetMs={offsetMs} smooth={!reduced} />
          </div>
        </div>
      </div>
    </section>
  );
}

// ───────────────────────── 3) แท่นรางวัล ─────────────────────────

function PodiumSlot({ rank, numbers, ghost }: { rank: PodiumRank; numbers: number[]; ghost: boolean }) {
  if (numbers.length === 0) {
    // ยังไม่มีคนอันดับนี้ = แท่นเส้นประ (ตามภาพที่ 1 และ SPEC ภาพที่ 7: มีไม่ถึง 3 คน แท่นที่เหลือคงเป็นเส้นประ)
    return (
      <div className={`slot r${rank} empty`} aria-hidden="true">
        <div className="tag">
          <span>เลขที่</span>
          <b>{"\u00A0"}</b>
        </div>
        <div className="ped">
          <span>อันดับ</span>
          <b>{rank}</b>
        </div>
      </div>
    );
  }
  return (
    <div className={`slot r${rank}`} data-testid={`slot-${rank}`} data-numbers={numbers.join(",")}>
      <div className="tag" style={{ "--fs": `${tagFontPx(numbers.length, rank)}px` } as CSSProperties}>
        <span>เลขที่</span>
        <div className="nums">
          {numbers.map((n) => (
            <b className="num" key={n}>
              {n}
            </b>
          ))}
        </div>
      </div>
      <div className="ped">
        <span>อันดับ</span>
        <b>{rank}</b>
      </div>
      {ghost ? (
        <div className="ped ghost" aria-hidden="true">
          <span>อันดับ</span>
          <b>{rank}</b>
        </div>
      ) : null}
    </div>
  );
}

/**
 * เรียกด้วย key={startedAtMs} จากข้างนอก: ครูกดเปิดแท่นรางวัลใหม่ = เริ่มเล่นใหม่
 * elapsed คำนวณครั้งเดียวตอนเมาท์ (ถ้าเปลี่ยนระหว่างเล่น delay ของแอนิเมชันจะเลื่อน) แล้วให้ CSS เล่นต่อเองจากจุดนั้น
 */
export function PodiumScreen({ state, model, offline, offsetMs, reduced }: { state: ProjectorState; model: PodiumModel; offline: boolean; offsetMs: number; reduced: boolean }) {
  const [elapsedMs] = useState(() => podiumElapsedMs(model.startedAtMs, Date.now(), offsetMs));
  const mode = podiumMode(elapsedMs, reduced, model.empty);
  const style = { "--off": `${(-elapsedMs / 1000).toFixed(3)}s` } as CSSProperties;
  return (
    <section className="screen" aria-label={model.title} data-mode={mode} data-scope={String(model.scope)}>
      <div className={mode === "play" ? "prj play" : "prj"} style={style}>
        <Header classroom={state.room.classroom} right={<span className="hdr-note">{model.headerNote}</span>} />
        {offline ? <OfflineBar /> : null}
        <div className="podium">
          <div className="head">
            <h1 className="h1p">{model.title}</h1>
          </div>
          <div className="stagepod" aria-live="polite">
            <PodiumSlot rank={2} numbers={model.slots[2]} ghost={mode === "play"} />
            <PodiumSlot rank={1} numbers={model.slots[1]} ghost={mode === "play"} />
            <PodiumSlot rank={3} numbers={model.slots[3]} ghost={mode === "play"} />
          </div>
        </div>
        <footer className="foot foot2">
          {model.empty ? (
            <span>ยังไม่มีผู้เล่นที่ติดอันดับ</span>
          ) : (
            <>
              <span>เสมอกันดูความแม่นยำ แล้วดูเวลา</span>
              <span>ผู้เล่นคนอื่นดูอันดับของตัวเองบนมือถือ</span>
            </>
          )}
        </footer>
      </div>
    </section>
  );
}

// ───────────────────────── ข้อความเต็มจอ ─────────────────────────

export function MessageScreen({ classroom, title, body, href, linkText, offline }: { classroom?: string; title: string; body?: string; href?: string; linkText?: string; offline?: boolean }) {
  return (
    <section className="screen" aria-label={title}>
      <div className="prj">
        <Header classroom={classroom} />
        {offline ? <OfflineBar /> : null}
        <div className="msgbox">
          <h1 className="h1p">{title}</h1>
          {body ? <p className="kick">{body}</p> : null}
          {href && linkText ? (
            <Link className="btn" href={href}>
              {linkText}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
