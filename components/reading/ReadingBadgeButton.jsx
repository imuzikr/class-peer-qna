"use client";
// =============================================================
// 책 나눔의 '성장·뱃지' 단추 — 누르면 화면 오른쪽 아래에 뱃지 창이 뜹니다(배움나눔)
// -------------------------------------------------------------
// 책이을에서는 떠 있는 동그라미의 행성 하나가 이 창을 엽니다. 배움나눔의 동그라미에는 행성이 이미 여덟이라
// (하나를 더하면 서로 겹침) 책 나눔 화면에 단추를 따로 둡니다 — 학생은 소개 카드의 반 이름 줄, 교사는 머리말 줄.
// 창은 같은 것입니다(ReadingBadgePanel — 틀 HubPanel). 자료는 책 나눔이 이미 들고 있는 뱃지를 다리
// (lib/readingBadgeBridge.js)로 받아 그립니다 — 서버에 다시 묻지 않습니다(읽기 0).
// 모달이 아니라 뒤 화면을 막지 않고, 닫기는 × · Esc(창 안에 초점이 있을 때) · 단추를 다시 누르기입니다.
// 창의 코드와 뱃지 그림은 누를 때만 내려받습니다.
// =============================================================
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import HubPanel from "@/components/HubPanel";
import { IconTrophy } from "@/components/StatusIcons";
import { onReadingBadgesRequest, readingBadgesSnapshot, subscribeReadingBadges, takeReadingBadgesRequest } from "@/lib/readingBadgeBridge";
import "./badge-dock.css";

function BadgesLoading() {
  return (
    <HubPanel title="성장·뱃지" sub="여는 중…" busy>
      <div className="hub-panel-body"><p className="hub-panel-note" role="status">성장·뱃지 창을 여는 중이에요.</p></div>
    </HubPanel>
  );
}
const ReadingBadgePanel = dynamic(() => import("./ReadingBadgePanel"), { ssr: false, loading: BadgesLoading });
const noEntry = () => null;
// 같은 자리(오른쪽 아래)에 뜨는 책 나눔의 창 둘(성장·뱃지 · 글냥 지갑 — GeulnyangWalletButton)이 한 번에 하나만 보이게
// 열 때 알리고, 다른 창이 열리면 비킵니다
export const HUB_DOCK_OPEN_EVENT = "reading-dock:open";

export default function ReadingBadgeButton({ isTeacher = false }) {
  const entry = useSyncExternalStore(subscribeReadingBadges, readingBadgesSnapshot, noEntry);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  // 책 나눔이 부탁하면(주소 ?tab=growth로 왔을 때) 곧바로 엽니다
  useEffect(() => {
    const take = () => { if (takeReadingBadgesRequest()) setOpen(true); };
    take();
    return onReadingBadgesRequest(take);
  }, []);
  useEffect(() => {
    const onOther = (e) => { if (e.detail !== "badges") setOpen(false); };
    window.addEventListener(HUB_DOCK_OPEN_EVENT, onOther);
    return () => window.removeEventListener(HUB_DOCK_OPEN_EVENT, onOther);
  }, []);
  function toggle() {
    if (!open) window.dispatchEvent(new CustomEvent(HUB_DOCK_OPEN_EVENT, { detail: "badges" }));
    setOpen(!open);
  }
  function close() {
    setOpen(false);
    buttonRef.current?.focus({ preventScroll: true });
  }
  return (
    <>
      <button ref={buttonRef} type="button" className={`btn-ghost reading-badge-open${open ? " active" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} onClick={toggle}
        title={isTeacher ? "고른 학생이 모은 뱃지와 다음 목표를 봐요" : "모은 뱃지와 다음 목표를 봐요"}>
        <IconTrophy size={18} /> 성장·뱃지
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div className="reading-badge-dock">
          <ReadingBadgePanel entry={entry} isTeacher={isTeacher} onClose={close} />
        </div>,
        document.body,
      )}
    </>
  );
}
