// Run through Firebase CLI with both Auth and Firestore emulators.
// Uses the production service and real transactions; no credentials required.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { getReading, mutateReading, getReadingRankings, getReadingTop, readingPrincipal, resetReadingRankings, saveReadingCharacter } from "../../lib/server/readingService.js";
import { READING_FORMULA, getReadingLevel, readingTopDay } from "../../lib/reading.js";

const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID || "demo-reading-api";
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || !projectId.startsWith("demo-")) {
  throw new Error("Use both emulators and a demo- project; production execution is forbidden.");
}
const seedApp = initializeApp({ projectId }, "reading-api-test-seed");
const db = getFirestore(seedApp);
const ids = { student: "api-student", other: "api-other", teacher: "api-teacher", admin: "api-admin" };
// 기존 시험은 '기록을 바꾸면 순위가 곧바로 바뀜'을 봅니다 — 저장해 둔 반 순위(10분)를 건너뛰고 늘 다시 셉니다.
// 10분 저장 자체는 아래 '반 순위 저장' 시험들이 봅니다(getReadingRankings를 그대로 부름).
const rankingsNow = (who, classId, period) => getReadingRankings(who, classId, period, { maxAgeMs: 0 });
const principal = (kind) => ({ uid: ids[kind], roleClaim: null, db });
const addBook = { type: "addBook", title: "독서 API 시험", author: "테스트", totalPages: 50 };
const payload = (requestId, action, classId = "api-class") => ({ classId, requestId, action });
const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

before(async () => {
  const response = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(response.ok, true);
  const batch = db.batch();
  batch.set(db.doc("classes/api-class"), { createdBy: ids.teacher, readingEnabled: true, archived: false });
  batch.set(db.doc("classes/api-off"), { createdBy: ids.teacher });
  for (const [kind, uid] of Object.entries(ids)) {
    batch.set(db.doc(`users/${uid}`), { role: kind === "teacher" || kind === "admin" ? kind : "student", realName: kind === "student" ? "김학생" : "다른사용자", studentId: kind === "student" ? "20101" : "20102", displayName: "익명으로 바뀌면 안 됨" });
  }
  batch.set(db.doc(`memberships/${ids.student}_api-class`), { uid: ids.student, classId: "api-class" });
  batch.set(db.doc(`memberships/${ids.other}_api-other-class`), { uid: ids.other, classId: "api-other-class" });
  await batch.commit();
});
after(async () => { await deleteApp(seedApp); });

test("API authentication accepts verified email identity and rejects anonymous/missing token", async () => {
  await assert.rejects(() => readingPrincipal(new Request("http://test")), (e) => e.status === 401);
  const signUp = async (body) => {
    const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, returnSecureToken: true }),
    });
    assert.equal(response.ok, true); return response.json();
  };
  const identity = await signUp({ email: `reading-${Date.now()}@example.com`, password: "valid-test-password" });
  const request = new Request("http://test", { headers: { Authorization: `Bearer ${identity.idToken}` } });
  assert.equal((await readingPrincipal(request)).uid, identity.localId);
  const anon = await signUp({});
  await assert.rejects(() => readingPrincipal(new Request("http://test", { headers: { Authorization: `Bearer ${anon.idToken}` } })), (e) => e.status === 401);
});

test("GET/POST enforce default-off and actual class membership, including administrators", async () => {
  await assert.rejects(() => getReading(principal("student"), "api-off"), (e) => e.code === "reading/disabled");
  await assert.rejects(() => getReading(principal("admin"), "api-off"), (e) => e.code === "reading/disabled");
  await assert.rejects(() => getReading(principal("other"), "api-class"), (e) => e.status === 403);
  await assert.rejects(() => mutateReading(principal("other"), payload("forbidden-0001", addBook)), (e) => e.status === 403);
});

test("teacher reads a member student's reading state; others and non-members are rejected", async () => {
  const seen = await getReading(principal("teacher"), "api-class", ids.student);
  assert.ok(Array.isArray(seen.state.books));
  await assert.rejects(() => getReading(principal("teacher"), "api-class", ids.other), (e) => e.code === "reading/not-member");
  await assert.rejects(() => getReading(principal("other"), "api-class", ids.student), (e) => e.status === 403);
  const self = await getReading(principal("student"), "api-class", ids.student);
  assert.ok(Array.isArray(self.state.books));
});

test("POST idempotency is atomic under concurrent submissions and conflicts reject", async () => {
  const body = payload("api-book-0001", addBook);
  const responses = await Promise.all([mutateReading(principal("student"), body), mutateReading(principal("student"), body)]);
  assert.equal(responses.filter((r) => r.replayed).length, 1);
  const result = await getReading(principal("student"), "api-class");
  assert.equal(result.state.books.length, 1);
  assert.equal(result.state.books[0].id, "api-book-0001");
  await assert.rejects(() => mutateReading(principal("student"), payload("api-book-0001", { ...addBook, title: "다른 내용" })), (e) => e.status === 409);
});

test("record creation, rank projection and correction are atomic and exclude private content", async () => {
  const log = { type: "addLog", bookId: "api-book-0001", date: today, startPage: 1, endPage: 50, notes: "비공개 감상은 랭킹에 나오면 안 됨" };
  const saved = await mutateReading(principal("student"), payload("api-log-0001", log));
  assert.equal(saved.summary.totalBooks, 1);
  const ranking = await rankingsNow(principal("student"), "api-class", "daily");
  assert.equal(ranking.rankings.length, 1);
  assert.equal(ranking.rankings[0].name, "김학생");
  assert.equal(ranking.rankings[0].xp, saved.summary.classScores["api-class"].daily);
  // 네 기간의 경험치가 한 번에 옵니다 — 화면은 기간 단추를 눌러도 다시 묻지 않고 이것으로 다시 세웁니다
  const scores = saved.summary.classScores["api-class"];
  assert.deepEqual(ranking.rankings[0].xpBy, { daily: scores.daily, weekly: scores.weekly, monthly: scores.monthly, "all-time": scores.allTime });
  assert.equal(ranking.rankings[0].allTimeXp, scores.allTime);
  const weekly = await rankingsNow(principal("student"), "api-class", "weekly");
  assert.deepEqual(weekly.rankings[0].xpBy, ranking.rankings[0].xpBy);
  assert.equal(weekly.rankings[0].xp, scores.weekly);
  assert.equal(JSON.stringify(ranking).includes(log.notes), false);
  assert.equal(JSON.stringify(ranking).includes("익명으로"), false);
  // 리더보드 — 쪽수 · 완독 · 뱃지는 함께 오고, 책 제목은 오지 않습니다
  assert.equal(ranking.rankings[0].totalPages, 50);
  assert.equal(ranking.rankings[0].completedBooks, 1);
  assert.equal(ranking.rankings[0].totalXp, saved.summary.xp);
  assert.ok(ranking.rankings[0].badges.includes("completion_1"));
  assert.equal(JSON.stringify(ranking).includes(saved.state.books[0].title), false);
  const edited = await mutateReading(principal("student"), payload("api-edit-0001", { type: "updateLog", logId: "api-log-0001", endPage: 20 }));
  assert.equal(edited.summary.totalBooks, 0);
  assert.equal((await rankingsNow(principal("teacher"), "api-class", "daily")).rankings[0].xp, edited.summary.classScores["api-class"].daily);
});

test("idempotent retry returns current state after later edits", async () => {
  const retried = await mutateReading(principal("student"), payload("api-book-0001", addBook));
  assert.equal(retried.replayed, true);
  assert.equal(retried.state.logs[0].endPage, 20);
});

// 리더보드 스위치(관리자 설정)는 상단바 리더보드 화면만 켜고 끕니다 — 순위는 책 나눔과 함께 늘 돌아, 꺼도 책 나눔의
// '우리 반 랭킹' 탭이 같은 순위를 받고, 독서 TOP 3는 제 스위치(readingTopEnabled)를 따릅니다(선생님 요청).
test("leaderboard switch off keeps rankings and TOP 3; the TOP 3 switch blocks only TOP 3 (admin settings)", async () => {
  const on = (await rankingsNow(principal("student"), "api-class", "weekly")).rankings;
  await db.doc("classes/api-class").update({ rankingEnabled: false });
  try {
    assert.deepEqual((await rankingsNow(principal("student"), "api-class", "weekly")).rankings, on);
    assert.ok((await getReading(principal("student"), "api-class")).state);
    assert.ok(Array.isArray((await getReadingTop(principal("student"), "api-class")).rows));
  } finally { await db.doc("classes/api-class").update({ rankingEnabled: true }); }
  await db.doc("classes/api-class").update({ readingTopEnabled: false });
  try {
    await assert.rejects(() => getReadingTop(principal("student"), "api-class"), (e) => e.status === 403 && e.code === "reading/top-disabled");
    assert.deepEqual((await rankingsNow(principal("student"), "api-class", "weekly")).rankings, on);
  } finally { await db.doc("classes/api-class").update({ readingTopEnabled: true }); }
});

// 리더보드 스위치는 보이는 화면만 켜고 끕니다(선생님 요청) — 꺼 둔 동안에도 경험치 · 레벨 · 반 집계는 그대로 쌓여,
// 다시 켜면 그동안의 순위가 곧바로 보입니다. 다른 시험과 섞이지 않게 제 반 · 제 학생으로.
test("리더보드를 꺼도 경험치 · 반 집계 · '우리 반 랭킹' · 독서 TOP 3는 그대로", async () => {
  const uid = "api-lb-student";
  const me = { uid, roleClaim: null, db };
  await db.doc("classes/api-lb").set({ createdBy: ids.teacher, readingEnabled: true, archived: false, rankingEnabled: false });
  await db.doc(`users/${uid}`).set({ role: "student", realName: "리더보드학생", studentId: "20177" });
  await db.doc(`memberships/${uid}_api-lb`).set({ uid, classId: "api-lb" });
  await mutateReading(me, payload("api-lb-book-0001", { ...addBook, title: "리더보드를 꺼 둔 반" }, "api-lb"));
  const saved = await mutateReading(me, payload("api-lb-log-0001", { type: "addLog", bookId: "api-lb-book-0001", date: today, startPage: 1, endPage: 30, notes: "리더보드를 꺼 둔 날의 감상" }, "api-lb"));
  assert.ok(saved.summary.xp > 0);
  const member = (await db.doc(`classes/api-lb/readingMembers/${uid}`).get()).data();
  assert.equal(member.totalXp, saved.summary.xp);
  assert.equal(member.level, saved.summary.level);
  assert.equal(member.formula, READING_FORMULA);
  // 꺼 둔 동안에도 순위(학생 본인의 '우리 반 랭킹' 탭)와 독서 TOP 3(제 스위치)는 그대로 나옵니다
  const row = (await rankingsNow(me, "api-lb", "all-time")).rankings.find((r) => r.uid === uid);
  assert.equal(row.totalXp, saved.summary.xp);
  assert.equal(row.xp, saved.summary.classScores["api-lb"].allTime);
  assert.ok(Array.isArray((await getReadingTop(me, "api-lb")).rows));
  await db.doc("classes/api-lb").update({ rankingEnabled: true });
  assert.deepEqual((await rankingsNow(principal("teacher"), "api-lb", "all-time")).rankings.find((r) => r.uid === uid), row);
});

test("disabling a class immediately blocks private reads, rankings and writes, retaining state", async () => {
  await db.doc("classes/api-class").update({ readingEnabled: false });
  await assert.rejects(() => getReading(principal("student"), "api-class"), (e) => e.status === 403);
  await assert.rejects(() => rankingsNow(principal("teacher"), "api-class", "weekly"), (e) => e.status === 403);
  await assert.rejects(() => mutateReading(principal("student"), payload("api-blocked-0001", { type: "deleteLog", logId: "api-log-0001" })), (e) => e.status === 403);
  await db.doc("classes/api-class").update({ readingEnabled: true });
  assert.equal((await getReading(principal("student"), "api-class")).state.logs[0].endPage, 20);
});


test("oversized Korean state is rejected before any transaction writes", async () => {
  const uid = "api-large-student";
  const classId = "api-large-class";
  const createdAt = new Date().toISOString();
  const state = {
    version: 1,
    books: [{ id: "api-large-book", title: "대용량 독서 기록", author: "시험", totalPages: 10000, status: "reading", createdAt }],
    logs: Array.from({ length: 140 }, (_, index) => ({
      id: `large-log-${index}`, bookId: "api-large-book", classId, date: today,
      startPage: index + 1, endPage: index + 1, notes: "가".repeat(1800), createdAt,
    })),
    reviews: [], featuredBadge: null,
  };
  // Character count alone would pass: Korean UTF-8 bytes push the state above
  // our application cap while it is still a valid, sub-1-MiB Firestore document.
  assert.ok(JSON.stringify(state).length < 750000);
  const bytes = Buffer.byteLength(JSON.stringify(state), "utf8");
  assert.ok(bytes > 750000 && bytes < 1000000);
  const stateRef = db.doc(`users/${uid}/reading/main`);
  const batch = db.batch();
  batch.set(db.doc(`users/${uid}`), { role: "student", realName: "김대용량", studentId: "20103" });
  batch.set(db.doc(`classes/${classId}`), { createdBy: ids.teacher, readingEnabled: true, archived: false });
  batch.set(db.doc(`memberships/${uid}_${classId}`), { uid, classId });
  batch.set(stateRef, { state });
  await batch.commit();
  await assert.rejects(
    () => mutateReading({ uid, roleClaim: null, db }, payload("api-large-request", { type: "setFeaturedBadge", badgeId: null }, classId)),
    (error) => error.status === 413 && error.code === "reading/state-too-large"
  );
  assert.deepEqual((await stateRef.get()).data().state, state);
  assert.equal((await db.doc(`users/${uid}/readingRequests/api-large-request`).get()).exists, false);
  assert.equal((await db.doc(`classes/${classId}/readingMembers/${uid}`).get()).exists, false);
});

test("과일은 경험치가 아님 — 지급 이력이 있어도 경험치가 그대로, 옛 집계의 과일 칸은 다시 적을 때 사라짐(선생님 요청 · 과일은 펫 먹이로만)", async () => {
  const ref = db.doc(`classes/api-class/readingMembers/${ids.student}`);
  const before = (await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings.find((r) => r.uid === ids.student);
  const own0 = (await getReading(principal("student"), "api-class")).summary;
  await db.collection("classes/api-class/rewardEvents").add({ classId: "api-class", uid: ids.student, delta: 3, count: 3, byUid: ids.teacher, at: new Date() });
  const own1 = (await getReading(principal("student"), "api-class")).summary;
  assert.equal(own1.xp, own0.xp);
  assert.equal(Object.hasOwn(own1, "fruitCount"), false);
  // 옛 기준(2 — 과일 경험치가 들어 있던 때)의 집계는 랭킹을 읽을 때 새 기준으로 다시 적고, 과일 칸은 사라집니다
  await ref.set({ ...(await ref.get()).data(), formula: 2, totalXp: before.totalXp + 30, fruitCount: 3,
    fruits: [{ date: today, count: 3 }], allFruits: [{ classId: "api-class", date: today, count: 3 }], fruitCursor: {} });
  const after = (await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings.find((r) => r.uid === ids.student);
  assert.equal(after.totalXp, before.totalXp);
  assert.equal(after.xp, before.xp);
  const snap = (await ref.get()).data();
  assert.equal(snap.formula, READING_FORMULA);
  for (const field of ["fruitCount", "fruits", "allFruits", "fruitCursor"]) assert.equal(Object.hasOwn(snap, field), false, field);
});

test("계산 기준이 바뀐 옛 집계는 랭킹을 읽을 때 다시 셈", async () => {
  await db.doc(`classes/api-class/readingMembers/${ids.student}`).set({ uid: ids.student, level: 9, events: [{ date: today, xp: 99999 }], formula: 1 });
  const row = (await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings[0];
  assert.notEqual(row.xp, 99999);
  assert.equal((await db.doc(`classes/api-class/readingMembers/${ids.student}`).get()).data().formula, READING_FORMULA);
});

test("집계가 아직 없는 학생은 랭킹을 읽을 때 그 자리에서 세어, 같은 응답에 함께 보여 줌", async () => {
  const ref = db.doc(`classes/api-class/readingMembers/${ids.student}`);
  const expected = (await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings.find((r) => r.uid === ids.student);
  await ref.delete();
  const row = (await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings.find((r) => r.uid === ids.student);
  assert.deepEqual(row, expected);
  assert.equal((await ref.get()).data().formula, READING_FORMULA);
});

test("journey appearance changes only the authenticated student's public character", async () => {
  const profileRef = db.doc(`users/${ids.student}`);
  const beforeProfile = (await profileRef.get()).data();
  const beforeReading = await getReading(principal("student"), "api-class");
  for (const style of ["zodiac", "animal", "fantasy"]) {
    const character = { number: 9, style };
    assert.deepEqual(await saveReadingCharacter(principal("student"), { classId: "api-class", character }), { character }, style);
    assert.deepEqual((await profileRef.get()).data(), { ...beforeProfile, readingCharacter: character }, style);
    const afterReading = await getReading(principal("student"), "api-class");
    assert.deepEqual(afterReading.state, beforeReading.state, style);
    assert.equal(afterReading.summary.xp, beforeReading.summary.xp, style);
    const row = (await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings.find((item) => item.uid === ids.student);
    assert.deepEqual(row.character, character, style);
    assert.equal(row.totalXp, beforeReading.summary.xp, style);
    assert.equal(Object.hasOwn(row, "email"), false, style);
    assert.equal(Object.hasOwn(row, "state"), false, style);
  }
});

// 2026년 11월 캐릭터 묶음 바꾸기: 옛 열쇠(beginner · intermediate · advanced)는 같은 모습의 새 열쇠로 옮겨 적고 읽습니다.
test("old character keys are saved and read as the new set keys — the student keeps the same look", async () => {
  const profileRef = db.doc(`users/${ids.student}`);
  for (const [style, now] of [["beginner", "fantasy"], ["intermediate", "animal"], ["advanced", "zodiac"]]) {
    const saved = await saveReadingCharacter(principal("student"), { classId: "api-class", character: { number: 3, style } });
    assert.deepEqual(saved, { character: { number: 3, style: now } }, style);
    assert.deepEqual((await profileRef.get()).data().readingCharacter, { number: 3, style: now }, style);
  }
  for (const [style, now] of [["beginner", "fantasy"], ["intermediate", "animal"], ["advanced", "zodiac"]]) {
    await profileRef.update({ readingCharacter: { number: 7, style } });
    const row = (await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings.find((r) => r.uid === ids.student);
    assert.deepEqual(row.character, { number: 7, style: now }, style);
  }
});

test("journey appearance rejects other UIDs, malformed choices and disabled access", async () => {
  const character = { number: 1, style: "animal" };
  for (const body of [null, [], { classId: "api-class", uid: ids.other, character },
    { classId: "api-class", character: { ...character, role: "admin" } },
    { classId: "api-class", character: { number: 11, style: "advanced" } }]) {
    await assert.rejects(() => saveReadingCharacter(principal("student"), body), (error) => error.status === 400);
  }
  await assert.rejects(() => saveReadingCharacter(principal("other"), { classId: "api-class", character }), (error) => error.status === 403);
  await assert.rejects(() => saveReadingCharacter(principal("student"), { classId: "api-off", character }), (error) => error.status === 403);
  await assert.rejects(() => saveReadingCharacter(principal("teacher"), { classId: "api-off", character }), (error) => error.status === 403);
  // 리더보드를 꺼 둔 반도 캐릭터는 고릅니다('내 프로필'에서 — 선생님 요청: 리더보드 스위치는 보이는 화면만).
  await db.doc("classes/api-class").update({ rankingEnabled: false });
  try {
    assert.deepEqual((await saveReadingCharacter(principal("student"), { classId: "api-class", character })).character, character);
    assert.deepEqual((await db.doc(`users/${ids.student}`).get()).data().readingCharacter, character);
  } finally { await db.doc("classes/api-class").update({ rankingEnabled: true }); }
});

// 선생님 · 관리자도 '내 프로필'에서 제 캐릭터를 고릅니다(선생님 요청 · 2026년 11월) — 담당 반에서(관리자는 어느 반이든).
// 남의 반 · 캐릭터를 끈 반에서는 학생과 같이 막히고, 순위 줄은 생기지 않습니다(선생님은 순위에 없음).
test("teachers and administrators save only their own character, in classes they may open, while the switch still applies", async () => {
  const character = { number: 6, style: "fantasy" };
  for (const kind of ["teacher", "admin"]) {
    const ref = db.doc(`users/${ids[kind]}`);
    const prior = (await ref.get()).data();
    assert.deepEqual(await saveReadingCharacter(principal(kind), { classId: "api-class", character }), { character }, kind);
    assert.deepEqual((await ref.get()).data(), { ...prior, readingCharacter: character }, kind);
  }
  const rows = (await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings;
  assert.equal(rows.some((row) => row.uid === ids.teacher || row.uid === ids.admin), false);
  // 남의 반 — 그 반을 만든 선생님이 아니면 고를 수 없음(관리자는 됨)
  await db.doc("classes/api-foreign").set({ createdBy: "api-someone-else", readingEnabled: true, archived: false });
  try {
    await assert.rejects(() => saveReadingCharacter(principal("teacher"), { classId: "api-foreign", character }), (error) => error.status === 403);
    assert.deepEqual((await saveReadingCharacter(principal("admin"), { classId: "api-foreign", character })).character, character);
  } finally { await db.doc("classes/api-foreign").delete(); }
  // 캐릭터를 끈 반 — 선생님도 막힘(그 반의 광장에서는 선생님도 기본 캐릭터로 보이므로)
  await db.doc("classes/api-class").update({ characterEnabled: false });
  try {
    await assert.rejects(() => saveReadingCharacter(principal("teacher"), { classId: "api-class", character }), (error) => error.code === "reading/character-disabled");
  } finally { await db.doc("classes/api-class").update({ characterEnabled: true }); }
});

test("character switch off blocks choosing and shows the default character, keeping the saved choice", async () => {
  const character = { number: 4, style: "zodiac" };
  await saveReadingCharacter(principal("student"), { classId: "api-class", character });
  await db.doc("classes/api-class").update({ characterEnabled: false });
  try {
    await assert.rejects(() => saveReadingCharacter(principal("student"), { classId: "api-class", character }), (error) => error.status === 403 && error.code === "reading/character-disabled");
    const off = (await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings.find((r) => r.uid === ids.student);
    assert.equal(off.character, null);
    assert.deepEqual((await db.doc(`users/${ids.student}`).get()).data().readingCharacter, character);
  } finally { await db.doc("classes/api-class").update({ characterEnabled: true }); }
  const on = (await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings.find((r) => r.uid === ids.student);
  assert.deepEqual(on.character, character);
});

test("same-formula projections missing global XP are repaired rather than treated as a starting student", async () => {
  await db.doc(`classes/api-class/readingMembers/${ids.student}`).set({ uid: ids.student, level: 1, events: [], formula: READING_FORMULA });
  const canonical = await getReading(principal("student"), "api-class");
  const row = (await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings[0];
  assert.equal(row.totalXp, canonical.summary.xp);
  assert.deepEqual(row.badges, canonical.summary.earnedBadges.map((badge) => badge.id));
  await db.doc(`users/${ids.student}`).update({ readingCharacter: { number: 11, style: "advanced" } });
  assert.equal((await rankingsNow(principal("teacher"), "api-class", "all-time")).rankings[0].character, null);
});

// 상단바 '독서 TOP 3' — 서울 시각 날마다 07:00에 바뀌고, 그날 내내 같은 셋(선생님 요청 · 어제까지의 기록).
// 아래 week는 그 하루의 날짜입니다(칸 이름은 한 주에 한 번 세던 때 그대로).
test("독서 TOP 3 — 하루에 한 번 셈해 적어 두고, 그날에는 같은 셋 · 반에서 빠진 학생은 빼고 채움", async () => {
  const week = readingTopDay(new Date());
  const before = new Date(Date.parse(`${week}T00:00:00Z`) - 3 * 86400000).toISOString().slice(0, 10); // 지난주 목요일쯤
  const top = ["top-a", "top-b", "top-c", "top-d"];
  const snapshot = (uid, pastXp, thisWeekXp) => {
    const totalXp = pastXp + thisWeekXp;
    return { uid, level: getReadingLevel(totalXp), featuredBadge: null, formula: READING_FORMULA,
      events: [{ date: before, xp: pastXp }, ...(thisWeekXp ? [{ date: week, xp: thisWeekXp }] : [])],
      totalXp, badges: [], totalPages: 0, completedBooks: 0, reviewCount: 0, longestStreak: 0, streakRun: 0,
      lastReadDate: before, xpReachedOn: thisWeekXp ? week : before };
  };
  const batch = db.batch();
  batch.set(db.doc("classes/api-top"), { createdBy: ids.teacher, readingEnabled: true, archived: false });
  top.forEach((uid, i) => {
    batch.set(db.doc(`users/${uid}`), { role: "student", realName: `상위${i + 1}`, studentId: `3010${i + 1}` });
    batch.set(db.doc(`memberships/${uid}_api-top`), { uid, classId: "api-top" });
  });
  // a: 지난주까지 300(새 집계 — 날마다의 경험치 xpDays) · b: 200(+이번 주 500 — 이번 주 셋에는 안 듦, 옛 집계)
  // · c: 150 · d: 이번 주에 처음 읽음 · api-student: 다른 반에서 이번 주에만 얻은 경험치(이 반 집계는 그 자리에서 셈)
  batch.set(db.doc("classes/api-top/readingMembers/top-a"), { ...snapshot("top-a", 300, 40), events: [], xpDays: [{ date: before, xp: 300 }, { date: week, xp: 40 }] });
  batch.set(db.doc("classes/api-top/readingMembers/top-b"), snapshot("top-b", 200, 500));
  batch.set(db.doc("classes/api-top/readingMembers/top-c"), snapshot("top-c", 150, 0));
  batch.set(db.doc("classes/api-top/readingMembers/top-d"), { ...snapshot("top-d", 0, 90), events: [{ date: week, xp: 90 }] });
  batch.set(db.doc(`memberships/${ids.student}_api-top`), { uid: ids.student, classId: "api-top" });
  await batch.commit();

  const first = await getReadingTop(principal("teacher"), "api-top");
  assert.equal(first.week, week);
  assert.deepEqual(first.rows.map((r) => r.uid), ["top-a", "top-b", "top-c"]);
  assert.deepEqual(first.rows.map((r) => r.totalXp), [300, 200, 150]); // a의 이번 주 40 · b의 이번 주 500은 빠짐
  // 다른 반에서 이번 주에만 얻은 경험치도 빠짐 — 그 학생은 다섯 자리 후보에도 없음
  const studentSnap = (await db.doc(`classes/api-top/readingMembers/${ids.student}`).get()).data();
  assert.ok(Array.isArray(studentSnap.xpDays) && studentSnap.xpDays.length > 0);
  assert.equal(first.rows[1].level, getReadingLevel(200));
  assert.equal(first.rows[0].name, "상위1");
  const saved = (await db.doc("classes/api-top/readingTop/current").get()).data();
  assert.equal(saved.week, week);
  assert.equal(saved.formula, READING_FORMULA);
  assert.ok(saved.rows.length <= 5);
  assert.ok(!saved.rows.some((r) => r.uid === ids.student || r.uid === "top-d"));

  // 그 주 안에서는 다시 세지 않음 — 반 집계가 바뀌어도 같은 셋(학생이 물어도 같음)
  await db.doc("classes/api-top/readingMembers/top-c").set(snapshot("top-c", 900, 0));
  assert.deepEqual((await getReadingTop(principal("student"), "api-top")).rows.map((r) => r.uid), ["top-a", "top-b", "top-c"]);

  // 반에서 빠진 학생은 그 자리에서 빼고 다음 학생이 올라옴 — 적어 둔 한 장에서도 이름을 지움
  await db.doc("memberships/top-a_api-top").delete();
  const after = await getReadingTop(principal("teacher"), "api-top");
  assert.deepEqual(after.rows.map((r) => r.uid), ["top-b", "top-c"]);
  assert.ok(!(await db.doc("classes/api-top/readingTop/current").get()).data().rows.some((r) => r.uid === "top-a"));

  // 주가 바뀌면(적어 둔 주가 지난주) 그때 다시 셈 — 바뀐 집계가 들어옴
  await db.doc("classes/api-top/readingTop/current").update({ week: "2000-01-03" });
  assert.deepEqual((await getReadingTop(principal("teacher"), "api-top")).rows.map((r) => r.uid), ["top-c", "top-b"]);

  // 다른 반 학생 · 독서 TOP 3를 끈 반은 막음(리더보드를 끈 반은 그대로 — 따로 켜고 끔, 선생님 요청)
  await assert.rejects(() => getReadingTop(principal("other"), "api-top"), (e) => e.status === 403);
  await db.doc("classes/api-top").update({ rankingEnabled: false });
  assert.deepEqual((await getReadingTop(principal("teacher"), "api-top")).rows.map((r) => r.uid), ["top-c", "top-b"]);
  await db.doc("classes/api-top").update({ rankingEnabled: true, readingTopEnabled: false });
  await assert.rejects(() => getReadingTop(principal("teacher"), "api-top"), (e) => e.code === "reading/top-disabled");
  await assert.rejects(() => getReadingTop(principal("teacher"), "api-top", { refresh: true }), (e) => e.code === "reading/top-disabled");
});

// 책 나눔 상태 — 서재(독서 기록) 한 장으로만 셉니다. 반 집계 · 과일 지급 이력을 읽지도 고쳐 적지도 않습니다
// (한때 과일 경험치 때문에 둘 다 읽고, 다르면 집계를 고쳐 적었습니다).
test("책 나눔 상태 — 서재만으로 셈하고 반 집계는 건드리지 않음 · 교사가 보는 학생 책 나눔도 같은 값", async () => {
  const memberRef = db.doc(`classes/api-class/readingMembers/${ids.student}`);
  const kept = (await memberRef.get()).data();
  await memberRef.set({ ...kept, sentinel: "그대로" });
  try {
    const own = await getReading(principal("student"), "api-class");
    assert.equal(Object.hasOwn(own, "fruits"), false);
    assert.equal((await getReading(principal("teacher"), "api-class", ids.student)).summary.xp, own.summary.xp);
    assert.equal((await memberRef.get()).data().sentinel, "그대로");
  } finally { await memberRef.set(kept); }
});

test("사용 중지 — 리더보드 · TOP 3에서 빠지고, 옛 TOP 3 장은 새 기준으로 다시 셈 · 다시 세기는 담당 교사만", async () => {
  const week = readingTopDay(new Date());
  const before = new Date(Date.parse(`${week}T00:00:00Z`) - 3 * 86400000).toISOString().slice(0, 10);
  const snapshot = (uid, totalXp) => ({ uid, level: getReadingLevel(totalXp), featuredBadge: null, formula: READING_FORMULA,
    events: [{ date: before, xp: totalXp }], xpDays: [{ date: before, xp: totalXp }],
    totalXp, badges: [], totalPages: 0, completedBooks: 0, reviewCount: 0, longestStreak: 0, streakRun: 0,
    lastReadDate: before, xpReachedOn: before });
  const kids = { "su-a": 400, "su-b": 300, "su-c": 200, "su-d": 100 };
  const batch = db.batch();
  batch.set(db.doc("classes/api-susp"), { createdBy: ids.teacher, readingEnabled: true, archived: false });
  Object.entries(kids).forEach(([uid, xp], i) => {
    batch.set(db.doc(`users/${uid}`), { role: "student", realName: `중지${i + 1}`, studentId: `4010${i + 1}`, ...(uid === "su-a" ? { suspended: true } : {}) });
    batch.set(db.doc(`memberships/${uid}_api-susp`), { uid, classId: "api-susp" });
    batch.set(db.doc(`classes/api-susp/readingMembers/${uid}`), snapshot(uid, xp));
  });
  // 이번 주 TOP 3를 옛 서버가 이미 적어 둔 경우 — 고르는 기준 번호(rule)가 없고, 사용 중지된 su-a가 1위
  batch.set(db.doc("classes/api-susp/readingTop/current"), { week, formula: READING_FORMULA,
    rows: Object.entries(kids).map(([uid, xp]) => ({ uid, name: uid, studentId: "", character: null, totalXp: xp, level: getReadingLevel(xp), xpReachedOn: before })) });
  await batch.commit();
  const uids = (rows) => rows.map((r) => r.uid);

  // 리더보드 순위 — 사용 중지된 su-a는 없음(누적 경험치가 가장 많아도)
  const ranked = uids((await rankingsNow(principal("teacher"), "api-susp", "all-time")).rankings);
  assert.deepEqual(ranked, ["su-b", "su-c", "su-d"]);
  // 기록 · 반 집계는 그대로
  assert.equal((await db.doc("classes/api-susp/readingMembers/su-a").get()).data().totalXp, 400);

  // 옛 기준으로 적힌 이번 주 TOP 3 — 그 자리에서 한 번 다시 셈해 su-a를 빼고, 새 기준 번호를 적음
  assert.deepEqual(uids((await getReadingTop(principal("teacher"), "api-susp")).rows), ["su-b", "su-c", "su-d"]);
  const saved = (await db.doc("classes/api-susp/readingTop/current").get()).data();
  assert.equal(saved.rule, 2);
  assert.ok(!saved.rows.some((r) => r.uid === "su-a"));

  // 주 중간에 사용 중지 — 평소 묻기(GET)는 적어 둔 그 주의 셋 그대로(프로필을 다시 안 읽음)
  await db.doc("users/su-b").update({ suspended: true });
  assert.deepEqual(uids((await getReadingTop(principal("teacher"), "api-susp")).rows), ["su-b", "su-c", "su-d"]);
  // 선생님이 사용 중지를 누르면 앱이 그 반 TOP 3를 다시 세게 함(refresh) — su-b가 빠짐
  assert.deepEqual(uids((await getReadingTop(principal("teacher"), "api-susp", { refresh: true })).rows), ["su-c", "su-d"]);
  assert.ok(!(await db.doc("classes/api-susp/readingTop/current").get()).data().rows.some((r) => r.uid === "su-b"));
  assert.deepEqual(uids((await getReadingTop(principal("teacher"), "api-susp")).rows), ["su-c", "su-d"]);

  // 다시 사용하게 하면 다시 세기로 되돌아옴(그 주 셈 그대로 — 지난 일요일까지의 기록)
  await db.doc("users/su-a").update({ suspended: false });
  assert.deepEqual(uids((await getReadingTop(principal("teacher"), "api-susp", { refresh: true })).rows), ["su-a", "su-c", "su-d"]);
  assert.deepEqual(uids((await rankingsNow(principal("teacher"), "api-susp", "all-time")).rankings), ["su-a", "su-c", "su-d"]);

  // 다시 세기는 담당 교사 · 관리자만 — 그 반 학생 · 다른 반 사람은 막음
  const studentC = { uid: "su-c", roleClaim: null, db };
  assert.deepEqual(uids((await getReadingTop(studentC, "api-susp")).rows), ["su-a", "su-c", "su-d"]);
  await assert.rejects(() => getReadingTop(studentC, "api-susp", { refresh: true }), (e) => e.status === 403 && e.code === "reading/forbidden");
  await assert.rejects(() => getReadingTop(principal("other"), "api-susp", { refresh: true }), (e) => e.status === 403);
  assert.deepEqual(uids((await getReadingTop(principal("admin"), "api-susp", { refresh: true })).rows), ["su-a", "su-c", "su-d"]);
  // 사용 중지된 학생 본인은 책 나눔 API를 못 씀(그대로)
  await assert.rejects(() => getReadingTop({ uid: "su-b", roleClaim: null, db }, "api-susp"), (e) => e.status === 403 && e.code === "reading/suspended");
});

test("독서 펫 — 학생만 알 하나(받을 때의 경험치가 바탕 · 종은 비밀 문서에만), 100 모이면 깨우기, 리더보드 줄에 펫", async () => {
  const { getReadingPet, readingPetAction } = await import("../../lib/server/readingService.js");
  const snapshot = (uid, totalXp) => ({ uid, level: getReadingLevel(totalXp), featuredBadge: null, formula: READING_FORMULA,
    events: [{ date: today, xp: totalXp }], xpDays: [{ date: today, xp: totalXp }],
    totalXp, badges: [], totalPages: 0, completedBooks: 0, reviewCount: 0, longestStreak: 0, streakRun: 0,
    lastReadDate: today, xpReachedOn: today });
  const batch = db.batch();
  batch.set(db.doc("classes/api-pet"), { createdBy: ids.teacher, readingEnabled: true, archived: false });
  batch.set(db.doc("classes/api-pet-off"), { createdBy: ids.teacher, readingEnabled: true, archived: false, petEnabled: false });
  for (const uid of ["pet-a", "pet-b"]) {
    batch.set(db.doc(`users/${uid}`), { role: "student", realName: uid, studentId: uid === "pet-a" ? "50101" : "50102" });
    batch.set(db.doc(`memberships/${uid}_api-pet`), { uid, classId: "api-pet" });
  }
  batch.set(db.doc("memberships/pet-a_api-pet-off"), { uid: "pet-a", classId: "api-pet-off" });
  // pet-a는 이미 1,800 경험치 — 알부터 시작해야 함
  batch.set(db.doc("classes/api-pet/readingMembers/pet-a"), snapshot("pet-a", 1800));
  batch.set(db.doc("classes/api-pet/readingMembers/pet-b"), snapshot("pet-b", 50));
  await batch.commit();
  const a = { uid: "pet-a", roleClaim: null, db };

  // 알 받기 — 바탕은 그때의 누적 경험치(1,800), 프로필에는 종이 없고 비밀 문서에만
  const adopted = await readingPetAction(a, { classId: "api-pet", action: "adopt" });
  assert.equal(adopted.event, "adopted");
  assert.equal(adopted.pet.stage, 1);
  assert.equal(adopted.pet.xp, 0);
  const mirror = (await db.doc("users/pet-a").get()).data().readingPet;
  assert.equal(mirror.species, null);
  assert.equal(mirror.baseXp, 1800);
  const secret = (await db.doc("users/pet-a/reading/pet").get()).data();
  assert.ok(typeof secret.species === "string" && secret.species.length > 0);
  assert.equal(secret.baseXp, mirror.baseXp);
  // 두 번 · 동시에 불러도 알은 하나(종도 그대로)
  const again = await Promise.all([readingPetAction(a, { classId: "api-pet", action: "adopt" }), readingPetAction(a, { classId: "api-pet", action: "adopt" })]);
  assert.ok(again.every((r) => r.event === null));
  assert.equal((await db.doc("users/pet-a/reading/pet").get()).data().species, secret.species);

  // 리더보드 줄 — 알은 종 없이(비밀), 펫이 없는 학생은 null
  const rows = (await rankingsNow(principal("teacher"), "api-pet", "all-time")).rankings;
  assert.deepEqual(rows.find((r) => r.uid === "pet-a").pet, { species: null, stage: 1, xp: 0, ready: false });
  assert.equal(rows.find((r) => r.uid === "pet-b").pet, null);
  // 처음 받기가 동시에 두 번 와도(두 기기 · 상단바와 펫 카드) 알은 하나 — 하나만 'adopted'
  const b = { uid: "pet-b", roleClaim: null, db };
  const firstB = await Promise.all([readingPetAction(b, { classId: "api-pet", action: "adopt" }), readingPetAction(b, { classId: "api-pet", action: "adopt" })]);
  assert.equal(firstB.filter((r) => r.event === "adopted").length, 1);
  assert.equal((await db.doc("users/pet-b").get()).data().readingPet.baseXp, 50);

  // 아직 100이 안 모였으면 못 깨움
  await assert.rejects(() => readingPetAction(a, { classId: "api-pet", action: "hatch" }), (e) => e.status === 409 && e.code === "reading/pet-not-ready");
  // 독서로 120을 더 얻음 → 깨울 수 있음 · 종은 비밀 문서의 것
  await db.doc("classes/api-pet/readingMembers/pet-a").set(snapshot("pet-a", 1920));
  const ready = (await rankingsNow(principal("teacher"), "api-pet", "all-time")).rankings.find((r) => r.uid === "pet-a").pet;
  assert.deepEqual(ready, { species: null, stage: 1, xp: 120, ready: true });
  const hatched = await readingPetAction(a, { classId: "api-pet", action: "hatch" });
  assert.equal(hatched.event, "hatched");
  assert.equal(hatched.pet.species, secret.species);
  assert.equal(hatched.pet.stage, 2);
  assert.equal((await db.doc("users/pet-a").get()).data().readingPet.species, secret.species);
  assert.equal((await getReadingPet(a, "api-pet")).pet.species, secret.species);
  // 선생님이 과일을 줘도 펫은 그대로 — 과일은 경험치가 아님(앞으로 펫 먹이로만 · 선생님 요청)
  await db.collection("classes/api-pet/rewardEvents").add({ classId: "api-pet", uid: "pet-a", delta: 5, count: 5, byUid: ids.teacher, at: new Date() });
  assert.equal((await getReadingPet(a, "api-pet")).pet.xp, 120);

  // 막히는 길 — 선생님(펫 없음) · 다른 반 · 펫을 끈 반 · 모르는 요청 · 남의 uid를 끼워 넣기
  await assert.rejects(() => readingPetAction(principal("teacher"), { classId: "api-pet", action: "adopt" }), (e) => e.status === 403 && e.code === "reading/pet-students-only");
  await assert.rejects(() => readingPetAction(principal("other"), { classId: "api-pet", action: "adopt" }), (e) => e.status === 403);
  await assert.rejects(() => readingPetAction(a, { classId: "api-pet-off", action: "adopt" }), (e) => e.status === 403 && e.code === "reading/pet-disabled");
  await assert.rejects(() => getReadingPet(a, "api-pet-off"), (e) => e.code === "reading/pet-disabled");
  await assert.rejects(() => readingPetAction(a, { classId: "api-pet", action: "play" }), (e) => e.status === 400);
  await assert.rejects(() => readingPetAction(a, { classId: "api-pet", action: "adopt", uid: "pet-b" }), (e) => e.status === 400);
  // 펫 먹이를 켜지 않은 반 — 먹이 주기 · 다시 부르기는 막힘(기본 꺼짐 · 자세한 시험은 tests/server/petCare.test.mjs)
  await assert.rejects(() => readingPetAction(a, { classId: "api-pet", action: "feed" }), (e) => e.status === 403 && e.code === "reading/pet-feed-disabled");
  await assert.rejects(() => readingPetAction(a, { classId: "api-pet", action: "call" }), (e) => e.status === 403 && e.code === "reading/pet-feed-disabled");
  // 펫을 끈 반의 리더보드에는 펫을 싣지 않음
  await db.doc("classes/api-pet").update({ petEnabled: false });
  assert.equal((await rankingsNow(principal("teacher"), "api-pet", "all-time")).rankings.find((r) => r.uid === "pet-a").pet, null);
  await db.doc("classes/api-pet").update({ petEnabled: true });
});

test("펫 미리보기 — 켠 반에서 알일 때만 펫을 고르고(비밀 문서만 · 본인에게만 알림), 깨어난 펫은 바꾸지 않음(선생님 결정)", async () => {
  const { getReadingPet, readingPetAction } = await import("../../lib/server/readingService.js");
  const snapshot = (uid, totalXp) => ({ uid, level: getReadingLevel(totalXp), featuredBadge: null, formula: READING_FORMULA,
    events: [{ date: today, xp: totalXp }], xpDays: [{ date: today, xp: totalXp }],
    totalXp, badges: [], totalPages: 0, completedBooks: 0, reviewCount: 0, longestStreak: 0, streakRun: 0,
    lastReadDate: today, xpReachedOn: today });
  const batch = db.batch();
  batch.set(db.doc("classes/api-pick"), { createdBy: ids.teacher, readingEnabled: true, archived: false, petPreviewEnabled: true });
  batch.set(db.doc("classes/api-pick-off"), { createdBy: ids.teacher, readingEnabled: true, archived: false });
  const people = {
    "pick-egg": { species: null, baseXp: 0, assignedAt: Date.now() - 86400000, hatchedAt: null },
    "pick-pet": { species: "owl", baseXp: 0, assignedAt: Date.now() - 9 * 86400000, hatchedAt: Date.now() - 8 * 86400000 },
    "pick-new": null,
  };
  let n = 0;
  for (const [uid, readingPet] of Object.entries(people)) {
    n += 1;
    batch.set(db.doc(`users/${uid}`), { role: "student", realName: uid, studentId: `5030${n}`, ...(readingPet ? { readingPet } : {}) });
    batch.set(db.doc(`memberships/${uid}_api-pick`), { uid, classId: "api-pick" });
    batch.set(db.doc(`memberships/${uid}_api-pick-off`), { uid, classId: "api-pick-off" });
    batch.set(db.doc(`classes/api-pick/readingMembers/${uid}`), snapshot(uid, uid === "pick-pet" ? 1600 : 60));
    if (readingPet) batch.set(db.doc(`users/${uid}/reading/pet`), { species: "owl", baseXp: 0, classId: "api-pick" });
  }
  await batch.commit();
  const who = (uid) => ({ uid, roleClaim: null, db });

  // 미리보기를 끈 반 · 선생님 · 모르는 종 · 다른 요청에 끼워 넣은 종은 막힘
  await assert.rejects(() => readingPetAction(who("pick-egg"), { classId: "api-pick-off", action: "choose", species: "fennec" }),
    (e) => e.status === 403 && e.code === "reading/pet-preview-disabled");
  await assert.rejects(() => readingPetAction(principal("teacher"), { classId: "api-pick", action: "choose", species: "fennec" }),
    (e) => e.status === 403 && e.code === "reading/pet-students-only");
  await assert.rejects(() => readingPetAction(who("pick-egg"), { classId: "api-pick", action: "choose", species: "dragon" }), (e) => e.status === 400);
  await assert.rejects(() => readingPetAction(who("pick-egg"), { classId: "api-pick", action: "choose" }), (e) => e.status === 400);
  await assert.rejects(() => readingPetAction(who("pick-egg"), { classId: "api-pick", action: "hatch", species: "fennec" }), (e) => e.status === 400);

  // 알 — 비밀 문서의 종만 바뀌고(고른 표시), 프로필은 그대로 종 없음 · 본인에게는 고른 종을 알려 줌
  assert.equal((await getReadingPet(who("pick-egg"), "api-pick")).chosen, null); // 무작위 알은 본인에게도 비밀
  const egg = await readingPetAction(who("pick-egg"), { classId: "api-pick", action: "choose", species: "fennec" });
  assert.equal(egg.event, "chosen");
  assert.equal(egg.chosen, "fennec");
  assert.equal((await db.doc("users/pick-egg").get()).data().readingPet.species, null);
  assert.deepEqual(Object.fromEntries(Object.entries((await db.doc("users/pick-egg/reading/pet").get()).data()).filter(([k]) => ["species", "chosen", "baseXp"].includes(k))),
    { species: "fennec", chosen: true, baseXp: 0 });
  assert.equal((await getReadingPet(who("pick-egg"), "api-pick")).chosen, "fennec");
  // 반 친구가 보는 리더보드에는 여전히 '신비한 알'(종 없음)
  assert.equal((await rankingsNow(principal("teacher"), "api-pick", "all-time")).rankings.find((r) => r.uid === "pick-egg").pet.species, null);
  // 알이 깨어나면 고른 친구
  await db.doc("classes/api-pick/readingMembers/pick-egg").set(snapshot("pick-egg", 130));
  assert.equal((await readingPetAction(who("pick-egg"), { classId: "api-pick", action: "hatch" })).pet.species, "fennec");

  // 깨어난 펫은 바꾸지 않음 — 막히고 프로필 · 비밀 문서 그대로(선생님 결정 · 한때 모습과 이름을 바꿀 수 있었음)
  const before = (await db.doc("users/pick-pet").get()).data().readingPet;
  await assert.rejects(() => readingPetAction(who("pick-pet"), { classId: "api-pick", action: "choose", species: "cat" }),
    (e) => e.status === 409 && e.code === "reading/pet-hatched");
  assert.deepEqual((await db.doc("users/pick-pet").get()).data().readingPet, before);
  assert.equal((await db.doc("users/pick-pet/reading/pet").get()).data().species, "owl");
  // 고른 알이 깨어난 뒤에도 바꿀 수 없음
  await assert.rejects(() => readingPetAction(who("pick-egg"), { classId: "api-pick", action: "choose", species: "bear" }),
    (e) => e.code === "reading/pet-hatched");

  // 알을 아직 안 받은 학생 — 고른 종의 알을 받음
  const fresh = await readingPetAction(who("pick-new"), { classId: "api-pick", action: "choose", species: "otter" });
  assert.equal(fresh.event, "chosen");
  assert.equal((await db.doc("users/pick-new").get()).data().readingPet.species, null);
  assert.equal((await db.doc("users/pick-new/reading/pet").get()).data().species, "otter");
  // 그 뒤 알 받기(상단바)는 그대로 — 알은 하나
  assert.equal((await readingPetAction(who("pick-new"), { classId: "api-pick", action: "adopt" })).event, null);

  // 선생님이 미리보기를 끄면(트랜잭션이 다시 읽은 반 문서로) 막히고, 지금 고른 알은 그대로
  await db.doc("classes/api-pick").update({ petPreviewEnabled: false });
  await assert.rejects(() => readingPetAction(who("pick-new"), { classId: "api-pick", action: "choose", species: "bear" }),
    (e) => e.code === "reading/pet-preview-disabled");
  assert.equal((await db.doc("users/pick-new/reading/pet").get()).data().species, "otter");
});

// ── 반 순위 저장(10분) — 한 번 셈해 classes/{c}/readingRank/current에 적어 두고 여럿이 그대로 씀(선생님 요청) ──
// 학생 · 교사 모두 반 전체를 받음(선생님 결정). 아무도 안 보면 세지 않음.
function rankSnapshot(uid, xp) {
  return { uid, level: getReadingLevel(xp), featuredBadge: null, formula: READING_FORMULA,
    events: [{ date: today, xp }], xpDays: [{ date: today, xp }], totalXp: xp, badges: [], totalPages: 0,
    completedBooks: 0, reviewCount: 0, longestStreak: 0, streakRun: 0, lastReadDate: today, xpReachedOn: today };
}
// 학생 count명 — 1번이 가장 많이(count×10), 마지막이 가장 적게(10)
async function seedRankClass(classId, count) {
  const batch = db.batch();
  batch.set(db.doc(`classes/${classId}`), { createdBy: ids.teacher, readingEnabled: true, archived: false });
  for (let i = 1; i <= count; i += 1) {
    const uid = `${classId}-s${String(i).padStart(2, "0")}`;
    batch.set(db.doc(`users/${uid}`), { role: "student", realName: `순위${i}`, studentId: `5${String(i).padStart(4, "0")}` });
    batch.set(db.doc(`memberships/${uid}_${classId}`), { uid, classId });
    batch.set(db.doc(`classes/${classId}/readingMembers/${uid}`), rankSnapshot(uid, (count + 1 - i) * 10));
  }
  await batch.commit();
}
const kid = (classId, i) => ({ uid: `${classId}-s${String(i).padStart(2, "0")}`, roleClaim: null, db });
const savedRank = async (classId) => (await db.doc(`classes/${classId}/readingRank/current`).get());

test("반 순위 저장 — 10분 안에는 저장한 한 장 그대로(다시 안 셈) · 담당 교사가 지우면 다음 조회가 다시 셈", async () => {
  await seedRankClass("api-rank", 12);
  const teacher = principal("teacher");
  const first = await getReadingRankings(teacher, "api-rank", "weekly");
  assert.equal(first.rankings.length, 12);
  const saved = (await savedRank("api-rank")).data();
  assert.equal(Object.keys(saved.rows).length, 12);
  assert.equal(saved.leaseUntil, undefined); // '세는 중' 표시는 걷힘
  // 반 집계가 바뀌어도(학생이 기록함) 10분 안에는 저장한 순위 그대로 — 다시 세지 않음
  await db.doc("classes/api-rank/readingMembers/api-rank-s12").set(rankSnapshot("api-rank-s12", 999));
  const again = await getReadingRankings(teacher, "api-rank", "weekly");
  assert.equal(again.computedAt, first.computedAt);
  assert.equal(again.rankings[0].uid, "api-rank-s01");
  // 학생도 같은 한 장을 씀
  assert.equal((await getReadingRankings(kid("api-rank", 12), "api-rank", "weekly")).computedAt, first.computedAt);
  // 담당 교사가 지우면(사용 중지 · 반에서 빼기 · 탈퇴 뒤) 다음 조회가 지금 집계로 다시 셈
  assert.deepEqual(await resetReadingRankings(teacher, "api-rank"), { reset: true });
  assert.equal((await savedRank("api-rank")).exists, false);
  const fresh = await getReadingRankings(teacher, "api-rank", "weekly");
  assert.notEqual(fresh.computedAt, first.computedAt);
  assert.equal(fresh.rankings[0].uid, "api-rank-s12");
  // 지우기는 담당 교사 · 관리자만 — 그 반 학생 · 다른 반 사람 · 다른 선생님은 막음
  await assert.rejects(() => resetReadingRankings(kid("api-rank", 1), "api-rank"), (e) => e.status === 403);
  await assert.rejects(() => resetReadingRankings(principal("other"), "api-rank"), (e) => e.status === 403);
  await db.doc("users/api-teacher2").set({ role: "teacher", realName: "다른 선생님" });
  await assert.rejects(() => resetReadingRankings({ uid: "api-teacher2", roleClaim: null, db }, "api-rank"), (e) => e.status === 403);
  assert.equal((await savedRank("api-rank")).exists, true);
  await resetReadingRankings(principal("admin"), "api-rank");
  assert.equal((await savedRank("api-rank")).exists, false);
});

test("반 순위 저장 — 학생도 교사처럼 반 전체를 받음(10위 밖 학생 이름도) · 셋이 물어도 센 것은 한 번", async () => {
  await seedRankClass("api-all", 13);
  const low = await getReadingRankings(kid("api-all", 13), "api-all", "weekly");
  // 13명 모두 순위 차례로 — 가장 적게 읽은 본인이 13위
  const line = (res) => res.rankings.map((r) => [r.uid, r.rank, r.xp]);
  assert.deepEqual(line(low), Array.from({ length: 13 }, (_, i) => [`api-all-s${String(i + 1).padStart(2, "0")}`, i + 1, (13 - i) * 10]));
  assert.ok(JSON.stringify(low).includes("순위11"));
  // 줄마다 네 기간 경험치가 함께 — 기간 단추는 다시 묻지 않음 · 기준 시각(오후 6:30 기준)과 묻는 주기
  assert.equal(low.rankings[0].xpBy["all-time"], 130);
  assert.equal(low.refreshMs, 600000);
  // 상위 학생 · 교사도 같은 줄
  const high = await getReadingRankings(kid("api-all", 5), "api-all", "weekly");
  const all = await getReadingRankings(principal("teacher"), "api-all", "weekly");
  assert.deepEqual(line(high), line(low));
  assert.deepEqual(line(all), line(low));
  // 기간마다 따로 고른 줄(옛 people · periods)은 보내지 않음
  assert.deepEqual(Object.keys(low).sort(), ["computedAt", "period", "rankings", "refreshMs"]);
  // 셋이 물었지만 센 것은 한 번(같은 기준 시각)
  assert.equal(high.computedAt, low.computedAt);
  assert.equal(all.computedAt, low.computedAt);
});

test("반 순위 저장 — 여럿이 한꺼번에 물어도(처음 · 10분 지난 뒤) 한 요청만 세고 나머지는 그 결과를 받음", async () => {
  await seedRankClass("api-burst", 8);
  const ask = () => Promise.all(Array.from({ length: 8 }, (_, i) => getReadingRankings(kid("api-burst", i + 1), "api-burst", "weekly")));
  const answers = await ask();
  assert.equal(new Set(answers.map((a) => a.computedAt)).size, 1);
  assert.equal((await savedRank("api-burst")).data().leaseUntil, undefined);
  // 10분이 지난 것처럼 — 저장한 때를 11분 전으로
  await db.doc("classes/api-burst/readingRank/current").update({ computedAt: Timestamp.fromMillis(Date.now() - 11 * 60000) });
  const later = await ask();
  assert.equal(new Set(later.map((a) => a.computedAt)).size, 1);
  assert.notEqual(later[0].computedAt, answers[0].computedAt);
  // 다른 요청이 '세는 중'(30초 안)이면 기다렸다가 그 결과를 받음 — 끝내 안 오면 직전 순위
  await db.doc("classes/api-burst/readingRank/current").update({
    computedAt: Timestamp.fromMillis(Date.now() - 11 * 60000), leaseUntil: Timestamp.fromMillis(Date.now() + 30000) });
  const held = await getReadingRankings(kid("api-burst", 1), "api-burst", "weekly");
  assert.equal(Date.parse(held.computedAt) < Date.now() - 10 * 60000, true);
});

test("반 순위 저장 — 학생이 캐릭터를 바꾸면 저장한 순위의 그 줄만 곧바로 고침(다시 세지 않음)", async () => {
  await seedRankClass("api-look", 3);
  const before = await getReadingRankings(principal("teacher"), "api-look", "weekly");
  const me = kid("api-look", 2);
  const character = { number: 4, style: "animal" };
  assert.deepEqual(await saveReadingCharacter(me, { classId: "api-look", character }), { character });
  const after = await getReadingRankings(principal("teacher"), "api-look", "weekly");
  assert.equal(after.computedAt, before.computedAt);
  const rowOf = (uid) => after.rankings.find((r) => r.uid === uid);
  assert.deepEqual(rowOf(me.uid).character, character);
  assert.equal(rowOf(kid("api-look", 1).uid).character, null);
  // 저장한 순위가 없을 때도 캐릭터 저장은 그대로 됨
  await resetReadingRankings(principal("teacher"), "api-look");
  assert.deepEqual(await saveReadingCharacter(me, { classId: "api-look", character: { number: 5, style: "zodiac" } }), { character: { number: 5, style: "zodiac" } });
  assert.equal((await savedRank("api-look")).exists, false);
});

test("반 순위 저장 — 저장한 뒤 반에 들어온 학생은 1분이 지나면 본인을 넣어 다시 셈", async () => {
  await seedRankClass("api-late", 3);
  const first = await getReadingRankings(principal("teacher"), "api-late", "weekly");
  const late = { uid: "api-late-new", roleClaim: null, db };
  await db.doc("users/api-late-new").set({ role: "student", realName: "늦게온", studentId: "59999" });
  await db.doc("memberships/api-late-new_api-late").set({ uid: "api-late-new", classId: "api-late" });
  await db.doc("classes/api-late/readingMembers/api-late-new").set(rankSnapshot("api-late-new", 500));
  // 1분이 안 지났으면 저장한 것 그대로(본인 줄 없음)
  const soon = await getReadingRankings(late, "api-late", "weekly");
  assert.equal(soon.computedAt, first.computedAt);
  assert.equal(soon.rankings.some((r) => r.uid === "api-late-new"), false);
  // 1분이 지난 뒤 — 그 학생을 넣어 다시 셈
  await db.doc("classes/api-late/readingRank/current").update({ computedAt: Timestamp.fromMillis(Date.now() - 2 * 60000) });
  const later = await getReadingRankings(late, "api-late", "weekly");
  assert.notEqual(later.computedAt, first.computedAt);
  const mine = later.rankings.find((r) => r.uid === "api-late-new");
  assert.deepEqual([mine.rank, mine.xp], [1, 500]);
  // (서울 날짜가 바뀌면 10분 안이어도 다시 세는 것은 단위 시험이 봄 — tests/unit/readingJourney.test.mjs)
});

test("선생님의 책 정보 고치기 — 담당 교사만 · 그 반 학생의 책 정보만, 기록이 있어도 쪽수를 고치고 반 집계 · 광장 사본도 함께(선생님 요청)", async () => {
  const cls = "api-edit-class";
  const pupil = "api-edit-student";
  const stranger = "api-edit-other-teacher";
  const seed = db.batch();
  seed.set(db.doc(`classes/${cls}`), { createdBy: ids.teacher, readingEnabled: true, archived: false, plazaEnabled: true });
  seed.set(db.doc(`users/${pupil}`), { role: "student", realName: "책학생", studentId: "30101" });
  seed.set(db.doc(`users/${stranger}`), { role: "teacher", realName: "다른선생님" });
  seed.set(db.doc(`memberships/${pupil}_${cls}`), { uid: pupil, classId: cls });
  await seed.commit();
  const student = { uid: pupil, roleClaim: null, db };
  const teacher = principal("teacher");
  const book = "edit-book-0001";
  // 240쪽 책을 24쪽으로 잘못 적고 1~24쪽을 읽은 학생 — 완독 · 한 번에 완독의 '한 권의 책'까지
  await mutateReading(student, { classId: cls, requestId: book, action: { type: "addBook", title: "싯타르타", author: "헤르만헤세", totalPages: 24 } });
  const read = await mutateReading(student, { classId: cls, requestId: "edit-log-0001", action: { type: "addLog", bookId: book, date: today, startPage: 1, endPage: 24, notes: "한 번에 다 읽었어요.", rating: 5 } });
  assert.equal(read.summary.totalBooks, 1);
  assert.equal(read.state.reviews[0].fromLogId, "edit-log-0001");
  // 학생 본인은 기록이 생긴 책의 쪽수를 못 바꿈(그대로)
  await assert.rejects(() => mutateReading(student, { classId: cls, requestId: "edit-self-0001", action: { type: "updateBook", bookId: book, totalPages: 240 } }), /전체 쪽수/);

  const edit = { type: "updateBook", bookId: book, title: "싯다르타", author: "헤르만 헤세", totalPages: 240, status: "paused", activityId: "x1" };
  const fixed = await mutateReading(teacher, { classId: cls, requestId: "teacher-edit-0001", uid: pupil, action: edit });
  const saved = fixed.state.books[0];
  assert.deepEqual([saved.title, saved.author, saved.totalPages, saved.status, saved.activityId], ["싯다르타", "헤르만 헤세", 240, "reading", undefined]);
  assert.equal(fixed.summary.totalBooks, 0);
  assert.equal(fixed.state.reviews.length, 1);
  assert.equal(fixed.state.reviews[0].fromLogId, undefined);
  // 학생이 다시 읽어 와도 같은 값 · 반 집계(리더보드)와 책 광장 사본도 같은 트랜잭션에서 맞춤
  const mine = await getReading(student, cls);
  assert.equal(mine.state.books[0].title, "싯다르타");
  const member = (await db.doc(`classes/${cls}/readingMembers/${pupil}`).get()).data();
  assert.deepEqual([member.completedBooks, member.totalXp], [0, fixed.summary.xp]);
  const shelf = (await db.doc(`classes/${cls}/plazaShelves/${pupil}`).get()).data();
  assert.deepEqual([shelf.name, shelf.books[0].title, shelf.books[0].total, shelf.books[0].place], ["책학생", "싯다르타", 240, "stall"]);
  const receipt = (await db.doc(`users/${pupil}/readingRequests/teacher-edit-0001`).get()).data();
  assert.equal(receipt.by, ids.teacher);
  // 같은 요청은 한 번만 · 같은 식별자로 다른 내용은 거절
  assert.equal((await mutateReading(teacher, { classId: cls, requestId: "teacher-edit-0001", uid: pupil, action: edit })).replayed, true);
  await assert.rejects(() => mutateReading(teacher, { classId: cls, requestId: "teacher-edit-0001", uid: pupil, action: { ...edit, title: "다른 제목" } }), (e) => e.status === 409);
  // 기록한 마지막 쪽 아래로는 못 줄임
  await assert.rejects(() => mutateReading(teacher, { classId: cls, requestId: "teacher-edit-0002", uid: pupil, action: { type: "updateBook", bookId: book, totalPages: 20 } }), /24쪽까지/);
  // 책 정보 말고 다른 요청 · 다른 선생님 · 학생이 남의 책 · 반에 없는 학생은 거절
  await assert.rejects(() => mutateReading(teacher, { classId: cls, requestId: "teacher-log-0001", uid: pupil, action: { type: "addLog", bookId: book, date: today, startPage: 25, endPage: 30, notes: "대신 쓰기" } }), (e) => e.status === 403);
  await assert.rejects(() => mutateReading({ uid: stranger, roleClaim: null, db }, { classId: cls, requestId: "stranger-edit-0001", uid: pupil, action: edit }), (e) => e.status === 403);
  await assert.rejects(() => mutateReading(principal("student"), { classId: "api-class", requestId: "peer-edit-0001", uid: pupil, action: edit }), (e) => e.status === 403);
  await assert.rejects(() => mutateReading(teacher, { classId: cls, requestId: "teacher-edit-0003", uid: ids.other, action: edit }), (e) => e.code === "reading/not-member");
  // 관리자도 고침
  const admin = await mutateReading(principal("admin"), { classId: cls, requestId: "admin-edit-0001", uid: pupil, action: { type: "updateBook", bookId: book, totalPages: 24 } });
  assert.equal(admin.summary.totalBooks, 1);
  assert.equal((await getReading(student, cls)).state.logs.length, 1);
});

test("레벨 옷 — 프로필의 독서 레벨(readingLevel)은 서버가 맞춤: 책 나눔을 열 때 한 번 · 저장해 바뀌면 · 선생님이 책 정보를 고쳐 바뀌면, 선생님은 안 적음", async () => {
  const cls = "api-level-class";
  const pupil = "api-level-student";
  const seed = db.batch();
  seed.set(db.doc(`classes/${cls}`), { createdBy: ids.teacher, readingEnabled: true, archived: false });
  seed.set(db.doc(`users/${pupil}`), { role: "student", realName: "레벨학생", studentId: "30109" });
  seed.set(db.doc(`memberships/${pupil}_${cls}`), { uid: pupil, classId: cls });
  await seed.commit();
  const student = { uid: pupil, roleClaim: null, db };
  const level = async () => (await db.doc(`users/${pupil}`).get()).data().readingLevel;
  // 이 칸이 생기기 전의 학생 — 책 나눔을 처음 열 때 한 번 적음
  assert.equal(await level(), undefined);
  await getReading(student, cls);
  assert.equal(await level(), 1);
  // 책을 다 읽어 레벨이 오르면 그 저장에서 함께(Lv.1 → Lv.3)
  await mutateReading(student, { classId: cls, requestId: "level-book-0001", action: { type: "addBook", title: "백 쪽 책", author: "지은이", totalPages: 100 } });
  const read = await mutateReading(student, { classId: cls, requestId: "level-log-0001", action: { type: "addLog", bookId: "level-book-0001", date: today, startPage: 1, endPage: 100, notes: "다 읽었어요" } });
  assert.equal(read.summary.level, 3);
  assert.equal(await level(), 3);
  // 선생님이 쪽수를 고쳐 완독이 풀리면 레벨도 함께 내려감(옷도 돌아감 — Lv.3 → Lv.2)
  const fixed = await mutateReading(principal("teacher"), { classId: cls, requestId: "level-teacher-0001", uid: pupil, action: { type: "updateBook", bookId: "level-book-0001", totalPages: 300 } });
  assert.equal(fixed.summary.level, 2);
  assert.equal(await level(), 2);
  // 어긋난 값(손으로 바꿈 · 셈이 바뀜)은 책 나눔을 열 때 다시 맞춤 · 같으면 다시 쓰지 않음
  await db.doc(`users/${pupil}`).update({ readingLevel: 9 });
  await getReading(student, cls);
  assert.equal(await level(), 2);
  const stamp = (await db.doc(`users/${pupil}`).get()).updateTime.toMillis();
  await getReading(student, cls);
  assert.equal((await db.doc(`users/${pupil}`).get()).updateTime.toMillis(), stamp);
  // 선생님 · 관리자는 적지 않음(늘 Lv.10 옷 — 선생님 결정)
  await getReading(principal("teacher"), cls);
  await getReading(principal("admin"), cls);
  assert.equal((await db.doc(`users/${ids.teacher}`).get()).data().readingLevel, undefined);
  assert.equal((await db.doc(`users/${ids.admin}`).get()).data().readingLevel, undefined);
});
