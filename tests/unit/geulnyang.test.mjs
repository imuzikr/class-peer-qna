import test from "node:test";
import assert from "node:assert/strict";
import {
  commentChars, geulnyangEarned, geulnyangText, GN_COMMENT, GN_FRUIT_RATE, GN_LEVEL_GATE, GN_LOG_MAX, GN_PRICES, GN_SKIN_LEVEL, GN_SKIN_PRICE,
  normalizeWallet, planCommentReward, planFruitExchange, planPurchase, topLogRow, topReward, walletBalance, walletRowLabel, walletView,
} from "../../lib/geulnyang.js";
import { HIDEOUT_ITEMS, HIDEOUT_SKINS, HIDEOUT_SLOTS, hideoutProgress, hideoutShopEntry, hideoutShopName, isHideoutItemUnlocked, isHideoutSkinUnlocked, normalizeHideoutRoom, validateHideoutLayout, validateHideoutSkin, HIDEOUT_DEFAULT_LAYOUT } from "../../lib/readingHideout.js";
import { getExpForReadingLevel } from "../../lib/reading.js";

const summaryOf = (xp, level, events = []) => ({ xp, level, events });

test("글냥 글자 — 천 단위 쉼표와 '냥'", () => {
  assert.equal(geulnyangText(30), "30냥");
  assert.equal(geulnyangText(1500), "1,500냥");
  assert.equal(geulnyangText(0), "0냥");
  assert.equal(geulnyangText(-20), "−20냥");
});

test("독서로 번 글냥 — 경험치만큼 + 레벨이 오를 때마다 100냥", () => {
  assert.deepEqual(geulnyangEarned(summaryOf(0, 1)), { reading: 0, levelBonus: 0, total: 0 });
  assert.deepEqual(geulnyangEarned(summaryOf(1000, 5)), { reading: 1000, levelBonus: 400, total: 1400 });
  assert.equal(geulnyangEarned(summaryOf(7594, 10)).total, 7594 + 900);
  assert.equal(geulnyangEarned(summaryOf(99999, 50)).levelBonus, 900, "레벨은 10이 끝");
  assert.equal(geulnyangEarned(null).total, 0);
});

test("값 — 30종류 모두 값이 있고, 기본형은 값이 없고, 특별 소품 여섯은 Lv.7부터", () => {
  for (const slot of HIDEOUT_SLOTS) assert.ok(GN_PRICES[slot.id] > 0, `${slot.id}의 값이 없음`);
  assert.equal(Object.keys(GN_PRICES).length, HIDEOUT_SLOTS.length);
  const paid = HIDEOUT_ITEMS.filter((item) => item.price > 0), free = HIDEOUT_ITEMS.filter((item) => !item.price);
  assert.equal(paid.length, 120);
  assert.ok(free.every((item) => item.stage === 0));
  assert.equal(new Set(paid.filter((item) => item.buyLevel === 7).map((item) => item.slot)).size, Object.keys(GN_LEVEL_GATE).length);
  // 네 테마가 같은 값
  for (const slot of HIDEOUT_SLOTS) assert.equal(new Set(paid.filter((item) => item.slot === slot.id).map((item) => item.price)).size, 1);
  // 다 사려면 Lv.10 학생도 모자라게(고르는 재미 — 선생님과 정한 것)
  const all = paid.reduce((sum, item) => sum + item.price, 0) + HIDEOUT_SKINS.reduce((sum, skin) => sum + skin.price, 0);
  assert.ok(all > geulnyangEarned(summaryOf(getExpForReadingLevel(10), 10)).total * 2);
});

test("가게의 한 줄 — 소품 · 방 배경 · 기본형은 없음", () => {
  assert.deepEqual(hideoutShopEntry("rug-forest"), { id: "rug-forest", kind: "item", name: "잎사귀 러그", price: 120, buyLevel: 0, src: "/reading-hideout/items/rug/forest.webp", theme: "forest", slot: "rug" });
  const skin = hideoutShopEntry("skin-starlight");
  assert.equal(skin.kind, "skin");
  assert.equal(skin.price, GN_SKIN_PRICE);
  assert.equal(skin.buyLevel, GN_SKIN_LEVEL);
  assert.equal(skin.name, "우주 정거장");
  assert.equal(hideoutShopEntry("desk-basic"), null);
  assert.equal(hideoutShopEntry("skin-basic"), null);
  assert.equal(hideoutShopEntry("nope"), null);
  assert.equal(hideoutShopName("skin-coastal"), "바닷속 방");
  assert.equal(HIDEOUT_SKINS.length, 5);
});

test("지갑 다듬기 — 빈 값 · 이상한 값 · TOP 3가 읽지 않고 더한 지갑", () => {
  assert.deepEqual(normalizeWallet(null), { version: 1, owned: [], spent: 0, bonus: 0, comment: { day: "", n: 0 }, log: [] });
  const w = normalizeWallet({ owned: ["rug-forest", "rug-forest", 3, "BAD ID"], spent: "120", bonus: -5, comment: { day: "어제", n: 2 }, log: [{ t: 5, kind: "buy", n: -120, ref: "rug-forest" }, { kind: "x" }, { t: 1, kind: "top", n: 10, ref: "1" }] });
  assert.deepEqual(w.owned, ["rug-forest"]);
  assert.equal(w.spent, 120);
  assert.equal(w.bonus, 0);
  assert.deepEqual(w.comment, { day: "", n: 0 });
  assert.deepEqual(w.log.map((row) => row.kind), ["top", "buy"], "시간 차례로");
  // 서버가 TOP 3를 줄 때는 bonus · log만 덧붙임(다른 칸이 없는 문서)
  assert.equal(normalizeWallet({ bonus: 10, log: [topLogRow(0, 100)] }).bonus, 10);
  assert.equal(normalizeWallet({ log: Array.from({ length: 80 }, (_, i) => ({ t: i + 1, kind: "top", n: 5 })) }).log.length, GN_LOG_MAX);
});

test("사기 — 값만큼 쓰고 가진 물건에 더함 · 모자라면 · 이미 가졌으면 · 레벨이 낮으면 거절", () => {
  const rich = summaryOf(1000, 5);
  const rug = hideoutShopEntry("rug-forest");
  const bought = planPurchase({ wallet: null, summary: rich, entry: rug, now: 1000 });
  assert.equal(bought.price, 120);
  assert.deepEqual(bought.wallet.owned, ["rug-forest"]);
  assert.equal(bought.wallet.spent, 120);
  assert.deepEqual(bought.wallet.log, [{ t: 1000, kind: "buy", n: -120, ref: "rug-forest" }]);
  assert.equal(walletBalance(bought.wallet, rich), 1400 - 120);
  assert.equal(planPurchase({ wallet: bought.wallet, summary: rich, entry: rug }).error.code, "reading/shop-owned");
  assert.equal(planPurchase({ wallet: null, summary: summaryOf(50, 1), entry: rug }).error.code, "reading/shop-short");
  assert.match(planPurchase({ wallet: null, summary: summaryOf(50, 1), entry: rug }).error.message, /70냥 모자라요/);
  assert.equal(planPurchase({ wallet: null, summary: rich, entry: null }).error.code, "reading/shop-missing");
  assert.equal(planPurchase({ wallet: null, summary: rich, entry: { id: "desk-basic", price: 0 } }).error.code, "reading/shop-free");
  // 특별 소품은 Lv.7부터, 방 배경은 Lv.3부터 — 글냥이 넉넉해도
  const loaded = { bonus: 5000 };
  assert.equal(planPurchase({ wallet: loaded, summary: summaryOf(1000, 6), entry: hideoutShopEntry("chest-forest") }).error.code, "reading/shop-level");
  assert.ok(planPurchase({ wallet: loaded, summary: summaryOf(2250, 7), entry: hideoutShopEntry("chest-forest") }).wallet);
  assert.equal(planPurchase({ wallet: loaded, summary: summaryOf(100, 2), entry: hideoutShopEntry("skin-forest") }).error.code, "reading/shop-level");
  assert.deepEqual(planPurchase({ wallet: loaded, summary: summaryOf(250, 3), entry: hideoutShopEntry("skin-forest") }).wallet.owned, ["skin-forest"]);
});

test("발자국을 지워 번 글냥이 줄면 — 산 것은 그대로, 모자란 동안은 새로 못 삼", () => {
  const spent = planPurchase({ wallet: null, summary: summaryOf(300, 3), entry: hideoutShopEntry("desk-forest") }).wallet;
  const after = summaryOf(10, 1);   // 기록을 지움
  assert.equal(walletBalance(spent, after), 10 - 300);
  assert.deepEqual(spent.owned, ["desk-forest"]);
  assert.equal(planPurchase({ wallet: spent, summary: after, entry: hideoutShopEntry("bookstand-forest") }).error.code, "reading/shop-short");
  const view = walletView({ wallet: spent, summary: after });
  assert.equal(view.balance, -290);
  assert.equal(view.short, 290);
});

test("댓글 글냥 — 친구 책 · 10자 이상 · 하루 3개까지 5냥, 같은 날은 내역 한 줄", () => {
  const long = "이 장면이 정말 좋았어요 나도";
  assert.equal(commentChars("가 나\n다"), 3);
  assert.equal(planCommentReward({ wallet: null, today: "2026-12-02", text: "짧아요" }), null);
  assert.equal(planCommentReward({ wallet: null, today: "2026-12-02", text: long, ownBook: true }), null);
  assert.equal(planCommentReward({ wallet: null, today: "", text: long }), null);
  let wallet = null;
  const noon = Date.UTC(2026, 11, 2, 3);   // 서울 12월 2일 낮
  for (let i = 0; i < GN_COMMENT.perDay; i += 1) {
    const plan = planCommentReward({ wallet, today: "2026-12-02", text: long, now: noon + i });
    assert.equal(plan.gain, 5);
    assert.equal(plan.left, GN_COMMENT.perDay - i - 1);
    wallet = plan.wallet;
  }
  assert.equal(wallet.bonus, 15);
  assert.deepEqual(wallet.log.map((row) => [row.kind, row.n]), [["comment", 15]]);
  assert.equal(planCommentReward({ wallet, today: "2026-12-02", text: long }), null, "넷째는 없음");
  const next = planCommentReward({ wallet, today: "2026-12-03", text: long, now: noon + 86400000 });
  assert.equal(next.wallet.bonus, 20);
  assert.equal(next.wallet.log.length, 2, "다음 날은 새 줄");
  assert.equal(walletView({ wallet, summary: null, today: "2026-12-02" }).commentLeft, 0);
  assert.equal(walletView({ wallet, summary: null, today: "2026-12-03" }).commentLeft, 3);
});

test("과일 바꾸기 — 1개 = 10냥, 가진 것보다 많이는 못 바꿈", () => {
  const plan = planFruitExchange({ wallet: null, fruits: 7, want: 3, now: 50 });
  assert.equal(plan.used, 3);
  assert.equal(plan.gain, 3 * GN_FRUIT_RATE);
  assert.equal(plan.wallet.bonus, 30);
  assert.deepEqual(plan.wallet.log, [{ t: 50, kind: "fruit", n: 30, ref: "3" }]);
  assert.equal(planFruitExchange({ wallet: null, fruits: 2, want: 3 }).error.code, "reading/wallet-fruit-short");
  for (const bad of [0, -1, 1.5, "3", 101, null]) assert.equal(planFruitExchange({ wallet: null, fruits: 100, want: bad }).error.code, "reading/wallet-fruit-count");
});

test("독서 TOP 3 글냥 — 10 · 7 · 5, 그 밖은 0", () => {
  assert.deepEqual([0, 1, 2, 3].map(topReward), [10, 7, 5, 0]);
  assert.deepEqual(topLogRow(1, 9), { t: 9, kind: "top", n: 7, ref: "2" });
});

test("지갑 보기 — 번 곳 · 내역(날짜 · 종류마다 한 줄, 레벨에 닿은 날의 보너스, 새것이 위)", () => {
  const events = [
    { kind: "pages", date: "2026-11-01", xp: 60 }, { kind: "pages", date: "2026-11-01", xp: 50 },   // 110 → Lv.2(100)
    { kind: "streak", date: "2026-11-01", xp: 15 },
    { kind: "review", date: "2026-11-03", xp: 70 }, { kind: "badge", date: "2026-11-03", xp: 60 },   // 255 → Lv.3(250)
  ];
  const wallet = { bonus: 30, spent: 120, owned: ["rug-forest"], log: [{ t: Date.UTC(2026, 10, 2, 3), kind: "buy", n: -120, ref: "rug-forest" }, { t: Date.UTC(2026, 10, 4, 3), kind: "fruit", n: 30, ref: "3" }] };
  const view = walletView({ wallet, summary: summaryOf(255, 3, events) });
  assert.equal(view.balance, 255 + 200 + 30 - 120);
  assert.deepEqual(view.earned, { reading: 255, levelBonus: 200, bonus: 30 });
  assert.deepEqual(view.recent.map((row) => `${row.date} ${row.kind} ${row.n}`), [
    "2026-11-04 fruit 30",
    "2026-11-03 level 100", "2026-11-03 badge 60", "2026-11-03 review 70",
    "2026-11-02 buy -120",
    "2026-11-01 streak 15", "2026-11-01 level 100", "2026-11-01 pages 110",
  ]);
  assert.equal(walletView({ wallet, summary: summaryOf(255, 3, events), limit: 0 }).recent.length, 0);
  assert.equal(walletRowLabel(view.recent[0]), "과일 3개 바꿈");
  assert.equal(walletRowLabel({ kind: "buy", ref: "rug-forest" }, hideoutShopName), "잎사귀 러그 구입");
  assert.equal(walletRowLabel({ kind: "level", ref: "3" }), "레벨 오름 · Lv.3");
  assert.equal(walletRowLabel({ kind: "top", ref: "2" }), "독서 TOP 3 · 2등");
});

test("아지트 — 산 소품 · 산 방 배경만 놓고, 선생님은 모두 씀(레벨만으로는 열리지 않음)", () => {
  const nothing = hideoutProgress({ level: 10 });
  assert.deepEqual(nothing.owned, []);
  assert.equal(isHideoutItemUnlocked("rug-forest", nothing), false, "레벨이 높아도 사지 않았으면 못 놓음");
  assert.equal(isHideoutItemUnlocked("desk-basic", nothing), true);
  const mine = hideoutProgress({ level: 1 }, { owned: ["rug-forest", "skin-forest", "desk-basic", "가짜"] });
  assert.deepEqual(mine.owned, ["rug-forest", "skin-forest"], "가게 물건만");
  assert.equal(isHideoutItemUnlocked("rug-forest", mine), true);
  assert.equal(isHideoutItemUnlocked("rug-starlight", mine), false);
  assert.equal(isHideoutSkinUnlocked("forest", mine), true);
  assert.equal(isHideoutSkinUnlocked("coastal", mine), false);
  assert.equal(isHideoutSkinUnlocked("basic", nothing), true);
  const teacher = hideoutProgress(null, { teacher: true });
  assert.ok(HIDEOUT_ITEMS.every((item) => isHideoutItemUnlocked(item.id, teacher)));
  assert.ok(HIDEOUT_SKINS.every((skin) => isHideoutSkinUnlocked(skin.id, teacher)));

  // 옛 방(레벨로 열리던 때의 소품)은 가진 것만 남고 나머지는 기본으로 — 소품 초기화
  const old = { version: 2, layout: { ...HIDEOUT_DEFAULT_LAYOUT, rug: "rug-forest", desk: "desk-starlight", cushion: "cushion-forest" }, skin: "coastal", revision: 4 };
  const room = normalizeHideoutRoom(old, mine);
  assert.equal(room.layout.rug, "rug-forest");
  assert.equal(room.layout.desk, HIDEOUT_DEFAULT_LAYOUT.desk);
  assert.equal(room.layout.cushion, null);
  assert.equal(room.skin, "basic");
  assert.equal(room.revision, 4);
  assert.equal(normalizeHideoutRoom({ ...old, skin: "forest" }, mine).skin, "forest");
  assert.throws(() => validateHideoutLayout(old.layout, mine), /아직 사지 않은 소품/);
  assert.equal(validateHideoutSkin("forest", mine), "forest");
  assert.equal(validateHideoutSkin(undefined, mine, "forest"), "forest", "칸이 없는 옛 요청은 저장된 배경 그대로");
  assert.equal(validateHideoutSkin(undefined, nothing, "forest"), "basic");
  assert.throws(() => validateHideoutSkin("coastal", mine), /아직 사지 않은 방 배경/);
  assert.throws(() => validateHideoutSkin("없는방", mine), /방 배경을 확인/);
});
