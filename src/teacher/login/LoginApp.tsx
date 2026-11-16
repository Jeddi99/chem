"use client";
/**
 * หน้า /teacher — ใส่รหัสครู → สร้างห้องเกม (ชื่อห้องเรียน) + รายการห้องเดิม (เปิดต่อ / ดูผลวิจัย / ลบ)
 * รหัสครูไม่อยู่ในโค้ดฝั่งนี้: ส่งไปตรวจที่เซิร์ฟเวอร์ (teacherLogin) แล้วได้คุกกี้ httpOnly
 * ทุกคำสั่งครูผ่าน getTeacherOps() (เซิร์ฟเวอร์ตรวจคุกกี้ทุกครั้ง)
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { downloadSnapshotXlsx } from "@/export/xlsx";
import { getTeacherOps, teacherLogin, TeacherUnauthorizedError } from "@/store/teacher-client";
import type { RoomState } from "@/store/types";
import { DeleteRoomDialog } from "../control/DeleteRoomDialog";
import { fetchTeacherSession } from "../control/guard";
import { TIcon } from "../control/icons";
import { formatPin, joinUrl } from "../control/logic";
import { QrCode } from "../control/QrCode";
import { canResume, checkClassroom, checkTeacherCode, controlHref, projectorHref, resultsHref, roomLine } from "./logic";
import "./login.css";

type Stage = { kind: "checking" } | { kind: "login" } | { kind: "create" } | { kind: "created"; room: RoomState };

function Topbar() {
  return (
    <header className="tbar">
      <div className="brand">
        <span className="mk">
          <TIcon name="flask" size={20} />
        </span>
        ChemCraft Lab <span style={{ fontWeight: 400, color: "var(--muted)", fontSize: 14, marginLeft: 4 }}>หน้าครู</span>
      </div>
      <span className="sp"></span>
    </header>
  );
}

export function LoginApp() {
  const [stage, setStage] = useState<Stage>({ kind: "checking" });
  const [rooms, setRooms] = useState<RoomState[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<RoomState | null>(null);

  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [classroom, setClassroom] = useState("");
  const [classroomError, setClassroomError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);
  const classroomRef = useRef<HTMLInputElement>(null);

  const loadRooms = useCallback(async (): Promise<boolean> => {
    try {
      const list = await getTeacherOps().listRooms();
      setRooms(list);
      setListError(null);
      return true;
    } catch (e) {
      if (e instanceof TeacherUnauthorizedError) return false;
      setListError("โหลดรายการห้องเกมเดิมไม่สำเร็จ ลองรีเฟรชหน้านี้");
      return true;
    }
  }, []);

  // เข้าหน้านี้: มีคุกกี้ครูอยู่แล้ว → ข้ามไปสร้างห้อง + รายการห้อง
  useEffect(() => {
    let alive = true;
    void (async () => {
      const info = await fetchTeacherSession();
      if (!alive) return;
      if (!info?.authed) {
        setStage({ kind: "login" });
        return;
      }
      const ok = await loadRooms();
      if (alive) setStage(ok ? { kind: "create" } : { kind: "login" });
    })();
    return () => {
      alive = false;
    };
  }, [loadRooms]);

  useEffect(() => {
    if (stage.kind === "login") codeRef.current?.focus();
    if (stage.kind === "create") classroomRef.current?.focus();
  }, [stage.kind]);

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const pre = checkTeacherCode(code);
    if (!pre.ok) {
      setCodeError(pre.message);
      return;
    }
    setBusy(true);
    setCodeError(null);
    const r = await teacherLogin(code);
    if (!r.ok) {
      setCodeError(r.error === "bad-code" ? "รหัสครูไม่ถูกต้อง ลองพิมพ์อีกครั้ง" : r.message);
      setBusy(false);
      return;
    }
    setCode("");
    const ok = await loadRooms();
    setBusy(false);
    setStage(ok ? { kind: "create" } : { kind: "login" });
  }

  async function submitCreate(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const c = checkClassroom(classroom);
    if (!c.ok) {
      setClassroomError(c.message);
      return;
    }
    setBusy(true);
    setClassroomError(null);
    try {
      const room = await getTeacherOps().createRoom(c.value);
      setClassroom("");
      setStage({ kind: "created", room });
    } catch (err) {
      if (err instanceof TeacherUnauthorizedError) {
        setStage({ kind: "login" });
        setCodeError("เซสชันครูหมดอายุ ใส่รหัสครูอีกครั้ง");
      } else {
        setClassroomError(err instanceof Error ? err.message : "สร้างห้องเกมไม่สำเร็จ ลองอีกครั้ง");
      }
    } finally {
      setBusy(false);
    }
  }

  async function exportRoom(room: RoomState): Promise<void> {
    const snap = await getTeacherOps().getSnapshot(room.id);
    if (!snap) throw new Error("ไม่พบข้อมูลห้องเกมนี้แล้ว");
    downloadSnapshotXlsx(snap);
  }

  async function deleteRoom(room: RoomState): Promise<void> {
    try {
      await getTeacherOps().deleteRoom(room.id);
    } catch (err) {
      if (err instanceof TeacherUnauthorizedError) {
        setDeleting(null);
        setStage({ kind: "login" });
        setCodeError("เซสชันครูหมดอายุ ใส่รหัสครูอีกครั้ง");
        return;
      }
      throw err;
    }
    setDeleting(null);
    await loadRooms();
  }

  return (
    <div className="pg-login" data-stage={stage.kind}>
      <div className="tv" inert={deleting !== null}>
        <Topbar />
        <div className="center">
          {stage.kind === "checking" ? (
            <p className="muted" role="status">
              กำลังตรวจสอบสิทธิ์…
            </p>
          ) : null}

          {stage.kind === "login" ? (
            <form className="box" onSubmit={(e) => void submitLogin(e)} noValidate aria-label="เข้าหน้าครู">
              <h1>เข้าหน้าครู</h1>
              <p className="lead" style={{ margin: 0 }}>
                ใส่รหัสครูเพื่อสร้างหรือเปิดห้องเกม นักเรียนไม่เห็นหน้านี้
              </p>
              <div className={codeError ? "field bad" : "field"}>
                <label htmlFor="teacher-code">รหัสครู</label>
                <input
                  id="teacher-code"
                  ref={codeRef}
                  type="password"
                  autoComplete="current-password"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  aria-describedby="teacher-code-msg"
                  aria-invalid={codeError ? true : undefined}
                />
                {codeError ? (
                  <span className="err" id="teacher-code-msg" role="alert">
                    <TIcon name="warn" size={18} />
                    {codeError}
                  </span>
                ) : (
                  <span className="hint" id="teacher-code-msg">
                    รหัสเดียวที่ครูได้รับ ระบบตรวจฝั่งเซิร์ฟเวอร์
                  </span>
                )}
              </div>
              <button className="btn primary" type="submit" style={{ minHeight: 52, fontSize: 17 }} disabled={busy}>
                เข้าสู่ระบบ
              </button>
            </form>
          ) : null}

          {stage.kind === "create" ? (
            <form className="box" onSubmit={(e) => void submitCreate(e)} noValidate aria-label="สร้างห้องเกม">
              <h1>สร้างห้องเกม</h1>
              {listError ? (
                <p className="errline" role="alert">
                  <TIcon name="warn" size={18} />
                  {listError}
                </p>
              ) : null}
              {rooms.length > 0 ? (
                <div>
                  <h2 style={{ margin: "0 0 8px", fontSize: 18 }}>ห้องเกมที่มีอยู่</h2>
                  <ul className="rooms" data-testid="room-list">
                    {rooms.map((r) => (
                      <li key={r.id} data-testid="room-item">
                        <div>
                          <b>{r.classroom}</b>
                          <em>{roomLine(r)}</em>
                        </div>
                        <div className="racts">
                          {canResume(r) ? (
                            <Link className="btn sm primary" href={controlHref(r.id)} aria-label={`เปิดต่อ ห้อง ${r.classroom}`}>
                              เปิดต่อ
                            </Link>
                          ) : null}
                          <Link className="btn sm" href={resultsHref(r.id)} aria-label={`ดูผลวิจัย ห้อง ${r.classroom}`}>
                            ดูผลวิจัย
                          </Link>
                          <button type="button" className="btn sm danger icon" aria-label={`ลบห้อง ${r.classroom}`} title="ลบห้อง" onClick={() => setDeleting(r)}>
                            <TIcon name="trash" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {rooms.length > 0 ? <div className="sep">หรือสร้างห้องใหม่</div> : null}
              <div className={classroomError ? "field bad" : "field"}>
                <label htmlFor="classroom-name">ชื่อห้องเรียน</label>
                <input
                  id="classroom-name"
                  ref={classroomRef}
                  type="text"
                  value={classroom}
                  placeholder="เช่น ม.4/2"
                  autoComplete="off"
                  onChange={(e) => {
                    setClassroom(e.target.value);
                    if (classroomError) setClassroomError(null);
                  }}
                  aria-describedby="classroom-msg"
                  aria-invalid={classroomError ? true : undefined}
                />
                {classroomError ? (
                  <span className="err" id="classroom-msg" role="alert">
                    <TIcon name="warn" size={18} />
                    {classroomError}
                  </span>
                ) : (
                  <span className="hint" id="classroom-msg">
                    เช่น ม.4/2 ชื่อนี้แสดงในหน้าครูและจอโปรเจกเตอร์ ไม่ต้องใส่ชื่อนักเรียน
                  </span>
                )}
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                1 ห้องเกม = 1 ห้องเรียน ผู้เล่นเข้าด้วย PIN หรือ QR แล้วกรอกเลขที่เท่านั้น ระบบไม่เก็บชื่อ
              </p>
              <button className="btn primary" type="submit" style={{ minHeight: 52, fontSize: 17 }} disabled={busy}>
                สร้างห้องเกม
              </button>
            </form>
          ) : null}

          {stage.kind === "created" ? (
            <div className="box" data-testid="created">
              <span className="pill ok" style={{ alignSelf: "flex-start" }}>
                <TIcon name="check" size={14} sw={3} />
                สร้างห้องเกมแล้ว
              </span>
              <h1>ห้อง {stage.room.classroom} พร้อมให้นักเรียนเข้า</h1>
              <div className="pinbox">
                <div>
                  <div className="muted" style={{ fontSize: 14 }}>
                    PIN ห้องเกม
                  </div>
                  <div className="digits" data-testid="created-pin">
                    {formatPin(stage.room.pin)}
                  </div>
                </div>
                <div className="qr">
                  <QrCode text={joinUrl(window.location.origin, stage.room.pin)} size={120} />
                </div>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                ฉายจอโปรเจกเตอร์ให้นักเรียนสแกน QR หรือพิมพ์ PIN แล้วกรอกเลขที่
              </p>
              <div style={{ display: "flex", gap: 10 }}>
                <Link className="btn primary" href={controlHref(stage.room.id)} style={{ flex: 1, minHeight: 52 }}>
                  ไปแผงควบคุม
                </Link>
                <a className="btn" href={projectorHref(stage.room.id)} target="_blank" rel="noopener" style={{ minHeight: 52 }}>
                  <TIcon name="external" />
                  เปิดจอโปรเจกเตอร์
                </a>
              </div>
            </div>
          ) : null}
        </div>
      </div>
      {deleting ? (
        <DeleteRoomDialog classroom={deleting.classroom} playerCount={deleting.joinedCount} onCancel={() => setDeleting(null)} onConfirm={() => deleteRoom(deleting)} onExport={() => exportRoom(deleting)} />
      ) : null}
    </div>
  );
}
