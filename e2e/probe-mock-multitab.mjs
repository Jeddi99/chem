/**
 * Probe H1 (QA Dev 3): หลายแท็บเขียน mock-store พร้อมกัน ต้องไม่มีระเบียนหาย
 * เรียก mockStore.saveAttempt()/saveExamDraft() ตัวจริงของแอป (ผ่านตะขอ window.__chemcraftMock ที่เปิดด้วยธง localStorage
 * "chemcraft:expose-mock"=1) ไม่ได้คัดลอกรูปแบบมาจำลอง — Chrome จริง context เดียว N แท็บ แต่ละแท็บบันทึกครั้งที่ทำ ROUNDS รอบ
 * (id ไม่ซ้ำ) + อัปเดตร่างข้อสอบของตัวเองทุกรอบ แล้วนับระเบียนในฐาน
 *
 * ใช้:  BASE_URL=http://localhost:3400 node e2e/probe-mock-multitab.mjs
 * ตัวแปร: TABS=3  ROUNDS=200  SLEEP_MS=3 (0 = ยิงติดกันไม่เว้น)  MODE=
 *           locked        (ค่าเริ่มต้น) ใช้ store จริง (Web Locks + ระเบียนแยกคีย์)
 *           fallback      บังคับให้ไม่มี navigator.locks → ทดสอบทางสำรอง (คิวในแท็บ + กุญแจเช่าใน localStorage)
 *           control-blob  ตัวควบคุม (ไม่ใช่โค้ดแอป): อ่าน-แก้-เขียนก้อน JSON คีย์เดียวแบบเดิมของ QA — ต้อง "หาย" เพื่อพิสูจน์ว่าเบราว์เซอร์/probe ไวพอ
 *           control-blob-locks  ตัวควบคุม: ก้อนคีย์เดียวเดิม + Web Locks (ทดลองรอบแรกของ Dev: ล็อกอย่างเดียวไม่พอ — ต้อง "หาย")
 * ออกด้วยรหัส 1 ถ้ามีระเบียนหาย (โหมด control-*: ออก 0 ถ้าหายจริง = probe ไวพอ)
 */
import { launch, BASE } from "./helpers.mjs";

const TABS = Number(process.env.TABS || 3);
const ROUNDS = Number(process.env.ROUNDS || process.env.N || 200);
const SLEEP_MS = Number(process.env.SLEEP_MS ?? 3);
const MODE = process.env.MODE || "locked";
const CONTROL = MODE.startsWith("control-");

const browser = await launch();
const ctx = await browser.newContext();
await ctx.addInitScript(
  ({ mode }) => {
    try {
      localStorage.setItem("chemcraft:expose-mock", "1");
    } catch {}
    if (mode === "fallback") {
      // จำลองเบราว์เซอร์ที่ไม่มี Web Locks
      Object.defineProperty(Navigator.prototype, "locks", { get: () => undefined, configurable: true });
    }
  },
  { mode: MODE },
);
const pages = [];
for (let i = 0; i < TABS; i++) pages.push(await ctx.newPage());
await Promise.all(pages.map((p) => p.goto(BASE + "/")));
await Promise.all(pages.map((p) => p.waitForFunction(() => !!window.__chemcraftMock, null, { timeout: 30000 })));

const lockMode = await pages[0].evaluate(() => window.__chemcraftMock.mockLockMode());
const ua = await pages[0].evaluate(() => navigator.userAgent);
console.log(`[probe] BASE=${BASE} TABS=${TABS} ROUNDS=${ROUNDS} SLEEP_MS=${SLEEP_MS} MODE=${MODE} lockMode=${lockMode}\n[probe] ${ua}`);

// เตรียมห้อง + ผู้เล่นคนละแท็บ (ผู้เล่นเข้าห้องพร้อมกันจากทุกแท็บ — การเข้าห้องก็ต้องไม่ทับกัน)
await pages[0].evaluate(() => {
  const { mockInternals } = window.__chemcraftMock;
  mockInternals.writeDb({ v: 1, seq: 0, rooms: {}, players: {}, attempts: {}, exams: {} });
  localStorage.removeItem("qa:race");
});
const room = await pages[0].evaluate(async () => {
  const r = await window.__chemcraftMock.mockStore.teacher.createRoom("probe");
  return { id: r.id, pin: r.pin };
});
const sessions = await Promise.all(
  pages.map((p, k) =>
    p.evaluate(
      async ({ pin, k }) => {
        const r = await window.__chemcraftMock.mockStore.joinRoom({ pin, studentNumber: k + 1, deviceToken: `probe-dev-${k}` });
        if (!r.ok) throw new Error("join failed " + r.reason);
        return r.session;
      },
      { pin: room.pin, k },
    ),
  ),
);
const joined = await pages[0].evaluate((id) => window.__chemcraftMock.mockStore.getRoom(id).then((r) => r.joinedCount), room.id);
console.log(`[probe] room=${room.id} pin=${room.pin} เข้าห้องพร้อมกัน ${joined}/${TABS}`);
await pages[0].evaluate(() => localStorage.setItem("qa:race", JSON.stringify({ attempts: {}, exam: {} })));

const t0 = Date.now();
await Promise.all(
  pages.map((p, k) =>
    p.evaluate(
      async ({ session, k, ROUNDS, SLEEP_MS, MODE }) => {
        const { mockStore, mockLockMode } = window.__chemcraftMock;
        for (let i = 0; i < ROUNDS; i++) {
          const attempt = {
            id: `probe-${k}-${i}`,
            roomId: session.roomId,
            player: { classroom: session.classroom, studentNumber: session.studentNumber },
            mission: 1,
            attemptNo: i + 1,
            inProgress: true,
            status: "incomplete",
            result: null,
            startedAtMs: Date.now(),
            endedAtMs: null,
            durationSec: null,
            actions: [],
          };
          const answers = Array.from({ length: i + 1 }, (_, j) => ({ itemId: `Q${j}`, optionId: "a" }));
          if (MODE.startsWith("control-blob")) {
            // รูปแบบเดิมของ mock-store: อ่านทั้งก้อน → แก้ → เขียนทั้งก้อนคีย์เดียว (ไม่ใช่โค้ดแอป)
            const body = () => {
              const db = JSON.parse(localStorage.getItem("qa:race"));
              db.attempts[attempt.id] = attempt;
              db.exam[k] = { cursor: i, answers };
              localStorage.setItem("qa:race", JSON.stringify(db));
            };
            if (MODE === "control-blob-locks") await navigator.locks.request("probe-control", async () => body());
            else body();
          } else {
            await mockStore.saveAttempt(session, attempt);
            await mockStore.saveExamDraft(session, "pre", { startedAtMs: 1, cursor: i, answers });
          }
          if (SLEEP_MS > 0) await new Promise((r) => setTimeout(r, SLEEP_MS));
        }
        void mockLockMode;
      },
      { session: sessions[k], k, ROUNDS, SLEEP_MS, MODE },
    ),
  ),
);
const ms = Date.now() - t0;
await new Promise((r) => setTimeout(r, 500));
const final = await pages[0].evaluate((control) => {
  if (control) {
    const db = JSON.parse(localStorage.getItem("qa:race"));
    return { attemptIds: Object.keys(db.attempts), exams: Object.fromEntries(Object.entries(db.exam).map(([k, e]) => [k, e.cursor])) };
  }
  const db = window.__chemcraftMock.mockInternals.readDb();
  const exams = {};
  for (const [key, e] of Object.entries(db.exams)) exams[key.split("|")[1] - 1] = e.cursor;
  return { attemptIds: Object.keys(db.attempts), exams };
}, CONTROL);
const have = new Set(final.attemptIds);
const perTab = [];
let lost = 0;
for (let k = 0; k < TABS; k++) {
  let l = 0;
  for (let i = 0; i < ROUNDS; i++) if (!have.has(`probe-${k}-${i}`)) l++;
  perTab.push(l);
  lost += l;
}
const examBad = [];
for (let k = 0; k < TABS; k++) if (final.exams[k] !== ROUNDS - 1) examBad.push(`แท็บ ${k}: cursor ล่าสุด ${final.exams[k]} (ควรเป็น ${ROUNDS - 1})`);
const leftover = await pages[0].evaluate(() => localStorage.getItem("chemcraft:mock:lease"));
console.log(
  `[probe] ใช้เวลา ${ms} ms · ครั้งที่ทำในฐาน ${final.attemptIds.length}/${TABS * ROUNDS} · หายต่อแท็บ ${JSON.stringify(perTab)} · หายรวม ${lost} จาก ${TABS * ROUNDS} · ร่างข้อสอบถอยหลัง/หาย ${examBad.length}/${TABS} ${examBad.join("; ")} · กุญแจเช่าค้าง=${leftover ?? "ไม่มี"}`,
);
await browser.close();
const ok = lost === 0 && examBad.length === 0;
if (CONTROL) {
  console.log(!ok ? "[probe] CONTROL OK: ก้อนคีย์เดียว = ระเบียนหายจริง (probe จับบั๊กได้)" : "[probe] CONTROL WEAK: ก้อนคีย์เดียวไม่หาย — probe ไม่ไวพอ");
  process.exit(!ok ? 0 : 1);
}
console.log(ok ? `[probe] PASS: 0 จาก ${TABS * ROUNDS} หาย, ร่างข้อสอบล่าสุดครบทุกแท็บ` : `[probe] FAIL: หาย ${lost} จาก ${TABS * ROUNDS}, ร่างข้อสอบผิด ${examBad.length}`);
process.exit(ok ? 0 : 1);
