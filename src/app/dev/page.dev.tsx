import { Suspense } from "react";
import { DevPanel } from "@/dev/DevPanel";

// หน้านี้มีเฉพาะตอน dev/test — next.config.ts ตัดไฟล์ *.dev.tsx ออกจาก production build
export default function DevPage() {
  return (
    <Suspense fallback={null}>
      <DevPanel />
    </Suspense>
  );
}
