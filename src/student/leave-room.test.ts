/**
 * การ์ด Dev 6 — ปุ่ม "กลับไปหน้าแรก" ที่หน้าจบเกม (คำสั่งเจ้าของ 2026-11-17: เฉพาะหน้าจบเกม มียืนยัน)
 *  - ข้อความตามที่เจ้าของสั่ง · หน้าต่างยืนยันใช้ ConfirmSheet เดิม (ค่าเริ่มต้นของหน้าแล็บไม่เปลี่ยน)
 *  - ออกจากห้อง = ล้างเฉพาะ session ของเครื่องนี้ (localStorage): ที่เก็บยังมีผู้เล่น/ครั้งที่ทำ/คำตอบสอบ ยังออกใน Export · การจองเลขที่ไม่ถูกปลดเอง
 *  - ปุ่มไม่โผล่ในหน้าอื่น
 * ส่วนหน้าจอจริง (โฟกัส, Esc, รีเฟรช, 320 px) ตรวจด้วย e2e/dev6-leave.mjs
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as XLSX from "xlsx";
import { beforeEach, describe, expect, it } from "vitest";
import { realAttempt } from "@/core/test-helpers";
import { buildWorkbook, snapshotToExportInput } from "@/export/xlsx";
import { clearSession, getDeviceToken, loadSession, saveSession } from "@/store/client-session";
import { mockStore as store } from "@/store/mock-store";
import type { PlayerSession, StoredAttempt } from "@/store/types";
import { LEAVE_ROOM } from "./finish-logic";
import { urlWithoutPin } from "./join-logic";
import { ConfirmSheet } from "./lab/parts";
import { nextTabTarget } from "./modal-dialog";

class MemoryStorage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

let search = "";
beforeEach(() => {
  search = "";
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: new MemoryStorage(),
    get location() {
      return { search };
    },
    addEventListener() {},
    setInterval,
    clearInterval,
  };
});

async function joinAs(pin: string, n: number, deviceToken: string): Promise<PlayerSession> {
  const r = await store.joinRoom({ pin, studentNumber: n, deviceToken });
  if (!r.ok) throw new Error(`join ${n}: ${r.reason}`);
  return r.session;
}

const stored = (s: PlayerSession, id: string, acc: number): StoredAttempt => ({ // acc ไม่ใช้แล้ว (Dev 8: ที่เก็บให้คะแนนเองจากการกระทำจริง)
  ...realAttempt({ no: s.studentNumber, mission: 3, classroom: s.classroom }),
  id,
  roomId: s.roomId,
  inProgress: false,
});

describe("ข้อความและหน้าต่างยืนยัน", () => {
  it("ข้อความตรงตามที่เจ้าของสั่งตามตัวอักษร", () => {
    expect(LEAVE_ROOM.button).toBe("กลับไปหน้าแรก");
    expect(LEAVE_ROOM.detail).toBe("ออกจากห้องเกมนี้และกลับไปหน้าใส่ PIN คะแนนของเธอถูกบันทึกแล้ว แต่จะกลับมาดูอันดับและเฉลยในเครื่องนี้ไม่ได้");
    expect(LEAVE_ROOM.go).toBe("ออกจากห้องเกม");
    expect(LEAVE_ROOM.stay).toBe("อยู่ต่อ");
  });

  const noop = () => {};
  it("ConfirmSheet ค่าเริ่มต้น = หน้าต่างยืนยันส่งผลของด่านแล็บเหมือนเดิม (ไม่มี aria-modal ไม่มีจุดโฟกัสแรก)", () => {
    const html = renderToStaticMarkup(createElement(ConfirmSheet, { title: "ส่งผลครั้งนี้ตอนนี้ใช่ไหม", detail: "d", stay: "ยังไม่ส่ง ทำต่อ", go: "ส่งผล", onStay: noop, onGo: noop }));
    expect(html).toContain('aria-label="ยืนยันส่งผล"');
    expect(html).toContain('data-testid="confirm-sheet"');
    expect(html).toContain('data-testid="confirm-go"');
    expect(html).not.toContain("aria-modal");
    expect(html).not.toContain("data-autofocus");
  });

  it("ConfirmSheet แบบ modal: aria-modal, ปุ่มที่ปลอดภัย (อยู่ต่อ) เป็นจุดโฟกัสแรก, ปุ่มอยู่ต่อมาก่อนปุ่มออก", () => {
    const html = renderToStaticMarkup(
      createElement(ConfirmSheet, { modal: true, label: "ยืนยันออกจากห้องเกม", testId: "leave-confirm", stayTestId: "leave-stay", goTestId: "leave-go", title: LEAVE_ROOM.title, detail: LEAVE_ROOM.detail, stay: LEAVE_ROOM.stay, go: LEAVE_ROOM.go, onStay: noop, onGo: noop }),
    );
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('data-testid="leave-confirm"');
    expect(html).toContain(LEAVE_ROOM.detail);
    expect(html.indexOf("leave-stay")).toBeLessThan(html.indexOf("leave-go"));
    expect(html).toMatch(/data-autofocus=""[^>]*data-testid="leave-stay"|data-testid="leave-stay"[^>]*data-autofocus=""/);
    expect(html).not.toContain("confirm-go");
  });
});

describe("กักโฟกัสในหน้าต่าง (Tab วนรอบ)", () => {
  const a = { id: "stay" } as unknown as HTMLElement;
  const b = { id: "go" } as unknown as HTMLElement;
  it("Tab จากปุ่มสุดท้ายวนไปปุ่มแรก, Shift+Tab จากปุ่มแรกวนไปปุ่มสุดท้าย, ตรงกลางปล่อยตามปกติ", () => {
    expect(nextTabTarget([a, b], b, false)).toBe(a);
    expect(nextTabTarget([a, b], a, true)).toBe(b);
    expect(nextTabTarget([a, b], a, false)).toBeNull();
    expect(nextTabTarget([a, b], b, true)).toBeNull();
  });
  it("โฟกัสอยู่นอกหน้าต่าง → ดึงเข้ามาที่ปุ่มแรก/สุดท้าย; ไม่มีปุ่มเลย → null", () => {
    const outside = { id: "outside" } as unknown as Element;
    expect(nextTabTarget([a, b], outside, false)).toBe(a);
    expect(nextTabTarget([a, b], null, true)).toBe(b);
    expect(nextTabTarget([], null, false)).toBeNull();
  });
});

describe("ที่อยู่หลังออกจากห้อง", () => {
  it("ตัด ?pin= ออก ส่วนอื่น (?device=, hash) คงเดิม", () => {
    expect(urlWithoutPin("http://localhost:3100/?pin=482917")).toBe("http://localhost:3100/");
    expect(urlWithoutPin("http://localhost:3100/?device=b&pin=482917#x")).toBe("http://localhost:3100/?device=b#x");
    expect(urlWithoutPin("http://localhost:3100/?device=b")).toBe("http://localhost:3100/?device=b");
  });
});

describe("ออกจากห้องเกมบนเครื่องนี้ (ล้างเฉพาะ session ในเครื่อง)", () => {
  it("หลังออก: ไม่มี session แต่ token เครื่องคงเดิม; ที่เก็บยังมีผู้เล่น ครั้งที่ทำ คำตอบสอบ อันดับ และออกใน Export", async () => {
    const room = await store.teacher.createRoom("ม.4/2");
    const token = getDeviceToken();
    const session = await joinAs(room.pin, 14, token);
    saveSession(session);
    await store.saveAttempt(session, stored(session, "k1", 97.5));
    await store.saveExamDraft(session, "pre", { startedAtMs: 1, answers: [{ itemId: 1, optionId: "a" }], cursor: 1 });
    await store.submitExam(session, "pre", "player");
    for (let i = 0; i < 7; i++) await store.teacher.openNextPhase(room.id); // → closed (หน้าจบเกม)
    expect((await store.getRoom(room.id))?.phase).toBe("closed");
    const before = await store.getStandings(session);
    expect(before.overall?.rank).toBe(1);

    // กด "ออกจากห้องเกม" = clearSession()
    clearSession();

    expect(loadSession()).toBeNull();
    expect(getDeviceToken()).toBe(token);
    expect(await store.listMyAttempts(session)).toHaveLength(1);
    expect((await store.getExamState(session, "pre")).submittedAtMs).not.toBeNull();
    expect(await store.getStandings(session)).toEqual(before);
    const snap = await store.teacher.getSnapshot(room.id);
    expect(snap?.players.map((p) => p.studentNumber)).toContain(14);
    expect(snap?.attempts.filter((a) => a.player.studentNumber === 14)).toHaveLength(1);
    expect(snap?.exams.filter((e) => e.player.studentNumber === 14 && e.phase === "pre")).toHaveLength(1);
    // Export Excel: แถวของเลขที่ 14 ยังอยู่ทั้งแผ่นรายบุคคลและทุกครั้งที่ทำ
    const wb = buildWorkbook(snapshotToExportInput(snap!));
    const individual = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets["รายบุคคล"], { defval: null });
    expect(individual.map((r) => r["เลขที่"])).toEqual([14]);
    const attempts = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets["ทุกครั้งที่ทำ"], { defval: null });
    expect(attempts.filter((r) => r["เลขที่"] === 14)).toHaveLength(1);
    // ห้องจบแล้ว เข้ากลับด้วยเครื่องนี้ไม่ได้ (ตรงกับข้อความในหน้าต่างยืนยัน)
    expect(await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: token })).toEqual({ ok: false, reason: "room-closed" });
  });

  it("การจองเลขที่ไม่ถูกปลดเอง: ออกจากห้องแล้วเครื่องอื่นยังได้เลขที่เดิมไม่ได้ (number-taken) เครื่องเดิมยังกลับเข้าได้ (resumed) เมื่อห้องยังไม่จบ", async () => {
    const room = await store.teacher.createRoom("ม.4/2");
    const tokenA = getDeviceToken();
    const sA = await joinAs(room.pin, 14, tokenA);
    saveSession(sA);
    clearSession();
    expect(loadSession()).toBeNull();
    expect(await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: "other-device" })).toEqual({ ok: false, reason: "number-taken" });
    const back = await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: tokenA });
    expect(back.ok && back.resumed).toBe(true);
    expect(await store.validateSession(sA)).toBe("ok");
  });

  it("ล้าง session ของ ?device= หนึ่ง ไม่กระทบเครื่องอื่น (mock หลายแท็บ)", async () => {
    const room = await store.teacher.createRoom("ม.4/2");
    const sMain = await joinAs(room.pin, 14, getDeviceToken());
    saveSession(sMain);
    search = "?device=b";
    const sB = await joinAs(room.pin, 15, getDeviceToken());
    saveSession(sB);
    clearSession(); // เครื่อง b ออก
    expect(loadSession()).toBeNull();
    search = "";
    expect(loadSession()?.studentNumber).toBe(14);
  });
});

describe("ปุ่มมีเฉพาะหน้าจบเกม", () => {
  function walk(dir: string, out: string[] = []): string[] {
    for (const f of readdirSync(dir)) {
      const p = path.join(dir, f);
      if (statSync(p).isDirectory()) walk(p, out);
      else if (/\.(tsx?|css)$/.test(f) && !/\.test\./.test(f)) out.push(p);
    }
    return out;
  }
  it("ข้อความ/ตัวระบุของปุ่มและหน้าต่างอยู่ใน finish-logic + FinishScreen เท่านั้น (ไม่มีหน้าอื่นใช้) และ ConfirmSheet แบบ modal ถูกใช้ที่หน้าจบเกมที่เดียว", () => {
    const root = path.resolve(__dirname, "..");
    const files = walk(root);
    const using = (needle: string) => files.filter((f) => readFileSync(f, "utf8").includes(needle)).map((f) => path.relative(root, f));
    expect(using("LEAVE_ROOM").sort()).toEqual(["student/finish-logic.ts", "student/screens/FinishScreen.tsx"]);
    expect(using("finish-leave")).toEqual(["student/screens/FinishScreen.tsx"]);
    expect(using("กลับไปหน้าแรก")).toEqual(["student/finish-logic.ts"]);
    const modalUsers = files.filter((f) => /<ConfirmSheet[^>]*\bmodal\b/.test(readFileSync(f, "utf8"))).map((f) => path.relative(root, f));
    expect(modalUsers).toEqual(["student/screens/FinishScreen.tsx"]);
  });
});
