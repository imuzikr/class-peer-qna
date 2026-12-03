"use client";
// =============================================================
// 책 나눔의 '글냥 지갑' 단추 — 누르면 화면 오른쪽 아래에 지갑 창이 뜹니다(배움나눔)
// -------------------------------------------------------------
// 책이을에서는 떠 있는 동그라미의 행성 하나가 이 창을 엽니다. 배움나눔의 동그라미에는 행성이 이미 가득해
// '성장·뱃지'처럼 책 나눔 화면에 단추를 따로 둡니다 — 학생의 소개 카드 반 이름 줄, 성장·뱃지 단추 옆
// (ReadingBadgeButton과 같은 자리 · 같은 틀). 학생에게만, 개인 아지트를 켠 반에서만 섭니다(선생님은 지갑이 없음).
// 단추에는 가진 글냥(`0냥` — 소개 카드의 알약 자리를 대신함 · ReadingHub의 purseSlot)을 적습니다. 창은 책이을과 같은 것입니다(GeulnyangWalletPanel — 틀 HubPanel · 열 때 한 번 /api/reading/wallet에 묻습니다).
// 모달이 아니라 뒤 화면을 막지 않고, 닫기는 × · Esc(창 안에 초점이 있을 때) · 단추를 다시 누르기입니다.
// 성장·뱃지 창과는 한 번에 하나만 보이게 서로 비킵니다(같은 자리에 겹쳐 뜨므로 — HUB_DOCK_OPEN_EVENT).
// 창의 코드는 누를 때만 내려받습니다.
// =============================================================
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import HubPanel from "@/components/HubPanel";
import { GEULNYANG_ICONS, geulnyangText } from "@/lib/geulnyang";
import { HUB_DOCK_OPEN_EVENT } from "./ReadingBadgeButton";
import "./badge-dock.css";

function WalletLoading() {
  return (
    <HubPanel title="글냥 지갑" sub="여는 중…" busy>
      <div className="hub-panel-body"><p className="hub-panel-note" role="status">글냥 지갑을 여는 중이에요.</p></div>
    </HubPanel>
  );
}
const GeulnyangWalletPanel = dynamic(() => import("./GeulnyangWalletPanel"), { ssr: false, loading: WalletLoading });

export default function GeulnyangWalletButton({ classId, amount = null }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  // 다른 창(성장·뱃지)이 열리면 비킵니다
  useEffect(() => {
    const onOther = (e) => { if (e.detail !== "wallet") setOpen(false); };
    window.addEventListener(HUB_DOCK_OPEN_EVENT, onOther);
    return () => window.removeEventListener(HUB_DOCK_OPEN_EVENT, onOther);
  }, []);
  // 반이 바뀌면 접습니다(열린 지갑은 앞 반의 것)
  useEffect(() => { setOpen(false); }, [classId]);
  function toggle() {
    if (!open) window.dispatchEvent(new CustomEvent(HUB_DOCK_OPEN_EVENT, { detail: "wallet" }));
    setOpen(!open);
  }
  function close() {
    setOpen(false);
    buttonRef.current?.focus({ preventScroll: true });
  }
  if (!classId) return null;
  return (
    <>
      <button ref={buttonRef} type="button" className={`btn-ghost reading-badge-open reading-wallet-open${open ? " active" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} onClick={toggle} title="글냥 지갑 — 모은 글냥과 쓴 내역을 봐요"
        aria-label={amount != null ? `글냥 지갑 — 가진 글냥 ${geulnyangText(amount)}` : "글냥 지갑"}>
        <img src={GEULNYANG_ICONS.wallet} alt="" width={18} height={18} draggable={false} />
        {amount != null ? geulnyangText(amount) : "글냥 지갑"}
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div className="reading-badge-dock">
          <GeulnyangWalletPanel classId={classId} onClose={close} />
        </div>,
        document.body,
      )}
    </>
  );
}
