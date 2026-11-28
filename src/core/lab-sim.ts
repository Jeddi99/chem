/**
 * ตัวจำลองสถานะของด่าน 5.1 (state machine ต่อด่าน)
 * รับการกระทำลำดับใดก็ได้ (select-concept / select-reason / finish)
 * คืนข้อเท็จจริงให้ scoring.ts ตัดสิน — ทุกฟังก์ชันเป็น pure
 */
import type { LabAction, LabActionType, MissionId } from "./types";
import { MISSION_IDS } from "./types";

export type LabStatus = "in-progress" | "finished" | "redo-required";

export type IgnoredReason =
  | "unknown-action"
  | "invalid-value"
  | "attempt-closed";

export interface LabState {
  mission: MissionId;
  seed: string;
  status: LabStatus;
  actionCount: number;
  /** คำตอบส่วนแนวคิด: questionId → optionId */
  concepts: Record<string, string>;
  ignored: Array<{ index: number; type: string; reason: IgnoredReason }>;
}

const KNOWN_ACTIONS: ReadonlySet<string> = new Set<LabActionType>(["select-concept", "select-reason", "finish"]);

export function createLab(mission: MissionId, seed: string | number = "default"): LabState {
  return {
    mission,
    seed: String(seed),
    status: "in-progress",
    actionCount: 0,
    concepts: {},
    ignored: [],
  };
}

export function applyAction(prev: LabState, action: LabAction): LabState {
  const s = structuredClone(prev);
  const index = s.actionCount;
  s.actionCount += 1;
  const rawType = action && typeof action === "object" ? String((action as { type?: unknown }).type) : "invalid";
  const ignore = (reason: IgnoredReason): LabState => {
    s.ignored.push({ index, type: rawType, reason });
    return s;
  };

  if (s.status === "finished") return ignore("attempt-closed");
  if (!action || typeof action !== "object" || !KNOWN_ACTIONS.has(rawType)) return ignore("unknown-action");

  const a = action as Record<string, unknown>;
  switch (rawType as LabActionType) {
    case "select-concept": {
      if (typeof a.questionId !== "string" || !a.questionId || typeof a.optionId !== "string" || !a.optionId) {
        return ignore("invalid-value");
      }
      s.concepts[a.questionId] = a.optionId;
      return s;
    }
    case "select-reason": {
      if (typeof a.reasonId !== "string" || !a.reasonId) return ignore("invalid-value");
      s.concepts["reason"] = a.reasonId;
      return s;
    }
    case "finish": {
      s.status = "finished";
      return s;
    }
  }
}

export interface LabFacts {
  concepts: Record<string, string>;
}

export interface LabOutcome {
  status: LabStatus;
  attemptStatus: "completed" | "redo" | "incomplete";
  facts: LabFacts;
  ignored: LabState["ignored"];
}

export function labOutcome(s: LabState): LabOutcome {
  const attemptStatus = s.status === "finished" ? "completed" : "incomplete";
  return {
    status: s.status,
    attemptStatus,
    facts: { concepts: { ...s.concepts } },
    ignored: s.ignored,
  };
}

export function runLab(
  mission: MissionId,
  actions: readonly LabAction[],
  seed: string | number = "default",
): LabOutcome & { state: LabState } {
  if (!MISSION_IDS.includes(mission)) throw new RangeError(`ด่านต้องเป็น 1-4 แต่ได้ ${String(mission)}`);
  let state = createLab(mission, seed);
  for (const act of Array.isArray(actions) ? actions : []) state = applyAction(state, act);
  return { ...labOutcome(state), state };
}
