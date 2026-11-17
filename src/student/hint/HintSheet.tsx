"use client";
/**
 * แผ่นคำใบ้ (การ์ด Dev 7b; แบบ design/r3-hints/student/02-hint-sheet ทุกสถานะ) — แผ่นล่างแบบ modal
 *  - ไม่มีข้อความคำใบ้ในไฟล์นี้ ข้อความมาจาก GameStore.peekHint/openHint เท่านั้น · ไม่มีรายการหัวข้อ ไม่บอกชื่อข้อหรือจำนวนที่ขาด (ผู้เล่นเลือกเองไม่ได้)
 *  - เปิดแผ่น/กดปิด/Esc/พื้นมืดไม่หักคะแนน · หักเฉพาะตอนกด "เปิดระดับ N" · ระดับที่เปิดแล้วอ่านซ้ำไม่เสียเพิ่ม
 *  - ปุ่มที่เสียคะแนนอยู่คนละตำแหน่งกับปุ่มที่เพิ่งกด และกดไม่ได้ HINT_GUARD_MS หลังเปลี่ยนระดับ (aria-disabled ไม่ใช้ disabled เพื่อให้ยังโฟกัสได้)
 *  - modal: ย้ายโฟกัสไปที่หัวแผ่น (tabindex -1) · Tab วนในแผ่น · Esc ปิด · ปิดแล้วคืนโฟกัสที่ปุ่มคำใบ้ (useModalDialog)
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { RefObject } from "react";
import type { HintLevel, MissionId } from "@/core";
import type { HintReply } from "@/store";
import { Icon } from "@/ui/icons";
import { useStudent } from "../context";
import { useModalDialog } from "../modal-dialog";
import { HINT_GUARD_MS, HINT_LEVEL_LIST, HINT_LEVEL_NAME, levelPct, nextOffer, sheetTitle, sheetViewOf } from "./hint-logic";
import type { SheetView } from "./hint-logic";

type State = { s: "loading" } | { s: "error" } | { s: "view"; view: SheetView; justOpened: boolean };

export function HintSheet({ mission, attemptNo, onClose, returnFocusTo }: { mission: MissionId; attemptNo: number; onClose: () => void; returnFocusTo: RefObject<HTMLElement | null> }) {
  const { store, session, reloadHintOpens } = useStudent();
  const [st, setSt] = useState<State>({ s: "loading" });
  const [guarded, setGuarded] = useState(false);
  const busy = useRef(false);
  const guardTimer = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useModalDialog(rootRef, true, onClose, returnFocusTo);

  // คำตอบของที่เก็บ → สิ่งที่แผ่นแสดง · ระดับที่ขอข้ามลำดับ (ข้อที่ระบบเลือกเปลี่ยนไปแล้ว) = อ่านสถานะใหม่ ไม่หักคะแนน
  const resolve = useCallback(
    async (reply: HintReply, justOpened: boolean): Promise<State> => {
      let v = sheetViewOf(reply, attemptNo);
      if (v === null) {
        v = sheetViewOf(await store.peekHint(session, { mission, attemptNo }), attemptNo) ?? { kind: "none" };
        justOpened = false;
      }
      return { s: "view", view: v, justOpened };
    },
    [store, session, mission, attemptNo],
  );

  // เปิดแผ่น = อ่านสถานะ (ไม่หักคะแนน ไม่บันทึกอะไร) — คืนสถานะให้ผู้เรียกตั้งเอง (ไม่ setState ในนี้)
  const fetchState = useCallback(async (): Promise<State> => {
    try {
      return await resolve(await store.peekHint(session, { mission, attemptNo }), false);
    } catch {
      return { s: "error" };
    }
  }, [store, session, mission, attemptNo, resolve]);

  useEffect(() => {
    let on = true;
    void fetchState().then((next) => {
      if (on) setSt(next);
    });
    return () => {
      on = false;
    };
  }, [fetchState]);

  useEffect(
    () => () => {
      if (guardTimer.current !== null) window.clearTimeout(guardTimer.current);
    },
    [],
  );

  const retry = () => {
    setSt({ s: "loading" });
    void fetchState().then(setSt);
  };

  const open = async (level: HintLevel) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const reply = await store.openHint(session, { mission, attemptNo }, level);
      const next = await resolve(reply, reply.kind === "row");
      setSt(next);
      if (next.s === "view" && next.justOpened) {
        // เปลี่ยนระดับแล้วปุ่มเสียคะแนนกดไม่ได้ช่วงสั้น ๆ (กันแตะซ้ำแล้วข้ามระดับ)
        setGuarded(true);
        if (guardTimer.current !== null) window.clearTimeout(guardTimer.current);
        guardTimer.current = window.setTimeout(() => setGuarded(false), HINT_GUARD_MS);
      }
      await reloadHintOpens();
    } catch {
      setSt({ s: "error" });
    } finally {
      busy.current = false;
    }
  };

  const view = st.s === "view" ? st.view : null;
  const title = view ? sheetTitle(view) : "ขอคำใบ้";
  const levelNow: 0 | HintLevel = view?.kind === "row" ? view.level : 0;
  const offer = view && view.kind !== "none" ? nextOffer(levelNow) : null;

  return (
    <>
      <div className="hs-scrim" aria-hidden="true" data-testid="hint-scrim" onClick={onClose} />
      <div ref={rootRef} className="hs" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-busy={st.s === "loading" ? true : undefined} data-testid="hint-sheet" data-state={view ? view.kind : st.s}>
        <div className="hs-h">
          <h2 id={titleId} tabIndex={-1} data-autofocus="" data-testid="hint-title">
            {title}
          </h2>
          <button className="hs-x" type="button" aria-label="ปิดแผ่นคำใบ้ ไม่เสียคะแนน" data-testid="hint-close" onClick={onClose}>
            <Icon name="close" size={22} />
          </button>
        </div>

        <div className="hs-b">
          {st.s === "loading" ? <p className="hs-note">กำลังเปิดคำใบ้</p> : null}
          {st.s === "error" ? (
            <div className="hs-none" role="alert" data-testid="hint-error">
              <Icon name="warn" size={24} />
              <div>
                <p>
                  <b>ขอคำใบ้ไม่สำเร็จ</b>
                </p>
                <p>ลองกดอีกครั้ง คำใบ้ที่เปิดไว้แล้วไม่หาย</p>
              </div>
            </div>
          ) : null}
          {view?.kind === "pre" ? <PreBody /> : null}
          {view?.kind === "none" ? (
            <div className="hs-none" data-testid="hint-none">
              <Icon name="info" size={24} />
              <div>
                <p>
                  <b>ตอนนี้ยังไม่มีคำใบ้ให้</b>
                </p>
                <p>ไม่ได้หักคะแนนของเธอ ทำต่อไปแล้วกดขอคำใบ้ใหม่ได้ทุกเมื่อ</p>
              </div>
            </div>
          ) : null}
          {view?.kind === "row" ? <RowBody view={view} attemptNo={attemptNo} /> : null}
        </div>

        <div className="hs-f">
          {st.s === "error" ? (
            <>
              <button className="act primary" type="button" data-testid="hint-retry" onClick={retry}>
                ลองอีกครั้ง
              </button>
              <button className="act" type="button" data-testid="hint-back" onClick={onClose}>
                กลับไปทำต่อ
              </button>
            </>
          ) : null}
          {view?.kind === "pre" && offer ? (
            <>
              <button className="act primary" type="button" data-testid="hint-open" onClick={() => void open(offer.level)}>
                เปิดระดับ {offer.level} หัก {offer.pct}%
              </button>
              <button className="act" type="button" data-testid="hint-skip" onClick={onClose}>
                ยังไม่เปิด
              </button>
            </>
          ) : null}
          {view && view.kind !== "pre" ? (
            <>
              <button className="act primary" type="button" data-testid="hint-back" onClick={onClose}>
                กลับไปทำต่อ
              </button>
              {offer ? (
                <button className="act hs-next" type="button" data-testid="hint-next" aria-disabled={guarded ? "true" : undefined} onClick={() => (guarded ? undefined : void open(offer.level))}>
                  <span>
                    เปิดระดับ {offer.level} หักรวม {offer.pct}%<small>ตอนนี้ {offer.nowPct}% ไม่บวกกัน</small>
                  </span>
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}

/** ราคา 3 ระดับ (ก่อนเปิด): ระดับ 1 กดได้ ระดับ 2-3 มีกุญแจ เปิดทีละระดับตามลำดับ */
function PreBody() {
  return (
    <>
      <div className="hs-warn">
        <Icon name="warn" size={22} />
        <ul>
          <li>
            <b>เปิดคำใบ้แล้วเสียคะแนน</b> เฉพาะข้อที่ระบบเลือกให้
          </li>
          <li>เธอเลือกเรื่องเองไม่ได้ ระบบเลือกให้</li>
          <li>คำใบ้ที่เปิดแล้วติดไปทุกครั้งที่ทำด่านนี้ซ้ำ</li>
          <li>อ่านซ้ำได้ ไม่เสียเพิ่ม</li>
        </ul>
      </div>
      <ol className="lvs" aria-label="ราคาคำใบ้แต่ละระดับ">
        {HINT_LEVEL_LIST.map((l) => (
          <li key={l}>
            <div className={`lv ${l === 1 ? "next" : "far"}`}>
              <div className="lvh">
                <span className="lvn">ระดับ {l}</span>
                <span className="lvt">{HINT_LEVEL_NAME[l]}</span>
                <span className="lvp">
                  {l === 1 ? null : <Icon name="lock" size={16} />}
                  หัก {levelPct(l)}%
                </span>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <p className="hs-note">หักจากคะแนนของข้อนั้นเท่านั้น ถ้าเปิดหลายระดับ หักตามระดับสูงสุดที่เปิด ไม่บวกกัน</p>
    </>
  );
}

/** ระดับที่เปิดแล้ว (อ่านซ้ำได้) + ระดับถัดไป + ระดับที่ยังล็อก + แถบสถานะราคา (แบบ 2-5b) */
function RowBody({ view, attemptNo }: { view: Extract<SheetView, { kind: "row" }>; attemptNo: number }) {
  const { level, texts, carriedFrom } = view;
  return (
    <>
      <ol className="lvs" aria-label="คำใบ้ของข้อนี้">
        {HINT_LEVEL_LIST.map((l) => {
          if (l <= level) {
            const cur = l === level;
            return (
              <li key={`${l}-${level}`}>
                <details className={`lv open${cur ? " cur" : ""}`} open={cur} data-testid={`hint-level-${l}`}>
                  <summary>
                    <span className="lvn">ระดับ {l}</span>
                    <span className="lvt">
                      {HINT_LEVEL_NAME[l]}
                      {cur ? null : <small className="lvs2">อ่านซ้ำ ไม่เสียเพิ่ม</small>}
                    </span>
                    {cur ? (
                      <span className="lvp">
                        <Icon name="check" size={16} />
                        เปิดแล้ว
                      </span>
                    ) : null}
                    <Icon name="chevRight" size={18} />
                  </summary>
                  <p className="lvx" data-testid={`hint-text-${l}`}>
                    {texts[l - 1] ?? ""}
                  </p>
                </details>
              </li>
            );
          }
          const next = l === level + 1;
          return (
            <li key={`${l}-${level}`}>
              <div className={`lv ${next ? "next" : "far"}`}>
                <div className="lvh">
                  <span className="lvn">ระดับ {l}</span>
                  <span className="lvt">{HINT_LEVEL_NAME[l]}</span>
                  <span className="lvp">
                    {next ? null : <Icon name="lock" size={16} />}
                    หัก {levelPct(l)}%
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {carriedFrom !== null ? (
        <div className="hs-st" data-testid="hint-status">
          <Icon name="info" size={18} />
          <span>
            เปิดไว้แล้วตั้งแต่ครั้งที่ {carriedFrom} ติดมาในครั้งที่ {attemptNo} <b>อ่านซ้ำไม่เสียเพิ่ม</b> ข้อนี้ถูกหัก {levelPct(level)}% ตามระดับสูงสุดที่เปิด
          </span>
        </div>
      ) : (
        <div className="hs-st" role="status" data-testid="hint-status">
          <Icon name="info" size={18} />
          <span>
            <b>ข้อนี้ถูกหัก {levelPct(level)}%</b> ของคะแนนข้อ ตามระดับสูงสุดที่เปิด{level > 1 ? ` (ไม่บวกกับระดับ ${level - 1})` : ""} ข้ออื่นไม่ถูกหัก
          </span>
        </div>
      )}
    </>
  );
}
