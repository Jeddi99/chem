/** ชนิดของ scripts/check-secret-content.mjs (ให้เทสต์ TypeScript ใช้ได้โดย tsc ผ่าน) */
export const SCRIPT_PATH: string;
export const MIN_RATIONALES: number;
export const MIN_LEVEL3_HINTS: number;
export const MOCK_MODE_MARKER: string;
export const SECRET_IDENTIFIERS: string[];
export const ANSWER_CONTEXT_STRINGS: string[];
export const BUILD_ENV: Record<string, string>;
export interface ExtractedSecrets {
  rationales: Array<{ id: string; text: string }>;
  hints: Array<{ id: string; level: number; text: string }>;
  answers: Array<{ id: string; text: string }>;
  sharedWithPublic: string[];
  contexts: string[];
  identifiers: string[];
}
export interface Needle {
  kind: string;
  id: string;
  label: string;
  variants: string[];
}
export interface SecretFinding {
  kind: string;
  id: string;
  label: string;
  line: number;
  file?: string;
}
export interface SecretScanResult {
  scannedFiles: number;
  scannedBytes: number;
  findings: Array<SecretFinding & { file: string }>;
  mockMode: string[];
}
export function extractSecrets(root?: string): ExtractedSecrets;
export function textVariants(text: string): string[];
export function buildNeedles(secrets: ExtractedSecrets): Needle[];
export function scanText(text: string, needles: Needle[]): SecretFinding[];
export function scanDirs(roots: Array<{ dir: string; prerenderedOnly?: boolean }>, needles: Needle[]): SecretScanResult;
export function main(argv?: string[], io?: { log: (s: string) => void; err: (s: string) => void }, appDir?: string): number;
