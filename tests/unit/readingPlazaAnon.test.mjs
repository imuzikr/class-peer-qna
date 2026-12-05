// 책 광장 — 익명(별명) 셈과 이름 표시 · 함께 읽기 범위(lib/readingPlazaAnon.js · lib/reading.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { PLAZA_ANON_BOOK, PLAZA_NICK_COUNT, anonBook, anonComment, anonEntry, anonShelf, plazaDemoSeed, plazaNick, plazaNickLabel, plazaThreadNicks } from "../../lib/readingPlazaAnon.js";
import { featuresForNewClass, plazaAnon, plazaNameChosen, plazaNameMode, plazaScope, plazaShareGroup, teacherPlazaShareSettings } from "../../lib/reading.js";
import { plazaFriends, plazaItems, plazaNameLabel } from "../../lib/readingPlaza.js";

test("별명 — 같은 씨앗이면 늘 같고, 범위를 벗어난 씨앗도 받는다", () => {
  assert.deepEqual(plazaNick(7), plazaNick(7));
  assert.deepEqual(plazaNick(7), plazaNick(7 + PLAZA_NICK_COUNT));
  assert.deepEqual(plazaNick(-1), plazaNick(PLAZA_NICK_COUNT - 1));
  assert.deepEqual(plazaNick("x"), plazaNick(0));
  const all = new Set(Array.from({ length: PLAZA_NICK_COUNT }, (_, i) => plazaNick(i).name));
  assert.equal(all.size, PLAZA_NICK_COUNT);   // 겹치는 별명이 없다
  for (let i = 0; i < PLAZA_NICK_COUNT; i += 1) assert.match(plazaNick(i).name, /^\S.* \S+$/);
  assert.equal(plazaNickLabel(plazaNick(0)), `${plazaNick(0).emoji} ${plazaNick(0).name}`);
  assert.equal(plazaNickLabel(null), "익명의 독자");
});

test("댓글 줄의 별명 — 글쓴이는 책의 별명 · 겹치면 다음 자리로 · 같은 사람은 한 자리", () => {
  const nicks = plazaThreadNicks({ ownerUid: "owner", ownerSeed: 5, writers: [{ uid: "a", seed: 5 }, { uid: "b", seed: 5 }, { uid: "a", seed: 99 }, { uid: "owner", seed: 42 }] });
  assert.equal(nicks.get("owner"), 5);
  assert.equal(nicks.get("a"), 6);
  assert.equal(nicks.get("b"), 7);
  assert.equal(nicks.size, 3);
  assert.equal(new Set(nicks.values()).size, 3);
  // 끝 자리에서 겹치면 처음으로 돌아간다
  const wrap = plazaThreadNicks({ ownerUid: "o", ownerSeed: PLAZA_NICK_COUNT - 1, writers: [{ uid: "a", seed: PLAZA_NICK_COUNT - 1 }] });
  assert.equal(wrap.get("a"), 0);
});

test("체험반의 씨앗 — 글자가 같으면 같고 다르면 (거의) 다르다", () => {
  assert.equal(plazaDemoSeed("book", "c", "u", "b"), plazaDemoSeed("book", "c", "u", "b"));
  assert.notEqual(plazaDemoSeed("book", "c", "u", "b1"), plazaDemoSeed("book", "c", "u", "b2"));
  assert.ok(Number.isInteger(plazaDemoSeed("가", "나")) && plazaDemoSeed("가", "나") >= 0);
});

const ENTRY = {
  id: "real-book-id", title: "바람의 도서관", author: "지은이", cover: "https://example.com/c.jpg", total: 100, read: 40, status: "reading", place: "stall",
  rating: null, last: "2026-12-01T00:00:00.000Z", logs: 3, lastDate: "2026-12-01", excerpt: "발췌", previews: { stall: { last: "2026-12-01T00:00:00.000Z", excerpt: "발췌" }, shelf: null },
  uid: "real-uid", name: "김하나", studentId: "30101", secret: "새면 안 되는 칸",
};

test("익명으로 내보내는 것 — 적어 둔 칸만 옮기고, 책 번호 · 계정 번호 · 이름 · 학번은 싣지 않는다", () => {
  const entry = anonEntry(ENTRY);
  assert.equal(entry.id, PLAZA_ANON_BOOK);
  assert.equal(entry.title, "바람의 도서관");
  const shelf = anonShelf({ key: "aKEY", nick: plazaNick(3), mine: false, entry: ENTRY, comments: 2 });
  assert.equal(shelf.uid, "aKEY");
  assert.equal(shelf.id, "aKEY");
  assert.equal(shelf.studentId, "");
  assert.deepEqual(shelf.counts, { [PLAZA_ANON_BOOK]: 2 });
  for (const value of [entry, shelf]) {
    const text = JSON.stringify(value);
    for (const leak of ["real-book-id", "real-uid", "김하나", "30101", "새면 안 되는 칸"]) assert.equal(text.includes(leak), false, leak);
  }
  assert.equal(anonShelf({ key: "", nick: plazaNick(1), entry: ENTRY }), null);
  assert.equal(anonEntry(null), null);
  // 이상한 표지 주소 · 상태는 걸러 낸다
  assert.equal(anonEntry({ ...ENTRY, cover: "javascript:alert(1)" }).cover, null);
  assert.equal(anonEntry({ ...ENTRY, status: "hacked" }).status, "reading");
});

test("익명 책 · 댓글 — 발자국 번호를 다시 매기고, 댓글에는 별명 · 글쓴이 · 내 것 표시만", () => {
  const book = anonBook({
    ...ENTRY, uid: "real-uid", bookId: "real-book-id", logCount: 2, comments: 1,
    logs: [{ id: "real-log-1", date: "2026-12-01", startPage: 1, endPage: 10, notes: "첫 발자국", createdAt: "2026-12-01T00:00:00.000Z", uid: "real-uid" }, { id: "real-log-2", date: "2026-12-02", startPage: 11, endPage: 20, notes: "둘째" }],
    review: { text: "감상", rating: 4, createdAt: "2026-12-03T00:00:00.000Z", updatedAt: null, uid: "real-uid" },
  }, { key: "aKEY", nick: plazaNick(9), mine: true });
  assert.deepEqual(book.logs.map((l) => l.id), ["log0", "log1"]);
  assert.equal(book.mine, true);
  assert.equal(book.bookId, PLAZA_ANON_BOOK);
  assert.equal(book.review.text, "감상");
  const text = JSON.stringify(book);
  for (const leak of ["real-book-id", "real-uid", "real-log-1", "김하나", "30101"]) assert.equal(text.includes(leak), false, leak);

  const nicks = plazaThreadNicks({ ownerUid: "owner", ownerSeed: 9, writers: [{ uid: "w", seed: 20 }] });
  const mine = anonComment({ id: "c1", uid: "w", name: "이두리", studentId: "30102", ownerUid: "owner", bookId: "real-book-id", book: "owner_real-book-id", text: "댓글", at: 1000, edits: 1, editedAt: 2000 }, { viewer: "w", ownerUid: "owner", nicks });
  assert.deepEqual(mine, { id: "c1", anon: true, mine: true, owner: false, byTeacher: false, nick: plazaNick(20), name: plazaNick(20).name, studentId: "", text: "댓글", at: 1000, edits: 1, editedAt: 2000 });
  const owner = anonComment({ id: "c2", uid: "owner", name: "김하나", text: "답글", at: 3000 }, { viewer: "w", ownerUid: "owner", nicks });
  assert.equal(owner.owner, true);
  assert.equal(owner.mine, false);
  assert.deepEqual(owner.nick, plazaNick(9));
  const teacher = anonComment({ id: "c3", uid: "t", name: "선생님", byTeacher: true, text: "잘했어요", at: 4000 }, { viewer: "w", ownerUid: "owner", nicks });
  assert.equal(teacher.name, "선생님");
  assert.equal(teacher.nick, null);
  assert.equal(JSON.stringify([mine, owner, teacher]).includes("owner"), true);   // 'owner' 칸 이름(참 · 거짓)만
  for (const leak of ["이두리", "김하나", "30102", "real-book-id", '"uid"']) assert.equal(JSON.stringify([mine, owner, teacher]).includes(leak), false, leak);
});

test("화면의 목록 셈 — 익명 한 장을 그대로 받고(별명 이름표 · 내 책), 선생님의 '모든 반 함께'는 반을 붙인다", () => {
  const shelves = [
    anonShelf({ key: "aK1", nick: plazaNick(1), mine: true, entry: ENTRY, comments: 0 }),
    anonShelf({ key: "aK2", nick: plazaNick(2), mine: false, entry: { ...ENTRY, last: "2026-11-01T00:00:00.000Z" }, comments: 4 }),
  ];
  const { week, earlier } = plazaItems(shelves, { place: "stall", now: new Date("2026-12-02T03:00:00.000Z") });
  const rows = [...week, ...earlier];
  assert.equal(rows.length, 2);
  assert.equal(rows[0].uid, "aK1");
  assert.equal(rows[0].mine, true);
  assert.equal(rows[0].id, PLAZA_ANON_BOOK);
  assert.equal(rows[1].comments, 4);
  assert.equal(plazaNameLabel(rows[1]), plazaNickLabel(plazaNick(2)));
  // 선생님 — 반마다의 목록을 모으면 같은 학생 · 같은 책 번호라도 열쇠가 겹치지 않고, 학생별 고르개는 한 줄로 모인다
  const real = (classId, className) => ({ id: `${classId}:u1`, uid: "u1", name: "김하나", studentId: "30101", classId, className, books: [ENTRY], counts: {} });
  const teacher = plazaItems([real("c1", "가 반"), real("c2", "나 반")], { place: "stall", now: new Date("2026-12-02T03:00:00.000Z") });
  const keys = [...teacher.week, ...teacher.earlier].map((r) => r.key);
  assert.equal(new Set(keys).size, 2);
  assert.equal([...teacher.week, ...teacher.earlier][0].className.endsWith("반"), true);
  assert.deepEqual(plazaFriends([real("c1", "가 반"), real("c2", "나 반")]).map((f) => [f.uid, f.stall]), [["u1", 2]]);
});

const cls = (id, extra = {}) => ({ id, name: id, createdBy: "t1", readingEnabled: true, plazaEnabled: true, archived: false, ...extra });

test("이름 표시 · 함께 읽기 범위 — 고르기 전에는 실명 · '모든 반 함께'는 익명일 때만", () => {
  assert.equal(plazaNameChosen(cls("a")), false);
  assert.equal(plazaNameMode(cls("a")), "real");
  assert.equal(plazaNameMode(cls("a", { plazaNameMode: "nope" })), "real");
  assert.equal(plazaAnon(cls("a", { plazaNameMode: "anon" })), true);
  assert.equal(plazaAnon(cls("a", { plazaNameMode: "anon", plazaEnabled: false })), false);   // 광장을 끈 반
  assert.equal(plazaScope(cls("a", { plazaNameMode: "real", plazaScope: "all" })), "class");
  assert.equal(plazaScope(cls("a", { plazaNameMode: "anon", plazaScope: "all" })), "all");
  assert.equal(plazaScope(cls("a", { plazaNameMode: "anon" })), "class");
});

test("함께 읽는 반들 — 같은 선생님의 익명 · '모든 반 함께' · 광장을 켠 운영 중인 반만", () => {
  const all = { plazaNameMode: "anon", plazaScope: "all" };
  const classes = [cls("a", all), cls("b", all), cls("c", { plazaNameMode: "anon" }), cls("d", { ...all, archived: true }), cls("e", { ...all, createdBy: "t2" }), cls("f", { ...all, plazaEnabled: false }), cls("g", { plazaNameMode: "real", plazaScope: "all" })];
  assert.deepEqual(plazaShareGroup(classes[0], classes).map((c) => c.id), ["a", "b"]);
  assert.deepEqual(plazaShareGroup(classes[2], classes).map((c) => c.id), ["c"]);   // 반별
  assert.deepEqual(plazaShareGroup(classes[6], classes).map((c) => c.id), ["g"]);   // 실명
  assert.deepEqual(plazaShareGroup(classes[5], classes), []);                        // 광장을 끈 반
  assert.deepEqual(plazaShareGroup(classes[3], classes), []);                        // 보관된 반(책 나눔이 쉼)
});

test("관리자 설정이 읽는 값 · 새 반이 물려받는 값", () => {
  const none = teacherPlazaShareSettings([cls("a"), cls("b")]);
  assert.deepEqual(none.name, { value: null, mixed: false, pending: true });
  assert.deepEqual(none.scope, { value: "class", mixed: false });
  const anon = teacherPlazaShareSettings([cls("a", { plazaNameMode: "anon", plazaScope: "all" }), cls("b", { plazaNameMode: "anon", plazaScope: "all" }), cls("old", { archived: true })]);
  assert.deepEqual(anon.name, { value: "anon", mixed: false, pending: false });
  assert.deepEqual(anon.scope, { value: "all", mixed: false });
  const mixed = teacherPlazaShareSettings([cls("a", { plazaNameMode: "anon", plazaScope: "all" }), cls("b", { plazaNameMode: "real" }), cls("c")]);
  assert.equal(mixed.name.mixed, true);
  assert.equal(mixed.name.pending, true);
  assert.equal(mixed.scope.mixed, true);
  // 새 반은 지금 정한 이름 표시 · 범위를 따른다(고르지 않았으면 싣지 않음)
  const next = featuresForNewClass([cls("a", { plazaNameMode: "anon", plazaScope: "all" })]);
  assert.equal(next.plazaNameMode, "anon");
  assert.equal(next.plazaScope, "all");
  assert.equal("plazaNameMode" in featuresForNewClass([cls("a")]), false);
});
