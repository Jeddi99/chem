/**
 * หน้าหลังครูปิดด่าน (แบบ student/07-between สถานะ 4-5) — ตรรกะบริสุทธิ์ ทดสอบได้
 * 2 สถานะตามแบบ: ผู้เล่นมีครั้งที่ไม่เสร็จ · ได้ผลครบ/ไม่มีครั้งที่ทำ รอด่านถัดไป
 * (ระหว่างนับถอยหลังปิดด่านไม่มีหน้านี้ — ผู้เล่นอยู่หน้าเดิมและเห็นแถบเล็ก ดู closing-logic.ts)
 * ค่าทุกตัวมาจากครั้งที่ทำที่บันทึกไว้ (core ให้คะแนนแล้ว) ไม่คำนวณคะแนนซ้ำ
 */
import type { MissionId } from "@/core";
import type { StoredAttempt } from "@/store";
import { attemptsOf, fmtPct } from "./attempts";

/** ชื่อสิ่งที่ครูจะเปิดต่อจากด่านนี้ (ด่านสุดท้ายต่อด้วยสอบหลังเรียน) */
export function nextLabelOf(mission: MissionId): string {
  return mission < 4 ? `ด่าน ${mission + 1}` : "สอบหลังเรียน";
}

export type BetweenModel =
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

/** โมเดลหน้าหลังครูปิดด่าน (เรียกเมื่อด่านนี้ปิดแล้วเท่านั้น) */
export function buildBetweenModel(mission: MissionId, all: readonly StoredAttempt[]): BetweenModel {
  const list = attemptsOf(all, mission);
  const last = lastOf(list);
  const done = list.filter(completed);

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
