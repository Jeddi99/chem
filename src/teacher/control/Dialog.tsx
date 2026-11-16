"use client";
/**
 * หน้าต่างยืนยัน (modal) ของหน้าครู — โฟกัสเข้าปุ่มที่ปลอดภัยก่อน (data-autofocus), Tab วนอยู่ในหน้าต่าง,
 * Esc = ยกเลิก (ฟังที่ document เพื่อให้ใช้ได้แม้โฟกัสหลุดไปที่ตัวหน้าต่าง), คืนโฟกัสให้ปุ่มที่เปิดหน้าต่างเมื่อปิด
 */
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog({
  labelledBy,
  describedBy,
  role = "dialog",
  onClose,
  dismissOnScrim = false,
  children,
}: {
  labelledBy: string;
  describedBy?: string;
  role?: "dialog" | "alertdialog";
  onClose: () => void;
  /** คลิกพื้นหลังเพื่อปิด (ไม่ใช้กับหน้าต่างที่มีช่องพิมพ์ เพื่อไม่ให้ข้อความหาย) */
  dismissOnScrim?: boolean;
  children: ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const box = boxRef.current;
    const first = box?.querySelector<HTMLElement>("[data-autofocus]") ?? box?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !boxRef.current) return;
      const items = Array.from(boxRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement;
      const inside = boxRef.current.contains(active);
      if (e.shiftKey && (active === firstEl || !inside)) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && (active === lastEl || !inside)) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (prev && document.contains(prev)) prev.focus();
    };
  }, []);

  return (
    <div
      className="scrim"
      onMouseDown={(e) => {
        if (dismissOnScrim && e.target === e.currentTarget) closeRef.current();
      }}
    >
      <div ref={boxRef} className="dlg" role={role} aria-modal="true" aria-labelledby={labelledBy} aria-describedby={describedBy}>
        {children}
      </div>
    </div>
  );
}
