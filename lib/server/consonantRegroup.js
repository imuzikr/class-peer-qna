// Imported exclusively by Next.js route handlers. Never import from client code.
// =============================================================
// 닿소리 채우기 — 모둠 활동 ↔ 개별 활동 바꾸기 (선생님 요청 · 2026-12)
// -------------------------------------------------------------
// 낱말을 넣은 사람을 따라 새 판으로 옮깁니다. 계획은 lib/consonantRegroup.js(순수 함수)가
// 세우고, 여기는 권한을 확인하고 그대로 옮깁니다.
//
// [왜 서버인가] 낱말 만들기 규칙이 '쓴 사람 == 넣는 사람'입니다(firestore.rules의 words create).
// 교사 화면이 옮기면 쓴 사람이 교사로 바뀌고, 규칙을 풀면 교사가 언제든 학생 이름으로 낱말을
// 만들 수 있게 됩니다. 그래서 규칙은 그대로 두고 서버(Admin SDK)가 원본 칸을 그대로 옮깁니다.
// 한때는 개발자가 직접 돌리는 스크립트뿐이었습니다(functions/scripts/consonant-to-solo.mjs — 한 방향).
//
// [차례 — 중간에 멈춰도 낱말이 사라지지 않게]
//   ① 미리 확인(아무것도 쓰지 않음) — 막힐 일(모둠 없는 학생)이면 여기서 돌려보냄
//   ② 활동을 잠그고 표시(regrouping)를 남김 — 학생이 그사이 낱말을 넣지 못하게
//   ③ 다시 읽어 계획을 세움
//   ④ 갈 판 문서가 없으면 물린 채로 먼저 만듦(낱말이 늘 '있는 판' 아래에 있게)
//   ⑤ 낱말을 갈 판에 적음 → ⑥ 옛 자리의 낱말을 지움
//   ⑦ 한 묶음으로: 새 판을 세우고 · 나머지 판을 물리고 · 활동의 방식을 바꾸고 · 잠금을 되돌림
// ⑦ 전에 멈추면 활동은 옛 방식 그대로 잠긴 채 표시가 남습니다 — 같은 단추를 다시 누르면
// 이어서 마칩니다(모든 판의 낱말을 다시 보고 같은 곳으로 모음 · 낱말 id가 같아 겹치지 않음).
// =============================================================
import { FieldValue } from "firebase-admin/firestore";
import { cleanRegroupGroups, planConsonantRegroup, regroupBlockedText, regroupSetName, REGROUP_TARGETS } from "../consonantRegroup.js";
import { splitWorkspaceName } from "../workspaceName.js";
import { ReadingHttpError } from "./readingPolicy.js";

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const CHUNK = 400;          // 한 묶음의 쓰기 수(Firestore 한도 500)
const WORD_MAX = 5000;      // 한 활동의 낱말 천장(이보다 많으면 여기서 다루지 않음)
const fail = (message, status = 400, code = "books/invalid-request") => new ReadingHttpError(message, status, code);

async function commitAll(db, ops) {
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = db.batch();
    ops.slice(i, i + CHUNK).forEach((op) => op(batch));
    await batch.commit();
  }
}

// 지금 반 학생 — 소속이 있고 역할이 학생인 계정. 이름은 화면의 명단(lib/roster.js · lib/data/users.js)과 같은 셈
async function loadRoster(db, classId) {
  const members = await db.collection("memberships").where("classId", "==", classId).get();
  const uids = [...new Set(members.docs.map((d) => d.data()?.uid))].filter((uid) => typeof uid === "string" && ID.test(uid));
  if (uids.length === 0) return [];
  const snaps = await db.getAll(...uids.map((uid) => db.doc(`users/${uid}`)));
  const roster = [];
  snaps.forEach((snap, i) => {
    if (!snap.exists) return;
    const p = snap.data();
    if ((p.role || "student") !== "student") return;
    const ws = !p.studentId ? splitWorkspaceName(p.realName) : null;
    const studentId = String((ws ? ws.studentId : p.studentId) || "").slice(0, 20) || null;
    const realName = String((ws ? ws.realName : p.realName) || "").slice(0, 40);
    roster.push({ uid: uids[i], name: realName || studentId || "이름 미설정", studentId, emoji: p.emoji || "🙂" });
  });
  return roster;
}

async function loadBoards(actRef) {
  const groups = await actRef.collection("groups").get();
  const boards = groups.docs.map((d) => ({ id: d.id, retired: d.data()?.retired === true, groupIndex: d.data()?.groupIndex ?? 0 }));
  const lists = await Promise.all(groups.docs.map((g) => g.ref.collection("words").get()));
  const words = [];
  lists.forEach((snap, i) => {
    snap.docs.forEach((w) => {
      const data = w.data() ?? {};
      words.push({ id: w.id, boardId: groups.docs[i].id, authorId: data.authorId || null, authorName: data.authorName || "", data });
    });
  });
  return { boards, words };
}

export async function regroupConsonant(principal, payload) {
  const actId = payload?.activityId;
  if (typeof actId !== "string" || !ID.test(actId)) throw fail("활동을 확인해 주세요.");
  const to = payload?.to;
  if (!REGROUP_TARGETS.includes(to)) throw fail("바꿀 방식을 확인해 주세요.");
  const groups = to === "group" ? cleanRegroupGroups(payload?.groups) : [];
  if (to === "group" && !groups) throw fail("모둠을 확인해 주세요.");

  const { db } = principal;
  const actRef = db.doc(`bookActivities/${actId}`);
  const actSnap = await actRef.get();
  if (!actSnap.exists) throw fail("활동을 찾지 못했어요.", 404, "books/not-found");
  const act = actSnap.data();
  if (act.type !== "consonant") throw fail("닿소리 채우기 활동에서만 바꿀 수 있어요.");
  if (act.deleted === true) throw fail("휴지통에 있는 활동은 바꿀 수 없어요.", 409, "books/deleted");
  const classId = act.classId;
  if (typeof classId !== "string" || !ID.test(classId)) throw fail("활동의 반을 확인하지 못했어요.");

  // 담당 교사(그 반을 만든 선생님) · 관리자만 — 보관된 반은 고치지 않습니다(규칙의 ownsBookActivityEditable과 같은 판정)
  const [classSnap, profileSnap] = await db.getAll(db.doc(`classes/${classId}`), db.doc(`users/${principal.uid}`));
  const role = principal.roleClaim || (profileSnap.exists ? profileSnap.data().role : null) || "student";
  const classDoc = classSnap.exists ? classSnap.data() : null;
  const owns = role === "admin" || (role === "teacher" && classDoc?.createdBy === principal.uid);
  if (!classDoc || !owns) throw fail("담당 선생님만 바꿀 수 있어요.", 403, "books/forbidden");
  if (classDoc.archived === true) throw fail("보관된 반의 활동은 바꿀 수 없어요.", 403, "books/archived");

  // 앞선 전환이 끝나지 않았으면(표시가 남음) 방식이 같아 보여도 이어서 마칩니다
  const pending = act.regrouping && typeof act.regrouping === "object" ? act.regrouping : null;
  if (!pending && (act.groupMode === "solo") === (to === "solo")) return { ok: true, unchanged: true, to };

  const setName = regroupSetName(act, to);
  const roster = await loadRoster(db, classId);
  const planOf = ({ boards, words }) => planConsonantRegroup({ to, boards, words, roster, groups, setName });
  const blocked = (plan) => fail(regroupBlockedText(plan.unplaced), 409, "books/regroup-unplaced");

  // ① 미리 확인 — 여기서 막히면 아무것도 쓰지 않습니다
  const first = await loadBoards(actRef);
  if (first.words.length > WORD_MAX) throw fail("낱말이 너무 많아 여기서는 바꿀 수 없어요.", 413, "books/too-large");
  const preview = planOf(first);
  if (!preview.ok) throw blocked(preview);

  // ② 잠그고 표시 — 처음의 잠금 상태를 적어 두었다가 끝나면 되돌립니다
  const wasLocked = pending ? pending.wasLocked === true : act.locked === true;
  await actRef.update({
    locked: true,
    regrouping: { to, wasLocked, by: principal.uid, at: FieldValue.serverTimestamp() },
  });

  // ③ 잠근 뒤 다시 읽습니다(그사이 들어온 낱말까지)
  const loaded = await loadBoards(actRef);
  const plan = planOf(loaded);
  if (!plan.ok) {
    await actRef.update({ locked: wasLocked, regrouping: FieldValue.delete() });
    throw blocked(plan);
  }
  const groupsRef = actRef.collection("groups");
  const existing = new Set(loaded.boards.map((b) => b.id));

  // ④ 갈 판이 아직 없으면 물린 채로 먼저 만듭니다
  await commitAll(db, plan.boards.filter((b) => !existing.has(b.id)).map((b) => (batch) => batch.set(groupsRef.doc(b.id), {
    activityId: actId,
    groupIndex: b.fields.groupIndex,
    groupName: b.fields.groupName,
    groupSetName: b.fields.groupSetName,
    memberUids: [],
    members: [],
    leaderUid: null,
    retired: true,
    createdAt: FieldValue.serverTimestamp(),
  })));

  // ⑤ 낱말을 갈 판에 — 원본 칸(쓴 사람 · 시각)을 그대로 두고 판 번호만 바꿉니다
  const dataOf = new Map(loaded.words.map((w) => [`${w.boardId}/${w.id}`, w.data]));
  await commitAll(db, plan.moves.map((m) => (batch) => batch.set(
    groupsRef.doc(m.to).collection("words").doc(m.id),
    { ...dataOf.get(`${m.from}/${m.id}`), groupId: m.to }
  )));
  // ⑥ 옛 자리의 낱말을 지웁니다(⑤가 모두 끝난 뒤에만)
  await commitAll(db, plan.moves.map((m) => (batch) => batch.delete(groupsRef.doc(m.from).collection("words").doc(m.id))));

  // ⑦ 새 판을 세우고 · 나머지를 물리고 · 활동을 바꿉니다. 활동 문서는 맨 마지막 묶음에 실립니다.
  const stamp = FieldValue.serverTimestamp();
  const flip = [
    // 주제어는 옮기지 않고 비웁니다(선생님 결정 — 학생이 제 판에 적어 둔 주제어)
    ...plan.boards.map((b) => (batch) => batch.set(groupsRef.doc(b.id), { activityId: actId, ...b.fields, topic: FieldValue.delete(), updatedAt: stamp }, { merge: true })),
    ...plan.retire.map((id) => (batch) => batch.set(groupsRef.doc(id), { retired: true, memberUids: [], members: [], updatedAt: stamp }, { merge: true })),
    (batch) => batch.update(actRef, {
      groupMode: to === "solo" ? "solo" : "base",
      groupSetName: setName,
      locked: wasLocked,
      regrouping: FieldValue.delete(),
    }),
  ];
  await commitAll(db, flip);
  return { ok: true, to, stats: plan.stats };
}
