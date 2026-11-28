import { describe, expect, it } from "vitest";
import { MISSION_IDS, SCORE_TABLE } from "./index";
import { hintTextOf, hintTextRowIds } from "./server";

describe("hints-data (Topic 5.1)", () => {
  it("มีข้อความคำใบ้ครบทั้ง 18 ข้อใน SCORE_TABLE และแต่ละข้อมี 3 ระดับ", () => {
    const expectedIds = MISSION_IDS.flatMap((m) => SCORE_TABLE[m].map((r) => r.id));
    expect(hintTextRowIds().sort()).toEqual(expectedIds.sort());
    for (const id of expectedIds) {
      for (const lv of [1, 2, 3] as const) {
        expect((hintTextOf(id, lv) ?? "").trim().length).toBeGreaterThan(0);
      }
    }
  });
});
