"use client";
// =============================================================
// 관리자 설정 — 책 광장의 '이름 표시'(실명 · 익명)와 '함께 읽기 범위'(반별 · 모든 반 함께)
// -------------------------------------------------------------
// 선생님 요청 · 2026년 12월 — 기준은 docs/reading.md의 '책 광장 — 익명 · 모든 반 함께'. 책 광장 스위치 바로 아래 두 줄입니다.
//   · 이름 표시 — 선생님의 운영 중인 반 모두에 한 값. **한 번 정하면 광장에 글 · 댓글이 있는 동안에는 바꿀 수 없습니다**
//     (서버가 막음 — 익명으로 쓴 글이 실명으로 드러나지 않게). 새 학기에 지난 반을 보관하고 새 반으로 시작할 때 다시 고릅니다.
//     아직 고르지 않은 반(이 기능 전부터 광장을 쓰던 반)은 실명으로 돌고, 글이 있어도 한 번은 고를 수 있습니다.
//   · 함께 읽기 범위 — 언제든 바꿉니다. '모든 반 함께'는 익명일 때만(책 광장을 켠 선생님의 모든 반이 서로의 글을 별명으로 읽음).
// 고르는 창(PlazaNameChooser)은 책 광장을 처음 켤 때도 뜹니다 — 켜기 전에 정해야 실명이 잠깐이라도 보이지 않습니다
// (AdminSettingsPanel의 toggle). 익명을 고르기 전에 새 보안 규칙이 게시되었는지 봅니다(lib/data/classFeatures.js의 plazaAnonRulesReady —
// 옛 규칙에서는 학생이 실명이 든 사본을 곧바로 읽으므로 익명을 고르지 못하게).
// =============================================================
import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { backdropClose } from "@/lib/modal";
import { plazaAnonRulesReady, setTeacherPlazaNameMode, setTeacherPlazaScope } from "@/lib/store";
import ConfirmModal from "./ConfirmModal";
import { IconGroup } from "./StatusIcons";

const NAME_OPTIONS = [
  { value: "real", label: "실명", detail: "학번 · 이름으로 보여요(지금까지의 방식). 누가 쓴 글인지 반 친구들이 알아요." },
  { value: "anon", label: "익명", detail: "‘🐌 다급한 달팽이’ 같은 별명으로 보여요. 책마다 별명이 달라 친구들은 누가 쓴 글인지 알 수 없고, 선생님께는 이름 · 학번이 그대로 보여요. 선생님의 모든 반이 함께 읽게 할 수도 있어요." },
];
const SCOPE_OPTIONS = [{ value: "class", label: "반별" }, { value: "all", label: "모든 반 함께" }];

// 이어 놓인 두 단추(같은 크기) — 고른 쪽이 살구
function Segment({ label, options, value, disabled, busy, onPick }) {
  return (
    <div className="adm-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} role="radio" aria-checked={value === o.value} disabled={disabled || busy || o.disabled}
          title={o.title} className={`adm-seg-btn${value === o.value ? " is-on" : ""}`} onClick={() => { if (value !== o.value) onPick(o.value); }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// 이름 표시를 고르는 창.
//   rows 운영 중인 반 · preset 처음에 골라 둘 값 · chosen 지금 정해진 값(다시 고르는 중이면) · thenLabel 정한 뒤 이어서 할 일의 말
//   onDone(mode) 정해진 뒤 · onClose 닫기
export function PlazaNameChooser({ rows, preset = null, chosen = null, thenLabel = null, onDone, onClose }) {
  const titleId = useId();
  const [pick, setPick] = useState(preset);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!pick || busy) return;
    setBusy(true); setError("");
    try {
      if (pick === "anon" && !(await plazaAnonRulesReady())) {
        throw new Error("익명 광장에 필요한 새 보안 규칙이 아직 게시되지 않았어요. 규칙을 먼저 게시한 뒤 다시 골라 주세요(게시 전에는 학생 화면에 이름이 보일 수 있어 막아 두었어요).");
      }
      // 반을 만든 선생님마다 한 번(관리자는 여러 선생님의 반을 함께 볼 수 있음) — 서버가 그 선생님의 운영 중인 반 모두에 적습니다
      const first = new Map();
      for (const c of rows) if (!first.has(c.createdBy)) first.set(c.createdBy, c.id);
      for (const classId of first.values()) await setTeacherPlazaNameMode(classId, pick);
      onDone(pick);
    } catch (e) {
      setError(e?.message || "이름 표시를 저장하지 못했어요.");
      setBusy(false);
    }
  }
  return createPortal(
    <div className="modal-backdrop" {...backdropClose(() => { if (!busy) onClose(); })}>
      <div className="modal adm-choice-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()}>
        <h3 id={titleId} className="adm-choice-title">{chosen ? "이름 표시를 다시 고를까요?" : "책 광장에서 학생 이름을 어떻게 보일까요?"}</h3>
        <div className="adm-choice-options" role="radiogroup" aria-labelledby={titleId}>
          {NAME_OPTIONS.map((o) => (
            <button type="button" key={o.value} role="radio" aria-checked={pick === o.value} disabled={busy}
              className={`adm-choice-option${pick === o.value ? " is-selected" : ""}`} onClick={() => setPick(o.value)}>
              <span className="adm-choice-mark" aria-hidden="true" />
              <span className="adm-choice-text"><strong>{o.label}{chosen === o.value && <em>지금</em>}</strong><span>{o.detail}</span></span>
            </button>
          ))}
        </div>
        <p className="adm-choice-note">
          {chosen
            ? "이름 표시는 책 광장에 글이나 댓글이 하나도 없을 때만 바꿀 수 있어요(새 학기에 지난 반을 보관한 뒤). 글이 있으면 바뀌지 않아요."
            : "한 번 정하면 책 광장에 글이나 댓글이 있는 동안에는 바꿀 수 없어요. 새 학기에 지난 반을 보관하고 새 반으로 시작할 때 다시 고를 수 있어요."}
          {rows.length > 1 ? ` 선생님의 반 ${rows.length}개 모두에 적용돼요.` : ""}
        </p>
        {pick === "anon" && (
          <p className="adm-choice-note">
            광장 · 교실을 걷는 캐릭터의 이름표와 광장 대화는 지금처럼 우리 반 안에서 실명이에요. 이미 실명으로 보이던 글이 있다면 친구들이 누구의 글이었는지 기억할 수 있어요.
          </p>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>취소</button>
          <button type="button" className="btn-primary" disabled={!pick || busy || pick === chosen} onClick={save}>
            {busy ? "저장 중…" : thenLabel || "이대로 정하기"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// 책 광장 스위치 아래의 두 줄(<li> 둘).
//   rows 운영 중인 반 · share lib/reading.js의 teacherPlazaShareSettings(rows) · on 책 광장이 켜져 있는가
//   onChooseName(preset) 이름 표시 고르는 창 열기(창은 AdminSettingsPanel이 듦 — 책 광장을 켤 때도 같은 창)
export default function PlazaShareSettings({ rows, share, on, onChooseName, onToast, onError }) {
  const hintId = useId();
  const [busy, setBusy] = useState(false);
  const [askAll, setAskAll] = useState(false);
  const anon = share.name.value === "anon";
  async function saveScope(scope) {
    if (busy) return;
    setBusy(true); onError?.("");
    try {
      await setTeacherPlazaScope(rows.map((c) => c.id), scope, rows);
      onToast?.(scope === "all"
        ? "함께 읽기 범위를 ‘모든 반 함께’로 바꿨어요. 책 광장을 켠 반의 학생들이 서로의 글을 별명으로 함께 읽어요."
        : "함께 읽기 범위를 ‘반별’로 바꿨어요. 이제 같은 반 친구의 글만 보여요.");
    } catch (e) {
      onError?.(e?.message || "함께 읽기 범위를 저장하지 못했어요.");
    } finally { setBusy(false); }
  }
  return (
    <>
      <li className={`adm-feature adm-feature--sub${on ? "" : " is-off"}`}>
        <div className="adm-feature-text">
          <strong>이름 표시</strong>
          <small id={`${hintId}-name`}>책 광장의 글과 댓글에 학생 이름을 어떻게 보일지 정해요. 실명은 학번 · 이름, 익명은 ‘다급한 달팽이’ 같은 별명이에요(선생님께는 늘 이름 · 학번이 보여요). 한 번 정하면 광장에 글이 있는 동안에는 바꿀 수 없어요.</small>
          {!on && <small className="adm-feature-needs">책 광장을 먼저 켜 주세요</small>}
          {on && share.name.pending && <small className="adm-feature-mixed">아직 고르지 않았어요 — 고르기 전에는 실명으로 보여요.</small>}
          {on && !share.name.pending && share.name.mixed && <small className="adm-feature-mixed">반마다 다르게 정해져 있어요(되살린 반은 그때 정한 대로 보여요).</small>}
        </div>
        <Segment label="이름 표시" value={on && !share.name.pending ? share.name.value : null} disabled={!on}
          options={NAME_OPTIONS.map((o) => ({ value: o.value, label: o.label }))} onPick={onChooseName} />
      </li>
      <li className={`adm-feature adm-feature--sub${on && anon ? "" : " is-off"}`}>
        <div className="adm-feature-text">
          <strong>함께 읽기 범위</strong>
          <small id={`${hintId}-scope`}>반별은 같은 반 친구끼리만 읽어요. ‘모든 반 함께’는 책 광장을 켠 선생님의 모든 반 학생이 서로의 글을 별명으로 함께 읽고 댓글을 남겨요(반 · 이름은 보이지 않아요). 언제든 바꿀 수 있어요.</small>
          {on && !anon && <small className="adm-feature-needs">이름 표시가 익명일 때만 ‘모든 반 함께’를 고를 수 있어요</small>}
          {on && anon && share.scope.mixed && <small className="adm-feature-mixed">반마다 다르게 정해져 있어요 — 누르면 모든 반을 같게 맞춰요.</small>}
        </div>
        <Segment label="함께 읽기 범위" value={share.scope.mixed ? null : share.scope.value} disabled={!on} busy={busy}
          options={SCOPE_OPTIONS.map((o) => (o.value === "all" && !anon ? { ...o, disabled: true, title: "이름 표시가 익명일 때만 고를 수 있어요" } : o))}
          onPick={(scope) => { if (scope === "all") { onToast?.(""); setAskAll(true); } else saveScope(scope); }} />
      </li>
      {askAll && createPortal(
        <ConfirmModal icon={<IconGroup size={30} />} title="모든 반이 함께 읽게 할까요?" confirmLabel="함께 읽기"
          description={`책 광장을 켠 선생님의 모든 반 학생이 서로의 독서 발자국과 ‘한 권의 책’을 별명으로 함께 읽고 댓글을 남겨요. 다른 반 학생에게 반 · 이름 · 학번은 보이지 않아요. 언제든 ‘반별’로 되돌릴 수 있어요.`}
          onConfirm={() => { setAskAll(false); saveScope("all"); }} onClose={() => setAskAll(false)} />,
        document.body,
      )}
    </>
  );
}
