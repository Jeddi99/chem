"use client";
/**
 * บริบทของผู้เล่นที่เข้าห้องแล้ว — ทุกหน้าจอหลังเข้าห้องอ่านจาก useStudent() (ไม่เรียก localStorage/Supabase ตรง ๆ)
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { hintLevelsForAttempt } from "@/core";
import type { HintOpenRecord } from "@/core";
import type { GameStore, PlayerSession, RoomState, Standings, StoredAttempt } from "@/store";
import { clearSession } from "@/store";
import { isAwaitingScore } from "./attempts";
import { useNetStatus } from "./hooks";
import type { NetStatus } from "./hooks";

export interface StudentCtx {
  store: GameStore;
  session: PlayerSession;
  room: RoomState;
  /** เบราว์เซอร์รายงานว่ามีเน็ต (false = แสดงแถบ "เน็ตหลุด กำลังต่อใหม่" ข้อมูลยังอยู่ในเครื่อง) */
  online: boolean;
  /** สถานะเน็ตละเอียด (ลองต่อครั้งที่ N, กลับเข้าห้องแล้ว) ใช้กับแถบเน็ตหลุด/กลับเข้าเอง — ตัวเดียวต่อแอป */
  net: NetStatus;
  /** เวลาปัจจุบันปรับตามนาฬิกาฝั่งเก็บข้อมูล (ใช้กับนับถอยหลังปิดด่านและตัวนับเวลาข้อสอบ) */
  now: () => number;
  /** ครั้งที่ทำทั้งหมดของผู้เล่นคนนี้ (รวมที่ยังไม่จบ) อัปเดตทันทีที่ saveAttempt · hintLevels ติดตามคำใบ้ที่เปิดแล้ว (ครั้งที่ ≤ k) */
  attempts: StoredAttempt[];
  /** บันทึกทุกการกระทำ: อัปเดตในหน้าจอทันที แล้วเขียนลงที่เก็บ */
  saveAttempt: (a: StoredAttempt) => Promise<void>;
  reloadAttempts: () => Promise<void>;
  /** อันดับของผู้เล่นคนนี้ (null = ยังไม่โหลด) โหลดซ้ำอัตโนมัติเมื่อครั้งที่ทำเปลี่ยนหรือห้องเปลี่ยนขั้น */
  standings: Standings | null;
  reloadStandings: () => Promise<void>;
  /** การเปิดคำใบ้ของผู้เล่นคนนี้ทุกด่าน (ไม่มีข้อความคำใบ้) — ตัวเลขบนปุ่มคำใบ้ และระดับที่ติดให้หน้าผล */
  hintOpens: HintOpenRecord[];
  reloadHintOpens: () => Promise<void>;
  /** ออกจากห้องบนเครื่องนี้ (ลบเซสชันในเครื่อง ไม่ลบข้อมูลในห้อง) */
  leave: () => void;
}

const Ctx = createContext<StudentCtx | null>(null);

export function useStudent(): StudentCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStudent() ต้องอยู่ใน <StudentProvider>");
  return v;
}

/** ติด hintLevels ของครั้งที่ทำนั้นจากบันทึกการเปิดคำใบ้ (กติกาเดียวกับที่เก็บ/เซิร์ฟเวอร์: hintLevelsForAttempt) — ไม่มีการเปิดเลย = คืนครั้งที่ทำเดิม */
function withHintLevels(a: StoredAttempt, records: readonly HintOpenRecord[]): StoredAttempt {
  const levels = hintLevelsForAttempt(records, a);
  return Object.keys(levels).length === 0 ? a : { ...a, hintLevels: levels };
}

export function StudentProvider({ store, session, room, onLeave, children }: { store: GameStore; session: PlayerSession; room: RoomState; onLeave: () => void; children: ReactNode }) {
  const net = useNetStatus();
  const online = net.online;
  const [rawAttempts, setAttempts] = useState<StoredAttempt[]>([]);
  const [standings, setStandings] = useState<Standings | null>(null);
  const [hintOpens, setHintOpens] = useState<HintOpenRecord[]>([]);
  const offsetRef = useRef(0);
  const attempts = useMemo(() => rawAttempts.map((a) => withHintLevels(a, hintOpens)), [rawAttempts, hintOpens]);

  useEffect(() => {
    offsetRef.current = room.serverNowMs - Date.now();
  }, [room.serverNowMs]);

  const reloadAttempts = useCallback(async () => {
    setAttempts(await store.listMyAttempts(session));
  }, [store, session]);

  const reloadStandings = useCallback(async () => {
    setStandings(await store.getStandings(session));
  }, [store, session]);

  // อ่านคำใบ้ที่เปิดไว้ไม่สำเร็จ (เช่น เซิร์ฟเวอร์ยังไม่รองรับ) ต้องไม่ทำให้ครั้งที่ทำ/อันดับโหลดไม่ขึ้น — ถือว่ายังไม่มีการเปิด
  const reloadHintOpens = useCallback(async () => {
    setHintOpens(await store.listMyHintOpens(session).catch(() => []));
  }, [store, session]);

  // โหลดครั้งแรก และโหลดใหม่เมื่อห้องเปลี่ยน (ครูปิดด่านทำให้ครั้งที่ค้างเป็น "ไม่เสร็จ")
  const roomSig = `${room.phase}|${room.closedMissions.join(",")}|${room.closing ? room.closing.mission : "-"}`;
  useEffect(() => {
    let alive = true;
    void (async () => {
      const a = await store.listMyAttempts(session);
      const st = await store.getStandings(session);
      const h = await store.listMyHintOpens(session).catch(() => [] as HintOpenRecord[]);
      if (alive) {
        setAttempts(a);
        setStandings(st);
        setHintOpens(h);
      }
    })();
    return () => {
      alive = false;
    };
  }, [store, session, roomSig]);

  const saveAttempt = useCallback(
    async (a: StoredAttempt) => {
      const put = (x: StoredAttempt) =>
        setAttempts((prev) => {
          const rest = prev.filter((y) => y.id !== x.id);
          return [...rest, x].sort((p, q) => p.mission - q.mission || p.attemptNo - q.attemptNo);
        });
      // ครั้งที่ปิดรอให้คะแนน (completed + ยังไม่มีผล): เครื่องนี้ไม่มีเฉลยจึงให้คะแนนเองไม่ได้ — ไม่อัปเดตจอแบบ optimistic
      // (กันหน้าผลว่าง/หน้าสร้างครั้งใหม่ซ้ำ) รอครั้งที่ที่เก็บให้คะแนนแล้วค่อยแทนที่
      const awaiting = isAwaitingScore(a);
      if (!awaiting) put(a);
      const stored = await store.saveAttempt(session, a);
      if (isAwaitingScore(stored)) await reloadAttempts();
      else put(stored);
      setStandings(await store.getStandings(session));
    },
    [store, session, reloadAttempts],
  );

  const value = useMemo<StudentCtx>(
    () => ({
      store,
      session,
      room,
      online,
      net,
      now: () => Date.now() + offsetRef.current,
      attempts,
      saveAttempt,
      reloadAttempts,
      standings,
      reloadStandings,
      hintOpens,
      reloadHintOpens,
      leave: () => {
        clearSession();
        onLeave();
      },
    }),
    [store, session, room, online, net, attempts, saveAttempt, reloadAttempts, standings, reloadStandings, hintOpens, reloadHintOpens, onLeave],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
