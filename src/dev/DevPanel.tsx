"use client";
/**
 * หน้า /dev — จำลองการกระทำของครูและผู้เล่นอื่นในโหมด mock (ไม่ถูก build ใน production: ดู next.config.ts pageExtensions)
 * ไม่ใช่หน้าครูจริง (การ์ด Dev 3) และไม่ใช่ส่วนของแบบที่อนุมัติ
 */
import { useCallback, useEffect, useState } from "react";
import { getStore, ROOM_CAPACITY } from "@/store";
import type { RoomState } from "@/store";
import type { MissionId } from "@/core";
import { missionOfPhase } from "@/store";
import { mockSim } from "./bots";

const PHASE_TH: Record<string, string> = {
  lobby: "รอผู้เล่น",
  pretest: "สอบก่อนเรียน",
  "mission-1": "ด่าน 1",
  "mission-2": "ด่าน 2",
  "mission-3": "ด่าน 3",
  "mission-4": "ด่าน 4",
  posttest: "สอบหลังเรียน",
  closed: "จบเกม",
};

export function DevPanel() {
  const store = getStore();
  const [rooms, setRooms] = useState<RoomState[]>([]);
  const [msg, setMsg] = useState("");
  const [classroom, setClassroom] = useState("ม.4/2");
  const [num, setNum] = useState("14");
  const [botCount, setBotCount] = useState("12");
  const [now, setNow] = useState(0);

  const refresh = useCallback(async () => {
    setRooms(await store.teacher.listRooms());
    setNow(Date.now());
  }, [store]);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const list = await store.teacher.listRooms();
      if (alive) {
        setRooms(list);
        setNow(Date.now());
      }
    };
    void tick();
    const t = window.setInterval(() => void tick(), 700);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [store]);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      setMsg(`ทำแล้ว: ${label}`);
    } catch (e) {
      setMsg(`ผิดพลาด: ${label} — ${(e as Error).message}`);
    }
    await refresh();
  };

  const isMock = store.kind === "mock-local";
  return (
    <main style={{ padding: 16, maxWidth: 720, margin: "0 auto", fontFamily: "var(--font-body)" }}>
      <h1 style={{ fontSize: 20, margin: "0 0 4px" }}>/dev — จำลองครูและผู้เล่นอื่น (mock)</h1>
      <p style={{ margin: "0 0 12px", color: "var(--muted)" }}>
        ที่เก็บข้อมูล: {store.kind} {isMock ? "" : "— หน้านี้ใช้ได้เฉพาะโหมด mock"} · ผู้เล่นเครื่องอื่นเปิดแท็บใหม่ด้วย <code>/?device=b</code>
      </p>
      {!isMock ? null : (
        <>
          <section style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0" }}>
            <input aria-label="ชื่อห้องเรียน" value={classroom} onChange={(e) => setClassroom(e.target.value)} style={{ minHeight: 44, padding: "0 10px" }} />
            <button className="act primary" onClick={() => run("สร้างห้องเกม", () => store.teacher.createRoom(classroom))}>
              สร้างห้องเกม
            </button>
            <button className="act warn" onClick={() => run("ล้างข้อมูล mock ทั้งหมด", () => mockSim.resetAll())}>
              ล้างข้อมูลทั้งหมด
            </button>
          </section>
          <p aria-live="polite" role="status" data-testid="dev-msg" style={{ minHeight: 24 }}>
            {msg}
          </p>
          {rooms.length === 0 ? <p>ยังไม่มีห้องเกม</p> : null}
          {rooms.map((r) => {
            const m: MissionId | null = missionOfPhase(r.phase);
            const left = r.closing ? Math.max(0, Math.ceil((r.closing.endsAtMs - now) / 1000)) : null;
            return (
              <article key={r.id} data-testid={`room-${r.pin}`} style={{ border: "1px solid var(--rule)", borderRadius: 12, padding: 12, margin: "12px 0", background: "var(--card)" }}>
                <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>
                  ห้อง {r.classroom} · PIN <b data-testid="dev-pin">{r.pin}</b>
                </h2>
                <p style={{ margin: "0 0 8px" }}>
                  ขั้นปัจจุบัน: <b data-testid="dev-phase">{PHASE_TH[r.phase]}</b> · เข้าห้องแล้ว {r.joinedCount}/{ROOM_CAPACITY} คน · ด่านที่ปิดแล้ว: {r.closedMissions.length ? r.closedMissions.join(", ") : "-"}
                  {left !== null ? ` · นับถอยหลังปิดด่าน ${left} วินาที` : ""}
                </p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <a className="act" href={`/?pin=${r.pin}`} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
                    เปิดหน้านักเรียน (PIN ใส่ให้)
                  </a>
                  <button className="act primary" data-testid="dev-next" onClick={() => run("เปิดขั้นถัดไป", () => store.teacher.openNextPhase(r.id))}>
                    เปิดขั้นถัดไป
                  </button>
                  <button className="act" data-testid="dev-close" disabled={!m || !!r.closing || r.closedMissions.includes(m)} onClick={() => m && run(`ปิดด่าน ${m} (นับถอยหลัง 30 วินาที)`, () => store.teacher.startClosing(r.id, m))}>
                    ปิดด่าน (นับถอยหลัง 30 วิ)
                  </button>
                  <button className="act" data-testid="dev-close-now" disabled={!m || r.closedMissions.includes(m)} onClick={() => m && run(`ปิดด่าน ${m} ทันที`, () => store.teacher.closeNow(r.id, m))}>
                    ปิดด่านทันที (ข้ามนับถอยหลัง)
                  </button>
                </div>
                <h3 style={{ fontSize: 15, margin: "12px 0 4px" }}>เลขที่</h3>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <input aria-label="เลขที่" inputMode="numeric" value={num} onChange={(e) => setNum(e.target.value)} style={{ width: 80, minHeight: 44, padding: "0 10px" }} />
                  <button className="act" data-testid="dev-unlock" onClick={() => run(`ปลดล็อกเลขที่ ${num}`, () => store.teacher.unlockNumber(r.id, Number(num)))}>
                    ปลดล็อกเลขที่
                  </button>
                  <button className="act" data-testid="dev-take" onClick={() => run(`จองเลขที่ ${num} ด้วยเครื่องอื่น`, () => mockSim.takeNumberAsOtherDevice(r.id, Number(num)))}>
                    จองเลขที่นี้ด้วยเครื่องอื่น
                  </button>
                </div>
                <h3 style={{ fontSize: 15, margin: "12px 0 4px" }}>ผู้เล่นจำลอง (เลขที่ 21 ขึ้นไป)</h3>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <input aria-label="จำนวนผู้เล่นจำลอง" inputMode="numeric" value={botCount} onChange={(e) => setBotCount(e.target.value)} style={{ width: 80, minHeight: 44, padding: "0 10px" }} />
                  <button className="act" data-testid="dev-bots" onClick={() => run(`เพิ่มผู้เล่นจำลอง ${botCount} คน`, () => mockSim.addBots(r.id, Number(botCount)))}>
                    เพิ่มผู้เล่นจำลอง
                  </button>
                  <button className="act" data-testid="dev-bots-exam" onClick={() => run("ผู้เล่นจำลองส่งข้อสอบ", () => mockSim.botsSubmitExam(r.id, r.phase === "posttest" ? "post" : "pre"))}>
                    จำลองส่งข้อสอบ
                  </button>
                  {([1, 2, 3, 4] as MissionId[]).map((mm) => (
                    <button key={mm} className="act" data-testid={`dev-bots-m${mm}`} onClick={() => run(`ผู้เล่นจำลองส่งผลด่าน ${mm}`, () => mockSim.botsFinishMission(r.id, mm))}>
                      จำลองส่งผลด่าน {mm}
                    </button>
                  ))}
                </div>
                <div style={{ marginTop: 12 }}>
                  <button className="act warn" onClick={() => run("ลบห้องเกม", () => store.teacher.deleteRoom(r.id))}>
                    ลบห้องเกมนี้
                  </button>
                </div>
              </article>
            );
          })}
        </>
      )}
    </main>
  );
}
