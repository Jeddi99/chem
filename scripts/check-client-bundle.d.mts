/** ชนิดของ scripts/check-client-bundle.mjs (ให้เทสต์ TypeScript ใช้ได้โดย tsc ผ่าน) */
export interface Finding {
  file: string;
  kind: string;
  label: string;
  why: string;
  line: number;
  col: number;
  context: string;
}
export type TextFinding = Omit<Finding, "file">;
export interface ScanResult {
  scannedFiles: number;
  scannedBytes: number;
  findings: Finding[];
  roots: string[];
}
export interface ScanContext {
  secrets: Array<{ label: string; value: string; variants: string[] }>;
  masks: Array<{ label: string; variants: string[] }>;
}
export const FORBIDDEN_STRINGS: ReadonlyArray<{ needle: string; why: string }>;
export function secretVariants(value: string): string[];
export function scanText(text: string, ctx: ScanContext): TextFinding[];
export function scanDirs(roots: Array<{ dir: string; onlyExt?: Set<string> }>, options?: { teacherCode?: string; secrets?: string[]; baseDir?: string }): ScanResult;
export function formatReport(result: ScanResult): string;
export function main(argv: string[], env: Record<string, string | undefined>, cwd: string, out?: { log(s: string): void; error(s: string): void; warn?(s: string): void }): number;
export const SCRIPT_PATH: string;
