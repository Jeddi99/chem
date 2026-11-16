"use client";
/**
 * หน้าจอฝั่งนักเรียน (ราก) — เลือกหน้าจากสถานะห้องเกม (ขั้นที่ครูเปิด) + ข้อมูลของผู้เล่น
 * ไม่รู้ว่า GameStore ข้างหลังเป็น mock หรือ Supabase (เรียกผ่าน getStore())
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { MissionId } from "@/core";
import { clearSession, getDeviceToken, getFlag, getStore, loadSession, missionOfPhase, saveSession, setFlag } from "@/store";
import type { PlayerSession, RoomState } from "@/store";
import { StudentProvider, useStudent } from "./context";
import { useOnline } from "./hooks";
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
      <NetBar />
      <Router />
    </StudentProvider>
  );
}

/** แถบเน็ตหลุด (R-12) แสดงทุกหน้าหลังเข้าห้อง: บอกว่าต่อใหม่เองและข้อมูลยังอยู่ */
function NetBar() {
  const online = useOnline();
  const { session } = useStudent();
  if (online) return null;
  return (
    <div className="net off" role="alert" data-testid="net-off" style={{ position: "absolute", left: 8, right: 8, top: 8, zIndex: 60 }}>
      <Icon name="wifiOff" size={22} />
      <div>
        <b>เน็ตหลุด กำลังต่อใหม่</b>
        <span>เลขที่ {session.studentNumber} ยังจองไว้ให้เครื่องนี้ สิ่งที่ทำไว้ยังอยู่ในเครื่อง ไม่ต้องกรอกใหม่</span>
      </div>
    </div>
  );
}

type View = { kind: "main" } | { kind: "answers"; mission: MissionId };

function Router() {
  const { room, session, attempts } = useStudent();
  const [view, setView] = useState<View>({ kind: "main" });
  const [lateAck, setLateAck] = useState<boolean>(() => getFlag(`late:${session.roomId}:${session.studentNumber}`) === "1");
  // ระหว่างนับถอยหลังปิดด่าน ผู้เล่นเลือก "กลับไปทำต่อ" ได้ (ค่านี้หมดอายุเมื่อด่านเปลี่ยน/ปิด)
  const [backToLab, setBackToLab] = useState<number | null>(null);
  const prevPhase = useRef(room.phase);
  useEffect(() => {
    if (prevPhase.current !== room.phase) {
      prevPhase.current = room.phase;
      setView({ kind: "main" });
      setBackToLab(null);
    }
  }, [room.phase]);

  const mission = missionOfPhase(room.phase);
  const joinedInMission = missionOfPhase(session.joinedPhase) !== null;

  if (view.kind === "answers") {
    return <AnswersScreen initialMission={view.mission} onBack={() => setView({ kind: "main" })} />;
  }
  const openAnswers = (m: MissionId) => setView({ kind: "answers", mission: m });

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

  const closed = room.closedMissions.includes(mission);
  const closing = room.closing && room.closing.mission === mission ? room.closing : null;
  if (closed || (closing && backToLab !== mission)) {
    return <BetweenScreen mission={mission} onOpenAnswers={openAnswers} onBackToLab={() => setBackToLab(mission)} />;
  }
  return mission === 1 ? <Mission1Screen closing={closing} /> : <LabMissionScreen mission={mission} closing={closing} />;
}
