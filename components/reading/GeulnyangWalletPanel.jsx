"use client";
// =============================================================
// 글냥 지갑 — 책 나눔의 '글냥 지갑' 단추가 엽니다(선생님 요청 · 2026년 12월 · 책이을에서는 떠 있는 동그라미의 행성)
// -------------------------------------------------------------
// 학생이 책을 읽어 모은 글냥(책 나눔의 화폐 — lib/geulnyang.js)을 확인하는 창입니다: 가진 글냥 · 어디서 벌었나 ·
// 과일을 글냥으로 바꾸기 · 최근 내역. 소품과 방 배경은 책 광장의 소품 상점에서 삽니다(아지트의 '아지트 꾸미기'는 놓아 보기만).
// 학생에게만, 개인 아지트를 켠 반에서만 섭니다(선생님 · 관리자는 지갑이 없음 — 아지트의 모든 소품을 그냥 씀).
// 열 때 한 번 서버에 묻고(/api/reading/wallet — 접근 확인 3 + 서재 · 지갑 · 과일 3), 과일을 바꾼 뒤에는 돌아온 값으로 다시 그립니다.
// 주기적으로 다시 묻지 않습니다. 이 파일은 누를 때만 내려받습니다(GeulnyangWalletButton의 dynamic).
// =============================================================
import { useEffect, useRef, useState } from "react";
import HubPanel from "@/components/HubPanel";
import { GEULNYANG_ICONS, GN_COMMENT, GN_FRUIT_RATE, GN_LEVEL_BONUS, GN_TOP, geulnyangText, walletRowLabel } from "@/lib/geulnyang";
import { hideoutShopName } from "@/lib/readingHideout";
import { exchangeFruitForGeulnyang, fetchGeulnyangWallet } from "@/lib/data/geulnyang";
import "./geulnyang-wallet.css";

const dayLabel = (date) => {
  const [, m, d] = String(date || "").split("-");
  return m && d ? `${Number(m)}월 ${Number(d)}일` : "";
};
function Coin({ size = 16 }) {
  return <img className="gnw-coin" src={GEULNYANG_ICONS.coin} alt="" width={size} height={size} draggable={false} />;
}

export default function GeulnyangWalletPanel({ classId, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  // 과일 바꾸기 — 바꿀 수(0에서 시작) · 한 번 더 눌러 확정 · 바꾸는 중 · 결과 한 줄
  const [count, setCount] = useState(0);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [fruitError, setFruitError] = useState("");
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let current = true;
    setData(null); setError(""); setCount(0); setAsking(false); setDone(""); setFruitError("");
    if (!classId) { setError("반을 먼저 골라 주세요."); return undefined; }
    fetchGeulnyangWallet(classId).then((value) => { if (current) setData(value); })
      .catch((e) => { if (current) setError(e?.message || "지갑을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요."); });
    return () => { current = false; };
  }, [classId, reload]);

  const wallet = data?.wallet;
  const fruits = data?.fruits ?? 0;
  const rate = data?.fruitRate ?? GN_FRUIT_RATE;
  const pick = (next) => { setCount(Math.max(0, Math.min(fruits, Math.floor(Number(next) || 0)))); setAsking(false); setDone(""); setFruitError(""); };
  async function exchange() {
    if (busy || count < 1) return;
    setBusy(true); setFruitError("");
    try {
      const result = await exchangeFruitForGeulnyang(classId, count);
      if (!alive.current) return;
      setData(result); setCount(0); setAsking(false);
      setDone(`과일 ${result.used}개를 ${geulnyangText(result.gain)}으로 바꿨어요.`);
    } catch (e) {
      if (alive.current) setFruitError(e?.message || "바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요.");
    } finally { if (alive.current) setBusy(false); }
  }

  return (
    <HubPanel title="글냥 지갑" sub="책을 읽어 모은 글냥" className="gnw-panel" onClose={onClose} closeLabel="글냥 지갑 닫기" busy={!data && !error} autoFocus>
      <div className="hub-panel-body gnw-body">
        {error ? <div className="gnw-error" role="alert"><p>{error}</p><button type="button" onClick={() => setReload((n) => n + 1)}>다시 불러오기</button></div>
          : !wallet ? <p className="hub-panel-note" role="status">지갑을 열고 있어요…</p>
          : <>
            <section className="gnw-balance" aria-label={`가진 글냥 ${geulnyangText(Math.max(0, wallet.balance))}`}>
              <span className="gnw-balance-label">가진 글냥</span>
              <strong><Coin size={28} />{geulnyangText(Math.max(0, wallet.balance))}</strong>
              {wallet.short > 0 && <p className="gnw-short">독서 기록이 줄어 지금은 {geulnyangText(wallet.short)}이 모자라요. 더 읽으면 다시 채워져요(산 소품은 그대로예요).</p>}
            </section>

            <dl className="gnw-parts" aria-label="글냥을 번 곳과 쓴 곳">
              <div><dt>독서로 번 글냥</dt><dd>{geulnyangText(wallet.earned.reading)}</dd></div>
              <div><dt>레벨 보너스 (Lv.{data.level})</dt><dd>{geulnyangText(wallet.earned.levelBonus)}</dd></div>
              <div><dt>댓글 · 독서 TOP 3 · 과일</dt><dd>{geulnyangText(wallet.earned.bonus)}</dd></div>
              <div className="is-spent"><dt>쓴 글냥 (가진 물건 {wallet.owned.length}개)</dt><dd>{wallet.spent ? `−${geulnyangText(wallet.spent)}` : geulnyangText(0)}</dd></div>
            </dl>

            <section className="gnw-fruit" aria-label="과일을 글냥으로 바꾸기">
              <h3>과일을 글냥으로 바꾸기</h3>
              <p className="gnw-fruit-rate">과일 1개 = {geulnyangText(rate)} · 가진 과일 🍊 {fruits}개</p>
              {fruits < 1 ? <p className="gnw-note">바꿀 과일이 없어요. 선생님께 과일을 받으면 여기서 글냥으로 바꿀 수 있어요.</p>
                : <>
                  <div className="gnw-stepper" role="group" aria-label="바꿀 과일 수">
                    <button type="button" onClick={() => pick(count - 1)} disabled={busy || count < 1} aria-label="하나 줄이기">−</button>
                    <input type="text" inputMode="numeric" data-esc-ignore value={count} aria-label="바꿀 과일 수" disabled={busy}
                      onChange={(e) => pick(e.target.value.replace(/\D/g, ""))} onFocus={(e) => e.target.select()} />
                    <button type="button" onClick={() => pick(count + 1)} disabled={busy || count >= fruits} aria-label="하나 늘리기">＋</button>
                    <button type="button" className="gnw-all" onClick={() => pick(fruits)} disabled={busy || count >= fruits}>모두</button>
                  </div>
                  {asking ? <div className="gnw-ask" role="group" aria-label="과일 바꾸기 확인">
                    <p>과일 {count}개를 {geulnyangText(count * rate)}으로 바꿀까요? 바꾼 뒤에는 되돌릴 수 없어요.</p>
                    <div className="gnw-ask-buttons">
                      <button type="button" onClick={() => setAsking(false)} disabled={busy}>취소</button>
                      <button type="button" className="gnw-primary" onClick={exchange} disabled={busy}>{busy ? "바꾸는 중…" : "바꾸기"}</button>
                    </div>
                  </div>
                    : <button type="button" className="gnw-primary gnw-exchange" onClick={() => setAsking(true)} disabled={busy || count < 1}>
                      {count < 1 ? "바꿀 과일 수를 정해 주세요" : `과일 ${count}개 바꾸기 · +${geulnyangText(count * rate)}`}
                    </button>}
                </>}
              {done && <p className="gnw-done" role="status">{done}</p>}
              {fruitError && <p className="gnw-fruit-error" role="alert">{fruitError}</p>}
            </section>

            <details className="gnw-how">
              <summary>글냥은 이렇게 모아요</summary>
              <ul>
                <li>독서 발자국 — 읽은 쪽수만큼(1쪽 = 1냥)</li>
                <li>한 권의 책 · 연속 독서 · 뱃지 — 받은 경험치만큼</li>
                <li>레벨이 오를 때마다 {geulnyangText(GN_LEVEL_BONUS)}</li>
                <li>책 광장에서 친구 책에 남긴 댓글 — 1개 {geulnyangText(GN_COMMENT.amount)}({GN_COMMENT.minChars}자 이상 · 하루 {GN_COMMENT.perDay}개까지, 오늘 {wallet.commentLeft}번 더 받을 수 있어요)</li>
                <li>독서 TOP 3 — 날마다 1등 {GN_TOP[0]} · 2등 {GN_TOP[1]} · 3등 {geulnyangText(GN_TOP[2])}</li>
              </ul>
              <p>소품과 방 배경은 책 광장의 ‘소품 상점’에서 사요.</p>
            </details>

            <section className="gnw-recent" aria-label="최근 내역">
              <h3>최근 내역</h3>
              {wallet.recent.length === 0 ? <p className="gnw-note">아직 내역이 없어요. 독서 발자국을 남기면 글냥이 쌓여요.</p>
                : <ul>{wallet.recent.map((row, i) => (
                  <li key={`${row.date}-${row.kind}-${row.ref || ""}-${i}`} className={row.n < 0 ? "is-spent" : ""}>
                    <span className="gnw-row-day">{dayLabel(row.date)}</span>
                    <span className="gnw-row-label">{walletRowLabel(row, hideoutShopName)}</span>
                    <span className="gnw-row-amount">{row.n > 0 ? "+" : ""}{geulnyangText(row.n)}</span>
                  </li>))}</ul>}
            </section>
          </>}
      </div>
    </HubPanel>
  );
}
