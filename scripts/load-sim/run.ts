/**
 * load-sim: จำลองผู้เล่นทั้งคาบ (สอบก่อน → ด่าน 1-4 → สอบหลัง) แล้วนับข้อความต่อวินาทีเทียบเพดานแผนฟรีของ Supabase
 *
 *   npx tsx scripts/load-sim/run.ts [--players 100] [--env mock|supabase] [...]
 *   npm run load-sim -- --players 100
 *
 * --env mock       เวลาจำลอง ไม่ต้องมีเครือข่าย (ค่าเริ่มต้น)
 * --env supabase   ยิงไปยังแอปที่รันอยู่จริง (BASE_URL) + Realtime จริง — ยังไม่ได้ทดสอบกับ Supabase จริง (ดู README)
 * --env local-pg    เวลาจริง: เซิร์ฟเวอร์ HTTP ในโปรเซส + route handler จริง + PgStore + PostgreSQL ในเครื่อง (TEST_DATABASE_URL) — ตรวจว่า SQL/HTTP ทนโหลด
 *
 * ตัวเลือก: --per-room 50 · --seed 1 · --validate-every-ms 3000 (0 = ปิด) · --stagger-rooms-s 0 · --pace 1 · --start-delay-s 0,0
 *           --lesson-scale 1 (ย่อ/ขยายเวลาที่ครูใช้ต่อขั้น) · --out scripts/load-sim/last-run.json · --no-write · --json
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { createMockEnv } from "./env-mock";
import { buildReport, formatReport } from "./report";
import { DEFAULT_OPTIONS, runScenario } from "./sim";
import type { SimOptions, SimResult } from "./sim";

export interface Cli {
  env: "mock" | "supabase" | "local-pg";
  opts: SimOptions;
  out: string | null;
  json: boolean;
}

const HERE = path.dirname(fileURLToPath(import.meta.url));

export function parseArgs(argv: string[]): Cli {
  const get = (name: string): string | undefined => {
    const i = argv.indexOf(`--${name}`);
    if (i >= 0 && i + 1 < argv.length) return argv[i + 1];
    const eq = argv.find((a) => a.startsWith(`--${name}=`));
    return eq ? eq.slice(name.length + 3) : undefined;
  };
  const num = (name: string, def: number): number => {
    const v = get(name);
    if (v === undefined) return def;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) throw new Error(`--${name} ต้องเป็นตัวเลขไม่ติดลบ (ได้ ${v})`);
    return n;
  };
  const env = (get("env") ?? "mock") as Cli["env"];
  if (env !== "mock" && env !== "supabase" && env !== "local-pg") throw new Error(`--env ต้องเป็น mock, supabase หรือ local-pg (ได้ ${env})`);
  const players = Math.round(num("players", DEFAULT_OPTIONS.players));
  if (players < 1) throw new Error("--players ต้อง ≥ 1");
  const perRoom = Math.round(num("per-room", DEFAULT_OPTIONS.perRoom));
  if (perRoom < 1 || perRoom > 60) throw new Error("--per-room ต้องอยู่ระหว่าง 1-60 (ห้องจุ 60)");
  const scale = num("lesson-scale", 1);
  const sd = (get("start-delay-s") ?? "0,0").split(",").map(Number);
  const L = DEFAULT_OPTIONS.lesson;
  const opts: SimOptions = {
    ...DEFAULT_OPTIONS,
    players,
    perRoom,
    seed: Math.round(num("seed", DEFAULT_OPTIONS.seed)),
    validateEveryMs: num("validate-every-ms", DEFAULT_OPTIONS.validateEveryMs),
    staggerRoomsS: num("stagger-rooms-s", DEFAULT_OPTIONS.staggerRoomsS),
    bellSpacingMs: num("bell-spacing-ms", DEFAULT_OPTIONS.bellSpacingMs),
    pace: num("pace", DEFAULT_OPTIONS.pace) || 1,
    startDelayS: [sd[0] || 0, sd[1] || sd[0] || 0],
    lesson: {
      lobbyS: L.lobbyS * scale,
      joinWindowS: Math.min(L.joinWindowS, L.lobbyS * scale * 0.7),
      preS: L.preS * scale,
      missionS: L.missionS.map((x) => x * scale) as SimOptions["lesson"]["missionS"],
      postS: L.postS * scale,
      afterCountdownS: L.afterCountdownS,
    },
  };
  const outArg = argv.includes("--no-write") ? null : (get("out") ?? path.join(HERE, "last-run.json"));
  return { env, opts, out: outArg, json: argv.includes("--json") };
}

async function runMock(cli: Cli) {
  const env = createMockEnv({ bellSpacingMs: cli.opts.bellSpacingMs });
  const restore = env.install(cli.opts.seed);
  const wall0 = performance.now();
  let result: SimResult | null = null;
  let failure: unknown = null;
  let done = false;
  try {
    void runScenario(env, cli.opts).then(
      (r) => {
        result = r;
        done = true;
      },
      (e) => {
        failure = e;
        done = true;
      },
    );
    await env.clock.runUntil(() => done);
  } finally {
    restore();
  }
  if (failure || !result) throw failure ?? new Error("สถานการณ์ไม่ให้ผลลัพธ์");
  const wallSec = (performance.now() - wall0) / 1000;
  return buildReport({
    env: "mock (เวลาจำลอง · RemoteStore จริง + mock-store แทนเซิร์ฟเวอร์)",
    timeMode: "(เวลาจำลอง)",
    opts: cli.opts,
    result,
    meter: env.meter,
    connections: env.connections,
    wallSec,
    events: env.clock.events,
    observersPerRoom: 2,
    notes: NOTES_MOCK,
  });
}

export const NOTES_MOCK = [
  "เวลาจำลอง: โค้ด RemoteStore ทำงานตามเวลาจำลอง (throttle 5 วินาที, polling 12±3 วินาที, jitter หลังกริ่ง 0-3 วินาที, ครั้งใหม่หน่วงสุ่ม 0-6 วินาที, แคช validateSession 10 วินาที) อัตราคำนวณต่อวินาทีของเวลาจำลอง",
  "เซิร์ฟเวอร์ = mock-store ในโปรเซส (ไม่ใช่ PgStore/PostgreSQL/Vercel): ความหน่วงเครือข่ายและเวลาประมวลผลของเซิร์ฟเวอร์ = 0 ดังนั้นคำขอที่ตามหลังกันจะกระจุกตัวกว่าความเป็นจริงเล็กน้อย",
  "กริ่ง Realtime จำลองเป็น: 1 ข้อความเข้า (REST) + 1 ข้อความต่อผู้รับที่ต่อช่องอยู่ ณ ตอนนั้น ทั้งหมดอยู่ในวินาทีเดียวกัน ไม่ได้วัดจาก Supabase จริง",
  "เวลาคิดของผู้เล่น/ลำดับการกระทำเป็นข้อสมมติ (สุ่มทำซ้ำได้ด้วย seed) ไม่ได้วัดจากนักเรียนจริง; รูปแบบการเรียก GameStore สะท้อนโค้ดหน้านักเรียน ณ ตอนที่เขียน",
  "ห้อง 2 ห้องที่ครูกดพร้อมกันทุกครั้ง (stagger = 0) = กรณีแย่สุด; ใช้ --stagger-rooms-s เพื่อดูผลเมื่อเหลื่อมกัน",
  "ตัวจำกัดกริ่ง (BellLimiter, src/server/broadcast.ts) จำลองเป็นตัวเดียวทั้งโปรเซส (--bell-spacing-ms 1000 = ค่าจริง) = เซิร์ฟเวอร์อินสแตนซ์เดียวรับคำสั่งครูทุกห้อง; บน serverless ตัวจำกัดอยู่ในหน่วยความจำต่ออินสแตนซ์ ถ้าสองห้องตกคนละอินสแตนซ์จะไม่ถูกเว้นระยะ → ดูฉาก --bell-spacing-ms 0",
];

export async function main(argv: string[]): Promise<number> {
  const cli = parseArgs(argv);
  let report;
  if (cli.env === "mock") report = await runMock(cli);
  else {
    const live = await import("./env-live");
    report = cli.env === "supabase" ? await live.runSupabase(cli, argv) : await live.runLocalPg(cli, argv);
  }
  if (cli.json) console.log(JSON.stringify(report, null, 2));
  else console.log(formatReport(report));
  if (cli.out) {
    writeFileSync(cli.out, JSON.stringify(report, null, 2) + "\n");
    if (!cli.json) console.log(`\nบันทึกผลที่ ${path.relative(process.cwd(), cli.out) || cli.out}`);
  }
  return report.allPass ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error("load-sim ล้มเหลว:", e instanceof Error ? e.stack ?? e.message : e);
      process.exit(2);
    },
  );
}
