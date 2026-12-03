// =============================================================
// 책 나눔 체험반 — 데모 모드(Firebase 미설정)에서만 쓰는 가상의 반과 학생 15명
// -------------------------------------------------------------
// 책이을(class-book-worksheets)의 체험반에서 책 나눔에 필요한 것만 옮겼습니다.
// 모두 지어낸 이름이고, 실제 데이터베이스에는 만들지 않습니다(계정 · 반 · 기록을 옮겨 오지 않음).
// 반과 소속을 데모 자료에 얹는 일은 lib/data/shared.js의 맨 아래가 합니다.
// =============================================================
export const DEMO_CLASS_ID = "bookbom_demo_class";
export const DEMO_CLASS_NAME = "책 나눔 체험반 (15명)";
export const DEMO_TEACHER_UID = "bookbom_demo_teacher";

const names = ["김민준", "이서연", "박지후", "최하린", "정도윤", "강지우", "윤서준", "한수아", "오시우", "임예린", "장하준", "신채원", "조유진", "배건우", "송다은"];
const emojis = ["🌱", "🌷", "🌿", "🌼", "🍀", "🌻", "🌳", "🪴", "🌸", "🌾", "🌺", "🍃", "🌹", "🌲", "💐"];
export const DEMO_STUDENTS = Object.freeze(names.map((name, index) => Object.freeze({
  uid: `bookbom_demo_student_${String(index + 1).padStart(2, "0")}`,
  role: "student", realName: name, displayName: name, name,
  studentId: String(30101 + index), emoji: emojis[index],
  classIds: Object.freeze([DEMO_CLASS_ID]),
})));

// 체험 서재의 책이 가리키는 독서 활동 번호(lib/demoReading.js) — 배움나눔 데모에는 그 활동이 없어 이름만 맞춥니다
export const DEMO_ACTIVITY_IDS = Object.freeze(Object.fromEntries([
  "consonant", "paratext", "raft", "kwls", "mindmap", "opinion", "hashtag", "qmark", "crossword", "brainwrite", "bingo",
].map((type) => [type, `bookbom_demo_${type}`])));

export function getDemoStudent(uid) {
  return DEMO_STUDENTS.find((student) => student.uid === uid) ?? null;
}

// 데모 자료(mock)에 얹을 반 문서 · 소속 — 책 나눔과 책 광장 · 교실 · 광장 대화 · 개인 아지트를 켜 둡니다
export function createDemoReadingClass(now = new Date()) {
  const createdAt = new Date(new Date(now).getTime() - 28 * 86400000);
  return {
    classDoc: {
      id: DEMO_CLASS_ID, name: DEMO_CLASS_NAME, createdBy: DEMO_TEACHER_UID, createdAt,
joinCode: "BOOK15", readingEnabled: true, archived: false,
      // 체험반은 책 광장 · 교실 · 광장 대화 · 개인 아지트도 켜 둡니다(실서비스의 반은 꺼짐에서 시작 — 책 나눔 설정)
      plazaEnabled: true, plazaTalkEnabled: true, classroomEnabled: true, hideoutEnabled: true,
    },
    memberships: DEMO_STUDENTS.map((student) => ({
      id: `${student.uid}_${DEMO_CLASS_ID}`, uid: student.uid, classId: DEMO_CLASS_ID, joinedAt: new Date(createdAt),
    })),
  };
}
