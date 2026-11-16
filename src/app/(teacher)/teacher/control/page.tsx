import type { Metadata } from "next";
import { Suspense } from "react";
import { ControlApp } from "@/teacher/control/ControlApp";

export const metadata: Metadata = {
  title: "แผงควบคุม — ChemCraft Lab",
  robots: { index: false, follow: false },
};

export default function TeacherControl() {
  return (
    <Suspense fallback={null}>
      <ControlApp />
    </Suspense>
  );
}
