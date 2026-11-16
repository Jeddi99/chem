import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectorApp } from "@/projector/ProjectorApp";

export const metadata: Metadata = {
  title: "จอโปรเจกเตอร์ — ChemCraft Lab",
  description: "จอหน้าห้อง: PIN เข้าห้อง ความคืบหน้าของด่าน และแท่นรางวัล",
  robots: { index: false },
};

// ?room=<roomId> อ่านด้วย useSearchParams ใน ProjectorApp (ต้องอยู่ใน Suspense ตามเอกสาร Next)
export default function Projector() {
  return (
    <Suspense fallback={null}>
      <ProjectorApp />
    </Suspense>
  );
}
