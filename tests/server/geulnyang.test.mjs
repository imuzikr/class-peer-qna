// 글냥 지갑의 서버 시험(에뮬레이터) — 보기 · 사기 · 과일 바꾸기 · 산 소품만 저장 · 댓글과 독서 TOP 3의 글냥.
// 셈은 lib/geulnyang.js(단위 시험 tests/unit/geulnyang.test.mjs), 여기는 권한 · 트랜잭션 · 문서에 적히는 값을 봅니다.
import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getClassHideouts, getReadingHideout, getReadingTop, getReadingWallet, getReadingWalletBrief, mutateReading, plazaAction, readingWalletAction, saveReadingHideout } from "../../lib/server/readingService.js";
import { deriveReading, initialReadingState, kstToday } from "../../lib/reading.js";
import { HIDEOUT_DEFAULT_LAYOUT } from "../../lib/readingHideout.js";
import { GN_COMMENT, GN_SKIN_PRICE, GN_TOP, geulnyangEarned } from "../../lib/geulnyang.js";

const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID || "demo-reading-api";
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || !projectId.startsWith("demo-")) {
  throw new Error("Use both emulators and a demo- project; production execution is forbidden.");
}
const app = initializeApp({ projectId }, "geulnyang-api-test-seed");
const db = getFirestore(app);
const C = "gn-class", OFF = "gn-class-off";
const ids = { a: "gn-student-a", b: "gn-student-b", c: "gn-student-c", teacher: "gn-teacher", other: "gn-other-teacher" };
const who = (kind) => ({ uid: ids[kind], roleClaim: null, db });
const main = (kind) => db.doc(`users/${ids[kind]}/reading/main`);
const purse = (kind) => db.doc(`users/${ids[kind]}/reading/wallet`);
const roomDoc = (kind) => db.doc(`users/${ids[kind]}/reading/hideout`);
const reward = (kind, classId = C) => db.doc(`rewards/${classId}_${ids[kind]}`);
const room = (layout = {}, revision = 0, skin = "basic") => ({ version: 2, layout: { ...HIDEOUT_DEFAULT_LAYOUT, ...layout }, arrange: {}, skin, revision });
const day = (offset) => kstToday(new Date(Date.now() + offset * 86400000));
// 쪽수만큼의 발자국 하나(날짜는 offset일 전) — 경험치 = 쪽수 + 연속 독서 15(+ 뱃지)
const stateOf = (pages, offset = -2, classId = C) => ({
  ...initialReadingState(),
  books: [{ id: "gn-book-0001", title: "글냥을 모으는 책", author: "시험", totalPages: 10000 }],
  logs: pages ? [{ id: "gn-log-0001", bookId: "gn-book-0001", classId, date: day(offset), startPage: 1, endPage: pages, notes: "" }] : [],
});
const earnedOf = (state) => geulnyangEarned(deriveReading(state, new Date())).total;

before(async () => {
  const batch = db.batch();
  const on = { createdBy: ids.teacher, readingEnabled: true, plazaEnabled: true, classroomEnabled: true, hideoutEnabled: true, archived: false };
  batch.set(db.doc(`classes/${C}`), on);
  batch.set(db.doc(`classes/${OFF}`), { ...on, hideoutEnabled: false });
  for (const [kind, uid] of Object.entries(ids)) {
    batch.set(db.doc(`users/${uid}`), { role: kind.includes("eacher") || kind === "other" ? "teacher" : "student", realName: `글냥 ${kind}`, studentId: kind === "a" ? "30101" : kind === "b" ? "30102" : "30103" });
  }
  for (const kind of ["a", "b", "c"]) for (const classId of [C, OFF]) batch.set(db.doc(`memberships/${ids[kind]}_${classId}`), { uid: ids[kind], classId });
  await batch.commit();
});
beforeEach(async () => {
  await db.doc(`classes/${C}`).update({ readingEnabled: true, plazaEnabled: true, classroomEnabled: true, hideoutEnabled: true, archived: false });
  await Promise.all(["a", "b", "c"].flatMap((kind) => [
    main(kind).set({ state: initialReadingState() }), purse(kind).delete(), roomDoc(kind).delete(), reward(kind).delete(),
    db.doc(`classes/${C}/readingMembers/${ids[kind]}`).delete(), db.doc(`users/${ids[kind]}`).update({ suspended: false }),
  ]));
  await db.doc(`classes/${C}/readingTop/current`).delete();
});
after(async () => { await deleteApp(app); });

test("지갑 보기 — 독서로 번 글냥이 소급되어 보이고, 문서를 만들지 않으며, 학생 본인 · 아지트를 켠 반에서만", async () => {
  const state = stateOf(400);
  await main("a").set({ state });
  await reward("a").set({ classId: C, uid: ids.a, count: 6 });
  const view = await getReadingWallet(who("a"), C);
  assert.equal(view.wallet.balance, earnedOf(state));
  assert.ok(view.wallet.balance >= 400 + 15, "읽은 쪽 + 연속 독서");
  assert.equal(view.wallet.earned.levelBonus, (view.level - 1) * 100);
  assert.equal(view.fruits, 6);
  assert.equal(view.fruitRate, 10);
  assert.ok(view.wallet.recent.some((row) => row.kind === "pages" && row.n === 400));
  assert.equal(JSON.stringify(view).includes("글냥을 모으는 책"), false, "책 제목은 싣지 않음");
  assert.equal((await purse("a").get()).exists, false);
  // 선생님 · 관리자는 지갑이 없음 · 다른 반 선생님 · 끈 반 · 사용 중지
  await assert.rejects(() => getReadingWallet(who("teacher"), C), (e) => e.status === 403 && e.code === "reading/wallet-students-only");
  await assert.rejects(() => getReadingWallet(who("other"), C), (e) => e.status === 403);
  await assert.rejects(() => getReadingWallet(who("a"), OFF), (e) => e.code === "reading/hideout-disabled");
  await db.doc(`users/${ids.a}`).update({ suspended: true });
  await assert.rejects(() => getReadingWallet(who("a"), C), (e) => e.code === "reading/suspended");
});

test("사기 — 값만큼 쓰고 가진 물건에 더하며, 두 번 사기 · 모자람 · 레벨 · 없는 물건 · 기본형은 거절", async () => {
  const state = stateOf(400);
  await main("a").set({ state });
  const before = earnedOf(state);
  const bought = await readingWalletAction(who("a"), { classId: C, action: "buy", id: "rug-forest" });
  assert.equal(bought.bought, "rug-forest");
  assert.equal(bought.price, 120);
  assert.equal(bought.wallet.balance, before - 120);
  assert.deepEqual(bought.wallet.owned, ["rug-forest"]);
  const stored = (await purse("a").get()).data();
  assert.deepEqual(stored.owned, ["rug-forest"]);
  assert.equal(stored.spent, 120);
  assert.equal(stored.log.at(-1).kind, "buy");
  await assert.rejects(() => readingWalletAction(who("a"), { classId: C, action: "buy", id: "rug-forest" }), (e) => e.status === 409 && e.code === "reading/shop-owned");
  // 같은 것을 두 창에서 동시에 — 하나만 사집니다(값도 한 번만)
  const twice = await Promise.allSettled([1, 2].map(() => readingWalletAction(who("a"), { classId: C, action: "buy", id: "cushion-forest" })));
  assert.equal(twice.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await purse("a").get()).data().spent, 120 + 60);
  // 특별 소품은 Lv.7부터 · 방 배경은 Lv.3부터(글냥이 있어도)
  await assert.rejects(() => readingWalletAction(who("a"), { classId: C, action: "buy", id: "chest-forest" }), (e) => e.status === 403 && e.code === "reading/shop-level");
  // 모자람 · 없는 물건 · 기본형 · 모양이 틀린 요청
  await main("b").set({ state: stateOf(30) });
  await assert.rejects(() => readingWalletAction(who("b"), { classId: C, action: "buy", id: "desk-forest" }), (e) => e.status === 409 && e.code === "reading/shop-short");
  for (const id of ["nope", "desk-basic", "skin-basic", 3, null]) {
    await assert.rejects(() => readingWalletAction(who("a"), { classId: C, action: "buy", id }), (e) => e.status === 404, String(id));
  }
  for (const bad of [{ classId: C, action: "buy" }, { classId: C, action: "buy", id: "rug-starlight", count: 1 }, { classId: C, action: "gift", id: "rug-starlight" }, { classId: C, action: "buy", id: "rug-starlight", uid: ids.b }, null]) {
    await assert.rejects(() => readingWalletAction(who("a"), bad), (e) => e.status === 400, JSON.stringify(bad));
  }
  // 선생님 · 끈 반에서는 사지 못함
  await assert.rejects(() => readingWalletAction(who("teacher"), { classId: C, action: "buy", id: "rug-forest" }), (e) => e.code === "reading/wallet-students-only");
  await assert.rejects(() => readingWalletAction(who("a"), { classId: OFF, action: "buy", id: "rug-starlight" }), (e) => e.code === "reading/hideout-disabled");
  assert.equal((await purse("b").get()).exists, false);
});

test("산 것만 방에 놓아 저장 — 사기 전에는 거절하고, 방 배경도 같으며, 선생님의 보기에는 가진 글냥이 함께 옴", async () => {
  const state = stateOf(1500);
  await main("a").set({ state });
  assert.ok(deriveReading(state, new Date()).level >= 3);
  await assert.rejects(() => saveReadingHideout(who("a"), { classId: C, room: room({ rug: "rug-forest" }) }), (e) => e.status === 400 && e.code === "reading/hideout-locked" && /잎사귀 러그/.test(e.message));
  await assert.rejects(() => saveReadingHideout(who("a"), { classId: C, room: room({}, 0, "forest") }), (e) => e.code === "reading/hideout-locked" && /숲속 오두막/.test(e.message));
  await assert.rejects(() => saveReadingHideout(who("a"), { classId: C, room: room({}, 0, "없는방") }), (e) => e.status === 400);
  await readingWalletAction(who("a"), { classId: C, action: "buy", id: "rug-forest" });
  const skin = await readingWalletAction(who("a"), { classId: C, action: "buy", id: "skin-forest" });
  assert.equal(skin.price, GN_SKIN_PRICE);
  const saved = await saveReadingHideout(who("a"), { classId: C, room: room({ rug: "rug-forest" }, 0, "forest") });
  assert.equal(saved.room.revision, 1);
  assert.equal(saved.room.skin, "forest");
  assert.deepEqual(saved.progress.owned.sort(), ["rug-forest", "skin-forest"]);
  const mine = await getReadingHideout(who("a"), C);
  assert.equal(mine.room.skin, "forest");
  assert.equal(mine.wallet.balance, earnedOf(state) - 120 - GN_SKIN_PRICE);
  assert.deepEqual(mine.wallet.recent, []);
  // 방 배경을 모르는 옛 화면의 요청(칸 없음)은 저장된 배경 그대로
  const { skin: _skin, ...old } = room({ rug: "rug-forest" }, 1);
  assert.equal((await saveReadingHideout(who("a"), { classId: C, room: { ...old, layout: { ...old.layout, plant: "plant-leafy" } } })).room.skin, "forest");
  // 선생님의 보기 — 지갑 대신 가진 글냥 숫자 하나(낱개 · 반 전체가 같은 값)
  const view = await getReadingHideout(who("teacher"), C, ids.a);
  assert.equal(view.geulnyang, mine.wallet.balance);
  assert.equal("wallet" in view, false);
  assert.equal(view.room.skin, "forest");
  const all = await getClassHideouts(who("teacher"), C);
  assert.deepEqual(all.rooms[ids.a], view);
  assert.equal(all.rooms[ids.b].geulnyang, 0);
});

test("옛 방(레벨로 열리던 때의 소품) — 가진 것만 남기고 초기화하되, 처음 저장할 때 통째로 보관해 둠", async () => {
  await main("a").set({ state: stateOf(1500) });
  const old = { version: 2, layout: { ...HIDEOUT_DEFAULT_LAYOUT, rug: "rug-starlight", desk: "desk-forest", cushion: "cushion-coastal" }, arrange: { plant: { x: 600, y: 640 } }, revision: 7 };
  await roomDoc("a").set(old);
  const loaded = await getReadingHideout(who("a"), C);
  assert.equal(loaded.room.layout.rug, HIDEOUT_DEFAULT_LAYOUT.rug, "사지 않은 소품은 기본으로");
  assert.equal(loaded.room.layout.cushion, null);
  assert.deepEqual(loaded.room.arrange, { plant: { x: 600, y: 640 } }, "기본 가구를 옮겨 둔 자리는 그대로");
  assert.deepEqual((await roomDoc("a").get()).data(), old, "읽는 것만으로는 옛 방을 건드리지 않음");
  await readingWalletAction(who("a"), { classId: C, action: "buy", id: "rug-forest" });
  const saved = await saveReadingHideout(who("a"), { classId: C, room: { ...loaded.room, layout: { ...loaded.room.layout, rug: "rug-forest" } } });
  assert.equal(saved.room.revision, 8);
  const stored = (await roomDoc("a").get()).data();
  assert.equal(stored.shop, 1);
  assert.deepEqual(stored.legacy, { layout: old.layout, arrange: old.arrange });
  // 그 뒤 저장에서는 보관해 둔 옛 방을 덮지 않음
  await saveReadingHideout(who("a"), { classId: C, room: { ...saved.room, layout: { ...saved.room.layout, rug: HIDEOUT_DEFAULT_LAYOUT.rug } } });
  assert.deepEqual((await roomDoc("a").get()).data().legacy, { layout: old.layout, arrange: old.arrange });
});

test("발자국을 지워 번 글냥이 줄면 — 산 것은 그대로 놓고, 모자란 동안은 새로 못 삼", async () => {
  await main("a").set({ state: stateOf(400) });
  await readingWalletAction(who("a"), { classId: C, action: "buy", id: "desk-forest" });
  await main("a").set({ state: stateOf(0) });   // 기록을 지움
  const view = await getReadingWallet(who("a"), C);
  assert.equal(view.wallet.balance, -300);
  assert.equal(view.wallet.short, 300);
  await assert.rejects(() => readingWalletAction(who("a"), { classId: C, action: "buy", id: "bookstand-forest" }), (e) => e.code === "reading/shop-short");
  assert.equal((await saveReadingHideout(who("a"), { classId: C, room: room({ desk: "desk-forest" }) })).room.layout.desk, "desk-forest");
});

test("과일을 글냥으로 — 1개 10냥, 과일은 서버가 줄이고, 가진 것보다 많이 · 이상한 수는 거절", async () => {
  await reward("a").set({ classId: C, uid: ids.a, count: 7, name: "지우면 안 되는 칸" });
  const done = await readingWalletAction(who("a"), { classId: C, action: "exchange", count: 3 });
  assert.equal(done.used, 3);
  assert.equal(done.gain, 30);
  assert.equal(done.fruits, 4);
  assert.equal(done.wallet.balance, 30);
  const fruit = (await reward("a").get()).data();
  assert.equal(fruit.count, 4);
  assert.equal(fruit.name, "지우면 안 되는 칸");
  assert.equal((await purse("a").get()).data().bonus, 30);
  assert.deepEqual(done.wallet.recent.map((row) => [row.kind, row.n, row.ref]), [["fruit", 30, "3"]]);
  await assert.rejects(() => readingWalletAction(who("a"), { classId: C, action: "exchange", count: 5 }), (e) => e.status === 409 && e.code === "reading/wallet-fruit-short");
  for (const count of [0, -1, 1.5, "2", 101]) {
    await assert.rejects(() => readingWalletAction(who("a"), { classId: C, action: "exchange", count }), (e) => e.status === 400, String(count));
  }
  await assert.rejects(() => readingWalletAction(who("b"), { classId: C, action: "exchange", count: 1 }), (e) => e.code === "reading/wallet-fruit-short");
  assert.equal((await reward("a").get()).data().count, 4);
  // 동시에 눌러도 가진 과일보다 많이 바꾸지 못함
  const both = await Promise.allSettled([1, 2].map(() => readingWalletAction(who("a"), { classId: C, action: "exchange", count: 3 })));
  assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await reward("a").get()).data().count, 1);
  assert.equal((await purse("a").get()).data().bonus, 60);
});

test("책 광장 댓글 — 친구 책에 남긴 10자 이상 댓글에 5냥, 하루 3개까지 · 내 책 · 짧은 글 · 선생님은 없음", async () => {
  // a가 발자국을 남겨 광장에 책이 서게 함(서재 저장이 공유 사본을 맞춤)
  await mutateReading(who("a"), { classId: C, requestId: "gn-req-book-0001", action: { type: "addBook", title: "함께 읽는 책", author: "시험", totalPages: 200 } });
  const bookId = (await main("a").get()).data().state.books[0].id;
  await mutateReading(who("a"), { classId: C, requestId: "gn-req-log-00001", action: { type: "addLog", bookId, date: kstToday(), startPage: 1, endPage: 20, notes: "첫 장이 좋았어요" } });
  const target = { ownerUid: ids.a, bookId };
  const long = "이 장면이 정말 좋았어요 나도 읽을래요";
  const say = (kind, text, n) => plazaAction(who(kind), { classId: C, action: "comment", ...target, text, requestId: `gn-cmt-${kind}-${String(n).padStart(4, "0")}` });
  const first = await say("b", long, 1);
  assert.deepEqual(first.geulnyang, { gain: GN_COMMENT.amount, left: GN_COMMENT.perDay - 1 });
  assert.equal((await purse("b").get()).data().bonus, 5);
  // 같은 요청을 다시 보내면(두 번 누름) 글냥은 한 번만
  assert.equal((await say("b", long, 1)).geulnyang, undefined);
  assert.equal((await say("b", "짧아요", 2)).geulnyang, undefined);
  await say("b", long, 3); await say("b", long, 4);
  assert.equal((await say("b", long, 5)).geulnyang, undefined, "넷째부터는 없음");
  const wallet = (await purse("b").get()).data();
  assert.equal(wallet.bonus, 15);
  assert.deepEqual(wallet.comment, { day: kstToday(), n: 3 });
  assert.equal(wallet.log.length, 1, "같은 날의 댓글 글냥은 내역 한 줄");
  // 내 책에 단 댓글 · 선생님의 댓글에는 없음(지갑도 만들지 않음)
  assert.equal((await say("a", long, 6)).geulnyang, undefined);
  assert.equal((await say("teacher", long, 7)).geulnyang, undefined);
  assert.equal((await db.doc(`users/${ids.teacher}/reading/wallet`).get()).exists, false);
  assert.equal((await getReadingWallet(who("b"), C)).wallet.commentLeft, 0);
});

test("독서 TOP 3 — 그날의 1 · 2 · 3등에게 10 · 7 · 5냥을 하루 한 번만(같은 날 다시 세어도 · 한꺼번에 세어도)", async () => {
  // 어제까지의 기록으로 셈 — a가 가장 많이, c가 가장 적게
  const pages = { a: 300, b: 200, c: 100 };
  for (const kind of ["a", "b", "c"]) {
    await mutateReading(who(kind), { classId: C, requestId: `gn-top-book-${kind}01`, action: { type: "addBook", title: "순위의 책", author: "시험", totalPages: 1000 } });
    const bookId = (await main(kind).get()).data().state.books[0].id;
    await mutateReading(who(kind), { classId: C, requestId: `gn-top-log-${kind}001`, action: { type: "addLog", bookId, date: day(-2), startPage: 1, endPage: pages[kind], notes: "어제 읽은 만큼" } });
  }
  const tops = await Promise.all([getReadingTop(who("a"), C), getReadingTop(who("b"), C), getReadingTop(who("teacher"), C)]);
  assert.deepEqual(tops[0].rows.map((row) => row.uid), [ids.a, ids.b, ids.c]);
  const bonus = async (kind) => (await purse(kind).get()).data()?.bonus ?? 0;
  assert.deepEqual([await bonus("a"), await bonus("b"), await bonus("c")], GN_TOP);
  // 같은 날 다시 물어도 · 선생님이 다시 세어도(사용 중지 등) 더 주지 않음
  await getReadingTop(who("c"), C);
  await getReadingTop(who("teacher"), C, { refresh: true });
  assert.deepEqual([await bonus("a"), await bonus("b"), await bonus("c")], GN_TOP);
  const view = await getReadingWallet(who("a"), C);
  assert.ok(view.wallet.recent.some((row) => row.kind === "top" && row.n === 10 && row.ref === "1"));
  assert.equal(view.wallet.earned.bonus, 10);
  // 그 뒤에 사도 TOP 3 글냥이 남아 있음(지갑을 통째로 다시 쓸 때 덧붙인 칸을 잃지 않음)
  await readingWalletAction(who("a"), { classId: C, action: "buy", id: "cushion-forest" });
  const stored = (await purse("a").get()).data();
  assert.equal(stored.bonus, 10);
  assert.deepEqual(stored.log.map((row) => row.kind), ["top", "buy"]);
});

test("소개 카드의 두 수(brief) — 본인과 담당 교사만, 반 친구 · 다른 반 선생님 · 반 밖의 학생은 못 봄", async () => {
  await main("a").set({ state: stateOf(400) });
  await reward("a").set({ classId: C, uid: ids.a, count: 2 });
  await readingWalletAction(who("a"), { classId: C, action: "buy", id: "rug-forest" });
  await readingWalletAction(who("a"), { classId: C, action: "exchange", count: 2 });
  assert.deepEqual(await getReadingWalletBrief(who("a"), C), { net: 20 - 120, owned: 1 });
  assert.deepEqual(await getReadingWalletBrief(who("teacher"), C, ids.a), { net: -100, owned: 1 });
  assert.deepEqual(await getReadingWalletBrief(who("b"), C), { net: 0, owned: 0 }, "지갑이 없으면 0");
  // 반 친구의 글냥은 못 봄 · 다른 반 선생님 · 선생님 본인(지갑 없음) · 반 밖의 학생 · 끈 반
  await assert.rejects(() => getReadingWalletBrief(who("b"), C, ids.a), (e) => e.status === 403 && e.code === "reading/forbidden");
  await assert.rejects(() => getReadingWalletBrief(who("other"), C, ids.a), (e) => e.status === 403);
  await assert.rejects(() => getReadingWalletBrief(who("teacher"), C), (e) => e.code === "reading/wallet-students-only");
  await assert.rejects(() => getReadingWalletBrief(who("teacher"), C, "gn-nobody"), (e) => e.code === "reading/not-member");
  await assert.rejects(() => getReadingWalletBrief(who("teacher"), C, "../x"), (e) => e.status === 400);
  await assert.rejects(() => getReadingWalletBrief(who("a"), OFF), (e) => e.code === "reading/hideout-disabled");
});
