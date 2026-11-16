/**
 * หน้ารอระหว่างด่าน (แบบ student/07-between) — ตรรกะบริสุทธิ์ ทดสอบได้
 * 3 สถานะตามแบบ: นับถอยหลังปิดด่าน (มี/ไม่มีครั้งที่ค้าง) · ครูปิดด่านแล้วแต่ผู้เล่นมีครั้งที่ไม่เสร็จ · ครูปิดด่านแล้วรอด่านถัดไป
 * ค่าทุกตัวมาจากครั้งที่ทำที่บันทึกไว้ (core ให้คะแนนแล้ว) ไม่คำนวณคะแนนซ้ำ
 */
import type { MissionId } from "@/core";
import type { StoredAttempt } from "@/store";
import { attemptsOf, fmtPct, openAttempt } from "./attempts";

/** ชื่อสิ่งที่ครูจะเปิดต่อจากด่านนี้ (ด่านสุดท้ายต่อด้วยสอบหลังเรียน) */
export function nextLabelOf(mission: MissionId): string {
  return mission < 4 ? `ด่าน ${mission + 1}` : "สอบหลังเรียน";
}

export type BetweenModel =
  | {
      kind: "countdown";
      mission: MissionId;
      /** ครั้งที่ที่ยังไม่ได้ผล (กำลังทำ หรือเกินขีดรอทำใหม่) — null = ไม่มีครั้งที่ค้าง */
      pendingNo: number | null;
      /** ไม่เคยเริ่มด่านนี้เลย */
      neverStarted: boolean;
      /** ข้อความนับตามปกติของครั้งที่ได้ผลแล้ว (null = ไม่มี) */
      keptLine: string | null;
    }
  | {
      kind: "incomplete";
      mission: MissionId;
      title: string;
      tail: string;
      facts: Array<[string, string]>;
    }
  | { kind: "waiting-next"; mission: MissionId; nextLabel: string; blank: boolean };

/** ครั้งที่ล่าสุดของด่าน (attemptNo สูงสุด) */
function lastOf(list: readonly StoredAttempt[]): StoredAttempt | null {
  return list.length ? list.reduce((a, b) => (b.attemptNo > a.attemptNo ? b : a)) : null;
}

const completed = (a: StoredAttempt): boolean => a.status === "completed" && a.result !== null && a.result.accuracyPct !== null;

function factOf(a: StoredAttempt): string {
  if (completed(a)) return `ผลแล้ว ${fmtPct(a.result!.accuracyPct)} %`;
  if (a.status === "redo") return "เกินขีด ไม่มีผล";
  return "ไม่เสร็จ";
}

export function buildBetweenModel(mission: MissionId, all: readonly StoredAttempt[], state: { closed: boolean }): BetweenModel {
  const list = attemptsOf(all, mission);
  const last = lastOf(list);
  const done = list.filter(completed);

  if (!state.closed) {
    const open = openAttempt(all, mission);
    // เกินขีดแล้วยังไม่ได้เททิ้งทำใหม่ = ยังไม่ได้ผลเหมือนกัน
    const pending = open ?? (last && last.status === "redo" && !last.inProgress ? last : null);
    const keptLine = done.length === 0 ? null : done.length === 1 ? `ผลครั้งที่ ${done[0].attemptNo} ที่ได้แล้ว ยังนับตามปกติ` : "ผลที่ได้แล้ว ยังนับตามปกติ";
    return { kind: "countdown", mission, pendingNo: pending ? pending.attemptNo : null, neverStarted: list.length === 0, keptLine };
  }

  if (last && !completed(last)) {
    const hasDone = done.length > 0;
    const shown = list.slice(-6);
    return {
      kind: "incomplete",
      mission,
      title: hasDone ? `ครั้งที่ ${last.attemptNo} บันทึกเป็น ไม่เสร็จ` : `ด่าน ${mission} บันทึกเป็น ไม่เสร็จ`,
      tail: hasDone
        ? `ครั้งที่ ${done.map((d) => d.attemptNo).join(", ")} ที่ได้ผลแล้วยังนับตามปกติ ครั้งที่ ${last.attemptNo} ไม่มีคะแนน`
        : `ด่าน ${mission} ของเธอจะแสดงเป็น ไม่เสร็จ (ไม่ใช่ค่าว่าง เพราะเธอเริ่มทำแล้ว)`,
      facts: shown.map((a) => [`ครั้งที่ ${a.attemptNo}`, factOf(a)] as [string, string]),
    };
  }
  return { kind: "waiting-next", mission, nextLabel: nextLabelOf(mission), blank: list.length === 0 };
}
