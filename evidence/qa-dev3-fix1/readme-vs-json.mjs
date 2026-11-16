// QA: ดึงพีค/เฉลี่ยจาก last-run*.json เทียบตาราง README (พิมพ์ 1 บรรทัดต่อฉาก)
import fs from "node:fs";
const files = { "2x50 default": "last-run.json", "2x50 nolimiter": "last-run-nolimiter.json", "2x50 stagger5": "last-run-staggered.json", "1x50": "last-run-1room-50.json", "1x32": "last-run-1room-32.json", "local-pg": "last-run-local-pg.json" };
for (const [name, f] of Object.entries(files)) {
  const j = JSON.parse(fs.readFileSync(`scripts/load-sim/${f}`, "utf8"));
  const row = (arr) => (arr || []).map((c) => `${c.label ?? c.name ?? c.id}: peak=${c.peak ?? c.max} avg=${c.avg ?? c.mean ?? ""} total=${c.total ?? c.count ?? ""}`).join(" | ");
  console.log(`\n## ${name} (${f}) conn.max=${j.connections?.max} allPass=${j.allPass} wallSec=${Math.round(j.timing?.wallSec)} exams=${j.activity?.examsSubmitted} completed=${j.activity?.completedAttempts}`);
  console.log("categories:", row(j.categories));
  console.log("groups:", row(j.groups));
  console.log("verdicts:", JSON.stringify(j.verdicts));
  if (j.categories?.[0]) console.log("keys:", Object.keys(j.categories[0]).join(","));
}
