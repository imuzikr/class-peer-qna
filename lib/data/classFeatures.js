// =============================================================
// 반 문서의 책 나눔 설정 · 교실 신호 (책이을에서 옮겨 옴)
// -------------------------------------------------------------
// 관리자 설정 화면의 스위치(책 나눔 성장 기능 · 리더보드 · 펫 · 책 광장 …)와
// 교실의 '출석시작' · '모두 이동' 신호를 반 문서에 적습니다.
// 화면은 지금까지처럼 "@/lib/store"에서 가져갑니다.
//
// 규칙은 손대지 않았습니다 — 반 문서는 담당 교사 · 관리자만 고칩니다
// (firestore.rules의 classes update). 기준 문서는 docs/reading.md.
// =============================================================
import { deleteField, doc, getDoc, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { todayDateKey } from "../dates";
import { db, isFirebaseConfigured } from "../firebase";
import { replaceDoc } from "../mockDocs";
import { getCurrentUser, isAdmin, isTeacher } from "../user";
import { mock, mockListeners, notify, sortByClassOrder } from "./shared";
import { isReadingMapTheme } from "../readingMapCatalog";
import { CLASSROOM_MOVE_WAIT_S } from "../classroomMove";
import { isCareReadChars, isCareReadPages, normalizeCareRead, normalizeCareRests } from "../petCare";
import { petFeedTimesPatch } from "../readingPet";
import { isPerClassFeature, PLAZA_NAME_MODES, PLAZA_SCOPES, plazaNameChosen } from "../reading";
import { readingRequest } from "./reading";

function notifyClasses() {
  notify(mockListeners.classes, sortByClassOrder(mock.classes));
}

// 관리자 설정 화면의 스위치 — 참·거짓 칸 하나만 씁니다.
const CLASS_FEATURES = new Set(["bookActivitiesEnabled", "readingEnabled", "rankingEnabled", "readingTopEnabled", "characterEnabled", "bookSearchEnabled", "fruitBasketEnabled", "petEnabled", "petPreviewEnabled", "petFeedEnabled", "plazaEnabled", "plazaTalkEnabled", "classroomEnabled", "hideoutEnabled"]);

// 스위치 하나가 반 문서에 적는 것 — 그 쓰기로 펫 먹이가 켜지거나 꺼지면(책 나눔 · 학생 펫 · 펫 먹이가 모두 켜진 반 —
// lib/readingPet.js의 petFeedTimesPatch) **그 '때'를 함께** 적습니다: 처음 켬 petFeedFrom · 끔 petFeedOffAt · 다시 켬
// petFeedOnAt. 꺼 둔 동안의 날은 세지 않아 다시 켜면 끈 순간의 배부름에서 이어집니다(lib/petCare.js의 carePausesOf).
// 때는 **서버 시각**입니다 — 기기 시계가 틀린 PC에서 켜도 펫이 한꺼번에 떠나지 않게. 데모는 이 기기의 시각(ms).
const PET_FEED_STAMPS = Object.freeze({
  stamp: () => (isFirebaseConfigured ? serverTimestamp() : Date.now()),
  remove: () => (isFirebaseConfigured ? deleteField() : undefined),
});
function petFeedTimes(before, patch) {
  return petFeedTimesPatch(before, patch, PET_FEED_STAMPS);
}
function featureWrite(key, enabled, before = null) {
  const patch = { [key]: enabled };
  return { ...patch, ...petFeedTimes(before, patch) };
}

// 새 반은 책 나눔이 꺼진 채 만들어집니다 — 그 위에 선생님의 설정(다른 반과 같은 값)을 한 번에 씁니다.
// lib/data/classes.js의 addClass가 씁니다.
const NEW_CLASS_BASE = Object.freeze({ readingEnabled: false });
export function newClassFeaturePatch(features) {
  if (!features || typeof features !== "object") return null;
  const patch = {};
  for (const key of CLASS_FEATURES) if (typeof features[key] === "boolean") patch[key] = features[key];
  Object.assign(patch, petFeedTimes(NEW_CLASS_BASE, patch));
  if (isReadingMapTheme(features.readingMapTheme)) patch.readingMapTheme = features.readingMapTheme;
  // 책 광장의 이름 표시 · 함께 읽기 범위도 선생님의 모든 반에 한 값 — 새 반도 따릅니다(규칙: 값이 없던 반에 처음 적기)
  if (PLAZA_NAME_MODES.includes(features.plazaNameMode)) {
    patch.plazaNameMode = features.plazaNameMode;
    if (features.plazaNameMode === "anon" && features.plazaScope === "all") patch.plazaScope = "all";
  }
  const rests = normalizeCareRests(features.petRests);
  if (rests.length) patch.petRests = rests;
  if (isCareReadPages(features.petReadPages)) patch.petReadPages = features.petReadPages;
  if (isCareReadChars(features.petReadChars)) patch.petReadChars = features.petReadChars;
  return Object.keys(patch).length ? patch : null;
}

// 데모 — 담당 교사(또는 관리자)의 운영 중인 반인지 보고, 고친 반 문서로 갈아 끼웁니다.
function patchMockClasses(ids, patchOf, message) {
  const user = getCurrentUser();
  const selected = ids.map((id) => mock.classes.find((c) => c.id === id));
  if (!isTeacher(user) || selected.some((c) => !c || c.archived || (!isAdmin(user) && c.createdBy !== user?.uid))) {
    throw new Error(message);
  }
  for (const cls of selected) replaceDoc(mock.classes, cls, patchOf(cls));
  notifyClasses();
}

async function batchUpdate(ids, patchOf) {
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db);
    for (const id of ids.slice(i, i + 400)) batch.update(doc(db, "classes", id), patchOf(id));
    await batch.commit();
  }
}

// 관리자 설정 — 한 스위치를 선생님의 운영 중인 반 모두에 한 번에 씁니다(한 묶음).
// 반마다 따로인 스위치(lib/reading.js의 PER_CLASS_FEATURES)는 아래 setPerClassFeature로 씁니다.
// classes — 화면이 들고 있는 반 문서들(쓰기 전의 값 — 펫 먹이의 '때'를 셈하는 데 씀).
export async function setTeacherFeature(classIds, key, enabled, classes = null) {
  const ids = [...new Set((classIds || []).filter(Boolean))];
  if (!ids.length || !CLASS_FEATURES.has(key) || isPerClassFeature(key) || typeof enabled !== "boolean") {
    throw new Error("반과 사용 여부를 확인해 주세요.");
  }
  if (isFirebaseConfigured) {
    const known = new Map((Array.isArray(classes) ? classes : []).filter((c) => c?.id).map((c) => [c.id, c]));
    await batchUpdate(ids, (id) => featureWrite(key, enabled, known.get(id) ?? null));
    return;
  }
  patchMockClasses(ids, (cls) => featureWrite(key, enabled, cls), "담당 교사만 운영 중인 반의 설정을 바꿀 수 있어요.");
}

// 관리자 설정 — 펫 먹이의 '배고파지지 않는 날'(방학 · 시험 기간 · 기타)을 선생님의 모든 반에 한 번에 씁니다.
export async function setTeacherPetRests(classIds, { rests = [] } = {}) {
  const ids = [...new Set((classIds || []).filter(Boolean))];
  if (!ids.length || !Array.isArray(rests)) throw new Error("반과 쉬는 날을 확인해 주세요.");
  const patch = { petRests: normalizeCareRests(rests) };
  if (isFirebaseConfigured) { await batchUpdate(ids, () => patch); return; }
  patchMockClasses(ids, () => patch, "담당 교사만 운영 중인 반의 설정을 바꿀 수 있어요.");
}

// 관리자 설정 — 펫 먹이의 '읽은 날' 기준(쪽수 1~100 · 글자 수 0~2000)을 선생님의 모든 반에 한 번에 씁니다.
export async function setTeacherPetReadRule(classIds, read = {}) {
  const ids = [...new Set((classIds || []).filter(Boolean))];
  if (!ids.length || !isCareReadPages(read?.pages) || !isCareReadChars(read?.chars)) throw new Error("반과 쪽수 · 글자 수를 확인해 주세요.");
  const { pages, chars } = normalizeCareRead(read);
  const patch = { petReadPages: pages, petReadChars: chars };
  if (isFirebaseConfigured) { await batchUpdate(ids, () => patch); return; }
  patchMockClasses(ids, () => patch, "담당 교사만 운영 중인 반의 설정을 바꿀 수 있어요.");
}

// 관리자 설정 — 독서 맵(정해진 지도 식별자만)을 선생님의 모든 반에 한 번에 씁니다.
export async function setTeacherReadingMapTheme(classIds, theme) {
  if (!Array.isArray(classIds) || !classIds.length || classIds.some((id) => typeof id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(id))
      || !isReadingMapTheme(theme)) throw new Error("반과 독서 맵을 확인해 주세요.");
  const ids = [...new Set(classIds)];
  const patch = { readingMapTheme: theme };
  if (isFirebaseConfigured) { await batchUpdate(ids, () => patch); return; }
  patchMockClasses(ids, () => patch, "담당 교사만 운영 중인 반의 독서 맵을 바꿀 수 있어요.");
}

// 책 광장의 이름 표시(실명 · 익명) 정하기 · 다시 고르기 — 선생님의 운영 중인 반 모두에 한 값(lib/reading.js의 plazaNameMode).
// **서버가 합니다**(/api/reading/plaza의 nameMode) — 아직 고르지 않은 반에는 그대로 적고, 이미 고른 값을 바꾸는 것은 그 반들의
// 광장에 글 · 댓글이 하나도 없을 때만 받습니다(익명으로 쓴 글이 실명으로 드러나지 않게 · 규칙은 화면의 바꾸기를 막음).
// classId — 선생님의 운영 중인 반 아무거나(서버가 그 선생님의 반을 모두 찾음). 막히면 code "reading/plaza-name-locked".
export async function setTeacherPlazaNameMode(classId, mode) {
  if (typeof classId !== "string" || !classId || !PLAZA_NAME_MODES.includes(mode)) throw new Error("반과 이름 표시를 확인해 주세요.");
  if (isFirebaseConfigured) {
    return readingRequest("/api/reading/plaza", { method: "POST", body: JSON.stringify({ classId, action: "nameMode", mode }) });
  }
  const user = getCurrentUser();
  const mine = mock.classes.find((c) => c.id === classId);
  if (!isTeacher(user) || !mine || mine.archived) throw new Error("담당 교사만 이름 표시를 정할 수 있어요.");
  const live = mock.classes.filter((c) => !c.archived && c.createdBy === mine.createdBy);
  // 체험반 — 이미 고른 값을 바꾸는 것은 막습니다(체험반에는 늘 글이 있음 · 서버와 같은 약속)
  const changing = live.filter((c) => plazaNameChosen(c) && c.plazaNameMode !== mode);
  if (changing.length) {
    throw Object.assign(new Error(`책 광장에 글이 있는 동안에는 이름 표시를 바꿀 수 없어요(${changing.map((c) => c.name).join(" · ")}). 새 학기에 지난 반을 보관한 뒤 다시 골라 주세요.`), { code: "reading/plaza-name-locked" });
  }
  for (const cls of live) replaceDoc(mock.classes, cls, { plazaNameMode: mode, ...(mode === "real" ? { plazaScope: "class" } : {}) });
  notifyClasses();
  return { mode, classes: live.length, changed: live.length };
}
// 익명 광장의 규칙이 게시되었는가 — 선생님이 이름 표시를 '익명'으로 고르기 전에 봅니다. 옛 규칙에서는 학생이 사본을 아직
// 곧바로 읽으므로(실명이 그대로 보임) 익명을 고르지 못하게 합니다(firestore.rules의 config/plazaAnonRules — 새 규칙에서만 읽힘).
export async function plazaAnonRulesReady() {
  if (!isFirebaseConfigured) return true;
  try {
    await getDoc(doc(db, "config", "plazaAnonRules"));
    return true;
  } catch (error) {
    if (error?.code === "permission-denied") return false;
    throw error;
  }
}
// 책 광장의 함께 읽기 범위(반별 · 모든 반 함께) — 선생님의 운영 중인 반 모두에 한 값. '모든 반 함께'는 익명인 반에만 적습니다
// (규칙도 같은 조건 — 실명인 반은 건너뜀). 언제든 바꿉니다.
export async function setTeacherPlazaScope(classIds, scope, classes = null) {
  const ids = [...new Set((classIds || []).filter((id) => typeof id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(id)))];
  if (!ids.length || !PLAZA_SCOPES.includes(scope)) throw new Error("반과 함께 읽기 범위를 확인해 주세요.");
  if (isFirebaseConfigured) {
    const known = new Map((Array.isArray(classes) ? classes : []).filter((c) => c?.id).map((c) => [c.id, c]));
    const targets = ids.filter((id) => scope === "class" || known.get(id)?.plazaNameMode === "anon");
    await batchUpdate(targets, () => ({ plazaScope: scope }));
    return;
  }
  const targets = ids.filter((id) => { const c = mock.classes.find((x) => x.id === id); return c && !c.archived && (scope === "class" || c.plazaNameMode === "anon"); });
  if (!targets.length) return;
  patchMockClasses(targets, () => ({ plazaScope: scope }), "담당 교사만 함께 읽기 범위를 바꿀 수 있어요.");
}

// 관리자 설정 — 반마다 따로 켜고 끄는 스위치. 그 반 문서 한 장에만 씁니다.
export async function setPerClassFeature(classId, key, enabled, before = null) {
  if (!isPerClassFeature(key)) throw new Error("반마다 따로 바꾸는 설정이 아니에요.");
  if (!classId || !CLASS_FEATURES.has(key) || typeof enabled !== "boolean") {
    throw new Error("반과 사용 여부를 확인해 주세요.");
  }
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, "classes", classId), featureWrite(key, enabled, before));
    return;
  }
  patchMockClasses([classId], (cls) => featureWrite(key, enabled, cls), "담당 교사만 운영 중인 반의 설정을 바꿀 수 있어요.");
}

// [교사] 교실(책 광장의 둘째 방)의 출석부 — '출석시작'. 오늘 출석을 열면서(startClassAttendance와 같은 두 칸)
// '출석을 확인한 때'(classroomCallAt)를 새로 적습니다. 제자리에 앉아 있는 학생의 화면이 이 값이 바뀌는 것을 본
// 순간 스스로 출석을 남깁니다(lib/readingClassroom.js의 classroomRollCall). 세 칸을 한 번의 쓰기로 적습니다.
export async function callClassroomRoll(classId, date = todayDateKey()) {
  if (!classId) return null;
  if (isFirebaseConfigured) {
    const at = Date.now();
    await updateDoc(doc(db, "classes", classId), { attendanceOpen: true, attendanceOpenDate: date, classroomCallAt: at });
    return at;
  }
  const cls = mock.classes.find((c) => c.id === classId);
  if (!cls) return null;
  const at = Math.max(Date.now(), (Number(cls.classroomCallAt) || 0) + 1);
  replaceDoc(mock.classes, cls, { attendanceOpen: true, attendanceOpenDate: date, classroomCallAt: at });
  notifyClasses();
  return at;
}

// [교사] 책 광장 · 교실 — '모두 교실로 / 모두 광장으로'. 반 문서에 어느 방으로(classroomMoveTo) · 보낸 때
// (classroomMoveAt) · 셀 시간(classroomMoveWait — 초)을 한 번의 쓰기로 적습니다. 화면들이 그 값을 보고 알림과
// 카운트다운을 띄운 뒤 스스로 옮깁니다(lib/classroomMove.js · lib/classroomMoveStore.js).
// after — 지금 반 문서에 적힌 '보낸 때'. 늘 그보다 큰 값을 적습니다(화면은 기기 시계를 보지 않고 '더 큰가'로 가림).
export async function moveClassroomAll(classId, to, after = 0, wait = CLASSROOM_MOVE_WAIT_S) {
  if (!classId || (to !== "plaza" && to !== "classroom")) return null;
  return writeClassroomMove(classId, to, after, wait);
}
// [교사] 세는 중인 '모두 이동'을 거둡니다 — 방이 아닌 값(null)을 새 신호로 적습니다.
export async function cancelClassroomMove(classId, after = 0) {
  if (!classId) return null;
  return writeClassroomMove(classId, null, after, 0);
}
async function writeClassroomMove(classId, to, after, wait) {
  const seconds = to && Number(wait) > 0 ? Number(wait) : 0;
  if (isFirebaseConfigured) {
    const at = Math.max(Date.now(), (Number(after) || 0) + 1);
    await updateDoc(doc(db, "classes", classId), { classroomMoveTo: to, classroomMoveAt: at, classroomMoveWait: seconds });
    return at;
  }
  const cls = mock.classes.find((c) => c.id === classId);
  if (!cls) return null;
  const at = Math.max(Date.now(), (Number(after) || 0) + 1, (Number(cls.classroomMoveAt) || 0) + 1);
  replaceDoc(mock.classes, cls, { classroomMoveTo: to, classroomMoveAt: at, classroomMoveWait: seconds });
  notifyClasses();
  return at;
}
