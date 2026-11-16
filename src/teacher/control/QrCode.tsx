/**
 * QR ของลิงก์เข้าห้อง (หน้าครู) — สร้างด้วย qrcode-generator ที่ติดตั้งอยู่แล้ว วาดเป็น <path> เดียว
 * ขอบขาวมาจาก padding ของกรอบ (.qr / .qrs) ตามแบบ จึงไม่ใส่ quiet zone ใน viewBox
 */
import qrcode from "qrcode-generator";

export function qrPath(text: string): { size: number; d: string } {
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
      parts.push(`M${c} ${r}h${end - c}v1h${c - end}z`);
      c = end;
    }
  }
  return { size: n, d: parts.join("") };
}

export function QrCode({ text, size, label = "QR สำหรับเข้าห้องเกม" }: { text: string; size: number; label?: string }) {
  const { size: n, d } = qrPath(text);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} shapeRendering="crispEdges" data-testid="qr">
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#14232B" />
    </svg>
  );
}
