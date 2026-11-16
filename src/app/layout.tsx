import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "ChemCraft Lab",
  description: "แล็บเตรียมสารละลาย — สื่อการสอนเคมี ม.4",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// root layout ไม่ import CSS ใดเลย — CSS แยกตามกลุ่มหน้า ((student) / (teacher) / (projector)) เพราะ class ชื่อซ้ำกันแต่นิยามต่างกัน
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
