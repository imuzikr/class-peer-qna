"use client";

// =============================================================
// 반 관리하기 — 새 반 만들기 · 이름 수정 · 보관 · (보관된 반) 복원·삭제
// -------------------------------------------------------------
// 보관한 반은 반 선택 목록(상단 드롭다운)에서 사라지고, 이 모달의
// '보관된 반' 목록에서만 확인·복원·삭제할 수 있습니다. 보관 중엔
// 학생 접근이 완전히 막히고(입장 코드 폐기), 교사도 데이터를 보기만
// 할 수 있습니다(편집하려면 먼저 복원). 삭제는 되돌릴 수 없어
// 보관을 거친 반만 가능합니다.
// =============================================================
import { useEffect, useMemo, useState } from "react";
import { backdropClose } from "@/lib/modal";
import { featuresForNewClass } from "@/lib/reading";
import {
  addClass,
  renameClass,
  archiveClass,
  unarchiveClass,
  deleteClass,
  reorderClasses,
  regenerateJoinCode,
} from "@/lib/store";
import ConfirmModal from "./ConfirmModal";
import ClassJoinCode from "./ClassJoinCode";
import { IconPen, IconTrash, IconArchive, IconChair } from "./StatusIcons";

export default function ClassManagerModal({
  classes,
  joinCodesMap = {},
  user,
  onClose,
  onCreated,
  onViewClass,
  onToast,
  onOpenSeatSetup,
  seatSetupDisabled = false,
}) {
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [regeneratingCodeIds, setRegeneratingCodeIds] = useState([]);
  const [confirmDelete, setConfirmDelete] = useState(null); // { id, name } | null
  const [error, setError] = useState("");

  const active = classes.filter((c) => !c.archived);
  const archived = classes.filter((c) => c.archived);

  // 드래그로 정하는 순서 — classes(구독)가 이미 order 순으로 오지만,
  // 드래그 도중엔 서버 반영을 기다리지 않고 바로 화면에서 자리를 바꿔
  // 보여 줍니다(끝나면 activeIds에 맞춰 다시 동기화).
  const activeIds = useMemo(() => active.map((c) => c.id), [active]);
  const activeIdsKey = activeIds.join(",");
  const [order, setOrder] = useState(activeIds);
  const [draggingId, setDraggingId] = useState(null);
  useEffect(() => {
    if (draggingId) return; // 드래그 중엔 props 변경으로 순서가 튀지 않게
    setOrder(activeIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIdsKey]);

  const byId = useMemo(() => new Map(active.map((c) => [c.id, c])), [active]);
  const orderedActive = order.map((id) => byId.get(id)).filter(Boolean);

  function handleDragStart(id) {
    setDraggingId(id);
  }
  function handleDragOver(e, overId) {
    e.preventDefault();
    if (!draggingId || draggingId === overId) return;
    setOrder((prev) => {
      const from = prev.indexOf(draggingId);
      const to = prev.indexOf(overId);
      if (from === -1 || to === -1 || from === to) return prev;
      const next = [...prev];
      next.splice(from, 1);
      next.splice(to, 0, draggingId);
      return next;
    });
  }
  function handleDragEnd() {
    setDraggingId(null);
    reorderClasses(order).catch(() => setError("반 순서를 저장하지 못했어요."));
  }

  async function handleCreate(e) {
    e.preventDefault();
    const name = newName.trim();
    if (!name || creating) return;
    setCreating(true);
    setError("");
    try {
      // 책 나눔 설정은 선생님의 모든 반에 한 값이라, 새 반도 내 다른 반의 설정을 따릅니다(lib/reading.js)
      const mine = classes.filter((c) => c.createdBy === user?.uid);
      const created = await addClass(user, name, featuresForNewClass(mine));
      setNewName("");
      onCreated?.(created.id);
    } catch {
      setError("반을 만들지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setCreating(false);
    }
  }

  function startRename(c) {
    setRenamingId(c.id);
    setRenameDraft(c.name);
  }
  async function commitRename(c) {
    const name = renameDraft.trim();
    setRenamingId(null);
    if (!name || name === c.name) return;
    try {
      await renameClass(c.id, name);
    } catch {
      setError("이름을 바꾸지 못했어요.");
    }
  }

  // 코드 재발급 — 단추가 카드 머리줄(편집 옆)과 전체 화면 둘에 있어서,
  // 상태를 여기서 들고 두 곳에 같은 것을 내려 줍니다. 보관 단추도 이 값을
  // 보고 잠깁니다(재발급 도중에 반을 보관하면 코드가 어긋납니다).
  async function handleRegenerateCode(c) {
    if (busyId === c.id || regeneratingCodeIds.includes(c.id)) return;
    setRegeneratingCodeIds((ids) => [...ids, c.id]);
    setError("");
    try {
      await regenerateJoinCode(c.id, user);
    } catch {
      setError("코드를 재발급하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setRegeneratingCodeIds((ids) => ids.filter((id) => id !== c.id));
    }
  }

  async function handleArchive(c) {
    if (busyId || regeneratingCodeIds.includes(c.id)) return;
    setBusyId(c.id);
    setError("");
    try {
      await archiveClass(c.id);
      onToast?.(`'${c.name}' 반을 보관했어요. 학생은 더 이상 접근할 수 없어요.`);
    } catch {
      setError("반을 보관하지 못했어요.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleUnarchive(c) {
    if (busyId) return;
    setBusyId(c.id);
    setError("");
    try {
      await unarchiveClass(c.id, user);
      onToast?.(`'${c.name}' 반을 복원했어요. 새 입장 코드가 발급됐어요.`);
    } catch {
      setError("반을 복원하지 못했어요.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    const { id, name } = confirmDelete;
    setConfirmDelete(null);
    setBusyId(id);
    setError("");
    try {
      await deleteClass(id);
      onToast?.(`'${name}' 반을 완전히 삭제했어요.`);
    } catch {
      setError("반을 삭제하지 못했어요.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="modal-backdrop" {...backdropClose(onClose)}>
      <div className="modal modal-class-manager" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>🗂 반 관리하기</h3>
          <button className="btn-close" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>

        <form className="class-mgr-create" onSubmit={handleCreate}>
          <input
            type="text"
            placeholder="새 반 이름 (예: 3학년 3반, 수요일 코딩반)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className="btn-primary" disabled={creating}>
            {creating ? "만드는 중…" : "➕ 반 만들기"}
          </button>
          {onOpenSeatSetup && (
            <button
              type="button"
              className="btn-ghost class-mgr-seat-btn"
              onClick={onOpenSeatSetup}
              disabled={seatSetupDisabled}
              title={seatSetupDisabled ? "이 반에 입장한 학생이 없어요" : "실제 좌석과 장기 모둠을 미리 정합니다"}
            >
              <IconChair size={15} /> 자리 배정하기
            </button>
          )}
        </form>

        {error && <p className="form-error">{error}</p>}

        <div className="class-mgr-section">
          <div className="class-mgr-section-title">운영 중인 반 ({active.length})</div>
          {active.length > 0 && (
            <p className="class-mgr-section-hint">학생은 공부방 입장 화면에서 아래 입장 코드를 입력합니다.</p>
          )}
          {active.length === 0 ? (
            <p className="empty-note">아직 만든 반이 없어요.</p>
          ) : (
            <ul className="class-mgr-list">
              {orderedActive.map((c) => (
                <li
                  key={c.id}
                  className={`class-mgr-row class-mgr-row--with-code${draggingId === c.id ? " dragging" : ""}`}
                  draggable
                  onDragStart={() => handleDragStart(c.id)}
                  onDragOver={(e) => handleDragOver(e, c.id)}
                  onDrop={(e) => e.preventDefault()}
                  onDragEnd={handleDragEnd}
                >
                  <div className="class-mgr-row-head">
                    <span className="class-mgr-drag-handle" aria-hidden="true" title="드래그해서 순서 바꾸기">
                      ⠿
                    </span>
                    {renamingId === c.id ? (
                      <input
                        type="text"
                        className="class-mgr-rename-input"
                        value={renameDraft}
                        autoFocus
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => commitRename(c)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { e.preventDefault(); commitRename(c); }
                          else if (e.key === "Escape") { e.preventDefault(); setRenamingId(null); }
                        }}
                      />
                    ) : (
                      <span className="class-mgr-name">{c.name}</span>
                    )}
                    <div className="class-mgr-actions">
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => startRename(c)}
                        title="이름 수정"
                      >
                        <IconPen size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost class-mgr-regen"
                        onClick={() => handleRegenerateCode(c)}
                        disabled={busyId === c.id || regeneratingCodeIds.includes(c.id)}
                        title="새 입장 코드를 발급해요. 지금 코드는 더 이상 쓸 수 없어요"
                        aria-label="입장 코드 재발급"
                      >
                        🔄
                        {/* 좁은 화면에서는 글자만 접습니다 — 세 단추가 이름을 밀어냅니다 */}
                        <span className="class-mgr-regen-label">
                          {regeneratingCodeIds.includes(c.id) ? " 재발급 중…" : " 재발급"}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => handleArchive(c)}
                        disabled={busyId === c.id || regeneratingCodeIds.includes(c.id)}
                        title="보관하면 학생 접근이 막히고 목록에서 숨겨져요"
                      >
                        <IconArchive size={15} /> 보관
                      </button>
                    </div>
                  </div>
                  <ClassJoinCode
                    classroom={c}
                    codeInfo={joinCodesMap[c.id]}
                    disabled={busyId === c.id}
                    regenerating={regeneratingCodeIds.includes(c.id)}
                    onRegenerate={() => handleRegenerateCode(c)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="class-mgr-section">
          <div className="class-mgr-section-title">보관된 반 ({archived.length})</div>
          {archived.length === 0 ? (
            <p className="empty-note">보관된 반이 없어요.</p>
          ) : (
            <ul className="class-mgr-list">
              {archived.map((c) => (
                <li key={c.id} className="class-mgr-row class-mgr-row--archived">
                  <span className="class-mgr-name">{c.name}</span>
                  <div className="class-mgr-actions">
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => onViewClass?.(c.id)}
                      title="데이터를 보기 전용으로 확인합니다"
                    >
                      👁 보기
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => handleUnarchive(c)}
                      disabled={busyId === c.id}
                      title="다시 운영 중인 반으로 되돌립니다(새 입장 코드 발급)"
                    >
                      ♻️ 복원
                    </button>
                    <button
                      type="button"
                      className="btn-ghost class-mgr-delete"
                      onClick={() => setConfirmDelete({ id: c.id, name: c.name })}
                      disabled={busyId === c.id}
                      title="완전히 삭제(되돌릴 수 없음)"
                    >
                      <IconTrash size={15} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {confirmDelete && (
        <ConfirmModal
          title={`'${confirmDelete.name}' 반을 완전히 삭제할까요?`}
          description="프로젝트·카드·과일 등 이 반의 모든 데이터가 영구히 사라지고 되돌릴 수 없어요."
          confirmLabel="삭제"
          danger
          onConfirm={handleDelete}
          onClose={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
