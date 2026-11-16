"use client";
/**
 * แผงควบคุมครู /teacher/control?room=<id> — ตามแบบ design/r2-full/teacher/02-control.html ทุกสถานะ
 *  - ปุ่มหลักปุ่มเดียวตามขั้น (primaryAction) · จำนวนที่ยังไม่เสร็จจาก remainingForCurrent
 *  - ปิดด่าน: หน้าต่างยืนยัน (แสดงเลขที่ที่ยังไม่เสร็จ) → startClosing → นับถอยหลัง 30 วินาที (ไม่มีปุ่มยกเลิก)
 *    ครบเวลา → finalizeClosing (เทียบ room.closing.endsAtMs กับ serverNowMs ชดเชยนาฬิกาเครื่อง)
 *  - ปลดล็อกเลขที่ · แท่นรางวัลบนจอโปรเจกเตอร์ · ลบห้อง 3 ชั้น · ขาดการเชื่อมต่อ = ปิดปุ่มทั้งหมด
 *  - ทุกคำสั่งผ่าน getTeacherOps() ถ้าได้ TeacherUnauthorizedError พากลับหน้าใส่รหัส
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { MissionId } from "@/core";
import { downloadSnapshotXlsx } from "@/export/xlsx";
import { remainingForCurrent } from "@/store/derive";
import { getTeacherOps, teacherLogout, TeacherUnauthorizedError } from "@/store/teacher-client";
import { missionOfPhase } from "@/store/types";
import type { PodiumScope, RoomState, TeacherSnapshot } from "@/store/types";
import { useRoomData } from "@/teacher/hooks";
import { controlHref, projectorHref, resultsHref } from "../login/logic";
import { DeleteRoomDialog } from "./DeleteRoomDialog";
import { useTeacherGate } from "./guard";
import { Dialog } from "./Dialog";
import { TIcon } from "./icons";
import {
  chipKind,
  clockSkewMs,
  closedMissionStats,
  countdownInfo,
  finishedStats,
  formatPin,
  joinUrl,
  nowHeading,
  numberPreview,
  primaryAction,
  stepViews,
} from "./logic";
import type { ChipKind } from "./logic";
import { QrCode } from "./QrCode";
import "./control.css";

interface Loaded {
  snapshot: TeacherSnapshot | null;
  skewMs: number;
  /** เวลาเริ่มโหลด (เครื่องนี้) — ใช้ตัดสินว่าผลคำสั่งล่าสุดใหม่กว่าข้อมูลที่โหลดมาหรือไม่ */
  startedAt: number;
}

interface OpRoom {
  room: RoomState;
  skewMs: number;
  at: number;
}

const nowMs = (): number => Date.now();

function subscribeOnline(cb: () => void): () => void {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}
function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

function useNow(active: boolean, intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [active, intervalMs]);
  return now;
}

const CHIP_TEXT: Record<ChipKind, string> = { work: "", done: "เสร็จ", skip: "ไม่เสร็จ", blank: "เข้าห้องหลังด่านเริ่ม" };

export function ControlApp() {
  const router = useRouter();
  const params = useSearchParams();
  const roomId = params.get("room");
  const { gate: guard, offline: gateOffline } = useTeacherGate();
  const online = useOnline();
  const ops = useMemo(() => getTeacherOps(), []);

  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  });
  const toLogin = useCallback(() => routerRef.current.replace("/teacher"), []);

  // ───────── ข้อมูลห้อง ─────────
  const loader = useCallback(
    async (id: string): Promise<Loaded> => {
      const startedAt = Date.now();
      let snapshot: TeacherSnapshot | null;
      try {
        snapshot = await ops.getSnapshot(id);
      } catch (e) {
        if (e instanceof TeacherUnauthorizedError) toLogin();
        throw e;
      }
      const after = Date.now();
      return { snapshot, skewMs: snapshot ? clockSkewMs(snapshot.room.serverNowMs, startedAt, after) : 0, startedAt };
    },
    [ops, toLogin],
  );
  const { data, error, reload } = useRoomData<Loaded>(guard.status === "authed" ? roomId : null, loader);
  const [opRoom, setOpRoom] = useState<OpRoom | null>(null);

  useEffect(() => {
    if (guard.status === "locked") toLogin();
  }, [guard.status, toLogin]);

  const snapshot = data?.snapshot ?? null;
  // ผลคำสั่งล่าสุดใหม่กว่าข้อมูลที่โหลด → ใช้ห้องจากผลคำสั่งก่อน (ไม่ให้หน้าจอย้อนกลับชั่วคราว)
  const useOp = snapshot && opRoom && (opRoom.room.rev !== undefined && snapshot.room.rev !== undefined ? opRoom.room.rev > snapshot.room.rev : opRoom.at > (data?.startedAt ?? 0));
  const room: RoomState | null = snapshot ? (useOp && opRoom ? opRoom.room : snapshot.room) : null;
  const skewMs = snapshot ? (useOp && opRoom ? opRoom.skewMs : (data?.skewMs ?? 0)) : 0;
  const view: TeacherSnapshot | null = snapshot && room ? { ...snapshot, room } : null;

  const applyRoom = useCallback(
    (r: RoomState, startedAt: number) => {
      setOpRoom({ room: r, skewMs: clockSkewMs(r.serverNowMs, startedAt, Date.now()), at: Date.now() });
      reload();
    },
    [reload],
  );

  // ───────── คำสั่ง (ครั้งละหนึ่งคำสั่ง กันกดซ้ำจนข้ามขั้น) ─────────
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [cmdError, setCmdError] = useState<string | null>(null);
  const exec = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
      if (busyRef.current) return undefined;
      busyRef.current = true;
      setBusy(true);
      setCmdError(null);
      try {
        return await fn();
      } catch (e) {
        if (e instanceof TeacherUnauthorizedError) {
          toLogin();
          return undefined;
        }
        setCmdError(e instanceof Error ? e.message : "ทำคำสั่งไม่สำเร็จ ลองอีกครั้ง");
        return undefined;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [toLogin],
  );

  /** คำสั่งที่คืนห้องใหม่: ใช้ห้องที่ได้ทันที (ไม่รอรอบโหลดถัดไป) แล้วสั่งโหลดซ้ำ */
  const execRoom = useCallback(
    async (fn: () => Promise<RoomState>): Promise<RoomState | undefined> => {
      const startedAt = nowMs();
      const r = await exec(fn);
      if (r) applyRoom(r, startedAt);
      return r;
    },
    [exec, applyRoom],
  );

  const [showClose, setShowClose] = useState(false);
  const [unlockN, setUnlockN] = useState<number | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flash = useCallback((text: string) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 6000);
  }, []);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const connLost = !online || gateOffline || error !== null;
  const closing = room?.closing ?? null;
  const endsAt = closing?.endsAtMs ?? null;
  const now = useNow(endsAt !== null);
  const cd = endsAt !== null ? countdownInfo(endsAt, skewMs, now) : null;

  // นับถอยหลังครบ → ปิดด่านจริง (finalizeClosing idempotent — ใครเรียกก็ได้)
  const finalizedFor = useRef<number | null>(null);
  const [retry, setRetry] = useState(0);
  const expired = cd?.expired === true;
  useEffect(() => {
    if (!expired || endsAt === null || !roomId) return;
    if (finalizedFor.current === endsAt) return;
    finalizedFor.current = endsAt;
    const startedAt = Date.now();
    void (async () => {
      try {
        const r = await ops.finalizeClosing(roomId);
        applyRoom(r, startedAt);
      } catch (e) {
        if (e instanceof TeacherUnauthorizedError) {
          toLogin();
          return;
        }
        setTimeout(() => {
          finalizedFor.current = null;
          setRetry((n) => n + 1);
        }, 2000);
      }
    })();
  }, [expired, endsAt, roomId, ops, applyRoom, toLogin, retry]);

  // เริ่มนับถอยหลังจากที่อื่น (แท็บอื่น/เครื่องอื่น) → ปิดหน้าต่างยืนยัน
  const showCloseOpen = showClose && closing === null;

  const qrText = useMemo(() => (room ? joinUrl(typeof window === "undefined" ? "" : window.location.origin, room.pin) : ""), [room]);

  // ───────── ตัวช่วยแสดงผล ─────────
  const renderTopbar = (withRoom: boolean) => {
    return (
      <header className="tbar">
        <div className="brand">
          <span className="mk">
            <TIcon name="flask" size={20} />
          </span>
          ChemCraft Lab <span style={{ fontWeight: 400, color: "var(--muted)", fontSize: 14, marginLeft: 4 }}>หน้าครู</span>
        </div>
        {withRoom && room && roomId ? (
          <>
            <span className="room">
              ห้อง {room.classroom} · PIN{" "}
              <b className="num" style={{ color: "var(--ink)" }}>
                {formatPin(room.pin)}
              </b>
            </span>
            <nav className="tnav" aria-label="เมนูครู">
              <Link href={controlHref(roomId)} aria-current="page">
                <TIcon name="list" size={20} />
                แผงควบคุม
              </Link>
              <Link href={resultsHref(roomId)}>
                <TIcon name="search" size={20} />
                ผลวิจัย
              </Link>
            </nav>
            <span className="sp"></span>
            <a className="btn sm" href={projectorHref(roomId)} target="_blank" rel="noopener">
              <TIcon name="external" />
              เปิดจอโปรเจกเตอร์
            </a>
            <button
              className="btn sm"
              type="button"
              aria-label="ออกจากระบบ"
              onClick={() => {
                void teacherLogout().then(toLogin);
              }}
            >
              <TIcon name="close" />
              ออกจากระบบ
            </button>
          </>
        ) : (
          <span className="sp"></span>
        )}
      </header>
    );
  };

  // ───────── ไม่มีห้องให้แสดง ─────────
  if (!roomId || guard.status !== "authed" || !data || !snapshot || !room || !view) {
    let body: React.ReactNode;
    if (!roomId) {
      body = (
        <div className="center-note">
          <h2 style={{ margin: 0 }}>ไม่ได้ระบุห้องเกม</h2>
          <p className="muted" style={{ margin: 0 }}>
            เลือกห้องจากหน้าแรกของครู
          </p>
          <Link className="btn primary" href="/teacher">
            ไปหน้าเลือกห้อง
          </Link>
        </div>
      );
    } else if (guard.status === "locked") {
      body = (
        <p className="muted center-note" role="status">
          ต้องใส่รหัสครูก่อน กำลังพาไปหน้าใส่รหัส…
        </p>
      );
    } else if (guard.status === "authed" && data && !data.snapshot) {
      body = (
        <div className="center-note">
          <h2 style={{ margin: 0 }}>ไม่พบห้องเกมนี้</h2>
          <p className="muted" style={{ margin: 0 }}>
            ห้องอาจถูกลบไปแล้ว
          </p>
          <Link className="btn primary" href="/teacher">
            ไปหน้าเลือกห้อง
          </Link>
        </div>
      );
    } else {
      body = (
        <p className="muted center-note" role="status">
          กำลังโหลดข้อมูลห้อง…
        </p>
      );
    }
    return (
      <div className="pg-control" data-state="empty">
        <div className="tv">
          {renderTopbar(false)}
          {online && !gateOffline && error === null ? null : (
            <div className="offl" role="alert">
              <TIcon name="wifiOff" size={22} />
              ขาดการเชื่อมต่อ เครื่องของครูกำลังต่อใหม่เอง ปุ่มควบคุมใช้ไม่ได้ชั่วคราว ตัวเลขอาจไม่เป็นปัจจุบัน
            </div>
          )}
          <div className="ctl" style={{ display: "flex" }}>
            {body}
          </div>
        </div>
      </div>
    );
  }

  // ───────── คำนวณตัวเลขของขั้นนี้ ─────────
  const rem = remainingForCurrent(view);
  const steps = stepViews(room);
  const heading = nowHeading(room);
  const action = primaryAction(room);
  const mission: MissionId | null = missionOfPhase(room.phase);
  const missionClosed = mission !== null && room.closedMissions.includes(mission);
  const pct = rem.total > 0 ? Math.round((rem.done / rem.total) * 100) : 0;
  const players = [...view.players].sort((a, b) => a.studentNumber - b.studentNumber);
  const chips = players.map((p) => ({ n: p.studentNumber, kind: chipKind(view, p.studentNumber, p.joinedPhase), unlocked: !p.deviceLocked }));
  const anySkip = chips.some((c) => c.kind === "skip");
  const anyBlank = chips.some((c) => c.kind === "blank");
  const anyUnlocked = chips.some((c) => c.unlocked);
  const dialogOpen = showCloseOpen || unlockN !== null || showDelete;
  const disabledAll = connLost || busy;

  const podiumActive = (scope: PodiumScope): boolean => room.projector?.mode === "podium" && room.projector.scope === scope;

  async function openNext() {
    if (!roomId) return;
    await execRoom(() => ops.openNextPhase(roomId));
  }
  async function confirmClose() {
    if (!roomId || mission === null) return;
    const m = mission;
    const r = await execRoom(() => ops.startClosing(roomId, m));
    if (r) setShowClose(false);
  }
  async function togglePodium(scope: PodiumScope) {
    if (!roomId) return;
    const active = podiumActive(scope);
    await execRoom(() => ops.setProjectorView(roomId, active ? { mode: "auto" } : { mode: "podium", scope, startedAtMs: nowMs() }));
  }
  async function confirmUnlock() {
    if (!roomId || unlockN === null) return;
    const n = unlockN;
    const ok = await exec(async () => {
      await ops.unlockNumber(roomId, n);
      return true;
    });
    if (ok) {
      setUnlockN(null);
      flash(`ปลดล็อกเลขที่ ${n} แล้ว`);
      reload();
    }
  }
  async function exportExcel() {
    if (!roomId) return;
    await exec(async () => {
      const s = await ops.getSnapshot(roomId);
      if (!s) throw new Error("ไม่พบข้อมูลห้องเกมนี้แล้ว");
      downloadSnapshotXlsx(s);
    });
  }

  // ───────── การ์ด "ตอนนี้" ─────────
  const lobby = room.phase === "lobby";
  const finished = room.phase === "closed";
  const exam = room.phase === "pretest" || room.phase === "posttest";
  const stats = finished ? finishedStats(view) : null;
  const closedStats = mission !== null && missionClosed ? closedMissionStats(view, mission) : null;

  const errorLine = cmdError ? (
    <p className="errline" role="alert">
      <TIcon name="warn" size={18} />
      {cmdError}
    </p>
  ) : null;

  const nowCard = (
    <section className="tcard nowc" aria-label="ขั้นตอนตอนนี้">
      {heading.pill ? (
        <div className="row">
          <h2>{heading.title}</h2>
          <span className={`pill ${heading.pill.className}`}>
            {heading.pill.check ? <TIcon name="check" size={14} sw={3} /> : null}
            {heading.pill.text}
          </span>
        </div>
      ) : (
        <h2>{heading.title}</h2>
      )}

      {cd && closing ? (
        <div className="cd" role="timer" aria-label={`เหลือ ${cd.seconds} วินาที`} data-testid="countdown">
          <span className="t" data-testid="countdown-seconds">
            {cd.seconds}
          </span>
          <div className="m">
            วินาทีก่อนปิดด่าน {closing.mission}
            <div className="pb">
              <i style={{ width: `${cd.pct.toFixed(1)}%` }}></i>
            </div>
          </div>
        </div>
      ) : null}

      {lobby ? (
        <div className="nums">
          <div>
            <div className="big">
              <span data-testid="joined-count">{players.length}</span>
              <small>คน</small>
            </div>
            <div className="lab">เข้าห้องแล้ว (คนเข้าสายเข้าได้ตลอด)</div>
          </div>
        </div>
      ) : null}

      {exam ? (
        <>
          <div className="nums">
            <div>
              <div className="big">
                {rem.done}
                <small>จาก {rem.total}</small>
              </div>
              <div className="lab">ส่งข้อสอบแล้ว</div>
            </div>
            <div className="warnbox">
              <div className="big">
                <span data-testid="remaining-n">{rem.remaining}</span>
                <small>คน</small>
              </div>
              <div className="lab">ยังไม่ส่ง (หมดเวลาแล้วระบบส่งให้เอง)</div>
            </div>
          </div>
          <div className="pb" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="ส่งข้อสอบแล้ว">
            <i style={{ width: `${pct}%` }}></i>
          </div>
        </>
      ) : null}

      {mission !== null && !missionClosed ? (
        <>
          <div className="nums">
            <div>
              <div className="big">
                {rem.done}
                <small>จาก {rem.total}</small>
              </div>
              <div className="lab">{closing ? "ส่งผลแล้ว" : "ส่งผลด่านนี้แล้ว"}</div>
            </div>
            <div className="warnbox">
              <div className="big">
                <span data-testid="remaining-n">{rem.remaining}</span>
                <small>คน</small>
              </div>
              <div className="lab">{closing ? "ยังทำอยู่ จะบันทึกเป็น ไม่เสร็จ" : "ยังไม่เสร็จ ก่อนกดปิดด่าน ดูตรงนี้"}</div>
            </div>
          </div>
          {closing ? null : (
            <div className="pb" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="ส่งผลด่านนี้แล้ว">
              <i style={{ width: `${pct}%` }}></i>
            </div>
          )}
        </>
      ) : null}

      {closedStats ? (
        <div className="nums">
          <div>
            <div className="big">
              {closedStats.submitted}
              <small>คน</small>
            </div>
            <div className="lab">ส่งผลแล้ว</div>
          </div>
          <div>
            <div className="big">
              {closedStats.incomplete}
              <small>คน</small>
            </div>
            <div className="lab">ไม่เสร็จ</div>
          </div>
          {closedStats.blank > 0 ? (
            <div>
              <div className="big">
                {closedStats.blank}
                <small>คน</small>
              </div>
              <div className="lab">เข้าห้องหลังด่านนี้เริ่ม (ไม่ได้ทำด่านนี้)</div>
            </div>
          ) : null}
        </div>
      ) : null}

      {stats ? (
        <div className="nums">
          <div>
            <div className="big">
              {stats.postSubmitted}
              <small>จาก {stats.total}</small>
            </div>
            <div className="lab">ส่งสอบหลังเรียน</div>
          </div>
          <div>
            <div className="big">
              {stats.completedAllMissions}
              <small>คน</small>
            </div>
            <div className="lab">ทำครบ 4 ด่าน</div>
          </div>
        </div>
      ) : null}

      {action.kind === "counting" ? (
        <button className="btn cta" type="button" disabled data-testid="cta">
          {action.label}
        </button>
      ) : null}
      {action.kind === "open" ? (
        <button className="btn primary cta" type="button" disabled={disabledAll} onClick={() => void openNext()} data-testid="cta">
          {action.label}
        </button>
      ) : null}
      {action.kind === "close-mission" ? (
        <button className="btn primary cta" type="button" disabled={disabledAll} onClick={() => setShowClose(true)} data-testid="cta">
          {action.label}
        </button>
      ) : null}
      {action.kind === "finished" ? (
        <button className="btn primary cta" type="button" disabled={disabledAll} onClick={() => void togglePodium("overall")} data-testid="cta">
          {podiumActive("overall") ? "กลับไปจอปกติบนโปรเจกเตอร์ (กำลังแสดงแท่นรางวัลรวม)" : "แสดงแท่นรางวัลอันดับรวม 4 ด่าน บนจอโปรเจกเตอร์"}
        </button>
      ) : null}

      {mission !== null && missionClosed ? (
        <div className="cta2">
          <button className="btn" type="button" style={{ flex: 1 }} disabled={disabledAll} onClick={() => void togglePodium(mission)} data-testid="podium-btn">
            <TIcon name="flag" />
            {podiumActive(mission) ? "กลับไปจอปกติบนโปรเจกเตอร์ (กำลังแสดงแท่นรางวัล)" : `แสดงแท่นรางวัลด่าน ${mission} บนจอโปรเจกเตอร์`}
          </button>
        </div>
      ) : null}
      {finished && roomId ? (
        <div className="cta2">
          <Link className="btn" href={resultsHref(roomId)} style={{ flex: 1 }}>
            <TIcon name="search" />
            ดูผลวิจัย
          </Link>
          <button className="btn" type="button" style={{ flex: 1 }} disabled={disabledAll} onClick={() => void exportExcel()}>
            <TIcon name="download" />
            Export Excel
          </button>
        </div>
      ) : null}

      {action.kind === "open" || action.kind === "close-mission" ? <p className="hint2">{action.hint}</p> : null}
      {errorLine}
    </section>
  );

  // ───────── หน้าจอ ─────────
  const unlockedAlready = unlockN !== null && chips.find((c) => c.n === unlockN)?.unlocked === true;

  return (
    <div className="pg-control" data-state={room.closing ? "closing" : room.phase} data-room={room.id}>
      <div className="tv" inert={dialogOpen}>
        {renderTopbar(true)}
        {connLost ? (
          <div className="offl" role="alert" data-testid="offline-banner">
            <TIcon name="wifiOff" size={22} />
            ขาดการเชื่อมต่อ เครื่องของครูกำลังต่อใหม่เอง ปุ่มควบคุมใช้ไม่ได้ชั่วคราว ตัวเลขอาจไม่เป็นปัจจุบัน
          </div>
        ) : null}
        <div className="ctl">
          <ol className="strip" aria-label="ลำดับของคาบ">
            {steps.map((s, i) => (
              <li key={s.label} className={`sc ${s.status === "done" ? "past" : s.status === "upcoming" ? "next" : "now"}`} aria-current={s.status === "active" || s.status === "closing" ? "step" : undefined}>
                <span className="ix">{s.status === "done" ? <TIcon name="check" size={16} sw={3} /> : i + 1}</span>
                <span className="nm">
                  <b>{s.label}</b>
                  <span className={`pill ${s.pillClass}`}>{s.pill}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="main2">
            <div className="col2">
              {nowCard}
              <section className="tcard room" aria-label="ห้องเกม">
                <div className="qrs">
                  <QrCode text={qrText} size={84} />
                </div>
                <div>
                  <div className="muted" style={{ fontSize: 14 }}>
                    PIN ห้องเกม {room.classroom} (คนเข้าสายใช้ได้)
                  </div>
                  <div className="pin" data-testid="pin">
                    {formatPin(room.pin)}
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <button className="btn sm" type="button" disabled={disabledAll} onClick={() => void exportExcel()}>
                    <TIcon name="download" />
                    Export Excel
                  </button>
                  <button className="btn danger sm" type="button" disabled={disabledAll} onClick={() => setShowDelete(true)} data-testid="delete-open">
                    <TIcon name="trash" />
                    ลบห้องเกม
                  </button>
                </div>
              </section>
            </div>
            <section className="tcard roster" aria-label="เลขที่ในห้อง">
              <div className="hd">
                <h2 style={{ margin: 0 }}>เลขที่ในห้อง ({players.length} คน)</h2>
                {notice ? (
                  <span className="pill ok" role="status">
                    {notice}
                  </span>
                ) : (
                  <span className="muted" style={{ fontSize: 14 }}>
                    กดเลขที่เพื่อปลดล็อกเมื่อเพื่อนเปลี่ยนเครื่อง
                  </span>
                )}
              </div>
              <div className="leg">
                <span>
                  <span className="sw" style={{ background: "var(--ok-bg)", borderColor: "var(--ok-rule)" }}>
                    <TIcon name="check" size={13} sw={3} />
                  </span>
                  เสร็จ
                </span>
                <span>
                  <span className="sw"></span>ยังทำอยู่
                </span>
                {anySkip ? (
                  <span>
                    <span className="sw" style={{ background: "var(--warn-bg)", borderColor: "var(--warn-rule)", color: "var(--warn)" }}>
                      <TIcon name="flag" size={13} sw={2.4} />
                    </span>
                    ไม่เสร็จ
                  </span>
                ) : null}
                {anyBlank ? (
                  <span>
                    <span className="sw" style={{ background: "var(--paper-2)" }}></span>เข้าห้องหลังด่านเริ่ม
                  </span>
                ) : null}
                {anyUnlocked ? (
                  <span>
                    <span className="sw" style={{ boxShadow: "inset 0 0 0 2px var(--accent)", color: "var(--accent)" }}>
                      <TIcon name="unlock" size={13} />
                    </span>
                    ปลดล็อกแล้ว (รอเครื่องใหม่)
                  </span>
                ) : null}
              </div>
              {players.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  ยังไม่มีผู้เล่นเข้าห้อง ให้นักเรียนสแกน QR หรือพิมพ์ PIN แล้วกรอกเลขที่
                </p>
              ) : (
                <div className="nchips" data-testid="chips">
                  {chips.map((c) => {
                    const status = [CHIP_TEXT[c.kind], c.unlocked ? "ปลดล็อกแล้ว" : ""].filter(Boolean).join(" ");
                    return (
                      <button
                        key={c.n}
                        type="button"
                        className={`nchip ${c.kind === "work" ? "" : c.kind}${c.unlocked ? " unl" : ""}`}
                        aria-label={status ? `เลขที่ ${c.n} ${status}` : `เลขที่ ${c.n}`}
                        title={status ? `เลขที่ ${c.n} ${status}` : `เลขที่ ${c.n}`}
                        data-n={c.n}
                        disabled={disabledAll}
                        onClick={() => setUnlockN(c.n)}
                      >
                        <b>{c.n}</b>
                        {c.kind === "done" ? (
                          <i>
                            <TIcon name="check" size={14} sw={3} />
                          </i>
                        ) : null}
                        {c.kind === "skip" ? (
                          <i>
                            <TIcon name="flag" size={14} sw={2.4} />
                          </i>
                        ) : null}
                        {c.unlocked ? (
                          <i>
                            <TIcon name="unlock" size={13} />
                          </i>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {showCloseOpen && mission !== null ? (
        <Dialog labelledBy="dc-t" describedBy="dc-d" role="alertdialog" onClose={() => setShowClose(false)}>
          <h2 id="dc-t">ปิดด่าน {mission} ตอนนี้ใช่ไหม</h2>
          <div className="warnbox">
            <TIcon name="users" size={30} sw={2.2} />
            <b data-testid="confirm-remaining">{rem.remaining}</b>
            <span>
              คนยังไม่เสร็จ
              <br />
              {rem.remaining > 0 ? "เลขที่ที่ยังทำอยู่ (ดูเฉพาะครู)" : "ทุกคนที่เข้าห้องทันด่านนี้ส่งผลแล้ว"}
            </span>
          </div>
          {rem.remainingNumbers.length > 0 ? (
            <div className="mini" aria-label="เลขที่ที่ยังทำอยู่" data-testid="confirm-numbers">
              {numberPreview(rem.remainingNumbers).shown.map((n) => (
                <span key={n}>{n}</span>
              ))}
              {numberPreview(rem.remainingNumbers).more > 0 ? <span style={{ minWidth: 46 }}>+{numberPreview(rem.remainingNumbers).more}</span> : null}
            </div>
          ) : null}
          <ul className="list" id="dc-d">
            <li>เริ่มนับถอยหลัง 30 วินาที ผู้เล่นเห็นเวลาบนมือถือและจอโปรเจกเตอร์</li>
            <li>
              ครั้งที่ยังไม่ได้ผลเมื่อหมดเวลา บันทึกเป็น <b>ไม่เสร็จ</b>
            </li>
            <li>เฉลยวิธีคิดด่าน {mission} เปิดบนมือถือ</li>
          </ul>
          {errorLine}
          <div className="acts">
            <button className="btn" type="button" onClick={() => setShowClose(false)} data-autofocus>
              รอก่อน
            </button>
            <button className="btn primary" type="button" disabled={disabledAll} onClick={() => void confirmClose()} data-testid="close-confirm">
              ปิดด่าน {mission} (เริ่มนับถอยหลัง)
            </button>
          </div>
        </Dialog>
      ) : null}

      {unlockN !== null ? (
        <Dialog labelledBy="du-t" onClose={() => setUnlockN(null)}>
          <h2 id="du-t">ปลดล็อกเลขที่ {unlockN}</h2>
          <p style={{ margin: 0 }}>ใช้เมื่อเจ้าของเลขที่ {unlockN} เปลี่ยนเครื่อง หลังปลดล็อก เครื่องใหม่เข้าห้องด้วยเลขที่ {unlockN} ได้</p>
          {unlockedAlready ? (
            <p className="hint2" style={{ margin: 0 }}>
              เลขที่นี้ปลดล็อกอยู่แล้ว กำลังรอเครื่องใหม่เข้าห้อง
            </p>
          ) : null}
          <ul className="list">
            <li>คะแนนและผลเดิมของเลขที่ {unlockN} ยังอยู่ครบ</li>
            <li>เครื่องเดิมที่ใช้เลขที่ {unlockN} อยู่จะหลุดจากห้อง</li>
            <li>ไม่ต้องรอ ทำได้ระหว่างด่านกำลังเล่น</li>
          </ul>
          {errorLine}
          <div className="acts">
            <button className="btn" type="button" onClick={() => setUnlockN(null)} data-autofocus>
              ยกเลิก
            </button>
            <button className="btn primary" type="button" disabled={disabledAll} onClick={() => void confirmUnlock()} data-testid="unlock-confirm">
              <TIcon name="unlock" />
              ปลดล็อกเลขที่ {unlockN}
            </button>
          </div>
        </Dialog>
      ) : null}

      {showDelete ? (
        <DeleteRoomDialog
          classroom={room.classroom}
          playerCount={players.length}
          onCancel={() => setShowDelete(false)}
          onExport={async () => {
            if (!roomId) return;
            const s = await ops.getSnapshot(roomId);
            if (!s) throw new Error("ไม่พบข้อมูลห้องเกมนี้แล้ว");
            downloadSnapshotXlsx(s);
          }}
          onConfirm={async () => {
            if (!roomId) return;
            try {
              await ops.deleteRoom(roomId);
            } catch (e) {
              if (e instanceof TeacherUnauthorizedError) {
                toLogin();
                return;
              }
              throw e;
            }
            router.replace("/teacher");
          }}
        />
      ) : null}
    </div>
  );
}
