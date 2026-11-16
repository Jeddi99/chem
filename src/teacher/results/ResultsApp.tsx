"use client";
/**
 * หน้า /teacher/results?room=<roomId> — แดชบอร์ดวิจัยของครู (แบบ design/r2-full/teacher/03-dashboard.html, 1366×768)
 * - ต้องมีคุกกี้ครู (guard.ts — แทน useTeacherGuard ที่ติดบั๊ก GET/POST ของ /api/teacher/session) ไม่มี → ไปหน้า /teacher
 * - ข้อมูลจาก getTeacherOps().getSnapshot ผ่าน useRoomData (กริ่ง + polling 5 วินาที)
 * - ไม่มีชื่อนักเรียนที่ใด (เลขที่เท่านั้น); ตัวเลขทั้งหมดคำนวณใน ./model.ts จาก core
 */
import "./results.css";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/ui/icons";
import { TeacherUnauthorizedError, getTeacherOps, teacherLogout } from "@/store/teacher-client";
import type { TeacherSnapshot } from "@/store/types";
import { useRoomData } from "@/teacher/hooks";
import { useTeacherGate } from "./guard";
import { ErrorSummaryView, SCOPE_LABEL } from "./ErrorSummaryView";
import { ExportControl } from "./ExportControl";
import { ScoresTable } from "./ScoresTable";
import { RIcon } from "./icons";
import { SCOPES, buildIndividualTable, buildKpis, formatPin, hasAnyResult, summarizeDomains } from "./model";
import type { AttemptView, Scope, ViewMode } from "./model";

type Loaded = { snap: TeacherSnapshot | null };

function TopBar({ snap, roomId, onLogout }: { snap: TeacherSnapshot | null; roomId: string | null; onLogout: () => void }) {
  return (
    <header className="tbar">
      <div className="brand">
        <span className="mk">
          <Icon name="flask" size={20} />
        </span>
        ChemCraft Lab <span style={{ fontWeight: 400, color: "var(--muted)", fontSize: 14, marginLeft: 4 }}>หน้าครู</span>
      </div>
      {snap ? (
        <span className="room" data-testid="room-chip">
          ห้อง {snap.room.classroom} · PIN{" "}
          <b className="num" style={{ color: "var(--ink)" }}>
            {formatPin(snap.room.pin)}
          </b>
        </span>
      ) : null}
      {roomId ? (
        <nav className="tnav" aria-label="เมนูครู">
          <Link href={`/teacher/control?room=${encodeURIComponent(roomId)}`}>
            <Icon name="list" />
            แผงควบคุม
          </Link>
          <Link href={`/teacher/results?room=${encodeURIComponent(roomId)}`} aria-current="page">
            <RIcon name="search" />
            ผลวิจัย
          </Link>
        </nav>
      ) : null}
      <span className="sp" />
      {roomId ? (
        <a className="btn sm" href={`/projector?room=${encodeURIComponent(roomId)}`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}>
          <RIcon name="external" size={18} />
          เปิดจอโปรเจกเตอร์
        </a>
      ) : null}
      <button className="btn sm" type="button" onClick={onLogout}>
        <Icon name="close" size={18} />
        ออกจากระบบ
      </button>
    </header>
  );
}

function Seg<T extends string | number>({ label, items, value, onPick, view, testid }: { label: string; items: ReadonlyArray<{ id: T; text: string }>; value: T; onPick: (v: T) => void; view?: boolean; testid: string }) {
  return (
    <div className={`seg${view ? " view" : ""}`} role="group" aria-label={label} data-testid={testid}>
      {items.map((it) => (
        <button key={String(it.id)} type="button" aria-pressed={it.id === value} data-id={String(it.id)} onClick={() => onPick(it.id)}>
          {it.text}
        </button>
      ))}
    </div>
  );
}

function Empty({ title, text, action, onRetry }: { title: string; text: string; action?: { href: string; label: string }; onRetry?: () => void }) {
  return (
    <div className="empty" data-testid="empty">
      <div>
        <Icon name="flask" size={56} sw={1.6} />
        <h2>{title}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 16 }}>
          {text}
        </p>
        {action ? (
          <Link className="btn primary" href={action.href}>
            {action.label}
          </Link>
        ) : null}
        {onRetry ? (
          <button className="btn primary" type="button" onClick={onRetry}>
            ลองใหม่
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function ResultsApp() {
  const router = useRouter();
  const roomId = useSearchParams().get("room");
  const { gate, recheck } = useTeacherGate();
  const authed = gate.status === "authed";

  useEffect(() => {
    if (gate.status === "locked") router.replace("/teacher");
  }, [gate.status, router]);

  const loader = useCallback(
    async (id: string): Promise<Loaded> => {
      try {
        return { snap: await getTeacherOps().getSnapshot(id) };
      } catch (e) {
        if (e instanceof TeacherUnauthorizedError) recheck();
        throw e;
      }
    },
    [recheck],
  );
  const { data, error, reload } = useRoomData<Loaded>(authed ? roomId : null, loader, 5000);
  const snap = data?.snap ?? null;

  const [mode, setMode] = useState<ViewMode>("errors");
  const [scope, setScope] = useState<Scope>("all");
  const [attemptView, setAttemptView] = useState<AttemptView>("first");

  const attempts = snap?.attempts;
  const summary = useMemo(() => (attempts ? summarizeDomains(attempts, scope) : null), [attempts, scope]);
  const kpis = useMemo(() => (snap ? buildKpis(snap) : null), [snap]);
  const table = useMemo(() => (snap && mode === "scores" ? buildIndividualTable(snap, attemptView) : null), [snap, mode, attemptView]);

  const logout = useCallback(async () => {
    await teacherLogout();
    router.replace("/teacher");
  }, [router]);

  let body: React.ReactNode;
  if (!roomId) {
    body = <Empty title="ไม่ได้ระบุห้องเกม" text="เปิดหน้าผลวิจัยจากรายการห้องเกมในหน้าครู" action={{ href: "/teacher", label: "ไปหน้าครู" }} />;
  } else if (!authed) {
    body = (
      <div className="loading" role="status">
        {gate.status === "locked" ? "ต้องใส่รหัสครูก่อน กำลังพาไปหน้าครู…" : "กำลังตรวจสิทธิ์ครู…"}
      </div>
    );
  } else if (!data) {
    body = error ? (
      <Empty title="โหลดผลวิจัยไม่สำเร็จ" text={error} onRetry={reload} />
    ) : (
      <div className="loading" role="status" data-testid="loading">
        กำลังโหลดผลวิจัย…
      </div>
    );
  } else if (!snap || !summary || !kpis) {
    body = <Empty title="ไม่พบห้องเกมนี้" text="ห้องอาจถูกลบแล้ว เลือกห้องเกมจากหน้าครู" action={{ href: "/teacher", label: "ไปหน้าครู" }} />;
  } else {
    const noResults = !hasAnyResult(snap.attempts);
    const noPlayers = snap.players.length === 0;
    body = (
      <div className="dash">
        <div className="tools">
          <Seg
            testid="seg-view"
            label="มุมมอง"
            view
            value={mode}
            onPick={setMode}
            items={[
              { id: "errors", text: "สรุปข้อผิดพลาด" },
              { id: "scores", text: "คะแนนรายบุคคล" },
            ]}
          />
          {mode === "errors" ? (
            <Seg testid="seg-scope" label="เลือกด่าน" value={scope} onPick={setScope} items={SCOPES.map((s) => ({ id: s, text: SCOPE_LABEL(s) }))} />
          ) : (
            <Seg
              testid="seg-attempt"
              label="เลือกครั้งที่ทำ"
              value={attemptView}
              onPick={setAttemptView}
              items={[
                { id: "first", text: "ครั้งแรก" },
                { id: "best", text: "ครั้งดีสุด" },
              ]}
            />
          )}
          <span style={{ flex: 1 }} />
          <ExportControl snapshot={snap} />
        </div>
        {mode === "errors" ? (
          noResults ? (
            <Empty title="ยังไม่มีผลให้สรุป" text="ผลวิจัยจะขึ้นเมื่อมีผู้เล่นส่งผลด่านแรก ระหว่างนี้ไปที่แผงควบคุมเพื่อเปิดสอบก่อนเรียนหรือด่าน 1" action={{ href: `/teacher/control?room=${encodeURIComponent(roomId)}`, label: "ไปแผงควบคุม" }} />
          ) : (
            <ErrorSummaryView summary={summary} kpis={kpis} />
          )
        ) : noPlayers ? (
          <Empty title="ยังไม่มีผู้เล่นในห้อง" text="ตารางคะแนนรายบุคคลจะขึ้นเมื่อมีผู้เล่นเข้าห้อง" action={{ href: `/teacher/control?room=${encodeURIComponent(roomId)}`, label: "ไปแผงควบคุม" }} />
        ) : table ? (
          <ScoresTable rows={table} view={attemptView} />
        ) : null}
      </div>
    );
  }

  return (
    <div className="pg-results" data-testid="results-page" data-ready={snap ? "1" : "0"}>
      <div className="tv">
        <TopBar snap={snap} roomId={roomId} onLogout={() => void logout()} />
        {snap && error ? (
          <div className="offl" role="alert">
            <Icon name="wifiOff" size={20} />
            ขาดการเชื่อมต่อ กำลังต่อใหม่เอง ตัวเลขอาจไม่เป็นปัจจุบัน
            <button className="btn sm" type="button" onClick={reload}>
              ลองใหม่
            </button>
          </div>
        ) : null}
        {body}
      </div>
    </div>
  );
}
