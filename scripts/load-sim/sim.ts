/**
 * สถานการณ์จำลองคาบเรียนของผู้เล่น/ครู/จอโปรเจกเตอร์ (ไม่ขึ้นกับว่าข้างหลังเป็น mock หรือ Supabase — ใช้ผ่าน SimEnv)
 *
 * ผู้เล่นแต่ละคนใช้ GameStore จริง (RemoteStore: throttle บันทึกความคืบหน้า, แคชอันดับ, polling 12±3 วินาที, jitter หลังกริ่ง)
 * และเรียกเมธอดตามรูปแบบเดียวกับหน้าจอนักเรียนจริง (ดู README ส่วน "รูปแบบการเรียก"):
 *   - Play: subscribeRoom + validateSession ทุก validateEveryMs (ในโค้ดจริง = 3 วินาที)
 *   - StudentProvider: ทุกครั้งที่สถานะห้องเปลี่ยน (phase|ด่านปิด|นับถอยหลัง) → listMyAttempts + getStandings; ทุกครั้งที่บันทึก → saveAttempt แล้ว getStandings
 *   - ด่าน: เข้าด่าน → listMyAttempts → saveAttempt (ครั้งใหม่ ส่งทันที) → ทุกการกระทำ saveAttempt; จบ → saveAttempt (inProgress=false ส่งทันที)
 *   - สอบ: getExamState → saveExamDraft (เริ่ม, เลือกคำตอบทุกข้อ, เลื่อนข้อ) → submitExam
 * ค่าเวลาคิดของคนเป็นข้อสมมติ (ปรับได้ด้วย pace) ไม่ได้วัดจากนักเรียนจริง
 */
import type { LabAction, MissionId } from "@/core";
import { calc2, calc34, dilActions, s1Actions, s2Actions } from "@/core/test-helpers";
import { abandonAttempt, createAttempt, finishAttempt, nextAttemptNo, recordAction, withCalc, withUi } from "@/student/attempts";
import type { ExamPhaseId, GameStore, PlayerSession, ProjectorView, RoomState, StoredAttempt } from "@/store/types";
import type { ConnectionCounter, Meter } from "./rate";
import { makeRng } from "./vclock";

export interface TeacherDriver {
  createRoom(classroom: string): Promise<RoomState>;
  openNextPhase(roomId: string): Promise<RoomState>;
  startClosing(roomId: string, mission: MissionId): Promise<RoomState>;
  setProjectorView(roomId: string, view: ProjectorView): Promise<RoomState>;
  /** อ่านข้อมูลหน้าครู/จอโปรเจกเตอร์ (นับเป็น teacher-http) */
  pollTeacherPage(roomId: string, kind: "control" | "projector"): Promise<void>;
}

export interface SimEnv {
  readonly kind: string;
  now(): number;
  sleep(ms: number): Promise<void>;
  /** ทำซ้ำทุก ms คืนฟังก์ชันหยุด */
  every(ms: number, fn: () => void): () => void;
  readonly meter: Meter;
  readonly connections: ConnectionCounter;
  /** สร้าง GameStore (RemoteStore) ของผู้เล่น/หน้าครู/จอโปรเจกเตอร์ */
  makeStore(role: "player" | "observer"): GameStore;
  readonly teacher: TeacherDriver;
}

export interface SimOptions {
  players: number;
  /** ผู้เล่นต่อห้อง (ห้องจุ 60 — ใช้ 50 ตามโจทย์) */
  perRoom: number;
  seed: number;
  /** ช่วงที่ Play เรียก validateSession (ms) — ในโค้ดจริง 3000; 0 = ไม่เรียก */
  validateEveryMs: number;
  /** ห้องหลังจากห้องแรกเริ่มช้ากว่ากันกี่วินาที (0 = ครูทุกห้องกดพร้อมกัน = กรณีแย่สุด) */
  staggerRoomsS: number;
  /** (โหมด mock) ระยะห่างกริ่งของตัวจำกัดกริ่งบนเซิร์ฟเวอร์ (ms) — 1000 = ค่าที่โค้ดจริงใช้ (เซิร์ฟเวอร์ตัวเดียวรับคำสั่งครูทุกห้อง); 0 = ไม่มีตัวจำกัดร่วมกัน (กรณีแย่สุดบน serverless ที่คำสั่งครูสองห้องตกคนละอินสแตนซ์ — ตัวจำกัดอยู่ในหน่วยความจำของอินสแตนซ์เดียว) */
  bellSpacingMs: number;
  /** ตัวคูณเวลาคิดของผู้เล่น (1 = ค่าตั้งต้น, 0.5 = เร็วขึ้นสองเท่า) */
  pace: number;
  /** หน่วงก่อนเริ่มทำหลังเห็นขั้นใหม่ (วินาที ช่วงต่ำสุด-สูงสุด) — 0,0 = ทันทีตามโค้ดจริง (effect เมื่อ mount) */
  startDelayS: [number, number];
  lesson: {
    /** เวลารอผู้เล่นเข้าห้องก่อนครูเปิดสอบก่อน (วินาที) และช่วงที่ผู้เล่นทยอยเข้า */
    lobbyS: number;
    joinWindowS: number;
    preS: number;
    missionS: [number, number, number, number];
    postS: number;
    /** รอหลังนับถอยหลัง 30 วินาทีก่อนกดเปิดขั้นถัดไป */
    afterCountdownS: number;
  };
}

export const DEFAULT_OPTIONS: SimOptions = {
  players: 100,
  perRoom: 50,
  seed: 1,
  validateEveryMs: 3000,
  staggerRoomsS: 0,
  bellSpacingMs: 1000,
  pace: 1,
  startDelayS: [0, 0],
  lesson: { lobbyS: 150, joinWindowS: 100, preS: 510, missionS: [240, 540, 420, 420], postS: 510, afterCountdownS: 33 },
};

export interface Mark {
  /** วินาทีนับจากเริ่ม */
  sec: number;
  room: number;
  what: string;
}

export interface SimResult {
  marks: Mark[];
  playersJoined: number;
  playersFinished: number;
  attemptsSaved: number;
  /** จำนวนข้อมูลสรุปการเล่นของผู้เล่น (ไว้ตรวจว่าเล่นจริง) */
  completedAttempts: number;
  redoAttempts: number;
  examsSubmitted: number;
  durationSec: number;
}

type Rng = () => number;
const between = (rng: Rng, lo: number, hi: number) => lo + rng() * (hi - lo);

const PHASE_LABEL: Record<string, string> = { pretest: "pre", posttest: "post" };

// ───────── แผนการเล่นของผู้เล่นต่อด่าน ─────────
interface Plan {
  actions: LabAction[];
  calc: ReturnType<typeof calc2> | null;
  calcCommits: number;
}

function planFor(mission: MissionId, rng: Rng): Plan {
  const roll = rng();
  const flawed = roll >= 0.65 && roll < 0.92;
  const overshoot = roll >= 0.92;
  let actions: LabAction[];
  if (mission === 1) actions = s1Actions({ with: flawed ? "beaker" : "pipette" });
  else if (mission === 2) actions = s2Actions({ funnel: !flawed || rng() < 0.5, rinseRod: !flawed || rng() < 0.5, finalLevel: overshoot ? 130 : 100 });
  else actions = dilActions(mission, { with: flawed ? "beaker" : "pipette", finalLevel: overshoot ? 130 : 100 });
  const calc = mission === 1 ? null : mission === 2 ? calc2(flawed && rng() < 0.4 ? 2.5 : 2.3) : calc34(mission);
  return { actions, calc, calcCommits: mission === 1 ? 0 : Math.round(between(rng, 4, 9)) };
}

/** ผู้เล่นหนึ่งคน */
class Bot {
  private readonly rng: Rng;
  private readonly store: GameStore;
  private session!: PlayerSession;
  private room: RoomState | null = null;
  private sig = "";
  private waiters: Array<{ pred: (r: RoomState) => boolean; resolve: () => void }> = [];
  private unsub?: () => void;
  private stopValidate?: () => void;
  completed = 0;
  redo = 0;
  saves = 0;
  exams = 0;
  joined = false;

  constructor(
    private readonly env: SimEnv,
    private readonly opts: SimOptions,
    private readonly pin: string,
    readonly studentNumber: number,
    seed: number,
  ) {
    this.rng = makeRng(seed);
    this.store = env.makeStore("player");
  }

  /** กิจกรรมที่กำลังทำอยู่ (ขั้นของห้อง + ด่าน) — คนคิดอยู่กลางคันแล้วครูเปลี่ยนขั้น จอเปลี่ยนทันที (ไม่ต้องรอคิดจบ) */
  private act: { phase: string; mission?: MissionId } | null = null;

  /** คิด/รอ lo-hi วินาที (คูณ pace) — คืน false ถ้าระหว่างรอกิจกรรมนี้จบไปแล้ว (ขั้นเปลี่ยน/ด่านถูกปิด) */
  private async think(lo: number, hi: number): Promise<boolean> {
    const ms = between(this.rng, lo, hi) * this.opts.pace * 1000;
    const act = this.act;
    if (!act) {
      await this.env.sleep(ms);
      return true;
    }
    await Promise.race([this.env.sleep(ms), this.waitFor((r) => !this.aliveIn(r, act))]);
    return this.room !== null && this.aliveIn(this.room, act);
  }
  private aliveIn(r: RoomState, act: { phase: string; mission?: MissionId }): boolean {
    return r.phase === act.phase && (act.mission === undefined || !r.closedMissions.includes(act.mission));
  }

  private notify() {
    if (!this.room) return;
    const r = this.room;
    const rest: typeof this.waiters = [];
    for (const w of this.waiters) {
      if (w.pred(r)) w.resolve();
      else rest.push(w);
    }
    this.waiters = rest;
  }
  private waitFor(pred: (r: RoomState) => boolean): Promise<void> {
    if (this.room && pred(this.room)) return Promise.resolve();
    return new Promise((resolve) => void this.waiters.push({ pred, resolve }));
  }

  /** StudentProvider: อ่านครั้งที่ทำ + อันดับใหม่ */
  private async providerReload() {
    try {
      await this.store.listMyAttempts(this.session);
      await this.store.getStandings(this.session);
    } catch {
      /* ไม่เป็นไร นับคำขอไปแล้ว */
    }
  }

  /** ctx.saveAttempt ของ StudentProvider: บันทึกแล้วอ่านอันดับ */
  private async commit(a: StoredAttempt): Promise<void> {
    this.saves += 1;
    try {
      await this.store.saveAttempt(this.session, a);
      await this.store.getStandings(this.session);
    } catch {
      /* นับคำขอแล้ว */
    }
  }

  async run(): Promise<void> {
    // ทยอยเข้าห้อง
    await this.env.sleep(between(this.rng, 1, this.opts.lesson.joinWindowS) * 1000);
    const preview = await this.store.findRoomByPin(this.pin);
    if (!preview) return;
    const token = `sim-device-${this.pin}-${this.studentNumber}-${Math.floor(this.rng() * 1e9)}`;
    const j = await this.store.joinRoom({ pin: this.pin, studentNumber: this.studentNumber, deviceToken: token });
    if (!j.ok) return;
    this.session = j.session;
    this.joined = true;

    // Play: subscribeRoom + validateSession เป็นระยะ
    this.unsub = this.store.subscribeRoom(this.session.roomId, (r) => {
      if (!r) return;
      this.room = r;
      const sig = `${r.phase}|${r.closedMissions.join(",")}|${r.closing ? r.closing.mission : "-"}`;
      if (sig !== this.sig) {
        this.sig = sig;
        void this.providerReload();
      }
      this.notify();
    });
    if (this.opts.validateEveryMs > 0) this.stopValidate = this.env.every(this.opts.validateEveryMs, () => void this.store.validateSession(this.session).catch(() => undefined));

    const handled = new Set<string>();
    for (;;) {
      this.act = null;
      await this.waitFor((r) => r.phase !== "lobby" && !handled.has(r.phase));
      const phase = this.room!.phase;
      if (phase === "closed") break;
      handled.add(phase);
      const mission = phase.startsWith("mission-") ? (Number(phase.slice(-1)) as MissionId) : undefined;
      this.act = { phase, mission };
      const [lo, hi] = this.opts.startDelayS;
      if (hi <= 0 || (await this.think(lo / this.opts.pace, hi / this.opts.pace))) {
        if (phase === "pretest" || phase === "posttest") await this.doExam(PHASE_LABEL[phase] as ExamPhaseId);
        else await this.doMission(mission!);
      }
      await this.waitFor((r) => r.phase !== phase);
    }
    // FinishScreen
    this.act = null;
    await this.providerReload();
    this.stopValidate?.();
    this.unsub?.();
  }

  private alive(): boolean {
    return this.room !== null && this.act !== null && this.aliveIn(this.room, this.act);
  }

  private async doExam(phase: ExamPhaseId): Promise<void> {
    const state = await this.store.getExamState(this.session, phase);
    if (state.submittedAtMs !== null) return;
    if (!(await this.think(4, 12))) return; // อ่านหน้าชี้แจง
    const startedAt = this.env.now();
    await this.store.saveExamDraft(this.session, phase, { startedAtMs: startedAt, cursor: 0 });
    // Dev 8b: นาฬิกาสอบเป็นของทั้งห้อง (จุดสิ้นสุด = ครูเปิดขั้น + 10 นาที) ไม่ใช่เวลาที่ผู้เล่นกดเริ่ม — เลยจุดนั้นแล้วระบบส่งอัตโนมัติ (เซิร์ฟเวอร์อาจปฏิเสธถ้าเลย 3 วินาที = ไม่นับเป็นความล้ม)
    const endsAt = this.room?.examClock?.endsAtMs ?? startedAt + 10 * 60 * 1000;
    const answers: Array<{ itemId: number; optionId: "a" | "b" | "c" | "d" }> = [];
    for (let q = 0; q < 10; q++) {
      if (!(await this.think(14, 55))) return;
      if (this.env.now() >= endsAt) {
        await this.store.submitExam(this.session, phase, "timeout").catch(() => undefined);
        this.exams += 1;
        return;
      }
      answers.push({ itemId: q + 1, optionId: (["a", "b", "c", "d"] as const)[Math.floor(this.rng() * 4)] });
      await this.store.saveExamDraft(this.session, phase, { answers: [...answers] });
      if (q < 9) {
        if (!(await this.think(0.5, 2))) return;
        await this.store.saveExamDraft(this.session, phase, { cursor: q + 1 });
      }
    }
    if (!(await this.think(5, 15))) return; // หน้าสรุปก่อนส่ง
    await this.store.submitExam(this.session, phase, "player");
    this.exams += 1;
  }

  private async doMission(mission: MissionId): Promise<void> {
    // เข้าด่านครั้งแรก: อ่านครั้งที่ทำ → สร้างครั้งใหม่ (ส่งทันที)
    const fresh = await this.store.listMyAttempts(this.session);
    let attemptNo = nextAttemptNo(fresh, mission);
    let a: StoredAttempt = createAttempt(this.session, mission, attemptNo, this.env.now(), { ui: {} });
    await this.commit(a);
    const maxAttempts = 3;
    for (let n = 0; n < maxAttempts && this.alive(); n++) {
      const plan = planFor(mission, this.rng);
      // ขั้นคำนวณ (ด่าน 2-4): ต่อบล็อกทีละขั้น บันทึกทุกครั้ง
      for (let i = 0; i < plan.calcCommits; i++) {
        if (!(await this.think(5, 14))) return;
        a = withUi(withCalc(a, plan.calc), { calcStep: i });
        await this.commit(a);
      }
      for (const act of plan.actions.filter((x) => x.type !== "finish")) {
        if (!(await this.think(mission === 1 ? 10 : 8, mission === 1 ? 28 : 24))) return;
        a = recordAction(a, act, this.env.now());
        await this.commit(a);
        if (!a.inProgress) break; // เกินขีด → ปิดเป็น redo
        if (this.rng() < 0.4) {
          if (!(await this.think(0.3, 1.5))) return;
          a = withUi(a, { tab: Math.floor(this.rng() * 3) });
          await this.commit(a);
        }
      }
      if (a.inProgress) {
        if (!(await this.think(3, 8))) return;
        a = finishAttempt(a, this.env.now());
        await this.commit(a);
      }
      if (a.status === "completed") this.completed += 1;
      else if (a.status === "redo") this.redo += 1;
      if (!(await this.think(10, 25))) return; // ดูหน้าผล
      const again = a.status === "redo" || this.rng() < (mission === 1 ? 0.1 : 0.22);
      if (!again) return;
      // เริ่มครั้งใหม่ (ปิดครั้งที่ค้างถ้ามี แล้วสร้างครั้งถัดไป)
      if (a.inProgress) await this.commit(abandonAttempt(a, this.env.now()));
      attemptNo += 1;
      a = createAttempt(this.session, mission, attemptNo, this.env.now(), { ui: {} });
      await this.commit(a);
    }
  }
}

/** หน้าครู/จอโปรเจกเตอร์: subscribeRoom + โหลดข้อมูลทุก 4 วินาที (useRoomData) */
async function runObserver(env: SimEnv, roomId: string, kind: "control" | "projector", finished: () => boolean): Promise<void> {
  const store = env.makeStore("observer");
  let busy = false;
  let lastAt = -1e9;
  const run = async () => {
    if (busy || env.now() - lastAt < 700) return;
    busy = true;
    lastAt = env.now();
    try {
      await env.teacher.pollTeacherPage(roomId, kind);
    } finally {
      busy = false;
    }
  };
  void run();
  const unsub = store.subscribeRoom(roomId, () => void run());
  const stop = env.every(4000, () => void run());
  while (!finished()) await env.sleep(5000);
  stop();
  unsub();
}

/** รันสถานการณ์ทั้งคาบ: ห้องหลายห้อง ผู้เล่นรวม opts.players คน */
export async function runScenario(env: SimEnv, opts: SimOptions): Promise<SimResult> {
  const t0 = env.now();
  const marks: Mark[] = [];
  const mark = (room: number, what: string) => marks.push({ sec: (env.now() - t0) / 1000, room, what });
  const roomsCount = Math.ceil(opts.players / opts.perRoom);
  let teachersDone = 0;
  const bots: Bot[] = [];
  const tasks: Array<Promise<unknown>> = [];

  for (let r = 0; r < roomsCount; r++) {
    const inRoom = Math.min(opts.perRoom, opts.players - r * opts.perRoom);
    tasks.push(
      (async () => {
        await env.sleep(r * opts.staggerRoomsS * 1000);
        const room = await env.teacher.createRoom(`ม.4/${r + 1}`);
        mark(r, "สร้างห้อง");
        const roomBots: Bot[] = [];
        for (let i = 0; i < inRoom; i++) {
          const bot = new Bot(env, opts, room.pin, i + 1, opts.seed * 100_003 + r * 1009 + i * 17 + 1);
          roomBots.push(bot);
          bots.push(bot);
        }
        const botRuns = roomBots.map((b) => b.run());
        let roomOver = false;
        // หน้าครู + จอโปรเจกเตอร์ของห้องนี้ (อย่างละ 1 การเชื่อมต่อ)
        const observers = [runObserver(env, room.id, "control", () => roomOver), runObserver(env, room.id, "projector", () => roomOver)];
        const L = opts.lesson;
        await env.sleep(L.lobbyS * 1000);
        await env.teacher.openNextPhase(room.id);
        mark(r, "เปิดสอบก่อน");
        await env.sleep(L.preS * 1000);
        await env.teacher.openNextPhase(room.id);
        mark(r, "เปิดด่าน 1");
        for (const m of [1, 2, 3, 4] as MissionId[]) {
          await env.sleep(L.missionS[m - 1] * 1000);
          await env.teacher.startClosing(room.id, m);
          mark(r, `ปิดด่าน ${m} (เริ่มนับถอยหลัง)`);
          await env.sleep(L.afterCountdownS * 1000);
          await env.teacher.openNextPhase(room.id);
          mark(r, m < 4 ? `เปิดด่าน ${m + 1}` : "เปิดสอบหลัง");
        }
        await env.sleep(L.postS * 1000);
        await env.teacher.setProjectorView(room.id, { mode: "podium", scope: "overall", startedAtMs: env.now() });
        mark(r, "เปิดแท่นรางวัล");
        await env.sleep(20_000);
        await env.teacher.openNextPhase(room.id);
        mark(r, "ปิดห้อง");
        await Promise.all(botRuns);
        roomOver = true;
        await Promise.all(observers);
        teachersDone += 1;
      })(),
    );
  }
  await Promise.all(tasks);
  void teachersDone;
  return {
    marks,
    playersJoined: bots.filter((b) => b.joined).length,
    playersFinished: bots.filter((b) => b.joined).length,
    attemptsSaved: bots.reduce((s, b) => s + b.saves, 0),
    completedAttempts: bots.reduce((s, b) => s + b.completed, 0),
    redoAttempts: bots.reduce((s, b) => s + b.redo, 0),
    examsSubmitted: bots.reduce((s, b) => s + b.exams, 0),
    durationSec: (env.now() - t0) / 1000,
  };
}
