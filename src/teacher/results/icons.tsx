/** ไอคอนเส้นที่แบบ 03-dashboard ใช้และ `@/ui/icons` ยังไม่มี (path คัดจากแบบที่อนุมัติ) — ไอคอนอื่นใช้ `Icon` จาก `@/ui/icons` */
import type { ReactNode } from "react";

const PATHS = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M16.5 16.5L21 21" />
    </>
  ),
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />,
  download: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
  sort: <path d="M7 5v14M3 15l4 4 4-4M14 6h7M14 11h5M14 16h3" />,
} satisfies Record<string, ReactNode>;

export type ResultsIconName = keyof typeof PATHS;

export function RIcon({ name, size = 20, sw = 2 }: { name: ResultsIconName; size?: number; sw?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}
