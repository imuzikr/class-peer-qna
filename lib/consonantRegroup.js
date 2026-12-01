// =============================================================
// 닿소리 채우기 — 모둠 활동 ↔ 개별 활동 바꾸기의 셈 (선생님 요청 · 2026-12)
// -------------------------------------------------------------
// 낱말은 판(모둠 판 또는 학생 한 명의 판) 아래에 있습니다
// (bookActivities/{id}/groups/{판}/words). 방식을 바꾸면 판이 달라지므로
// **낱말이 넣은 사람을 따라 새 판으로 갑니다.**
//
// 여기는 '무엇을 어디로'만 정합니다(순수 함수 — tests/unit에서 곧바로 시험).
// 실제로 옮기는 것은 서버입니다(lib/server/consonantRegroup.js) — 낱말 만들기
// 규칙이 '쓴 사람 == 넣는 사람'이라 교사 화면이 옮기면 쓴 사람이 교사로
// 바뀝니다. 체험반(mock)은 lib/data/books.js가 같은 계획을 메모리에 적용합니다.
//
// 정한 것(선생님과):
//   · 개별 → 모둠: 낱말이 있는데 어느 모둠에도 없는 **지금 반 학생**이 있으면
//     바꾸지 않습니다(그 학생의 낱말이 갈 곳이 없음). 이름을 돌려줍니다.
//   · 학생이 제 판에 적어 둔 주제어는 옮기지 않고 비웁니다(새 판은 주제어 없음).
//   · 반을 떠난 학생의 낱말 — 개별로 바꿀 때는 그 학생 이름의 판을 만들어 두고,
//     모둠으로 바꿀 때는 그 학생의 판에 그대로 보관합니다(물린 판 — 화면에는 안 보임).
//
// 모든 판(물린 판 포함)의 낱말을 봅니다. 그래서 중간에 멈췄다 다시 해도,
// 방향을 바꿔 다시 해도 같은 곳으로 모입니다(같은 낱말 id는 같은 판으로).
// =============================================================

export const REGROUP_TARGETS = ["solo", "group"];
export const REGROUP_GROUP_MAX = 12;      // 모둠 수 천장(기본 모둠은 6개까지)
export const REGROUP_MEMBER_MAX = 60;     // 한 모둠의 학생 수 천장
export const REGROUP_NAME_MAX = 40;

const LEFT_NAME = "반을 떠난 학생";
export const soloBoardId = (uid) => `solo_${uid}`;
export const groupBoardId = (index) => `group_${index}`;

// 학번순(없으면 이름순) — lib/roster.js의 byStudentId와 같은 기준
function byStudentId(a, b) {
  return String(a.studentId || a.name || "").localeCompare(String(b.studentId || b.name || ""), "ko");
}

function memberOf(s) {
  return { uid: s.uid, name: s.name || "학생", studentId: s.studentId ?? null, emoji: s.emoji || "🙂" };
}

// 활동의 판 묶음 이름(만들 때와 같은 말 — lib/data/books.js의 addBookActivity)
export function regroupSetName(activity, to) {
  const base = String(activity?.topic || "").trim() || String(activity?.title || "").trim() || "닿소리 채우기";
  return to === "solo" ? `${base} 개별 활동` : `${base} 활동 모둠`;
}

// 화면이 보낸 모둠을 다듬습니다 — 번호 · 이름 · 학생 uid만 받습니다(이름표는 서버가 명단으로 채움).
// 같은 학생이 두 모둠에 있으면 앞 모둠만. 모양이 틀리면 null.
export function cleanRegroupGroups(raw) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > REGROUP_GROUP_MAX) return null;
  const seenIndex = new Set();
  const seenUid = new Set();
  const out = [];
  for (const g of raw) {
    const index = Number(g?.index);
    if (!Number.isInteger(index) || index < 1 || index > REGROUP_GROUP_MAX || seenIndex.has(index)) return null;
    seenIndex.add(index);
    const uids = Array.isArray(g?.memberUids) ? g.memberUids : null;
    if (!uids || uids.length > REGROUP_MEMBER_MAX) return null;
    const memberUids = [];
    for (const uid of uids) {
      if (typeof uid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(uid)) return null;
      if (seenUid.has(uid)) continue;
      seenUid.add(uid);
      memberUids.push(uid);
    }
    const name = String(g?.name ?? "").trim().slice(0, REGROUP_NAME_MAX) || `${index}모둠`;
    out.push({ index, name, memberUids });
  }
  return out.sort((a, b) => a.index - b.index);
}

// 계획을 세웁니다.
//   to      'solo' | 'group'
//   boards  [{ id, retired, groupIndex, memberUids }] — 이 활동의 모든 판(물린 판 포함)
//   words   [{ id, boardId, authorId, authorName }]   — 모든 판의 낱말
//   roster  [{ uid, name, studentId, emoji }]          — 지금 반 학생
//   groups  cleanRegroupGroups의 결과(to === 'group')
//   setName 판 묶음 이름
// 돌려주는 값
//   { ok: false, reason: 'unplaced', unplaced: [{ uid, name, studentId, words }] }
//   { ok: true, boards: [{ id, fields, parked }], moves: [{ id, from, to }], retire: [판 id], stats }
//     boards  새로 서는 판(fields는 판 문서에 적을 값 — 주제어는 비움) · parked는 보관용(물린 채 둠)
//     moves   옮길 낱말(지금 판 → 갈 판). 이미 제자리에 있는 낱말은 없음
//     retire  물릴 판(새로 서는 판 · 보관 판이 아닌 나머지 전부)
export function planConsonantRegroup({ to, boards = [], words = [], roster = [], groups = [], setName = "" }) {
  if (!REGROUP_TARGETS.includes(to)) throw new Error("바꿀 방식을 확인해 주세요.");
  const students = [...roster].filter((s) => s?.uid).sort(byStudentId);
  const inRoster = new Map(students.map((s) => [s.uid, s]));
  const wordCount = new Map();
  const nameOfAuthor = new Map();
  for (const w of words) {
    if (!w?.authorId) continue;
    wordCount.set(w.authorId, (wordCount.get(w.authorId) ?? 0) + 1);
    if (w.authorName && !nameOfAuthor.has(w.authorId)) nameOfAuthor.set(w.authorId, String(w.authorName).slice(0, REGROUP_NAME_MAX));
  }
  // 반을 떠났지만 낱말을 남긴 사람(넣은 차례로)
  const leftAuthors = [...wordCount.keys()].filter((uid) => !inRoster.has(uid));

  const dest = new Map();   // 학생 uid → 갈 판 id
  const next = [];          // 새로 서는 판
  const fieldsOf = (index, name, members) => ({
    groupIndex: index,
    groupName: name,
    groupSetName: setName,
    memberUids: members.map((m) => m.uid),
    members,
    leaderUid: null,
    retired: false,
  });

  if (to === "solo") {
    students.forEach((s, i) => {
      const id = soloBoardId(s.uid);
      dest.set(s.uid, id);
      next.push({ id, parked: false, fields: fieldsOf(i + 1, s.name || "학생", [memberOf(s)]) });
    });
    // 떠난 학생 — 그 이름으로 판을 만들어 낱말을 보존합니다(안 그러면 화면에서 사라짐)
    leftAuthors.forEach((uid, i) => {
      const id = soloBoardId(uid);
      const name = nameOfAuthor.get(uid) || LEFT_NAME;
      dest.set(uid, id);
      next.push({ id, parked: false, fields: fieldsOf(students.length + i + 1, name, [{ uid, name, studentId: null, emoji: "🙂" }]) });
    });
  } else {
    const placed = new Set();
    for (const g of groups) {
      const members = g.memberUids.filter((uid) => inRoster.has(uid) && !placed.has(uid)).map((uid) => memberOf(inRoster.get(uid)));
      members.forEach((m) => { placed.add(m.uid); dest.set(m.uid, groupBoardId(g.index)); });
      next.push({ id: groupBoardId(g.index), parked: false, fields: fieldsOf(g.index, g.name, members) });
    }
    // 낱말이 있는데 모둠이 없는 지금 반 학생 — 갈 곳이 없으니 바꾸지 않습니다
    const unplaced = students
      .filter((s) => !placed.has(s.uid) && (wordCount.get(s.uid) ?? 0) > 0)
      .map((s) => ({ uid: s.uid, name: s.name || "학생", studentId: s.studentId ?? null, words: wordCount.get(s.uid) }));
    if (unplaced.length > 0) return { ok: false, reason: "unplaced", unplaced };
    // 떠난 학생의 낱말은 그 학생의 판에 보관합니다(물린 판 — 화면에 안 보임)
    let at = groups.reduce((m, g) => Math.max(m, g.index), 0);
    leftAuthors.forEach((uid) => {
      const id = soloBoardId(uid);
      const name = nameOfAuthor.get(uid) || LEFT_NAME;
      dest.set(uid, id);
      next.push({
        id, parked: true,
        fields: { ...fieldsOf(++at, name, []), groupSetName: "보관", retired: true },
      });
    });
  }

  const moves = [];
  let stay = 0;
  let orphan = 0; // 넣은 사람을 알 수 없는 낱말 — 제자리에 둡니다
  for (const w of words) {
    const target = w?.authorId ? dest.get(w.authorId) : null;
    if (!target) { orphan += 1; continue; }
    if (target === w.boardId) { stay += 1; continue; }
    moves.push({ id: w.id, from: w.boardId, to: target });
  }
  const keep = new Set(next.map((b) => b.id));
  const retire = boards.filter((b) => b?.id && !keep.has(b.id)).map((b) => b.id);
  const parkedWords = leftAuthors.reduce((n, uid) => n + (wordCount.get(uid) ?? 0), 0);
  return {
    ok: true,
    boards: next,
    moves,
    retire,
    stats: {
      boards: next.filter((b) => !b.parked).length,
      words: words.length,
      moved: moves.length,
      stay,
      orphan,
      left: leftAuthors.length,          // 반을 떠난 학생 수
      leftWords: parkedWords,            // 그 학생들의 낱말 수
    },
  };
}

// 끝난 뒤 선생님께 보일 한 줄
export function regroupDoneText(to, stats = {}) {
  const head = to === "solo"
    ? `개별 활동으로 바꿨어요. 학생 판 ${stats.boards ?? 0}개 · 낱말 ${stats.words ?? 0}개`
    : `모둠 활동으로 바꿨어요. 모둠 ${stats.boards ?? 0}개 · 낱말 ${stats.words ?? 0}개`;
  if (!stats.left) return `${head}.`;
  return to === "solo"
    ? `${head}. 반을 떠난 학생 ${stats.left}명의 낱말 ${stats.leftWords}개는 그 학생 이름의 판에 두었어요.`
    : `${head}. 반을 떠난 학생 ${stats.left}명의 낱말 ${stats.leftWords}개는 따로 보관했어요(화면에는 안 보여요).`;
}

// 막혔을 때의 안내(개별 → 모둠 — 모둠이 없는 학생)
export function regroupBlockedText(unplaced = []) {
  const names = unplaced.slice(0, 8).map((s) => `${s.studentId ? `${s.studentId} ` : ""}${s.name}`).join(", ");
  const more = unplaced.length > 8 ? ` 외 ${unplaced.length - 8}명` : "";
  return `낱말을 넣었는데 모둠이 없는 학생이 있어요: ${names}${more}. 반의 기본 모둠에 넣은 뒤 다시 눌러 주세요.`;
}
