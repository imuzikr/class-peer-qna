// 개인 아지트는 열 때 한 번 읽고 '꾸미기 완료'에서 한 번 저장합니다(소품 · 배치 — 아지트 2단계의 자리 · 뒤집기 · 돌리기).
// 미리보기·소품 선택 · 끌어 옮기기는 로컬 상태만 바꾸며 실시간 위치나 독서 정본을 쓰지 않습니다.
import { isFirebaseConfigured } from "../firebase";
import { demoSuspendedSet, isTeacher } from "../user";
import { deriveReading, hideoutOn } from "../reading";
import { hideoutProgress, normalizeHideoutRoom, sameHideoutArrange, validateHideoutLayout, validateHideoutSkin } from "../readingHideout";
import { walletBalance, walletView } from "../geulnyang";
import { settleHideoutArrange, validateHideoutArrange } from "../readingHideoutArrange";
import { petGrowthOfSummary } from "../readingPet";
import { DEMO_STUDENTS } from "../demoClassroom";
import { mock } from "./shared";
import { demoReadingAccess, demoReadingState, readingRequest } from "./reading";
import { demoWallet } from "./geulnyangDemo";

const demoRooms = new Map();
const demoQueues = new Map();
const demoEpochs = new Map();
const memoryOnlyUids = new Set();
const storageKey = (uid) => `bookbom.reading.hideout.v2:${encodeURIComponent(uid)}`;
const legacyStorageKey = (uid) => `bookbom.reading.hideout.v1:${encodeURIComponent(uid)}`;
const fail = (message, code = "reading/invalid-hideout") => Object.assign(new Error(message), { code });

function demoGate(classId, targetUid = null) {
  if (typeof classId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(classId)) throw fail("반을 먼저 선택해 주세요.");
  if (targetUid != null && (typeof targetUid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(targetUid))) {
    throw fail("학생을 확인해 주세요.");
  }
  const user = demoReadingAccess(classId, targetUid);
  if (!hideoutOn(mock.classes.find((cls) => cls.id === classId))) {
    throw fail("이 반에서는 개인 아지트를 사용하지 않습니다.", "reading/hideout-disabled");
  }
  const uid = targetUid || user.uid;
  if (uid !== user.uid) {
    // 배움나눔의 데모 자료에는 책이을의 demoUsers 목록이 없어, 체험반 학생 명단(DEMO_STUDENTS)에서 찾습니다
    const target = (mock.demoUsers ?? DEMO_STUDENTS).find((profile) => profile.uid === uid);
    if (!target || (target.role || "student") !== "student") throw fail("이 반의 학생이 아닙니다.", "reading/not-member");
  }
  if (!isTeacher(user) && (user.suspended === true || demoSuspendedSet().has(user.uid))) {
    throw fail("사용이 중지된 계정입니다.", "reading/suspended");
  }
  if (uid === user.uid && (user.role || "student") !== "student" && !isTeacher(user)) {
    throw fail("아지트를 사용할 권한이 없습니다.", "reading/forbidden");
  }
  return { user, uid, teacher: uid === user.uid && isTeacher(user) };
}

function storedRoom(uid) {
  // 할당량 초과처럼 쓰기만 막힌 저장소에는 이전 값이 남아 있을 수 있습니다.
  // 이 경우에는 방금 저장한 메모리가 정본이며, 다시 쓰기에 성공할 때 저장소로 돌아갑니다.
  if (memoryOnlyUids.has(uid)) return demoRooms.get(uid) ?? null;
  try {
    if (typeof window !== "undefined") {
      const value = window.localStorage.getItem(storageKey(uid)) ?? window.localStorage.getItem(legacyStorageKey(uid));
      return value == null ? null : JSON.parse(value);
    }
  } catch { /* 차단되거나 손상된 체험 환경에서는 이번 탭의 메모리만 씁니다. */ }
  return demoRooms.get(uid) ?? null;
}

function validateRoomInput(room) {
  if (!room || typeof room !== "object" || Array.isArray(room)
    || Reflect.ownKeys(room).some((key) => !["version", "layout", "arrange", "skin", "revision"].includes(key))
    || room.version !== 2 || !Number.isSafeInteger(room.revision) || room.revision < 0 || room.revision >= Number.MAX_SAFE_INTEGER) {
    throw fail("아지트 저장 형식을 확인해 주세요.");
  }
}

export async function fetchReadingHideout(classId, targetUid = null) {
  if (isFirebaseConfigured) {
    return readingRequest(`/api/reading/hideout?classId=${encodeURIComponent(classId)}${targetUid ? `&uid=${encodeURIComponent(targetUid)}` : ""}`);
  }
  const { user, uid, teacher } = demoGate(classId, targetUid);
  const now = new Date();
  const summary = teacher ? null : deriveReading(demoReadingState(uid), now);
  // 학생은 산 소품 · 산 방 배경만 놓습니다(지갑의 owned — 서버와 같은 판정). 선생님 본인의 방은 지갑이 없습니다.
  const wallet = teacher ? null : demoWallet(uid);
  const progress = teacher ? hideoutProgress(null, { teacher: true }) : hideoutProgress(summary, { owned: wallet.owned });
  // 방 주인의 누적 경험치 — 방석의 펫이 자란 만큼 그리는 바탕(서버의 getReadingHideout과 같은 칸 · 선생님 본인 방은 없음)
  // 배치(아지트 2단계)는 서버와 같이 방 전체를 보고 맞춥니다(쓸 수 없게 된 칸은 제자리로).
  const shaped = normalizeHideoutRoom(storedRoom(uid), progress);
  const room = { ...shaped, arrange: settleHideoutArrange(shaped.layout, shaped.arrange) };
  return {
    room, progress, ...(summary ? { petGrowthXp: petGrowthOfSummary(summary) } : {}),
    // 글냥 — 본인에게는 지갑, 선생님이 학생의 방을 볼 때는 가진 글냥 숫자 하나(서버의 getReadingHideout과 같은 칸)
    ...(wallet ? (uid !== user.uid ? { geulnyang: walletBalance(wallet, summary) } : { wallet: walletView({ wallet, summary, limit: 0 }) }) : {}),
  };
}

// 교사의 '아지트 보기' 목록 — 반 전체의 방을 한 번에 받습니다({ [학생 uid]: { room, progress, petGrowthXp } }).
// 학생마다 한 번씩 부르면 요청마다 권한 확인을 되풀이해 학생 수만큼 느렸습니다(선생님 신고). 서버가 권한을 한 번 확인하고
// 묶어 읽습니다(/api/reading/hideout?all=1 — lib/server/readingService.js의 getClassHideouts). 읽기만 합니다.
export async function fetchClassHideouts(classId) {
  if (isFirebaseConfigured) {
    const result = await readingRequest(`/api/reading/hideout?classId=${encodeURIComponent(classId)}&all=1`);
    const rooms = result?.rooms;
    if (!rooms || typeof rooms !== "object" || Array.isArray(rooms)) throw fail("아지트를 불러오지 못했어요.");
    return rooms;
  }
  const rooms = {};
  const uids = (mock.memberships ?? []).filter((m) => m.classId === classId).map((m) => m.uid);
  for (const uid of [...new Set(uids)]) {
    try { rooms[uid] = await fetchReadingHideout(classId, uid); } catch { /* 학생이 아닌 소속(체험 중인 나) — 목록이 따로 묻습니다 */ }
  }
  return rooms;
}

// 서버 미리 깨우기 — 교사의 책 나눔 화면이 '아지트 보기'를 누르기 전에 부릅니다(화면을 열 때 · 그 단추에 마우스를 올릴 때).
// 잠든 서버가 깨어나는 1초 남짓을 목록을 누르기 전에 써 버리려는 것입니다. 반마다 45초에 한 번만, 실패해도 조용히 넘어갑니다.
const WARM_GAP_MS = 45000;
const warmedAt = new Map();
export function warmClassHideouts(classId) {
  if (!isFirebaseConfigured || !classId) return;
  const now = Date.now();
  if (now - (warmedAt.get(classId) ?? 0) < WARM_GAP_MS) return;
  warmedAt.set(classId, now);
  readingRequest(`/api/reading/hideout?classId=${encodeURIComponent(classId)}&warm=1`).catch(() => { warmedAt.delete(classId); });
}

export async function saveReadingHideout(classId, room) {
  validateRoomInput(room);
  if (isFirebaseConfigured) {
    return readingRequest("/api/reading/hideout", { method: "POST", body: JSON.stringify({ classId, room }) });
  }
  const { uid } = demoGate(classId);
  const input = structuredClone(room);
  const epoch = demoEpochs.get(uid) ?? 0;
  const previous = demoQueues.get(uid) ?? Promise.resolve();
  const operation = previous.catch(() => {}).then(() => {
    // 체험 학생을 바꾼 동안 기다리던 저장은 새 학생의 방에 적용하지 않습니다.
    const access = demoGate(classId);
    if (access.uid !== uid || (demoEpochs.get(uid) ?? 0) !== epoch) {
      throw fail("사용자가 바뀌었어요. 아지트를 다시 열어 주세요.", "reading/unauthenticated");
    }
    const progress = access.teacher ? hideoutProgress(null, { teacher: true })
      : hideoutProgress(deriveReading(demoReadingState(uid), new Date()), { owned: demoWallet(uid).owned });
    const layout = validateHideoutLayout(input.layout, progress);
    const current = normalizeHideoutRoom(storedRoom(uid), progress);
    const skin = validateHideoutSkin(input.skin, progress, current.skin);
    // 서버(saveReadingHideout)와 같은 규칙 — 배치 칸이 없는 옛 요청은 저장된 배치를 맞춰 그대로 둠
    const arrange = Object.hasOwn(input, "arrange") ? validateHideoutArrange(layout, input.arrange) : settleHideoutArrange(layout, current.arrange);
    if (current.revision !== input.revision) {
      throw fail("다른 창에서 아지트가 바뀌었어요. 다시 불러온 뒤 꾸며 주세요.", "reading/hideout-conflict");
    }
    const changed = JSON.stringify(current.layout) !== JSON.stringify(layout) || !sameHideoutArrange(current.arrange, arrange) || current.skin !== skin;
    const saved = { version: 2, layout, arrange, skin, revision: current.revision + (changed ? 1 : 0) };
    if (changed) {
      demoRooms.set(uid, structuredClone(saved));
      try {
        window.localStorage.setItem(storageKey(uid), JSON.stringify(saved));
        memoryOnlyUids.delete(uid);
      } catch { memoryOnlyUids.add(uid); }
    }
    return { room: saved, progress };
  });
  demoQueues.set(uid, operation);
  try { return await operation; }
  finally { if (demoQueues.get(uid) === operation) demoQueues.delete(uid); }
}

// 교사의 학생 탈퇴 절차에서만 부릅니다. 반 소속 제거·반 삭제 때는 개인 방을 보존합니다.
export function clearDemoReadingHideout(uid) {
  if (isFirebaseConfigured) return;
  demoRooms.delete(uid);
  demoEpochs.set(uid, (demoEpochs.get(uid) ?? 0) + 1);
  memoryOnlyUids.delete(uid);
  try {
    window.localStorage.removeItem(storageKey(uid));
    window.localStorage.removeItem(legacyStorageKey(uid));
  } catch { /* 메모리도 이미 지웠습니다. */ }
}
