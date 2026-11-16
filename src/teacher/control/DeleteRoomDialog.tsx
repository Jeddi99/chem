"use client";
/**
 * ลบห้องเกม — ยืนยัน 3 ชั้นตามแบบ:
 *  ชั้น 1 ปุ่ม "ลบห้องเกม" อยู่ห่างจากปุ่มหลัก (ผู้เรียกเป็นคนวาง)
 *  ชั้น 2 หน้าต่างนี้บอกสิ่งที่จะหาย + ให้ Export Excel ก่อน
 *  ชั้น 3 ต้องพิมพ์ชื่อห้องเรียนให้ตรง ปุ่มลบจึงกดได้
 */
import { useState } from "react";
import { Dialog } from "./Dialog";
import { TIcon } from "./icons";
import { deleteNameMatches } from "./logic";

export function DeleteRoomDialog({
  classroom,
  playerCount,
  onCancel,
  onConfirm,
  onExport,
}: {
  classroom: string;
  playerCount: number;
  onCancel: () => void;
  /** ลบจริง — โยนข้อผิดพลาดได้ (หน้าต่างแสดงข้อความและไม่ปิด) */
  onConfirm: () => Promise<void>;
  onExport: () => Promise<void>;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const matches = deleteNameMatches(typed, classroom);

  async function doDelete() {
    if (!matches || busy) return;
    setBusy(true);
    setErr(null);
    try {
      await onConfirm();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "ลบห้องเกมไม่สำเร็จ");
      setBusy(false);
    }
  }

  async function doExport() {
    if (exporting) return;
    setExporting(true);
    setErr(null);
    try {
      await onExport();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Export Excel ไม่สำเร็จ");
    } finally {
      setExporting(false);
    }
  }

  return (
    <Dialog labelledBy="dd-t" role="alertdialog" onClose={onCancel}>
      <h2 id="dd-t" style={{ color: "var(--danger)" }}>
        ลบห้องเกม {classroom} ถาวร
      </h2>
      <div className="warnbox" style={{ borderColor: "var(--danger-rule)", background: "var(--danger-bg)" }}>
        <TIcon name="warn" size={30} sw={2.2} />
        <span>ข้อมูลทั้งหมดของห้องนี้จะหายและกู้คืนไม่ได้</span>
      </div>
      <ul className="list">
        <li>ผู้เล่น {playerCount} คน ผลทุกครั้งที่ทำ 4 ด่าน คะแนนสอบก่อน/หลัง</li>
        <li>จอโปรเจกเตอร์และมือถือของนักเรียนจะออกจากห้อง</li>
      </ul>
      <button type="button" className="btn" style={{ alignSelf: "flex-start" }} onClick={() => void doExport()} disabled={exporting}>
        <TIcon name="download" />
        Export Excel ก่อนลบ
      </button>
      <div className="field">
        <label htmlFor="dd-name">
          พิมพ์ชื่อห้อง <b>{classroom}</b> เพื่อยืนยัน
        </label>
        <input id="dd-name" type="text" value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void doDelete()} data-testid="delete-name" />
      </div>
      {err ? (
        <p className="errline" role="alert">
          <TIcon name="warn" size={18} />
          {err}
        </p>
      ) : null}
      <div className="acts">
        <button type="button" className="btn" onClick={onCancel} data-autofocus>
          ยกเลิก
        </button>
        <button type="button" className={matches ? "btn dangerfill" : "btn"} disabled={!matches || busy} onClick={() => void doDelete()} data-testid="delete-confirm">
          <TIcon name="trash" />
          ลบห้องเกม {classroom} ถาวร
        </button>
      </div>
    </Dialog>
  );
}
