// =============================================================
// 책 광장의 실시간 자료(Realtime Database) 지우기 — 학생 탈퇴 · 반 삭제 때
// -------------------------------------------------------------
// 책 광장 · 교실 · 광장 대화(책 나눔 3단계 — docs/reading.md)는 Firestore가 아니라 Realtime Database에
// 입장권 · 자리 · 대화를 둡니다. 화면과 Vercel 서버는 평소에 그 자료를 걷지만(반에서 빼기 등),
// **탈퇴와 반 삭제는 이 함수들이 하는 일**이라 여기서 함께 지웁니다.
//   plaza/{반}/who/{uid} · pos/{uid}     입장권 · 자리
//   plazaAsk/{반}/{받는 사람}/{보낸 사람}  대화 요청
//   plazaTalk/{반}/{대화}/m · n · l       대화의 구성원 · 이름 · 말
//   plazaTalkBy/{반}/{uid}/{대화}         그 학생이 든 대화 찾기
// 셈은 Vercel 서버의 dropPlazaLive · clearPlazaLive(lib/server/readingService.js)와 같아야 합니다.
// 데이터베이스가 없는 프로젝트 · 에뮬레이터에서는 실패해도 경고만 남기고 넘어갑니다.
// =============================================================
const PLAZA_DATABASE_URL = "https://class-peer-qna-default-rtdb.asia-southeast1.firebasedatabase.app";
const KEY = /^[A-Za-z0-9_-]{1,128}$/;

function plazaDb(admin) {
  return admin.app().database(process.env.PLAZA_DATABASE_URL || PLAZA_DATABASE_URL);
}

// 탈퇴하는 학생의 입장권 · 자리 · 요청 · 대화에 남긴 말과 이름을 지웁니다.
async function purgePlazaStudent(admin, classId, uid) {
  if (!KEY.test(String(classId)) || !KEY.test(String(uid))) return;
  const rtdb = plazaDb(admin);
  const [asksSnap, indexSnap] = await Promise.all([
    rtdb.ref(`plazaAsk/${classId}`).get(),
    rtdb.ref(`plazaTalkBy/${classId}/${uid}`).get(),
  ]);
  const changes = {
    [`plaza/${classId}/who/${uid}`]: null,
    [`plaza/${classId}/pos/${uid}`]: null,
    [`plazaAsk/${classId}/${uid}`]: null,
    [`plazaTalkBy/${classId}/${uid}`]: null,
  };
  const asks = asksSnap.val();
  for (const [to, byFrom] of Object.entries(asks && typeof asks === "object" ? asks : {})) {
    if (to !== uid && KEY.test(to) && byFrom && typeof byFrom === "object" && byFrom[uid]) {
      changes[`plazaAsk/${classId}/${to}/${uid}`] = null;
    }
  }
  const index = indexSnap.val();
  const talkIds = Object.keys(index && typeof index === "object" ? index : {}).filter((id) => KEY.test(id));
  for (const id of talkIds) {
    changes[`plazaTalk/${classId}/${id}/m/${uid}`] = null;
    changes[`plazaTalk/${classId}/${id}/n/${uid}`] = null;
    const lines = (await rtdb.ref(`plazaTalk/${classId}/${id}/l`).get()).val();
    for (const [lineId, line] of Object.entries(lines && typeof lines === "object" ? lines : {})) {
      if (line && line.u === uid) changes[`plazaTalk/${classId}/${id}/l/${lineId}`] = null;
    }
  }
  await rtdb.ref().update(changes);
}

// 지우는 반의 실시간 자료를 통째로 지웁니다.
async function purgePlazaClass(admin, classId) {
  if (!KEY.test(String(classId))) return;
  await plazaDb(admin).ref().update({
    [`plaza/${classId}`]: null,
    [`plazaAsk/${classId}`]: null,
    [`plazaTalk/${classId}`]: null,
    [`plazaTalkBy/${classId}`]: null,
  });
}

module.exports = { purgePlazaStudent, purgePlazaClass, PLAZA_DATABASE_URL };
