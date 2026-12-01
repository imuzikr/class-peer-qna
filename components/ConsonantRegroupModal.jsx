"use client";

// =============================================================
// 닿소리 채우기 — 모둠 활동 ↔ 개별 활동 바꾸기 창 (교사 · 선생님 요청 · 2026-12)
// -------------------------------------------------------------
// 낱말이 넣은 사람을 따라 새 판으로 갑니다. 셈은 lib/consonantRegroup.js,
// 옮기기는 서버(/api/books/regroup — lib/server/consonantRegroup.js)가 합니다.
//
//   개별 활동으로 — 학생마다 판 하나. 모둠 판의 낱말이 넣은 학생의 판으로.
//   모둠 활동으로 — **반의 기본 모둠**으로 묶습니다. 낱말을 넣었는데 모둠이 없는
//                   학생이 있으면 서버가 바꾸지 않고 이름을 알려 줍니다(그 안내가 여기 뜸).
//                   학생이 제 판에 적어 둔 주제어는 비웁니다(선생님 결정).
// 바꾸는 몇 초 동안 서버가 활동을 잠갔다가 되돌립니다.
// =============================================================
import { useState } from "react";
import { regroupConsonantActivity } from "@/lib/store";
import { backdropClose } from "@/lib/modal";
import { regroupDoneText } from "@/lib/consonantRegroup";

export default function ConsonantRegroupModal({ activity, roster = [], baseGroups = [], onClose, onDone }) {
  const toSolo = activity.groupMode !== "solo";
  const to = toSolo ? "solo" : "group";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // 앞선 전환이 끝나지 않은 활동(서버가 남긴 표시) — 같은 단추로 이어서 마칩니다
  const unfinished = !!activity.regrouping;

  // 모둠으로 바꿀 때 — 반의 기본 모둠에서 지금 명단에 있는 학생만
  const inRoster = new Set(roster.map((s) => s.uid));
  const groups = (baseGroups ?? [])
    .map((g, i) => ({
      index: Number(g.index ?? i + 1) || i + 1,
      name: g.name || `${i + 1}모둠`,
      members: (g.members ?? []).filter((m) => m?.uid && inRoster.has(m.uid)),
    }))
    .map((g) => ({ ...g, memberUids: g.members.map((m) => m.uid) }));
  const seated = new Set(groups.flatMap((g) => g.memberUids));
  const loose = roster.filter((s) => !seated.has(s.uid));
  const noGroups = !toSolo && groups.every((g) => g.memberUids.length === 0);

  async function run() {
    if (busy || noGroups) return;
    setBusy(true);
    setError("");
    try {
      const result = await regroupConsonantActivity(activity, to, { groups, roster });
      onDone?.(result?.unchanged ? "이미 바뀌어 있어요." : regroupDoneText(to, result?.stats));
      onClose?.();
    } catch (e) {
      console.warn("[책방] 활동 방식을 바꾸지 못했어요:", e?.code, e?.message);
      setError(e?.message || "활동을 바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요.");
      setBusy(false);
    }
  }

  const title = toSolo ? "개별 활동으로 바꾸기" : "모둠 활동으로 바꾸기";
  return (
    <div className="modal-backdrop" {...backdropClose(busy ? () => {} : onClose)}>
      <div className="modal regroup-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="btn-close" onClick={onClose} disabled={busy} aria-label="닫기">×</button>
        </div>

        {unfinished && (
          <p className="regroup-note regroup-note--warn" role="status">
            앞서 바꾸던 일이 끝나지 않았어요. 아래 단추를 누르면 이어서 마칩니다.
          </p>
        )}

        {toSolo ? (
          <ul className="regroup-points">
            <li>학생마다 판이 하나씩 생깁니다 — 지금 반 학생 <strong>{roster.length}명</strong>.</li>
            <li>모둠 판에 있던 낱말은 <strong>넣은 학생의 판</strong>으로 갑니다.</li>
            <li>바꾸는 몇 초 동안 활동이 잠깁니다.</li>
            <li>나중에 다시 모둠 활동으로 바꿀 수 있어요.</li>
          </ul>
        ) : (
          <>
            <ul className="regroup-points">
              <li><strong>반의 기본 모둠</strong>으로 묶습니다. 모둠원들의 낱말이 그 모둠의 판에 모입니다.</li>
              <li>학생이 제 판에 적어 둔 주제어는 비워집니다.</li>
              <li>바꾸는 몇 초 동안 활동이 잠깁니다.</li>
            </ul>
            {noGroups ? (
              <p className="regroup-note regroup-note--warn">
                이 반에는 기본 모둠이 아직 없어요. 기본 모둠을 먼저 만든 뒤 다시 눌러 주세요.
              </p>
            ) : (
              <div className="regroup-groups">
                {groups.filter((g) => g.memberUids.length > 0).map((g) => (
                  <p key={g.index} className="regroup-group">
                    <strong>{g.name}</strong>
                    <span>{g.members.map((m) => m.name).join(" · ")}</span>
                  </p>
                ))}
              </div>
            )}
            {!noGroups && loose.length > 0 && (
              <p className="regroup-note">
                기본 모둠에 없는 학생 {loose.length}명 — {loose.map((s) => s.name).join(", ")}.
                이 학생이 넣은 낱말이 있으면 바꾸지 않고 알려 드려요.
              </p>
            )}
          </>
        )}

        {error && <p className="form-error regroup-error" role="alert">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>취소</button>
          <button type="button" className="btn-primary" onClick={run} disabled={busy || noGroups}>
            {busy ? "바꾸는 중…" : unfinished ? "이어서 마치기" : "바꾸기"}
          </button>
        </div>
      </div>
    </div>
  );
}
