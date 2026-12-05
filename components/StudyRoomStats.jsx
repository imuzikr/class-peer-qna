"use client";

// =============================================================
// 공부방(클래스)별 통계 (교사용) — 반별 카드 제출률.
// 공부방 카드는 "보드당 학생 1개"가 보장되므로, 제출 카드 수를
// (보드 수 × 참여 학생 수)로 나누면 의미 있는 제출률이 됩니다.
//
// 공부방 하루 KWLS는 걷었습니다(선생님 요청 · 2026년 12월) — 예전의
// 'KWL 참여 · KWL 건수' 두 열과 'KWL 작성자도 참여 학생으로 셈'을 함께 걷었습니다.
// =============================================================
import { isTeacherAuthoredCard } from "@/lib/activities";

function EmptyPanel({ children }) {
  return <div className="admin-empty">{children}</div>;
}

export default function StudyRoomStats({ classes = [], boards = [], cardsByBoard = {}, classId = null }) {
  const nameById = new Map(classes.map((c) => [c.id, c.name]));

  // 특정 반이 선택되면 그 반만, 아니면 전체 반
  const scopedBoards = classId ? boards.filter((b) => b.classId === classId) : boards;

  // 학생용 보드만(공지 제외) 반별로 그룹화
  const boardsByClass = new Map();
  scopedBoards
    .filter((b) => b.type !== "notice")
    .forEach((b) => {
      const cid = b.classId ?? "기타";
      if (!boardsByClass.has(cid)) boardsByClass.set(cid, []);
      boardsByClass.get(cid).push(b);
    });

  const rows = [...boardsByClass.entries()].map(([cid, classBoards]) => {
    // 카드는 작성자 이름이 있으므로 공용 판정을 씁니다 — 접두만 보면
    // 실서비스에서 교사 안내 카드가 제출자로 세어져 제출률이 부풀려집니다.
    const cards = classBoards.flatMap((b) =>
      (cardsByBoard[b.id] ?? []).filter((c) => c.authorId && !isTeacherAuthoredCard(c))
    );
    // 참여 학생 = 카드 제출자
    const participants = new Set(cards.map((c) => c.authorId));
    const boardCount = classBoards.length;
    const cardCount = cards.length;
    const denom = boardCount * participants.size;
    const submitRate = denom > 0 ? Math.round((cardCount / denom) * 100) : 0;
    return {
      cid,
      name: nameById.get(cid) ?? cid,
      boardCount,
      participants: participants.size,
      cardCount,
      submitRate,
    };
  });
  rows.sort((a, b) => a.name.localeCompare(b.name, "ko"));

  return (
    <section className="admin-activity-panel">
      <div className="admin-panel-head">
        <h2>🧩 공부방(반)별 활동</h2>
        <span>{rows.length}개 반</span>
      </div>

      {rows.length === 0 ? (
        <EmptyPanel>공부방 활동이 없습니다.</EmptyPanel>
      ) : (
        <table className="overview-table study-stats-table">
          <thead>
            <tr>
              <th>반</th>
              <th>프로젝트</th>
              <th>참여 학생</th>
              <th>제출 카드</th>
              <th>카드 제출률</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.cid}>
                <td className="ov-name">{r.name}</td>
                <td>{r.boardCount}</td>
                <td>{r.participants}</td>
                <td>{r.cardCount}</td>
                <td>
                  <div className="rate-cell">
                    <div className="rate-track">
                      <div className="rate-fill" style={{ width: `${r.submitRate}%` }} />
                    </div>
                    <span>{r.submitRate}%</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
