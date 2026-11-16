"use client";
/**
 * เข้าห้องเกม (ขั้น 2) — แบบที่อนุมัติ student/01-join สถานะ 1, 1b, 2, 2q, 3
 * PIN 6 หลัก (หรือมาจาก QR ?pin=) → เลขที่ → เข้าห้อง ไม่มีช่องชื่อ ผลลัพธ์ส่งกลับทาง onJoined(session)
 * หน้าจอนี้ไม่รู้ว่าที่เก็บเป็น mock หรือ Supabase (เรียกผ่าน GameStore เท่านั้น)
 */
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { GameStore, JoinFailure, PlayerSession } from "@/store";
import { Icon } from "@/ui/icons";
import { isPinComplete, normalizeNumberInput, normalizePin, numberFailureText, parseStudentNumber, PIN_NOT_FOUND, pinFromQuery } from "../join-logic";
import type { FailureText } from "../join-logic";
import { BIG_BTN_STYLE, Brand, MID_BTN_STYLE, RoomChip } from "../ui";

type Step = { kind: "checking" } | { kind: "pin" } | { kind: "number"; roomId: string; classroom: string; fromQr: boolean };

type PinResult = { ok: true; roomId: string; classroom: string } | { ok: false; error: FailureText };

/** ตรวจ PIN กับที่เก็บ: ห้องปิด/ไม่มีห้อง ใช้ข้อความเดียวกัน (ไม่เปิดเผยข้อมูลห้อง) */
async function resolvePin(store: GameStore, value: string): Promise<PinResult> {
  try {
    const room = await store.findRoomByPin(value);
    if (!room || room.phase === "closed") return { ok: false, error: PIN_NOT_FOUND };
    return { ok: true, roomId: room.id, classroom: room.classroom };
  } catch {
    return { ok: false, error: { title: "เชื่อมต่อห้องเกมไม่ได้", body: "ตรวจเน็ตแล้วกดลองอีกครั้ง PIN ที่พิมพ์ยังอยู่" } };
  }
}

export function JoinFlow({ store, deviceToken, initialPin, onJoined }: { store: GameStore; deviceToken: string; initialPin: string | null; onJoined: (s: PlayerSession) => void }) {
  const qrPin = pinFromQuery(initialPin);
  const [step, setStep] = useState<Step>(qrPin ? { kind: "checking" } : { kind: "pin" });
  const [pin, setPin] = useState(qrPin ?? "");
  const [pinError, setPinError] = useState<FailureText | null>(null);
  const [busy, setBusy] = useState(false);

  async function checkPin(value: string, fromQr: boolean): Promise<void> {
    setBusy(true);
    const r = await resolvePin(store, value);
    if (r.ok) {
      setPinError(null);
      setStep({ kind: "number", roomId: r.roomId, classroom: r.classroom, fromQr });
    } else {
      setPinError(r.error);
      setStep({ kind: "pin" });
    }
    setBusy(false);
  }

  // มาจาก QR: PIN ถูกใส่ให้แล้ว ข้ามหน้า PIN ไปกรอกเลขที่ (ถ้า PIN ในลิงก์ใช้ไม่ได้ ตกกลับมาหน้า PIN พร้อมข้อความ)
  useEffect(() => {
    if (!qrPin) return;
    let alive = true;
    void (async () => {
      const r = await resolvePin(store, qrPin);
      if (!alive) return;
      if (r.ok) setStep({ kind: "number", roomId: r.roomId, classroom: r.classroom, fromQr: true });
      else {
        setPinError(r.error);
        setStep({ kind: "pin" });
      }
    })();
    return () => {
      alive = false;
    };
  }, [qrPin, store]);

  if (step.kind === "checking") {
    return (
      <section className="screen" data-active aria-busy="true" aria-label="กำลังตรวจ PIN" data-testid="join-checking">
        <Brand />
        <div className="col" style={{ alignItems: "center", justifyContent: "center" }}>
          <Icon name="flask" size={36} />
          <p className="sub">กำลังตรวจ PIN จาก QR</p>
        </div>
      </section>
    );
  }

  if (step.kind === "pin") {
    const onSubmit = (e: FormEvent) => {
      e.preventDefault();
      if (isPinComplete(pin) && !busy) void checkPin(pin, false);
    };
    const bad = pinError !== null;
    return (
      <section className="screen" data-active aria-label="เข้าห้องเกม: กรอก PIN" data-testid="join-pin">
        <Brand />
        <form className="col" onSubmit={onSubmit} noValidate>
          <h1 className="h1">เข้าห้องเกม</h1>
          <p className="lead">พิมพ์ PIN ที่ครูฉายบนจอหน้าห้อง หรือสแกน QR ด้วยกล้องมือถือ แล้ว PIN จะถูกใส่ให้เอง</p>
          <div className="field">
            <label htmlFor="pin-input">PIN ห้องเกม (6 หลัก)</label>
            <input
              id="pin-input"
              className={`inp pin${bad ? " bad" : ""}`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={pin}
              autoFocus
              aria-describedby="pin-help"
              aria-invalid={bad ? true : undefined}
              onChange={(e) => {
                setPin(normalizePin(e.target.value));
                if (pinError) setPinError(null);
              }}
            />
            <span className="help" id="pin-help">
              ดูตัวเลขใหญ่บนจอหน้าห้อง
            </span>
          </div>
          {pinError ? <ErrorBlock text={pinError} /> : null}
          <button className="act primary wide push" type="submit" style={BIG_BTN_STYLE} disabled={!isPinComplete(pin) || busy}>
            {bad ? "ตรวจ PIN อีกครั้ง" : "ตรวจ PIN"}
          </button>
          {bad ? null : (
            <p className="sub" style={{ textAlign: "center" }}>
              ไม่ต้องสมัครสมาชิก ไม่ต้องใส่ชื่อ
            </p>
          )}
        </form>
      </section>
    );
  }

  return (
    <NumberStep
      store={store}
      pin={pin}
      deviceToken={deviceToken}
      classroom={step.classroom}
      fromQr={step.fromQr}
      onJoined={onJoined}
      onBackToPin={(error) => {
        setPinError(error);
        setStep({ kind: "pin" });
      }}
    />
  );
}

function ErrorBlock({ text }: { text: FailureText }) {
  return (
    <div className="err" role="alert" data-testid="join-error">
      <Icon name="warn" size={20} />
      <div>
        <b>{text.title}</b>
        <span>{text.body}</span>
      </div>
    </div>
  );
}

function NumberStep({ store, pin, deviceToken, classroom, fromQr, onJoined, onBackToPin }: { store: GameStore; pin: string; deviceToken: string; classroom: string; fromQr: boolean; onJoined: (s: PlayerSession) => void; onBackToPin: (error: FailureText | null) => void }) {
  const [value, setValue] = useState("");
  const [failure, setFailure] = useState<{ reason: JoinFailure; number: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [netError, setNetError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const n = parseStudentNumber(value);
  const taken = failure?.reason === "number-taken";
  const bad = failure !== null;

  async function submit(): Promise<void> {
    if (busy) return;
    const num = parseStudentNumber(value);
    if (num === null) {
      setFailure({ reason: "bad-number", number: null });
      return;
    }
    setBusy(true);
    setNetError(false);
    try {
      const r = await store.joinRoom({ pin, studentNumber: num, deviceToken });
      if (r.ok) {
        onJoined(r.session);
        return;
      }
      if (r.reason === "no-room" || r.reason === "room-closed") {
        onBackToPin(numberFailureText(r.reason, num));
        return;
      }
      setFailure({ reason: r.reason, number: num });
    } catch {
      setNetError(true);
    } finally {
      setBusy(false);
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  const fail = failure ? numberFailureText(failure.reason, failure.number) : null;
  const resolvedNet: FailureText | null = netError ? { title: "เชื่อมต่อห้องเกมไม่ได้", body: "ตรวจเน็ตแล้วกดลองอีกครั้ง เลขที่ที่พิมพ์ยังอยู่" } : null;

  return (
    <section className="screen" data-active aria-label={taken ? "เข้าห้องเกม: เลขที่ซ้ำ" : "เข้าห้องเกม: กรอกเลขที่"} data-testid={taken ? "join-taken" : "join-number"}>
      <Brand />
      <form className="col" onSubmit={onSubmit} noValidate>
        {fromQr && !bad ? (
          <div className="net on" role="status" data-testid="join-qr-note">
            <Icon name="check" size={22} sw={3} />
            <div>
              <b>สแกน QR แล้ว</b>
              <span>ระบบใส่ PIN ให้เรียบร้อย</span>
            </div>
          </div>
        ) : null}
        <RoomChip classroom={classroom} />
        <h1 className="h1">กรอกเลขที่ของเธอ</h1>
        {taken ? null : <p className="lead">ใส่เลขที่เท่านั้น ระบบไม่เก็บชื่อ</p>}
        <div className="field">
          <label htmlFor="no-input">เลขที่ของเธอในห้องเรียน</label>
          <input
            id="no-input"
            ref={inputRef}
            className={`inp${bad ? " bad" : ""}`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            value={value}
            autoFocus
            style={{ fontSize: "2rem", fontWeight: 600, textAlign: "center", height: 68 }}
            aria-describedby="no-help"
            aria-invalid={bad ? true : undefined}
            onChange={(e) => {
              setValue(normalizeNumberInput(e.target.value));
              if (failure) setFailure(null);
              if (netError) setNetError(false);
            }}
          />
          <span className="help" id="no-help">
            เลขที่นี้จะผูกกับเครื่องนี้ ถ้าเปลี่ยนเครื่อง ต้องให้ครูปลดล็อกก่อน
          </span>
        </div>
        {fail ? <ErrorBlock text={fail} /> : null}
        {resolvedNet ? <ErrorBlock text={resolvedNet} /> : null}
        {taken ? (
          <dl className="facts-row" style={{ gridTemplateColumns: "1fr" }}>
            <dt style={{ fontWeight: 600 }}>ถ้ากรอกผิด</dt>
            <dd style={{ textAlign: "left", fontWeight: 400 }}>แก้เลขที่แล้วลองใหม่</dd>
            <dt style={{ fontWeight: 600, marginTop: 6 }}>ถ้าเป็นเลขที่ {failure?.number} จริง แต่เปลี่ยนเครื่อง</dt>
            <dd style={{ textAlign: "left", fontWeight: 400 }}>บอกครูให้กดปลดล็อกเลขที่ {failure?.number} แล้วกดลองอีกครั้ง คะแนนเดิมไม่หาย</dd>
          </dl>
        ) : (
          <button className="act ghosty wide" type="button" style={{ justifyContent: "center" }} onClick={() => onBackToPin(null)}>
            ไม่ใช่ห้อง {classroom}? ใส่ PIN ใหม่
          </button>
        )}
        {taken ? (
          <div className="push" style={{ display: "grid", gap: 8 }}>
            <button
              className="act primary wide"
              type="button"
              style={{ ...MID_BTN_STYLE, fontSize: "var(--text-lg)" }}
              onClick={() => {
                setFailure(null);
                inputRef.current?.focus();
                inputRef.current?.select();
              }}
            >
              แก้เลขที่
            </button>
            <button className="act wide" type="button" style={MID_BTN_STYLE} disabled={busy} onClick={() => void submit()}>
              ครูปลดล็อกแล้ว ลองเข้าอีกครั้ง
            </button>
          </div>
        ) : (
          <button className="act primary wide push" type="submit" style={BIG_BTN_STYLE} disabled={value === "" || busy}>
            {value === "" ? "ใส่เลขที่ก่อน" : `ยืนยันเลขที่ ${n ?? value} และเข้าห้อง`}
          </button>
        )}
      </form>
    </section>
  );
}
