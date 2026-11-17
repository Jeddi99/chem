"use client";
/**
 * สอบก่อนเรียน/หลังเรียน (ขั้น 3) — แบบที่อนุมัติ student/02-test สถานะ 1, 1p, 2-5, 5b, 6-8
 * 10 ข้อ 10 นาที สลับข้อและตัวเลือกด้วย seed ต่อผู้เล่น (core buildExamForm) ไม่แสดงคะแนนหรือเฉลยหลังส่ง
 * บันทึกร่างทุกครั้งที่เลือกคำตอบ/เลื่อนข้อ รีเฟรชแล้วกลับมาที่เดิม ตัวนับเวลานับจากเวลาที่กดเริ่ม (เก็บในที่เก็บ ไม่เริ่มใหม่)
 */
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { ExamForm } from "@/core";
import { EXAM_GRACE_MS, examClockForRoom } from "@/store";
import type { ExamPhaseId, ExamState } from "@/store";
import { Icon } from "@/ui/icons";
import type { IconName } from "@/ui/icons";
import { WaitArtCheck } from "@/ui/wait-art";
import { useStudent } from "../context";
import { answeredCount, chosenOption, examDeadlineMs, examFormFor, examViewOf, formatMmSs, isLowTime, splitNoBreak, unansweredPositions, withAnswer } from "../exam-logic";
import { useRemainingSec } from "../hooks";
import { BIG_BTN_STYLE, MID_BTN_STYLE } from "../ui";

const NAME: Record<ExamPhaseId, string> = { pre: "สอบก่อนเรียน", post: "สอบหลังเรียน" };

export function ExamScreen({ phase }: { phase: ExamPhaseId }) {
  return <ExamInner key={phase} phase={phase} />;
}

function ExamInner({ phase }: { phase: ExamPhaseId }) {
  const { store, session, room, now } = useStudent();
  const form = useMemo(() => examFormFor(session.roomId, session.studentNumber, phase), [session.roomId, session.studentNumber, phase]);
  const [exam, setExam] = useState<ExamState | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [retry, setRetry] = useState(0);
  const autoSubmitted = useRef(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const s = await store.getExamState(session, phase);
      if (alive) setExam(s);
    })();
    return () => {
      alive = false;
    };
  }, [store, session, phase]);

  // นาฬิกาสอบของทั้งห้อง (เวลาเซิร์ฟเวอร์ ปรับด้วย now() ของ StudentProvider) — ไม่เริ่มใหม่เมื่อรีเฟรช ทุกเครื่องหมดพร้อมกัน
  // ห้องเก่าที่ไม่มีนาฬิกาของห้อง: ถอยกลับไปนับจากเวลาที่ผู้เล่นกดเริ่ม (พฤติกรรมเดิม)
  const endsAt = examDeadlineMs(examClockForRoom(room, phase), exam?.startedAtMs ?? null);
  const remaining = useRemainingSec(endsAt, now);

  /** ส่งอัตโนมัติรอบถัดไปใน 2 วินาที (เน็ตสะดุด/ยังอยู่ในช่วงเผื่อ) · ส่งเอง: แค่ปลดล็อกให้กดส่งใหม่ได้ */
  const retryLater = (auto: boolean) => {
    if (!auto) {
      autoSubmitted.current = false;
      return;
    }
    window.setTimeout(() => {
      autoSubmitted.current = false;
      setRetry((n) => n + 1);
    }, 2000);
  };
  /**
   * ส่งไม่สำเร็จ (เซิร์ฟเวอร์ปฏิเสธเพราะเลยเวลา หรือเน็ตสะดุด): อ่านสถานะจริงจากเซิร์ฟเวอร์ — ส่งแล้ว/ถูกปิดให้เมื่อหมดเวลา = แสดงตามนั้น
   * เลยเวลา + เผื่อ 3 วินาทีแล้วแต่เซิร์ฟเวอร์ไม่มีแถว (ไม่เคยตอบอะไร) = แสดงหน้าหมดเวลา (ค่าว่างทุกข้อ) · ยังไม่เลยเวลา/อ่านไม่ได้ = ลองส่งใหม่
   */
  const recoverFromFailedSend = (auto: boolean) => {
    void store.getExamState(session, phase).then(
      (s) => {
        if (s.submittedAtMs !== null) {
          setSheet(false);
          setExam(s);
        } else if (endsAt !== null && now() > endsAt + EXAM_GRACE_MS) {
          setSheet(false);
          setExam({ ...s, submittedAtMs: endsAt, submittedBy: "timeout" });
        } else retryLater(auto);
      },
      () => retryLater(auto),
    );
  };

  // หมดเวลา → ระบบส่งคำตอบที่ตอบไว้ให้ (รวมกรณีรีเฟรชหลังหมดเวลาไปแล้ว — เซิร์ฟเวอร์ปิดร่างให้เองถ้าเลยเวลา)
  useEffect(() => {
    if (!exam || exam.submittedAtMs !== null || remaining !== 0 || autoSubmitted.current) return;
    autoSubmitted.current = true;
    void store.submitExam(session, phase, "timeout").then(
      (s) => {
        setSheet(false);
        setExam(s);
      },
      () => recoverFromFailedSend(true),
    );
    // recoverFromFailedSend อ่านค่าล่าสุดของ endsAt/now ผ่านการปิดล้อมของรอบ render นี้ — ใส่ retry เพื่อลองใหม่
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam, remaining, store, session, phase, retry]);

  if (!exam) {
    return (
      <section className="screen" data-active aria-busy="true" aria-label={`กำลังเปิด${NAME[phase]}`}>
        <div className="col" style={{ alignItems: "center", justifyContent: "center" }}>
          <Icon name="flask" size={36} />
          <p className="sub">กำลังเปิด{NAME[phase]}</p>
        </div>
      </section>
    );
  }

  /** บันทึกร่าง: อัปเดตหน้าจอทันที แล้วเขียนลงที่เก็บ (adopt = ใช้ค่าที่ที่เก็บคืนมา เช่นเวลาเริ่ม) — เซิร์ฟเวอร์ปฏิเสธ (หมดเวลา) = ตัวนับเวลา/การส่งอัตโนมัติจัดการต่อ */
  const saveDraft = (patch: Partial<Pick<ExamState, "startedAtMs" | "answers" | "cursor">>, adopt = false) => {
    setExam((p) => (p && p.submittedAtMs === null ? { ...p, ...patch } : p));
    void store.saveExamDraft(session, phase, patch).then(
      (saved) => {
        if (adopt) setExam(saved);
      },
      () => {
        // เลยเวลา (เซิร์ฟเวอร์ไม่รับ) หรือเน็ตสะดุด: อ่านสถานะจริงมาแสดง — ถ้าเซิร์ฟเวอร์ปิดร่างให้แล้วจะเห็นหน้าหมดเวลา
        void store.getExamState(session, phase).then(
          (s) => setExam((p) => (p && p.submittedAtMs === null && s.submittedAtMs !== null ? s : p)),
          () => undefined,
        );
      },
    );
  };
  const submit = () => {
    autoSubmitted.current = true;
    void store.submitExam(session, phase, "player").then(
      (s) => {
        setSheet(false);
        setExam(s);
      },
      () => recoverFromFailedSend(false),
    );
  };

  const cursor = Math.min(Math.max(exam.cursor, 0), form.items.length - 1);
  const view = examViewOf(exam, showSummary);
  const common = { phase, classroom: session.classroom, studentNumber: session.studentNumber };

  if (view === "intro") return <Intro {...common} onStart={() => saveDraft({ startedAtMs: now(), cursor: 0 }, true)} />;
  if (view === "submitted") return <Submitted {...common} answered={answeredCount(form, exam.answers)} total={form.items.length} byTimeout={exam.submittedBy === "timeout"} />;

  const low = remaining !== null && isLowTime(remaining);
  const topbar = <TopBar label={view === "summary" ? "สรุปก่อนส่ง" : NAME[phase]} {...common} form={form} exam={exam} cursor={cursor} view={view} remaining={remaining} low={low} />;

  if (view === "question") {
    const item = form.items[cursor];
    const chosen = chosenOption(exam.answers, item.itemId);
    const last = cursor === form.items.length - 1;
    const go = (c: number) => saveDraft({ cursor: c });
    return (
      <section className="screen" data-active aria-label={`${NAME[phase]} ข้อ ${cursor + 1}`} data-testid="exam-question" data-position={cursor + 1}>
        {topbar}
        <div className="q">
          <p className="qn">
            ข้อ {cursor + 1} จาก {form.items.length}
          </p>
          <p className="qt" id="exam-q">
            <NoBreak text={item.stem} />
          </p>
          <div className="opts" role="radiogroup" aria-labelledby="exam-q">
            {item.options.map((o, k) => (
              <button
                key={o.optionId}
                type="button"
                className="opt"
                role="radio"
                aria-checked={chosen === o.optionId}
                data-option={o.optionId}
                data-testid={`exam-opt-${k}`}
                onClick={() => saveDraft({ answers: withAnswer(exam.answers, item.itemId, o.optionId) })}
              >
                <span className="mk">{OPTION_LETTERS[k]}</span>
                <span className="tx">
                  <NoBreak text={o.text} />
                </span>
                <svg className="ck" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 13l4 4 10-10" />
                </svg>
              </button>
            ))}
          </div>
        </div>
        <div className="q-nav">
          <button className="act" type="button" data-testid="exam-prev" disabled={cursor === 0} onClick={() => go(cursor - 1)}>
            ก่อนหน้า
          </button>
          <button
            className="act primary"
            type="button"
            data-testid="exam-next"
            onClick={() => {
              if (last) setShowSummary(true);
              else go(cursor + 1);
            }}
          >
            {last ? "ดูสรุปก่อนส่ง" : "ถัดไป"}
          </button>
        </div>
      </section>
    );
  }

  // สรุปก่อนส่ง
  const un = unansweredPositions(form, exam.answers);
  const done = form.items.length - un.length;
  const openQuestion = (position: number) => {
    setShowSummary(false);
    setSheet(false);
    saveDraft({ cursor: position - 1 });
  };
  return (
    <section className="screen" data-active aria-label="สรุปก่อนส่ง" data-testid="exam-summary">
      {topbar}
      <div className="col">
        <h1 className="h2">ตรวจก่อนส่ง</h1>
        <p className="lead">
          ตอบแล้ว {done} จาก {form.items.length} ข้อ{un.length ? ` ข้อที่ยังไม่ได้ตอบ: ${un.join(" และ ")}` : ""}
        </p>
        <div className="map" role="group" aria-label="แผนที่ข้อสอบ">
          {form.items.map((it) => {
            const answered = chosenOption(exam.answers, it.itemId) !== null;
            return (
              <button key={it.itemId} type="button" className={`mchip ${answered ? "a" : "u"}`} aria-label={`ข้อ ${it.position} ${answered ? "ตอบแล้ว" : "ยังไม่ตอบ"}`} data-testid={`exam-map-${it.position}`} data-answered={answered ? "1" : "0"} onClick={() => openQuestion(it.position)}>
                {it.position}
                <Icon name={answered ? "check" : "warn"} size={14} sw={answered ? 3 : 2.6} style={{ position: "absolute", right: 5, top: 5 }} />
              </button>
            );
          })}
        </div>
        <div className="legend">
          <span>
            <Icon name="check" size={14} sw={3} /> ตอบแล้ว
          </span>
          <span>
            <Icon name="warn" size={14} sw={2.6} /> ยังไม่ตอบ
          </span>
        </div>
        <div className="push" style={{ display: "grid", gap: 8 }}>
          <button className="act primary wide" type="button" style={BIG_BTN_STYLE} data-testid="exam-submit" onClick={() => setSheet(true)}>
            ส่งคำตอบ
          </button>
          <button className="act wide" type="button" style={MID_BTN_STYLE} data-testid="exam-review" onClick={() => openQuestion(un.length ? un[0] : 1)}>
            กลับไปตรวจ
          </button>
        </div>
      </div>
      {sheet ? (
        <>
          <div className="scrim" />
          <div className="sheet-over" role="dialog" aria-modal="true" aria-label="ยืนยันการส่ง" data-testid="exam-confirm">
            <h2 className="h3">ส่งคำตอบตอนนี้ใช่ไหม</h2>
            <p className="sub" style={{ fontSize: "var(--text-md)", color: "var(--ink)" }}>
              ตอบแล้ว {done} จาก {form.items.length} ข้อ ส่งแล้วแก้ไม่ได้ ข้อที่ไม่ได้ตอบนับเป็นไม่ตอบ
            </p>
            <div className="acts">
              <button className="act primary" type="button" style={{ justifyContent: "center" }} autoFocus data-testid="exam-confirm-back" onClick={() => setSheet(false)}>
                กลับไปตรวจ
              </button>
              <button className="act" type="button" style={{ justifyContent: "center" }} data-testid="exam-confirm-send" onClick={submit}>
                ส่งคำตอบ
              </button>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

/** ป้าย ก ข ค ง ตามตำแหน่งที่แสดงให้ผู้เล่นคนนี้ (ไม่ใช่รหัสเดิมของตัวเลือก ซึ่งถูกสลับแล้ว) */
const OPTION_LETTERS = ["ก", "ข", "ค", "ง"] as const;

/** ข้อความที่มีวงเล็บสูตร (…/…) ไม่ตัดบรรทัดภายในวงเล็บ */
function NoBreak({ text }: { text: string }): ReactNode {
  return (
    <>
      {splitNoBreak(text).map((part, i) =>
        part.nowrap ? (
          <span key={i} className="nw">
            {part.text}
          </span>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

function HeadBar({ label, classroom, studentNumber }: { label: string; classroom: string; studentNumber: number }) {
  return (
    <header className="a-top">
      <div className="a-title" style={{ paddingLeft: 12 }}>
        <strong>{label}</strong>
        <span>ห้อง {classroom}</span>
      </div>
      <div className="a-meta">
        <b className="who">เลขที่ {studentNumber}</b>
      </div>
    </header>
  );
}

function Intro({ phase, classroom, studentNumber, onStart }: { phase: ExamPhaseId; classroom: string; studentNumber: number; onStart: () => void }) {
  const rules: Array<[IconName, string]> = [
    ["list", "10 ข้อ เลือกตอบ 4 ตัวเลือก ข้อละ 1 คะแนน"],
    ["clock", "เวลา 10 นาที นับพร้อมกันทั้งห้องตั้งแต่ครูเปิดสอบ"],
    ["pencil", "กลับมาแก้คำตอบได้ ก่อนกดส่ง"],
    ["lock", "ระบบไม่แสดงเฉลยและคะแนนหลังส่ง"],
  ];
  return (
    <section className="screen" data-active aria-label={`ก่อนเริ่ม${NAME[phase]}`} data-testid="exam-intro" data-phase={phase}>
      <HeadBar label={NAME[phase]} classroom={classroom} studentNumber={studentNumber} />
      <div className="col">
        <h1 className="h1">{NAME[phase]}</h1>
        <p className="lead">ข้อสอบเรื่องการเตรียมสารละลาย ทำให้เต็มที่ ไม่รู้ข้อไหนก็เลือกที่คิดว่าใกล้ที่สุด</p>
        <ul className="rules">
          {rules.map(([icon, text]) => (
            <li key={icon}>
              <Icon name={icon} size={22} />
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <p className="sub">ลำดับข้อและตัวเลือกของแต่ละเครื่องไม่เหมือนกัน</p>
        <button className="act primary wide push" type="button" style={BIG_BTN_STYLE} data-testid="exam-start" onClick={onStart}>
          เริ่มสอบ
        </button>
      </div>
    </section>
  );
}

function TopBar({ label, classroom, studentNumber, form, exam, cursor, view, remaining, low }: { label: string; phase: ExamPhaseId; classroom: string; studentNumber: number; form: ExamForm; exam: ExamState; cursor: number; view: "question" | "summary"; remaining: number | null; low: boolean }) {
  return (
    <div className="t-top">
      <div className="t-row">
        <div>
          <strong>{label}</strong>
          <div className="sub">
            ห้อง {classroom} เลขที่ {studentNumber}
          </div>
        </div>
        <span className={`timer${low ? " low" : ""}`} role="timer" aria-label="เหลือเวลา" data-testid="exam-timer" data-low={low ? "1" : "0"}>
          <Icon name="clock" size={18} />
          <span>เหลือ {remaining === null ? "10:00" : formatMmSs(remaining)}</span>
        </span>
      </div>
      <div className="segs" aria-hidden="true">
        {form.items.map((it, i) => (
          <i key={it.itemId} className={`${chosenOption(exam.answers, it.itemId) !== null ? "done" : ""}${i === cursor && view === "question" ? " cur" : ""}`} />
        ))}
      </div>
    </div>
  );
}

function Submitted({ phase, classroom, studentNumber, answered, total, byTimeout }: { phase: ExamPhaseId; classroom: string; studentNumber: number; answered: number; total: number; byTimeout: boolean }) {
  const name = NAME[phase];
  const next = phase === "post" ? "รอครูแสดงผลรวมของเกม" : "รอครูเปิดด่าน 1 หน้านี้จะเปลี่ยนเอง";
  return (
    <section className="screen" data-active aria-label={`ส่งแล้ว ${name}`} data-testid="exam-submitted" data-by={byTimeout ? "timeout" : "player"}>
      <HeadBar label={name} classroom={classroom} studentNumber={studentNumber} />
      <div className="col">
        {byTimeout ? (
          <span className="st-badge">
            <Icon name="clock" size={16} />
            หมดเวลา
          </span>
        ) : (
          <span className="st-badge ok">
            <Icon name="check" size={16} sw={3} />
            ส่งแล้ว
          </span>
        )}
        <h1 className="h1">{byTimeout ? "ส่งคำตอบให้แล้ว" : "ส่งคำตอบแล้ว"}</h1>
        <p className="lead">{byTimeout ? `หมดเวลา ระบบส่งคำตอบที่ตอบไว้ให้แล้ว (ตอบแล้ว ${answered} จาก ${total} ข้อ)` : `ส่งคำตอบเรียบร้อย ตอบแล้ว ${answered} จาก ${total} ข้อ`}</p>
        <div className="locked">
          <Icon name="lock" size={20} />
          <span>ระบบไม่แสดงเฉลยและคะแนนของ{name}</span>
        </div>
        <WaitArtCheck />
        <p className="lead push" style={{ textAlign: "center" }}>
          {next}
        </p>
      </div>
    </section>
  );
}
