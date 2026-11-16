"use client";
/**
 * บริบทของผู้เล่นที่เข้าห้องแล้ว — ทุกหน้าจอหลังเข้าห้องอ่านจาก useStudent() (ไม่เรียก localStorage/Supabase ตรง ๆ)
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { GameStore, PlayerSession, RoomState, Standings, StoredAttempt } from "@/store";
import { clearSession } from "@/store";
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
  /** ครั้งที่ทำทั้งหมดของผู้เล่นคนนี้ (รวมที่ยังไม่จบ) อัปเดตทันทีที่ saveAttempt */
  attempts: StoredAttempt[];
  /** บันทึกทุกการกระทำ: อัปเดตในหน้าจอทันที แล้วเขียนลงที่เก็บ */
  saveAttempt: (a: StoredAttempt) => Promise<void>;
  reloadAttempts: () => Promise<void>;
  /** อันดับของผู้เล่นคนนี้ (null = ยังไม่โหลด) โหลดซ้ำอัตโนมัติเมื่อครั้งที่ทำเปลี่ยนหรือห้องเปลี่ยนขั้น */
  standings: Standings | null;
  reloadStandings: () => Promise<void>;
  /** ออกจากห้องบนเครื่องนี้ (ลบเซสชันในเครื่อง ไม่ลบข้อมูลในห้อง) */
  leave: () => void;
}

const Ctx = createContext<StudentCtx | null>(null);

export function useStudent(): StudentCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStudent() ต้องอยู่ใน <StudentProvider>");
  return v;
}

export function StudentProvider({ store, session, room, onLeave, children }: { store: GameStore; session: PlayerSession; room: RoomState; onLeave: () => void; children: ReactNode }) {
  const net = useNetStatus();
  const online = net.online;
  const [attempts, setAttempts] = useState<StoredAttempt[]>([]);
  const [standings, setStandings] = useState<Standings | null>(null);
  const offsetRef = useRef(0);

  useEffect(() => {
    offsetRef.current = room.serverNowMs - Date.now();
  }, [room.serverNowMs]);

  const reloadAttempts = useCallback(async () => {
    setAttempts(await store.listMyAttempts(session));
  }, [store, session]);

  const reloadStandings = useCallback(async () => {
    setStandings(await store.getStandings(session));
  }, [store, session]);

  // โหลดครั้งแรก และโหลดใหม่เมื่อห้องเปลี่ยน (ครูปิดด่านทำให้ครั้งที่ค้างเป็น "ไม่เสร็จ")
  const roomSig = `${room.phase}|${room.closedMissions.join(",")}|${room.closing ? room.closing.mission : "-"}`;
  useEffect(() => {
    let alive = true;
    void (async () => {
      const a = await store.listMyAttempts(session);
      const st = await store.getStandings(session);
      if (alive) {
        setAttempts(a);
        setStandings(st);
      }
    })();
    return () => {
      alive = false;
    };
  }, [store, session, roomSig]);

  const saveAttempt = useCallback(
    async (a: StoredAttempt) => {
      setAttempts((prev) => {
        const rest = prev.filter((x) => x.id !== a.id);
        return [...rest, a].sort((x, y) => x.mission - y.mission || x.attemptNo - y.attemptNo);
      });
      await store.saveAttempt(session, a);
      setStandings(await store.getStandings(session));
    },
    [store, session],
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
      leave: () => {
        clearSession();
        onLeave();
      },
    }),
    [store, session, room, online, net, attempts, saveAttempt, reloadAttempts, standings, reloadStandings, onLeave],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
