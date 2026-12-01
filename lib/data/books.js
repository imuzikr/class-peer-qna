// =============================================================
// 책방 독서 활동
// -------------------------------------------------------------
// lib/store.js에서 떼어 낸 조각입니다. 화면은 지금까지처럼 "@/lib/store"에서
// 가져갑니다 — store.js가 여기 공개 이름을 그대로 다시 내보냅니다.
// =============================================================
import {
  arrayRemove,
  deleteField,
  arrayUnion,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { addDoc, setDoc, updateDoc, writeBatch, deleteDoc } from "./attachmentWrites";
import { toDate } from "../dates";
import { auth, db, isFirebaseConfigured } from "../firebase";
import { cleanRegroupGroups, planConsonantRegroup, regroupBlockedText, regroupSetName } from "../consonantRegroup";
import { sanitizeHtml, stripHtml } from "../html";
import { replaceDoc } from "../mockDocs";
import {
  OPINION_PROMPT_MAX,
  OPINION_TEXT_MAX,
  OPINION_REPLY_MAX,
  clamp01,
  isOpinionReplyUnread,
  cleanNickname,
  nicknameProblem,
  normalizeZones,
  opinionColor,
  renameZones,
  zonesFromNames,
} from "../opinion";
import {
  HASHTAG_GUIDE_MAX,
  cleanCommentText,
  hashtagPostForSave,
  isCommentKind,
} from "../hashtag";
import { BW_PROMPT_MAX, BW_TEXT_MAX, bwNoteId } from "../brainwrite";
import {
  BINGO_DEFAULT_GOAL,
  bingoCall,
  bingoRecommendedBox,
  bingoWordPool,
  normalizeBingo,
  normalizeBingoLead,
  normalizeBingoSize,
} from "../bingo";
import { cleanFeedbackText, isRaftFeedbackNew, RAFT_QUOTE_MAX } from "../raftFeedback";
import { deleteUploadedFile } from "../storageUpload";
import { getCurrentUser } from "../user";
import { normalizeStudyGroups } from "./attendance";
import { mock, mockListeners, nextMockSeq } from "./shared";

// =============================================================
// 책방 — 닿소리 채우기 활동 (모둠 협동)
// -------------------------------------------------------------
// bookActivities/{actId}                          — 활동 (반별)
//   classId, title, topic(주제어/도서명), groupMode, maxPerGroup,
//   locked, createdBy
// bookActivities/{actId}/groups/{groupId}         — 모둠 메타 (문서ID=group_N)
//   groupIndex, groupName, memberUids[], members[], leaderUid
// bookActivities/{actId}/groups/{groupId}/words/{wordId}  — 단어 1개
//   cellKey('c0'~'c13'), text, authorId, authorName, createdAt
//
// [모둠 메타와 단어를 나눈 이유]
// 모둠 대시보드에는 전체 모둠 카드가 보여야 하지만(누가 어느 모둠인지),
// 활동 중 남의 모둠 '단어'는 보이면 안 됩니다. 한 문서에 같이 두면 카드를
// 읽는 순간 단어까지 딸려오므로, 읽기 권한을 따로 걸 수 있게 분리했습니다.
// 단어를 문서 1건씩 쪼갠 덕분에 한 모둠에서 동시에 입력해도 충돌이 없습니다.
//
// [모둠 구성 방식] groupMode
//   'solo'    — 개별 활동. 모둠 없이 학생마다 판을 하나씩 (아래 설명)
//   'teacher' — 교사가 사전 배정 (GroupComposer 직접 구성)
//   'random'  — 무작위 균등 배정 (GroupComposer 자동 구성)
//   'free'    — 학생이 빈 모둠에 스스로 참여 (교사는 모둠 수만 지정)
//
// [개별 활동을 '1인 모둠'으로 만드는 이유]
// 닿소리 채우기는 판(groups/{id})과 그 안의 낱말(words)로 이뤄집니다.
// 개별 활동을 위해 별도 컬렉션을 새로 파는 대신, 구성원이 한 명뿐인 판을
// 학생마다 하나씩 만듭니다. 그러면 학생 화면(ConsonantCanvas)·교사 전체
// 보기(ConsonantDashboard)·보안 규칙(isMyBookGroup으로 판정하는 낱말
// 읽기·쓰기)이 손댈 것 없이 그대로 동작합니다 — 규칙도 바꿀 필요가 없습니다.
// =============================================================
// 모둠을 짜는 다섯 갈래 — 갈라지는 기준은 '누가 언제 명단을 정하는가'입니다.
//   solo    개별 활동 — 모둠 없이 학생마다 판 하나(위의 '1인 모둠')
//   base    기본 모둠 — 반의 기본 모둠(자리표의 그 모둠)을 그대로 베낍니다
//   teacher 활동 모둠 — 이 활동만의 모둠. 빈 모둠만 만들고 교사가 짭니다
//   random  무작위   — 만들 때 지금 명단을 섞어 고르게 나눕니다
//   free    자유 구성 — 빈 모둠만 만들고 학생이 골라 들어갑니다
//
// 예전에는 'base'가 없고 teacher·random·free가 **모두** 기본 모둠을 베껴
// 왔습니다. 그래서 '이 활동만 다르게 묶고 싶다'는 경우에 늘 지우는 일부터
// 해야 했고, '무작위'는 이름과 달리 아무것도 섞지 않았습니다.
export const BOOK_GROUP_MODES = ["solo", "base", "teacher", "random", "free"];

// 활동 종류 — 'consonant'는 모둠 협동, 나머지는 개인 활동입니다.
// 개인 활동(paratext·raft·kwls·mindmap)은 모둠 대신 학생 1명당 문서 1개
// (entries/{uid})를 씁니다. 담기는 answers의 모양만 다를 뿐 저장 위치와
// 규칙은 같습니다(마인드맵은 칸 맵이 아니라 { layout, nodes }를 담습니다).
export const BOOK_ACTIVITY_TYPES = ["consonant", "paratext", "raft", "kwls", "mindmap", "opinion", "hashtag", "qmark", "crossword", "brainwrite", "bingo"];
export const BOOK_SOLO_TYPES = ["paratext", "raft", "kwls", "mindmap", "qmark"];

// 모둠으로 진행할 수 있는 종류. 곁텍스트·RAFT는 여기 들지만 글은 여전히
// 학생마다 한 장입니다(자세한 이유는 addBookActivity의 grouped 주석 참고).
// KWLS·마인드맵은 혼자 자기 생각을 정리하는 활동이라 묶을 자리가 없습니다.
export const BOOK_GROUPABLE_TYPES = ["consonant", "paratext", "raft"];

// 반 전체가 **한 판을 함께** 쓰는 활동 — 모둠도, 학생마다의 기록(entries)도
// 없습니다. '내 생각은요...'(메모는 opinionNotes 아래)와 '여섯 개의 해시태그'
// (학생 기록은 hashtagPosts 아래 — 교사가 공개하기를 누른 뒤에 서로 읽음)입니다.
// 개인 활동(BOOK_SOLO_TYPES)과 갈라 두는 까닭: 그쪽은 '남의 답은 안 보인다'가
// 약속인데, 여기는 **서로 읽는 것**이 활동의 한가운데입니다.
export const BOOK_SHARED_TYPES = ["opinion", "hashtag"];

// 교사가 주제어(도서명)를 비워 둘 수 있는 활동 — 그러면 학생이 자기
// 화면에서 직접 적습니다(entries/{uid}.topic).
//
// 개인 활동 넷이 모두 여기 듭니다. 한때 KWLS·마인드맵은 '반이 같은 주제를
// 놓고 모으는 활동'이라 빼 두었는데, 실제 수업에서는 학생마다 다른 책·다른
// 주제로 하는 때가 그만큼 잦았습니다. 비워 두는 것은 어차피 교사의 선택이라,
// 정해 두고 싶으면 적으면 됩니다.
//
// 닿소리(consonant)는 여기 없습니다 — 그쪽은 판(group)마다 주제어를 두는
// 길이 따로 있습니다(groups/{gId}.topic).
export const BOOK_STUDENT_TOPIC_TYPES = ["paratext", "raft", "kwls", "mindmap", "qmark"];

function ensureMockBooks() {
  if (!mock.bookActivities) mock.bookActivities = [];
  if (!mock.bookGroups) mock.bookGroups = [];
  if (!mock.bookWords) mock.bookWords = [];
  if (!mock.bookEntries) mock.bookEntries = [];
  if (!mock.bookPeerReviews) mock.bookPeerReviews = [];
  if (!mock.bookOpinionNotes) mock.bookOpinionNotes = [];
  if (!mock.bookHashtagPosts) mock.bookHashtagPosts = [];
  if (!mock.bookHashtagComments) mock.bookHashtagComments = [];
  if (!mockListeners.bookActivities) mockListeners.bookActivities = new Set();
  if (!mockListeners.bookGroups) mockListeners.bookGroups = new Map();
  if (!mockListeners.bookWords) mockListeners.bookWords = new Map();
  if (!mockListeners.bookEntries) mockListeners.bookEntries = new Map();
  if (!mockListeners.bookPeerReviews) mockListeners.bookPeerReviews = new Map();
  if (!mockListeners.bookOpinionNotes) mockListeners.bookOpinionNotes = new Map();
  if (!mockListeners.bookHashtag) mockListeners.bookHashtag = new Map();
  if (!mock.bookXwHints) mock.bookXwHints = [];
  if (!mock.bookXwBoards) mock.bookXwBoards = [];
  if (!mock.bookXwSolves) mock.bookXwSolves = [];
  if (!mock.bookXwProgress) mock.bookXwProgress = [];
  if (!mock.bookBwNotes) mock.bookBwNotes = [];
  if (!mockListeners.bookXw) mockListeners.bookXw = new Map();
  if (!mock.bookBingoBoards) mock.bookBingoBoards = [];
  if (!mock.bookRaftFeedback) mock.bookRaftFeedback = [];
  if (!mockListeners.bookRaftFeedback) mockListeners.bookRaftFeedback = new Set();
}
function notifyBookActivities() {
  ensureMockBooks();
  mockListeners.bookActivities.forEach((cb) => cb());
}
function notifyBookGroups(actId) {
  ensureMockBooks();
  mockListeners.bookGroups.get(actId)?.forEach((cb) => cb());
}
function notifyBookWords(actId, groupId) {
  ensureMockBooks();
  mockListeners.bookWords.get(`${actId}_${groupId}`)?.forEach((cb) => cb());
}
function notifyBookEntries(actId) {
  ensureMockBooks();
  mockListeners.bookEntries.get(actId)?.forEach((cb) => cb());
}
function notifyBookPeerReviews(actId) {
  ensureMockBooks();
  mockListeners.bookPeerReviews.get(actId)?.forEach((cb) => cb());
}
function notifyOpinionNotes(actId) {
  ensureMockBooks();
  mockListeners.bookOpinionNotes.get(actId)?.forEach((cb) => cb());
  mockListeners.bookOpinionMine?.forEach((cb) => cb());
}
// 해시태그는 기록·댓글 구독이 한 묶음으로 깨어납니다(데모 모드라 가볍습니다)
function notifyHashtag(actId) {
  ensureMockBooks();
  mockListeners.bookHashtag.get(actId)?.forEach((cb) => cb());
}

// ─── 활동 ────────────────────────────────────────────────────
// 반의 활동 목록 구독 (만든 차례 — 오래된 것이 앞)
//
// 예전에는 최신 것을 앞에 놓았는데, 활동을 만들 때마다 목록 전체가 한 칸씩
// 밀려 어제 보던 활동이 다른 자리에 가 있었습니다. 수업은 만든 차례대로
// 흘러가므로 그 차례를 그대로 두는 편이 헷갈리지 않습니다.
// 가장 최근 활동이 필요한 곳은 목록의 '끝'을 봅니다(BookActivityStats).
export function subscribeBookActivities(classId, callback) {
  if (!classId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    const q = query(collection(db, "bookActivities"), where("classId", "==", classId));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => toDate(a.createdAt) - toDate(b.createdAt));
        callback(list);
      },
      (e) => { console.warn("[책방] 활동 목록을 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  ensureMockBooks();
  const emit = () =>
    callback(
      mock.bookActivities
        .filter((a) => a.classId === classId)
        // 만든 차례 — Firebase 분기와 같은 차례로 넘깁니다(목록이 이 순서에 기댑니다)
        .slice()
        .sort((a, b) => toDate(a.createdAt) - toDate(b.createdAt))
    );
  mockListeners.bookActivities.add(emit);
  emit();
  return () => mockListeners.bookActivities.delete(emit);
}

// [교사] 활동 만들기 — 모둠을 한 번에 만들어 둡니다.
// groupNames를 주면 그 이름으로, 없으면 '1모둠, 2모둠…'으로 붙습니다.
// 교사 배정·무작위 모드에서도 미리 만들어 두면 모둠 구성 때 이름이 유지됩니다.
// '무작위'로 만들 때 — 지금 반 명단을 섞어 고르게 나눕니다.
// 22명 5모둠이면 5·5·4·4·4로 앞쪽 모둠만 한 명 많게(모둠 구성 모달의
// 자동 구성과 같은 셈법입니다 — 두 곳의 결과가 달라 보이면 안 되니까요).
// 이름은 여기서 안 붙입니다. 아래 nameAt이 '1모둠·2모둠…' 또는 교사가 적어
// 둔 이름을 한 곳에서 붙입니다.
function randomGroupRows(members = [], count = 4) {
  const rows = (members ?? []).filter((s) => s?.uid);
  const n = Math.max(1, Math.floor(count) || 1);
  const bag = [...rows];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  const size = Math.floor(bag.length / n);
  const extra = bag.length % n;
  const out = [];
  let at = 0;
  for (let i = 0; i < n; i += 1) {
    const take = size + (i < extra ? 1 : 0);
    const slice = bag.slice(at, at + take);
    at += take;
    out.push({
      name: null,
      memberUids: slice.map((s) => s.uid),
      members: slice.map((s) => ({
        uid: s.uid,
        name: s.name || "학생",
        studentId: s.studentId ?? null,
        emoji: s.emoji ?? "🙂",
      })),
    });
  }
  return out;
}

export async function addBookActivity(
  user,
  {
    classId,
    type = "consonant",
    title,
    topic,
    bookUrl = "",
    groupMode = "teacher",
    groupCount = 4,
    maxPerGroup = 6,
    groupNames = [],
    baseGroups = [],
    zones = [],         // '내 생각은요...'의 영역 이름들(1~5개)
    questionMode = "teacher",
    prompt = "",        // '내 생각은요...'의 함께 생각할 물음(선택)
    noteMode,           // '내 생각은요...' 학생 메모 수 — single(한 장) / multi
    layout,             // '내 생각은요...' 판 모양 — memo(메모지) / list(목록)
    nameMode,           // '내 생각은요...' 이름표 — nick(익명 닉네임) / real(실명)
    guide = "",         // '여섯 개의 해시태그'의 안내 문구(선택)
    soloMembers = [],   // 개별 활동(groupMode: 'solo')일 때 반 학생 명단
    sourceActivityId = null, // 가로세로 낱말 퀴즈 · 낱말 빙고 — 낱말을 가져올 닿소리 채우기
    bingoMode = null,   // 낱말 빙고 — 'solo'(학생마다 판) / 'group'(모둠마다 판)
    bingoSize = null,   // 낱말 빙고 — 판 크기 4(4×4) / 5(5×5)
    bingoLead = null,   // 낱말 빙고 — 'teacher'(선생님이 진행) / 'student'(학생이 진행)
  }
) {
  const kind = BOOK_ACTIVITY_TYPES.includes(type) ? type : "consonant";
  if (kind === "crossword") return addCrosswordActivity(user, { classId, title, sourceActivityId });
  if (kind === "bingo") {
    return addBingoActivity(user, { classId, title, sourceActivityId, bingoMode, bingoSize, bingoLead, baseGroups, soloMembers });
  }

  // 곁텍스트 읽기·RAFT 글쓰기도 모둠으로 진행할 수 있습니다. 다만 **글은
  // 학생마다 한 장 그대로**(entries/{uid})이고, 모둠이 정하는 것은 '누구와
  // 함께 보는가'입니다 — 화면의 흐름과 동료 평가의 범위. 그래서 저장 위치도
  // 보안 규칙도 손대지 않습니다.
  //
  // 표시는 `grouped: true` 한 칸입니다. groupMode로 판정하면 예전에 만든
  // 개인 활동이 전부 모둠 활동으로 둔갑합니다 — 그때도 방식과 상관없이
  // 'teacher'가 적혀 있었기 때문입니다.
  const grouped =
    BOOK_SOLO_TYPES.includes(kind) &&
    BOOK_GROUPABLE_TYPES.includes(kind) &&
    groupMode !== "solo";
  if ((BOOK_SOLO_TYPES.includes(kind) && !grouped) || BOOK_SHARED_TYPES.includes(kind)) groupCount = 0;

  // 닿소리 채우기의 '개별 활동' — 학생 한 명당 판 하나(1인 모둠)를 깝니다.
  // 판 이름은 학생 이름으로 두어 교사 화면에서 바로 알아볼 수 있게 합니다.
  // (곁텍스트·RAFT의 '개별 활동'은 판 자체가 없습니다 — 원래 자기 문서에
  //  쓰는 활동이라 1인 판을 깔 이유가 없습니다)
  const soloMode = kind === "consonant" && groupMode === "solo";
  const soloRows = soloMode
    ? (soloMembers ?? [])
        .filter((s) => s?.uid)
        .map((s) => ({
          name: s.name || "학생",
          memberUids: [s.uid],
          members: [{
            uid: s.uid,
            name: s.name || "학생",
            studentId: s.studentId ?? null,
            emoji: s.emoji ?? "🙂",
          }],
        }))
    : [];

  const defaultTitle =
    {
      paratext: "곁텍스트 읽기",
      raft: "RAFT 글쓰기",
      kwls: "KWLS로 성찰하기",
      mindmap: "마인드맵",
      opinion: "내 생각은요...",
      hashtag: "여섯 개의 해시태그",
      qmark: "물음표로 책 읽기",
      brainwrite: "브레인 라이팅",
    }[kind] ?? "닿소리 채우기";
  // 시작 명단 — 방식마다 다릅니다.
  //  기본 모둠  반의 모둠을 그대로(모둠 수도 거기서 정해집니다)
  //  무작위     지금 명단을 섞어 고르게 나눠 담습니다
  //  그 밖      빈 모둠만 — 교사가 짜거나(활동 모둠) 학생이 골라 들어갑니다(자유)
  const initialGroups = (BOOK_SOLO_TYPES.includes(kind) && !grouped) || BOOK_SHARED_TYPES.includes(kind)
    ? []
    : soloMode
    ? soloRows
    : groupMode === "base"
    ? normalizeStudyGroups(baseGroups)
    : groupMode === "random"
    ? randomGroupRows(soloMembers, groupCount)
    : [];
  if (groupMode === "base" && initialGroups.length > 0) groupCount = initialGroups.length;
  // 개별 활동은 명단이 곧 판의 개수입니다 — 명단이 비면 만들 판도 없습니다.
  if (soloMode) groupCount = soloRows.length;
  const nameAt = (i) => (groupNames[i - 1] || "").trim() || `${i}모둠`;
  const data = {
    classId,
    type: kind,
    title: (title || "").trim() || defaultTitle,
    topic: (topic || "").trim(),
    // 교사가 준 도서 정보 사이트 주소 (학생 화면의 '도서 정보' 버튼)
    bookUrl: (bookUrl || "").trim(),
    groupMode: BOOK_GROUP_MODES.includes(groupMode) ? groupMode : "teacher",
    groupSetName: soloMode
      ? `${((topic || "").trim() || (title || "").trim() || defaultTitle)} 개별 활동`
      : `${((topic || "").trim() || (title || "").trim() || defaultTitle)} 활동 모둠`,
    maxPerGroup,
    locked: false,
    createdBy: user.uid,
  };
  // 모둠으로 여는 곁텍스트·RAFT에만 찍습니다(닿소리는 원래 모둠 활동이라
  // 표시가 필요 없고, 표시를 남기면 두 곳을 맞춰야 할 값이 하나 늘어납니다).
  if (grouped) data.grouped = true;
  // 브레인 라이팅 — 늘 모둠 활동이고(개별이면 이을 앞 사람이 없음), 교사의
  // 질문 또는 학생마다 제 첫 칸에 쓴 질문으로 시작합니다.
  if (kind === "brainwrite") {
    data.grouped = true;
    data.questionMode = questionMode === "student" ? "student" : "teacher";
    data.prompt = data.questionMode === "student" ? "" : String(prompt ?? "").trim().slice(0, BW_PROMPT_MAX);
    if (data.groupMode === "solo") data.groupMode = "teacher";
  }
  // '내 생각은요...' — 영역은 key(z1·z2…)로 짚고 이름만 화면에 씁니다
  // (lib/opinion.js). 모둠이 없어 방식은 늘 'solo'로 적어 둡니다.
  if (kind === "opinion") {
    data.zones = zonesFromNames(zones);
    data.prompt = String(prompt ?? "").trim().slice(0, OPINION_PROMPT_MAX);
    data.noteMode = noteMode === "multi" ? "multi" : "single";
    data.layout = layout === "list" ? "list" : "memo";
    // 이름표는 만들 때만 정합니다(lib/opinion.js의 opinionNameMode)
    data.nameMode = nameMode === "real" ? "real" : "nick";
    data.groupMode = "solo";
  }
  // 여섯 개의 해시태그 — 친구 해시태그는 교사가 '공개하기'를 누른 뒤에야 보입니다
  // (그 전에는 제 것만). 표시가 없으면 공개 전으로 봅니다(규칙도 같음).
  if (kind === "hashtag") {
    data.guide = String(guide ?? "").trim().slice(0, HASHTAG_GUIDE_MAX);
    data.published = false;
    data.groupMode = "solo";
  }
  if (isFirebaseConfigured) {
    const ref = await addDoc(collection(db, "bookActivities"), {
      ...data,
      createdAt: serverTimestamp(),
    });
    if (groupCount > 0) {
      const batch = writeBatch(db);
      for (let i = 1; i <= groupCount; i++) {
        const baseGroup = initialGroups[i - 1] ?? null;
        batch.set(doc(db, "bookActivities", ref.id, "groups", `group_${i}`), {
          activityId: ref.id,
          groupIndex: i,
          groupName: baseGroup?.name || nameAt(i),
          groupSetName: data.groupSetName,
          memberUids: baseGroup?.memberUids ?? [],
          members: baseGroup?.members ?? [],
          leaderUid: null,
          retired: false,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return ref.id;
  }
  ensureMockBooks();
  const id = `ba${nextMockSeq()}_m`;
  mock.bookActivities.unshift({ id, ...data, createdAt: new Date() });
  for (let i = 1; i <= groupCount; i++) {
    const baseGroup = initialGroups[i - 1] ?? null;
    mock.bookGroups.push({
      id: `group_${i}`, activityId: id, groupIndex: i,
      groupName: baseGroup?.name || nameAt(i), groupSetName: data.groupSetName,
      memberUids: baseGroup?.memberUids ?? [], members: baseGroup?.members ?? [], leaderUid: null, retired: false,
    });
  }
  notifyBookActivities();
  return id;
}

// [교사] 가로세로 낱말 퀴즈 만들기 — 고른 닿소리 채우기의 낱말로 풉니다.
// -------------------------------------------------------------
// 퀴즈는 제 활동 문서를 갖습니다(한때 닿소리의 '전체 보기' 안 화면이라 그
// 활동 문서에 퀴즈를 적었는데, 그러면 한 닿소리로 퀴즈를 하나밖에 못 만들고
// 잠금도 함께 걸렸습니다). 그래서 **모둠(판) 문서를 같은 id로 베껴 옵니다** —
// 힌트 · 판 · 맞힌 기록(groups/{gId}/xw*)과 개별 활동의 요약(xwProgress)이
// 지금 규칙(isMyBookGroup — 경로의 모둠 id) 그대로 이 활동 아래에서 돕니다.
// 낱말은 베끼지 않습니다 — 퀴즈를 만들 때 원래 활동에서 한 번 읽습니다
// (sourceActivityId → fetchActivityWords).
//
// 모둠 방식은 원래 활동의 것을 따르되 '학생이 고르기'는 '임시 모둠'으로 둡니다 —
// 이 활동에서 학생이 모둠을 옮기면 맡은 낱말이 엉뚱한 모둠에 남습니다.
async function fetchBookGroupsOnce(actId) {
  if (isFirebaseConfigured) {
    const snap = await getDocs(collection(db, "bookActivities", actId, "groups"));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  ensureMockBooks();
  return mock.bookGroups.filter((g) => g.activityId === actId).map((g) => ({ ...g }));
}

async function addCrosswordActivity(user, { classId, title, sourceActivityId }) {
  const source = sourceActivityId ? await fetchBookActivity(sourceActivityId) : null;
  if (!source || source.type !== "consonant") throw new Error("낱말을 가져올 닿소리 채우기를 찾지 못했어요.");
  const groups = (await fetchBookGroupsOnce(sourceActivityId))
    .filter((g) => !g.retired)
    .sort((a, b) => (a.groupIndex ?? 0) - (b.groupIndex ?? 0));
  const groupMode = source.groupMode === "free" ? "teacher" : source.groupMode || "teacher";
  const solo = groupMode === "solo";
  const topic = String(source.topic ?? "").trim();
  const data = {
    classId,
    type: "crossword",
    title: String(title ?? "").trim() || "가로세로 낱말 퀴즈",
    topic,
    bookUrl: "",
    groupMode,
    groupSetName: `${topic || source.title || "가로세로"} ${solo ? "개별 활동" : "활동 모둠"}`,
    maxPerGroup: source.maxPerGroup ?? 6,
    sourceActivityId,
    sourceTitle: source.title ?? "",
    locked: false,
    createdBy: user.uid,
  };
  const groupDoc = (g, actId) => ({
    activityId: actId,
    groupIndex: g.groupIndex ?? 0,
    groupName: g.groupName ?? "",
    groupSetName: data.groupSetName,
    memberUids: g.memberUids ?? [],
    members: g.members ?? [],
    leaderUid: null,
    retired: false,
    ...(g.topic ? { topic: g.topic } : {}),
  });
  if (isFirebaseConfigured) {
    const ref = await addDoc(collection(db, "bookActivities"), { ...data, createdAt: serverTimestamp() });
    // 개별 활동은 반 인원만큼(스물몇 장) — 한 묶음 500 한도에 안 닿습니다
    if (groups.length > 0) {
      const batch = writeBatch(db);
      groups.forEach((g) => {
        batch.set(doc(db, "bookActivities", ref.id, "groups", g.id), {
          ...groupDoc(g, ref.id),
          createdAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
    return ref.id;
  }
  ensureMockBooks();
  const id = `ba${nextMockSeq()}_m`;
  mock.bookActivities.unshift({ id, ...data, createdAt: new Date() });
  groups.forEach((g) => mock.bookGroups.push({ id: g.id, ...groupDoc(g, id) }));
  notifyBookActivities();
  return id;
}

// [교사] 활동 이름·주제어·도서 정보 주소 고치기 — 이미 진행 중인 활동도 됩니다.
// -------------------------------------------------------------
// 낱말·기록은 활동 id로 이어져 있고(words 문서의 activityId, 경로의 actId)
// 이름으로 찾는 곳이 한 군데도 없습니다. 그래서 이름을 바꿔도 학생이 넣은
// 낱말이 떨어져 나가지 않습니다 — 화면에 적히는 글자만 바뀝니다.
//
// 종류(type)·모둠 방식(groupMode)·모둠 수는 여기서 못 바꿉니다. 그건 이미
// 만들어 둔 판과 그 아래 낱말을 어디에 둘지가 달라지는 일이라, 고치는 게
// 아니라 새로 만드는 쪽이 맞습니다.
//
// groupSetName은 만들 때 주제어에서 지어 둔 이름이라 함께 고쳐 줍니다
// (모둠 구성 화면의 제목). 판마다 복사돼 있는 값은 그대로 두는데, 화면이
// 활동 문서의 값을 먼저 보므로 보이는 이름은 어긋나지 않습니다 —
// 26명짜리 개별 활동에서 판을 스물여섯 번 쓰지 않으려고요.
export async function renameBookActivity(actId, { title, topic, bookUrl, zoneNames, prompt, questionMode, noteMode, layout, guide }, activity = null) {
  const nextTitle = String(title ?? "").trim();
  const nextTopic = String(topic ?? "").trim();
  if (!actId || !nextTitle) return;
  const soloMode =
    activity && !BOOK_SOLO_TYPES.includes(activity.type) && activity.groupMode === "solo";
  const base = nextTopic || nextTitle;
  const patch = {
    title: nextTitle,
    topic: nextTopic,
    bookUrl: String(bookUrl ?? "").trim(),
    groupSetName: soloMode ? `${base} 개별 활동` : `${base} 활동 모둠`,
  };
  // '내 생각은요...' — 영역은 **이름만** 고칩니다(key·개수는 그대로라
  // 이미 붙은 메모가 제 영역에 남습니다). 물음도 여기서 고칩니다.
  if (activity?.type === "opinion") {
    if (Array.isArray(zoneNames)) patch.zones = renameZones(activity.zones, zoneNames);
    if (prompt !== undefined) patch.prompt = String(prompt ?? "").trim().slice(0, OPINION_PROMPT_MAX);
    // 메모 수는 만든 뒤에도 바꿉니다. 여러 장 → 한 장으로 바꿔도 이미 붙은
    // 메모는 그대로 두고, 한 장 넘게 가진 학생은 더 붙이지만 못 합니다.
    if (noteMode === "single" || noteMode === "multi") patch.noteMode = noteMode;
    // 판 모양도 만든 뒤에 바꿉니다 — 메모 문서는 두 모양이 같습니다.
    if (layout === "memo" || layout === "list") patch.layout = layout;
  }
  // 브레인 라이팅: 기존 활동은 교사 질문으로, 학생 질문은 각 컬럼의 첫 줄을 씁니다.
  if (activity?.type === "brainwrite") {
    patch.questionMode = (questionMode ?? activity.questionMode) === "student" ? "student" : "teacher";
    if (patch.questionMode === "student") patch.prompt = "";
    else if (String(prompt ?? "").trim()) patch.prompt = String(prompt).trim().slice(0, BW_PROMPT_MAX);
  }
  if (activity?.type === "hashtag" && guide !== undefined) {
    patch.guide = String(guide ?? "").trim().slice(0, HASHTAG_GUIDE_MAX);
  }
  return updateBookActivity(actId, patch);
}

// [교사] 활동 수정 (주제어 변경, 잠금 토글 등)
// [교사] 낱말 빙고 만들기 — 고른 닿소리 채우기의 낱말로 4×4 · 5×5 빙고를 합니다.
// -------------------------------------------------------------
// 가로세로처럼 제 활동 문서를 갖고, 낱말은 **만들 때 한 번** 그 활동에서 읽어
// 활동 문서의 bingo.words(낱말 상자)에 적습니다. 빙고는 숨길 정답이 없어 반 전체가
// 읽는 문서에 적어도 됩니다 — 학생은 상자에서 낱말을 골라 제 판을 채웁니다.
// 그 뒤 닿소리에 더 넣은 낱말은 교사 화면의 '낱말 새로 가져오기'로 들입니다.
//
// 판(모둠 문서)은 진행 방식에 따라
//   개인별 — 반 명단의 학생마다 1인 판(id solo_<uid> — addSoloBookBoards와 같은 모양이라
//            뒤에 들어온 학생의 판도 그 함수로 더합니다)
//   모둠별 — 닿소리가 모둠 활동이면 그 모둠을 같은 id로 베껴 오고(가로세로와 같음),
//            개별 활동이었으면 반의 기본 모둠을 씁니다.
// 판 크기(4×4 · 5×5)와 누가 부를지(선생님이 진행 · 학생이 진행)는 bingo에 적습니다 —
// 크기는 만든 뒤 바꾸지 않고(칸 자리가 뒤섞임), 누가 부를지는 교사 화면에서 바꿉니다.
async function addBingoActivity(user, { classId, title, sourceActivityId, bingoMode, bingoSize, bingoLead, baseGroups = [], soloMembers = [] }) {
  const source = sourceActivityId ? await fetchBookActivity(sourceActivityId) : null;
  if (!source || source.type !== "consonant") throw new Error("낱말을 가져올 닿소리 채우기를 찾지 못했어요.");
  const sourceGroups = (await fetchBookGroupsOnce(sourceActivityId))
    .filter((g) => !g.retired)
    .sort((a, b) => (a.groupIndex ?? 0) - (b.groupIndex ?? 0));
  const words = await fetchActivityWords(sourceActivityId, sourceGroups.map((g) => g.id));
  const pool = bingoWordPool(words);
  const solo = (bingoMode ?? (source.groupMode === "solo" ? "solo" : "group")) === "solo";
  const topic = String(source.topic ?? "").trim();
  const setName = `${topic || source.title || "낱말 빙고"} ${solo ? "개별 활동" : "활동 모둠"}`;
  const member = (s) => ({ uid: s.uid, name: s.name || "학생", studentId: s.studentId ?? null, emoji: s.emoji ?? "🙂" });

  // 판 목록 — { id, groupIndex, groupName, memberUids, members }
  let rows;
  let groupMode;
  if (solo) {
    // 반 명단이 비었으면(예외) 닿소리 판에 있던 학생들로
    const people = (soloMembers ?? []).filter((s) => s?.uid).length
      ? soloMembers.filter((s) => s?.uid)
      : sourceGroups.flatMap((g) => (g.members ?? []).filter((m) => m?.uid));
    const seen = new Set();
    rows = people.filter((s) => (seen.has(s.uid) ? false : seen.add(s.uid))).map((s, i) => ({
      id: `solo_${s.uid}`,
      groupIndex: i + 1,
      groupName: s.name || "학생",
      memberUids: [s.uid],
      members: [member(s)],
    }));
    groupMode = "solo";
  } else if (source.groupMode !== "solo") {
    rows = sourceGroups.map((g) => ({
      id: g.id,
      groupIndex: g.groupIndex ?? 0,
      groupName: g.groupName ?? "",
      memberUids: g.memberUids ?? [],
      members: g.members ?? [],
    }));
    groupMode = source.groupMode === "free" ? "teacher" : source.groupMode || "teacher";
  } else {
    rows = normalizeStudyGroups(baseGroups).map((g, i) => ({
      id: `group_${i + 1}`,
      groupIndex: i + 1,
      groupName: g.name || `${i + 1}모둠`,
      memberUids: g.memberUids ?? [],
      members: g.members ?? [],
    }));
    groupMode = "base";
  }

  const data = {
    classId,
    type: "bingo",
    title: String(title ?? "").trim() || "낱말 빙고",
    topic,
    bookUrl: "",
    groupMode,
    groupSetName: setName,
    maxPerGroup: source.maxPerGroup ?? 6,
    sourceActivityId,
    sourceTitle: source.title ?? "",
    bingo: {
      stage: "fill",
      size: normalizeBingoSize(bingoSize),
      lead: normalizeBingoLead(bingoLead),
      words: pool,
      called: [],
      by: [],
      goal: BINGO_DEFAULT_GOAL,
      order: [],
      turn: 0,
      // 낱말 상자는 많이 쓴 차례(bingoWordPool)라, 판을 채울 때는 앞의 box개만 고르게 합니다
      // (5×5 35개 · 4×4 22개 — 교사 화면에서 '전체'로 바꿈. 까닭은 lib/bingo.js의 BINGO_BOX)
      ranked: true,
      box: bingoRecommendedBox(bingoSize),
    },
    locked: false,
    createdBy: user.uid,
  };
  const groupDoc = (g, actId) => ({
    activityId: actId,
    groupIndex: g.groupIndex,
    groupName: g.groupName,
    groupSetName: setName,
    memberUids: g.memberUids,
    members: g.members,
    leaderUid: null,
    retired: false,
  });
  if (isFirebaseConfigured) {
    const ref = await addDoc(collection(db, "bookActivities"), { ...data, createdAt: serverTimestamp() });
    if (rows.length > 0) {
      const batch = writeBatch(db);
      rows.forEach((g) => {
        batch.set(doc(db, "bookActivities", ref.id, "groups", g.id), { ...groupDoc(g, ref.id), createdAt: serverTimestamp() });
      });
      await batch.commit();
    }
    return ref.id;
  }
  ensureMockBooks();
  const id = `ba${nextMockSeq()}_m`;
  mock.bookActivities.unshift({ id, ...data, createdAt: new Date() });
  rows.forEach((g) => mock.bookGroups.push({ id: g.id, ...groupDoc(g, id) }));
  notifyBookActivities();
  return id;
}

export async function updateBookActivity(actId, patch) {
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId), patch);
    return;
  }
  ensureMockBooks();
  // mock은 문서를 **갈아 끼웁니다**(제자리에서 고치지 않고). Firestore는 읽을
  // 때마다 새 객체를 주는데 mock이 같은 객체를 고쳐 두면, 그 문서를 들고 있는
  // 쪽이 늘 같은 참조를 받아 React가 다시 그리지 않습니다 — 반 문서에서 겪은
  // 그 함정입니다. 실제로 데모 모드에서 교사가 곁텍스트 단계를 열어도 학생
  // 서랍이 잠긴 채로 있었습니다.
  const i = mock.bookActivities.findIndex((a) => a.id === actId);
  if (i >= 0) mock.bookActivities[i] = { ...mock.bookActivities[i], ...patch };
  notifyBookActivities();
}

// [교사] 활동 삭제 — 모둠·단어·개인 기록까지 함께 정리
// [교사] 활동 삭제 — 휴지통으로 보냅니다(즉시 지우지 않습니다).
// -------------------------------------------------------------
// 한때 여기서 낱말·모둠·기록을 곧바로 지웠습니다. 그러다 손이 미끄러져
// 한 반의 활동이 통째로 날아간 일이 있었는데, 앱 안에 되돌릴 길이 없어
// Firestore 시점 복구까지 갔다가 결국 못 살렸습니다(보존 창이 1시간뿐이라
// 그 사이에 지난 뒤였습니다).
//
// 그래서 지우는 대신 지웠다는 표시만 찍습니다. 목록에서는 사라지지만
// 자료는 그대로라 restoreBookActivity로 되돌아옵니다. 진짜로 없애는 것은
// purgeBookActivity — 휴지통 안에서 한 번 더 확인하고 부릅니다.
//
// 읽기가 늘지 않습니다: 목록 구독이 이미 이 반의 활동을 모두 받아 오므로,
// 화면에서 표시가 있는 것과 없는 것으로 나누기만 하면 됩니다. 조건을
// 붙여 따로 질의하면 복합 색인이 필요해집니다(CLAUDE.md 참고).
// [지운 표시가 둘인 이유] deleted(참·거짓)로 판정하고, deletedAt은 '언제'만
// 적어 둡니다. serverTimestamp()는 서버가 답하기 전까지 화면에 null로 와서,
// deletedAt만 보고 판정하면 지운 활동이 한 박자 되살아났다가 사라집니다.
// 불리언은 바로 쓰이므로 그 깜빡임이 없습니다.
export async function deleteBookActivity(actId) {
  const user = getCurrentUser();
  const patch = {
    deleted: true,
    deletedAt: isFirebaseConfigured ? serverTimestamp() : new Date(),
    deletedBy: user?.uid ?? null,
  };
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId), patch);
    return;
  }
  ensureMockBooks();
  // mock은 문서를 갈아 끼웁니다 — 위 updateBookActivity의 설명 참고.
  const i = mock.bookActivities.findIndex((a) => a.id === actId);
  if (i >= 0) mock.bookActivities[i] = { ...mock.bookActivities[i], ...patch };
  notifyBookActivities();
}

// [교사] 휴지통에서 되돌리기 — 표시만 지우면 그대로 돌아옵니다.
export async function restoreBookActivity(actId) {
  const patch = { deleted: false, deletedAt: null, deletedBy: null };
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId), patch);
    return;
  }
  ensureMockBooks();
  // mock은 문서를 갈아 끼웁니다 — 위 updateBookActivity의 설명 참고.
  const i = mock.bookActivities.findIndex((a) => a.id === actId);
  if (i >= 0) mock.bookActivities[i] = { ...mock.bookActivities[i], ...patch };
  notifyBookActivities();
}

// [교사] 완전 삭제 — 되돌릴 수 없습니다. 휴지통에서만 부릅니다.
// 낱말 → 모둠 → 기록 → 활동 순서로 지웁니다. 중간에 끊겨도 활동 문서가
// 마지막까지 남아 있어야 무엇이 덜 지워졌는지 찾아갈 수 있습니다
// (반대로 하면 부모 없는 낱말만 남아 아무도 못 찾습니다).
export async function purgeBookActivity(actId) {
  if (isFirebaseConfigured) {
    const groups = await getDocs(collection(db, "bookActivities", actId, "groups"));
    for (const g of groups.docs) {
      const words = await getDocs(collection(g.ref, "words"));
      await Promise.all(words.docs.map((w) => deleteDoc(w.ref)));
      // 가로세로(모둠)의 힌트와 함께 채우는 판
      // 브레인 라이팅의 글(bwNotes)도 모둠 아래입니다
      for (const sub of ["xwHints", "xwBoard", "xwSolves", "bwNotes"]) {
        const docs = await getDocs(collection(g.ref, sub));
        await Promise.all(docs.docs.map((d) => deleteDoc(d.ref)));
      }
      await deleteDoc(g.ref);
    }
    // 가로세로(개별 활동)의 판 요약
    const xwp = await getDocs(collection(db, "bookActivities", actId, "xwProgress"));
    await Promise.all(xwp.docs.map((d) => deleteDoc(d.ref)));
    // 낱말 빙고의 판
    const bingo = await getDocs(collection(db, "bookActivities", actId, "bingoBoards"));
    await Promise.all(bingo.docs.map((d) => deleteDoc(d.ref)));
    // 개인 활동(곁텍스트 읽기·RAFT·KWLS·마인드맵)의 학생 기록 — RAFT 교사 피드백
    // 메모(entries/{uid}/raftFeedback)를 먼저 지웁니다(하위 컬렉션은 함께 안 지워짐)
    const entries = await getDocs(collection(db, "bookActivities", actId, "entries"));
    for (const e of entries.docs) {
      const fb = await getDocs(collection(e.ref, "raftFeedback"));
      await Promise.all(fb.docs.map((d) => deleteDoc(d.ref)));
    }
    await Promise.all(entries.docs.map((e) => deleteDoc(e.ref)));
    // '내 생각은요...'의 메모
    const notes = await getDocs(collection(db, "bookActivities", actId, "opinionNotes"));
    await Promise.all(notes.docs.map((n) => deleteDoc(n.ref)));
    // '여섯 개의 해시태그'의 학생 기록과 댓글 — 대표 이미지 파일도 함께 치웁니다
    const comments = await getDocs(collection(db, "bookActivities", actId, "hashtagComments"));
    await Promise.all(comments.docs.map((c) => deleteDoc(c.ref)));
    const posts = await getDocs(collection(db, "bookActivities", actId, "hashtagPosts"));
    for (const p of posts.docs) {
      const url = p.data()?.image?.url;
      await deleteDoc(p.ref);
      if (url) await deleteUploadedFile(url).catch(() => {});
    }
    await deleteDoc(doc(db, "bookActivities", actId));
    return;
  }
  ensureMockBooks();
  mock.bookActivities = mock.bookActivities.filter((a) => a.id !== actId);
  mock.bookGroups = mock.bookGroups.filter((g) => g.activityId !== actId);
  mock.bookWords = mock.bookWords.filter((w) => w.activityId !== actId);
  mock.bookXwHints = mock.bookXwHints.filter((h) => h.activityId !== actId);
  mock.bookXwBoards = mock.bookXwBoards.filter((b) => b.activityId !== actId);
  mock.bookXwSolves = mock.bookXwSolves.filter((x) => x.activityId !== actId);
  mock.bookXwProgress = mock.bookXwProgress.filter((x) => x.activityId !== actId);
  mock.bookBwNotes = mock.bookBwNotes.filter((x) => x.activityId !== actId);
  mock.bookBingoBoards = mock.bookBingoBoards.filter((x) => x.activityId !== actId);
  mock.bookEntries = mock.bookEntries.filter((e) => e.activityId !== actId);
  mock.bookRaftFeedback = mock.bookRaftFeedback.filter((x) => x.activityId !== actId);
  mock.bookOpinionNotes = mock.bookOpinionNotes.filter((n) => n.activityId !== actId);
  mock.bookHashtagPosts = mock.bookHashtagPosts.filter((p) => p.activityId !== actId);
  mock.bookHashtagComments = mock.bookHashtagComments.filter((c) => c.activityId !== actId);
  notifyBookActivities();
  notifyBookGroups(actId);
  notifyBookEntries(actId);
  notifyOpinionNotes(actId);
  notifyHashtag(actId);
}

// ─── 모둠 ────────────────────────────────────────────────────
// 활동의 모둠 목록 구독 — 대시보드에서 전체 모둠 카드를 보여줍니다.
export function subscribeBookGroups(actId, callback) {
  if (!actId) { callback([]); return () => {}; }
  const sortAndSend = (list) => {
    callback(
      list
        .filter((g) => !g.retired)
        .sort((a, b) => (a.groupIndex ?? 0) - (b.groupIndex ?? 0))
    );
  };
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "groups"),
      (snap) => sortAndSend(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => { console.warn("[책방] 모둠 목록을 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  ensureMockBooks();
  if (!mockListeners.bookGroups.has(actId)) mockListeners.bookGroups.set(actId, new Set());
  const emit = () => sortAndSend(mock.bookGroups.filter((g) => g.activityId === actId));
  mockListeners.bookGroups.get(actId).add(emit);
  emit();
  return () => mockListeners.bookGroups.get(actId)?.delete(emit);
}

// [교사] 모둠 구성 — GroupComposer가 넘겨준 배열을 저장.
// 재구성해도 이미 입력한 단어(words 하위 컬렉션)는 그대로 남습니다.
export async function composeBookGroups(user, actId, groups, options = {}) {
  const groupSetName = options.groupSetName || groups[0]?.groupSetName || "활동 모둠";
  if (isFirebaseConfigured) {
    const snap = await getDocs(collection(db, "bookActivities", actId, "groups"));
    const existingIds = snap.docs.map((d) => d.id);
    const batch = writeBatch(db);
    groups.forEach((g) => {
      const id = `group_${g.index}`;
      const fields = {
        activityId: actId,
        groupIndex: g.index,
        groupName: g.name,
        groupSetName,
        memberUids: g.memberUids,
        members: g.members,
        leaderUid: g.leaderUid ?? null,
        retired: false,
        updatedAt: serverTimestamp(),
      };
      const ref = doc(db, "bookActivities", actId, "groups", id);
      if (existingIds.includes(id)) batch.set(ref, fields, { merge: true });
      else batch.set(ref, { ...fields, createdAt: serverTimestamp() });
    });
    const keep = new Set(groups.map((g) => `group_${g.index}`));
    existingIds.filter((id) => !keep.has(id)).forEach((id) => {
      batch.set(doc(db, "bookActivities", actId, "groups", id), { retired: true }, { merge: true });
    });
    await batch.commit();
    return;
  }
  ensureMockBooks();
  const keep = new Set(groups.map((g) => `group_${g.index}`));
  mock.bookGroups.forEach((g) => {
    if (g.activityId === actId && !keep.has(g.id)) g.retired = true;
  });
  groups.forEach((g) => {
    const id = `group_${g.index}`;
    const existing = mock.bookGroups.find((x) => x.activityId === actId && x.id === id);
    const fields = {
      groupIndex: g.index, groupName: g.name, groupSetName, memberUids: g.memberUids,
      members: g.members, leaderUid: g.leaderUid ?? null, retired: false,
    };
    if (existing) replaceDoc(mock.bookGroups, existing, fields);
    else mock.bookGroups.push({ id, activityId: actId, ...fields });
  });
  notifyBookGroups(actId);
}

// [교사] 개별 활동(닿소리) — **판이 없는 학생에게 판을 하나씩 더합니다.**
//
// 활동을 시작한 뒤 반에 들어온 학생에게는 판이 없습니다. 판은 만들 때의
// 명단으로 한 번에 찍히기 때문입니다(위 createBookActivity의 soloRows).
//
// **`composeBookGroups`를 쓰지 마세요.** 그 함수는 넘긴 목록이 곧 전부라,
// 목록에 없는 판을 물리고(retired) **문서 id를 `group_{index}`로 가정해**
// 씁니다. 그런데 `npm run books:to-solo`로 옮긴 활동의 판은 id가
// `solo_<uid>`입니다 — 거기서 그 함수를 부르면 빈 `group_N`들이 새로 생기고
// 멀쩡한 `solo_*` 판이 전부 물러나, 학생들의 낱말이 화면에서 통째로
// 사라집니다(낱말 문서가 지워지는 것은 아니지만 앱 안에 되돌릴 길이 없습니다).
// 실제로 그렇게 짰다가 고친 자리입니다.
//
// 그래서 여기서는 **있는 판은 건드리지 않고 없는 것만 더합니다.** 물릴 일도,
// 남의 id를 넘겨짚을 일도 없습니다.
//
// 새 판의 id는 `solo_<uid>`입니다 — 학생마다 하나뿐이라 `group_N`과도, 서로
// 와도 부딪히지 않습니다(to-solo 스크립트가 쓰는 이름과 같습니다).
// 그 id가 이미 있으면(반에서 뺐다가 다시 넣은 학생) **되살립니다** — 새로
// 만들면 그 학생이 전에 넣은 낱말이 묻힙니다.
//
// 돌려주는 값은 실제로 손댄 판의 개수입니다.
export async function addSoloBookBoards(user, actId, students = []) {
  const rows = (students ?? []).filter((s) => s?.uid);
  if (rows.length === 0) return 0;
  const rowFields = (s, index, setName) => ({
    activityId: actId,
    groupIndex: index,
    groupName: s.name || "학생",
    groupSetName: setName,
    memberUids: [s.uid],
    members: [{
      uid: s.uid,
      name: s.name || "학생",
      studentId: s.studentId ?? null,
      emoji: s.emoji ?? "🙂",
    }],
    leaderUid: null,
    retired: false,
  });

  if (isFirebaseConfigured) {
    // 물린 판까지 **전부** 봅니다 — 번호를 살아 있는 판에서만 세면 물린 판과
    // 같은 번호를 다시 매겨, 나중에 되살릴 때 둘이 겹칩니다.
    const snap = await getDocs(collection(db, "bookActivities", actId, "groups"));
    const byId = new Map(snap.docs.map((d) => [d.id, d.data() ?? {}]));
    let next = snap.docs.reduce((m, d) => Math.max(m, d.data()?.groupIndex ?? 0), 0);
    const setName =
      snap.docs.map((d) => d.data()?.groupSetName).find(Boolean) || "개별 활동";
    const batch = writeBatch(db);
    rows.forEach((s) => {
      const id = `solo_${s.uid}`;
      const ref = doc(db, "bookActivities", actId, "groups", id);
      const old = byId.get(id);
      if (old) {
        // 이미 있는 판 — 번호는 그대로 두고 되살리기만 합니다(낱말 보존)
        batch.set(
          ref,
          { ...rowFields(s, old.groupIndex ?? ++next, setName), updatedAt: serverTimestamp() },
          { merge: true }
        );
      } else {
        batch.set(ref, { ...rowFields(s, ++next, setName), createdAt: serverTimestamp() });
      }
    });
    await batch.commit();
    return rows.length;
  }

  ensureMockBooks();
  let next = mock.bookGroups
    .filter((g) => g.activityId === actId)
    .reduce((m, g) => Math.max(m, g.groupIndex ?? 0), 0);
  const setName =
    mock.bookGroups.find((g) => g.activityId === actId && g.groupSetName)?.groupSetName
    || "개별 활동";
  rows.forEach((s) => {
    const id = `solo_${s.uid}`;
    const existing = mock.bookGroups.find((g) => g.activityId === actId && g.id === id);
    if (existing) replaceDoc(mock.bookGroups, existing, rowFields(s, existing.groupIndex ?? ++next, setName));
    else mock.bookGroups.push({ id, ...rowFields(s, ++next, setName) });
  });
  notifyBookGroups(actId);
  return rows.length;
}

// [학생] 자유 구성 모드에서 모둠 참여 — 자기 정보만 명단에 넣습니다.
// [교사] 닿소리 채우기 — **모둠 활동 ↔ 개별 활동 바꾸기**(선생님 요청 · 2026-12).
// 낱말이 넣은 사람을 따라 새 판으로 갑니다. 계획은 lib/consonantRegroup.js가 세우고,
// 실제로 옮기는 것은 **서버**입니다(/api/books/regroup · lib/server/consonantRegroup.js) —
// 낱말 만들기 규칙이 '쓴 사람 == 넣는 사람'이라 이 화면이 옮기면 쓴 사람이 교사로 바뀝니다.
//   to      'solo'(학생마다 판) | 'group'(모둠마다 판)
//   groups  모둠으로 바꿀 때의 모둠 — [{ index, name, memberUids }](반의 기본 모둠)
//   roster  체험반(mock)만 씁니다 — 실서비스는 서버가 소속으로 명단을 다시 읽습니다
// 돌려주는 값: { ok, to, stats } 또는 { ok, unchanged }. 막히면(모둠 없는 학생) code가
// 'books/regroup-unplaced'인 오류 — message가 그대로 선생님께 보일 안내입니다.
export async function regroupConsonantActivity(activity, to, { groups = [], roster = [] } = {}) {
  const actId = activity?.id;
  if (!actId) throw new Error("활동을 확인해 주세요.");
  const sent = (groups ?? []).map((g) => ({ index: g.index, name: g.name, memberUids: g.memberUids ?? [] }));
  if (isFirebaseConfigured) {
    const current = auth?.currentUser;
    if (!current) throw new Error("로그인 후 다시 시도해 주세요.");
    const token = await current.getIdToken();
    const response = await fetch("/api/books/regroup", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ activityId: actId, to, groups: to === "group" ? sent : [] }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(body.error || "활동을 바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요.");
      err.code = body.code;
      throw err;
    }
    return body;
  }
  ensureMockBooks();
  const act = mock.bookActivities.find((a) => a.id === actId);
  if (!act || act.type !== "consonant") throw new Error("닿소리 채우기 활동에서만 바꿀 수 있어요.");
  if ((act.groupMode === "solo") === (to === "solo")) return { ok: true, unchanged: true, to };
  const cleaned = to === "group" ? cleanRegroupGroups(sent) : [];
  if (to === "group" && !cleaned) throw new Error("모둠을 확인해 주세요.");
  const setName = regroupSetName(act, to);
  const plan = planConsonantRegroup({
    to,
    boards: mock.bookGroups.filter((g) => g.activityId === actId).map((g) => ({ id: g.id, retired: !!g.retired })),
    words: mock.bookWords
      .filter((w) => w.activityId === actId)
      .map((w) => ({ id: w.id, boardId: w.groupId, authorId: w.authorId, authorName: w.authorName })),
    roster: (roster ?? []).map((s) => ({ uid: s.uid, name: s.name, studentId: s.studentId ?? null, emoji: s.emoji })),
    groups: cleaned,
    setName,
  });
  if (!plan.ok) {
    const err = new Error(regroupBlockedText(plan.unplaced));
    err.code = "books/regroup-unplaced";
    throw err;
  }
  const goes = new Map(plan.moves.map((m) => [m.id, m.to]));
  mock.bookWords = mock.bookWords.map((w) =>
    w.activityId === actId && goes.has(w.id) ? { ...w, groupId: goes.get(w.id) } : w
  );
  plan.boards.forEach((b) => {
    const old = mock.bookGroups.find((g) => g.activityId === actId && g.id === b.id);
    // 주제어는 옮기지 않고 비웁니다(선생님 결정)
    if (old) replaceDoc(mock.bookGroups, old, { ...b.fields, topic: "" });
    else mock.bookGroups.push({ id: b.id, activityId: actId, ...b.fields });
  });
  plan.retire.forEach((id) => {
    const old = mock.bookGroups.find((g) => g.activityId === actId && g.id === id);
    if (old) replaceDoc(mock.bookGroups, old, { retired: true, memberUids: [], members: [] });
  });
  replaceDoc(mock.bookActivities, act, { groupMode: to === "solo" ? "solo" : "base", groupSetName: setName });
  notifyBookActivities();
  notifyBookGroups(actId);
  // 이 활동의 판을 듣는 화면을 모두 깨웁니다(낱말이 판을 옮겼으므로)
  mockListeners.bookWords.forEach((set, key) => { if (key.startsWith(`${actId}_`)) set.forEach((cb) => cb()); });
  return { ok: true, to, stats: plan.stats };
}

export async function joinBookGroup(actId, groupId, user) {
  const me = { uid: user.uid, name: user.realName || user.displayName, emoji: user.emoji ?? "🙂" };
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId, "groups", groupId), {
      memberUids: arrayUnion(user.uid),
      members: arrayUnion(me),
    });
    return;
  }
  ensureMockBooks();
  const g = mock.bookGroups.find((x) => x.activityId === actId && x.id === groupId);
  if (g && !g.memberUids.includes(user.uid)) {
    replaceDoc(mock.bookGroups, g, { memberUids: [...g.memberUids, user.uid], members: [...g.members, me] });
  }
  notifyBookGroups(actId);
}

// [학생] 모둠에서 나가기 — 저장된 객체와 같아야 지워지므로 명단에서 찾아 넘깁니다.
export async function leaveBookGroup(actId, groupId, user, storedMember = null) {
  if (isFirebaseConfigured) {
    const patch = { memberUids: arrayRemove(user.uid) };
    if (storedMember) patch.members = arrayRemove(storedMember);
    await updateDoc(doc(db, "bookActivities", actId, "groups", groupId), patch);
    return;
  }
  ensureMockBooks();
  const g = mock.bookGroups.find((x) => x.activityId === actId && x.id === groupId);
  if (g) {
    replaceDoc(mock.bookGroups, g, {
      memberUids: g.memberUids.filter((u) => u !== user.uid),
      members: g.members.filter((m) => m.uid !== user.uid),
    });
  }
  notifyBookGroups(actId);
}

// [개별 활동] 판마다 다른 주제어 — 학생이 자기 판 한가운데를 두 번 눌러 적습니다.
//
// 개별 활동은 판 하나가 곧 학생 한 명이라, 읽는 책도 저마다 다를 수 있습니다.
// 그래서 주제어를 활동이 아니라 '판'에 둡니다. 활동의 topic은 교사가 적어 둔
// 기본값으로 남고, 판에 topic이 있으면 그것이 우선합니다(화면에서 판단).
//
// 규칙에서 개별 활동일 때 그 판의 구성원(= 본인)에게만 topic 한 필드 수정을
// 허용합니다 — 낱말과 달리 남의 글로 둔갑할 수 있는 값이 아니고, 고칠 수 있는
// 범위가 자기 판 하나로 끝나기 때문입니다.
export async function setBookGroupTopic(actId, groupId, topic) {
  const text = (topic ?? "").trim().slice(0, 40);
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId, "groups", groupId), { topic: text });
    return;
  }
  ensureMockBooks();
  const g = mock.bookGroups.find((x) => x.activityId === actId && x.id === groupId);
  if (g) g.topic = text;
  notifyBookGroups(actId);
}

// ─── 단어 ────────────────────────────────────────────────────
// 한 모둠의 단어 구독 (자기 모둠 판 / 교사 집계 화면 공통)
export function subscribeGroupWords(actId, groupId, callback) {
  if (!actId || !groupId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "groups", groupId, "words"),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => { console.warn("[책방] 단어를 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  ensureMockBooks();
  const key = `${actId}_${groupId}`;
  if (!mockListeners.bookWords.has(key)) mockListeners.bookWords.set(key, new Set());
  const emit = () =>
    callback(mock.bookWords.filter((w) => w.activityId === actId && w.groupId === groupId));
  mockListeners.bookWords.get(key).add(emit);
  emit();
  return () => mockListeners.bookWords.get(key)?.delete(emit);
}

// 단어 추가 — 문서 1건이라 같은 모둠에서 동시에 입력해도 서로 덮어쓰지 않습니다.
export async function addConsonantWord(actId, groupId, { cellKey, text }, user) {
  const data = {
    activityId: actId,
    groupId,
    cellKey,
    text: text.trim(),
    authorId: user.uid,
    authorName: user.realName || user.displayName,
  };
  if (isFirebaseConfigured) {
    await addDoc(collection(db, "bookActivities", actId, "groups", groupId, "words"), {
      ...data,
      createdAt: serverTimestamp(),
    });
    return;
  }
  ensureMockBooks();
  mock.bookWords.push({ id: `bw${nextMockSeq()}_m`, ...data, createdAt: new Date() });
  notifyBookWords(actId, groupId);
}

export async function deleteConsonantWord(actId, groupId, wordId) {
  if (isFirebaseConfigured) {
    await deleteDoc(doc(db, "bookActivities", actId, "groups", groupId, "words", wordId));
    return;
  }
  ensureMockBooks();
  mock.bookWords = mock.bookWords.filter((w) => w.id !== wordId);
  notifyBookWords(actId, groupId);
}

// ─── 곁텍스트 읽기 — 개인 기록 ────────────────────────────────
// bookActivities/{actId}/entries/{uid} — 학생 1명당 문서 1개
//   문서 ID를 학생 uid로 두어 '한 사람이 여러 장을 만드는 일'을 막습니다
//   (닿소리 활동의 모둠 카드가 문서ID=uid인 것과 같은 방식).
//   answers는 lib/paratext.js가 정한 칸 키를 그대로 담는 한 겹 맵입니다.

// [교사] 이 활동에 들어온 학생 기록 전체 — 학생별 카드에 진행 상황을 표시합니다.
export function subscribeParatextEntries(actId, callback) {
  if (!actId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "entries"),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => {
        console.warn("[책방] 곁텍스트 기록을 읽지 못했어요:", e?.code, e?.message);
        callback([]);
      }
    );
  }
  ensureMockBooks();
  if (!mockListeners.bookEntries.has(actId)) mockListeners.bookEntries.set(actId, new Set());
  const emit = () => callback(mock.bookEntries.filter((e) => e.activityId === actId));
  mockListeners.bookEntries.get(actId).add(emit);
  emit();
  return () => mockListeners.bookEntries.get(actId)?.delete(emit);
}

// 독서 활동 한 건 — 수업 노트 서랍이 '오늘의 활동'을 그릴 때 씁니다(문서 1건).
// `subscribeBookActivities`(반의 활동 전부)를 서랍에서 쓰지 않는 이유는,
// 여기서 필요한 것이 **그 활동 하나**뿐이기 때문입니다.
export async function fetchBookActivity(actId) {
  if (!actId) return null;
  if (isFirebaseConfigured) {
    const snap = await getDoc(doc(db, "bookActivities", actId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  }
  ensureMockBooks();
  return mock.bookActivities.find((a) => a.id === actId) ?? null;
}

// 반의 독서 활동 목록을 **한 번만** 읽습니다 — 교사가 수업 모드에서 무엇을
// 보낼지 고르는 데 씁니다. 구독으로 두면 수업 모드가 떠 있는 내내 연결이
// 살아 있는데, 고르개를 한 번 펴 보는 일에 그만한 값이 없습니다.
export async function fetchBookActivities(classId) {
  if (!classId) return [];
  if (isFirebaseConfigured) {
    const snap = await getDocs(
      query(collection(db, "bookActivities"), where("classId", "==", classId))
    );
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => toDate(a.createdAt) - toDate(b.createdAt));
    return list;
  }
  ensureMockBooks();
  return mock.bookActivities
    .filter((a) => a.classId === classId)
    .slice()
    .sort((a, b) => toDate(a.createdAt) - toDate(b.createdAt));
}

// [학생] 내 기록 하나를 **한 번만** 읽습니다 — 서랍은 구독이 아니라 한 번
// 읽고 자동 저장합니다(공부방 카드와 같은 방식).
export async function fetchMyBookEntry(actId, uid) {
  if (!actId || !uid) return null;
  if (isFirebaseConfigured) {
    const snap = await getDoc(doc(db, "bookActivities", actId, "entries", uid));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  }
  ensureMockBooks();
  return mock.bookEntries.find((e) => e.activityId === actId && e.authorId === uid) ?? null;
}

// [학생] 내 기록 하나 — 없으면 null. 입력 화면이 처음 열릴 때 불러옵니다.
export function subscribeMyParatextEntry(actId, uid, callback) {
  if (!actId || !uid) { callback(null); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      doc(db, "bookActivities", actId, "entries", uid),
      (snap) => callback(snap.exists() ? { id: snap.id, ...snap.data() } : null),
      (e) => {
        console.warn("[책방] 내 곁텍스트 기록을 읽지 못했어요:", e?.code, e?.message);
        callback(null);
      }
    );
  }
  ensureMockBooks();
  if (!mockListeners.bookEntries.has(actId)) mockListeners.bookEntries.set(actId, new Set());
  const emit = () =>
    callback(
      mock.bookEntries.find((e) => e.activityId === actId && e.authorId === uid) ?? null
    );
  mockListeners.bookEntries.get(actId).add(emit);
  emit();
  return () => mockListeners.bookEntries.get(actId)?.delete(emit);
}

// [학생] 내 기록 저장 — 같은 문서에 덮어씁니다(merge). 자동 저장이라 자주 불립니다.
// [학생] 자기 기록의 주제어(도서명) — 교사가 활동을 만들 때 비워 둔 경우,
// 읽는 책이 학생마다 달라 각자 적습니다(닿소리 '개별 활동'과 같은 이치).
// 자기 문서(entries/{uid})에만 쓰므로 규칙을 넓히지 않아도 됩니다.
export async function saveParatextTopic(actId, user, topic) {
  const text = String(topic ?? "").trim().slice(0, 40);
  if (!actId || !user?.uid) return;
  const data = {
    activityId: actId,
    authorId: user.uid,
    authorName: user.realName || user.displayName || "이름 미설정",
    topic: text,
  };
  if (isFirebaseConfigured) {
    await setDoc(
      doc(db, "bookActivities", actId, "entries", user.uid),
      { ...data, updatedAt: serverTimestamp() },
      { merge: true }
    );
    return;
  }
  ensureMockBooks();
  const found = mock.bookEntries.find(
    (e) => e.activityId === actId && e.authorId === user.uid
  );
  if (found) replaceDoc(mock.bookEntries, found, data, { updatedAt: new Date() });
  else mock.bookEntries.push({ id: user.uid, ...data, answers: {}, updatedAt: new Date() });
  notifyBookEntries(actId);
}

//  extra — 함께 적을 칸. 모둠 RAFT는 { groupId }를 넘깁니다: 같은 모둠 친구가
//  이 글을 읽을 수 있는지 규칙이 그 모둠 명단으로 판정합니다(entries 규칙).
export async function saveParatextEntry(actId, user, answers, extra = {}) {
  const data = {
    activityId: actId,
    authorId: user.uid,
    // 교사 화면에서 누구 것인지 보여야 하므로 실명을 함께 둡니다
    // (곁텍스트는 익명 게시물이 아니라 제출물이라 학생 본인·교사만 읽습니다 —
    // 모둠 RAFT만 같은 모둠 친구도 읽습니다)
    authorName: user.realName || user.displayName || "이름 미설정",
    answers,
    ...extra,
  };
  if (isFirebaseConfigured) {
    await setDoc(
      doc(db, "bookActivities", actId, "entries", user.uid),
      { ...data, updatedAt: serverTimestamp() },
      { merge: true }
    );
    return;
  }
  ensureMockBooks();
  const found = mock.bookEntries.find(
    (e) => e.activityId === actId && e.authorId === user.uid
  );
  if (found) replaceDoc(mock.bookEntries, found, data, { updatedAt: new Date() });
  else mock.bookEntries.push({ id: user.uid, ...data, updatedAt: new Date() });
  notifyBookEntries(actId);
}

// [학생] 내 기록에 지금 모둠을 적어 둡니다(모둠 RAFT) — 모둠을 다시 짰거나
// 이 칸이 생기기 전에 쓴 글이면 친구가 못 읽으므로, 화면을 열 때 맞춥니다.
// 이미 있는 기록에만 씁니다(빈 기록을 새로 만들지 않게 — 부르는 쪽이 확인).
export async function saveParatextEntryGroup(actId, user, groupId) {
  if (!actId || !user?.uid || !groupId) return;
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId, "entries", user.uid), { groupId });
    return;
  }
  ensureMockBooks();
  const found = mock.bookEntries.find((e) => e.activityId === actId && e.authorId === user.uid);
  if (!found) return;
  replaceDoc(mock.bookEntries, found, { groupId });
  notifyBookEntries(actId);
}

// [학생] 같은 모둠 친구의 기록 한 장(모둠 RAFT — 친구의 글을 읽고 감상 쓰기).
// 규칙이 '그 기록에 적힌 모둠에 나와 친구가 둘 다 있을 때'만 읽기를 엽니다.
// → callback(entry | null, { denied }) — 아직 안 썼거나(없음) 읽을 수 없으면
// null입니다(없는 문서는 규칙이 판정할 모둠이 없어 둘이 같은 모습으로 옵니다).
export function subscribeMateEntry(actId, uid, callback) {
  if (!actId || !uid) { callback(null, { denied: false }); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      doc(db, "bookActivities", actId, "entries", uid),
      (snap) => callback(snap.exists() ? { id: snap.id, ...snap.data() } : null, { denied: false }),
      () => callback(null, { denied: true })
    );
  }
  ensureMockBooks();
  if (!mockListeners.bookEntries.has(actId)) mockListeners.bookEntries.set(actId, new Set());
  const emit = () =>
    callback(
      mock.bookEntries.find((e) => e.activityId === actId && e.authorId === uid) ?? null,
      { denied: false }
    );
  mockListeners.bookEntries.get(actId).add(emit);
  emit();
  return () => mockListeners.bookEntries.get(actId)?.delete(emit);
}

// ─── 동료 평가 — 모둠 친구의 발표를 듣고 남기는 한 마디 ──────────────
// 문서 ID는 `받는사람_쓴사람`입니다. 한 사람이 한 친구에게 **한 장만** 쓰고
// 그 장을 고쳐 씁니다 — 같은 친구에게 여러 장이 쌓이면 무엇이 마지막
// 생각인지 알 수 없고, 발표 한 번에 코멘트가 다섯 장씩 붙습니다.
//
// 읽는 사람은 받은 학생·쓴 학생·담당 교사 + **같은 모둠 친구**입니다(규칙 —
// 늘 — 끄는 단추는 걷었습니다). 다른 모둠 · 반
// 전체는 못 봅니다. 쓴 사람 이름은 남깁니다 — 익명이면 함부로 씁니다.
//
// groupId를 문서에 적는 이유: 규칙은 모둠을 뒤져 찾을 수 없어서, '어느
// 모둠에서 쓴 것인지'를 문서가 스스로 말해야 합니다. 규칙은 그 모둠 명단에
// 쓴 사람과 받는 사람이 둘 다 들어 있는지 확인합니다.
export function peerReviewId(toUid, fromUid) {
  return `${toUid}_${fromUid}`;
}

// [학생] 이 활동에서 내가 쓴 것 + 내가 받은 것.
// 쿼리를 둘로 나눈 이유는 규칙 때문입니다 — 한 번에 받으려면 활동의 모든
// 코멘트를 훑어야 하는데, 그건 남의 평가까지 읽는 일이라 규칙이 막습니다.
export function subscribeMyPeerReviews(actId, uid, callback) {
  if (!actId || !uid) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      query(collection(db, "bookActivities", actId, "peerReviews"), where("fromUid", "==", uid)),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => {
        console.warn("[책방] 내가 쓴 동료 평가를 읽지 못했어요:", e?.code, e?.message);
        callback([]);
      }
    );
  }
  ensureMockBooks();
  if (!mockListeners.bookPeerReviews.has(actId)) mockListeners.bookPeerReviews.set(actId, new Set());
  const emit = () =>
    callback(mock.bookPeerReviews.filter((r) => r.activityId === actId && r.fromUid === uid));
  mockListeners.bookPeerReviews.get(actId).add(emit);
  emit();
  return () => mockListeners.bookPeerReviews.get(actId)?.delete(emit);
}

export function subscribeReceivedPeerReviews(actId, uid, callback) {
  if (!actId || !uid) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      query(collection(db, "bookActivities", actId, "peerReviews"), where("toUid", "==", uid)),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => {
        console.warn("[책방] 받은 동료 평가를 읽지 못했어요:", e?.code, e?.message);
        callback([]);
      }
    );
  }
  ensureMockBooks();
  if (!mockListeners.bookPeerReviews.has(actId)) mockListeners.bookPeerReviews.set(actId, new Set());
  const emit = () =>
    callback(mock.bookPeerReviews.filter((r) => r.activityId === actId && r.toUid === uid));
  mockListeners.bookPeerReviews.get(actId).add(emit);
  emit();
  return () => mockListeners.bookPeerReviews.get(actId)?.delete(emit);
}

// [학생] 우리 모둠에서 오간 동료 평가 전부 — 같은 모둠 친구끼리 서로 받은 평가를
// 봅니다(기본값). 규칙이 문서의 groupId 명단에 내가 있는지 보므로 질의도
// groupId 등호 하나로 겁니다(단일 필드라 색인 없음).
export function subscribeGroupPeerReviews(actId, groupId, callback) {
  if (!actId || !groupId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      query(collection(db, "bookActivities", actId, "peerReviews"), where("groupId", "==", groupId)),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => {
        console.warn("[책방] 모둠의 동료 평가를 읽지 못했어요:", e?.code, e?.message);
        callback([]);
      }
    );
  }
  ensureMockBooks();
  if (!mockListeners.bookPeerReviews.has(actId)) mockListeners.bookPeerReviews.set(actId, new Set());
  const emit = () =>
    callback(mock.bookPeerReviews.filter((r) => r.activityId === actId && r.groupId === groupId));
  mockListeners.bookPeerReviews.get(actId).add(emit);
  emit();
  return () => mockListeners.bookPeerReviews.get(actId)?.delete(emit);
}

// [교사] 이 활동의 동료 평가 전부 — 학생 카드를 열었을 때 그 학생이 받은
// 것을 함께 보여 주려고. 규칙이 담당 교사에게 전체를 열어 둡니다.
export function subscribeAllPeerReviews(actId, callback) {
  if (!actId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "peerReviews"),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => {
        console.warn("[책방] 동료 평가를 읽지 못했어요:", e?.code, e?.message);
        callback([]);
      }
    );
  }
  ensureMockBooks();
  if (!mockListeners.bookPeerReviews.has(actId)) mockListeners.bookPeerReviews.set(actId, new Set());
  const emit = () => callback(mock.bookPeerReviews.filter((r) => r.activityId === actId));
  mockListeners.bookPeerReviews.get(actId).add(emit);
  emit();
  return () => mockListeners.bookPeerReviews.get(actId)?.delete(emit);
}

const PEER_REVIEW_MAX = 4000; // 규칙과 같은 한도 (서식 HTML 포함 길이)

export async function savePeerReview(actId, user, { toUid, toName = "", groupId, html }) {
  if (!actId || !user?.uid || !toUid || !groupId) return;
  const body = sanitizeHtml(String(html ?? "")).slice(0, PEER_REVIEW_MAX);
  if (!stripHtml(body).trim()) return; // 빈 글은 저장하지 않습니다
  const id = peerReviewId(toUid, user.uid);
  const data = {
    activityId: actId,
    groupId,
    toUid,
    toName: String(toName ?? "").slice(0, 40),
    fromUid: user.uid,
    fromName: user.realName || user.displayName || "이름 미설정",
    html: body,
  };
  if (isFirebaseConfigured) {
    await setDoc(
      doc(db, "bookActivities", actId, "peerReviews", id),
      { ...data, updatedAt: serverTimestamp() },
      { merge: true }
    );
    return;
  }
  ensureMockBooks();
  const found = mock.bookPeerReviews.find((r) => r.id === id && r.activityId === actId);
  if (found) replaceDoc(mock.bookPeerReviews, found, data, { updatedAt: new Date() });
  else mock.bookPeerReviews.push({ id, ...data, updatedAt: new Date() });
  notifyBookPeerReviews(actId);
}

export async function deletePeerReview(actId, toUid, fromUid) {
  if (!actId || !toUid || !fromUid) return;
  const id = peerReviewId(toUid, fromUid);
  if (isFirebaseConfigured) {
    await deleteDoc(doc(db, "bookActivities", actId, "peerReviews", id));
    return;
  }
  ensureMockBooks();
  mock.bookPeerReviews = mock.bookPeerReviews.filter(
    (r) => !(r.id === id && r.activityId === actId)
  );
  notifyBookPeerReviews(actId);
}

// [교사] 동료 평가 열기/잠그기 — 활동 전체 잠금(locked)과 별개입니다.
// 수업 중 '이제 그만 쓰고 이야기하자'로 닫는 자리라, 글쓰기까지 함께 잠기면
// 안 됩니다. 값이 없는 옛 활동은 '열림'으로 봅니다.
export async function setPeerReviewLocked(actId, locked) {
  return updateBookActivity(actId, { peerReviewLocked: !!locked });
}


// ─── 내 생각은요... — 메모지 ─────────────────────────────────────
// bookActivities/{actId}/opinionNotes/{noteId}
//   { activityId, authorId, authorName, authorEmoji, anon, studentId(null), byTeacher,
//     text, zone, x, y, color, createdAt, updatedAt, movedAt }
//
// 반 전체가 서로 읽습니다(활동의 뜻이 그것입니다). 그래서 이름표는 **익명
// 닉네임**만 적습니다(anon: true — 질문방과 같습니다). 예전 메모에는 학번·실명이
// 적혀 있는데, 화면은 그것을 '익명'으로 가립니다(lib/opinion.js).
// 한 학생이 **여러 장** 붙일 수 있습니다. 문서 id는 자동입니다.
// 자리(zone·x·y)의 뜻은 lib/opinion.js의 머리말 참고.
export function subscribeOpinionNotes(actId, callback) {
  if (!actId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "opinionNotes"),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => { console.warn("[책방] 메모를 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  ensureMockBooks();
  const emit = () => callback(mock.bookOpinionNotes.filter((n) => n.activityId === actId));
  if (!mockListeners.bookOpinionNotes.has(actId)) mockListeners.bookOpinionNotes.set(actId, new Set());
  mockListeners.bookOpinionNotes.get(actId).add(emit);
  emit();
  return () => mockListeners.bookOpinionNotes.get(actId)?.delete(emit);
}

function cleanNoteText(text) {
  return String(text ?? "").replace(/\r\n?/g, "\n").trim().slice(0, OPINION_TEXT_MAX);
}

// 메모 붙이기 — 학생은 자기 이름으로, 교사는 '선생님'으로(byTeacher).
//
// single(영역마다 한 장) — 학생 메모의 문서 id를 **`uid_영역`으로** 둡니다.
// 그러면 같은 학생이 한 영역에 두 번 붙여도(두 번 누르기 · 창 두 개) 둘째는
// 새 문서가 아니라 같은 문서에 대한 덮어쓰기가 되고, 규칙이 그 덮어쓰기
// (createdAt·authorId를 바꾸는 update)를 거부해 그 영역에 한 장만 남습니다.
// 다른 영역은 id가 달라 따로 붙습니다. **규칙을 안 건드립니다.** 한때 id가
// uid 하나라 활동 전체에 한 장뿐이었습니다(실제 신고). 그때 붙인 메모(id = uid)
// 와 여러 장 모드의 메모(자동 id)는 화면이 영역별로 세어 막습니다
// (canAddOpinionNote · myZoneCount).
export async function addOpinionNote(actId, user, {
  text, zone, x, y, color, byTeacher = false, single = false, nameMode = "auto", nickname = "",
}) {
  const body = cleanNoteText(text);
  if (!actId || !user?.uid || !body) return null;
  // 이름표는 활동이 정합니다(lib/opinion.js의 opinionNameMode).
  //   nick  학생이 적은 닉네임 — 학번·실명은 문서에 안 적음(반 전체가 읽는 판)
  //   real  실명 — 학번 · 이름(규칙이 제 프로필과 같은지 봅니다)
  //   auto  옛 활동 — 접속 닉네임 + 동물 이모지(그때 그대로)
  // 누가 썼는지는 어느 쪽이든 authorId로 교사가 명단에서 찾습니다.
  let who;
  if (byTeacher) {
    who = { authorName: "선생님", authorEmoji: null, studentId: null, anon: false };
  } else if (nameMode === "nick") {
    const nick = cleanNickname(nickname);
    if (nicknameProblem(nick)) throw new Error("닉네임을 적어 주세요.");
    who = { authorName: nick, authorEmoji: null, studentId: null, anon: true, nick: true };
  } else if (nameMode === "real") {
    who = {
      authorName: String(user.realName || user.displayName || "이름 없음").slice(0, 40),
      authorEmoji: null,
      studentId: user.studentId ?? null,
      anon: false,
      real: true,
    };
  } else {
    who = {
      authorName: String(user.displayName || "익명").slice(0, 40),
      authorEmoji: user.emoji ?? null,
      studentId: null,
      anon: true,
    };
  }
  const data = {
    activityId: actId,
    authorId: user.uid,
    ...who,
    byTeacher: !!byTeacher,
    text: body,
    zone: String(zone ?? ""),
    x: clamp01(x),
    y: clamp01(y),
    color: opinionColor(color).key,
  };
  const oneOnly = single && !byTeacher;
  if (isFirebaseConfigured) {
    const stamps = { createdAt: serverTimestamp(), updatedAt: serverTimestamp(), movedAt: serverTimestamp() };
    if (oneOnly) {
      const id = `${user.uid}_${data.zone}`;
      await setDoc(doc(db, "bookActivities", actId, "opinionNotes", id), { ...data, ...stamps });
      return id;
    }
    const ref = await addDoc(collection(db, "bookActivities", actId, "opinionNotes"), { ...data, ...stamps });
    return ref.id;
  }
  ensureMockBooks();
  if (
    oneOnly &&
    mock.bookOpinionNotes.some(
      (n) => n.activityId === actId && n.authorId === user.uid && !n.byTeacher && n.zone === data.zone
    )
  ) {
    throw new Error("이 영역에는 이미 메모를 붙였어요.");
  }
  const id = `on${nextMockSeq()}_m`;
  const now = new Date();
  mock.bookOpinionNotes.push({ id, ...data, createdAt: now, updatedAt: now, movedAt: now });
  notifyOpinionNotes(actId);
  return id;
}

// 글·색 고치기 — 쓴 사람만(규칙이 막습니다). 자리는 moveOpinionNote로.
export async function updateOpinionNote(actId, noteId, { text, color }) {
  const patch = {};
  if (text !== undefined) {
    const body = cleanNoteText(text);
    if (!body) return;
    patch.text = body;
  }
  if (color !== undefined) patch.color = opinionColor(color).key;
  if (Object.keys(patch).length === 0) return;
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId, "opinionNotes", noteId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
    return;
  }
  ensureMockBooks();
  const found = mock.bookOpinionNotes.find((n) => n.id === noteId);
  if (found) replaceDoc(mock.bookOpinionNotes, found, patch, { updatedAt: new Date() });
  notifyOpinionNotes(actId);
}

// 선생님 댓글 — 담당 교사가 학생 메모에 한 마디(한 장에 하나 · 고쳐 씀).
// 메모 문서의 reply · replyAt · replyBy 세 칸이고, 빈 글이면 세 칸을 걷습니다.
// 규칙은 교사의 update에 이 셋만 더 열었고, 쓴 학생은 이 칸을 못 바꿉니다.
export async function setOpinionReply(actId, noteId, text, byUid) {
  const body = String(text ?? "").replace(/\r\n?/g, "\n").trim().slice(0, OPINION_REPLY_MAX);
  if (isFirebaseConfigured) {
    await updateDoc(
      doc(db, "bookActivities", actId, "opinionNotes", noteId),
      body
        ? { reply: body, replyAt: serverTimestamp(), replyBy: byUid ?? null }
        : { reply: deleteField(), replyAt: deleteField(), replyBy: deleteField() }
    );
    return;
  }
  ensureMockBooks();
  const found = mock.bookOpinionNotes.find((n) => n.id === noteId);
  if (found) {
    replaceDoc(
      mock.bookOpinionNotes,
      found,
      body
        ? { reply: body, replyAt: new Date(), replyBy: byUid ?? null }
        : { reply: undefined, replyAt: undefined, replyBy: undefined }
    );
  }
  notifyOpinionNotes(actId);
}

// 내 메모 가운데 **아직 안 본 선생님 댓글**이 달린 것 — 상단바 알림 벨이 씁니다.
// 알림함(users/{uid}/notifications)은 본인만 쓰게 잠가 둔 자리라 교사가 못 쓰고,
// 모둠 메모처럼 벨이 이 갈래를 **함께 구독해 합칩니다.** 질의는 collectionGroup
// `authorId == 나` 하나(색인은 탈퇴 정리용 COLLECTION_GROUP 색인을 같이 씀)이고,
// 규칙은 그룹 규칙 `{path=**}/opinionNotes`가 제 메모만 열어 둡니다.
// 판정은 화면에서(lib/opinion.js의 isOpinionReplyUnread).
export function subscribeMyOpinionReplies(uid, callback) {
  if (!uid) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      query(collectionGroup(db, "opinionNotes"), where("authorId", "==", uid)),
      (snap) =>
        callback(
          snap.docs
            .map((d) => ({ id: d.id, activityId: d.data().activityId || d.ref.parent.parent?.id, ...d.data() }))
            .filter(isOpinionReplyUnread)
        ),
      () => callback([])
    );
  }
  ensureMockBooks();
  if (!mockListeners.bookOpinionMine) mockListeners.bookOpinionMine = new Set();
  const emit = () =>
    callback(mock.bookOpinionNotes.filter((n) => n.authorId === uid && isOpinionReplyUnread(n)));
  mockListeners.bookOpinionMine.add(emit);
  emit();
  return () => mockListeners.bookOpinionMine.delete(emit);
}

// 쓴 학생이 선생님 댓글을 봤다 — replySeenAt 한 칸(규칙이 쓴 사람에게 이 칸만,
// 잠긴 활동에서도 열어 둡니다). 크게 보기 창을 열거나 벨의 '읽음'을 누를 때.
export async function markOpinionReplySeen(actId, noteId) {
  if (!actId || !noteId) return;
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId, "opinionNotes", noteId), {
      replySeenAt: serverTimestamp(),
    });
    return;
  }
  ensureMockBooks();
  const found = mock.bookOpinionNotes.find((n) => n.id === noteId);
  if (found) replaceDoc(mock.bookOpinionNotes, found, { replySeenAt: new Date() });
  notifyOpinionNotes(actId);
}

// 자리 옮기기 — 쓴 사람과 담당 교사(교사는 칠판 앞에서 메모를 모아 정리합니다).
// movedAt이 겹쳐 그릴 차례를 정합니다(방금 옮긴 것이 위로).
export async function moveOpinionNote(actId, noteId, { zone, x, y }) {
  const patch = { zone: String(zone ?? ""), x: clamp01(x), y: clamp01(y) };
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId, "opinionNotes", noteId), {
      ...patch,
      movedAt: serverTimestamp(),
    });
    return;
  }
  ensureMockBooks();
  const found = mock.bookOpinionNotes.find((n) => n.id === noteId);
  if (found) replaceDoc(mock.bookOpinionNotes, found, patch, { movedAt: new Date() });
  notifyOpinionNotes(actId);
}

// 떼어 내기 — 쓴 사람(잠기기 전) · 담당 교사.
export async function deleteOpinionNote(actId, noteId) {
  if (isFirebaseConfigured) {
    await deleteDoc(doc(db, "bookActivities", actId, "opinionNotes", noteId));
    return;
  }
  ensureMockBooks();
  mock.bookOpinionNotes = mock.bookOpinionNotes.filter((n) => n.id !== noteId);
  notifyOpinionNotes(actId);
}

// 활동 문서의 영역을 손질해 돌려줍니다(화면이 늘 2~4개를 받게).
export function opinionZonesOf(activity) {
  return normalizeZones(activity?.zones);
}

// ─── 여섯 개의 해시태그 — 학생 기록 · 댓글 ────────────────────────────
// bookActivities/{actId}/hashtagPosts/{uid}      — 학생 한 명에 한 장(문서 id = uid)
//   { activityId, authorId, authorName, studentId, title, source{…}, image{…},
//     tags[10]{tag,quote,insight}, summary, seenCommentsAt, createdAt, updatedAt }
// bookActivities/{actId}/hashtagComments/{자동 id}
//   { activityId, postUid, authorId, authorName, studentId, byTeacher,
//     kind('like'|'ask'|'suggest'), text, createdAt }
//
// [읽기] 공개 전(published가 참이 아님)에는 제 기록과 제 기록에 달린
// 댓글만 · 담당 교사는 전부. 공개하면 반 전체가 서로 읽습니다(규칙이 활동
// 문서의 published를 직접 봅니다). 공개를 거둬도 댓글은 지우지 않습니다.
// 모양과 셈은 lib/hashtag.js.
function hashtagEmit(actId, emit) {
  ensureMockBooks();
  if (!mockListeners.bookHashtag.has(actId)) mockListeners.bookHashtag.set(actId, new Set());
  mockListeners.bookHashtag.get(actId).add(emit);
  emit();
  return () => mockListeners.bookHashtag.get(actId)?.delete(emit);
}

// [학생] 내 기록 — 없으면 null.
export function subscribeMyHashtagPost(actId, uid, callback) {
  if (!actId || !uid) { callback(null); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      doc(db, "bookActivities", actId, "hashtagPosts", uid),
      (snap) => callback(snap.exists() ? { id: snap.id, ...snap.data() } : null),
      (e) => { console.warn("[책방] 내 해시태그 기록을 읽지 못했어요:", e?.code, e?.message); callback(null); }
    );
  }
  return hashtagEmit(actId, () =>
    callback(mock.bookHashtagPosts.find((p) => p.activityId === actId && p.authorId === uid) ?? null)
  );
}

// 반 전체 기록 — 교사는 늘, 학생은 **공개된 뒤에만** 부릅니다(그 전에는
// 규칙이 목록 읽기를 통째로 거부합니다).
export function subscribeHashtagPosts(actId, callback) {
  if (!actId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "hashtagPosts"),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => { console.warn("[책방] 해시태그 기록을 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  return hashtagEmit(actId, () => callback(mock.bookHashtagPosts.filter((p) => p.activityId === actId)));
}

// [학생] 내 기록 저장 — 같은 문서에 덮어씁니다(자동 저장이라 자주 불립니다).
// 이름표(학번·이름)를 함께 적어 두어, 공개 뒤 친구 화면이 급우 프로필을
// 따로 읽지 않게 합니다. 규칙이 프로필과 같은지 확인합니다.
export async function saveHashtagPost(actId, user, post, { first = false } = {}) {
  if (!actId || !user?.uid) return;
  const data = {
    activityId: actId,
    authorId: user.uid,
    authorName: user.realName || user.displayName || "이름 없음",
    studentId: user.studentId ?? null,
    ...hashtagPostForSave(post),
  };
  if (isFirebaseConfigured) {
    const stamps = { updatedAt: serverTimestamp() };
    if (first) stamps.createdAt = serverTimestamp();
    await setDoc(doc(db, "bookActivities", actId, "hashtagPosts", user.uid), { ...data, ...stamps }, { merge: true });
    return;
  }
  ensureMockBooks();
  const found = mock.bookHashtagPosts.find((p) => p.activityId === actId && p.authorId === user.uid);
  const now = new Date();
  if (found) replaceDoc(mock.bookHashtagPosts, found, data, { updatedAt: now });
  else mock.bookHashtagPosts.push({ id: user.uid, ...data, createdAt: now, updatedAt: now });
  notifyHashtag(actId);
}

// [학생] 내 기록에 달린 댓글을 여기까지 봤다 — '새 댓글 n'을 끕니다.
// 기록이 아직 없으면(댓글이 달릴 수도 없으므로) 아무것도 안 합니다.
// 잠긴 활동에서도 됩니다(규칙이 이 한 칸만 따로 열어 둡니다).
export async function markHashtagCommentsSeen(actId, uid) {
  if (!actId || !uid) return;
  if (isFirebaseConfigured) {
    try {
      await updateDoc(doc(db, "bookActivities", actId, "hashtagPosts", uid), {
        seenCommentsAt: serverTimestamp(),
      });
    } catch (e) {
      if (e?.code !== "not-found") console.warn("[책방] 댓글 읽음 표시 실패:", e?.code, e?.message);
    }
    return;
  }
  ensureMockBooks();
  const found = mock.bookHashtagPosts.find((p) => p.activityId === actId && p.authorId === uid);
  if (!found) return;
  replaceDoc(mock.bookHashtagPosts, found, { seenCommentsAt: new Date() });
  notifyHashtag(actId);
}

// 댓글 — postUid를 주면 그 기록의 것만(학생이 제 기록을 보거나, 공개 뒤
// 친구 기록 하나를 열 때), 안 주면 활동 전부(교사 · 공개 뒤 목록의 댓글 수).
// 공개 전 학생은 **postUid = 나**로만 부릅니다 — 규칙이 그 질의만 통과시킵니다.
export function subscribeHashtagComments(actId, callback, { postUid = null } = {}) {
  if (!actId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    const col = collection(db, "bookActivities", actId, "hashtagComments");
    return onSnapshot(
      postUid ? query(col, where("postUid", "==", postUid)) : col,
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => { console.warn("[책방] 해시태그 댓글을 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  return hashtagEmit(actId, () =>
    callback(
      mock.bookHashtagComments.filter(
        (c) => c.activityId === actId && (!postUid || c.postUid === postUid)
      )
    )
  );
}

// 댓글 달기 — 말머리(좋아요 · 궁금해요 · 제안합니다) + 글. 고치기는 없습니다
// (지우고 다시 씁니다 — 답이 달린 뒤에 원래 글이 바뀌면 대화가 어긋납니다).
export async function addHashtagComment(actId, user, { postUid, kind, text, byTeacher = false }) {
  const body = cleanCommentText(text);
  if (!actId || !user?.uid || !postUid || !body || !isCommentKind(kind)) return null;
  const data = {
    activityId: actId,
    postUid,
    authorId: user.uid,
    authorName: byTeacher ? "선생님" : user.realName || user.displayName || "이름 없음",
    studentId: byTeacher ? null : user.studentId ?? null,
    byTeacher: !!byTeacher,
    kind,
    text: body,
  };
  if (isFirebaseConfigured) {
    const ref = await addDoc(collection(db, "bookActivities", actId, "hashtagComments"), {
      ...data,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  }
  ensureMockBooks();
  const id = `hc${nextMockSeq()}_m`;
  mock.bookHashtagComments.push({ id, ...data, createdAt: new Date() });
  notifyHashtag(actId);
  return id;
}

// 댓글 지우기 — 쓴 사람과 담당 교사만(기록 주인은 못 지웁니다 — 규칙).
export async function deleteHashtagComment(actId, commentId) {
  if (!actId || !commentId) return;
  if (isFirebaseConfigured) {
    await deleteDoc(doc(db, "bookActivities", actId, "hashtagComments", commentId));
    return;
  }
  ensureMockBooks();
  mock.bookHashtagComments = mock.bookHashtagComments.filter((c) => c.id !== commentId);
  notifyHashtag(actId);
}

// [교사] 친구 기록 공개하기 / 공개 거두기 — 활동 전체에 한 번에.
export async function setHashtagPublished(actId, published) {
  return updateBookActivity(actId, { published: !!published });
}

// ─── 가로세로 낱말퀴즈 — 모둠 활동 ─────────────────────────────
// 닿소리 채우기를 모둠으로 진행한 활동의 가로세로입니다(개별 활동은 학생마다
// entries/{uid}.answers.crossword — 위의 saveParatextEntry 그대로).
//
//   bookActivities/{aId}.crossword                     — 판 모양 · 번호 · 지문 · 힌트
//       반 전체가 읽는 문서라 **낱말은 안 적습니다**(lib/crossword.js 참고).
//   bookActivities/{aId}/groups/{gId}/xwHints/{idx}    — 그 모둠이 맡은 낱말 하나
//       { idx, word, num, dir, len, writerUid, writerName, hint }
//       낱말(정답)이 든 문서라 낱말 문서(words)처럼 **그 모둠과 교사만** 읽습니다.
//   bookActivities/{aId}/groups/{gId}/xwBoard/main     — 모둠이 함께 채우는 판
//       { cells: { "r,c": 글자 } } — 칸 하나씩 merge로 써서, 모둠원이 동시에
//       다른 낱말을 넣어도 서로 덮지 않습니다.
//
// 모둠 아래에 둔 까닭: 규칙이 경로의 모둠 id로 곧바로 '내 모둠인가'를 판정할
// 수 있습니다(낱말 문서와 같은 isMyBookGroup) — 문서에 groupId를 적어 두고
// 질의로 거르면 규칙이 질의를 증명해야 해서 까다롭습니다.
function notifyXw(actId, groupId) {
  ensureMockBooks();
  mockListeners.bookXw.get(`${actId}_${groupId}`)?.forEach((cb) => cb());
}

// [교사] 퍼즐 재료 — 이 활동의 모든 모둠의 낱말을 **한 번만** 읽습니다
// ('생성'을 누를 때만). 구독으로 두면 화면이 떠 있는 내내 수백 건을 붙듭니다.
// [교사] 원래 닿소리 채우기의 낱말 — **그 활동에 지금 서 있는 판**에서 읽습니다.
// 가로세로 퀴즈는 만들 때 판을 같은 id로 베껴 오는데, 그 뒤 닿소리의 방식이 바뀌면
// (모둠 ↔ 개별 — regroupConsonantActivity) 낱말이 다른 id의 판으로 옮겨 가 있습니다.
// 베껴 온 id로 읽으면 '낱말이 모자라요'가 되므로 원래 활동의 판 목록을 다시 읽습니다.
export async function fetchSourceActivityWords(sourceActivityId) {
  if (!sourceActivityId) return [];
  const groups = (await fetchBookGroupsOnce(sourceActivityId)).filter((g) => !g.retired);
  return fetchActivityWords(sourceActivityId, groups.map((g) => g.id));
}

export async function fetchActivityWords(actId, groupIds) {
  if (!actId) return [];
  if (isFirebaseConfigured) {
    const lists = await Promise.all(
      (groupIds ?? []).map((gId) =>
        getDocs(collection(db, "bookActivities", actId, "groups", gId, "words"))
          .then((snap) => snap.docs.map((d) => ({ id: d.id, groupId: gId, ...d.data() })))
      )
    );
    return lists.flat();
  }
  ensureMockBooks();
  const ids = new Set(groupIds ?? []);
  return mock.bookWords.filter((w) => w.activityId === actId && ids.has(w.groupId));
}

// 한 모둠의 힌트 문서들 — 학생(우리 모둠) · 교사(모둠마다)
export function subscribeXwHints(actId, groupId, callback) {
  if (!actId || !groupId) { callback([]); return () => {}; }
  const send = (list) => callback([...list].sort((a, b) => (a.idx ?? 0) - (b.idx ?? 0)));
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "groups", groupId, "xwHints"),
      (snap) => send(snap.docs.map((d) => ({ id: d.id, groupId, ...d.data() }))),
      (e) => { console.warn("[가로세로] 힌트를 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  ensureMockBooks();
  const k = `${actId}_${groupId}`;
  if (!mockListeners.bookXw.has(k)) mockListeners.bookXw.set(k, new Set());
  const emit = () => send(mock.bookXwHints.filter((h) => h.activityId === actId && h.groupId === groupId));
  mockListeners.bookXw.get(k).add(emit);
  emit();
  return () => mockListeners.bookXw.get(k)?.delete(emit);
}

// 한 모둠의 판 — { "r,c": 글자 }
export function subscribeXwBoard(actId, groupId, callback) {
  if (!actId || !groupId) { callback({}); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      doc(db, "bookActivities", actId, "groups", groupId, "xwBoard", "main"),
      (snap) => callback(snap.exists() ? snap.data().cells ?? {} : {}),
      (e) => { console.warn("[가로세로] 낱말판을 읽지 못했어요:", e?.code, e?.message); callback({}); }
    );
  }
  ensureMockBooks();
  const k = `${actId}_${groupId}`;
  if (!mockListeners.bookXw.has(k)) mockListeners.bookXw.set(k, new Set());
  const emit = () =>
    callback({ ...(mock.bookXwBoards.find((b) => b.activityId === actId && b.groupId === groupId)?.cells ?? {}) });
  mockListeners.bookXw.get(k).add(emit);
  emit();
  return () => mockListeners.bookXw.get(k)?.delete(emit);
}

// [교사] 퍼즐을 새로 겁니다 — 지난 힌트·판을 걷고, 모둠마다 힌트 문서를
// 깔고, 활동 문서에 판 모양을 적습니다. 한 묶음(writeBatch)이라 반쯤 걸린
// 퍼즐이 남지 않습니다(낱말 30개 안팎 + 모둠 열 남짓이라 500 한도에 안 닿음).
export async function createGroupCrossword(actId, puzzle, hints) {
  const hintDoc = (h) => ({
    activityId: actId,
    groupId: h.groupId,
    idx: h.idx,
    word: h.word,
    num: h.num,
    dir: h.dir,
    len: h.len,
    // 개별 활동은 판 하나가 한 사람이라 쓸 사람이 정해져 있습니다 — 미리 적어
    // 두면 학생이 알약을 누를 일이 없습니다(교사가 만드는 문서라 규칙도 그대로).
    writerUid: h.writerUid ?? null,
    writerName: h.writerName ?? "",
    hint: "",
  });
  if (isFirebaseConfigured) {
    const groups = await getDocs(collection(db, "bookActivities", actId, "groups"));
    const batch = writeBatch(db);
    for (const g of groups.docs) {
      for (const sub of ["xwHints", "xwBoard", "xwSolves"]) {
        const old = await getDocs(collection(g.ref, sub));
        old.docs.forEach((d) => batch.delete(d.ref));
      }
    }
    const oldProgress = await getDocs(collection(db, "bookActivities", actId, "xwProgress"));
    oldProgress.docs.forEach((d) => batch.delete(d.ref));
    hints.forEach((h) => {
      batch.set(
        doc(db, "bookActivities", actId, "groups", h.groupId, "xwHints", String(h.idx)),
        { ...hintDoc(h), updatedAt: serverTimestamp() }
      );
    });
    batch.update(doc(db, "bookActivities", actId), { crossword: puzzle });
    await batch.commit();
    return;
  }
  ensureMockBooks();
  const touched = new Set([
    ...mock.bookXwHints.filter((h) => h.activityId === actId).map((h) => h.groupId),
    ...mock.bookXwBoards.filter((b) => b.activityId === actId).map((b) => b.groupId),
    ...hints.map((h) => h.groupId),
  ]);
  mock.bookXwHints = mock.bookXwHints.filter((h) => h.activityId !== actId);
  mock.bookXwBoards = mock.bookXwBoards.filter((b) => b.activityId !== actId);
  mock.bookXwSolves = mock.bookXwSolves.filter((x) => x.activityId !== actId);
  mock.bookXwProgress = mock.bookXwProgress.filter((x) => x.activityId !== actId);
  notifyXwProgress(actId);
  hints.forEach((h) => mock.bookXwHints.push({ id: String(h.idx), ...hintDoc(h), updatedAt: new Date() }));
  touched.forEach((gId) => notifyXw(actId, gId));
  await updateBookActivity(actId, { crossword: puzzle });
}

// [교사] 퍼즐 내리기 — 힌트·판까지 걷습니다.
export async function clearGroupCrossword(actId) {
  if (isFirebaseConfigured) {
    const groups = await getDocs(collection(db, "bookActivities", actId, "groups"));
    const batch = writeBatch(db);
    for (const g of groups.docs) {
      for (const sub of ["xwHints", "xwBoard", "xwSolves"]) {
        const old = await getDocs(collection(g.ref, sub));
        old.docs.forEach((d) => batch.delete(d.ref));
      }
    }
    const oldProgress = await getDocs(collection(db, "bookActivities", actId, "xwProgress"));
    oldProgress.docs.forEach((d) => batch.delete(d.ref));
    batch.update(doc(db, "bookActivities", actId), { crossword: null });
    await batch.commit();
    return;
  }
  ensureMockBooks();
  const touched = new Set([
    ...mock.bookXwHints.filter((h) => h.activityId === actId).map((h) => h.groupId),
    ...mock.bookXwBoards.filter((b) => b.activityId === actId).map((b) => b.groupId),
  ]);
  mock.bookXwHints = mock.bookXwHints.filter((h) => h.activityId !== actId);
  mock.bookXwBoards = mock.bookXwBoards.filter((b) => b.activityId !== actId);
  mock.bookXwSolves = mock.bookXwSolves.filter((x) => x.activityId !== actId);
  mock.bookXwProgress = mock.bookXwProgress.filter((x) => x.activityId !== actId);
  notifyXwProgress(actId);
  touched.forEach((gId) => notifyXw(actId, gId));
  await updateBookActivity(actId, { crossword: null });
}

// [학생] 이 낱말의 힌트를 누가 쓸지 — 모둠원 알약. writer가 null이면 비움.
// 규칙: 힌트가 비어 있을 때, 또는 지금 쓰는 사람 자신만 바꿀 수 있습니다
// (남이 쓴 힌트의 이름표를 갈아 끼우면 '누가 썼나'가 거짓이 됩니다).
export async function setXwHintWriter(actId, groupId, idx, writer) {
  const patch = { writerUid: writer?.uid ?? null, writerName: writer?.name ?? "" };
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId, "groups", groupId, "xwHints", String(idx)), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
    return;
  }
  ensureMockBooks();
  const found = mock.bookXwHints.find((h) => h.activityId === actId && h.groupId === groupId && h.idx === idx);
  if (found) replaceDoc(mock.bookXwHints, found, patch, { updatedAt: new Date() });
  notifyXw(actId, groupId);
}

// [학생] 힌트 글 — 알약이 가리키는 그 학생만(규칙).
export async function saveXwHint(actId, groupId, idx, hint) {
  const text = String(hint ?? "").slice(0, 100);
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId, "groups", groupId, "xwHints", String(idx)), {
      hint: text,
      updatedAt: serverTimestamp(),
    });
    return;
  }
  ensureMockBooks();
  const found = mock.bookXwHints.find((h) => h.activityId === actId && h.groupId === groupId && h.idx === idx);
  if (found) replaceDoc(mock.bookXwHints, found, { hint: text }, { updatedAt: new Date() });
  notifyXw(actId, groupId);
}

// [학생] 판에 글자 넣기·지우기 — 칸 하나씩 merge로(동시 편집).
//   set: { "r,c": 글자 } · del: ["r,c", …]
export async function writeXwBoard(actId, groupId, set = {}, del = []) {
  if (!Object.keys(set).length && !del.length) return;
  if (isFirebaseConfigured) {
    const cells = { ...set };
    del.forEach((k) => { cells[k] = deleteField(); });
    await setDoc(
      doc(db, "bookActivities", actId, "groups", groupId, "xwBoard", "main"),
      { cells, updatedAt: serverTimestamp() },
      { merge: true }
    );
    return;
  }
  ensureMockBooks();
  const found = mock.bookXwBoards.find((b) => b.activityId === actId && b.groupId === groupId);
  const cells = { ...(found?.cells ?? {}), ...set };
  del.forEach((k) => { delete cells[k]; });
  if (found) replaceDoc(mock.bookXwBoards, found, { cells, updatedAt: new Date() });
  else mock.bookXwBoards.push({ id: "main", activityId: actId, groupId, cells, updatedAt: new Date() });
  notifyXw(actId, groupId);
}

// ─── 누가 맞혔나 — groups/{gId}/xwSolves/{idx} ───────────────
//   { idx, uid, name, at } — 낱말 하나에 한 장, 끝까지 채워 맞힌 모둠원이
//   제 이름으로 **한 번만** 만듭니다(규칙이 고치기를 막아 먼저 맞힌 사람이 남음).
//   교사의 '모둠별 풀이' 팝오버 정답 탭이 그 모둠 것만 구독합니다.
export function subscribeXwSolves(actId, groupId, callback) {
  if (!actId || !groupId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "groups", groupId, "xwSolves"),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => { console.warn("[가로세로] 맞힌 기록을 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  ensureMockBooks();
  const k = `${actId}_${groupId}`;
  if (!mockListeners.bookXw.has(k)) mockListeners.bookXw.set(k, new Set());
  const emit = () =>
    callback(mock.bookXwSolves.filter((x) => x.activityId === actId && x.groupId === groupId).map((x) => ({ ...x })));
  mockListeners.bookXw.get(k).add(emit);
  emit();
  return () => mockListeners.bookXw.get(k)?.delete(emit);
}

// [학생] 이 낱말을 내가 맞혔다 — 이미 기록이 있으면(모둠원이 같은 순간에
// 맞힘) 규칙이 거부하므로 조용히 넘어갑니다.
export async function recordXwSolve(actId, groupId, idx, who) {
  if (!actId || !groupId || !Number.isInteger(idx) || !who?.uid) return;
  const name = String(who.name ?? "").slice(0, 40);
  if (isFirebaseConfigured) {
    await setDoc(doc(db, "bookActivities", actId, "groups", groupId, "xwSolves", String(idx)), {
      idx, uid: who.uid, name, at: serverTimestamp(),
    }).catch(() => {});
    return;
  }
  ensureMockBooks();
  if (mock.bookXwSolves.some((x) => x.activityId === actId && x.groupId === groupId && x.idx === idx)) return;
  mock.bookXwSolves.push({ id: String(idx), activityId: actId, groupId, idx, uid: who.uid, name, at: new Date() });
  notifyXw(actId, groupId);
}

// ─── 브레인 라이팅 — groups/{gId}/bwNotes/{주인}_{쓴사람} ─────────
//   { ownerUid, writerUid, writerName, text, updatedAt }
//   모둠원마다 컬럼 하나, 한 사람이 한 컬럼에 한 줄(문서 id가 못 박음).
//   학생은 우리 모둠 하나, 교사는 모둠마다 구독합니다(셈은 lib/brainwrite.js).
export function subscribeBwNotes(actId, groupId, callback) {
  if (!actId || !groupId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "groups", groupId, "bwNotes"),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, groupId, ...d.data() }))),
      (e) => { console.warn("[브레인 라이팅] 글을 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  ensureMockBooks();
  const k = `${actId}_${groupId}__bw`;
  if (!mockListeners.bookXw.has(k)) mockListeners.bookXw.set(k, new Set());
  const emit = () =>
    callback(mock.bookBwNotes.filter((x) => x.activityId === actId && x.groupId === groupId).map((x) => ({ ...x })));
  mockListeners.bookXw.get(k).add(emit);
  emit();
  return () => mockListeners.bookXw.get(k)?.delete(emit);
}

// [학생] 이 컬럼의 내 줄 저장 — 덮어쓰기(merge 아님: 칸이 넷뿐)
export async function saveBwNote(actId, groupId, ownerUid, writer, text) {
  if (!actId || !groupId || !ownerUid || !writer?.uid) return;
  const id = bwNoteId(ownerUid, writer.uid);
  const body = {
    ownerUid,
    writerUid: writer.uid,
    writerName: String(writer.name ?? "").slice(0, 40),
    text: String(text ?? "").slice(0, BW_TEXT_MAX),
  };
  if (isFirebaseConfigured) {
    await setDoc(doc(db, "bookActivities", actId, "groups", groupId, "bwNotes", id), {
      ...body, updatedAt: serverTimestamp(),
    });
    return;
  }
  ensureMockBooks();
  const at = mock.bookBwNotes.find((x) => x.activityId === actId && x.groupId === groupId && x.id === id);
  if (at) replaceDoc(mock.bookBwNotes, at, body, { updatedAt: new Date() });
  else mock.bookBwNotes.push({ id, activityId: actId, groupId, ...body, updatedAt: new Date() });
  mockListeners.bookXw.get(`${actId}_${groupId}__bw`)?.forEach((cb) => cb());
}

// ─── 가로세로 낱말퀴즈 — 개별 활동의 판 요약 ───────────────────
//   bookActivities/{aId}/xwProgress/{판 id}
//     { groupId, uid, solved, total, cells, hintChars, filled:[칸], solvedIdx:[차례] }
// 개별 활동은 판 하나가 한 사람이라, 판(xwBoard)은 정답 글자가 든 문서라 남이
// 못 읽습니다. 그래서 학생이 제 판의 **요약**(글자 없이 칸 자리 · 맞힌 낱말
// 차례 · 수)을 따로 적고, 반 전체가 그것을 읽어 '가장 많이 채운 친구'의
// 미니맵을 그립니다(lib/crossword.js의 soloBoardSummary · rankSoloProgress).
// 교사 화면의 학생별 순위도 이것 하나를 구독합니다(판을 학생마다 구독하지 않게).
function notifyXwProgress(actId) {
  ensureMockBooks();
  mockListeners.bookXw.get(`${actId}__progress`)?.forEach((cb) => cb());
}

export function subscribeXwProgress(actId, callback) {
  if (!actId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "xwProgress"),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => { console.warn("[가로세로] 판 요약을 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  ensureMockBooks();
  const k = `${actId}__progress`;
  if (!mockListeners.bookXw.has(k)) mockListeners.bookXw.set(k, new Set());
  const emit = () => callback(mock.bookXwProgress.filter((x) => x.activityId === actId).map((x) => ({ ...x })));
  mockListeners.bookXw.get(k).add(emit);
  emit();
  return () => mockListeners.bookXw.get(k)?.delete(emit);
}

// [학생] 제 판의 요약 — 판이 바뀔 때 화면이 모아서 한 번씩 씁니다.
export async function saveXwProgress(actId, groupId, uid, summary) {
  const data = {
    groupId,
    uid,
    solved: summary.solved,
    total: summary.total,
    cells: summary.cells,
    hintChars: summary.hintChars,
    filled: summary.filled.slice(0, 600),
    solvedIdx: summary.solvedIdx.slice(0, 200),
  };
  if (isFirebaseConfigured) {
    await setDoc(doc(db, "bookActivities", actId, "xwProgress", groupId), {
      ...data,
      updatedAt: serverTimestamp(),
    });
    return;
  }
  ensureMockBooks();
  const found = mock.bookXwProgress.find((x) => x.activityId === actId && x.groupId === groupId);
  if (found) replaceDoc(mock.bookXwProgress, found, data, { updatedAt: new Date() });
  else mock.bookXwProgress.push({ id: groupId, activityId: actId, ...data, updatedAt: new Date() });
  notifyXwProgress(actId);
}

// ─── 낱말 빙고 — 판 (bookActivities/{aId}/bingoBoards/{판 id}) ─────────
//   { groupId, cells: { "0": 낱말, … "24": 낱말 }, updatedAt }
// 판 id는 모둠(판) 문서의 id와 같습니다 — 규칙이 그 모둠 문서의 memberUids로
// '내 판인가'를 봅니다(isMyBookGroup). 숨길 정답이 없어 반 전체가 읽습니다
// (교사 화면의 판별 순위 · 학생 화면의 가장 앞선 친구 · 모둠). 구독은 컬렉션 하나.
// 칸은 '판 채우기' 단계에서만 씁니다(bingo.stage === 'fill' — 규칙도 같음).
function notifyBingo(actId) {
  ensureMockBooks();
  mockListeners.bookXw.get(`${actId}__bingo`)?.forEach((cb) => cb());
}

export function subscribeBingoBoards(actId, callback) {
  if (!actId) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "bingoBoards"),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => { console.warn("[빙고] 판을 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  ensureMockBooks();
  const k = `${actId}__bingo`;
  if (!mockListeners.bookXw.has(k)) mockListeners.bookXw.set(k, new Set());
  const emit = () => callback(mock.bookBingoBoards.filter((b) => b.activityId === actId).map((b) => ({ ...b })));
  mockListeners.bookXw.get(k).add(emit);
  emit();
  return () => mockListeners.bookXw.get(k)?.delete(emit);
}

// [학생] 판의 칸 넣기 · 지우기 — 칸 하나씩 merge(모둠원이 동시에 채워도 안 덮음).
//   set: { "칸 번호": 낱말 } · del: ["칸 번호", …]
export async function writeBingoCells(actId, groupId, set = {}, del = []) {
  if (!actId || !groupId || (!Object.keys(set).length && !del.length)) return;
  if (isFirebaseConfigured) {
    const cells = { ...set };
    del.forEach((k) => { cells[k] = deleteField(); });
    await setDoc(
      doc(db, "bookActivities", actId, "bingoBoards", groupId),
      { groupId, cells, updatedAt: serverTimestamp() },
      { merge: true }
    );
    return;
  }
  ensureMockBooks();
  const found = mock.bookBingoBoards.find((b) => b.activityId === actId && b.id === groupId);
  const cells = { ...(found?.cells ?? {}), ...set };
  del.forEach((k) => { delete cells[k]; });
  if (found) replaceDoc(mock.bookBingoBoards, found, { cells, updatedAt: new Date() });
  else mock.bookBingoBoards.push({ id: groupId, activityId: actId, groupId, cells, updatedAt: new Date() });
  notifyBingo(actId);
}

// [교사] 빙고 상태(단계 · 크기 · 진행 · 부른 낱말 · 목표 · 차례)를 고칩니다.
//   fn(지금 상태) → 바꿀 칸({ called, goal, … }) · null이면 아무것도 안 씀.
//   돌려주는 값: 새 상태(normalizeBingo) · 안 썼으면 null.
// **지금 저장된 상태를 읽어서** 고칩니다(트랜잭션). '학생이 진행'이면 학생도 같은 활동
// 문서에 부름을 이어 쓰므로, 화면이 들고 있던 옛 상태로 통째로 덮으면 그사이 학생이 부른
// 낱말이 지워지거나 차례가 되감깁니다. 한때 화면의 상태를 통째로 적었는데(saveBingoState)
// 쓰는 사람이 교사 하나일 때만 맞던 방식입니다.
export async function updateBingoState(actId, fn) {
  if (!actId) return null;
  const step = (raw) => {
    const cur = normalizeBingo(raw);
    if (!cur) return null;
    const patch = fn(cur);
    return patch ? normalizeBingo({ ...cur, ...patch }) : null;
  };
  if (isFirebaseConfigured) {
    const ref = doc(db, "bookActivities", actId);
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const next = step(snap.data()?.bingo);
      if (next) tx.update(ref, { bingo: next });
      return next;
    });
  }
  ensureMockBooks();
  const next = step(mock.bookActivities.find((a) => a.id === actId)?.bingo);
  if (next) await updateBookActivity(actId, { bingo: next });
  return next;
}

// [학생] 학생이 진행 — 제 차례에 내 판의 낱말 하나를 부릅니다(차례는 다음 번호로).
//   돌려주는 값: 불렀으면 true · 그사이 차례가 넘어갔거나 이미 불린 낱말이면 false.
// 활동 문서의 bingo.called · by · turn **세 칸만** 씁니다 — 규칙이 '내 차례 · 낱말 하나를
// 이어 붙임 · 차례를 하나 넘김' 모양만 열어 두었습니다(firestore.rules의 bingoTurnCall).
// 트랜잭션이라 선생님이 같은 순간 대신 부르거나 되돌려도, 새 상태로 다시 따져 봅니다.
// 저장된 목록에 그대로 이어 붙입니다 — 규칙은 '지금 목록 + 낱말 하나'인지를 봅니다.
export async function callBingoTurn(actId, uid, word) {
  if (!actId || !uid) return false;
  if (isFirebaseConfigured) {
    const ref = doc(db, "bookActivities", actId);
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const patch = bingoCall(normalizeBingo(snap.data()?.bingo), word, uid);
      if (!patch) return false;
      tx.update(ref, { "bingo.called": patch.called, "bingo.by": patch.by, "bingo.turn": patch.turn });
      return true;
    });
  }
  const next = await updateBingoState(actId, (cur) => bingoCall(cur, word, uid));
  return !!next;
}

// [교사] 낱말 새로 가져오기 — 닿소리 채우기에 그 뒤 더 들어온 낱말까지 상자에. 상자는 많이 쓴
// 차례로 다시 정렬합니다(ranked) — 그 차례가 생기기 전에 만든 활동도 이것으로 정렬됩니다.
//   box: 주면 판을 채울 때 고르는 낱말 수도 함께 정함(0 = 상자 전부) · 안 주면 그대로
// 돌려주는 값: 새 상자의 낱말 수.
export async function refreshBingoWords(activity, box) {
  const sourceId = activity?.sourceActivityId;
  if (!sourceId) return 0;
  const groups = (await fetchBookGroupsOnce(sourceId)).filter((g) => !g.retired);
  const words = bingoWordPool(await fetchActivityWords(sourceId, groups.map((g) => g.id)));
  const boxPatch = box == null ? {} : { box };
  // 상태가 아직 없는 활동(예외)도 낱말 상자를 들일 수 있게 — 빈 상태에서 시작합니다
  if (!normalizeBingo(activity.bingo)) {
    await updateBookActivity(activity.id, {
      bingo: normalizeBingo({ stage: "fill", words, called: [], goal: BINGO_DEFAULT_GOAL, ranked: true, ...boxPatch }),
    });
    return words.length;
  }
  await updateBingoState(activity.id, () => ({ words, ranked: true, ...boxPatch }));
  return words.length;
}

// ─── RAFT 글쓰기 — 교사 피드백 메모 ─────────────────────────────
//   bookActivities/{aId}/entries/{학생 uid}/raftFeedback/{메모 id}
//   { activityId, studentUid, start, end, quote, text, rev, seenRev, byUid, createdAt, updatedAt }
// 교사가 학생 글의 한 부분에 형광펜을 칠하고 다는 메모입니다(lib/raftFeedback.js).
// 경로에 학생 uid가 있어 규칙이 곧바로 '그 학생 · 담당 교사만 읽기'를 판정합니다.
// 쓰기는 교사만 — 학생은 '봤다'(seenRev = rev) 한 칸만 씁니다(잠긴 활동에서도).
// 상단바 알림 벨은 내 메모 가운데 안 본 것을 collectionGroup으로 셉니다
// (subscribeMyNewRaftFeedback — '내 생각은요' 선생님 댓글과 같은 방식, 색인 필요).
function notifyRaftFeedback() {
  ensureMockBooks();
  mockListeners.bookRaftFeedback.forEach((cb) => cb());
}

// 한 학생의 메모 — 교사(가운데에 연 학생 하나) · 학생(제 것)
export function subscribeRaftFeedback(actId, studentUid, callback) {
  if (!actId || !studentUid) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      collection(db, "bookActivities", actId, "entries", studentUid, "raftFeedback"),
      (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => { console.warn("[RAFT 피드백] 읽지 못했어요:", e?.code, e?.message); callback([]); }
    );
  }
  ensureMockBooks();
  const emit = () => callback(
    mock.bookRaftFeedback.filter((x) => x.activityId === actId && x.studentUid === studentUid).map((x) => ({ ...x }))
  );
  mockListeners.bookRaftFeedback.add(emit);
  emit();
  return () => mockListeners.bookRaftFeedback.delete(emit);
}

// [교사] 새 메모 — 돌려주는 값: 메모 id
export async function addRaftFeedback(actId, studentUid, { start, end, quote, text }, user) {
  const data = {
    activityId: actId,
    studentUid,
    start: Math.max(0, Math.floor(start)),
    end: Math.max(0, Math.floor(end)),
    quote: String(quote ?? "").slice(0, RAFT_QUOTE_MAX),
    text: cleanFeedbackText(text),
    rev: 1,
    seenRev: 0,
    byUid: user?.uid ?? "",
  };
  if (!actId || !studentUid || !data.text || !data.quote || data.end <= data.start) return null;
  if (isFirebaseConfigured) {
    const ref = await addDoc(collection(db, "bookActivities", actId, "entries", studentUid, "raftFeedback"), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }
  ensureMockBooks();
  const id = `fb${nextMockSeq()}_m`;
  mock.bookRaftFeedback.push({ id, ...data, createdAt: new Date(), updatedAt: new Date() });
  notifyRaftFeedback();
  return id;
}

// [교사] 메모 글 고치기 — rev를 하나 올려 학생에게 다시 '새 피드백'으로 뜹니다.
export async function updateRaftFeedback(actId, studentUid, noteId, text, rev, user) {
  const clean = cleanFeedbackText(text);
  if (!actId || !studentUid || !noteId || !clean) return;
  const patch = { text: clean, rev: (Number(rev) || 1) + 1, byUid: user?.uid ?? "" };
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId, "entries", studentUid, "raftFeedback", noteId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
    return;
  }
  ensureMockBooks();
  const found = mock.bookRaftFeedback.find((x) => x.id === noteId);
  if (found) replaceDoc(mock.bookRaftFeedback, found, patch, { updatedAt: new Date() });
  notifyRaftFeedback();
}

// [교사] 메모 지우기 — 형광펜도 함께 사라집니다.
export async function deleteRaftFeedback(actId, studentUid, noteId) {
  if (!actId || !studentUid || !noteId) return;
  if (isFirebaseConfigured) {
    await deleteDoc(doc(db, "bookActivities", actId, "entries", studentUid, "raftFeedback", noteId));
    return;
  }
  ensureMockBooks();
  mock.bookRaftFeedback = mock.bookRaftFeedback.filter((x) => x.id !== noteId);
  notifyRaftFeedback();
}

// [학생] 메모를 봤다 — seenRev = rev 한 칸(규칙이 이 칸만 · 잠긴 활동에서도 엽니다).
export async function markRaftFeedbackSeen(actId, studentUid, noteId, rev) {
  if (!actId || !studentUid || !noteId) return;
  const seenRev = Number(rev) || 1;
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "bookActivities", actId, "entries", studentUid, "raftFeedback", noteId), { seenRev });
    return;
  }
  ensureMockBooks();
  const found = mock.bookRaftFeedback.find((x) => x.id === noteId);
  if (found) replaceDoc(mock.bookRaftFeedback, found, { seenRev });
  notifyRaftFeedback();
}

// [학생] 상단바 알림 벨 — 내 메모 가운데 안 본 것(모든 활동). 색인:
// firestore.indexes.json의 raftFeedback.studentUid(COLLECTION_GROUP) — 코드보다 먼저 배포.
export function subscribeMyNewRaftFeedback(uid, callback) {
  if (!uid) { callback([]); return () => {}; }
  if (isFirebaseConfigured) {
    return onSnapshot(
      query(collectionGroup(db, "raftFeedback"), where("studentUid", "==", uid)),
      (snap) => callback(
        snap.docs
          .map((d) => ({ id: d.id, activityId: d.data().activityId || d.ref.parent.parent?.parent?.parent?.id, ...d.data() }))
          .filter(isRaftFeedbackNew)
      ),
      () => callback([])
    );
  }
  ensureMockBooks();
  const emit = () => callback(mock.bookRaftFeedback.filter((x) => x.studentUid === uid && isRaftFeedbackNew(x)).map((x) => ({ ...x })));
  mockListeners.bookRaftFeedback.add(emit);
  emit();
  return () => mockListeners.bookRaftFeedback.delete(emit);
}
