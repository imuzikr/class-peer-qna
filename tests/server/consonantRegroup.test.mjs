import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { regroupConsonant } from "../../lib/server/consonantRegroup.js";

const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID || "demo-reading-api";
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || !projectId.startsWith("demo-")) {
  throw new Error("Use both emulators and a demo- project; production execution is forbidden.");
}
const app = initializeApp({ projectId }, "consonant-regroup-test-seed");
const db = getFirestore(app);
const classId = "regroup-class";
const actId = "regroup-activity";
const ids = { a: "rg-a", b: "rg-b", c: "rg-c", d: "rg-d", gone: "rg-gone", teacher: "rg-teacher", other: "rg-other-teacher", admin: "rg-admin" };
const who = (kind, roleClaim = null) => ({ uid: ids[kind], roleClaim, db });
const actRef = db.doc(`bookActivities/${actId}`);
const groupRef = (id) => actRef.collection("groups").doc(id);
const stamp = Timestamp.fromMillis(1764500000000);
const word = (text, author, name) => ({ activityId: actId, cellKey: "c0", text, authorId: ids[author], authorName: name, createdAt: stamp });

async function wipe() {
  const groups = await actRef.collection("groups").get();
  for (const g of groups.docs) {
    const words = await g.ref.collection("words").get();
    await Promise.all(words.docs.map((w) => w.ref.delete()));
    await g.ref.delete();
  }
}
// 모둠 활동: 1모둠(가 · 나) · 2모둠(다 · 라)
async function seedGroup({ locked = false } = {}) {
  await wipe();
  await actRef.set({ classId, type: "consonant", title: "닿소리", topic: "소년이 온다", groupMode: "base", groupSetName: "소년이 온다 활동 모둠", locked, createdBy: ids.teacher });
  const member = (k, name, sid) => ({ uid: ids[k], name, studentId: sid, emoji: "🙂" });
  await groupRef("group_1").set({ activityId: actId, groupIndex: 1, groupName: "1모둠", memberUids: [ids.a, ids.b], members: [member("a", "가람", "30101"), member("b", "나래", "30102")], retired: false, topic: "모둠 주제" });
  await groupRef("group_2").set({ activityId: actId, groupIndex: 2, groupName: "2모둠", memberUids: [ids.c, ids.d], members: [member("c", "다온", "30103"), member("d", "라온", "30104")], retired: false });
  await groupRef("group_1").collection("words").doc("w1").set({ ...word("가방", "a", "가람"), groupId: "group_1" });
  await groupRef("group_1").collection("words").doc("w2").set({ ...word("나무", "b", "나래"), groupId: "group_1" });
  await groupRef("group_1").collection("words").doc("w3").set({ ...word("가위", "a", "가람"), groupId: "group_1" });
  await groupRef("group_2").collection("words").doc("w4").set({ ...word("다리", "c", "다온"), groupId: "group_2" });
  await groupRef("group_2").collection("words").doc("w5").set({ ...word("라면", "d", "라온"), groupId: "group_2" });
}
async function snapshot() {
  const act = (await actRef.get()).data();
  const groups = await actRef.collection("groups").get();
  const boards = {};
  for (const g of groups.docs) {
    const words = await g.ref.collection("words").get();
    boards[g.id] = { ...g.data(), words: words.docs.map((w) => ({ id: w.id, ...w.data() })).sort((x, y) => x.id.localeCompare(y.id)) };
  }
  return { act, boards };
}
const live = (boards) => Object.entries(boards).filter(([, b]) => b.retired !== true).map(([id]) => id).sort();
const twoGroups = [{ index: 1, name: "새싹", memberUids: [ids.a, ids.b] }, { index: 2, name: "바람", memberUids: [ids.c, ids.d] }];

before(async () => {
  const batch = db.batch();
  batch.set(db.doc(`classes/${classId}`), { createdBy: ids.teacher, archived: false });
  batch.set(db.doc("classes/regroup-archived"), { createdBy: ids.teacher, archived: true });
  const names = { a: ["가람", "30101"], b: ["나래", "30102"], c: ["다온", "30103"], d: ["30104라온", ""] };
  for (const [k, [realName, studentId]] of Object.entries(names)) {
    batch.set(db.doc(`users/${ids[k]}`), { role: "student", realName, ...(studentId ? { studentId } : {}) });
    batch.set(db.doc(`memberships/${ids[k]}_${classId}`), { uid: ids[k], classId });
  }
  batch.set(db.doc(`users/${ids.gone}`), { role: "student", realName: "떠난이" });
  batch.set(db.doc(`users/${ids.teacher}`), { role: "teacher", realName: "교사" });
  batch.set(db.doc(`users/${ids.other}`), { role: "teacher", realName: "다른 교사" });
  batch.set(db.doc(`users/${ids.admin}`), { role: "admin", realName: "관리자" });
  await batch.commit();
});
beforeEach(async () => { await seedGroup(); });
after(async () => { await wipe(); await actRef.delete(); await deleteApp(app); });

test("모둠 → 개별: 학생마다 판이 서고 낱말이 넣은 학생의 판으로 간다(쓴 사람 · 시각 그대로)", async () => {
  const result = await regroupConsonant(who("teacher"), { activityId: actId, to: "solo" });
  assert.equal(result.ok, true);
  assert.equal(result.stats.boards, 4);
  assert.equal(result.stats.words, 5);
  const { act, boards } = await snapshot();
  assert.equal(act.groupMode, "solo");
  assert.equal(act.groupSetName, "소년이 온다 개별 활동");
  assert.equal(act.locked, false);
  assert.equal(act.regrouping, undefined);
  assert.deepEqual(live(boards), [`solo_${ids.a}`, `solo_${ids.b}`, `solo_${ids.c}`, `solo_${ids.d}`].sort());
  const mine = boards[`solo_${ids.a}`];
  assert.deepEqual(mine.memberUids, [ids.a]);
  assert.equal(mine.groupName, "가람");
  assert.equal(mine.topic, undefined);
  assert.deepEqual(mine.words.map((w) => [w.id, w.text, w.authorId, w.groupId]), [
    ["w1", "가방", ids.a, `solo_${ids.a}`], ["w3", "가위", ids.a, `solo_${ids.a}`],
  ]);
  assert.equal(mine.words[0].createdAt.toMillis(), stamp.toMillis());
  // 실명 칸에 학번이 붙어 있던 옛 계정도 화면의 명단처럼 가릅니다
  assert.equal(boards[`solo_${ids.d}`].groupName, "라온");
  assert.equal(boards[`solo_${ids.d}`].members[0].studentId, "30104");
  // 옛 모둠 판은 물리고 비웁니다
  assert.equal(boards.group_1.retired, true);
  assert.deepEqual(boards.group_1.memberUids, []);
  assert.deepEqual(boards.group_1.words, []);
});

test("개별 → 모둠: 모둠원의 낱말이 모둠 판에 모이고, 다시 개별로 바꿔도 그대로 돌아온다", async () => {
  await regroupConsonant(who("teacher"), { activityId: actId, to: "solo" });
  await groupRef(`solo_${ids.a}`).update({ topic: "내가 읽는 책" });
  const back = await regroupConsonant(who("teacher"), { activityId: actId, to: "group", groups: twoGroups });
  assert.equal(back.stats.boards, 2);
  let { act, boards } = await snapshot();
  assert.equal(act.groupMode, "base");
  assert.equal(act.groupSetName, "소년이 온다 활동 모둠");
  assert.deepEqual(live(boards), ["group_1", "group_2"]);
  assert.equal(boards.group_1.groupName, "새싹");
  assert.equal(boards.group_1.topic, undefined);
  assert.deepEqual(boards.group_1.memberUids, [ids.a, ids.b]);
  assert.deepEqual(boards.group_1.members.map((m) => m.name), ["가람", "나래"]);
  assert.deepEqual(boards.group_1.words.map((w) => w.id), ["w1", "w2", "w3"]);
  assert.deepEqual(boards.group_2.words.map((w) => w.id), ["w4", "w5"]);
  assert.deepEqual(boards[`solo_${ids.a}`].words, []);
  await regroupConsonant(who("teacher"), { activityId: actId, to: "solo" });
  ({ boards } = await snapshot());
  // 학생이 적어 둔 주제어는 옮기지 않고 비웁니다
  assert.equal(boards[`solo_${ids.a}`].topic, undefined);
  assert.deepEqual(boards[`solo_${ids.b}`].words.map((w) => w.id), ["w2"]);
  assert.deepEqual(boards[`solo_${ids.c}`].words.map((w) => w.id), ["w4"]);
});

test("개별 → 모둠: 낱말을 넣었는데 모둠이 없는 학생이 있으면 아무것도 바꾸지 않는다", async () => {
  await regroupConsonant(who("teacher"), { activityId: actId, to: "solo" });
  const before = await snapshot();
  await assert.rejects(
    regroupConsonant(who("teacher"), { activityId: actId, to: "group", groups: [{ index: 1, name: "새싹", memberUids: [ids.a, ids.b, ids.c] }] }),
    (e) => e.status === 409 && e.code === "books/regroup-unplaced" && /30104 라온/.test(e.message)
  );
  assert.deepEqual(await snapshot(), before);
});

test("반을 떠난 학생의 낱말 — 개별에서는 그 이름의 판, 모둠에서는 물린 판에 보관", async () => {
  await groupRef("group_2").collection("words").doc("w9").set({ ...word("마음", "gone", "떠난이"), groupId: "group_2" });
  const solo = await regroupConsonant(who("teacher"), { activityId: actId, to: "solo" });
  assert.equal(solo.stats.left, 1);
  let { boards } = await snapshot();
  assert.equal(boards[`solo_${ids.gone}`].retired, false);
  assert.equal(boards[`solo_${ids.gone}`].groupName, "떠난이");
  assert.deepEqual(boards[`solo_${ids.gone}`].words.map((w) => w.id), ["w9"]);
  await regroupConsonant(who("teacher"), { activityId: actId, to: "group", groups: twoGroups });
  ({ boards } = await snapshot());
  assert.equal(boards[`solo_${ids.gone}`].retired, true);
  assert.deepEqual(boards[`solo_${ids.gone}`].memberUids, []);
  assert.deepEqual(boards[`solo_${ids.gone}`].words.map((w) => w.id), ["w9"]);
  assert.deepEqual(live(boards), ["group_1", "group_2"]);
});

test("잠겨 있던 활동은 바꾼 뒤에도 잠겨 있다 · 이미 그 방식이면 아무 일도 하지 않는다", async () => {
  await seedGroup({ locked: true });
  await regroupConsonant(who("teacher"), { activityId: actId, to: "solo" });
  assert.equal((await actRef.get()).data().locked, true);
  assert.deepEqual(await regroupConsonant(who("teacher"), { activityId: actId, to: "solo" }), { ok: true, unchanged: true, to: "solo" });
});

test("중간에 멈춘 전환(표시가 남음)은 같은 요청으로 이어서 마친다", async () => {
  // 낱말 둘만 새 판으로 옮겨지고(옛 자리에도 남은 채) 멈춘 상태
  await actRef.update({ locked: true, regrouping: { to: "solo", wasLocked: false, by: ids.teacher } });
  await groupRef(`solo_${ids.a}`).set({ activityId: actId, groupIndex: 1, groupName: "가람", memberUids: [], members: [], retired: true });
  await groupRef(`solo_${ids.a}`).collection("words").doc("w1").set({ ...word("가방", "a", "가람"), groupId: `solo_${ids.a}` });
  await groupRef("group_1").collection("words").doc("w3").delete();
  await groupRef(`solo_${ids.a}`).collection("words").doc("w3").set({ ...word("가위", "a", "가람"), groupId: `solo_${ids.a}` });
  await regroupConsonant(who("teacher"), { activityId: actId, to: "solo" });
  const { act, boards } = await snapshot();
  assert.equal(act.groupMode, "solo");
  assert.equal(act.locked, false);
  assert.equal(act.regrouping, undefined);
  assert.deepEqual(boards[`solo_${ids.a}`].words.map((w) => w.id), ["w1", "w3"]);
  assert.equal(boards[`solo_${ids.a}`].retired, false);
  assert.deepEqual(boards.group_1.words, []);
});

test("담당 교사 · 관리자만 — 학생 · 다른 반 교사 · 보관된 반 · 다른 활동은 거절", async () => {
  const before = await snapshot();
  await assert.rejects(regroupConsonant(who("a"), { activityId: actId, to: "solo" }), (e) => e.status === 403);
  await assert.rejects(regroupConsonant(who("other"), { activityId: actId, to: "solo" }), (e) => e.status === 403);
  // 토큰의 역할이 학생이면 프로필이 교사여도(위조) 거절
  await assert.rejects(regroupConsonant(who("teacher", "student"), { activityId: actId, to: "solo" }), (e) => e.status === 403);
  assert.deepEqual(await snapshot(), before);
  await assert.rejects(regroupConsonant(who("teacher"), { activityId: "nope", to: "solo" }), (e) => e.status === 404);
  await assert.rejects(regroupConsonant(who("teacher"), { activityId: actId, to: "sideways" }), (e) => e.status === 400);
  await assert.rejects(regroupConsonant(who("teacher"), { activityId: actId, to: "group", groups: [] }), (e) => e.status === 400);
  await actRef.update({ type: "raft" });
  await assert.rejects(regroupConsonant(who("teacher"), { activityId: actId, to: "solo" }), (e) => e.status === 400);
  await actRef.update({ type: "consonant", deleted: true });
  await assert.rejects(regroupConsonant(who("teacher"), { activityId: actId, to: "solo" }), (e) => e.status === 409);
  await actRef.update({ deleted: false, classId: "regroup-archived" });
  await assert.rejects(regroupConsonant(who("teacher"), { activityId: actId, to: "solo" }), (e) => e.status === 403 && e.code === "books/archived");
  await actRef.update({ classId });
  // 관리자는 다른 선생님 반도
  assert.equal((await regroupConsonant(who("admin"), { activityId: actId, to: "solo" })).ok, true);
});
