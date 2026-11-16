/**
 * ทดสอบตัวจัดการคำขอ HTTP (ไม่ต้องมี Next runtime ไม่ต้องมีฐานข้อมูล): ใช้ PgStore ปลอมที่นับการเรียกทุกเมธอด
 *  - คำสั่งครูต้องมีคุกกี้ที่เซ็นถูกและไม่หมดอายุ ไม่งั้น 401 และ "ไม่แตะ store" ไม่อ่านเนื้อหาคำขอ
 *  - คำสั่งผู้เล่นไม่ต้องมีคุกกี้ แต่คำสั่งชื่อครูผ่าน /api/play ต้องถูกปฏิเสธ
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAYER_OPS, TEACHER_OPS, isPlayerOp, isTeacherOp } from "./dispatch";
import { handlePlayerOp, handleTeacherLogin, handleTeacherLogout, handleTeacherOp, handleTeacherSession, isTeacherRequest, pinLookupBlocked, sameOrigin } from "./http";
import { ForbiddenError } from "./pg-store";
import type { PgStore } from "./pg-store";
import { SESSION_TTL_MS, TEACHER_COOKIE, issueSession, loginBlocked, noteLoginFailure, resetLoginThrottleForTests, verifySession } from "./teacher-auth";

const CODE = "รหัสครู-ทดสอบ-2026";
const SECRET = "test-session-secret-0123456789abcdef";

// ───────── store ปลอมที่นับการเรียก ─────────
interface Spy {
  store: PgStore;
  getStore: () => Promise<PgStore | null>;
  calls: string[];
  getStoreCalls: () => number;
}

function makeSpy(overrides: Record<string, (...a: unknown[]) => unknown> = {}): Spy {
  const calls: string[] = [];
  let getStoreCalls = 0;
  const method = (name: string) =>
    async (...args: unknown[]) => {
      calls.push(name);
      if (overrides[name]) return overrides[name](...args);
      return { fake: name, args };
    };
  const teacher: Record<string, unknown> = {};
  for (const op of TEACHER_OPS) teacher[op] = method(`teacher.${op}`);
  const store: Record<string, unknown> = { kind: "fake", teacher };
  for (const op of PLAYER_OPS) store[op] = method(op);
  return {
    store: store as unknown as PgStore,
    calls,
    getStore: async () => {
      getStoreCalls += 1;
      return store as unknown as PgStore;
    },
    getStoreCalls: () => getStoreCalls,
  };
}

// ───────── ตัวช่วยสร้างคำขอ ─────────
let ipSeq = 0;
const freshIp = () => `10.0.0.${++ipSeq}`;

function post(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`http://localhost:3000${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost:3000", "x-forwarded-for": freshIp(), ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
const teacherOp = (op: unknown, args: unknown[] = [], headers: Record<string, string> = {}) => post("/api/teacher/op", { op, args }, headers);
const withCookie = (value: string) => ({ cookie: `${TEACHER_COOKIE}=${value}` });
const validCookie = () => issueSession()!.value;

/** ล็อกอินด้วยรหัสถูกและคืนค่าคุกกี้จาก Set-Cookie */
async function loginAndGetCookie(): Promise<{ res: Response; cookie: string; setCookie: string }> {
  const res = await handleTeacherLogin(post("/api/teacher/login", { code: CODE }));
  const setCookie = res.headers.get("set-cookie") ?? "";
  const m = new RegExp(`${TEACHER_COOKIE}=([^;]+)`).exec(setCookie);
  return { res, cookie: m?.[1] ?? "", setCookie };
}

beforeEach(() => {
  vi.stubEnv("TEACHER_CODE", CODE);
  vi.stubEnv("TEACHER_SESSION_SECRET", SECRET);
  // โหมด mock ของเซิร์ฟเวอร์ ไม่ส่งกริ่งออกเน็ตจริง
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
  vi.stubEnv("SUPABASE_DB_URL", "");
  resetLoginThrottleForTests();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("handleTeacherOp: ไม่มีสิทธิ์ครู = 401 และไม่แตะ store", () => {
  it("ไม่มีคุกกี้", async () => {
    const spy = makeSpy();
    const res = await handleTeacherOp(teacherOp("listRooms"), spy.getStore);
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("unauthorized");
    expect(spy.calls).toEqual([]);
    expect(spy.getStoreCalls()).toBe(0);
  });

  it("ไม่อ่านเนื้อหาคำขอก่อนตรวจคุกกี้ (body ยังไม่ถูกใช้)", async () => {
    const spy = makeSpy();
    const req = teacherOp("deleteRoom", ["00000000-0000-4000-8000-000000000000"]);
    const res = await handleTeacherOp(req, spy.getStore);
    expect(res.status).toBe(401);
    expect(req.bodyUsed).toBe(false);
  });

  const fakeCookies: Record<string, () => string> = {
    "ค่าขยะ": () => "garbage",
    "รูปแบบถูกแต่ลายเซ็นปลอม": () => `v1.${Date.now() + 3_600_000}.${"a".repeat(64)}`,
    "ลายเซ็นว่าง": () => `v1.${Date.now() + 3_600_000}.`,
    "เซ็นด้วยความลับอื่น": () => {
      vi.stubEnv("TEACHER_SESSION_SECRET", "another-secret-0123456789abcdef");
      const v = issueSession()!.value;
      vi.stubEnv("TEACHER_SESSION_SECRET", SECRET);
      return v;
    },
    "หมดอายุแล้ว": () => issueSession(Date.now() - SESSION_TTL_MS - 5_000)!.value,
    "แก้เวลาหมดอายุให้ยาวขึ้นแต่ใช้ลายเซ็นเดิม": () => {
      const [v, exp, sig] = validCookie().split(".");
      return `${v}.${Number(exp) + 10 * SESSION_TTL_MS}.${sig}`;
    },
    "ชื่อคุกกี้ตรงแต่ค่าว่าง": () => "",
  };
  for (const [name, make] of Object.entries(fakeCookies)) {
    it(`คุกกี้ปลอม/ใช้ไม่ได้: ${name}`, async () => {
      const spy = makeSpy();
      const res = await handleTeacherOp(teacherOp("listRooms", [], withCookie(make())), spy.getStore);
      expect(res.status).toBe(401);
      expect(spy.calls).toEqual([]);
      expect(spy.getStoreCalls()).toBe(0);
    });
  }

  it("คุกกี้ที่ออกให้ถูกต้องแต่ผู้โจมตีไม่รู้ความลับ: ปลอมไม่ได้ด้วยรหัสครู (ความลับเซ็นต้องเป็นของเซิร์ฟเวอร์)", () => {
    // ไม่ตั้ง TEACHER_SESSION_SECRET → ใช้ TEACHER_CODE เป็นความลับ (ค่าตั้งต้น) แต่ถ้าตั้งไว้ ต้องเซ็นด้วยค่านั้น
    const good = validCookie();
    expect(verifySession(good)).toBe(true);
    vi.stubEnv("TEACHER_SESSION_SECRET", "");
    expect(verifySession(good)).toBe(false);
  });

  it("เรียกทุก TEACHER_OPS โดยไม่มีรหัส/คุกกี้ → ถูกปฏิเสธทั้งหมด store ไม่ถูกแตะเลย", async () => {
    const spy = makeSpy();
    expect(TEACHER_OPS.length).toBeGreaterThanOrEqual(12);
    for (const op of TEACHER_OPS) {
      const noCookie = await handleTeacherOp(teacherOp(op, ["00000000-0000-4000-8000-000000000000", 1]), spy.getStore);
      expect(noCookie.status, `${op} ไม่มีคุกกี้`).toBe(401);
      const forged = await handleTeacherOp(teacherOp(op, ["00000000-0000-4000-8000-000000000000", 1], withCookie("v1.9999999999999." + "0".repeat(64))), spy.getStore);
      expect(forged.status, `${op} คุกกี้ปลอม`).toBe(401);
      // ส่งรหัสครูมาในเนื้อหาคำขอ (ไม่ใช่ช่องทางที่รองรับ) ก็ต้องไม่ผ่าน
      const codeInBody = await handleTeacherOp(post("/api/teacher/op", { op, args: [], code: CODE }), spy.getStore);
      expect(codeInBody.status, `${op} ส่งรหัสในเนื้อหา`).toBe(401);
    }
    expect(spy.calls).toEqual([]);
    expect(spy.getStoreCalls()).toBe(0);
  });

  it("ส่งรหัสครูผ่านหัวข้อ/query แทนคุกกี้ก็ไม่ผ่าน", async () => {
    const spy = makeSpy();
    const req = new Request(`http://localhost:3000/api/teacher/op?code=${encodeURIComponent(CODE)}`, {
      method: "POST",
      headers: { "content-type": "application/json", host: "localhost:3000", authorization: `Bearer ${encodeURIComponent(CODE)}`, "x-teacher-code": encodeURIComponent(CODE) },
      body: JSON.stringify({ op: "listRooms", args: [] }),
    });
    expect((await handleTeacherOp(req, spy.getStore)).status).toBe(401);
    expect(spy.calls).toEqual([]);
  });
});

describe("ล็อกอินครู → คุกกี้ → handleTeacherOp ผ่าน", () => {
  it("รหัสถูก: ได้คุกกี้ httpOnly + SameSite=Strict + Path=/ + Max-Age 12 ชม. (http ธรรมดาไม่มี Secure)", async () => {
    const { res, cookie, setCookie } = await loginAndGetCookie();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, mode: "mock", ttlMs: SESSION_TTL_MS });
    expect(cookie).toMatch(/^v1\.\d{13}\.[0-9a-f]{64}$/);
    expect(setCookie).toContain(`${TEACHER_COOKIE}=`);
    expect(setCookie).toMatch(/;\s*HttpOnly/i);
    expect(setCookie).toMatch(/;\s*SameSite=Strict/i);
    expect(setCookie).toMatch(/;\s*Path=\//i);
    expect(setCookie).toContain(`Max-Age=${SESSION_TTL_MS / 1000}`);
    expect(setCookie).not.toMatch(/;\s*Secure/i);
    // ไม่เปิดเผยรหัส/ความลับในเนื้อหา
    expect(JSON.stringify(body)).not.toContain(CODE);
    expect(setCookie).not.toContain(CODE);
    expect(setCookie).not.toContain(SECRET);
  });

  it("ผ่าน HTTPS (x-forwarded-proto) → คุกกี้มี Secure", async () => {
    const res = await handleTeacherLogin(post("/api/teacher/login", { code: CODE }, { "x-forwarded-proto": "https" }));
    expect(res.headers.get("set-cookie")).toMatch(/;\s*Secure/i);
  });

  it("คุกกี้ที่ได้ใช้เรียกคำสั่งครูผ่านและส่งต่อไปยัง store (ทุก TEACHER_OPS)", async () => {
    const { cookie } = await loginAndGetCookie();
    const spy = makeSpy();
    for (const op of TEACHER_OPS) {
      const res = await handleTeacherOp(teacherOp(op, ["00000000-0000-4000-8000-000000000000", 1], withCookie(cookie)), spy.getStore);
      expect(res.status, op).toBe(200);
      const j = await res.json();
      expect(j.ok).toBe(true);
      expect(j.result.fake).toBe(`teacher.${op}`);
    }
    expect(spy.calls).toEqual(TEACHER_OPS.map((o) => `teacher.${o}`));
  });

  it("คำสั่งครูที่ไม่รู้จักหรือชื่อแปลก (มีคุกกี้) → 400 ไม่แตะ store", async () => {
    const { cookie } = await loginAndGetCookie();
    const spy = makeSpy();
    for (const op of ["nope", "__proto__", "constructor", "toString", "hasOwnProperty", "", 42, null, { a: 1 }, ["listRooms"]]) {
      const res = await handleTeacherOp(teacherOp(op, [], withCookie(cookie)), spy.getStore);
      expect(res.status, JSON.stringify(op)).toBe(400);
    }
    expect(spy.calls).toEqual([]);
    expect(spy.getStoreCalls()).toBe(0);
  });

  it("เนื้อหาเสีย/ใหญ่เกิน → 400 (หลังตรวจสิทธิ์แล้ว)", async () => {
    const { cookie } = await loginAndGetCookie();
    const spy = makeSpy();
    expect((await handleTeacherOp(post("/api/teacher/op", "{not json", withCookie(cookie)), spy.getStore)).status).toBe(400);
    expect((await handleTeacherOp(post("/api/teacher/op", "[1,2]", withCookie(cookie)), spy.getStore)).status).toBe(400);
    expect((await handleTeacherOp(post("/api/teacher/op", JSON.stringify({ op: "listRooms", pad: "x".repeat(1_100_000) }), withCookie(cookie)), spy.getStore)).status).toBe(400);
    expect(spy.calls).toEqual([]);
  });

  it("โหมด mock (ไม่มีฐานข้อมูล): มีสิทธิ์ → { ok: true, local: true } ส่วนไม่มีสิทธิ์ยัง 401", async () => {
    const { cookie } = await loginAndGetCookie();
    const noDb = async () => null;
    const ok = await handleTeacherOp(teacherOp("listRooms", [], withCookie(cookie)), noDb);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, local: true });
    expect((await handleTeacherOp(teacherOp("listRooms"), noDb)).status).toBe(401);
  });

  it("ข้อผิดพลาดจาก store: ForbiddenError → 403, อื่น ๆ → 500 โดยไม่เปิดเผยข้อความภายใน", async () => {
    const { cookie } = await loginAndGetCookie();
    const forbid = makeSpy({ "teacher.listRooms": () => Promise.reject(new ForbiddenError("ห้าม")) });
    expect((await handleTeacherOp(teacherOp("listRooms", [], withCookie(cookie)), forbid.getStore)).status).toBe(403);
    const boom = makeSpy({ "teacher.listRooms": () => Promise.reject(new Error('relation "secret_table" does not exist at postgres://u:pw@db')) });
    const res = await handleTeacherOp(teacherOp("listRooms", [], withCookie(cookie)), boom.getStore);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain("secret_table");
    expect(text).not.toContain("postgres://");
  });

  it("handleTeacherSession รายงาน authed ตามคุกกี้ และ configured ตาม ENV", async () => {
    const { cookie } = await loginAndGetCookie();
    const anon = await (await handleTeacherSession(post("/api/teacher/session", {}))).json();
    expect(anon).toMatchObject({ ok: true, authed: false, configured: true, mode: "mock" });
    const authed = await (await handleTeacherSession(post("/api/teacher/session", {}, withCookie(cookie)))).json();
    expect(authed.authed).toBe(true);
    expect(isTeacherRequest(post("/x", {}, withCookie(cookie)))).toBe(true);
  });

  it("ออกจากระบบ: Set-Cookie ล้างคุกกี้ (Max-Age=0)", async () => {
    const res = await handleTeacherLogout(post("/api/teacher/logout", {}));
    expect(res.status).toBe(200);
    const sc = res.headers.get("set-cookie") ?? "";
    expect(sc).toContain(`${TEACHER_COOKIE}=;`);
    expect(sc).toContain("Max-Age=0");
    expect(sc).toMatch(/HttpOnly/i);
  });
});

describe("ล็อกอินครู: รหัสผิด / ถูกบล็อก / ไม่ตั้งค่า", () => {
  it("รหัสผิด → 401 ไม่ออกคุกกี้ (รหัสว่าง/ชนิดผิด/ยาวเกิน ก็ 401)", async () => {
    for (const code of ["ผิด", "", undefined, 123, null, "x".repeat(500)]) {
      const res = await handleTeacherLogin(post("/api/teacher/login", { code }));
      expect(res.status, JSON.stringify(code)?.slice(0, 20)).toBe(401);
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  }, 20_000);

  it("รหัสผิดซ้ำหลายครั้งจาก IP เดียวกัน → 429 (แม้ครั้งต่อไปใส่รหัสถูกก็ยังถูกบล็อก) IP อื่นไม่ถูกกระทบ", async () => {
    const ip = "203.0.113.9";
    const attempt = (code: string, forwardedFor = ip) => handleTeacherLogin(post("/api/teacher/login", { code }, { "x-forwarded-for": forwardedFor }));
    // ลดเวลาหน่วยของการลองผิดให้เทสต์เร็ว: ใช้ noteLoginFailure ตรง ๆ 9 ครั้ง แล้วลองผ่าน HTTP ผิด 1 ครั้ง (ครั้งที่ 10) → ครั้งที่ 11 ถูกบล็อก
    for (let i = 0; i < 9; i++) noteLoginFailure(ip);
    expect(loginBlocked(ip)).toBe(false);
    const tenth = await attempt("ผิด");
    expect(tenth.status).toBe(401);
    expect(loginBlocked(ip)).toBe(true);
    const blocked = await attempt("ผิดอีก");
    expect(blocked.status).toBe(429);
    const blockedEvenIfRight = await attempt(CODE);
    expect(blockedEvenIfRight.status).toBe(429);
    expect(blockedEvenIfRight.headers.get("set-cookie")).toBeNull();
    // ผู้ใช้อื่น (IP อื่น) ยังเข้าได้
    const other = await attempt(CODE, "203.0.113.77");
    expect(other.status).toBe(200);
  });

  it("ลองผิดจริงผ่าน HTTP 10 ครั้งติด → ครั้งที่ 11 = 429", async () => {
    const ip = "198.51.100.5";
    for (let i = 0; i < 10; i++) {
      const res = await handleTeacherLogin(post("/api/teacher/login", { code: `ผิด${i}` }, { "x-forwarded-for": ip }));
      expect(res.status).toBe(401);
    }
    const res = await handleTeacherLogin(post("/api/teacher/login", { code: "ผิด" }, { "x-forwarded-for": ip }));
    expect(res.status).toBe(429);
  }, 30_000);

  it("ล็อกอินสำเร็จล้างตัวนับการลองผิดของ IP นั้น", async () => {
    const ip = "198.51.100.6";
    for (let i = 0; i < 5; i++) noteLoginFailure(ip);
    const ok = await handleTeacherLogin(post("/api/teacher/login", { code: CODE }, { "x-forwarded-for": ip }));
    expect(ok.status).toBe(200);
    expect(loginBlocked(ip)).toBe(false);
  });

  it("ไม่ตั้ง TEACHER_CODE → ล็อกอิน 503 ไม่ออกคุกกี้ (ล็อกแน่น ไม่มีรหัสเริ่มต้น)", async () => {
    vi.stubEnv("TEACHER_CODE", "");
    for (const code of [CODE, "", "admin", "1234", "teacher"]) {
      const res = await handleTeacherLogin(post("/api/teacher/login", { code }));
      expect(res.status).toBe(503);
      expect((await res.json()).error).toBe("not-configured");
      expect(res.headers.get("set-cookie")).toBeNull();
    }
    expect((await (await handleTeacherSession(post("/api/teacher/session", {}))).json()).configured).toBe(false);
  });

  it("ไม่ตั้งทั้ง TEACHER_CODE และ TEACHER_SESSION_SECRET → ไม่มีคุกกี้ใดใช้ได้ (ออกคุกกี้ไม่ได้ ตรวจไม่ผ่านทุกค่า)", async () => {
    const cookie = validCookie(); // ออกตอนที่ยังตั้งค่าอยู่
    vi.stubEnv("TEACHER_CODE", "");
    vi.stubEnv("TEACHER_SESSION_SECRET", "");
    expect(issueSession()).toBeNull();
    const spy = makeSpy();
    const res = await handleTeacherOp(teacherOp("listRooms", [], withCookie(cookie)), spy.getStore);
    expect(res.status).toBe(401);
    expect(spy.calls).toEqual([]);
  });

  it("ความลับเซ็นสั้นกว่า 16 ตัวอักษรไม่ถูกใช้ (ถอยไปใช้ TEACHER_CODE) — คุกกี้ที่เซ็นด้วยค่าสั้นไม่ผ่าน", () => {
    vi.stubEnv("TEACHER_SESSION_SECRET", "short");
    const c = issueSession()!.value; // เซ็นด้วย TEACHER_CODE
    expect(verifySession(c)).toBe(true);
    vi.stubEnv("TEACHER_SESSION_SECRET", SECRET);
    expect(verifySession(c)).toBe(false);
  });
});

describe("Origin ข้ามเว็บ → 403 (ชั้นที่สองต่อจาก SameSite=Strict)", () => {
  const evil = { origin: "https://evil.example" };

  it("sameOrigin: ไม่มี Origin = ผ่าน (curl/เซิร์ฟเวอร์), Origin ตรงโฮสต์ = ผ่าน, ต่างโฮสต์/เสีย = ไม่ผ่าน, ใช้ x-forwarded-host ก่อน host", () => {
    const mk = (h: Record<string, string>) => new Request("http://localhost:3000/x", { headers: h });
    expect(sameOrigin(mk({ host: "localhost:3000" }))).toBe(true);
    expect(sameOrigin(mk({ host: "localhost:3000", origin: "http://localhost:3000" }))).toBe(true);
    expect(sameOrigin(mk({ host: "localhost:3000", origin: "https://evil.example" }))).toBe(false);
    expect(sameOrigin(mk({ host: "localhost:3000", origin: "not a url" }))).toBe(false);
    expect(sameOrigin(mk({ host: "internal:3000", "x-forwarded-host": "app.example.com", origin: "https://app.example.com" }))).toBe(true);
    expect(sameOrigin(mk({ host: "app.example.com", "x-forwarded-host": "proxy.example", origin: "https://app.example.com" }))).toBe(false);
  });

  it("login / logout / op (แม้มีคุกกี้ถูก) / play จาก Origin อื่น = 403 และ store ไม่ถูกแตะ", async () => {
    const cookie = validCookie();
    const spy = makeSpy();
    const login = await handleTeacherLogin(post("/api/teacher/login", { code: CODE }, evil));
    expect(login.status).toBe(403);
    expect(login.headers.get("set-cookie")).toBeNull();
    expect((await handleTeacherLogout(post("/api/teacher/logout", {}, evil))).status).toBe(403);
    expect((await handleTeacherOp(teacherOp("listRooms", [], { ...evil, ...withCookie(cookie) }), spy.getStore)).status).toBe(403);
    expect((await handlePlayerOp(post("/api/play", { op: "findRoomByPin", args: ["123456"] }, evil), spy.getStore)).status).toBe(403);
    expect(spy.calls).toEqual([]);
    expect(spy.getStoreCalls()).toBe(0);
  });

  it("Origin ตรงโฮสต์ของเรา (เบราว์เซอร์จริง) → ผ่าน", async () => {
    const spy = makeSpy();
    const cookie = validCookie();
    const res = await handleTeacherOp(teacherOp("listRooms", [], { origin: "http://localhost:3000", ...withCookie(cookie) }), spy.getStore);
    expect(res.status).toBe(200);
  });
});

describe("/api/play: คำสั่งผู้เล่นไม่ต้องมีคุกกี้ แต่คำสั่งครูผ่านช่องนี้ไม่ได้", () => {
  it("PLAYER_OPS กับ TEACHER_OPS ไม่ซ้อนกัน (ชื่อใดชื่อหนึ่งเป็นของฝั่งเดียว)", () => {
    const both = PLAYER_OPS.filter((o) => (TEACHER_OPS as readonly string[]).includes(o));
    expect(both).toEqual([]);
    for (const op of TEACHER_OPS) expect(isPlayerOp(op)).toBe(false);
    for (const op of PLAYER_OPS) expect(isTeacherOp(op)).toBe(false);
  });

  it("ทุก PLAYER_OPS ทำงานได้โดยไม่มีคุกกี้ ได้ { ok, result }", async () => {
    const spy = makeSpy();
    for (const op of PLAYER_OPS) {
      const res = await handlePlayerOp(post("/api/play", { op, args: [{ roomId: "x" }, "pre", "player"] }), spy.getStore);
      expect(res.status, op).toBe(200);
      const j = await res.json();
      expect(j.ok).toBe(true);
      expect(j.result.fake).toBe(op);
    }
    expect(spy.calls).toEqual([...PLAYER_OPS]);
  });

  it("คำสั่งชื่อครูทุกตัวผ่าน /api/play → 400 ไม่เรียกเมธอดของ store แม้มีคุกกี้ครูที่ถูกต้อง", async () => {
    const spy = makeSpy();
    const cookie = validCookie();
    for (const op of TEACHER_OPS) {
      for (const headers of [{}, withCookie(cookie)]) {
        const res = await handlePlayerOp(post("/api/play", { op, args: ["00000000-0000-4000-8000-000000000000", 1] }, headers), spy.getStore);
        expect(res.status, op).toBe(400);
        expect((await res.json()).ok).toBe(false);
      }
    }
    // ชื่อแปลก ๆ ก็ถูกปฏิเสธ
    for (const op of ["teacher", "teacher.listRooms", "__proto__", "constructor", "kind", "pool", "opts", undefined]) {
      expect((await handlePlayerOp(post("/api/play", { op, args: [] }), spy.getStore)).status, String(op)).toBe(400);
    }
    expect(spy.calls).toEqual([]);
  });

  it("ยังไม่ตั้งค่า Supabase (ไม่มี store) → 503", async () => {
    const res = await handlePlayerOp(post("/api/play", { op: "findRoomByPin", args: ["123456"] }), async () => null);
    expect(res.status).toBe(503);
  });

  it("ข้อผิดพลาดจาก store: ForbiddenError → 403 (token เครื่องผิด)", async () => {
    const spy = makeSpy({ saveAttempt: () => Promise.reject(new ForbiddenError("เครื่องนี้ไม่มีสิทธิ์ในเลขที่นี้")) });
    const res = await handlePlayerOp(post("/api/play", { op: "saveAttempt", args: [{}, {}] }), spy.getStore);
    expect(res.status).toBe(403);
  });

  it("จำกัดการค้น PIN/เข้าห้องต่อ IP: 400 ครั้งต่อนาทีผ่าน ครั้งที่ 401 → 429 (op อื่นไม่ถูกจำกัด)", async () => {
    const spy = makeSpy();
    const ip = "192.0.2.50";
    const find = () => handlePlayerOp(post("/api/play", { op: "findRoomByPin", args: ["123456"] }, { "x-forwarded-for": ip }), spy.getStore);
    for (let i = 0; i < 400; i++) expect((await find()).status).toBe(200);
    expect((await find()).status).toBe(429);
    const join = await handlePlayerOp(post("/api/play", { op: "joinRoom", args: [{ pin: "123456", studentNumber: 1, deviceToken: "dev-1234567" }] }, { "x-forwarded-for": ip }), spy.getStore);
    expect(join.status).toBe(429);
    const other = await handlePlayerOp(post("/api/play", { op: "getRoom", args: ["00000000-0000-4000-8000-000000000000"] }, { "x-forwarded-for": ip }), spy.getStore);
    expect(other.status).toBe(200);
    expect(spy.calls.filter((c) => c === "joinRoom")).toEqual([]);
  });

  it("pinLookupBlocked: หน้าต่าง 60 วินาที รีเซ็ตเมื่อหมดเวลา", () => {
    const key = "pin-window-test";
    const t0 = 1_000_000;
    for (let i = 0; i < 400; i++) expect(pinLookupBlocked(key, t0)).toBe(false);
    expect(pinLookupBlocked(key, t0 + 1)).toBe(true);
    expect(pinLookupBlocked(key, t0 + 60_001)).toBe(false);
  });
});

describe("teacher-auth: verifySession", () => {
  it("รูปแบบ: ต้องเป็น v1.<ms>.<hex64> เท่านั้น", () => {
    const v = validCookie();
    expect(verifySession(v)).toBe(true);
    for (const bad of [undefined, null, "", "v1", "v2." + v.slice(3), v.toUpperCase(), v + "0", v.replace(/^v1\./, "v1.0."), ` ${v}`]) {
      expect(verifySession(bad as string | undefined), String(bad)).toBe(false);
    }
  });

  it("หมดอายุตามเวลา (รับเวลาจำลอง): ก่อนหมดผ่าน หลังหมดไม่ผ่าน", () => {
    const issuedAt = 1_800_000_000_000;
    const v = issueSession(issuedAt)!.value;
    expect(verifySession(v, issuedAt + SESSION_TTL_MS - 1)).toBe(true);
    expect(verifySession(v, issuedAt + SESSION_TTL_MS + 1)).toBe(false);
  });
});
