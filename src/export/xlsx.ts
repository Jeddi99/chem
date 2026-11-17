/**
 * ส่งออก Excel (.xlsx) 4 แผ่นจากตัวสร้างแถวใน core (`buildExportSheets`) — ไม่มีชื่อนักเรียน (ข้อมูลไม่มีชื่ออยู่แล้ว ADR 0001)
 * แพ็กเกจ `xlsx` (SheetJS 0.18.5) ใช้เขียนไฟล์เท่านั้น ไม่อ่านไฟล์จากภายนอกในแอป (อ่านกลับเฉพาะในโค้ดทดสอบ)
 * ด่านที่ขาด = ช่องว่าง (null → ไม่เขียนเซลล์) ตัวเลขเป็นตัวเลข ไม่ใช่ข้อความ
 */
import * as XLSX from "xlsx";
import { ATTEMPT_COLUMNS, ERROR_COLUMNS, EXAM_COLUMNS, INDIVIDUAL_COLUMNS, SHEET_NAMES, buildExportSheets } from "@/core/excel-rows";
import type { ExportInput, Row } from "@/core/excel-rows";
import type { TeacherSnapshot } from "@/store/types";

const HEADERS: Record<string, string[]> = {
  [SHEET_NAMES.individual]: INDIVIDUAL_COLUMNS,
  [SHEET_NAMES.attempts]: ATTEMPT_COLUMNS,
  [SHEET_NAMES.exam]: EXAM_COLUMNS,
  [SHEET_NAMES.errors]: ERROR_COLUMNS,
};

export function snapshotToExportInput(s: Pick<TeacherSnapshot, "players" | "attempts" | "exams">): ExportInput {
  return {
    players: s.players.map((p) => ({ classroom: p.classroom, studentNumber: p.studentNumber })),
    attempts: s.attempts,
    exams: s.exams.map((e) => ({ player: e.player, phase: e.phase, answers: e.answers, score: e.score })),
  };
}

function toSheet(rows: Row[], header: string[]): XLSX.WorkSheet {
  const ws = XLSX.utils.json_to_sheet(rows, { header, skipHeader: false });
  ws["!cols"] = header.map((h) => ({ wch: Math.min(40, Math.max(8, h.length + 2)) }));
  return ws;
}

export function buildWorkbook(input: ExportInput): XLSX.WorkBook {
  const sheets = buildExportSheets(input) as unknown as Record<string, Row[]>;
  const wb = XLSX.utils.book_new();
  for (const name of Object.keys(HEADERS)) XLSX.utils.book_append_sheet(wb, toSheet(sheets[name] ?? [], HEADERS[name]), name);
  return wb;
}

/** ไบต์ของไฟล์ .xlsx */
export function workbookBytes(input: ExportInput): Uint8Array {
  return new Uint8Array(XLSX.write(buildWorkbook(input), { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}

export function exportFileName(classroom: string, now: Date = new Date()): string {
  const safe = classroom.replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^-+|-+$/g, "") || "room";
  const p = (n: number) => String(n).padStart(2, "0");
  return `chemcraft-${safe}-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}.xlsx`;
}

/** ดาวน์โหลดจากเบราว์เซอร์ (คืนชื่อไฟล์) */
export function downloadSnapshotXlsx(s: TeacherSnapshot): string {
  const bytes = workbookBytes(snapshotToExportInput(s));
  const name = exportFileName(s.room.classroom);
  const blob = new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return name;
}
