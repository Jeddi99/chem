"use client";
/**
 * รอครูเริ่ม + เข้าห้องสาย (ขั้น 2) — แบบที่อนุมัติ student/01-join สถานะ 4 (รอครู) 5 (เน็ตหลุด) 6 (กลับเข้าเอง) 7 (เข้าสาย)
 * หน้ารอไม่มีปุ่มให้กด (ยกเว้นตอนเน็ตหลุด: "ลองต่อใหม่ตอนนี้" เป็นทางเลือก) จอเปลี่ยนเองเมื่อครูเปิดขั้นถัดไป
 */
import { missionOfPhase } from "@/store";
import { Icon } from "@/ui/icons";
import { WaitArt } from "@/ui/wait-art";
import { useStudent } from "../context";
import { Brand, BIG_BTN_STYLE, MID_BTN_STYLE, NetBanner, RoomChip } from "../ui";

export function WaitingScreen() {
  const { room, session, net } = useStudent();
  const off = !net.online;
  const badge = off ? (
    <span className="st-badge" data-testid="wait-badge">
      ไม่ได้เชื่อมต่อ
    </span>
  ) : (
    <span className="st-badge ok" data-testid="wait-badge">
      <Icon name="check" size={16} sw={3} />
      {net.justBack ? "เชื่อมต่อแล้ว" : "เชื่อมต่ออยู่"}
    </span>
  );
  return (
    <section className="screen" data-active aria-label="รอครูเริ่ม" data-testid="waiting">
      <Brand />
      <div className="col">
        <NetBanner net={net} studentNumber={session.studentNumber} classroom={session.classroom} />
        <RoomChip classroom={session.classroom} studentNumber={session.studentNumber} />
        <h1 className="h1">รอครูเริ่ม</h1>
        <WaitArt dim={off} />
        <div className="count-line" data-testid="wait-count">
          <span>เข้าห้องแล้ว</span>
          <b>{room.joinedCount}</b>
          <span>คน</span>
        </div>
        {badge}
        {off ? (
          <button className="act wide push" type="button" style={MID_BTN_STYLE} onClick={net.retryNow}>
            ลองต่อใหม่ตอนนี้
          </button>
        ) : (
          <p className="sub push" style={{ textAlign: "center" }}>
            ไม่ต้องกดอะไร หน้านี้จะเปลี่ยนเองเมื่อครูเริ่มสอบก่อนเรียน
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * เข้าห้องหลังครูเริ่มด่านแล้ว: เริ่มที่ด่านปัจจุบัน ส่วนที่ผ่านมาเป็น "ค่าว่าง" (ไม่ได้ทำ ไม่ใช่ "ไม่เสร็จ") — ไม่ต้องย้อนไปทำ
 */
export function LateJoinScreen({ onStart }: { onStart: () => void }) {
  const { room, session, attempts } = useStudent();
  const current = missionOfPhase(room.phase) ?? 1;
  const doneOf = (m: number) => attempts.some((a) => a.mission === m);
  const rows: Array<[string, string]> = [["สอบก่อนเรียน", "ค่าว่าง"]];
  for (let m = 1; m < current; m++) rows.push([`ด่าน ${m}`, doneOf(m) ? "ทำแล้ว" : "ค่าว่าง"]);
  rows.push([`ด่าน ${current}`, "เริ่มตอนนี้"]);
  return (
    <section className="screen" data-active aria-label="เข้าห้องสาย" data-testid="late-join">
      <Brand />
      <div className="col">
        <RoomChip classroom={session.classroom} studentNumber={session.studentNumber} />
        <h1 className="h1">ครูเปิดด่าน {current} อยู่</h1>
        <p className="lead">เธอเข้าห้องหลังจากเริ่มไปแล้ว จึงเริ่มที่ด่านปัจจุบัน ส่วนที่ผ่านมาแล้วจะเป็นค่าว่างในผลของเธอ ไม่ต้องย้อนไปทำ</p>
        <dl className="facts-row">
          {rows.map(([label, value]) => (
            <Row key={label} label={label} value={value} />
          ))}
        </dl>
        <p className="sub">ค่าว่างต่างจาก ไม่เสร็จ: ค่าว่างคือไม่ได้ทำ ส่วน ไม่เสร็จคือเริ่มแล้วแต่ไม่ได้ผลก่อนครูปิดด่าน</p>
        <button className="act primary wide push" type="button" style={BIG_BTN_STYLE} onClick={onStart} data-testid="late-start">
          เริ่มด่าน {current}
        </button>
      </div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}
