/**
 * สร้างรายงานจากตัวนับ (ตัวเลขทั้งหมดมาจากการวัดในรอบนั้น ไม่มีค่าที่กรอกเอง) + พิมพ์ตาราง
 */
import { CATEGORIES, GROUPS, LIMITS, verdict } from "./rate";
import type { Category, ConnectionCounter, GroupName, Meter, Verdict } from "./rate";
import type { Mark, SimOptions, SimResult } from "./sim";

export interface CategoryRow {
  category: Category;
  total: number;
  avgPerSec: number;
  peakPerSec: number;
  peakAtSec: number;
  p99PerSec: number;
}
export interface GroupRow {
  group: GroupName;
  description: string;
  total: number;
  avgPerSec: number;
  peakPerSec: number;
  peakAtSec: number;
  p99PerSec: number;
  secondsAtOrOverLimit: number | null;
  limit: number | null;
}
export interface TopSecond {
  sec: number;
  total: number;
  buckets: Record<string, number>;
  /** เหตุการณ์ของครูที่เกิดในช่วง 12 วินาทีก่อนหน้า */
  nearMarks: string[];
}

export interface Report {
  generatedAt: string;
  env: string;
  node: string;
  config: SimOptions & { rooms: number };
  timing: { simulatedSec: number; wallSec: number; events: number | null; timeMode: string };
  playersJoined: number;
  activity: { attemptsSaved: number; completedAttempts: number; redoAttempts: number; examsSubmitted: number };
  categories: CategoryRow[];
  groups: GroupRow[];
  connections: { max: number; limit: number; players: number; observers: number };
  presenceMessages: number;
  verdicts: Verdict[];
  allPass: boolean;
  topSeconds: TopSecond[];
  byLabel: Array<{ label: string; count: number }>;
  marks: Mark[];
  notes: string[];
}

const GROUP_TEXT: Record<GroupName, string> = {
  realtime: "Realtime จริง (กริ่งที่เซิร์ฟเวอร์ส่ง + กริ่งที่ส่งถึงผู้รับ + Presence)",
  taskModel: "งบตามโจทย์ (progress-http + Realtime)",
  allHttp: "HTTP ทั้งหมดจากเบราว์เซอร์ (ผู้เล่น + หน้าครู + จอโปรเจกเตอร์)",
  everything: "ทุกอย่างรวมกัน",
};

export function buildReport(args: {
  env: string;
  timeMode: string;
  opts: SimOptions;
  result: SimResult;
  meter: Meter;
  connections: ConnectionCounter;
  wallSec: number;
  events: number | null;
  observersPerRoom: number;
  notes: string[];
}): Report {
  const { meter, opts, result } = args;
  const dur = Math.max(1, Math.ceil(result.durationSec));
  const categories: CategoryRow[] = CATEGORIES.map((category) => {
    const s = meter.stats([category], dur);
    return { category, total: s.total, avgPerSec: s.avgPerSec, peakPerSec: s.peakPerSec, peakAtSec: s.peakAtSec, p99PerSec: s.p99PerSec };
  });
  const groups: GroupRow[] = (Object.keys(GROUPS) as GroupName[]).map((group) => {
    const limit = group === "realtime" || group === "taskModel" ? LIMITS.messagesPerSec : null;
    const s = meter.stats(GROUPS[group], dur, limit ?? undefined);
    return { group, description: GROUP_TEXT[group], total: s.total, avgPerSec: s.avgPerSec, peakPerSec: s.peakPerSec, peakAtSec: s.peakAtSec, p99PerSec: s.p99PerSec, secondsAtOrOverLimit: s.secondsAtOrOverLimit, limit };
  });
  const g = (name: GroupName) => groups.find((x) => x.group === name)!;
  const presence = meter.totals().presence;
  const rooms = Math.ceil(opts.players / opts.perRoom);
  const verdicts: Verdict[] = [
    verdict("เกณฑ์ของโจทย์: peak ข้อความ/วินาที (progress-http + Realtime)", g("taskModel").peakPerSec, LIMITS.messagesPerSec, "ข้อความ/วินาที"),
    verdict("Realtime อย่างเดียว (กริ่งส่ง + ส่งถึงผู้รับ) peak", g("realtime").peakPerSec, LIMITS.messagesPerSec, "ข้อความ/วินาที"),
    verdict("Presence peak (ไม่ใช้ Presence)", meter.stats(["presence"], dur).peakPerSec, LIMITS.presencePerSec, "ข้อความ/วินาที"),
    verdict("การเชื่อมต่อ Realtime พร้อมกันสูงสุด", args.connections.max, LIMITS.connections + 1, "การเชื่อมต่อ"),
  ];
  // การเชื่อมต่อ: ผ่านเมื่อ ≤ 200 (verdict ใช้ < จึงส่ง 201 เป็นเพดาน) — แก้ข้อความให้ตรง
  verdicts[3] = { ...verdicts[3], limit: LIMITS.connections, detail: `การเชื่อมต่อ Realtime พร้อมกันสูงสุด: ${args.connections.max} การเชื่อมต่อ (เพดาน ${LIMITS.connections}) → ${args.connections.max <= LIMITS.connections ? "ผ่าน" : "ไม่ผ่าน"}` };
  const top = meter.topSeconds(GROUPS.everything, 6).map((t): TopSecond => {
    const marks = result.marks.filter((m) => t.sec - 12 <= m.sec && m.sec <= t.sec + 0.999).map((m) => `${m.what} (ห้อง ${m.room + 1}) @${m.sec.toFixed(0)}s`);
    const buckets: Record<string, number> = {};
    for (const c of CATEGORIES) if (t.bucket[c] > 0) buckets[c] = t.bucket[c];
    return { sec: t.sec, total: t.total, buckets, nearMarks: marks };
  });
  const byLabel = [...meter.byLabel.entries()].sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count }));
  return {
    generatedAt: new Date().toISOString(),
    env: args.env,
    node: process.version,
    config: { ...opts, rooms },
    timing: { simulatedSec: result.durationSec, wallSec: args.wallSec, events: args.events, timeMode: args.timeMode },
    playersJoined: result.playersJoined,
    activity: { attemptsSaved: result.attemptsSaved, completedAttempts: result.completedAttempts, redoAttempts: result.redoAttempts, examsSubmitted: result.examsSubmitted },
    categories,
    groups,
    connections: { max: args.connections.max, limit: LIMITS.connections, players: result.playersJoined, observers: rooms * args.observersPerRoom },
    presenceMessages: presence,
    verdicts,
    allPass: verdicts.every((v) => v.pass),
    topSeconds: top,
    byLabel,
    marks: result.marks,
    notes: args.notes,
  };
}

const fmt = (n: number, d = 0) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const pad = (s: string, n: number) => (s.length >= n ? s : s + " ".repeat(n - s.length));
const padL = (s: string, n: number) => (s.length >= n ? s : " ".repeat(n - s.length) + s);

export function formatReport(r: Report): string {
  const L: string[] = [];
  L.push(`══ load-sim (${r.env}) ══`);
  L.push(`ผู้เล่น ${r.playersJoined}/${r.config.players} คน ใน ${r.config.rooms} ห้อง (ห้องละ ≤ ${r.config.perRoom}) · คาบ ${fmt(r.timing.simulatedSec)} วินาที (${fmt(r.timing.simulatedSec / 60, 1)} นาที) ${r.timing.timeMode} · รันจริง ${fmt(r.timing.wallSec, 1)} วินาที${r.timing.events ? ` · เหตุการณ์ ${fmt(r.timing.events)}` : ""}`);
  L.push(`พฤติกรรม: บันทึกความคืบหน้าด่าน ${fmt(r.activity.attemptsSaved)} ครั้ง (ก่อน throttle) · ส่งสอบ ${fmt(r.activity.examsSubmitted)} · ครั้งที่จบมีผล ${fmt(r.activity.completedAttempts)} · เกินขีด ${fmt(r.activity.redoAttempts)}`);
  L.push("");
  L.push(`${pad("ประเภท", 17)}${padL("รวม", 10)}${padL("เฉลี่ย/วิ", 11)}${padL("สูงสุด/วิ", 11)}${padL("ที่วินาที", 10)}${padL("p99/วิ", 8)}`);
  for (const c of r.categories) L.push(`${pad(c.category, 17)}${padL(fmt(c.total), 10)}${padL(fmt(c.avgPerSec, 2), 11)}${padL(fmt(c.peakPerSec), 11)}${padL(fmt(c.peakAtSec), 10)}${padL(fmt(c.p99PerSec), 8)}`);
  L.push("");
  L.push(`${pad("กลุ่ม", 58)}${padL("รวม", 10)}${padL("เฉลี่ย/วิ", 11)}${padL("สูงสุด/วิ", 11)}${padL("p99", 6)}${padL("วินาทีที่ ≥100", 16)}`);
  for (const g of r.groups) L.push(`${pad(g.description, 58)}${padL(fmt(g.total), 10)}${padL(fmt(g.avgPerSec, 2), 11)}${padL(fmt(g.peakPerSec), 11)}${padL(fmt(g.p99PerSec), 6)}${padL(g.secondsAtOrOverLimit === null ? "-" : fmt(g.secondsAtOrOverLimit), 16)}`);
  L.push("");
  L.push(`การเชื่อมต่อ Realtime พร้อมกันสูงสุด: ${r.connections.max} (ผู้เล่น ${r.connections.players} + หน้าครู/จอโปรเจกเตอร์ ${r.connections.observers}) · Presence: ${r.presenceMessages} ข้อความ`);
  L.push("");
  L.push("วินาทีที่หนักที่สุด (ทุกประเภทรวมกัน):");
  for (const t of r.topSeconds) L.push(`  วินาทีที่ ${padL(fmt(t.sec), 5)}: ${padL(fmt(t.total), 4)} = ${Object.entries(t.buckets).map(([k, v]) => `${k} ${v}`).join(", ")}${t.nearMarks.length ? `  ← ${t.nearMarks.join("; ")}` : ""}`);
  L.push("");
  L.push("คำขอ HTTP แยกตามคำสั่ง (รวมทั้งคาบ):");
  const http = r.byLabel.filter((x) => x.label.startsWith("http:") || x.label.startsWith("teacher:"));
  L.push("  " + http.map((x) => `${x.label.replace("http:", "")} ${fmt(x.count)}`).join(" · "));
  L.push("");
  L.push("ผลเทียบเพดาน:");
  for (const v of r.verdicts) L.push(`  ${v.pass ? "✓" : "✗"} ${v.detail}`);
  L.push(`สรุป: ${r.allPass ? "ผ่านทุกเกณฑ์" : "มีเกณฑ์ที่ไม่ผ่าน (ดูรายการ ✗ ด้านบน)"}`);
  return L.join("\n");
}
