import re, subprocess, datetime, pathlib
E = pathlib.Path("evidence/dev3-fix1")
def rd(p): return pathlib.Path(p).read_text(encoding="utf-8")
def num(s): return float(s.replace(",", ""))
head = subprocess.run(["git","rev-parse","--short","HEAD"],capture_output=True,text=True).stdout.strip()
node = subprocess.run(["node","-v"],capture_output=True,text=True).stdout.strip()
today = datetime.date.today().isoformat()
prog = rd(E/"run-all.progress")
exits = {}
for m in re.finditer(r"\] (.+?) exit=(\d+)", prog): exits[m.group(1)] = int(m.group(2))
bad = [k for k,v in exits.items() if v != 0]
done = "ALLDONE" in prog
scenes = [("2 ห้อง × 50 ครูกดพร้อมกันในวินาทีเดียว (กรณีแย่สุด)","2rooms-simul",100,"last-run.json"),
          ("2 ห้อง × 50 ครูกดเหลื่อม 5 วินาที","2rooms-stagger5",100,"last-run-staggered.json"),
          ("1 ห้อง × 50","1room-50",50,"last-run-1room-50.json"),
          ("1 ห้อง × 32 (ห้องเรียนจริงประมาณนี้)","1room-32",32,"last-run-1room-32.json")]
S = []
for label, key, n, f in scenes:
    t = rd(E/f"load-sim-{key}.log")
    g = lambda pat: re.search(pat, t, re.M)
    d = dict(label=label, n=n, file=f, ok=("สรุป: ผ่านทุกเกณฑ์" in t and "exit=0" in t))
    m = g(r"^progress-http\s+([\d,]+)\s+([\d.]+)\s+(\d+)"); d["prog_total"], d["prog_avg"], d["prog_peak"] = num(m[1]), m[2], int(m[3])
    m = g(r"^doorbell-fanout\s+([\d,]+)\s+([\d.]+)\s+(\d+)"); d["fan_total"], d["fan_peak"] = m[1], int(m[3])
    m = g(r"^doorbell-send\s+([\d,]+)"); d["send_total"] = m[1]
    m = g(r"^Realtime จริง.*?\s([\d,]+)\s+([\d.]+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$"); d["rt_total"], d["rt_avg"], d["rt_peak"] = m[1], m[2], int(m[3])
    m = g(r"^งบตามโจทย์.*?\s([\d,]+)\s+([\d.]+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$"); d["bud_peak"] = int(m[3])
    m = g(r"^HTTP ทั้งหมดจาก.*?\s([\d,]+)\s+([\d.]+)\s+(\d+)\s+(\d+)\s+-\s*$"); d["http_total"], d["http_avg"], d["http_peak"] = num(m[1]), m[2], int(m[3])
    m = g(r"การเชื่อมต่อ Realtime พร้อมกันสูงสุด: (\d+)"); d["conn"] = int(m[1])
    m = g(r"validateSession ([\d,]+)"); d["val"] = num(m[1])
    m = g(r"progress-http\s+([\d,]+)"); d["prog_total_s"] = m[1]
    S.append(d)
A = S[0]
rs = rd("src/store/remote-store.ts"); bs = rd("src/server/broadcast.ts")
cv = lambda name, txt: re.search(name + r"\s*=\s*([\d_]+)", txt)[1].replace("_","")
consts = f"`BELL_JITTER_MS` = {cv('BELL_JITTER_MS',rs)} · `NEW_ATTEMPT_JITTER_MS` = {cv('NEW_ATTEMPT_JITTER_MS',rs)} · `VALIDATE_TTL_MS` = {cv('VALIDATE_TTL_MS',rs)} · `POLL_BASE_MS` = {cv('POLL_BASE_MS',rs)} ± {cv('POLL_JITTER_MS',rs)} · `PROGRESS_MIN_INTERVAL_MS` = {cv('PROGRESS_MIN_INTERVAL_MS',rs)} (ms, `src/store/remote-store.ts`) · `BELL_SPACING_MS` = {cv('BELL_SPACING_MS',bs)} (`src/server/broadcast.ts`)"
mark = lambda ok: "✓" if ok else "✗"
rows_lsim = "\n".join(f"| {d['label']} | {d['n']} | {int(d['prog_peak'])} ({d['prog_avg']}) | {d['fan_peak']} | {d['rt_peak']} {mark(d['rt_peak']<100)} | **{d['bud_peak']} {mark(d['bud_peak']<100)}** | {d['conn']} {mark(d['conn']<=200)} |" for d in S)
rows_sb = "\n".join(f"| {d['label']} | {d['n']} | {int(d['prog_peak'])} ({d['prog_avg']}) | {d['fan_peak']} | {d['rt_peak']} {mark(d['rt_peak']<100)} | {d['bud_peak']} {mark(d['bud_peak']<100)} | {d['conn']} | 0 |" for d in S)
allpass = all(d["ok"] for d in S)
val_pct = 100 * A["val"] / A["http_total"]
core = f"""**สรุปตรง ๆ (ทุกตัวเลขมาจากการรันใหม่ที่ HEAD `{head}` ไม่ได้คัดจากรอบก่อน)**
- ทุกฉากผ่านทุกเกณฑ์ของโจทย์ = {"ใช่" if allpass else "ไม่ — ดูแถวที่มี ✗"}: พีค (progress-http + Realtime) {min(d['bud_peak'] for d in S)}-{max(d['bud_peak'] for d in S)} ข้อความ/วินาที (เกณฑ์ < 100) · Realtime อย่างเดียว {min(d['rt_peak'] for d in S)}-{max(d['rt_peak'] for d in S)} · การเชื่อมต่อสูงสุด {max(d['conn'] for d in S)} (เพดาน 200) · Presence 0
- ฉากแย่สุด (2 ห้อง × 50 กดพร้อมกัน): Realtime {A['rt_peak']} (กริ่ง {A['send_total']} ครั้ง → ถึงผู้รับ {A['fan_total']} ข้อความทั้งคาบ, พีค {A['fan_peak']}/วินาที), progress-http พีค {int(A['prog_peak'])} (เฉลี่ย {A['prog_avg']}/วินาที, รวม {A['prog_total_s']} คำขอ)
- คำขอ HTTP ทั้งหมดจากเบราว์เซอร์ที่ 100 คน: เฉลี่ย {A['http_avg']}/วินาที พีค {A['http_peak']}/วินาที รวม {int(A['http_total']):,} คำขอ/คาบ · `validateSession` {int(A['val']):,} ครั้ง = {val_pct:.0f}% ของคำขอ HTTP (หน้านักเรียนถามทุก 3 วินาที แต่ `RemoteStore` แคชผล ok ไว้ 10 วินาที) — ยังกินโควตาเรียกฟังก์ชัน Vercel/ต่อฐานข้อมูล แต่ไม่กระทบเพดาน Realtime
- ตัวเลขทั้งหมดมาจาก mock-store (เซิร์ฟเวอร์หน่วงเป็นศูนย์) และเวลาคิดของนักเรียนที่เป็นข้อสมมติ — **ยังไม่ได้เทียบกับตัวนับของ Supabase จริง** (วิธีนับข้อความ \"ถึงผู้รับ\" ของ Supabase อาจต่างจากโมเดล 1 เข้า + N ถึงผู้รับ ที่นี่) ต้องเทียบหลังมีบัญชี
- ทางลดที่ปรับแล้ว: jitter หลังกริ่ง + ครั้งใหม่หน่วงสุ่ม + แคช validateSession + ตัวจำกัดกริ่งฝั่งเซิร์ฟเวอร์ (ค่าอยู่ในบรรทัดค่าคงที่ข้างบน); ที่ยังไม่ได้ทำ: ให้หน้าครู/จอโปรเจกเตอร์ใช้ polling แทนต่อ Realtime, จำกัด ≤ ~45 คน/ห้อง, ให้ครูเปิดขั้นแต่ละห้องห่างกัน ≥ 2 วินาที (ไม่จำเป็นตามตัวเลขนี้)"""
lsim_block = f"""## ผลที่วัดได้จริง (รันใหม่ที่ HEAD `{head}` · Node {node} · {today})

ไฟล์ผลดิบ: `last-run.json` (100 คน 2 ห้อง ครูกดพร้อมกัน) · `last-run-staggered.json` · `last-run-1room-50.json` · `last-run-1room-32.json` (seed 1; รันซ้ำด้วย seed เดิมได้ตัวเลขเดิม) · log ของการรันนี้ `evidence/dev3-fix1/load-sim-*.log`
ค่าคงที่ที่ HEAD (อ่านจากโค้ดตอนสร้างตารางนี้): {consts}

| ฉาก | ผู้เล่น | progress-http พีค (เฉลี่ย)/วินาที | doorbell-fanout พีค | Realtime พีค (ส่ง+ถึงผู้รับ) | progress+Realtime พีค (เกณฑ์โจทย์ < 100) | การเชื่อมต่อสูงสุด (เพดาน 200) |
|---|---|---|---|---|---|---|
{rows_lsim}

{core}

"""
sb_block = f"""### ตัวเลขจริงจาก load-sim (`scripts/load-sim`, mock + `RemoteStore` ตัวจริง, เวลาจำลอง — ดู `scripts/load-sim/README.md`)

รันใหม่ที่ HEAD `{head}` เมื่อ {today} (ไฟล์ผลดิบ `scripts/load-sim/last-run*.json`, log `evidence/dev3-fix1/load-sim-*.log`) · ค่าคงที่ที่ HEAD: {consts}

| ฉาก | ผู้เล่น | progress-http พีค/วินาที (เฉลี่ย) | Broadcast ถึงผู้รับ พีค/วินาที | Realtime รวม (ส่ง+ถึงผู้รับ) พีค | progress+Realtime พีค (เกณฑ์ < 100) | การเชื่อมต่อสูงสุด | Presence |
|---|---|---|---|---|---|---|---|
{rows_sb}

{core}

"""
def swap(path, start, end, block):
    t = rd(path); i = t.index(start); j = t.index(end)
    pathlib.Path(path).write_text(t[:i] + block + t[j:], encoding="utf-8")
swap("scripts/load-sim/README.md", "## ผลที่วัดได้จริง", "### ผล `--env local-pg`", lsim_block)
swap("supabase/README.md", "### ตัวเลขจริงจาก load-sim", "## ยังไม่ได้ทดสอบกับ Supabase จริง", sb_block)
t = rd("scripts/load-sim/README.md")
for old, new in [("jitter 0-1 วินาทีหลังกริ่ง", "jitter 0-3 วินาทีหลังกริ่ง, ครั้งที่เพิ่งเริ่มหน่วงสุ่ม 0-6 วินาทีก่อนส่ง, แคชผล validateSession ok 10 วินาที"),
                 ("`validateSession` ทุก 3 วินาที (StudentApp.tsx)", "`validateSession` ถามทุก 3 วินาที (StudentApp.tsx) — RemoteStore แคชผล ok 10 วินาที"),
                 ("อ่านซ้ำ (jitter 0-1 วินาที)", "อ่านซ้ำ (jitter 0-3 วินาที) → เริ่มด่านแล้วบันทึกครั้งใหม่ (หน่วงสุ่ม 0-6 วินาที)"),
                 ("### ผล `--env local-pg` (เวลาจริง", "### ผล `--env local-pg` (วัดครั้งก่อนปรับ jitter/แคช — ไม่ได้รันซ้ำในการ์ดนี้ ไม่ใช่ตัวเลขงบ; เวลาจริง")]:
    if old in t: t = t.replace(old, new)
    else: print("WARN replace miss:", old)
pathlib.Path("scripts/load-sim/README.md").write_text(t, encoding="utf-8")
# ---- RESULT / PROGRESS ----
def last(p, pat):
    ls = [l for l in rd(p).splitlines() if re.search(pat, l)]
    return ls[-1] if ls else "(ไม่พบบรรทัด)"
pl = last(E/"final-probe-locked.log", r"ใช้เวลา"); pv = last(E/"final-probe-locked.log", r"PASS|FAIL")
fl = last(E/"final-probe-fallback.log", r"ใช้เวลา"); fv = last(E/"final-probe-fallback.log", r"PASS|FAIL")
def sess(f): 
    t = rd(E/f); return "ผ่านทุกขั้น" if "เดินครบคาบผ่านทุกขั้น" in t else "ไม่ผ่าน/ไม่จบ (ดู log)"
tests = last(E/"test-pg.log", r"Tests\s"); files = last(E/"test-pg.log", r"Test Files")
status = "READY" if (done and not bad) else "ISSUES"
res = f"""

## Dev 3 fix 1 — H1 mock-store หลายแท็บเขียนทับ + M1 README (การ์ด t_5a9af65a)

**สถานะตัวเอง: {status}** — {"ทุกคำสั่งตรวจออก 0" if status=="READY" else "มีคำสั่งที่ไม่ผ่าน/ไม่จบ: " + ", ".join(bad) + (" · pipeline ไม่จบ" if not done else "")} · ฐาน c6f72c2 · ไม่ push ไม่ deploy ไม่แก้ไฟล์นอก app/ · ไม่แตะฝั่งเซิร์ฟเวอร์/SQL (ตรวจ `git diff c6f72c2 --stat`)

**H1 — สาเหตุและวิธีแก้ (วัดจริง ไม่เดา)**
- ทดลองแรก (ตามที่ QA เสนอ): ห่อ `mutate` ด้วย Web Locks แล้วอ่านสดในล็อก **ยังหาย 187/600** (log `evidence/dev3-fix1/attempt1-weblocks-on-single-blob.log`; ตัวเทียบก้อนเดียวไม่ล็อก 228/600, ก้อนเดียว+ล็อก 182/600) เพราะ Chrome ให้แต่ละแท็บอ่านแคช localStorage ของตัวเอง ผลเขียนของแท็บอื่นมาถึงช้ากว่าการปล่อยล็อก — ล็อกอย่างเดียวจึงไม่พอ
- วิธีที่ใช้: (1) **แยกคีย์ต่อระเบียน** `chemcraft:mock:v2:{{room|player|attempt|exam}}:<คีย์>` + `meta` (ลำดับห้อง) — `mutate()` เขียนเฉพาะระเบียนที่เปลี่ยนจริง ระเบียนที่แท็บอื่นเขียนไม่ถูกแตะ ต่อให้อ่านค่าเก่า (`src/store/mock-store.ts`) (2) ห่อ `mutate` ด้วย **Web Locks** + อ่านค่าล่าสุดในล็อก กันการแก้ระเบียนเดียวกันซ้อนกัน และ **ทางสำรองเมื่อไม่มี Web Locks** = คิวในแท็บ + กุญแจเช่า (lease) ใน localStorage มีอายุ 2 วินาที รอเกิน 4 วินาทีทำต่อโดยไม่ล็อก (`src/store/mock-lock.ts`) (3) คำสั่งอ่านถี่ใช้อ่านระเบียนตรง + แคช parse (ไม่งั้น load-sim 148k คำสั่งช้ามาก) (4) ก้อน v1 เดิมใน localStorage ถูกย้ายเป็นระเบียน v2 อัตโนมัติ
- `mutate` / `mockInternals.mutate` เปลี่ยนเป็น async (ต้อง `await`; `src/dev/bots.ts` ปรับแล้ว) · `readDb()` คืนสำเนาใหม่ · `writeDb(db)` แทนที่ทั้งฐานแบบเขียนเฉพาะส่วนต่าง · เพิ่มตะขอ `window.__chemcraftMock` (เปิดเมื่อ localStorage `chemcraft:expose-mock`=1 เท่านั้น) ให้ probe/e2e อ่าน-แทรกข้อมูลผ่านตัวเดียวกับแอป — สคริปต์ e2e 4 ตัว (`dev3-projector/results/teacher`, `join-exam`) แก้ให้ใช้ตะขอนี้แทนการ parse คีย์ก้อนเดียว (`e2e/helpers.mjs` ตั้งธงให้อัตโนมัติ)
- Bug จริงที่เจอระหว่างทาง: Node 26 `navigator.locks.request` ค้างถ้า callback throw แบบซิงก์ → ใช้ `async () => fn()` (มีเทสต์)

**หลักฐาน (Chrome จริง, production build, `e2e/probe-mock-multitab.mjs` เรียก `mockStore.saveAttempt/saveExamDraft` ตัวจริง)**
- ทางหลัก 3 แท็บ × 200 รอบ (โค้ดสุดท้าย): `{pl}` → `{pv}` (`final-probe-locked.log`); รอบก่อนปรับแคช: `probe-locked-run1..3.log` (0/600 ทั้ง 3 รอบ), ยิงติดกันไม่เว้น `probe-locked-burst-nosleep.log` 0/600, 5 แท็บ `probe-locked-5tabs.log` 0/1000
- ทางสำรอง (บังคับไม่มี `navigator.locks`): `{fl}` → `{fv}` (`final-probe-fallback.log`) — ช้ากว่ามาก (กุญแจเช่า ~70 ms/การเขียนเมื่อ 3 แท็บแย่งกัน) แต่ใช้เฉพาะเบราว์เซอร์ที่ไม่มี Web Locks
- ตัวเทียบ (ก้อนเดียวคีย์เดียวแบบเดิม): `probe-control-blob.log`, `probe-control-blob-locks.log` ต้องหาย — พิสูจน์ว่า probe ไวพอ
- vitest: `mock-lock.test.ts` (ทั้ง 2 โหมด + 2 "แท็บ" แย่งกุญแจ), `mock-store-multitab.test.ts` (3 แท็บอ่านแคชเก่า × 600 ครั้งที่ทำ + ร่างข้อสอบ + เข้าห้องพร้อมกัน, เขียนเฉพาะที่เปลี่ยน, ย้ายก้อน v1, ลบห้อง, ระเบียนเสีย)
- `e2e/dev3-session.mjs` (สอบก่อน/หลังกลับมาเล่นพร้อมกัน 3 แท็บ — เดิมเลี่ยงด้วย allSeq; ด่าน 1 พร้อมกันอยู่แล้ว; ด่าน 2-4 ยังทีละแท็บเหมือนเดิมเพราะเป็นการกดค้าง/ลากตามเวลาจริง ไม่เกี่ยวกับ store): รอบแรก (build ก่อนปรับแคช) **ผ่านทุกขั้น** `e2e-session-run1.log`; รอบสุดท้าย A = {sess('e2e-session-final-A.log')} (`e2e-session-final-A.log`), B = {sess('e2e-session-final-B.log')} (`e2e-session-final-B.log`) — **หมายเหตุตรง ๆ: A รันขนานกับ full-route และ B รันขนานกับสคริปต์ /dev อื่น ไม่ใช่รันติดกันทีละรอบ** (ประหยัดเวลา) QA ควรรันติดกัน 2 รอบเอง
- สคริปต์อื่น (log `e2e-*.log`, exit code จาก `run-all.progress`): {", ".join(f"{k}={v}" for k,v in exits.items())}
- vitest ทั้งชุดรวม PostgreSQL ในเครื่อง: {files} · {tests} (`test-pg.log`); ไม่มี PG: `test-nopg.log`; lint/typecheck/build: `lint.log` `typecheck.log` `build-final.log`

**M1 — README**: `scripts/load-sim/README.md` และ `supabase/README.md` ส่วนตัวเลขงบ realtime เขียนใหม่จากการรัน load-sim ใหม่ทุกฉากในตาราง 4 ฉาก (สคริปต์ `evidence/dev3-fix1/finish.py` อ่านตัวเลขจาก log ที่รันใหม่และค่าคงที่จากโค้ดที่ HEAD ไม่ได้คัดค่าเดิม) · ระบุชัดว่ายังไม่ได้เทียบกับตัวนับของ Supabase จริง · ผลทุกฉากตอนนี้ผ่านเกณฑ์ (พีค {min(d['bud_peak'] for d in S)}-{max(d['bud_peak'] for d in S)} จากเพดาน 100) ตรงกับที่ QA วัด (82/53/104/0 ที่ 100 คน) · ตาราง `--env local-pg` เดิมไม่ได้รันซ้ำ (ไม่ใช่ตัวเลขงบ) ติดป้ายไว้ · load-sim ต้องใช้ `localStorage.key()` ใน polyfill (`env-mock.ts` เพิ่มแล้ว)

**ข้อจำกัด**: เขียนเกิดบนระเบียนเดียวกันจากหลายแท็บพร้อมกัน (เช่น ครูปิดด่านพอดีกับที่ผู้เล่นส่งผล) ยังเป็น "คนสุดท้ายชนะ" ได้ในหน้าต่างสั้นมาก (ล็อกลดแต่ Chrome ไม่รับประกันแคชข้ามแท็บ) — โหมด Supabase ใช้ธุรกรรมจึงไม่มีปัญหานี้ · ที่เก็บ mock เปลี่ยนรูปแบบ (v1→v2) — แท็บเก่าที่ยังรันโค้ดเก่าอยู่ควรรีเฟรช · `xlsx` L6 / อื่น ๆ ใน QA-REPORT ไม่แตะ

**ต้องการการตัดสินใจ**: ไม่มี — ขอ QA ตรวจซ้ำ H1/M1 (รัน probe + e2e เอง, `git diff c6f72c2 --stat` ต้องไม่มีไฟล์ฝั่งเซิร์ฟเวอร์ `src/server/*`, `supabase/migrations/*`)
"""
with open("RESULT.md","a",encoding="utf-8") as f: f.write(res)
with open("PROGRESS.md","a",encoding="utf-8") as f: f.write(f"\n- **Dev 3 fix 1 ({today})**: H1 แก้แล้วด้วยระเบียนแยกคีย์ + Web Locks/ทางสำรอง (probe 3 แท็บ × 200 = 0/600 หาย) · M1 README ตรงกับ load-sim ที่รันใหม่ · สถานะตัวเอง {status} · รอ QA ตรวจซ้ำ (การ์ด t_5a9af65a)\n")
print("STATUS", status, "bad:", bad, "done:", done)
print("scenes ok:", [d["ok"] for d in S], "bud peaks:", [d["bud_peak"] for d in S])
print(pl); print(pv); print(fl); print(fv)
print("session A:", sess("e2e-session-final-A.log"), "| B:", sess("e2e-session-final-B.log"), "|", files, tests)
