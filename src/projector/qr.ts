/**
 * QR ของลิงก์เข้าห้อง — สร้างด้วย qrcode-generator (ไม่มี dependency เพิ่ม) แล้วคืนเป็นเส้นทาง SVG เส้นเดียว
 * (ทุกโมดูลสีเข้มรวมเป็น path เดียว: ไฟล์เล็กและไม่มีรอยต่อระหว่างช่อง)
 */
import qrcode from "qrcode-generator";

export interface QrPath {
  /** จำนวนโมดูลต่อด้าน รวมขอบขาว (quiet zone) */
  size: number;
  /** ค่า d ของ <path> ในหน่วยโมดูล */
  d: string;
  /** จำนวนโมดูลข้อมูลต่อด้าน (ไม่รวมขอบ) */
  modules: number;
}

export const QR_QUIET_ZONE = 2;

export function makeQrPath(text: string, quiet: number = QR_QUIET_ZONE): QrPath {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const parts: string[] = [];
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!qr.isDark(r, c)) {
        c++;
        continue;
      }
      let end = c;
      while (end < n && qr.isDark(r, end)) end++;
      parts.push(`M${c + quiet} ${r + quiet}h${end - c}v1h${c - end}z`);
      c = end;
    }
  }
  return { size: n + quiet * 2, d: parts.join(""), modules: n };
}
