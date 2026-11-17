"use client";
/**
 * เฉลยวิธีคิดรายด่าน (แบบ student/08-answers สถานะ 0-4)
 * แท็บ 4 ด่าน — ด่านที่ครูยังไม่ปิดมีไอคอนกุญแจและเปิดไม่ได้ (แสดงเหตุผล ไม่ใช่หน้าว่าง) ด่านที่ปิดแล้วเห็นเนื้อหาเต็ม
 * ปุ่มย้อนที่หัวจอเป็นส่วนเพิ่มจากแบบ (แบบเป็นหน้าลิงก์ แอปจริงต้องกลับไปหน้ารอ/จบเกมได้)
 */
import { useEffect, useState } from "react";
import type { MissionAnswerReply, MissionId } from "@/core";
import { MISSION_IDS } from "@/core";
import { Icon } from "@/ui/icons";
import { FEATURE_FLAGS } from "@/content/feature-flags";
import { useStudent } from "../context";
import { isAnswerUnlocked, mineRows, unlockedMissions } from "../answers-logic";
import { buildAnswerHintBox } from "../score-logic";
import { PlainHeader } from "../ui";
import { XrayEntry } from "../xray/xray-entry";
import { AnswerContent } from "./AnswerContent";

export function AnswersScreen(props: { initialMission: MissionId; onBack: () => void }) {
  const { initialMission, onBack } = props;
  const { room, session, attempts, hintOpens, store } = useStudent();
  const [cur, setCur] = useState<MissionId>(initialMission);
  const unlocked = isAnswerUnlocked(room, cur);
  const others = unlockedMissions(room);
  const hintBox = unlocked ? buildAnswerHintBox(cur, attempts, hintOpens) : null;
  // เนื้อหาเฉลยมาจากเซิร์ฟเวอร์เท่านั้น (Dev 8) และเซิร์ฟเวอร์ส่งหลังครูปิดด่านเท่านั้น — ไม่อยู่ในบันเดิล
  const [loaded, setLoaded] = useState<{ mission: MissionId; reply: MissionAnswerReply | "error" } | null>(null);
  const roomSig = `${room.phase}|${room.closedMissions.join(",")}`;
  useEffect(() => {
    if (!unlocked) return;
    let alive = true;
    store
      .getMissionAnswer(session, cur)
      .then((reply) => alive && setLoaded({ mission: cur, reply }))
      .catch(() => alive && setLoaded({ mission: cur, reply: "error" }));
    return () => {
      alive = false;
    };
  }, [store, session, cur, unlocked, roomSig]);
  const reply = loaded && loaded.mission === cur ? loaded.reply : null;
  return (
    <section className="screen" data-active aria-label="เฉลยวิธีคิด" data-testid="answers" data-mission={cur} data-locked={unlocked ? "0" : "1"}>
      <PlainHeader title="เฉลยวิธีคิด" line={`เลขที่ ${session.studentNumber} ห้อง ${session.classroom}`} onBack={onBack} />
      <nav className="tabs4" aria-label="เฉลยรายด่าน">
        {MISSION_IDS.map((m) => {
          const lk = !isAnswerUnlocked(room, m);
          return (
            <button key={m} type="button" aria-pressed={m === cur} data-testid={`answers-tab-${m}`} data-locked={lk ? "1" : "0"} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }} onClick={() => setCur(m)}>
              {lk ? <Icon name="lock" size={14} /> : null}ด่าน {m}
            </button>
          );
        })}
      </nav>
      <div className="col">
        {unlocked && reply && reply !== "error" && reply.kind === "doc" ? (
          <AnswerContent doc={reply.doc} mine={mineRows(cur, attempts)} hints={hintBox} xray={FEATURE_FLAGS.xray && (cur === 3 || cur === 4) ? <XrayEntry mission={cur} /> : undefined} />
        ) : unlocked ? (
          <p className="sub" data-testid="answers-loading" role="status">
            {reply === "error" ? "โหลดเฉลยไม่สำเร็จ ลองกลับเข้าหน้านี้ใหม่อีกครั้ง" : reply?.kind === "locked" ? "เฉลยด่านนี้ยังไม่เปิด" : "กำลังโหลดเฉลย"}
          </p>
        ) : (
          <>
            <div className="locked" data-testid="answers-locked" style={{ flexDirection: "column", alignItems: "flex-start", padding: 16, gap: 8 }}>
              <Icon name="lock" size={28} />
              <strong style={{ color: "var(--ink)", fontSize: "var(--text-lg)" }}>เฉลยด่าน {cur} จะเปิดเมื่อครูปิดด่าน</strong>
              <span style={{ fontSize: "var(--text-md)" }}>
                ตอนนี้ด่าน {cur} ยังไม่ปิด เปิดเฉลยก่อนจะทำให้เพื่อนที่ยังทำไม่เสร็จเห็นคำตอบ
                {others.length ? ` ดูเฉลยด่าน ${others.join(" และ ")} ได้เลย` : ""}
              </span>
            </div>
            {others.map((m) => (
              <button key={m} className="act wide" type="button" data-testid={`answers-go-${m}`} style={{ justifyContent: "center", minHeight: 52 }} onClick={() => setCur(m)}>
                ดูเฉลยด่าน {m}
              </button>
            ))}
          </>
        )}
      </div>
    </section>
  );
}
