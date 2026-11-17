"use client";
/**
 * จุดเปิด Molecular X-Ray (แบบ: `<a data-optional="xray">` บนหน้าผลด่าน 3-4 และแถวในเฉลยด่าน 3-4 — เป็นจุดเดียวที่หน้าอื่นเกี่ยวกับ X-Ray)
 * เข้าถึงผ่าน `XrayEntry` (xray-entry.tsx) เท่านั้น ซึ่ง lazy-import ไฟล์นี้เฉพาะเมื่อธงเปิด (ธงปิด = bundler ตัดไฟล์นี้และหน้าต่างทิ้งทั้งหมด) และเมื่อด่านนี้มีครั้งที่จบมีผลที่มีตัวละลาย
 * ตัวหน้าต่างโหลดแบบ lazy ตอนกดเท่านั้น และไม่เปิดระหว่างทำแล็บ (หน้าผล/เฉลยเท่านั้น) เพื่อไม่ให้ภาพกลายเป็นตัวช่วยตอบ
 */
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/ui/icons";
import { useStudent } from "../context";
import { STU_BODY_ID } from "../closing-logic";
import { pickXrayModel } from "./xray-logic";
import type { XrayMission } from "./xray-logic";

const XrayScreen = lazy(() => import("./XrayScreen"));

export default function XrayEntrySlot({ mission, label = "ดูภาพโมเลกุล (Molecular X-Ray)" }: { mission: XrayMission; label?: string }) {
  const { attempts } = useStudent();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const has = useMemo(() => pickXrayModel(attempts, mission) !== null, [attempts, mission]);
  // ปิดหน้าต่างแล้วคืนโฟกัสที่ปุ่มเปิด — ต้องรอให้ inert ของหน้าข้างล่างถูกถอดก่อน (cleanup ของหน้าต่างรันก่อน effect นี้ในรอบ commit เดียวกัน)
  useEffect(() => {
    if (wasOpen.current && !open) btn.current?.focus();
    wasOpen.current = open;
  }, [open]);
  if (!has && !open) return null;
  const close = () => setOpen(false);
  return (
    <>
      <button ref={btn} className="entry" type="button" data-optional="xray" data-testid="xray-entry" data-mission={mission} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Icon name="atom" size={22} />
        <span>{label}</span>
        <Icon name="chevRight" size={18} />
      </button>
      {open
        ? createPortal(
            <Suspense fallback={<section className="screen" data-active aria-busy="true" aria-label="กำลังเปิด Molecular X-Ray" />}>
              <XrayScreen initialMission={mission} onClose={close} />
            </Suspense>,
            document.getElementById(STU_BODY_ID) ?? document.getElementById("phone") ?? document.body,
          )
        : null}
    </>
  );
}
