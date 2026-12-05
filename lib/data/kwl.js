// =============================================================
// KWLS 기록 — 책방 'KWLS로 성찰하기' 활동만
// -------------------------------------------------------------
// lib/store.js에서 떼어 낸 조각입니다. 화면은 지금까지처럼 "@/lib/store"에서
// 가져갑니다 — store.js가 여기 공개 이름을 그대로 다시 내보냅니다.
//
// [공부방 하루 KWLS는 걷었습니다](선생님 요청 · 2026년 12월 — 되살리지 마세요)
// KWLS 차트 · KWLS 노트 탭 · 학기 히트맵 · 종합 격자 · 배움의 끝자리 · 학생별
// KWLS 칸과 그 자료 함수(addKwl · updateKwl · deleteKwl · subscribeMyTodayKwl ·
// subscribeAllKwl · subscribeUserKwl …)를 모두 걷었습니다. 남은 것은 책방
// 활동이 쓰는 둘뿐입니다 — saveKwlsActivityEntry · subscribeActivityKwl.
// 옛 하루 기록(kwl/{uid}_{classId}_{date})은 지우지 않았습니다 — 반 완전 삭제와
// 학생 탈퇴가 함께 지웁니다(functions/purgeClass.js · lib/data/users.js).
// 규칙도 kwl의 새로 쓰기 · 고치기를 책방 활동 기록 모양으로만 엽니다.
// =============================================================
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { setDoc } from "./attachmentWrites";
import { todayDateKey } from "../dates";
import { db, isFirebaseConfigured } from "../firebase";
import { emptyKwlsAnswers, kwlsAnswersFromEntry } from "../kwls";
import { replaceDoc } from "../mockDocs";
import { saveParatextEntry } from "./books";
import { mock, mockListeners } from "./shared";

// 데모 — 활동 단위 구독자(act_)를 깨웁니다. 저마다 자기 조건으로 다시
// 걸러 내므로 인자 없이 깨우기만 하면 됩니다.
function notifyKwl() {
  for (const [k, set] of mockListeners.kwl) {
    if (k.startsWith("act_")) set.forEach((cb) => cb());
  }
}

// 책방 KWLS 활동 저장 — 책방 기록(entries)과 kwl 컬렉션에 함께.
// -------------------------------------------------------------
// 한때 공부방 하루 KWLS와 책방 활동의 KWLS를 한 스트림(kwl)으로 모아 보려고
// 두 곳에 함께 적었습니다. 공부방 하루 KWLS는 걷었지만(2026년 12월), 교사
// 화면(KwlsBoard — subscribeActivityKwl)과 책 나눔 대시보드가 kwl의 활동
// 기록을 읽으므로 그대로 두 곳에 적습니다.
//
// entries를 없애지 않는 이유: entries는 곁텍스트·RAFT·마인드맵이 함께 쓰는
// 저장소라, KWLS만 떼어내면 책방 화면(발표 모드 등)이 함께 깨집니다.
//
// 문서 ID는 `${uid}_${classId}_act_${활동 id}`이고 activityId를 함께 적습니다 —
// 규칙(firestore.rules의 kwl)이 새로 쓰기 · 고치기를 이 모양으로만 받습니다.
// topic — 교사가 활동에 주제어를 정해 두었으면 그것, 비워 두었으면 학생이
// 자기 화면에서 적은 것.
export async function saveKwlsActivityEntry(activity, user, answers, topic = "") {
  await saveParatextEntry(activity.id, user, answers);
  if (!activity.classId) return; // 반이 없는 활동은 kwl 스트림에 넣을 수 없음

  const id = `${user.uid}_${activity.classId}_act_${activity.id}`;
  const base = {
    classId: activity.classId,
    userId: user.uid,
    answers: { ...emptyKwlsAnswers(), ...answers },
    // 어디서 쓴 것인지 — 기록 탭에서 '책방' 딱지를 붙이는 데 씁니다
    activityId: activity.id,
    activityTitle: activity.title ?? "",
    topic: (activity.topic ?? "").trim() || String(topic ?? "").trim(),
    authorName: user.displayName ?? "나",
    authorEmoji: user.emoji ?? "🙂",
  };
  base.K = base.answers.know;
  base.W = base.answers.want;
  base.L = base.answers.learned;
  base.S = base.answers.still;

  if (isFirebaseConfigured) {
    const ref = doc(db, "kwl", id);
    // date는 처음 쓴 날로 고정합니다. 규칙(kwl update)이 date가 그대로일
    // 것을 요구해서, 다음 날 고치며 오늘 날짜를 다시 실어 보내면 거부됩니다.
    // createdAt도 처음 한 번만 적습니다(교사 화면의 '언제 썼나').
    const existing = await getDoc(ref).catch(() => null);
    const first = !existing?.exists();
    await setDoc(
      ref,
      first
        ? { ...base, date: todayDateKey(), createdAt: serverTimestamp() }
        : base,
      { merge: true }
    );
    return;
  }
  const found = mock.kwl.find((e) => e.id === id);
  if (found) replaceDoc(mock.kwl, found, base);
  else mock.kwl.push({ id, ...base, date: todayDateKey(), createdAt: new Date() });
  notifyKwl();
}

// [교사] 책방 KWLS 활동 한 개의 제출물 — kwl 스트림에서 읽습니다.
// -------------------------------------------------------------
// 예전에는 bookActivities/{id}/entries 를 읽었습니다. 관찰 화면을 kwl 하나로
// 모으면서 이 화면도 kwl 을 보게 했고, 지금도 그대로입니다.
//
// classId까지 함께 거는 이유는 두 가지입니다. 규칙이 문서마다
// ownsClass(classId) 로 판정하므로 반을 명시하면 통과가 분명해지고,
// 등식 조건 두 개는 색인을 따로 만들 필요가 없습니다.
//
// 반환 모양은 entries 쪽(authorId·authorName·answers)에 맞춰 둡니다 —
// 부르는 화면(KwlsBoard)이 그 모양을 이미 쓰고 있어서, 저장소가 바뀐 것을
// 화면이 알 필요가 없습니다.
export function subscribeActivityKwl(classId, actId, callback) {
  if (!classId || !actId) { callback([]); return () => {}; }
  const shape = (d) => ({
    id: d.id,
    authorId: d.userId,
    authorName: d.authorName ?? "",
    answers: kwlsAnswersFromEntry(d),
    // 교사가 활동에 주제어를 비워 두면 학생이 각자 적습니다. 교사 화면이
    // '누가 무엇을 다루는지'를 보여 주려면 이 값이 여기까지 와야 합니다.
    topic: d.topic ?? "",
    updatedAt: d.createdAt ?? null,
  });
  if (isFirebaseConfigured) {
    const q = query(
      collection(db, "kwl"),
      where("classId", "==", classId),
      where("activityId", "==", actId)
    );
    return onSnapshot(
      q,
      (snap) => callback(snap.docs.map((doc) => shape({ id: doc.id, ...doc.data() }))),
      (e) => {
        console.warn("[KWLS] 활동 제출물을 읽지 못했어요:", e?.code, e?.message);
        callback([]);
      }
    );
  }
  const key = `act_${actId}`;
  if (!mockListeners.kwl.has(key)) mockListeners.kwl.set(key, new Set());
  const cb = () =>
    callback(
      mock.kwl
        .filter((e) => e.classId === classId && e.activityId === actId)
        .map(shape)
    );
  mockListeners.kwl.get(key).add(cb);
  cb();
  return () => mockListeners.kwl.get(key)?.delete(cb);
}
