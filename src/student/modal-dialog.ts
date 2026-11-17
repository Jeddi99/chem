"use client";
/**
 * หน้าต่างยืนยันแบบ modal (การ์ด Dev 6): กักโฟกัสคีย์บอร์ดในหน้าต่าง + กด Esc = ปุ่มที่ปลอดภัย (อยู่ต่อ) + คืนโฟกัสให้ปุ่มที่เปิดหน้าต่าง
 *  - ตอนเปิด: โฟกัสไปที่องค์ประกอบ [data-autofocus] (ปุ่มที่ปลอดภัย) ถ้าไม่มีใช้ตัวแรกที่โฟกัสได้
 *  - Tab/Shift+Tab วนอยู่ในหน้าต่าง · โฟกัสที่หลุดออกนอกหน้าต่าง (เช่น คลิกพื้นหลัง/เครื่องมือช่วย) ถูกดึงกลับ
 *  - Esc เรียก onEscape (ผู้เรียกส่งให้เท่ากับปุ่ม "อยู่ต่อ")
 *  - ตอนปิด: คืนโฟกัสให้ปุ่มที่เปิดหน้าต่างโดยไม่เลื่อนหน้า (preventScroll)
 * ใช้เฉพาะเมื่อ active = true (หน้าต่างเดิมของด่านแล็บไม่เปิดใช้ จึงไม่เปลี่ยนพฤติกรรมเดิม)
 */
import { useEffect, useRef } from "react";
import type { RefObject } from "react";

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusablesIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
}

/** ตำแหน่งโฟกัสถัดไปเมื่อกด Tab ในหน้าต่าง (วนรอบ) — คืน null = ปล่อยให้เบราว์เซอร์ทำเอง (ยังอยู่ในหน้าต่าง) */
export function nextTabTarget(list: readonly HTMLElement[], current: Element | null, shift: boolean): HTMLElement | null {
  if (list.length === 0) return null;
  const i = current ? list.indexOf(current as HTMLElement) : -1;
  if (i === -1) return shift ? list[list.length - 1] : list[0];
  if (shift && i === 0) return list[list.length - 1];
  if (!shift && i === list.length - 1) return list[0];
  return null;
}

export function useModalDialog(ref: RefObject<HTMLElement | null>, active: boolean, onEscape: () => void, returnFocusTo?: RefObject<HTMLElement | null>): void {
  const escRef = useRef(onEscape);
  useEffect(() => {
    escRef.current = onEscape;
  });

  useEffect(() => {
    const root = ref.current;
    if (!root || !active) return;
    // ปุ่มที่เปิดหน้าต่าง: ส่งมาทาง returnFocusTo (ปลอดภัยกว่า — พื้นหลังที่ inert ทำให้โฟกัสหลุดก่อน effect ทำงาน และบางเบราว์เซอร์ไม่โฟกัสปุ่มตอนแตะ)
    // ไม่ส่ง = ใช้องค์ประกอบที่โฟกัสอยู่ตอนเปิด
    const returnEl = returnFocusTo?.current ?? null;
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    const home = (): HTMLElement | null => root.querySelector<HTMLElement>("[data-autofocus]") ?? focusablesIn(root)[0] ?? null;
    home()?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        escRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const list = focusablesIn(root);
      if (list.length === 0) {
        e.preventDefault();
        return;
      }
      const target = nextTabTarget(list, document.activeElement, e.shiftKey);
      if (target) {
        e.preventDefault();
        target.focus({ preventScroll: true });
      }
    };
    const onFocusIn = (e: FocusEvent) => {
      if (e.target instanceof Node && !root.contains(e.target)) home()?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocusIn);
      const back = returnEl ?? opener;
      if (back && back.isConnected) back.focus({ preventScroll: true });
    };
  }, [ref, active, returnFocusTo]);
}
