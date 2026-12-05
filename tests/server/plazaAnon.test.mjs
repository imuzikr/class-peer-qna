// 책 광장 — 익명 · 모든 반 함께(lib/server/readingService.js의 feed · book · nicks · nameMode, 열쇠는 lib/server/plazaAlias.js).
// 선생님 요청 · 2026년 12월: 익명인 반의 학생에게는 서버가 걸러서 건네는 것만 가고, 거기에 **계정 번호 · 실명 · 학번 · 반 ·
// 진짜 책 번호가 없어야** 합니다. 댓글은 책의 열쇠로 달고, 선생님은 지금처럼 실명으로 봅니다.
// Auth · Firestore 에뮬레이터에서 진짜 트랜잭션으로 봅니다(tests/server/README.md).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { forgetPlazaReadCache, mutateReading, plazaAction } from "../../lib/server/readingService.js";
import { openPlazaKey, plazaSecret, sealPlazaKey } from "../../lib/server/plazaAlias.js";

const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID || "demo-reading-api";
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || !projectId.startsWith("demo-")) {
  throw new Error("Use both emulators and a demo- project; production execution is forbidden.");
}
const seedApp = initializeApp({ projectId }, "plaza-anon-test-seed");
const db = getFirestore(seedApp);
// 가 · 나 — 같은 선생님의 두 반(익명), 다 — 같은 선생님의 실명 반, 라 — 다른 선생님의 익명 반
const A = "anon-class-a";
const B = "anon-class-b";
const REAL = "anon-class-real";
const OTHER = "anon-class-other";
const ids = { a1: "anon-a1", a2: "anon-a2", b1: "anon-b1", r1: "anon-r1", o1: "anon-o1", teacher: "anon-teacher", other: "anon-other-teacher" };
const names = { a1: "김하나", a2: "이두리", b1: "박세찬", r1: "최네모", o1: "정다섯" };
const sids = { a1: "30101", a2: "30102", b1: "30201", r1: "30301", o1: "40101" };
const who = (kind) => ({ uid: ids[kind], roleClaim: null, db });
const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const send = (kind, classId, requestId, action) => mutateReading(who(kind), { classId, requestId, action });
const act = (kind, classId, payload) => plazaAction(who(kind), { classId, ...payload });
// 학생에게 건넨 것에 들어 있으면 안 되는 글자들
const SECRETS = [...Object.values(ids), ...Object.values(names), ...Object.values(sids), A, B, REAL, OTHER, "anon-book-a1", "anon-book-b1", "가 반", "나 반"];
const leaks = (value) => { const text = JSON.stringify(value); return SECRETS.filter((s) => text.includes(s)); };

before(async () => {
  const response = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(response.ok, true);
  const batch = db.batch();
  const cls = (id, name, teacher, extra = {}) => batch.set(db.doc(`classes/${id}`), { name, createdBy: ids[teacher], readingEnabled: true, plazaEnabled: true, archived: false, ...extra });
  cls(A, "가 반", "teacher");
  cls(B, "나 반", "teacher");
  cls(REAL, "다 반", "teacher");
  cls(OTHER, "라 반", "other", { plazaNameMode: "anon", plazaScope: "all" });
  for (const k of Object.keys(names)) batch.set(db.doc(`users/${ids[k]}`), { role: "student", realName: names[k], studentId: sids[k] });
  batch.set(db.doc(`users/${ids.teacher}`), { role: "teacher", realName: "담임 교사" });
  batch.set(db.doc(`users/${ids.other}`), { role: "teacher", realName: "옆 반 교사" });
  const join = (k, c) => batch.set(db.doc(`memberships/${ids[k]}_${c}`), { uid: ids[k], classId: c });
  join("a1", A); join("a2", A); join("b1", B); join("r1", REAL); join("o1", OTHER);
  await batch.commit();
  // 저마다 책 한 권과 발자국 — 아직 실명 · 반별(고르기 전)
  for (const [k, c] of [["a1", A], ["a2", A], ["b1", B], ["o1", OTHER]]) {
    await send(k, c, `anon-book-${k}`, { type: "addBook", title: `${names[k]}의 책`, author: "지은이", totalPages: 40 });
    await send(k, c, `anon-log-${k}-1`, { type: "addLog", bookId: `anon-book-${k}`, date: today, startPage: 1, endPage: 10, notes: `${k}의 첫 발자국 감상` });
  }
});
after(async () => { await deleteApp(seedApp); });

test("열쇠 — 같은 책은 늘 같은 열쇠 · 풀면 그 책 · 고친 열쇠는 풀리지 않는다", async () => {
  const secret = await plazaSecret(db);
  const target = { classId: A, uid: ids.a1, bookId: "anon-book-a1" };
  const key = sealPlazaKey(secret, target);
  assert.equal(key, sealPlazaKey(secret, target));
  assert.deepEqual(openPlazaKey(secret, key), target);
  assert.notEqual(key, sealPlazaKey(secret, { ...target, bookId: "anon-book-a2" }));
  assert.equal(leaks(key).length, 0);
  const broken = `${key.slice(0, -2)}${key.endsWith("AA") ? "BB" : "AA"}`;
  assert.equal(openPlazaKey(secret, broken), null);
  assert.equal(openPlazaKey(secret, "a"), null);
  assert.equal(openPlazaKey(secret, 12), null);
  // 서버만 읽는 문서에 한 번 만들어 둔다
  assert.match((await db.doc("config/plazaAlias").get()).data().secret, /^[0-9a-f]{64}$/);
});

test("고르기 전(실명) — 익명 목록은 건네지 않고, 댓글은 지금처럼 계정 번호로 단다", async () => {
  assert.deepEqual(await act("a2", A, { action: "feed" }), { anon: false });
  await assert.rejects(() => act("a2", A, { action: "book", bookId: "anon-book-a2" }), (e) => e.code === "reading/plaza-not-anon");
  const saved = await act("a2", A, { action: "comment", ownerUid: ids.a1, bookId: "anon-book-a1", text: "실명일 때 단 댓글이에요", requestId: "anon-cmt-real-1" });
  assert.equal(saved.comment.name, "이두리");
});

test("이름 표시 정하기 — 담당 교사만 · 아직 안 고른 반은 글이 있어도 한 번 고른다 · 고른 뒤에는 글이 있으면 못 바꾼다", async () => {
  await assert.rejects(() => act("a1", A, { action: "nameMode", mode: "anon" }), (e) => e.status === 403);
  await assert.rejects(() => act("other", A, { action: "nameMode", mode: "anon" }), (e) => e.status === 403);
  await assert.rejects(() => act("teacher", A, { action: "nameMode", mode: "secret" }), (e) => e.status === 400);
  // 실명 반(다 반)은 따로 두려고 먼저 실명으로 적어 둔다 — 그 반은 이미 고른 반이 된다
  await db.doc(`classes/${REAL}`).update({ plazaNameMode: "real" });
  // 가 · 나 반은 글이 있어도 처음 고르는 것이라 받고, 다 반은 이미 고른 반이지만 글이 없어 함께 바뀐다
  const done = await act("teacher", A, { action: "nameMode", mode: "anon" });
  assert.equal(done.mode, "anon");
  assert.equal(done.changed, 3);
  // → 시험을 위해 다 반만 다시 실명으로(직접)
  const after1 = await Promise.all([A, B, REAL].map(async (c) => (await db.doc(`classes/${c}`).get()).data().plazaNameMode));
  assert.deepEqual(after1, ["anon", "anon", "anon"]);
  await db.doc(`classes/${REAL}`).update({ plazaNameMode: "real" });
  // 다른 선생님의 반은 건드리지 않는다
  assert.equal((await db.doc(`classes/${OTHER}`).get()).data().plazaNameMode, "anon");
  // 이제 가 · 나 반에는 글이 있다 — 실명으로 되돌릴 수 없다(익명으로 쓴 글이 드러나지 않게)
  await assert.rejects(() => act("teacher", A, { action: "nameMode", mode: "real" }), (e) => e.status === 409 && e.code === "reading/plaza-name-locked" && /가 반/.test(e.message));
  assert.equal((await db.doc(`classes/${A}`).get()).data().plazaNameMode, "anon");
});

test("익명 · 반별 — 학생이 받는 목록에는 별명과 열쇠뿐이고, 같은 반의 책만 온다", async () => {
  const feed = await act("a2", A, { action: "feed" });
  assert.equal(feed.anon, true);
  assert.equal(feed.scope, "class");
  assert.equal(feed.shelves.length, 2);
  // 내 책 한 권 — 진짜 책 번호는 나에게만
  const mine = feed.shelves.filter((s) => s.mine);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].bookId, "anon-book-a2");
  const friend = feed.shelves.find((s) => !s.mine);
  assert.equal("bookId" in friend, false);
  assert.match(friend.nick.name, /\S+ \S+/);
  assert.equal(friend.books[0].id, "book");
  assert.equal(friend.books[0].title, "김하나의 책");   // 책 제목은 학생이 적은 글 — 그대로 보입니다(이 시험에서는 이름이 든 제목)
  assert.equal(friend.counts.book, 1);
  // 제목을 빼고 보면 계정 번호 · 실명 · 학번 · 반 · 책 번호가 어디에도 없다
  const stripped = feed.shelves.filter((s) => !s.mine).map((s) => ({ ...s, books: s.books.map((b) => ({ ...b, title: "" })) }));
  assert.deepEqual(leaks(stripped), []);
  // 반 밖 학생 · 다른 선생님 반의 학생은 받지 못한다
  await assert.rejects(() => act("b1", A, { action: "feed" }), (e) => e.status === 403);
  await assert.rejects(() => act("o1", A, { action: "feed" }), (e) => e.status === 403);
});

test("익명 — 책 한 권과 댓글: 별명 · '글쓴이' · 내 것 표시만, 달라진 것이 없으면 '그대로'", async () => {
  const feed = await act("a2", A, { action: "feed" });
  const key = feed.shelves.find((s) => !s.mine).uid;
  const view = await act("a2", A, { action: "book", key });
  assert.equal(view.key, key);
  assert.equal(view.book.logs.length, 1);
  assert.equal(view.book.logs[0].notes, "a1의 첫 발자국 감상");
  assert.equal(view.book.logs[0].id, "log0");
  assert.equal(view.book.mine, false);
  assert.equal(view.comments.length, 1);
  assert.equal(view.comments[0].mine, true);          // 실명일 때 내가 단 댓글
  assert.equal(view.comments[0].owner, false);
  assert.equal(view.comments[0].studentId, "");
  assert.notEqual(view.comments[0].name, "이두리");
  assert.deepEqual(leaks({ ...view, book: { ...view.book, title: "" } }), []);
  // 같은 판이면 다시 보내지 않는다(30초마다 묻는 값싼 답)
  assert.deepEqual(await act("a2", A, { action: "book", key, rev: view.rev }), { key, rev: view.rev, same: true });
  // 책 주인이 제 책을 열면 — 책 번호로도 열리고, 내 책 표시
  const own = await act("a1", A, { action: "book", bookId: "anon-book-a1" });
  assert.equal(own.key, key);
  assert.equal(own.book.mine, true);
  assert.equal(own.comments[0].mine, false);
  // 남의 책 번호로는 못 연다(내 책 번호로만) · 엉뚱한 열쇠도
  assert.equal((await act("a2", A, { action: "book", bookId: "anon-book-a1" })).book, null);
  await assert.rejects(() => act("a2", A, { action: "book", key: "a-not-a-key" }), (e) => e.status === 400);
});

test("익명 — 댓글은 열쇠로만 달고, 답에도 계정 번호가 없다 · 고치기 · 지우기 · 책 주인은 '글쓴이'", async () => {
  const key = (await act("a2", A, { action: "feed" })).shelves.find((s) => !s.mine).uid;
  // 계정 번호로 다는 옛 길은 익명인 반의 학생에게 닫힌다
  await assert.rejects(() => act("a2", A, { action: "comment", ownerUid: ids.a1, bookId: "anon-book-a1", text: "옛 길로 달기", requestId: "anon-cmt-old-01" }), (e) => e.status === 400 || e.status === 403 || e.status === 409);
  const saved = await act("a2", A, { action: "comment", key, text: "열쇠로 단 댓글이에요. 재미있게 읽었어!", requestId: "anon-cmt-key-01" });
  assert.deepEqual(leaks(saved), []);
  assert.equal(saved.comment.id, "anon-cmt-key-01");
  // 책 주인의 답글
  await act("a1", A, { action: "comment", key, text: "읽어 줘서 고마워!", requestId: "anon-cmt-own-01" });
  // 선생님 댓글 — 선생님은 지금처럼 계정 번호로
  await act("teacher", A, { action: "comment", ownerUid: ids.a1, bookId: "anon-book-a1", text: "둘 다 잘 읽었어요.", requestId: "anon-cmt-tch-01" });
  let view = await act("a2", A, { action: "book", key });
  assert.equal(view.comments.length, 4);
  const [first, second, ownerRow, teacherRow] = view.comments;
  assert.equal(first.name, second.name);                 // 같은 사람은 그 책에서 같은 별명
  assert.equal(ownerRow.owner, true);
  assert.equal(ownerRow.name, view.book.nick.name);      // 글쓴이는 책의 별명 그대로
  assert.notEqual(first.name, ownerRow.name);
  assert.equal(teacherRow.byTeacher, true);
  assert.equal(teacherRow.name, "선생님");
  assert.deepEqual(leaks({ ...view, book: { ...view.book, title: "" } }), []);
  // 고치기 — 쓴 사람만
  await assert.rejects(() => act("a1", A, { action: "editComment", commentId: "anon-cmt-key-01", text: "남이 고치기", key }), (e) => e.status === 403);
  const edited = await act("a2", A, { action: "editComment", commentId: "anon-cmt-key-01", text: "열쇠로 단 댓글을 고쳤어요.", key });
  assert.deepEqual(leaks(edited), []);
  view = await act("a2", A, { action: "book", key });
  assert.equal(view.comments.find((c) => c.id === "anon-cmt-key-01").text, "열쇠로 단 댓글을 고쳤어요.");
  assert.equal(view.comments.find((c) => c.id === "anon-cmt-key-01").edits, 1);
  // 지우기
  await act("a2", A, { action: "deleteComment", commentId: "anon-cmt-key-01", key });
  view = await act("a2", A, { action: "book", key });
  assert.equal(view.comments.length, 3);
  // 목록의 댓글 수도 따라간다
  assert.equal((await act("a2", A, { action: "feed" })).shelves.find((s) => s.uid === key).counts.book, 3);
  // 선생님이 읽는 원본에는 실명 · 학번이 그대로(댓글 이력도)
  const raw = (await db.doc(`classes/${A}/plazaComments/anon-cmt-own-01`).get()).data();
  assert.equal(raw.name, "김하나");
  assert.equal(raw.studentId, "30101");
});

test("[교사] 학생 화면의 별명을 함께 본다 — 서버가 학생에게 건넨 별명과 같다", async () => {
  const key = (await act("a2", A, { action: "feed" })).shelves.find((s) => !s.mine).uid;
  const view = await act("a2", A, { action: "book", key });
  const nicks = await act("teacher", A, { action: "nicks", ownerUid: ids.a1, bookId: "anon-book-a1", uids: [ids.a2, ids.a1] });
  assert.deepEqual(nicks.owner, view.book.nick);
  assert.equal(nicks.writers[ids.a2].name, view.comments[0].name);
  await assert.rejects(() => act("a2", A, { action: "nicks", ownerUid: ids.a1, bookId: "anon-book-a1", uids: [] }), (e) => e.status === 403);
});

test("모든 반 함께 — 같은 선생님의 익명 반끼리만 합쳐지고, 다른 반 책에 단 댓글은 그 책의 반에 적힌다", async () => {
  await db.doc(`classes/${A}`).update({ plazaScope: "all" });
  await db.doc(`classes/${B}`).update({ plazaScope: "all" });
  // 접근 확인 · 반 목록을 45초 기억하므로(운영에서는 범위를 바꾼 뒤 길어야 45초 뒤에 학생 목록에 반영), 시험에서는 기억을 비운다
  forgetPlazaReadCache();
  const feed = await act("a2", A, { action: "feed" });
  assert.equal(feed.scope, "all");
  assert.equal(feed.classes, 2);                 // 실명인 다 반 · 다른 선생님의 라 반은 빠진다
  assert.equal(feed.shelves.length, 3);
  const titles = feed.shelves.map((s) => s.books[0].title).sort();
  assert.deepEqual(titles, ["김하나의 책", "박세찬의 책", "이두리의 책"]);
  const stripped = feed.shelves.filter((s) => !s.mine).map((s) => ({ ...s, books: s.books.map((b) => ({ ...b, title: "" })) }));
  assert.deepEqual(leaks(stripped), []);
  // 나 반 학생의 책에 가 반 학생이 댓글을 단다
  const bKey = feed.shelves.find((s) => s.books[0].title === "박세찬의 책").uid;
  const saved = await act("a2", A, { action: "comment", key: bKey, text: "다른 반 친구의 책도 재미있게 읽었어요!", requestId: "anon-cmt-x-001" });
  assert.deepEqual(leaks(saved), []);
  assert.equal((await db.doc(`classes/${A}/plazaComments/anon-cmt-x-001`).get()).exists, false);
  const raw = (await db.doc(`classes/${B}/plazaComments/anon-cmt-x-001`).get()).data();
  assert.equal(raw.uid, ids.a2);
  assert.equal(raw.name, "이두리");
  assert.equal(raw.fromClass, A);
  // 책 주인(나 반)이 제 반에서 보면 댓글이 보이고, 별명뿐이다
  const own = await act("b1", B, { action: "book", bookId: "anon-book-b1" });
  assert.equal(own.comments.length, 1);
  assert.equal(own.comments[0].mine, false);
  assert.deepEqual(leaks({ ...own, book: { ...own.book, title: "" } }), []);
  // 다른 선생님 반의 학생 — 열쇠를 알아도 못 연다 · 댓글도 못 단다
  const none = await act("o1", OTHER, { action: "book", key: bKey });
  assert.equal(none.book, null);
  await assert.rejects(() => act("o1", OTHER, { action: "comment", key: bKey, text: "다른 선생님 반에서 달기", requestId: "anon-cmt-o-001" }), (e) => e.status >= 400);
  // 실명 반의 학생도 못 연다
  await assert.rejects(() => act("r1", REAL, { action: "book", key: bKey }), (e) => e.code === "reading/plaza-not-anon");
  // 범위를 반별로 되돌리면 다른 반의 책은 다시 안 보인다
  await db.doc(`classes/${A}`).update({ plazaScope: "class" });
  await db.doc(`classes/${B}`).update({ plazaScope: "class" });
  forgetPlazaReadCache();
  assert.equal((await act("a2", A, { action: "feed" })).shelves.length, 2);
  assert.equal((await act("a2", A, { action: "book", key: bKey })).book, null);
});

test("새로 쓴 글이 익명 목록에 따라온다 — 저장 뒤 묶음의 그 학생 줄만 고친다", async () => {
  const before = (await db.doc(`classes/${A}/readingRank/plazaFeed`).get()).data();
  assert.ok(before.shelves[ids.a1]);
  await send("a1", A, "anon-log-a1-2", { type: "addLog", bookId: "anon-book-a1", date: today, startPage: 11, endPage: 20, notes: "둘째 발자국 — 묶음이 따라오는지" });
  const feed = await act("a2", A, { action: "feed" });
  const row = feed.shelves.find((s) => !s.mine);
  assert.equal(row.books[0].logs, 2);
  assert.equal(row.books[0].read, 20);
  const view = await act("a2", A, { action: "book", key: row.uid });
  assert.equal(view.book.logs.length, 2);
});

test("새 학기 — 글이 하나도 없는 반들만 남으면 이름 표시를 다시 고른다", async () => {
  // 지난 반을 보관하고 새 반을 만든다(익명 그대로 물려받음)
  await db.doc(`classes/${A}`).update({ archived: true });
  await db.doc(`classes/${B}`).update({ archived: true });
  await db.doc("classes/anon-class-new").set({ name: "새 반", createdBy: ids.teacher, readingEnabled: true, plazaEnabled: true, archived: false, plazaNameMode: "anon", plazaScope: "all" });
  const result = await act("teacher", "anon-class-new", { action: "nameMode", mode: "real" });
  assert.equal(result.mode, "real");
  const fresh = (await db.doc("classes/anon-class-new").get()).data();
  assert.equal(fresh.plazaNameMode, "real");
  assert.equal(fresh.plazaScope, "class");        // 실명이면 '모든 반 함께'도 풀린다
  // 보관한 반은 그때 정한 대로 남는다(되살려도 익명)
  assert.equal((await db.doc(`classes/${A}`).get()).data().plazaNameMode, "anon");
});
