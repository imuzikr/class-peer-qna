"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  formatTime,
  subscribeAnswers,
  subscribeKeywords,
  subscribeQuestions,
  subscribeUserKwl,
  subscribeClasses,
  subscribeStudyBoards,
  subscribeStudyCards,
  subscribeKwlAll,
  subscribeKwlForClasses,
  subscribeUserDirectory,
  subscribeStudentNotes,
  subscribeStudentRewardTotal,
  subscribeAllRewards,
  subscribeClassSignalEvents,
  subscribeRewardsForClasses,
  subscribeClassMembers,
  toDate,
  deleteStudent,
  dismissWithdrawalRequest,
} from "@/lib/store";
import { isFirebaseConfigured } from "@/lib/firebase";
import { isTeacherAuthoredCard } from "@/lib/activities";
import { isAdmin, isTeacher } from "@/lib/user";
import { useCurrentUser } from "@/lib/useCurrentUser";
import AuthGate from "@/components/AuthGate";
import TopNav from "@/components/TopNav";
import DashboardTabs from "@/components/DashboardTabs";
import { getMeTooCount } from "@/lib/questionRanking";
import StudentEditModal from "@/components/StudentEditModal";
import ConfirmModal from "@/components/ConfirmModal";
import StudentNotesThread from "@/components/StudentNotesThread";
import RewardFruits, { rewardStars } from "@/components/RewardFruits";
import StudentKwlPanel from "@/components/StudentKwlPanel";
import KwlOutcome from "@/components/KwlOutcome";
import KwlClassGrid from "@/components/KwlClassGrid";
import BookActivityStats from "@/components/BookActivityStats";
import ClassOverview from "@/components/ClassOverview";
import ClassRewardTrend from "@/components/ClassRewardTrend";
import ClassSignalTrend from "@/components/ClassSignalTrend";
import ParticipationBreadth from "@/components/ParticipationBreadth";
import StudyRoomStats from "@/components/StudyRoomStats";
import { IconSchool, IconBlackboard } from "@/components/StatusIcons";

// 활동 히트맵·레이더 차트는 무거워 지연 로딩
const ActivityHeatmap = dynamic(() => import("@/components/ActivityHeatmap"), {
  ssr: false,
});

const DAY_MS = 1000 * 60 * 60 * 24;

// 학급별 분석의 반 버튼 중 첫 줄에 고정할 반(버튼 그리드가 3열이라 앞의 셋이
// 첫 줄). 컴포넌트 밖에 두어야 렌더마다 새 배열이 생기지 않습니다.
const PINNED_CLASS_NAMES = ["정보 B", "정보 C", "GUEST ROOM"];

function collectStudent(map, item) {
  if (!item.authorId || item.authorId.startsWith("teacher_")) return;
  const current = map.get(item.authorId) ?? {
    id: item.authorId,
    name: item.authorName ?? "익명 학생",
    emoji: item.authorEmoji ?? "🙂",
    realName: item.authorRealName ?? "",
    email: item.authorEmail ?? "",
    asked: 0,
    answered: 0,
    meTooReceived: 0,
    lastActiveAt: null,
  };
  current.name = item.authorName ?? current.name;
  current.emoji = item.authorEmoji ?? current.emoji;
  current.realName = item.authorRealName ?? current.realName;
  if (item.authorEmail) current.email = item.authorEmail;
  map.set(item.authorId, current);
  return current;
}

function buildStudentRows(questions, answerEvents) {
  const students = new Map();

  questions.forEach((question) => {
    const row = collectStudent(students, question);
    if (!row) return;
    row.asked += 1;
    row.meTooReceived += getMeTooCount(question);
    const createdAt = toDate(question.createdAt);
    if (!row.lastActiveAt || createdAt > row.lastActiveAt) {
      row.lastActiveAt = createdAt;
    }
  });

  answerEvents.forEach((event) => {
    const row = collectStudent(students, event.answer);
    if (!row) return;
    row.answered += 1;
    const createdAt = toDate(event.answer.createdAt);
    if (!row.lastActiveAt || createdAt > row.lastActiveAt) {
      row.lastActiveAt = createdAt;
    }
  });

  return [...students.values()].sort((a, b) => {
    const activityDiff = b.asked + b.answered - (a.asked + a.answered);
    return activityDiff || (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0);
  });
}

function buildKeywordStats(student, questions, answerEvents, keywordNames) {
  const counts = new Map(keywordNames.map((name) => [name, 0]));

  questions
    .filter((question) => question.authorId === student?.id)
    .forEach((question) => {
      counts.set(question.keyword, (counts.get(question.keyword) ?? 0) + 1);
    });

  answerEvents
    .filter((event) => event.answer.authorId === student?.id)
    .forEach((event) => {
      counts.set(event.question.keyword, (counts.get(event.question.keyword) ?? 0) + 1);
    });

  return [...counts.entries()]
    .map(([keyword, count]) => ({ keyword, count }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count || a.keyword.localeCompare(b.keyword, "ko"));
}


function recentEvents(student, questions, answerEvents) {
  const asked = questions
    .filter((question) => question.authorId === student?.id)
    .map((question) => ({
      id: `q-${question.id}`,
      type: "질문",
      title: question.title,
      keyword: question.keyword,
      createdAt: question.createdAt,
    }));

  const answered = answerEvents
    .filter((event) => event.answer.authorId === student?.id)
    .map((event) => ({
      id: `a-${event.question.id}-${event.answer.id}`,
      type: "답변",
      title: event.question.title,
      keyword: event.question.keyword,
      createdAt: event.answer.createdAt,
    }));

  return [...asked, ...answered]
    .sort((a, b) => toDate(b.createdAt) - toDate(a.createdAt))
    .slice(0, 30); // 최신 30건까지 준비 — 3건만 보이고 나머지는 스크롤
}

const STAT_LABELS = {
  ask: "올린 질문",
  answer: "작성 답변",
  resolved: "해결 질문",
  moments: "멋진 순간",
  insight: "인사이트",
};

const STAT_EMPTY = {
  ask: "올린 질문이 없습니다.",
  answer: "작성한 답변이 없습니다.",
  resolved: "해결된 질문이 없습니다.",
  insight: "아직 남긴 인사이트가 없습니다.",
};

// 통계 카드 드릴다운 — 선택한 학생의 질문/답변을 카드 종류별로 펼칩니다.
function buildStatDetailItems(activeStatKey, questions, answerEvents) {
  switch (activeStatKey) {
    case "ask":
      return questions.map((q) => ({
        key: q.id,
        questionId: q.id,
        keyword: q.keyword,
        title: q.title,
        badge: q.resolved ? "✅ 해결됨" : "🙋 미해결",
        time: q.createdAt,
      }));
    case "answer": {
      const seen = new Set();
      return answerEvents
        .filter((e) => {
          if (seen.has(e.question.id)) return false;
          seen.add(e.question.id);
          return true;
        })
        .map((e) => ({
          key: `a-${e.question.id}`,
          questionId: e.question.id,
          keyword: e.question.keyword,
          title: e.question.title,
          badge: null,
          time: e.answer.createdAt,
        }));
    }
    case "resolved":
      return questions
        .filter((q) => q.resolved)
        .map((q) => ({
          key: q.id,
          questionId: q.id,
          keyword: q.keyword,
          title: q.title,
          badge: null,
          time: q.createdAt,
        }));
    case "insight":
      return questions
        .filter((q) => q.reflection)
        .sort((a, b) => toDate(b.reflection.createdAt) - toDate(a.reflection.createdAt))
        .map((q) => ({
          key: q.id,
          questionId: q.id,
          keyword: q.keyword,
          title: q.reflection.learned || q.title,
          badge: "💡",
          time: q.reflection.createdAt || q.createdAt,
        }));
    default:
      return [];
  }
}

function StatCard({ label, value, tone, isActive, onClick }) {
  return (
    <button
      type="button"
      className={`admin-stat${tone ? ` tone-${tone}` : ""}${isActive ? " is-active" : ""}`}
      onClick={onClick}
    >
      <span>{label}</span>
      <strong>{value}</strong>
    </button>
  );
}

function EmptyPanel({ children }) {
  return <div className="admin-empty">{children}</div>;
}

// 좌측 패널의 사용자 행 (학생·선생님 공용)
// 학생 목록 정렬 — null이면 받은 그대로(활동량순), 'name'/'studentId'면
// 오름차순으로 다시 정렬합니다. 학번이 없는 학생(가입 직후 등)은 뒤로 보냅니다.
// 화면의 기본값은 'studentId'입니다(아래 studentSortKey 참고).
function sortStudentList(list, key) {
  if (!key) return list;
  const sorted = [...list];
  if (key === "name") {
    sorted.sort((a, b) =>
      (a.realName || a.name).localeCompare(b.realName || b.name, "ko")
    );
  } else if (key === "studentId") {
    sorted.sort((a, b) => {
      if (!a.studentId && !b.studentId) return 0;
      if (!a.studentId) return 1;
      if (!b.studentId) return -1;
      return a.studentId.localeCompare(b.studentId, "ko", { numeric: true });
    });
  }
  return sorted;
}

// 학생 목록 검색 — 이름·학번·이메일 중 아무거나 걸리면 남깁니다.
// 학생이 132명까지 늘어나 목록을 눈으로 훑어 찾기 어려워졌습니다. 정렬만으로는
// '이 학생 하나'를 집어내는 데 한계가 있어(학번을 외우고 있어야 함) 검색을 둡니다.
//
// 세 가지를 한 칸에서 받는 이유: 선생님이 기억하고 있는 단서가 그때그때
// 다릅니다(이름이 떠오를 때도, 학번만 아는 때도 있음). 어느 쪽을 넣든
// 걸리게 해 두면 무엇으로 찾을지 고르지 않아도 됩니다.
//
// 공백은 지우고 비교합니다 — '김 민지'로 쳐도 '김민지'가 걸리게.
// 한글 초성 검색(ㄱㅁㅈ)은 넣지 않았습니다. 이름 앞 글자만 쳐도 충분히
// 좁혀지고, 초성 조합까지 다루면 코드가 눈에 띄게 복잡해집니다.
function matchesStudentQuery(student, query) {
  const q = query.trim().toLowerCase().replace(/\s+/g, "");
  if (!q) return true;
  return [student.realName, student.name, student.studentId, student.email]
    .filter(Boolean)
    .some((field) => String(field).toLowerCase().replace(/\s+/g, "").includes(q));
}

// 학생 목록 위의 검색칸. 입력이 있을 때만 지우기(×) 버튼이 나옵니다.
function StudentSearchBox({ value, onChange, matched, total }) {
  return (
    <div className="student-search">
      <div className="student-search-field">
        <span className="student-search-icon" aria-hidden="true">🔍</span>
        <input
          type="search"
          className="student-search-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="이름 · 학번 · 이메일로 찾기"
          aria-label="학생 검색"
        />
        {value && (
          <button
            type="button"
            className="student-search-clear"
            onClick={() => onChange("")}
            aria-label="검색어 지우기"
            title="검색어 지우기"
          >
            ×
          </button>
        )}
      </div>
      {value.trim() && (
        <span className="student-search-count">
          {matched}명 찾음 <small>/ 전체 {total}명</small>
        </span>
      )}
    </div>
  );
}

// 학생 목록 헤더 오른쪽의 정렬 선택 — 켜진 버튼을 다시 누르면 정렬을 풀어
// 활동량순(많이 묻고 답한 순)이 됩니다. 기본은 학번순이라 처음에는 학번순
// 버튼이 켜져 있습니다.
function StudentSortToggle({ sortKey, onChange }) {
  return (
    <div className="student-sort-toggle">
      <button
        type="button"
        className={sortKey === "name" ? "active" : ""}
        onClick={() => onChange(sortKey === "name" ? null : "name")}
      >
        이름순
      </button>
      <button
        type="button"
        className={sortKey === "studentId" ? "active" : ""}
        onClick={() => onChange(sortKey === "studentId" ? null : "studentId")}
      >
        학번순
      </button>
    </div>
  );
}

function PersonRow({ person, selectedId, onSelect, onEdit, teacher = false }) {
  // 실명 아래엔 이메일(안정적 식별자)을 표시. 세션마다 바뀌는 닉네임은 의미가
  // 없어 표시하지 않습니다. 실명·이메일이 모두 없을 때만 '실명 미등록' 안내.
  const subtitle = person.email || (person.realName ? "" : "실명 미등록");
  return (
    <div className={`student-row ${person.id === selectedId ? "active" : ""}`}>
      <button type="button" className="student-row-main" onClick={onSelect}>
        <span className="avatar avatar-sm">{person.emoji}</span>
        <span className="student-main">
          <strong>{person.realName || person.name}</strong>
          {subtitle && <small>{subtitle}</small>}
        </span>
        <span className="student-count">{person.asked + person.answered}</span>
      </button>
      <button
        type="button"
        className="student-more-btn"
        onClick={onEdit}
        title="프로필 편집"
        aria-label={`${person.name} 프로필 편집`}
      >
        ···
      </button>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <AuthGate>
      <AdminDashboardPageInner />
    </AuthGate>
  );
}

function AdminDashboardPageInner() {
  const router = useRouter();
  const user = useCurrentUser();
  const [questions, setQuestions] = useState([]);
  const [keywordDocs, setKeywordDocs] = useState([]);
  const [answersByQuestion, setAnswersByQuestion] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  // 대시보드에 들어오면 '인사이트 미완료'는 접힌 상태로 시작합니다 —
  // 목록이 길면 화면 위쪽을 통째로 차지해 본 화면이 밀려 내려갑니다.
  const [pendingOpen, setPendingOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [confirmWithdrawStudent, setConfirmWithdrawStudent] = useState(null);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState("");
  const [activeStatKey, setActiveStatKey] = useState(null); // 통계 카드 드릴다운
  const [selectedKwl, setSelectedKwl] = useState([]); // 선택 학생 KWL 기록
  const [selectedNotes, setSelectedNotes] = useState([]); // 선택 학생 멋진 순간(누가기록)
  const [selectedFruits, setSelectedFruits] = useState(0); // 선택 학생 받은 과일 총합
  const [allRewards, setAllRewards] = useState([]); // 전체 반 과일 보상(학급 통계용)
  const [view, setView] = useState("students"); // 'students' | 'classes' | 'overview'
  const [selectedClassId, setSelectedClassId] = useState(null); // null = 전체 학급
  // 학급별 분석에서 고른 반 — 종합 분석의 selectedClassId와 따로 둡니다.
  // (한쪽에서 반을 바꿔도 다른 쪽 화면이 같이 흔들리지 않도록)
  const [analysisClassId, setAnalysisClassId] = useState(null);
  const [classMemberIds, setClassMemberIds] = useState(null); // 그 반 소속 uid Set
  // 학생 목록 검색어 — 정렬과 마찬가지로 양쪽 목록에 함께 적용됩니다.
  const [studentQuery, setStudentQuery] = useState("");

  // 학생 목록 정렬 — 'studentId'(기본) | 'name' | null(활동량순).
  // 학생별 분석·학급별 분석 양쪽의 학생 목록에 공통으로 적용됩니다.
  //
  // 기본을 학번순으로 둡니다. 예전 기본은 활동량순이었는데, 그러면 학생을
  // 찾을 때마다 순서가 달라져 눈으로 훑을 수가 없었습니다(질문 하나에도
  // 자리가 바뀝니다). 반 명부와 같은 순서여야 '몇 번 아무개'를 바로 짚습니다.
  // 활동량순은 학번순 버튼을 한 번 더 눌러 끄면 나옵니다.
  const [studentSortKey, setStudentSortKey] = useState("studentId");
  const [classes, setClasses] = useState([]);
  const [studyBoards, setStudyBoards] = useState([]);
  const [cardsByBoard, setCardsByBoard] = useState({});
  const [allKwl, setAllKwl] = useState([]);
  const [directory, setDirectory] = useState([]); // users 디렉터리(실명·이메일)

  // 관리자 대시보드는 교사·관리자 전용 — 학생 보기로 바뀌면 학습 리포트로 이동
  const isStudent = user ? !isTeacher(user) : false;
  const canView = user ? isTeacher(user) : false; // 교사 또는 관리자
  const superAdmin = user ? isAdmin(user) : false; // 최고 관리자 (모든 반 접근)
  useEffect(() => {
    if (isStudent) router.replace("/report");
  }, [isStudent, router]);

  // 관리자 전용 구독(디렉터리·KWL 등)은 역할이 확인된 뒤에만 실행합니다.
  // 학생이 /admin에 직접 접근해도 permission-denied 오류가 나지 않도록 게이트.
  useEffect(() => {
    if (!canView) return;
    const unsubQ = subscribeQuestions(setQuestions);
    const unsubK = subscribeKeywords(setKeywordDocs);
    const unsubC = subscribeClasses(setClasses);
    const unsubB = subscribeStudyBoards(setStudyBoards);
    const unsubDir = subscribeUserDirectory(setDirectory);
    return () => {
      unsubQ();
      unsubK();
      unsubC();
      unsubB();
      unsubDir();
    };
  }, [canView]);

  // 이 교사가 관리하는 반 — 일반 교사는 본인 개설 반만, 최고 관리자는 전체.
  const myClasses = useMemo(
    () =>
      superAdmin
        ? classes
        : classes.filter((c) => c.createdBy && c.createdBy === user?.uid),
    [classes, superAdmin, user?.uid]
  );
  const myClassIdKey = useMemo(
    () => myClasses.map((c) => c.id).sort().join(","),
    [myClasses]
  );

  // 학급별 분석의 반 버튼 순서 — PINNED_CLASS_NAMES(파일 위쪽)를 첫 줄에 고정,
  // 나머지는 이름 오름차순.
  const orderedClasses = useMemo(() => {
    const norm = (s) => (s ?? "").trim().toLowerCase();
    const rank = new Map(PINNED_CLASS_NAMES.map((n, i) => [norm(n), i]));
    const pinned = [];
    const rest = [];
    myClasses.forEach((c) => {
      const at = rank.get(norm(c.name));
      if (at === undefined) rest.push(c);
      else pinned[at] = c;
    });
    rest.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "ko", { numeric: true }));
    return [...pinned.filter(Boolean), ...rest];
  }, [myClasses]);

  // 학급별 분석: 고른 반의 소속 학생(memberships) 구독.
  // 공부방·KWL 참여 기록이 아니라 실제 소속을 봐야, 아직 활동이 없는
  // 학생도 그 반 명단에 함께 나옵니다.
  useEffect(() => {
    if (!analysisClassId) {
      setClassMemberIds(null);
      return;
    }
    return subscribeClassMembers(analysisClassId, (uids) =>
      setClassMemberIds(new Set(uids))
    );
  }, [analysisClassId]);
  // 소유 반의 보드만 (공부방 통계·카드 구독 대상)
  const myBoards = useMemo(() => {
    if (superAdmin) return studyBoards;
    const ids = new Set(myClasses.map((c) => c.id));
    return studyBoards.filter((b) => ids.has(b.classId));
  }, [studyBoards, myClasses, superAdmin]);

  // 소유 반의 과일·KWL 구독 — 규칙상 교사는 전체 나열 불가라 반별로 나눠 구독.
  // 최고 관리자는 전체를 한 번에 구독(broad).
  useEffect(() => {
    if (!canView) { setAllRewards([]); setAllKwl([]); return; }
    if (superAdmin) {
      const unsubR = subscribeAllRewards(setAllRewards);
      const unsubKwl = subscribeKwlAll(setAllKwl);
      return () => { unsubR(); unsubKwl(); };
    }
    const ids = myClassIdKey ? myClassIdKey.split(",") : [];
    const unsubR = subscribeRewardsForClasses(ids, setAllRewards);
    const unsubKwl = subscribeKwlForClasses(ids, setAllKwl);
    return () => { unsubR(); unsubKwl(); };
  }, [canView, superAdmin, myClassIdKey]);

  // 공부방 보드별 카드 구독 — 소유 반 보드만 (보드 id 집합이 바뀔 때 재연결)
  const boardIdsKey = useMemo(
    () => [...new Set(myBoards.map((b) => b.id))].sort().join(","),
    [myBoards]
  );
  useEffect(() => {
    if (!boardIdsKey) {
      setCardsByBoard({});
      return;
    }
    const ids = boardIdsKey.split(",");
    const unsubs = ids.map((id) =>
      subscribeStudyCards(id, (cards) =>
        setCardsByBoard((prev) => ({ ...prev, [id]: cards }))
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [boardIdsKey]);

  // 답변 구독은 "질문 id 집합"이 바뀔 때만 다시 연결합니다.
  // (questions 배열은 좋아요/해결 등으로 매번 새 참조가 되므로 그대로
  //  의존성에 쓰면 모든 답변 리스너가 매 업데이트마다 재구독되어 느려집니다.)
  const questionIdsKey = useMemo(
    () => [...new Set(questions.map((q) => q.id))].sort().join(","),
    [questions]
  );
  useEffect(() => {
    if (!questionIdsKey) {
      setAnswersByQuestion({});
      return;
    }
    const ids = questionIdsKey.split(",");
    const unsubs = ids.map((id) =>
      subscribeAnswers(id, (answers) => {
        setAnswersByQuestion((prev) => ({ ...prev, [id]: answers }));
      })
    );
    return () => unsubs.forEach((unsubscribe) => unsubscribe());
  }, [questionIdsKey]);

  const keywordNames = useMemo(
    () => keywordDocs.map((keyword) => keyword.name),
    [keywordDocs]
  );

  const answerEvents = useMemo(
    () =>
      questions.flatMap((question) =>
        (answersByQuestion[question.id] ?? []).map((answer) => ({
          question,
          answer,
        }))
      ),
    [answersByQuestion, questions]
  );

  // 최고 관리자 여부 (선생님 목록 표시용)
  const isStrictAdmin = superAdmin;

  // 활동(질문·답변) 기반 전체 행 — 학생/선생님 분리에 함께 사용
  const allRows = useMemo(
    () => buildStudentRows(questions, answerEvents),
    [questions, answerEvents]
  );
  const allRowMap = useMemo(
    () => new Map(allRows.map((r) => [r.id, r])),
    [allRows]
  );

  // 학생 목록 — 가입한 학생 전원(디렉터리 기준)을 표시합니다.
  // 글을 남기지 않아 활동 행이 없어도 목록에 나타나고, 활동수는 있으면 합산.
  // 교사·관리자는 제외(학생만 관리 대상).
  const students = useMemo(
    () =>
      directory
        .filter((u) => u.role !== "teacher" && u.role !== "admin")
        .map((u) => {
          const row = allRowMap.get(u.uid);
          return {
            id: u.uid,
            name: u.displayName || "익명",
            emoji: u.emoji || "🙂",
            realName: u.realName || "",
            studentId: u.studentId || "",
            email: u.email || "",
            role: u.role || "student",
            asked: row?.asked ?? 0,
            answered: row?.answered ?? 0,
            meTooReceived: row?.meTooReceived ?? 0,
            lastActiveAt: row?.lastActiveAt ?? null,
          };
        })
        .sort((a, b) => {
          const act = b.asked + b.answered - (a.asked + a.answered);
          return act || (a.realName || a.name).localeCompare(b.realName || b.name, "ko");
        }),
    [directory, allRowMap]
  );

  // 학생 탈퇴 신청 대기 — 학생이 프로필 메뉴에서 신청한 건 (아무 선생님이나 처리 가능)
  const pendingStudentWithdrawals = useMemo(
    () =>
      directory.filter(
        (u) => u.role !== "teacher" && u.role !== "admin" && u.withdrawRequested
      ),
    [directory]
  );

  async function handleRejectStudentWithdraw(u) {
    if (withdrawBusy) return;
    setWithdrawBusy(true);
    try {
      await dismissWithdrawalRequest(u.uid);
    } finally {
      setWithdrawBusy(false);
    }
  }

  async function handleConfirmStudentWithdraw() {
    if (!confirmWithdrawStudent || withdrawBusy) return;
    setWithdrawBusy(true);
    try {
      await deleteStudent(confirmWithdrawStudent.uid);
      setConfirmWithdrawStudent(null);
    } catch (e) {
      // 조용히 넘기지 않습니다 — 권한이 없거나 일부만 지워진 경우를
      // 교사가 알아야 다시 시도하거나 관리자에게 넘길 수 있습니다.
      setWithdrawError(
        e?.partial
          ? e.message
          : e?.code === "functions/permission-denied"
          ? "담당하는 반의 학생만 탈퇴 처리할 수 있어요. 관리자에게 요청해 주세요."
          : `탈퇴 처리에 실패했어요: ${e?.message ?? "알 수 없는 오류"}`
      );
    } finally {
      setWithdrawBusy(false);
    }
  }

  // 선생님 목록 — 디렉터리의 teacher 전원(활동 없어도 표시), 활동수는 있으면 합산.
  const teachers = useMemo(
    () =>
      directory
        .filter((u) => u.role === "teacher")
        .map((u) => {
          const row = allRowMap.get(u.uid);
          return {
            id: u.uid,
            name: "선생님", // 교사는 닉네임 대신 항상 '선생님'
            emoji: "🧑‍🏫",
            realName: u.realName || "",
            email: u.email || "",
            role: "teacher",
            asked: row?.asked ?? 0,
            answered: row?.answered ?? 0,
            meTooReceived: row?.meTooReceived ?? 0,
            lastActiveAt: row?.lastActiveAt ?? null,
          };
        })
        .sort((a, b) => (a.realName || a.name).localeCompare(b.realName || b.name, "ko")),
    [directory, allRowMap]
  );

  // 선택 대상 조회는 학생+선생님을 합쳐서 (선생님도 클릭해 활동 분석 가능)
  const people = useMemo(() => [...students, ...teachers], [students, teachers]);

  // 학급별 분석에서 왼쪽에 보여 줄 학생 — 고른 반의 소속만.
  // (구독이 아직 안 끝났으면 null이라 빈 목록으로 보여 줍니다)
  const classStudents = useMemo(() => {
    if (!analysisClassId) return [];
    if (!classMemberIds) return [];
    return students.filter((s) => classMemberIds.has(s.id));
  }, [students, classMemberIds, analysisClassId]);

  const analysisClassName =
    myClasses.find((c) => c.id === analysisClassId)?.name ?? "";

  // 정렬한 뒤에 거릅니다 — 거르고 정렬해도 결과는 같지만, 이 순서라야
  // 검색어를 지웠을 때 목록이 원래 순서 그대로 돌아옵니다.
  const sortedStudents = useMemo(
    () =>
      sortStudentList(students, studentSortKey).filter((s) =>
        matchesStudentQuery(s, studentQuery)
      ),
    [students, studentSortKey, studentQuery]
  );
  const sortedClassStudents = useMemo(
    () =>
      sortStudentList(classStudents, studentSortKey).filter((s) =>
        matchesStudentQuery(s, studentQuery)
      ),
    [classStudents, studentSortKey, studentQuery]
  );

  const allPendingReflections = useMemo(
    () => questions.filter(
      (q) => q.reflectionPending && q.authorId && !q.authorId.startsWith("teacher_")
    ),
    [questions]
  );

  // 학급 전체 통계 — 선택한 반(selectedClassId)의 참여 학생 집합.
  // 질문은 반 구분이 없으므로, "그 반의 공부방/KWL에 참여한 학생"을 반의
  // 명부로 보고 그들의 (전역) 질문·답변을 집계합니다. null = 전체 학급.
  const classParticipantIds = useMemo(() => {
    if (!selectedClassId) return null;
    const ids = new Set();
    myBoards
      .filter((b) => b.classId === selectedClassId && b.type !== "notice")
      .forEach((b) =>
        // 교사 안내 카드는 참여자가 아닙니다. "teacher_" 접두만 보면 데모
        // 모드에서만 걸러지고 실서비스에서는 교사가 학생 명부에 섞입니다.
        (cardsByBoard[b.id] ?? []).forEach((c) => {
          if (c.authorId && !isTeacherAuthoredCard(c)) ids.add(c.authorId);
        })
      );
    allKwl
      .filter((e) => e.classId === selectedClassId)
      .forEach((e) => {
        if (e.userId && !String(e.userId).startsWith("teacher_")) ids.add(e.userId);
      });
    return ids;
  }, [selectedClassId, myBoards, cardsByBoard, allKwl]);

  // 손들기 이력 — '손들기 흐름'과 '참여의 폭' 두 칸이 나눠 씁니다.
  // 컴포넌트마다 구독하면 같은 컬렉션을 두 번 읽게 되어 여기서 한 번만 받습니다.
  const [signalEvents, setSignalEvents] = useState([]);
  const [signalsLoaded, setSignalsLoaded] = useState(false);
  useEffect(() => {
    setSignalEvents([]);
    setSignalsLoaded(false);
    if (!selectedClassId) return;
    return subscribeClassSignalEvents(selectedClassId, (list) => {
      setSignalEvents(list);
      setSignalsLoaded(true);
    });
  }, [selectedClassId]);

  // 참여의 폭이 쓰는 이 반의 학생 카드·성찰 — 이미 받아 둔 것에서 골라냅니다.
  const classCards = useMemo(() => {
    if (!selectedClassId) return [];
    return myBoards
      .filter((b) => b.classId === selectedClassId && b.type !== "notice")
      .flatMap((b) => cardsByBoard[b.id] ?? [])
      .filter((c) => c.authorId && !isTeacherAuthoredCard(c));
  }, [selectedClassId, myBoards, cardsByBoard]);
  const classKwl = useMemo(
    () => (selectedClassId ? allKwl.filter((e) => e.classId === selectedClassId) : []),
    [selectedClassId, allKwl]
  );

  const overviewStudents = classParticipantIds
    ? students.filter((s) => classParticipantIds.has(s.id))
    : students;
  const overviewQuestions = classParticipantIds
    ? questions.filter((q) => classParticipantIds.has(q.authorId))
    : questions;
  const overviewAnswerEvents = classParticipantIds
    ? answerEvents.filter((e) => classParticipantIds.has(e.answer.authorId))
    : answerEvents;

  // 고른 반의 과일 총계 — '쏠림' 칸이 지금 보유량을 세는 데 씁니다.
  // allRewards는 이미 구독해 둔 것이라 읽기가 늘지 않습니다.
  const classRewards = useMemo(
    () => (selectedClassId ? allRewards.filter((r) => r.classId === selectedClassId) : []),
    [allRewards, selectedClassId]
  );

  // 멋진 순간(과일) — 선택 반 합계 + (전체 학급일 때) 반별 비교
  const overviewFruitTotal = useMemo(() => {
    const rel = selectedClassId
      ? allRewards.filter((r) => r.classId === selectedClassId)
      : allRewards;
    return rel.reduce((s, r) => s + (r.count ?? 0), 0);
  }, [allRewards, selectedClassId]);

  const classFruitStats = useMemo(() => {
    if (selectedClassId) return null; // 특정 반이면 비교 불필요
    const byClass = new Map();
    allRewards.forEach((r) =>
      byClass.set(r.classId, (byClass.get(r.classId) ?? 0) + (r.count ?? 0))
    );
    return myClasses
      .map((c) => ({ classId: c.id, name: c.name, total: byClass.get(c.id) ?? 0 }))
      .sort((a, b) => b.total - a.total);
  }, [allRewards, selectedClassId, myClasses]);

  useEffect(() => {
    if (!selectedId && students.length > 0) {
      setSelectedId(students[0].id);
    } else if (selectedId && !people.some((p) => p.id === selectedId)) {
      setSelectedId(students[0]?.id ?? null);
    }
  }, [selectedId, students, people]);

  // 학급별 분석에 들어오면 반이 하나는 골라져 있게 합니다(첫 번째 반).
  useEffect(() => {
    if (view !== "classes") return;
    if (analysisClassId && myClasses.some((c) => c.id === analysisClassId)) return;
    setAnalysisClassId(orderedClasses[0]?.id ?? null);
  }, [view, analysisClassId, myClasses, orderedClasses]);

  // 반을 바꾸면 그 반 학생 중 첫 번째를 자동으로 선택합니다 — 오른쪽이
  // 다른 반 학생의 분석을 그대로 붙들고 있지 않도록.
  useEffect(() => {
    if (view !== "classes" || !classMemberIds) return;
    if (selectedId && classMemberIds.has(selectedId)) return;
    setSelectedId(classStudents[0]?.id ?? null);
    setActiveStatKey(null);
  }, [view, classMemberIds, classStudents, selectedId]);

  // 선택한 학생의 KWL 기록 구독 (반 무관)
  useEffect(() => {
    if (!selectedId) {
      setSelectedKwl([]);
      return;
    }
    return subscribeUserKwl(selectedId, setSelectedKwl);
  }, [selectedId]);

  // 선택한 학생의 멋진 순간(누가기록) 구독 — 대시보드에서는 읽기 전용
  useEffect(() => {
    if (!selectedId) {
      setSelectedNotes([]);
      return;
    }
    return subscribeStudentNotes(selectedId, setSelectedNotes);
  }, [selectedId]);

  // 선택한 학생이 받은 과일 총합 구독 (여러 반 합산)
  useEffect(() => {
    if (!selectedId) {
      setSelectedFruits(0);
      return;
    }
    return subscribeStudentRewardTotal(selectedId, setSelectedFruits);
  }, [selectedId]);

  const selected = people.find((p) => p.id === selectedId) ?? null;
  const selectedQuestions = questions.filter((question) => question.authorId === selected?.id);
  const selectedAnswers = answerEvents.filter((event) => event.answer.authorId === selected?.id);
  const resolvedQuestions = selectedQuestions.filter((question) => question.resolved).length;
  const totalMeToo = selectedQuestions.reduce(
    (sum, question) => sum + getMeTooCount(question),
    0
  );
  const keywordStats = buildKeywordStats(selected, questions, answerEvents, keywordNames);
  const events = recentEvents(selected, questions, answerEvents);
  const maxKeyword = Math.max(1, ...keywordStats.map((item) => item.count));
  const totalActivity = selectedQuestions.length + selectedAnswers.length;
  const askRatio = totalActivity === 0 ? 0 : Math.round((selectedQuestions.length / totalActivity) * 100);
  const answerRatio = 100 - askRatio;

  const withReflection = selectedQuestions.filter((q) => q.reflection).length;
  const reflectionRate = selectedQuestions.length === 0 ? 0 : Math.round((withReflection / selectedQuestions.length) * 100);
  const resolveRate = selectedQuestions.length === 0 ? 0 : Math.round((resolvedQuestions / selectedQuestions.length) * 100);
  const statDetailItems = buildStatDetailItems(activeStatKey, selectedQuestions, selectedAnswers);

  const maxAsked = Math.max(1, ...students.map((s) => s.asked));
  const maxAnswered = Math.max(1, ...students.map((s) => s.answered));
  const maxMeToo = Math.max(1, ...students.map((s) => s.meTooReceived));
  const overviewValues = selected ? [
    Math.min(selectedQuestions.length / maxAsked, 1),
    Math.min(selectedAnswers.length / maxAnswered, 1),
    resolveRate / 100,
    reflectionRate / 100,
    Math.min(totalMeToo / maxMeToo, 1),
  ] : null;

  // 학생 보기로 전환된 경우 대시보드를 그리지 않고 이동 대기 화면을 보여줍니다
  if (isStudent) {
    return (
      <div className="admin-shell">
        <TopNav active="admin" />
        <p className="empty-note">학습 리포트로 이동 중…</p>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      {!isFirebaseConfigured && (
        <div className="demo-banner">
          ⚠️ 데모 모드 — Firebase 설정 전이라 데이터가 브라우저에만 임시
          저장됩니다 (새로고침 시 초기화). <code>lib/firebase.js</code>에
          설정값을 입력하면 Firestore에 저장됩니다.
        </div>
      )}

      <TopNav active="admin" />
      <DashboardTabs active="learning" teacher />

      {allPendingReflections.length > 0 && (
        <div className="pending-section pending-global">
          <button
            type="button"
            className={`reflection-toggle ${pendingOpen ? "open" : ""}`}
            onClick={() => setPendingOpen((v) => !v)}
          >
            <h2>📝 인사이트 미완료</h2>
            <span className="reflection-count">{allPendingReflections.length}건</span>
            <span className="reflection-chevron" aria-hidden="true">▾</span>
          </button>
          {pendingOpen && (
            <div className="stat-detail-list">
              {allPendingReflections.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className="stat-detail-item"
                  onClick={() => router.push(`/board?open=${q.id}`)}
                >
                  <span className="student-mini">{q.authorEmoji || "🙂"} {q.authorName || "익명"} · #{q.keyword}</span>
                  <span className="stat-detail-title">{q.title}</span>
                  <span />
                  <time>{formatTime(q.createdAt)}</time>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="admin-layout">
        <aside className="student-panel">
          {view === "overview" ? (
            <>
              <div className="admin-panel-head">
                <h2>학급 목록</h2>
                <span>{myClasses.length}개 반</span>
              </div>
              <div className="student-list">
                <button
                  type="button"
                  className={`class-row ${selectedClassId === null ? "active" : ""}`}
                  onClick={() => setSelectedClassId(null)}
                >
                  <span className="class-row-icon"><IconSchool size={20} /></span>
                  <span className="student-main"><strong>전체 학급</strong></span>
                </button>
                {myClasses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`class-row ${selectedClassId === c.id ? "active" : ""}`}
                    onClick={() => setSelectedClassId(c.id)}
                  >
                    <span className="class-row-icon"><IconBlackboard size={20} /></span>
                    <span className="student-main"><strong>{c.name}</strong></span>
                  </button>
                ))}
              </div>
            </>
          ) : view === "classes" ? (
            <>
              {/* 반 고르기 — 3열 버튼 그리드(첫 줄 고정 3개 + 나머지 오름차순) */}
              <div className="admin-panel-head">
                <h2>학급 선택</h2>
                <span>{orderedClasses.length}개 반</span>
              </div>
              {orderedClasses.length === 0 ? (
                <EmptyPanel>담당하는 반이 없습니다.</EmptyPanel>
              ) : (
                <div className="class-pick-grid">
                  {orderedClasses.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`class-pick-btn ${analysisClassId === c.id ? "active" : ""}`}
                      onClick={() => setAnalysisClassId(c.id)}
                      title={c.name}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}

              <div className="admin-panel-head admin-panel-head--sub">
                <h2>학생 목록</h2>
                <span>{classStudents.length}명</span>
              </div>
              {classStudents.length > 0 && (
                <>
                  <StudentSortToggle sortKey={studentSortKey} onChange={setStudentSortKey} />
                  <StudentSearchBox
                    value={studentQuery}
                    onChange={setStudentQuery}
                    matched={sortedClassStudents.length}
                    total={classStudents.length}
                  />
                </>
              )}
              {!analysisClassId ? (
                <EmptyPanel>반을 선택해 주세요.</EmptyPanel>
              ) : classStudents.length === 0 ? (
                <EmptyPanel>이 반에 소속된 학생이 없습니다.</EmptyPanel>
              ) : sortedClassStudents.length === 0 ? (
                <EmptyPanel>‘{studentQuery.trim()}’와 맞는 학생이 없습니다.</EmptyPanel>
              ) : (
                <div className="student-list">
                  {sortedClassStudents.map((student) => (
                    <PersonRow
                      key={student.id}
                      person={student}
                      selectedId={selectedId}
                      onSelect={() => {
                        setSelectedId(student.id);
                        setActiveStatKey(null);
                      }}
                      onEdit={() => setEditingStudent(student)}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
          <>
          {pendingStudentWithdrawals.length > 0 && (
            <div className="role-pending">
              <p className="role-pending-title">
                🚪 학생 탈퇴 신청 대기 ({pendingStudentWithdrawals.length})
              </p>
              <ul className="role-pending-list">
                {pendingStudentWithdrawals.map((u) => (
                  <li key={u.uid} className="role-pending-item">
                    <span className="role-pending-user">
                      {u.emoji ?? "🙂"} <strong>{u.realName || u.displayName || u.uid}</strong>
                      {u.email && <small>{u.email}</small>}
                    </span>
                    <span className="role-pending-actions">
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => handleRejectStudentWithdraw(u)}
                        disabled={withdrawBusy}
                      >
                        거절
                      </button>
                      <button
                        type="button"
                        className="btn-ghost role-danger-btn"
                        onClick={() => setConfirmWithdrawStudent(u)}
                        disabled={withdrawBusy}
                      >
                        탈퇴 처리
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="admin-panel-head">
            <h2>학생 목록</h2>
            <span>{students.length}명</span>
          </div>
          {students.length > 0 && (
            <>
              <StudentSortToggle sortKey={studentSortKey} onChange={setStudentSortKey} />
              <StudentSearchBox
                value={studentQuery}
                onChange={setStudentQuery}
                matched={sortedStudents.length}
                total={students.length}
              />
            </>
          )}

          {students.length === 0 ? (
            <EmptyPanel>활동 데이터가 없습니다.</EmptyPanel>
          ) : sortedStudents.length === 0 ? (
            <EmptyPanel>‘{studentQuery.trim()}’와 맞는 학생이 없습니다.</EmptyPanel>
          ) : (
            <div className="student-list">
              {sortedStudents.map((student) => (
                <PersonRow
                  key={student.id}
                  person={student}
                  selectedId={selectedId}
                  onSelect={() => {
                    setSelectedId(student.id);
                    setActiveStatKey(null);
                  }}
                  onEdit={() => setEditingStudent(student)}
                />
              ))}
            </div>
          )}

          {/* 선생님 목록 — 최고 관리자만 (학생 목록 아래) */}
          {isStrictAdmin && teachers.length > 0 && (
            <>
              <div className="admin-panel-head admin-panel-head--sub">
                <h2>선생님 목록</h2>
                <span>{teachers.length}명</span>
              </div>
              <div className="student-list">
                {teachers.map((t) => (
                  <PersonRow
                    key={t.id}
                    person={t}
                    selectedId={selectedId}
                    onSelect={() => {
                      setSelectedId(t.id);
                      setActiveStatKey(null);
                    }}
                    onEdit={() => setEditingStudent(t)}
                    teacher
                  />
                ))}
              </div>
            </>
          )}
          </>
          )}
        </aside>

        <main className="admin-main">
          {people.length > 0 && (
            <div className="admin-view-tabs">
              <button
                type="button"
                className={`admin-view-tab ${view === "students" ? "active" : ""}`}
                onClick={() => setView("students")}
              >
                학생별 분석
              </button>
              <button
                type="button"
                className={`admin-view-tab ${view === "classes" ? "active" : ""}`}
                onClick={() => setView("classes")}
              >
                학급별 분석
              </button>
              <button
                type="button"
                className={`admin-view-tab ${view === "overview" ? "active" : ""}`}
                onClick={() => setView("overview")}
              >
                종합 분석
              </button>
            </div>
          )}
          {view === "overview" ? (
            <>
              <ClassOverview
                questions={overviewQuestions}
                answerEvents={overviewAnswerEvents}
                students={overviewStudents}
                fruitTotal={overviewFruitTotal}
                classFruitStats={classFruitStats}
                onOpenQuestion={(id) => router.push(`/board?open=${id}`)}
              />
              <StudyRoomStats
                classes={myClasses}
                boards={myBoards}
                cardsByBoard={cardsByBoard}
                kwl={allKwl}
                classId={selectedClassId}
              />
              {/* 과일 흐름도 반 단위 — 이력이 반마다 따로 있는 하위
                  컬렉션이고, 규칙상 담당 교사만 나열할 수 있습니다 */}
              {selectedClassId && (
                <ClassRewardTrend
                  classId={selectedClassId}
                  roster={overviewStudents}
                  rewards={classRewards}
                />
              )}
              {/* 손들기도 같은 이유로 반 단위입니다. 과일 흐름 바로 아래에
                  두어 '내가 준 것'과 '학생이 물은 것'을 나란히 읽습니다. */}
              {selectedClassId && (
                <ClassSignalTrend
                  classId={selectedClassId}
                  roster={overviewStudents}
                  events={signalEvents}
                  loaded={signalsLoaded}
                />
              )}
              {/* 배움의 끝자리 — KWLS의 L·S만. classKwl은 이미 받아 둔
                  배열이라 읽기가 늘지 않습니다. 손들기 흐름 아래에 두어
                  '학생이 물은 것' 다음에 '학생이 알게 된 것'을 읽습니다. */}
              {selectedClassId && (
                <KwlOutcome kwl={classKwl} roster={overviewStudents} loaded />
              )}
              {/* 참여의 폭 — 다섯 갈래를 모으는 칸이라 이미 받아 둔 자료를
                  전부 끌어다 씁니다(새 구독은 손들기 하나뿐). */}
              {selectedClassId && (
                <ParticipationBreadth
                  roster={overviewStudents}
                  questions={overviewQuestions}
                  answerEvents={overviewAnswerEvents}
                  cards={classCards}
                  kwl={classKwl}
                  signalEvents={signalEvents}
                  loaded={signalsLoaded}
                />
              )}
              {/* 책방도 반 단위 — 게다가 활동 하나씩만 집계할 수 있습니다
                  (words·entries에 collectionGroup 규칙이 없음) */}
              {selectedClassId && <BookActivityStats classId={selectedClassId} />}
              {/* KWLS 종합 격자 — 세로 학생, 가로 'KWLS를 쓴 날'. 칸을 누르면
                  그 학생·그 날짜의 K·W·L·S가 크게 열립니다. classKwl은 위
                  패널들이 이미 쓰는 배열이라 읽기가 늘지 않습니다. */}
              {selectedClassId && (
                <KwlClassGrid
                  classId={selectedClassId}
                  kwl={classKwl}
                  roster={overviewStudents}
                />
              )}
            </>
          ) : selected ? (
            <>
              <section className="admin-hero">
                <div>
                  <div className="admin-student-title">
                    <span className="avatar">{selected.emoji}</span>
                    <div>
                      <h1>
                        {selected.realName || selected.name}
                        {/* 학급별 분석에서는 지금 어느 반을 보고 있는지 함께 */}
                        {view === "classes" && analysisClassName && (
                          <span className="admin-hero-class">{analysisClassName}</span>
                        )}
                      </h1>
                      <p>
                        {!selected.realName && "실명 미등록 · "}
                        {selected.email && `${selected.email} · `}
                        최근 활동 {formatTime(selected.lastActiveAt)}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="admin-health">
                  <span>질문 비율</span>
                  <strong>{askRatio}%</strong>
                </div>
              </section>

              <ActivityHeatmap
                questions={selectedQuestions}
                answerEvents={selectedAnswers}
                /* 이 화면은 고른 학생의 KWLS까지 이미 받아 둡니다.
                   수업 노트는 여기서 안 받으므로 넘기지 않습니다 —
                   그만큼 잔디가 옅게 나오는데, 없는 것을 있는 척하는
                   것보다 낫습니다(학생 리포트에는 함께 들어갑니다). */
                kwl={selectedKwl}
                overviewValues={overviewValues}
              />

              <section className="admin-charts">
                <div className="admin-chart-panel">
                  <div className="admin-panel-head">
                    <h2>키워드 분포</h2>
                    <span>{keywordStats.length}개 과목</span>
                  </div>
                  {keywordStats.length === 0 ? (
                    <EmptyPanel>키워드 활동이 없습니다.</EmptyPanel>
                  ) : (
                    <div className="keyword-bars">
                      {keywordStats.map((item) => (
                        <div className="bar-row" key={item.keyword}>
                          <span>{item.keyword}</span>
                          <div className="bar-track">
                            <div
                              className="bar-fill"
                              style={{ width: `${(item.count / maxKeyword) * 100}%` }}
                            />
                          </div>
                          <strong>{item.count}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="admin-chart-panel compact">
                  <div className="admin-panel-head">
                    <h2>참여 균형</h2>
                    <span>{answerRatio}% 답변</span>
                  </div>
                  <div
                    className="donut"
                    style={{
                      background: `conic-gradient(var(--primary) 0 ${askRatio}%, #5c9e68 ${askRatio}% 100%)`,
                    }}
                  >
                    <span>{totalActivity}</span>
                  </div>
                  <div className="chart-legend centered">
                    <span><i className="legend-ask" />질문 {selectedQuestions.length}</span>
                    <span><i className="legend-answer" />답변 {selectedAnswers.length}</span>
                  </div>
                </div>

                <div className="admin-chart-panel compact">
                  <div className="admin-panel-head">
                    <h2>인사이트 완성률</h2>
                    <span>{reflectionRate}% 완성</span>
                  </div>
                  {selectedQuestions.length === 0 ? (
                    <EmptyPanel>질문 없음</EmptyPanel>
                  ) : (
                    <>
                      <div
                        className="donut"
                        style={{
                          background: `conic-gradient(#5c9e68 0 ${reflectionRate}%, #e8e5dd ${reflectionRate}% 100%)`,
                        }}
                      >
                        <span>{withReflection}</span>
                      </div>
                      <div className="chart-legend centered">
                        <span><i className="legend-answer" />작성 {withReflection}</span>
                        <span><i className="legend-neutral" />미작성 {selectedQuestions.length - withReflection}</span>
                      </div>
                    </>
                  )}
                </div>

                <div className="admin-chart-panel compact">
                  <div className="admin-panel-head">
                    <h2>질문 해결 현황</h2>
                    <span>{resolveRate}% 해결</span>
                  </div>
                  {selectedQuestions.length === 0 ? (
                    <EmptyPanel>질문 없음</EmptyPanel>
                  ) : (
                    <>
                      <div
                        className="donut"
                        style={{
                          background: `conic-gradient(#5c9e68 0 ${resolveRate}%, var(--primary) ${resolveRate}% 100%)`,
                        }}
                      >
                        <span>{resolvedQuestions}</span>
                      </div>
                      <div className="chart-legend centered">
                        <span><i className="legend-answer" />해결 {resolvedQuestions}</span>
                        <span><i className="legend-ask" />미해결 {selectedQuestions.length - resolvedQuestions}</span>
                      </div>
                    </>
                  )}
                </div>
              </section>

              {/* 탐색 존 — 카드를 눌러 상세를 여는 동적 영역 (아래 '최근 활동'은 고정) */}
              <div className={`stat-explorer${activeStatKey ? " is-open" : ""}`}>
                <p className="stat-explorer-hint">
                  🔎 카드를 눌러 자세히 보기
                  <span>선택한 항목의 상세가 바로 아래에 열립니다</span>
                </p>
                <section className="admin-stats-grid">
                  {[
                    { key: "ask", label: "올린 질문", value: selectedQuestions.length, tone: "ask" },
                    { key: "answer", label: "작성 답변", value: selectedAnswers.length, tone: "answer" },
                    { key: "resolved", label: "해결 질문", value: resolvedQuestions, tone: "done" },
                    { key: "moments", label: "멋진 순간", value: selectedNotes.length, tone: "moments" },
                    { key: "insight", label: "인사이트", value: withReflection, tone: "insight" },
                  ].map(({ key, label, value, tone }) => (
                    <StatCard
                      key={key}
                      label={label}
                      value={value}
                      tone={tone}
                      isActive={activeStatKey === key}
                      onClick={() => setActiveStatKey((k) => (k === key ? null : key))}
                    />
                  ))}
                </section>

                {activeStatKey && (
                  <section className="stat-detail">
                  <div className="stat-detail-head">
                    <h3>{STAT_LABELS[activeStatKey]}</h3>
                    <span className="stat-detail-count">
                      {activeStatKey === "moments"
                        ? selectedNotes.length
                        : statDetailItems.length}
                      건
                    </span>
                  </div>
                  {activeStatKey === "moments" ? (
                    // 멋진 순간 — 받은 과일(합계) + 누가기록(읽기 전용)
                    <div className="moments-detail">
                      <div className="moments-rewards">
                        <span className="moments-rewards-label">받은 과일</span>
                        {selectedFruits > 0 ? (
                          <>
                            {rewardStars(selectedFruits) > 0 && (
                              <span
                                className="moments-stars"
                                title={`⭐ ${rewardStars(selectedFruits)}개 = 과일 ${rewardStars(selectedFruits) * 20}개`}
                              >
                                {"⭐".repeat(rewardStars(selectedFruits))}
                              </span>
                            )}
                            <RewardFruits count={selectedFruits} className="reward-fruits moments-fruits" />
                            <span className="moments-rewards-total">총 {selectedFruits}개</span>
                          </>
                        ) : (
                          <span className="moments-rewards-empty">아직 받은 과일이 없어요.</span>
                        )}
                      </div>
                      <StudentNotesThread studentUid={selectedId} readOnly />
                    </div>
                  ) : statDetailItems.length === 0 ? (
                    <EmptyPanel>{STAT_EMPTY[activeStatKey]}</EmptyPanel>
                  ) : (
                    <div className="stat-detail-list">
                      {statDetailItems.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          className="stat-detail-item"
                          onClick={() => router.push(`/board?open=${item.questionId}`)}
                        >
                          <span className="keyword-chip"># {item.keyword}</span>
                          <span className="stat-detail-title">{item.title}</span>
                          {item.badge && (
                            <span className="stat-detail-badge">{item.badge}</span>
                          )}
                          <time>{formatTime(item.time)}</time>
                        </button>
                      ))}
                    </div>
                  )}
                  </section>
                )}
              </div>

              <div className="admin-bottom-row">
                <section className="admin-activity-panel">
                  <div className="admin-panel-head">
                    <h2>최근 활동</h2>
                    <span>{events.length}건</span>
                  </div>
                  {events.length === 0 ? (
                    <EmptyPanel>최근 활동이 없습니다.</EmptyPanel>
                  ) : (
                    <div className="activity-list">
                      {events.map((event) => (
                        <div className="activity-row" key={event.id}>
                          <span className={`activity-type ${event.type === "질문" ? "ask" : "answer"}`}>
                            {event.type}
                          </span>
                          <strong>{event.title}</strong>
                          <span>#{event.keyword}</span>
                          <time>{formatTime(event.createdAt)}</time>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <StudentKwlPanel entries={selectedKwl} />
              </div>
            </>
          ) : (
            <EmptyPanel>학생을 선택하면 활동 분석이 표시됩니다.</EmptyPanel>
          )}
        </main>
      </div>

      {editingStudent && (
        <StudentEditModal
          student={editingStudent}
          /* 반 편성을 고칠 수 있는 범위 = 내가 개설한 반. 규칙도 같은
             기준이라(ownsClassEditable) 화면에 없는 반은 애초에 못 씁니다. */
          classes={myClasses}
          onClose={() => setEditingStudent(null)}
        />
      )}

      {confirmWithdrawStudent && (
        <ConfirmModal
          title="학생 탈퇴 처리"
          preview={`${confirmWithdrawStudent.emoji ?? "🙂"} ${confirmWithdrawStudent.realName || confirmWithdrawStudent.displayName || confirmWithdrawStudent.uid}`}
          description={"이 학생의 모든 게시물·활동 데이터와 프로필이\n영구 삭제됩니다. 복구할 수 없습니다."}
          confirmLabel={withdrawBusy ? "처리 중…" : "탈퇴 처리"}
          danger
          onConfirm={handleConfirmStudentWithdraw}
          onClose={() => setConfirmWithdrawStudent(null)}
        />
      )}

      {/* 탈퇴 처리 실패·부분 실패 알림 — 조용히 넘기지 않습니다 */}
      {withdrawError && (
        <ConfirmModal
          icon="⚠️"
          title="탈퇴 처리 결과"
          description={withdrawError}
          confirmLabel="확인"
          cancelLabel="닫기"
          onConfirm={() => setWithdrawError("")}
          onClose={() => setWithdrawError("")}
        />
      )}

    </div>
  );
}
