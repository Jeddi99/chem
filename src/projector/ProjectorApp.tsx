"use client";
/**
 * จอโปรเจกเตอร์ (1920×1080) — หน้าเดียว 3 มุมมอง เลือกอัตโนมัติจาก ProjectorState (room.phase / room.closing / room.projector / podium)
 *  - ต้องมีคุกกี้ครู (useProjectorGuard — ดู guard.ts ว่าทำไมไม่ใช้ useTeacherGuard) ไม่มี = ให้ไปใส่รหัสที่ /teacher
 *  - ข้อมูลผ่าน getTeacherOps().getProjectorState(roomId) ทุก 3 วินาที + ทุกครั้งที่ห้องเปลี่ยน (useRoomData)
 *  - นาฬิกา: ปรับ offset เทียบ room.serverNowMs เพื่อนับถอยหลังปิดด่านและเริ่มแอนิเมชันแท่นรางวัล
 */
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import type { CSSProperties } from "react";
import { getTeacherOps, TeacherUnauthorizedError } from "@/store/teacher-client";
import type { ProjectorState } from "@/store/types";
import { useRoomData } from "@/teacher/hooks";
import { useProjectorGuard } from "./guard";
import { useNowMs, useOnline, useReducedMotion, useStageScale } from "./hooks";
import { LobbyScreen, MessageScreen, PodiumScreen, ProgressScreen } from "./screens";
import { buildPodium, chooseScreen, estimateOffsetMs, isStale } from "./logic";

const POLL_MS = 3000;
/** ไม่ได้ข้อมูลใหม่เกินนี้ (ประมาณ 4 รอบโพล) = ขึ้นแถบ "ขาดการเชื่อมต่อ" */
const STALE_MS = 12000;

interface Loaded {
  unauthorized: boolean;
  state: ProjectorState | null;
  /** เวลาเซิร์ฟเวอร์ − เวลาเครื่อง ณ ตอนได้ข้อมูลนี้ */
  offsetMs: number;
  receivedAtMs: number;
}

async function loadProjector(roomId: string): Promise<Loaded> {
  const t0 = Date.now();
  try {
    const state = await getTeacherOps().getProjectorState(roomId);
    const t1 = Date.now();
    return { unauthorized: false, state, offsetMs: state ? estimateOffsetMs(state.room.serverNowMs, t0, t1) : 0, receivedAtMs: t1 };
  } catch (e) {
    if (e instanceof TeacherUnauthorizedError) return { unauthorized: true, state: null, offsetMs: 0, receivedAtMs: Date.now() };
    throw e;
  }
}

export function ProjectorApp() {
  const roomId = useSearchParams().get("room");
  const { guard, recheck } = useProjectorGuard();
  const authed = guard === "authed";
  const { data, error } = useRoomData<Loaded>(authed && roomId ? roomId : null, loadProjector, POLL_MS);
  const closing = data?.state?.room.closing != null;
  const nowMs = useNowMs(closing ? 250 : 1000);
  const online = useOnline();
  const reduced = useReducedMotion();
  const k = useStageScale();

  // คุกกี้หมดอายุกลางคาบ → ตรวจสิทธิ์ใหม่ (จะกลับเป็น locked)
  const unauthorized = data?.unauthorized === true;
  useEffect(() => {
    if (unauthorized) recheck();
  }, [unauthorized, recheck]);

  const offline = error !== null || !online || isStale(nowMs, data?.receivedAtMs ?? null, STALE_MS);
  const state = data?.state ?? null;

  let content: React.ReactNode;
  if (guard === "checking") {
    content = <MessageScreen title="กำลังตรวจสิทธิ์ครู" />;
  } else if (guard === "offline") {
    content = <MessageScreen title="ยังเชื่อมต่อเซิร์ฟเวอร์ไม่ได้" offline />;
  } else if (guard === "locked" || unauthorized) {
    content = <MessageScreen title="ต้องใส่รหัสครูก่อน" body="จอนี้เปิดได้เมื่อครูเข้าสู่ระบบบนเครื่องนี้แล้ว ใส่รหัสที่หน้าครู แล้วกลับมาที่แท็บนี้ จอจะเปิดเอง" href="/teacher" linkText="ไปที่หน้าครู /teacher" />;
  } else if (!roomId) {
    content = <MessageScreen title="ยังไม่ได้เลือกห้อง" body="เปิดจอนี้จากหน้าควบคุมของครู (ลิงก์ต้องมี ?room=รหัสห้อง)" href="/teacher" linkText="ไปที่หน้าครู /teacher" />;
  } else if (!data) {
    content = <MessageScreen title={error ? "ยังเชื่อมต่อเซิร์ฟเวอร์ไม่ได้" : "กำลังโหลดข้อมูลห้อง"} offline={error !== null} />;
  } else if (!state) {
    content = <MessageScreen title="ไม่พบห้องเกมนี้" body="ห้องอาจถูกลบไปแล้ว" href="/teacher" linkText="ไปที่หน้าครู /teacher" offline={offline} />;
  } else {
    const screen = chooseScreen(state);
    const podium = screen === "podium" ? buildPodium(state) : null;
    if (screen === "podium" && podium) {
      content = <PodiumScreen key={`${String(podium.scope)}-${podium.startedAtMs ?? 0}`} state={state} model={podium} offline={offline} offsetMs={data.offsetMs} reduced={reduced} />;
    } else if (screen === "lobby") {
      content = <LobbyScreen state={state} offline={offline} />;
    } else {
      content = <ProgressScreen state={state} offline={offline} nowMs={nowMs} offsetMs={data.offsetMs} reduced={reduced} />;
    }
  }

  return (
    <div className="pg-projector" data-testid="projector-root">
      <div className="stage" style={{ "--k": k } as CSSProperties}>
        {content}
      </div>
    </div>
  );
}
