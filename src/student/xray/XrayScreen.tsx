"use client";
/**
 * Molecular X-Ray (ตัวหน้าต่าง) — อ่านครั้งที่ทำของผู้เล่นจาก context แล้วคำนวณโมเดลต่อด่าน ถือสถานะแค่ของหน้าต่างนี้ (ด่านที่เลือก แถบเลื่อน แบ่งใช้)
 * ไม่เรียก saveAttempt/recordAction → ไม่เป็นการกระทำในแล็บ ไม่กระทบคะแนน โหลดแบบ lazy เฉพาะตอนผู้เล่นกดเปิด (ธงปิด = ไม่เคยถูกโหลด)
 * ทำงานบนหน้าต่างทับ (portal ไปที่ #stu-body พื้นที่ใต้แถบปิดด่าน; ถ้าไม่มีใช้ #phone): ปิดได้ด้วยปุ่ม ✕ หรือปุ่ม Esc · ระหว่างเปิดหน้าจอข้างล่างโฟกัสไม่ได้ (inert) · ปิดแล้วโฟกัสกลับที่ปุ่มเปิด
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useStudent } from "../context";
import { XRAY_MISSIONS, pickXrayModels } from "./xray-logic";
import type { XrayMission } from "./xray-logic";
import { XrayView } from "./XrayView";

export default function XrayScreen({ initialMission, onClose }: { initialMission: XrayMission; onClose: () => void }) {
  const { attempts } = useStudent();
  const models = useMemo(() => pickXrayModels(attempts), [attempts]);
  const [chosen, setChosen] = useState<XrayMission>(initialMission);
  // ตำแหน่งแถบเลื่อน: null = ปลายสุด (ปริมาตรสุดท้ายของผู้เล่น) — เปลี่ยนด่านแล้วกลับไปปลายสุด เหมือนแบบ
  const [pos, setPos] = useState<number | null>(null);
  const [split, setSplit] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  const mission: XrayMission = models[chosen] ? chosen : (XRAY_MISSIONS.find((x) => models[x]) ?? chosen);
  const m = models[mission];

  // ไม่มีข้อมูลให้แสดงแล้ว (เช่น ครั้งที่ทำเปลี่ยน) → ปิดหน้าต่างเอง ไม่ค้างหน้าว่าง
  useEffect(() => {
    if (!m) onClose();
  }, [m, onClose]);

  useEffect(() => {
    const btn = closeRef.current;
    btn?.focus();
    const root = btn?.closest("section");
    const phone = root?.parentElement;
    const blocked: HTMLElement[] = [];
    if (phone && root) {
      for (const el of Array.from(phone.children)) {
        if (el !== root && el instanceof HTMLElement && !el.inert) {
          el.inert = true;
          blocked.push(el);
        }
      }
    }
    return () => {
      for (const el of blocked) el.inert = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!m) return null;
  const slider = Math.min(m.sliderMax, Math.max(m.sliderMin, pos ?? m.sliderMax));
  return (
    <XrayView
      models={models}
      mission={mission}
      slider={slider}
      split={split && slider >= m.sliderMax}
      closeRef={closeRef}
      onMission={(x) => {
        setChosen(x);
        setPos(null);
        setSplit(false);
      }}
      onSlider={(v) => {
        setPos(v);
        if (v < m.sliderMax) setSplit(false);
      }}
      onSplit={() => setSplit((s) => !s)}
      onClose={onClose}
    />
  );
}
