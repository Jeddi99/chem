"use client";
/** ปุ่ม Export Excel + หน้าต่างบอกแผ่นในไฟล์ + ข้อความยืนยันชื่อไฟล์ (แบบ 03-dashboard สถานะ 7-8) — ไฟล์สร้างด้วย downloadSnapshotXlsx */
import { useEffect, useRef, useState } from "react";
import { SHEET_NAMES } from "@/core";
import { downloadSnapshotXlsx } from "@/export/xlsx";
import type { TeacherSnapshot } from "@/store/types";
import { Icon } from "@/ui/icons";
import { RIcon } from "./icons";

const TOAST_MS = 8000;
type Toast = { id: number; kind: "ok"; fileName: string; sheets: number; players: number } | { id: number; kind: "err"; message: string };

export function ExportControl({ snapshot }: { snapshot: TeacherSnapshot | null }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const openBtn = useRef<HTMLButtonElement>(null);
  const downloadBtn = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    downloadBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        openBtn.current?.focus();
      }
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || openBtn.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(t);
  }, [toast]);

  const doDownload = () => {
    if (!snapshot) return;
    seq.current += 1;
    try {
      const fileName = downloadSnapshotXlsx(snapshot);
      setToast({ id: seq.current, kind: "ok", fileName, sheets: Object.keys(SHEET_NAMES).length, players: snapshot.players.length });
    } catch (e) {
      setToast({ id: seq.current, kind: "err", message: e instanceof Error ? e.message : "สร้างไฟล์ไม่สำเร็จ" });
    }
    setOpen(false);
    openBtn.current?.focus();
  };

  return (
    <>
      <button ref={openBtn} className="btn primary" type="button" style={{ minHeight: 44 }} aria-haspopup="dialog" aria-expanded={open} disabled={!snapshot} data-testid="export-open" onClick={() => setOpen((o) => !o)}>
        <RIcon name="download" />
        Export Excel
      </button>
      {open ? (
        <div ref={popRef} className="pop" role="dialog" aria-labelledby="ex-t" data-testid="export-dialog">
          <h2 id="ex-t">Export Excel (.xlsx)</h2>
          <p style={{ margin: 0, fontSize: 15 }}>ไฟล์เดียว 4 แผ่น ตามเลขที่ ไม่มีชื่อนักเรียน</p>
          <ul style={{ fontSize: 14.5 }}>
            <li>
              <b>{SHEET_NAMES.individual}</b> คะแนนครั้งแรกและครั้งดีสุดของแต่ละด่าน (Cognitive Procedural ก่อนหัก, คะแนนด่าน, จำนวนข้อที่เปิดคำใบ้) สอบก่อน/หลัง สถานะ
            </li>
            <li>
              <b>{SHEET_NAMES.attempts}</b> หนึ่งแถวต่อหนึ่งครั้ง พร้อมระดับคำใบ้รายข้อ
            </li>
            <li>
              <b>{SHEET_NAMES.exam}</b> คำตอบรายข้อ ก่อนและหลัง
            </li>
            <li>
              <b>{SHEET_NAMES.errors}</b> รหัส ด้าน จำนวนผู้เล่น แยก 3 กลุ่ม ทำถูกเอง / ทำถูกหลังใช้คำใบ้ / ทำผิด
            </li>
          </ul>
          <div className="pop-acts">
            <button
              className="btn"
              type="button"
              onClick={() => {
                setOpen(false);
                openBtn.current?.focus();
              }}
            >
              ยกเลิก
            </button>
            <button ref={downloadBtn} className="btn primary" type="button" data-testid="export-download" onClick={doDownload}>
              <RIcon name="download" size={18} />
              ดาวน์โหลด .xlsx
            </button>
          </div>
        </div>
      ) : null}
      {toast ? (
        <div className={`toast${toast.kind === "err" ? " err" : ""}`} role="status" data-testid="export-toast">
          <Icon name={toast.kind === "ok" ? "check" : "warn"} size={26} sw={3} />
          <div>
            {toast.kind === "ok" ? (
              <>
                <b>ส่งออกแล้ว</b>
                <span className="fn" data-testid="export-filename">
                  {toast.fileName}
                </span>
                , {toast.sheets} แผ่น, {toast.players} คน
              </>
            ) : (
              <>
                <b>ส่งออกไม่สำเร็จ</b>
                {toast.message}
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
