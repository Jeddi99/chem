import type { Metadata, Viewport } from "next";
import "./globals.css";
import "../styles/student.css";
import "../styles/app.css";

export const metadata: Metadata = {
  title: "ChemCraft Lab",
  description: "แล็บเตรียมสารละลาย — สื่อการสอนเคมี ม.4",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
