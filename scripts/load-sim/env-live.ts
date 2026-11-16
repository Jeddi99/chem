/**
 * โหมดเวลาจริง: ยิงไปยังแอปจริงทาง HTTP (RemoteStore ของจริงทุกตัว) — ใช้ได้ 2 แบบ
 *  --env supabase   แอปที่รัน `next start` ต่อ Supabase จริง (ต้องมี BASE_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SIM_TEACHER_CODE)
 *                   Realtime จริงผ่าน supabase-js: นับกริ่งที่ "ผู้รับแต่ละคนได้รับจริง" เป็น doorbell-fanout
 *                   ⚠ ยังไม่ได้ทดสอบกับ Supabase จริง (ยังไม่มีบัญชี) — โค้ดส่วนนี้ผ่านการตรวจชนิดและทดสอบเส้นทางเดียวกันกับ local-pg เท่านั้น
 *  --env local-pg   ตรวจเส้นทางเดียวกันแบบไม่ต้องมี Supabase: เซิร์ฟเวอร์ HTTP ในโปรเซสที่ใช้ route handler จริง (src/server/http.ts) + PgStore + PostgreSQL ในเครื่อง
 *                   (TEST_DATABASE_URL) กริ่งผ่านบัสในโปรเซสแทน Supabase Realtime — ใช้ดูว่า HTTP/SQL ทนโหลดผู้เล่นจำนวนมากพร้อมกันได้ไหม
 * เวลาจริง: ระยะเวลาของครูตามตัว --lesson-scale (ค่าเริ่มต้น 0.1 = คาบ ~5 นาที) และเวลาคิดของผู้เล่นคูณ --pace (ค่าเริ่มต้น = lesson-scale)
 * ข้อจำกัด: ค่าคงที่ของ RemoteStore (throttle 5 วินาที, polling 12±3 วินาที) ไม่ย่อตาม → อัตราต่อวินาทีสูงกว่าคาบจริง (ใช้เป็นการทดสอบความทนทาน/จุดพีค ไม่ใช่ค่าเฉลี่ยจริง)
 */
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";
import type { MissionId } from "@/core";
import { RemoteStore } from "@/store/remote-store";
import type { GameStore, ProjectorView, RoomState } from "@/store/types";
import { ConnectionCounter, Meter } from "./rate";
import { buildReport } from "./report";
import type { Report } from "./report";
import type { Cli } from "./run";
import { runScenario } from "./sim";
import type { SimEnv, SimOptions, TeacherDriver } from "./sim";

const PROGRESS_OPS = new Set(["saveAttempt", "saveExamDraft", "submitExam"]);
const sleepReal = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

type BellConnector = (roomId: string, onBell: () => void, isStopped: () => boolean) => (() => void) | Promise<() => void>;

interface LiveConfig {
  label: string;
  baseUrl: string;
  teacherCode: string;
  supabase: { url: string; anonKey: string } | null;
  /** ตัวเชื่อมกริ่งแทน supabase-js (local-pg) — ถ้าไม่ระบุและมี supabase ใช้ supabase-js ของจริง */
  bell?: { connect: BellConnector; onBellSent?: () => void };
  notes: string[];
}

function parseCookie(res: Response): string | null {
  const list = (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  const raw = list.length ? list : (res.headers.get("set-cookie") ?? "").split(/,(?=\s*cc_teacher=)/);
  for (const c of raw) {
    const m = /(cc_teacher=[^;]+)/.exec(c);
    if (m) return m[1];
  }
  return null;
}

async function runLive(cfg: LiveConfig, scenarioOpts: SimOptions, shared: { meter: Meter; connections: ConnectionCounter }): Promise<Report> {
  const { meter, connections } = shared;
  let cookie: string | null = null;

  async function teacherCall<T>(op: string, args: unknown[]): Promise<T> {
    meter.add("teacher-http", Date.now(), 1, `teacher:${op}`);
    const res = await fetch(`${cfg.baseUrl}/api/teacher/op`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie ?? "" }, body: JSON.stringify({ op, args }) });
    const j = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; message?: string } | null;
    if (!res.ok || !j?.ok) throw new Error(`คำสั่งครู ${op} ล้มเหลว (${res.status}): ${j?.message ?? ""}`);
    return j.result as T;
  }

  // ล็อกอินครู
  const login = await fetch(`${cfg.baseUrl}/api/teacher/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: cfg.teacherCode }) });
  if (!login.ok) throw new Error(`ล็อกอินครูไม่สำเร็จ (${login.status}) — ตรวจ SIM_TEACHER_CODE/TEACHER_CODE ของเซิร์ฟเวอร์`);
  cookie = parseCookie(login);
  if (!cookie) throw new Error("ไม่ได้รับคุกกี้เซสชันครูจากเซิร์ฟเวอร์");

  const fetchImpl = (async (url: unknown, init?: RequestInit) => {
    const { op } = JSON.parse(String(init?.body ?? "{}")) as { op: string };
    meter.add(PROGRESS_OPS.has(op) ? "progress-http" : "read-http", Date.now(), 1, `http:${op}`);
    return fetch(`${cfg.baseUrl}${String(url)}`, init);
  }) as unknown as typeof fetch;

  const countSent = () => {
    cfg.bell?.onBellSent?.();
  };

  /** ตัวเชื่อมกริ่ง: local-pg = บัสในโปรเซส; supabase = supabase-js จริง (นับกริ่งที่ได้รับ) */
  const connectBell: BellConnector | undefined = cfg.bell
    ? cfg.bell.connect
    : cfg.supabase
      ? async (roomId, onBell, isStopped) => {
          const sb = cfg.supabase!;
          const { createClient } = await import("@supabase/supabase-js");
          if (isStopped()) return () => undefined;
          const client = createClient(sb.url, sb.anonKey, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 2 } } });
          const channel = client.channel(`room:${roomId}`, { config: { broadcast: { self: false } } });
          channel.on("broadcast", { event: "rev" }, () => {
            meter.add("doorbell-fanout", Date.now(), 1, "realtime:broadcast-received");
            onBell();
          });
          channel.subscribe();
          const close = connections.open(Date.now());
          return () => {
            close();
            void client.removeChannel(channel);
          };
        }
      : undefined;

  const teacher: TeacherDriver = {
    createRoom: (classroom) => teacherCall<RoomState>("createRoom", [classroom]),
    async openNextPhase(roomId) {
      const r = await teacherCall<RoomState>("openNextPhase", [roomId]);
      countSent();
      return r;
    },
    async startClosing(roomId, mission: MissionId) {
      const r = await teacherCall<RoomState>("startClosing", [roomId, mission]);
      countSent();
      return r;
    },
    async setProjectorView(roomId, view: ProjectorView) {
      const r = await teacherCall<RoomState>("setProjectorView", [roomId, view]);
      countSent();
      return r;
    },
    async pollTeacherPage(roomId, kind) {
      await teacherCall(kind === "control" ? "getSnapshot" : "getProjectorState", [roomId]);
    },
  };

  const env: SimEnv = {
    kind: cfg.label,
    now: () => Date.now(),
    sleep: sleepReal,
    every: (ms, fn) => {
      const id = setInterval(fn, ms);
      return () => clearInterval(id);
    },
    meter,
    connections,
    teacher,
    makeStore: (): GameStore => new RemoteStore({ supabase: cfg.supabase, fetchImpl, now: () => Date.now(), connectBell }),
  };

  const wall0 = performance.now();
  const result = await runScenario(env, scenarioOpts);
  const wallSec = (performance.now() - wall0) / 1000;
  return buildReport({ env: cfg.label, timeMode: "(เวลาจริง)", opts: scenarioOpts, result, meter, connections, wallSec, events: null, observersPerRoom: 2, notes: cfg.notes });
}

/** ปรับค่าเวลาสำหรับโหมดเวลาจริง: ถ้าไม่ได้ระบุ --lesson-scale ให้ย่อคาบเหลือ 0.1 (เวลาคิดของผู้เล่นย่อตาม ยกเว้นระบุ --pace เอง) */
function realTimeOptions(cli: Cli, argv: string[]): SimOptions {
  const has = (n: string) => argv.includes(`--${n}`) || argv.some((a) => a.startsWith(`--${n}=`));
  const o = cli.opts;
  if (has("lesson-scale")) {
    const i = argv.indexOf("--lesson-scale");
    const k = Number(i >= 0 ? argv[i + 1] : argv.find((a) => a.startsWith("--lesson-scale="))?.split("=")[1]) || 1;
    return has("pace") ? o : { ...o, pace: k };
  }
  const k = 0.1;
  return {
    ...o,
    pace: has("pace") ? o.pace : k,
    lesson: { ...o.lesson, lobbyS: o.lesson.lobbyS * k, joinWindowS: Math.min(o.lesson.joinWindowS * k, o.lesson.lobbyS * k * 0.7), preS: o.lesson.preS * k, missionS: o.lesson.missionS.map((x) => x * k) as SimOptions["lesson"]["missionS"], postS: o.lesson.postS * k },
  };
}

const NOTES_LIVE = [
  "เวลาจริง: ค่าคงที่ของ RemoteStore (throttle 5 วินาที, polling 12±3 วินาที, jitter หลังกริ่ง 0-3 วินาที) ไม่ย่อตามคาบที่ย่อ → อัตราต่อวินาทีสูงกว่าคาบจริง ใช้เป็นการทดสอบความทนทาน/จุดพีค",
  "เวลาคิดของผู้เล่น/ลำดับการกระทำเป็นข้อสมมติ ไม่ได้วัดจากนักเรียนจริง",
];

export async function runSupabase(cli: Cli, argv: string[] = process.argv.slice(2)): Promise<Report> {
  const need = ["BASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SIM_TEACHER_CODE"].filter((k) => !process.env[k]);
  if (need.length) throw new Error(`โหมด supabase ต้องตั้ง ENV: ${need.join(", ")} (BASE_URL = แอปที่รัน next start ต่อ Supabase จริง; SIM_TEACHER_CODE = TEACHER_CODE ของแอปนั้น) — ยังไม่ได้ทดสอบกับ Supabase จริง`);
  return runLive(
    {
      label: "supabase (เวลาจริง · HTTP ไป BASE_URL + Realtime จริง) — ยังไม่ได้ทดสอบกับ Supabase จริง",
      baseUrl: process.env.BASE_URL!.replace(/\/+$/, ""),
      teacherCode: process.env.SIM_TEACHER_CODE!,
      supabase: { url: process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/+$/, ""), anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
      notes: [...NOTES_LIVE, "doorbell-send ในโหมดนี้นับโดยประมาณจากคำสั่งครูที่เปลี่ยนสถานะ (ไม่รวมการปิดด่านอัตโนมัติ); doorbell-fanout นับจากกริ่งที่ผู้รับแต่ละคนได้รับจริงผ่าน supabase-js", "ยังไม่ได้ทดสอบกับ Supabase จริง"],
    },
    realTimeOptions(cli, argv),
    { meter: new Meter(Date.now()), connections: new ConnectionCounter() },
  );
}

// ───────── local-pg: เซิร์ฟเวอร์ HTTP ในโปรเซส + route handler จริง + PgStore + PostgreSQL ในเครื่อง ─────────
const SUPABASE_DIR = fileURLToPath(new URL("../../supabase/", import.meta.url));

export async function runLocalPg(cli: Cli, argv: string[] = process.argv.slice(2)): Promise<Report> {
  const base = process.env.TEST_DATABASE_URL;
  if (!base) throw new Error("โหมด local-pg ต้องตั้ง TEST_DATABASE_URL เช่น postgres://postgres@127.0.0.1:54329/postgres");
  const { Pool } = await import("pg");
  const dbName = `chemcraft_sim_${Date.now().toString(36)}_${randomBytes(3).toString("hex")}`;
  const admin = new Pool({ connectionString: base, max: 1 });
  await admin.query(`create database ${dbName}`);
  await admin.end();
  const url = new URL(base);
  url.pathname = `/${dbName}`;
  const pool = new Pool({ connectionString: url.toString(), max: 5 }); // เท่าค่าของ getPgStore (1 อินสแตนซ์เซิร์ฟเวอร์)
  await pool.query(readFileSync(`${SUPABASE_DIR}tests/00-emulate-supabase-roles.sql`, "utf8"));
  for (const f of readdirSync(`${SUPABASE_DIR}migrations`).filter((x) => x.endsWith(".sql")).sort()) await pool.query(readFileSync(`${SUPABASE_DIR}migrations/${f}`, "utf8"));

  process.env.TEACHER_CODE = "load-sim-teacher-code";
  process.env.TEACHER_SESSION_SECRET = randomBytes(24).toString("hex");
  for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_DB_URL"]) delete process.env[k]; // ไม่ส่งกริ่งออกเน็ตจริง

  const { PgStore } = await import("@/server/pg-store");
  const { handlePlayerOp, handleTeacherLogin, handleTeacherOp } = await import("@/server/http");
  type Bus = Map<string, Set<() => void>>;
  const bus: Bus = new Map();
  const meter = new Meter(Date.now());
  const connections = new ConnectionCounter();
  const store = new PgStore(pool as never, {
    onRoomChanged: (roomId) => {
      const subs = bus.get(roomId);
      meter.add("doorbell-send", Date.now(), 1, "realtime:broadcast-in");
      meter.add("doorbell-fanout", Date.now(), subs?.size ?? 0, "realtime:broadcast-delivered");
      if (subs) for (const h of [...subs]) h();
    },
  });

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      const request = new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: req.method === "GET" ? undefined : Buffer.concat(chunks) });
      const path = new URL(request.url).pathname;
      const response =
        path === "/api/play" ? await handlePlayerOp(request, async () => store) : path === "/api/teacher/login" ? await handleTeacherLogin(request) : path === "/api/teacher/op" ? await handleTeacherOp(request, async () => store) : new Response("not found", { status: 404 });
      const out: Record<string, string | string[]> = {};
      response.headers.forEach((v, k) => {
        if (k !== "set-cookie") out[k] = v;
      });
      const sc = (response.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.();
      if (sc?.length) out["set-cookie"] = sc;
      res.writeHead(response.status, out);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (e) {
      res.writeHead(500);
      res.end(String(e));
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;

  try {
    const report = await runLive(
      {
        label: "local-pg (เวลาจริง · HTTP ในโปรเซส + route handler จริง + PgStore + PostgreSQL ในเครื่อง · กริ่งผ่านบัสในโปรเซส)",
        baseUrl: `http://127.0.0.1:${port}`,
        teacherCode: process.env.TEACHER_CODE!,
        supabase: null,
        bell: {
          connect: (roomId, onBell) => {
            let subs = bus.get(roomId);
            if (!subs) bus.set(roomId, (subs = new Set()));
            subs.add(onBell);
            const close = connections.open(Date.now());
            return () => {
              subs!.delete(onBell);
              close();
            };
          },
        },
        notes: [...NOTES_LIVE, "เซิร์ฟเวอร์: node:http ในโปรเซสเดียวกับตัวจำลอง (แบ่ง CPU กัน) ใช้ route handler จริงและ PgStore + pool ขนาด 5 ต่อ PostgreSQL ในเครื่อง ไม่ใช่ Vercel/Supabase", "กริ่ง: บัสในโปรเซส (1 ข้อความเข้า + 1 ต่อผู้รับ) ไม่ใช่ Supabase Realtime"],
      },
      realTimeOptions(cli, argv),
      { meter, connections },
    );
    return report;
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    await pool.end();
  }
}
