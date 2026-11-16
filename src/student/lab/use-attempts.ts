"use client";
/**
 * ตัวช่วยร่วมของหน้าด่าน (1-4): หาครั้งที่ทำปัจจุบัน สร้างครั้งแรกเมื่อเข้าด่าน บันทึกทุกการกระทำ/สถานะหน้าจอทันที
 * (รีเฟรชแล้วทำต่อได้) ใช้ ref เก็บค่าล่าสุดเพื่อให้เรียกต่อเนื่องในเหตุการณ์เดียวกัน (select-vessel + เท) เห็นผลก่อนหน้า
 */
import { useCallback, useEffect, useRef } from "react";
import type { LabAction, MissionId } from "@/core";
import type { StoredAttempt } from "@/store";
import { useStudent } from "../context";
import { abandonAttempt, createAttempt, lastResult, nextAttemptNo, openAttempt, pendingRedo, recordActions, withCalc, withUi } from "../attempts";

export interface MissionAttempts {
  /** ครั้งที่กำลังทำ (ยังไม่ส่งผล) */
  open: StoredAttempt | null;
  /** ครั้งที่เกินขีดแล้วรอเททิ้งทำใหม่ */
  redo: StoredAttempt | null;
  /** ครั้งที่จบมีผลล่าสุด */
  result: StoredAttempt | null;
  /** ครั้งที่แสดงบนจอ (open > redo) */
  current: StoredAttempt | null;
  /** บันทึกครั้งที่ทำ (อัปเดตจอทันที + เขียนลงที่เก็บ) */
  commit: (a: StoredAttempt) => void;
  patchUi: (patch: Record<string, unknown>) => void;
  /** ค่าล่าสุดแบบ synchronous (ใช้ใน event handler) */
  latest: () => StoredAttempt | null;
  /** เริ่มครั้งใหม่ (ปิดครั้งที่ค้างเป็น "ไม่เสร็จ" ถ้ามี) */
  startNew: (init: { keepCalc?: boolean; ui?: Record<string, unknown>; actions?: LabAction[] }) => void;
  withCalc: typeof withCalc;
}

export function useMissionAttempts(mission: MissionId, firstUi: Record<string, unknown>): MissionAttempts {
  const { store, session, attempts, saveAttempt, reloadAttempts, now } = useStudent();
  const open = openAttempt(attempts, mission);
  const redo = pendingRedo(attempts, mission);
  const result = lastResult(attempts, mission);
  const current = open ?? redo;
  const cur = useRef<StoredAttempt | null>(null);
  useEffect(() => {
    cur.current = current;
  }, [current]);

  const firstUiRef = useRef(firstUi);
  useEffect(() => {
    firstUiRef.current = firstUi;
  });

  // เข้าด่านครั้งแรก (หรือครั้งก่อนจบเป็น "ไม่เสร็จ") → สร้างครั้งที่ทำ; ตรวจที่เก็บจริงก่อนเพื่อไม่เขียนทับครั้งที่มีอยู่ (ข้อมูลยังโหลดไม่เสร็จ)
  const ready = !!(open || redo || result);
  useEffect(() => {
    if (ready) return;
    let alive = true;
    void (async () => {
      const fresh = await store.listMyAttempts(session);
      if (!alive) return;
      const mine = fresh.filter((a) => a.mission === mission);
      if (mine.some((a) => a.inProgress || a.status === "completed" || a.status === "redo")) {
        await reloadAttempts();
        return;
      }
      await saveAttempt(createAttempt(session, mission, nextAttemptNo(fresh, mission), now(), { ui: firstUiRef.current }));
    })();
    return () => {
      alive = false;
    };
  }, [ready, store, session, mission, reloadAttempts, saveAttempt, now]);

  const commit = useCallback(
    (a: StoredAttempt) => {
      cur.current = a;
      void saveAttempt(a);
    },
    [saveAttempt],
  );

  const patchUi = useCallback(
    (patch: Record<string, unknown>) => {
      const c = cur.current;
      if (c) commit(withUi(c, patch));
    },
    [commit],
  );

  const startNew = useCallback(
    (init: { keepCalc?: boolean; ui?: Record<string, unknown>; actions?: LabAction[] }) => {
      const c = cur.current;
      const t = now();
      if (c && c.inProgress) void saveAttempt(abandonAttempt(c, t));
      const no = nextAttemptNo(attempts, mission);
      const created = createAttempt(session, mission, no, t, { calc: init.keepCalc && c ? c.calc : null, ui: init.ui });
      // การกระทำเริ่มต้น (เช่น ด่าน 4: ภาชนะตามแผนที่เลือก) บันทึกลงครั้งใหม่ทันที
      const next = init.actions && init.actions.length ? recordActions(created, init.actions, t) : created;
      cur.current = next;
      void saveAttempt(next);
    },
    [attempts, mission, now, saveAttempt, session],
  );

  return { open, redo, result, current, commit, patchUi, latest: () => cur.current, startNew, withCalc };
}
