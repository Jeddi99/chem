"use client";
/**
 * หน้าจอฝั่งนักเรียน (ราก) — เลือกหน้าจากสถานะห้องเกม (ขั้นที่ครูเปิด) + ข้อมูลของผู้เล่น
 * ไม่รู้ว่า GameStore ข้างหลังเป็น mock หรือ Supabase (เรียกผ่าน getStore())
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { MissionId } from "@/core";
import { clearSession, getDeviceToken, getFlag, getStore, loadSession, missionOfPhase, saveSession, setFlag } from "@/store";
import type { PlayerSession, RoomState } from "@/store";
import { ClosingFrame } from "./ClosingFrame";
import { activeClosing } from "./closing-logic";
import { StudentProvider, useStudent } from "./context";
import { urlWithoutPin } from "./join-logic";
import { NetBanner } from "./ui";
import { Icon } from "@/ui/icons";
import { AnswersScreen } from "./screens/AnswersScreen";
import { BetweenScreen } from "./screens/BetweenScreen";
import { ExamScreen } from "./screens/ExamScreen";
import { FinishScreen } from "./screens/FinishScreen";
import { JoinFlow } from "./screens/JoinFlow";
import { LabMissionScreen } from "./screens/LabMissionScreen";
import { Mission1Screen } from "./screens/Mission1Screen";
import { LateJoinScreen, WaitingScreen } from "./screens/WaitingScreen";

type Boot = { kind: "loading" } | { kind: "join"; pin: string | null; deviceToken: string } | { kind: "play"; session: PlayerSession };

export function StudentApp() {
  const store = getStore();
  const [boot, setBoot] = useState<Boot>({ kind: "loading" });

  useEffect(() => {
    let alive = true;
    void (async () => {
      const deviceToken = getDeviceToken();
      const qs = new URLSearchParams(window.location.search);
      const qPin = qs.get("pin");
      const pin = qPin && /^\d{6}$/.test(qPin.replace(/\s/g, "")) ? qPin.replace(/\s/g, "") : null;
      const saved = loadSession();
      if (saved) {
        const v = await store.validateSession(saved);
        if (!alive) return;
        if (v === "ok") {
          setBoot({ kind: "play", session: saved });
          return;
        }
        clearSession();
      }
      if (alive) setBoot({ kind: "join", pin, deviceToken });
    })();
    return () => {
      alive = false;
    };
  }, [store]);

  const onJoined = useCallback((s: PlayerSession) => {
    saveSession(s);
    setBoot({ kind: "play", session: s });
  }, []);

  const onLeave = useCallback(() => {
    // ออกจากห้อง (หน้าจบเกม/ห้องถูกลบ/ครูปลดล็อก): ?pin= ในลิงก์ QR ไม่เติมกลับมาเองเมื่อรีเฟรช (ส่วนอื่นของที่อยู่ เช่น ?device= คงเดิม)
    const clean = urlWithoutPin(window.location.href);
    if (clean !== window.location.href) window.history.replaceState(null, "", clean);
    setBoot({ kind: "join", pin: null, deviceToken: getDeviceToken() });
  }, []);

  return (
    <div className="viewer">
      <main className="phone" id="phone">
        {boot.kind === "loading" ? (
          <section className="screen" data-active aria-busy="true" aria-label="กำลังเปิด">
            <div className="col" style={{ alignItems: "center", justifyContent: "center", flex: 1 }}>
              <Icon name="flask" size={36} />
              <p className="sub">กำลังเปิด ChemCraft Lab</p>
            </div>
          </section>
        ) : null}
        {boot.kind === "join" ? <JoinFlow store={store} deviceToken={boot.deviceToken} initialPin={boot.pin} onJoined={onJoined} /> : null}
        {boot.kind === "play" ? <Play session={boot.session} onLeave={onLeave} /> : null}
      </main>
    </div>
  );
}

function Play({ session, onLeave }: { session: PlayerSession; onLeave: () => void }) {
  const store = getStore();
  const [room, setRoom] = useState<RoomState | null | undefined>(undefined);

  useEffect(() => store.subscribeRoom(session.roomId, setRoom), [store, session.roomId]);

  // ห้องถูกลบ หรือครูปลดล็อกเลขที่ให้เครื่องอื่น → เครื่องนี้ออกจากห้อง
  useEffect(() => {
    if (room === null) {
      clearSession();
      onLeave();
    }
  }, [room, onLeave]);
  useEffect(() => {
    const id = window.setInterval(() => {
      void store.validateSession(session).then((v) => {
        if (v !== "ok") {
          clearSession();
          onLeave();
        }
      });
    }, 3000);
    return () => window.clearInterval(id);
  }, [store, session, onLeave]);

  if (!room) {
    return (
      <section className="screen" data-active aria-busy="true" aria-label="กำลังเข้าห้อง">
        <div className="col" style={{ alignItems: "center", justifyContent: "center", flex: 1 }}>
          <Icon name="flask" size={36} />
          <p className="sub">กำลังเข้าห้อง</p>
        </div>
      </section>
    );
  }
  return (
    <StudentProvider store={store} session={session} room={room} onLeave={onLeave}>
      <Router />
    </StudentProvider>
  );
}

/** แถบเน็ตหลุด/กลับเข้าห้องแล้ว (R-12) ลอยบนทุกหน้าหลังเข้าห้อง ยกเว้นหน้ารอครูที่แสดงแถบในหน้าเอง (ตามแบบ student/01-join 5-6) · อยู่ใต้แถบปิดด่านเมื่อมีแถบนั้น */
function NetBar() {
  const { net, session, room } = useStudent();
  if (room.phase === "lobby") return null;
  return <NetBanner net={net} studentNumber={session.studentNumber} classroom={session.classroom} inGame style={{ position: "absolute", left: 8, right: 8, top: 8, zIndex: 60 }} />;
}

type View = { kind: "main" } | { kind: "answers"; mission: MissionId };

function Router() {
  const { room, session, attempts } = useStudent();
  const [view, setView] = useState<View>({ kind: "main" });
  const [lateAck, setLateAck] = useState<boolean>(() => getFlag(`late:${session.roomId}:${session.studentNumber}`) === "1");
  const prevPhase = useRef(room.phase);
  useEffect(() => {
    if (prevPhase.current !== room.phase) {
      prevPhase.current = room.phase;
      setView({ kind: "main" });
    }
  }, [room.phase]);

  const mission = missionOfPhase(room.phase);
  const joinedInMission = missionOfPhase(session.joinedPhase) !== null;
  const openAnswers = (m: MissionId) => setView({ kind: "answers", mission: m });

  const screen = (): ReactNode => {
    if (view.kind === "answers") return <AnswersScreen initialMission={view.mission} onBack={() => setView({ kind: "main" })} />;
    switch (room.phase) {
      case "lobby":
        return <WaitingScreen />;
      case "pretest":
        return <ExamScreen phase="pre" />;
      case "posttest":
        return <ExamScreen phase="post" />;
      case "closed":
        return <FinishScreen onOpenAnswers={openAnswers} />;
      default:
        break;
    }
    if (mission === null) return <WaitingScreen />;

    if (joinedInMission && !lateAck && !attempts.some((a) => a.mission === mission)) {
      return (
        <LateJoinScreen
          onStart={() => {
            setFlag(`late:${session.roomId}:${session.studentNumber}`, "1");
            setLateAck(true);
          }}
        />
      );
    }

    // ครูปิดด่านแล้ว = หน้าหลังปิดด่าน (ไม่เสร็จ/รอด่านถัดไป) · ระหว่างนับถอยหลังอยู่หน้าเดิมทุกกรณี มีแค่แถบด้านบน (ClosingFrame)
    if (room.closedMissions.includes(mission)) return <BetweenScreen mission={mission} onOpenAnswers={openAnswers} />;
    return mission === 1 ? <Mission1Screen /> : <LabMissionScreen mission={mission} />;
  };

  // โครงต้นไม้คงที่: แถบโผล่/หายไปโดยไม่ทำให้หน้าข้างล่างถูก mount ใหม่
  return (
    <ClosingFrame closing={activeClosing(room)}>
      <NetBar />
      {screen()}
    </ClosingFrame>
  );
}
