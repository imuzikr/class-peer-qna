// =============================================================
// 활동 보고서 — 보던 활동을 학생을 바꿔도 이어 보기
// -------------------------------------------------------------
// 개인별 분석의 활동 보고서(components/dashboard/ActivityReport.jsx)는 학생을 바꾸면 새로 만들어집니다
// (학생마다 key가 다르고, 받는 동안에는 '모으고 있습니다'로 갈아 끼워짐). 그래서 '어느 활동을 보고 있었나'를
// 화면 상태에만 두면 다른 학생을 고를 때마다 첫 활동으로 돌아갔습니다(선생님 신고 · 2026년 12월 —
// 낱말 빙고 판을 학생마다 넘겨 보려는데 매번 첫 활동부터).
// 반마다 마지막으로 **고른** 것(활동 id 또는 "all" = 모아 보기)을 이 탭이 떠 있는 동안 기억합니다.
//   · 활동 id는 반 안에서 학생마다 같습니다(독서 활동 문서의 id).
//   · 새 학생이 그 활동에 아직 참여하지 않았으면 첫 활동을 보여 주되 **기억은 지우지 않습니다** —
//     다음 학생에서 다시 그 활동이 열립니다.
//   · 새로고침하면 잊습니다(저장하지 않음 — 읽기 · 쓰기 0).
// =============================================================
const remembered = new Map();

export function rememberReportView(classId, view) {
  if (!classId) return;
  if (view) remembered.set(classId, view);
  else remembered.delete(classId);
}

export function recalledReportView(classId) {
  return (classId && remembered.get(classId)) || null;
}

// 지금 그릴 것 — { showAll, current, missed }
//   participated: 이 학생이 참여한 활동(탭 차례) · others: 참여하지 않은 활동(미시작 · 배정 대기)
//   missed: 보려던 활동인데 이 학생은 아직 참여하지 않은 것(안내 한 줄에 씀) — 없으면 null
export function pickReportView(view, participated = [], others = []) {
  const list = Array.isArray(participated) ? participated : [];
  if (view === "all") return { showAll: true, current: null, missed: null };
  const found = view ? list.find((activity) => activity?.id === view) : null;
  if (found) return { showAll: false, current: found, missed: null };
  const missed = view ? (Array.isArray(others) ? others : []).find((activity) => activity?.id === view) || null : null;
  return { showAll: false, current: list[0] || null, missed };
}

// 시험에서 기억을 비울 때
export function forgetReportViews() { remembered.clear(); }
