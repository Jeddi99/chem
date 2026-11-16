/**
 * ชุดภาพแล็บ SVG (พอร์ตจาก design/r1-lab/_src/svgkit.py สไตล์ "real" + design/r2-full/_src/kit2.py)
 * คืนสตริง SVG ที่ถูกวางด้วย dangerouslySetInnerHTML (ข้อความทั้งหมดมาจากโค้ดนี้ ไม่มีข้อมูลผู้ใช้)
 * ทุกเส้นใช้ vector-effect=non-scaling-stroke เพื่อให้เส้นคงความหนาเมื่อย่อขยาย
 */
export interface Style {
  stroke: string;
  sw: number;
  glass: string;
  glassOp: number;
  liq: string;
  liqOp: number;
  body: string;
  body2: string;
  accent: string;
  cap: string;
  salt: string;
  lcd: string;
  lcdInk: string;
}

export const S: Style = {
  stroke: "#4A6572",
  sw: 1.3,
  glass: "#D6EAF0",
  glassOp: 0.55,
  liq: "#86C5D8",
  liqOp: 0.85,
  body: "#CBD3D8",
  body2: "#A9B5BC",
  accent: "#0F6E7D",
  cap: "#2F4A55",
  salt: "#F7F9FA",
  lcd: "#C6D2BA",
  lcdInk: "#1F2B1C",
};
/** KMnO4 เป็นสีม่วง (ข้อเท็จจริงทางเคมี) ชุดอื่นเหมือนเดิม */
export const S_PERM: Style = { ...S, liq: "#B48ACB", liqOp: 0.9 };

let uidN = 0;
const uid = (p: string) => `${p}${++uidN}`;
const f1 = (n: number) => n.toFixed(1);

const attrs = (s: Style) => `stroke="${s.stroke}" stroke-width="${s.sw}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"`;
const hi = (d: string, op = 0.5) => `<path d="${d}" fill="none" stroke="#FFFFFF" stroke-opacity="${op}" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;

export interface Piece {
  svg: string;
  w: number;
  h: number;
}

export function beaker(s: Style, opts: { level?: number; crystals?: boolean; ticks?: boolean } = {}): Piece {
  const { level = 0, crystals = false, ticks = true } = opts;
  const outline = "M3,3 L3,66 Q3,71 8,71 L54,71 Q59,71 59,66 L59,3";
  const closed = `${outline} Z`;
  const cid = uid("bk");
  const out: string[] = [`<clipPath id="${cid}"><path d="${closed}"/></clipPath>`, `<path d="${closed}" fill="${s.glass}" fill-opacity="${s.glassOp}" stroke="none"/>`];
  if (level > 0) {
    const top = 71 - level * 62;
    out.push(
      `<g clip-path="url(#${cid})"><rect x="0" y="${f1(top)}" width="62" height="80" fill="${s.liq}" fill-opacity="${s.liqOp}"/><path d="M0,${f1(top)} H62" stroke="${s.stroke}" stroke-opacity=".35" stroke-width="1" vector-effect="non-scaling-stroke"/></g>`,
    );
  }
  if (crystals) {
    out.push(
      `<g clip-path="url(#${cid})"><path d="M8,71 Q16,58 24,56 Q30,50 36,56 Q46,58 54,71 Z" fill="${s.salt}" stroke="${s.stroke}" stroke-width="${Math.max(1, s.sw * 0.6)}" vector-effect="non-scaling-stroke"/><path d="M20,64 l3,-3 M32,60 l3,-2 M40,66 l3,-2" stroke="${s.stroke}" stroke-opacity=".5" stroke-width="1" fill="none" vector-effect="non-scaling-stroke"/></g>`,
    );
  }
  out.push(`<path d="${outline}" fill="none" ${attrs(s)}/>`, `<path d="M0,3 H62" fill="none" ${attrs(s)}/>`);
  if (ticks) {
    out.push([18, 30, 42, 54].map((y, i) => `<path d="M${i % 2 === 0 ? 50 : 53},${y} H59" stroke="${s.stroke}" stroke-width="1" vector-effect="non-scaling-stroke"/>`).join(""));
  }
  out.push(hi("M9,12 L9,58", 0.55));
  return { svg: out.join(""), w: 62, h: 74 };
}

export function funnelItem(s: Style): Piece {
  const d = "M1,2 H49 L29,34 V58 H21 V34 Z";
  return { svg: `<path d="${d}" fill="${s.glass}" fill-opacity="${s.glassOp}" ${attrs(s)}/>${hi("M9,8 L20,26", 0.6)}`, w: 50, h: 60 };
}

/** ขวดกำหนดปริมาตร 80×132 ขีดที่คอ y=24; surf = y ผิวของเหลว (null = ว่าง); funnel = กรวยค้างบนขวด */
export function flask(s: Style, opts: { surf?: number | null; funnel?: boolean } = {}): Piece {
  const { surf = null, funnel = false } = opts;
  const outline = "M34,0 L34,50 C34,60 6,66 6,98 C6,120 22,130 40,130 C58,130 74,120 74,98 C74,66 46,60 46,50 L46,0";
  const closed = `${outline} Z`;
  const cid = uid("fl");
  const out: string[] = [`<clipPath id="${cid}"><path d="${closed}"/></clipPath>`, `<path d="${closed}" fill="${s.glass}" fill-opacity="${s.glassOp}" stroke="none"/>`];
  if (surf !== null) out.push(`<g clip-path="url(#${cid})"><rect x="0" y="${f1(surf)}" width="80" height="140" fill="${s.liq}" fill-opacity="${s.liqOp}"/></g>`);
  out.push(`<path d="${outline}" fill="none" ${attrs(s)}/>`, `<path d="M31,0 H49" fill="none" ${attrs(s)}/>`);
  out.push(`<path d="M32,24 H48" fill="none" stroke="${s.stroke}" stroke-width="${Math.max(1.6, s.sw * 0.8)}" vector-effect="non-scaling-stroke"/>`);
  out.push(hi("M14,92 C14,80 20,72 26,68", 0.6));
  if (funnel) {
    const fn = funnelItem(s);
    out.push(`<g transform="translate(${f1(40 - fn.w / 2)} -30)">${fn.svg}</g>`);
  }
  return { svg: out.join(""), w: 80, h: 132 };
}

/** เครื่องชั่ง 112×78 (จอ LCD ว่าง — ตัวเลขวางเป็น HTML ทับบนฉาก) */
export function scale(s: Style): Piece {
  const body = "M6,34 H106 Q110,34 110,38 V72 Q110,76 106,76 H6 Q2,76 2,72 V38 Q2,34 6,34 Z";
  const plate = "M16,22 H96 Q98,22 98,24 V28 H14 V24 Q14,22 16,22 Z";
  const out = [
    `<path d="${body}" fill="${s.body}" ${attrs(s)}/>`,
    `<path d="M4,66 H108 V72 Q108,75 105,75 H7 Q4,75 4,72 Z" fill="${s.body2}" opacity=".7"/>`,
    `<rect x="54" y="28" width="6" height="7" fill="${s.body2}" ${attrs(s)}/>`,
    `<path d="${plate}" fill="${s.body}" ${attrs(s)}/>`,
    `<rect x="10" y="42" width="58" height="26" rx="3" fill="${s.lcd}" ${attrs(s)}/>`,
    `<circle cx="84" cy="52" r="6" fill="${s.accent}" ${attrs(s)}/>`,
    `<circle cx="98" cy="52" r="6" fill="${s.cap}" ${attrs(s)}/>`,
  ];
  return { svg: out.join(""), w: 112, h: 78 };
}

export function pipette(s: Style): Piece {
  const tube = "M4,2 H12 V120 L9,150 H7 L4,120 Z";
  const out = [`<path d="${tube}" fill="${s.glass}" fill-opacity="${s.glassOp}" ${attrs(s)}/>`];
  for (let i = 0, y = 16; y < 118; i++, y += 8) {
    const L = i % 5 === 0 ? 6 : 3.5;
    out.push(`<path d="M${12 - L},${y} H12" stroke="${s.stroke}" stroke-width="1" vector-effect="non-scaling-stroke"/>`);
  }
  out.push(`<rect x="3" y="-2" width="10" height="6" rx="2" fill="${s.accent}" ${attrs(s)}/>`, hi("M6,10 L6,110", 0.55));
  return { svg: out.join(""), w: 16, h: 154 };
}

export function rod(s: Style): Piece {
  const d = "M2,2 H8 V128 Q8,130 6,130 H4 Q2,130 2,128 Z";
  return { svg: `<path d="${d}" fill="${s.glass}" fill-opacity="${s.glassOp}" ${attrs(s)}/>${hi("M4,8 V120", 0.7)}`, w: 10, h: 132 };
}

export function washbottle(s: Style, opts: { level?: number } = {}): Piece {
  const { level = 0.7 } = opts;
  const body = "M8,32 Q8,24 16,22 H32 Q40,24 40,32 V82 Q40,88 34,88 H14 Q8,88 8,82 Z";
  const cid = uid("wb");
  const top = 88 - level * 60;
  const out = [
    `<clipPath id="${cid}"><path d="${body}"/></clipPath>`,
    `<path d="${body}" fill="${s.glass}" fill-opacity="${s.glassOp}" stroke="none"/>`,
    `<g clip-path="url(#${cid})"><rect x="0" y="${f1(top)}" width="60" height="90" fill="${s.liq}" fill-opacity="${s.liqOp}"/></g>`,
    `<path d="${body}" fill="none" ${attrs(s)}/>`,
    `<rect x="15" y="10" width="18" height="14" rx="2" fill="${s.accent}" ${attrs(s)}/>`,
    `<path d="M30,12 H44 L50,20" fill="none" ${attrs(s)}/>`,
    hi("M13,36 V76", 0.6),
  ];
  return { svg: out.join(""), w: 54, h: 90 };
}

export function dropper(s: Style, opts: { filled?: boolean } = {}): Piece {
  const tube = "M5,34 V74 L9,96 H11 L15,74 V34 Z";
  const bulb = "M3,36 C3,20 5,6 10,6 C15,6 17,20 17,36 Z";
  const out = [`<path d="${tube}" fill="${s.glass}" fill-opacity="${s.glassOp}" ${attrs(s)}/>`];
  if (opts.filled) out.push(`<path d="M6.2,52 H13.8 L12,74 L10.6,92 H9.4 L8,74 Z" fill="${s.liq}" fill-opacity="${s.liqOp}"/>`);
  out.push(`<path d="${bulb}" fill="${s.accent}" ${attrs(s)}/>`, `<rect x="3" y="33" width="14" height="5" rx="1.5" fill="${s.cap}" ${attrs(s)}/>`, hi("M7,42 V70", 0.6));
  return { svg: out.join(""), w: 20, h: 100 };
}

export function jar(s: Style): Piece {
  const body = "M5,14 H45 V50 Q45,54 41,54 H9 Q5,54 5,50 Z";
  const cid = uid("jr");
  const out = [
    `<path d="${body}" fill="${s.glass}" fill-opacity="${s.glassOp}" ${attrs(s)}/>`,
    `<clipPath id="${cid}"><path d="${body}"/></clipPath>`,
    `<g clip-path="url(#${cid})"><path d="M5,30 Q15,24 25,28 T45,28 V56 H5 Z" fill="${s.salt}" fill-opacity="1" stroke="${s.stroke}" stroke-opacity=".5" stroke-width="1" vector-effect="non-scaling-stroke"/><path d="M12,40 l3,-3 M22,44 l3,-3 M32,40 l3,-3 M38,47 l2,-2" stroke="${s.stroke}" stroke-opacity=".55" stroke-width="1.2" fill="none" vector-effect="non-scaling-stroke"/></g>`,
    `<rect x="3" y="4" width="44" height="12" rx="3" fill="${s.accent}" ${attrs(s)}/>`,
    hi("M10,22 V46", 0.55),
  ];
  return { svg: out.join(""), w: 50, h: 56 };
}

/** ขวดสารตั้งต้น 46×72 มีป้ายขาว (tint = สีของเหลว เช่น ม่วงของ KMnO4) */
export function reagent(s: Style, opts: { level?: number; tint?: string } = {}): Piece {
  const { level = 0.7, tint } = opts;
  const body = "M6,24 Q6,17 13,16 H33 Q40,17 40,24 V64 Q40,70 34,70 H12 Q6,70 6,64 Z";
  const neck = "M17,16 V9 H29 V16";
  const liq = tint ?? s.liq;
  const cid = uid("rb");
  const top = 70 - level * 48;
  const out = [
    `<clipPath id="${cid}"><path d="${body}"/></clipPath>`,
    `<path d="${body}" fill="${s.glass}" fill-opacity="${s.glassOp}" stroke="none"/>`,
    `<g clip-path="url(#${cid})"><rect x="0" y="${f1(top)}" width="50" height="80" fill="${liq}" fill-opacity="${s.liqOp}"/></g>`,
    `<path d="${neck}" fill="${s.glass}" fill-opacity="${s.glassOp}" ${attrs(s)}/>`,
    `<path d="${body}" fill="none" ${attrs(s)}/>`,
    `<rect x="14" y="2" width="18" height="8" rx="2" fill="${s.accent}" ${attrs(s)}/>`,
    `<rect x="11" y="34" width="24" height="20" rx="2" fill="#F8FAFB" fill-opacity=".92" stroke="${s.stroke}" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
    `<path d="M15,41 H31 M15,46 H27" stroke="${s.stroke}" stroke-opacity=".6" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`,
    hi("M9,28 V62", 0.55),
  ];
  return { svg: out.join(""), w: 46, h: 72 };
}

// ───────── ท้องน้ำโค้งเว้า ─────────
/** เส้นท้องน้ำโค้งเว้า: ขอบติดผนังสูง (y-climb) ตรงกลางต่ำสุดที่ y — จุดอ่านค่า = ส่วนต่ำสุด */
export function meniscusD(xl: number, xr: number, y: number, climb = 9, k = 34): string {
  return (
    `M${f1(xl)},${f1(y - climb)} C${f1(xl + k * 0.16)},${f1(y - climb * 0.1)} ${f1(xl + k * 0.55)},${f1(y)} ${f1(xl + k)},${f1(y)} ` +
    `H${f1(xr - k)} C${f1(xr - k * 0.55)},${f1(y)} ${f1(xr - k * 0.16)},${f1(y - climb * 0.1)} ${f1(xr)},${f1(y - climb)}`
  );
}
const meniscusFill = (xl: number, xr: number, y: number, bottom: number, climb = 9, k = 34) => `${meniscusD(xl, xr, y, climb, k)} V${f1(bottom)} H${f1(xl)} Z`;

// ───────── ฉาก ─────────
export interface SceneBtn {
  key: string;
  label: string;
  left: string;
  top: string;
  width: string;
  height: string;
}
export interface SceneCap {
  html: string;
  left: string;
  top: string;
  two: boolean;
  muted?: boolean;
}
export interface SceneData {
  w: number;
  h: number;
  svg: string;
  buttons: SceneBtn[];
  caps: SceneCap[];
}

const pc = (v: number, t: number) => `${((v / t) * 100).toFixed(2)}%`;

export type ItemKind = "beaker" | "flask" | "funnel" | "scale" | "pipette" | "rod" | "wash" | "dropper" | "jar" | "reagent";
const PIECES: Record<ItemKind, (s: Style, o: never) => Piece> = {
  beaker: beaker as (s: Style, o: never) => Piece,
  flask: flask as (s: Style, o: never) => Piece,
  funnel: funnelItem,
  scale: scale,
  pipette: pipette,
  rod: rod,
  wash: washbottle as (s: Style, o: never) => Piece,
  dropper: dropper as (s: Style, o: never) => Piece,
  jar: jar,
  reagent: reagent as (s: Style, o: never) => Piece,
};

export interface ItemOpts {
  label?: string;
  key?: string;
  labDy?: number;
  two?: boolean;
  rot?: 90;
  style?: Style;
  caption?: string;
  /** พารามิเตอร์ของชิ้นงาน (level, surf, funnel ...) */
  piece?: Record<string, unknown>;
}

/** ฉาก 360×420: SVG + ปุ่มกดแบบ HTML + ป้ายชื่อวางทับ (เหมือน Scene ของแบบ) */
export class Scene {
  readonly w: number;
  readonly h: number;
  private svg: string[] = [];
  private buttons: SceneBtn[] = [];
  private caps: SceneCap[] = [];
  private withButtons: boolean;

  constructor(w = 360, h = 420, withButtons = true) {
    this.w = w;
    this.h = h;
    this.withButtons = withButtons;
  }

  raw(svg: string): void {
    this.svg.push(svg);
  }

  item(kind: ItemKind, x: number, y: number, sc: number, o: ItemOpts = {}): { x: number; y: number; w: number; h: number } {
    const piece = PIECES[kind](o.style ?? S, (o.piece ?? {}) as never);
    const W = piece.w * sc;
    const H = piece.h * sc;
    let bw: number;
    let bh: number;
    let g: string;
    if (o.rot === 90) {
      g = `<g transform="translate(${f1(x + H)} ${f1(y)}) rotate(90) scale(${sc})">${piece.svg}</g>`;
      bw = H;
      bh = W;
    } else {
      g = `<g transform="translate(${f1(x)} ${f1(y)}) scale(${sc})">${piece.svg}</g>`;
      bw = W;
      bh = H;
    }
    this.svg.push(`<ellipse cx="${f1(x + bw / 2)}" cy="${f1(y + bh)}" rx="${f1(bw * 0.46)}" ry="${f1(Math.max(3, bh * 0.035))}" fill="#14232B" opacity=".12"/>`, g);
    if (this.withButtons && o.label) {
      const hw = Math.max(48, bw + 10);
      const hh = Math.max(48, bh + 10);
      let hx = x + bw / 2 - hw / 2;
      const hy = y + bh / 2 - hh / 2;
      hx = Math.max(2, Math.min(this.w - hw - 2, hx));
      this.buttons.push({ key: o.key ?? kind, label: o.label, left: pc(hx, this.w), top: pc(hy, this.h), width: pc(hw, this.w), height: pc(hh, this.h) });
    }
    if (o.label) {
      const cx = Math.max(46, Math.min(this.w - 46, x + bw / 2));
      this.caps.push({ html: o.caption ?? o.label, left: pc(cx, this.w), top: pc(y + bh + (o.labDy ?? 4), this.h), two: !!o.two });
    }
    return { x, y, w: bw, h: bh };
  }

  cap(html: string, x: number, y: number, muted = false): void {
    this.caps.push({ html, left: pc(x, this.w), top: pc(y, this.h), two: false, muted });
  }

  data(): SceneData {
    return { w: this.w, h: this.h, svg: this.svg.join(""), buttons: this.buttons, caps: this.caps };
  }
}

export function benchBg(): string {
  const g: string[] = ['<rect width="360" height="420" fill="#DFE7EB"/>'];
  g.push(`<g stroke="#CBD7DD" stroke-width="1">${[30, 90, 150, 210, 270, 330].map((x) => `<path d="M${x},0 V206"/>`).join("")}</g>`);
  g.push('<rect y="206" width="360" height="214" fill="#C9D5DB"/>', '<rect y="206" width="360" height="5" fill="#B4C3CA"/>', '<rect y="211" width="360" height="3" fill="#D9E2E6"/>');
  g.push(`<g stroke="#BBC8CF" stroke-width="1" opacity=".8">${[284, 348].map((y) => `<path d="M0,${y} H360"/>`).join("")}</g>`);
  return g.join("");
}

// ───────── โต๊ะอุปกรณ์ (ด่าน 2-4) ─────────
export interface BenchSceneInput {
  mission: 2 | 3 | 4;
  /** ชิ้นที่เลือกอยู่ (ไฮไลต์เส้นประ) */
  selected: string | null;
  /** y ของผิวของเหลวในขวด (null = ว่าง) */
  flaskSurf: number | null;
  /** กรวยค้างบนขวด (ด่าน 2) */
  funnelOn: boolean;
  /** ระดับของเหลวในบีกเกอร์ 0-1 และมีผลึกค้างอยู่ไหม */
  beakerLevel: number;
  beakerCrystals: boolean;
}

/** ตำแหน่ง/ขนาดชิ้นงานบนโต๊ะ (ตามแบบ: 9 ชิ้นเหมือนกันทุกด่าน ตำแหน่งไม่บอกใบ้) */
const BENCH_POS = {
  wash: { x: 22, y: 127, sc: 1.1 },
  flask: { x: 125, y: 46, sc: 1.38 },
  jar: { x: 264, y: 159, sc: 1.2 },
  reagent: { x: 268, y: 150, sc: 1.25 },
  scale: { x: 12, y: 262, sc: 1.0 },
  beaker: { x: 152, y: 257, sc: 1.1 },
  funnel: { x: 262, y: 272, sc: 1.1 },
  pipette: { x: 22, y: 366, sc: 0.72 },
  rod: { x: 146, y: 368, sc: 0.76 },
  dropper: { x: 262, y: 366, sc: 0.8 },
} as const;

export function benchScene(inp: BenchSceneInput): SceneData {
  const { mission } = inp;
  const sc = new Scene(360, 420);
  sc.raw(benchBg());
  const st = mission === 4 ? S_PERM : S;
  const sel = inp.selected;
  // ไฮไลต์ชิ้นที่เลือก (กรอบเส้นประ) วาดก่อนชิ้นงาน
  const hiRect = (x: number, y: number, w: number, h: number, pad = 8) =>
    sc.raw(`<rect x="${x - pad}" y="${y - pad}" width="${w + pad * 2}" height="${h + pad * 2}" rx="14" fill="#CFE5E9" opacity=".85" stroke="#0F6E7D" stroke-width="2" stroke-dasharray="6 4"/>`);
  if (sel === "flask") hiRect(BENCH_POS.flask.x, BENCH_POS.flask.y, 80 * 1.38, 132 * 1.38 + (inp.funnelOn ? 30 * 1.38 : 0), 8);
  else if (sel && sel in BENCH_POS) {
    const p = BENCH_POS[sel as keyof typeof BENCH_POS];
    const dims: Record<string, [number, number]> = {
      wash: [54, 90],
      jar: [50, 56],
      reagent: [46, 72],
      scale: [112, 78],
      beaker: [62, 74],
      funnel: [50, 60],
      pipette: [154, 16],
      rod: [132, 10],
      dropper: [100, 20],
    };
    const [dw, dh] = dims[sel] ?? [48, 48];
    hiRect(p.x, p.y, dw * p.sc, dh * p.sc, 8);
  }
  sc.item("wash", BENCH_POS.wash.x, BENCH_POS.wash.y, BENCH_POS.wash.sc, { label: "ขวดน้ำกลั่น", key: "wash", piece: { level: 0.72 } });
  sc.item("flask", BENCH_POS.flask.x, BENCH_POS.flask.y, BENCH_POS.flask.sc, {
    label: "ขวดกำหนดปริมาตร",
    key: "flask",
    style: st,
    piece: { surf: inp.flaskSurf, funnel: inp.funnelOn },
  });
  if (mission === 2) sc.item("jar", BENCH_POS.jar.x, BENCH_POS.jar.y, BENCH_POS.jar.sc, { label: "NaCl ผลึก", key: "jar" });
  else if (mission === 3)
    sc.item("reagent", BENCH_POS.reagent.x, BENCH_POS.reagent.y, BENCH_POS.reagent.sc, { label: "สารละลาย NaCl 0.4001 mol/L", key: "reagent", two: true, caption: "NaCl 0.4001<br>mol/L", piece: { level: 0.72 } });
  else
    sc.item("reagent", BENCH_POS.reagent.x, BENCH_POS.reagent.y, BENCH_POS.reagent.sc, {
      label: "สารละลาย KMnO4 0.050 mol/L",
      key: "reagent",
      two: true,
      caption: "KMnO<sub>4</sub> 0.050<br>mol/L",
      style: S_PERM,
      piece: { level: 0.72, tint: "#B48ACB" },
    });
  sc.item("scale", BENCH_POS.scale.x, BENCH_POS.scale.y, BENCH_POS.scale.sc, { label: "เครื่องชั่ง", key: "scale" });
  sc.item("beaker", BENCH_POS.beaker.x, BENCH_POS.beaker.y, BENCH_POS.beaker.sc, { label: "บีกเกอร์", key: "beaker", piece: { level: inp.beakerLevel, crystals: inp.beakerCrystals } });
  if (mission === 2 && inp.funnelOn) {
    sc.raw('<rect x="266" y="276" width="52" height="60" rx="10" fill="none" stroke="#9FB1BA" stroke-dasharray="4 4"/>');
    sc.cap("ว่าง กรวยอยู่บนขวด", 292, 342, true);
  } else {
    sc.item("funnel", BENCH_POS.funnel.x, BENCH_POS.funnel.y, BENCH_POS.funnel.sc, { label: "กรวยกรอง", key: "funnel" });
  }
  sc.raw('<rect x="8" y="362" width="344" height="44" rx="10" fill="#B9C7CE" opacity=".6"/>');
  sc.item("pipette", BENCH_POS.pipette.x, BENCH_POS.pipette.y, BENCH_POS.pipette.sc, { label: "ปิเปตต์", key: "pipette", rot: 90, labDy: 0 });
  sc.item("rod", BENCH_POS.rod.x, BENCH_POS.rod.y, BENCH_POS.rod.sc, { label: "แท่งแก้วคน", key: "rod", rot: 90, labDy: -3 });
  sc.item("dropper", BENCH_POS.dropper.x, BENCH_POS.dropper.y, BENCH_POS.dropper.sc, { label: "หลอดหยด", key: "dropper", rot: 90, labDy: -3 });
  return sc.data();
}

/** y ของผิวของเหลวในขวดบนโต๊ะจากระดับ (mL) — ภาพแทนคร่าว ๆ: 0 = ก้นขวด, ขีด = y 24 */
export function flaskSurfY(levelMl: number, markMl: number): number | null {
  if (!(levelMl > 0)) return null;
  const frac = Math.min(1, levelMl / Math.max(1, markMl));
  return 126 - frac * (126 - 24);
}

// ───────── ฉากชั่งสาร (ด่าน 2) ─────────
/** ฉากเครื่องชั่งขยาย + บีกเกอร์ผลึก; ผลึกโตตาม var(--mass) (g) ที่ตั้งบนตัวห่อ; LCD วางเป็น HTML ทับ (คืนตำแหน่งเป็น %) */
export function weighScene(): { scene: SceneData; lcd: { left: string; top: string; width: string; height: string } } {
  const sc = new Scene(360, 420, false);
  sc.raw('<rect width="360" height="420" fill="#DFE7EB"/><rect y="292" width="360" height="128" fill="#C9D5DB"/><rect y="292" width="360" height="4" fill="#B4C3CA"/>');
  const piece = scale(S);
  const SCL = 2.95;
  const ox = 14;
  const oy = 156;
  sc.raw(`<ellipse cx="${(ox + (piece.w * SCL) / 2).toFixed(0)}" cy="${(oy + piece.h * SCL + 4).toFixed(0)}" rx="${(piece.w * SCL * 0.5).toFixed(0)}" ry="9" fill="#14232B" opacity=".14"/>`);
  sc.raw(`<g transform="translate(${ox} ${oy}) scale(${SCL})">${piece.svg}</g>`);
  const lx = ox + 10 * SCL;
  const ly = oy + 42 * SCL;
  const lw = 58 * SCL;
  const lh = 26 * SCL;
  const bxs = 1.6;
  const b = beaker(S, { level: 0, crystals: false });
  const px = ox + 56 * SCL;
  const py = oy + 22 * SCL;
  sc.raw(
    `<g transform="translate(${f1(px - (b.w * bxs) / 2)} ${f1(py - b.h * bxs)}) scale(${bxs})">${b.svg}` +
      `<g style="transform-box:fill-box;transform-origin:50% 100%;transform:scale(calc(.35 + var(--mass)*.22),calc(.35 + var(--mass)*.28))"><path d="M8,71 Q16,58 24,56 Q30,50 36,56 Q46,58 54,71 Z" fill="#F7F9FA" stroke="#4A6572" stroke-width="1" vector-effect="non-scaling-stroke"/>` +
      `<path d="M20,64 l3,-3 M32,60 l3,-2 M40,66 l3,-2" stroke="#4A6572" stroke-opacity=".5" stroke-width="1" fill="none" vector-effect="non-scaling-stroke"/></g></g>`,
  );
  return { scene: sc.data(), lcd: { left: pc(lx, 360), top: pc(ly, 420), width: pc(lw, 360), height: pc(lh, 420) } };
}

// ───────── ภาพขยายคอขวด (หยดปรับท้องน้ำ) ─────────
/** ขีดอยู่ที่ y=NECK_MARK_Y; จุดต่ำสุดของท้องน้ำอยู่ที่ NECK_MARK_Y + var(--lvl) (1 หยด = 0.05 mL = 5 px; K = 100 px/mL) */
export const NECK_MARK_Y = 176;
export const NECK_PX_PER_ML = 100;

export function neckScene(tint?: string): SceneData {
  const sc = new Scene(360, 420, false);
  const M = NECK_MARK_Y;
  const tl = 112;
  const tr = 248;
  const liq = tint ?? "#86C5D8";
  const edge = tint ? "#6B2F86" : "#2F6F82";
  const g: string[] = [];
  g.push('<rect width="360" height="420" fill="#E7EDF0"/>');
  g.push(`<rect x="70" y="${M - 70}" width="220" height="150" rx="6" fill="#F8FAFB" stroke="#D3DDE2"/>`);
  g.push(`<rect x="${tl}" y="0" width="${tr - tl}" height="420" fill="#D6EAF0" fill-opacity=".45"/>`);
  g.push(
    `<g style="transform:translateY(var(--lvl))"><path d="${meniscusFill(tl, tr, M, 440, 13, 52)}" fill="${liq}" fill-opacity=".85"/><path d="${meniscusD(tl, tr, M, 13, 52)}" fill="none" stroke="${edge}" stroke-width="2.2" stroke-linecap="round"/></g>`,
  );
  g.push(`<g class="ghost" style="transform:translateY(calc(var(--lvl) + 5px))"><path d="${meniscusD(tl + 3, tr - 3, M, 12, 50)}" fill="none" stroke="${edge}" stroke-width="2" stroke-dasharray="5 4"/></g>`);
  g.push(`<path d="M${tl},0 V420 M${tr},0 V420" stroke="#4A6572" stroke-width="2"/>`);
  g.push(`<path d="M${tl - 14},${M} H${tr + 14}" stroke="#14232B" stroke-width="3"/>`);
  const d = dropper(S, { filled: true });
  g.push(`<g transform="translate(160 -60) scale(2)">${d.svg}</g>`);
  g.push(`<g class="drop not-over"><path d="M180,${M - 60} C176,${M - 50} 174,${M - 44} 180,${M - 40} C186,${M - 44} 184,${M - 50} 180,${M - 60} Z" fill="${liq}" stroke="${edge}" stroke-width="1.5"/></g>`);
  g.push(`<g style="transform:translateY(var(--lvl))"><path d="M${tr + 20},${M} l10,-6 v12 z" fill="#14232B"/></g>`);
  sc.raw(g.join(""));
  return sc.data();
}

// ───────── ภาพขยายปิเปตต์ (อ่านท้องน้ำ) ─────────
export const TUBE_MARK_Y = 190;
export const TUBE_PX_PER_ML = 160;

/** base = ค่า (mL) ของขีดหนาที่ y=TUBE_MARK_Y (ค่าที่ผู้เล่นตั้งใจจะตวง) สเกลเรียงขึ้นบนเหมือนกระบอกตวง (ข้อสมมติของแบบ) */
export function tubeScene(base: number, tint?: string): SceneData {
  const sc = new Scene(360, 420, false);
  const M = TUBE_MARK_Y;
  const KPX = TUBE_PX_PER_ML;
  const tl = 128;
  const tr = 208;
  const liq = tint ?? "#86C5D8";
  const edge = tint ? "#6B2F86" : "#2F6F82";
  const g: string[] = [
    '<rect width="360" height="420" fill="#E7EDF0"/>',
    `<rect x="${tl - 34}" y="${M - 62}" width="${tr - tl + 68}" height="124" rx="6" fill="#F8FAFB" stroke="#D3DDE2"/>`,
    `<rect x="${tl}" y="0" width="${tr - tl}" height="420" fill="#D6EAF0" fill-opacity=".45"/>`,
  ];
  g.push(
    `<g style="transform:translateY(var(--plvl))"><path d="${meniscusFill(tl, tr, M, 440, 10, 26)}" fill="${liq}" fill-opacity=".85"/><path d="${meniscusD(tl, tr, M, 10, 26)}" fill="none" stroke="${edge}" stroke-width="2.2" stroke-linecap="round"/></g>`,
  );
  g.push(`<path d="M${tl},0 V420 M${tr},0 V420" stroke="#4A6572" stroke-width="2"/>`);
  const ticks: string[] = [];
  for (let i = -14; i < 16; i++) {
    const v = i / 10;
    const y = M - v * KPX;
    if (y < 8 || y > 412) continue;
    const major = i % 5 === 0;
    ticks.push(`<path d="M${tr},${f1(y)} h${major ? 24 : 12}" stroke="#14232B" stroke-width="${i === 0 ? 2 : 1.2}"/>`);
    if (major) ticks.push(`<text x="${tr + 30}" y="${f1(y + 5)}" font-family="IBM Plex Sans Thai, sans-serif" font-size="14" font-weight="${i === 0 ? 600 : 400}" fill="#14232B">${(base + v).toFixed(2)}</text>`);
  }
  g.push(ticks.join(""));
  g.push(`<path d="M${tl - 30},${M} H${tr}" stroke="#14232B" stroke-width="3"/>`);
  g.push(`<g style="transform:translateY(var(--plvl))"><path d="M${tl - 10},${M} l-10,-6 v12 z" fill="#14232B"/></g>`);
  sc.raw(g.join(""));
  return sc.data();
}

// ───────── ฉากหลังแบ่งใช้ 75 mL (ด่าน 4 — แบบ student/06 สถานะ 8b) ─────────
/** ฉากย่อ 5 ชิ้น: ขวดน้ำกลั่น ขวดกำหนดปริมาตร (เหลือส่วนที่ไม่ได้แบ่ง) บีกเกอร์รับ สารละลาย KMnO4 ปิเปตต์ */
export function splitScene(inp: { flaskSurf: number | null; beakerLevel: number }): SceneData {
  const sc = new Scene(360, 420);
  sc.raw(benchBg());
  sc.item("wash", 22, 127, 1.1, { label: "ขวดน้ำกลั่น", key: "wash", piece: { level: 0.72 } });
  sc.item("flask", 125, 46, 1.38, { label: "ขวดกำหนดปริมาตร", key: "flask", style: S_PERM, piece: { surf: inp.flaskSurf, funnel: false } });
  sc.item("beaker", 262, 160, 1.5, { label: "บีกเกอร์รับ", key: "beaker", style: S_PERM, piece: { level: inp.beakerLevel } });
  sc.item("reagent", 22, 262, 1.1, {
    label: "สารละลาย KMnO4 0.050 mol/L",
    key: "reagent",
    two: true,
    caption: "KMnO<sub>4</sub> 0.050<br>mol/L",
    style: S_PERM,
    piece: { level: 0.4, tint: "#B48ACB" },
  });
  sc.item("pipette", 150, 366, 0.72, { label: "ปิเปตต์", key: "pipette", rot: 90, labDy: 0 });
  return sc.data();
}
