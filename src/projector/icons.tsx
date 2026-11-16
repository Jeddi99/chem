/**
 * ไอคอน/หลอดทดลองของจอโปรเจกเตอร์ — path ตรงกับ SVG ในแบบ design/r2-full/projector/02-progress.html (ไม่ใช้ไอคอนอื่น)
 */
import type { ReactNode } from "react";
import type { TubeKind } from "./logic";

interface IconProps {
  size: number;
  stroke?: number;
  children: ReactNode;
}

function Icon({ size, stroke = 2, children }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const FlaskIcon = ({ size = 36, stroke = 2 }: { size?: number; stroke?: number }) => (
  <Icon size={size} stroke={stroke}>
    <path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 001.3 2.2h12.4a1.5 1.5 0 001.3-2.2L14 9V3" />
    <path d="M7.5 15h9" />
  </Icon>
);

export const CheckIcon = ({ size = 30, stroke = 3.2 }: { size?: number; stroke?: number }) => (
  <Icon size={size} stroke={stroke}>
    <path d="M5 13l4 4 10-10" />
  </Icon>
);

export const PenIcon = ({ size = 28, stroke = 2.4 }: { size?: number; stroke?: number }) => (
  <Icon size={size} stroke={stroke}>
    <path d="M4 20l1-4 11-11 3 3L8 19z" />
  </Icon>
);

export const WifiOffIcon = ({ size = 40, stroke = 2.4 }: { size?: number; stroke?: number }) => (
  <Icon size={size} stroke={stroke}>
    <path d="M2 8.8a15 15 0 0120 0M5 12.5a10 10 0 0114 0M8.5 16a5 5 0 017 0" />
    <path d="M12 20h.01M3 3l18 18" />
  </Icon>
);

/** หลอดทดลอง 1 หลอด = ผู้เล่น 1 คน: done = มีของเหลว, work = ว่าง, skip = ของเหลวสีอำพันมีขีด (ไม่เสร็จ — ต่างจากค่าว่างทั้งรูปทรงและป้ายคำ R-10) */
export function Tube({ kind, width, height }: { kind: TubeKind; width: number; height: number }) {
  return (
    <svg width={width} height={height} viewBox="0 0 44 120" aria-hidden="true" focusable="false" className={`tb ${kind}`}>
      {kind === "done" ? <path d="M8,38 Q22,50 36,38 V103 Q36,115 22,115 Q8,115 8,103 Z" fill="var(--liquid)" /> : null}
      {kind === "skip" ? (
        <>
          <path d="M8,84 Q22,91 36,84 V103 Q36,115 22,115 Q8,115 8,103 Z" fill="var(--warn-rule)" />
          <path d="M16,58 H28" stroke="var(--warn)" strokeWidth="4" strokeLinecap="round" />
        </>
      ) : null}
      <path d="M7,4 H37 V103 Q37,116 22,116 Q7,116 7,103 Z" fill="var(--glass)" fillOpacity={kind === "done" ? 0.18 : 0.45} stroke="var(--ink-2)" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M4,4 H40" stroke="var(--ink-2)" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}
