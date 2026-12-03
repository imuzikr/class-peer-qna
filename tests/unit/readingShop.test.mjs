import test from "node:test";
import assert from "node:assert/strict";
import {
  SHOP_EXIT, SHOP_FLOOR, SHOP_GROUPS, SHOP_LINES, SHOP_MERCHANT, SHOP_REPLIES, SHOP_SCENE, SHOP_SPAWN, SHOP_TALK_SPOT,
  createShopWalkMap, shopAtExit, shopJosa, shopNearMerchant, shopShelf,
} from "../../lib/readingShop.js";
import { HIDEOUT_ITEMS, HIDEOUT_SKINS, hideoutShopEntry } from "../../lib/readingHideout.js";
import { GN_SKIN_PRICE } from "../../lib/geulnyang.js";
import { PLAZA_H, PLAZA_W } from "../../lib/readingPlazaMap.js";

test("상점의 방 — 광장 · 교실과 같은 크기이고, 들어와 서는 자리 · 상인 앞 · 문턱이 걸을 수 있는 바닥", () => {
  assert.deepEqual([SHOP_SCENE.width, SHOP_SCENE.height], [PLAZA_W, PLAZA_H]);
  const map = createShopWalkMap();
  assert.equal(map.walkable(SHOP_SPAWN.x, SHOP_SPAWN.y), true);
  assert.equal(map.walkable(SHOP_TALK_SPOT.x, SHOP_TALK_SPOT.y), true);
  assert.equal(map.walkable(SHOP_EXIT.x, SHOP_EXIT.y), true, "문턱에 걸어 들어갈 수 있어야 나감");
  assert.equal(map.walkable(SHOP_MERCHANT.x, SHOP_MERCHANT.y), false, "상인의 발자리는 못 지나감");
  assert.equal(map.walkable(SHOP_FLOOR[0][0] - 40, SHOP_FLOOR[0][1] - 40), false, "벽 뒤");
  assert.equal(shopAtExit(SHOP_SPAWN), false, "들어오자마자 나가지 않게 문턱 밖에 섬");
  assert.equal(shopAtExit(SHOP_EXIT), true);
  assert.equal(shopNearMerchant(SHOP_TALK_SPOT), true);
  assert.equal(shopNearMerchant(SHOP_SPAWN), false);
});

test("걷는 길 — 곧게 걷다 막히면 그 앞에서 서고, 방향키는 막힌 쪽을 빼고 미끄러짐", () => {
  const map = createShopWalkMap();
  // 들어온 자리에서 상인 앞까지는 곧게 닿음
  assert.deepEqual(map.reach(SHOP_SPAWN, SHOP_TALK_SPOT), SHOP_TALK_SPOT);
  // 상인(막힌 자리)을 누르면 가장 가까운 걸을 수 있는 자리까지
  const end = map.reach(SHOP_SPAWN, SHOP_MERCHANT);
  assert.equal(map.walkable(end.x, end.y), true);
  assert.ok(Math.hypot(end.x - SHOP_MERCHANT.x, end.y - SHOP_MERCHANT.y) < 140);
  // 벽 밖을 눌러도 바닥 안에서 멈춤
  const edge = map.reach(SHOP_SPAWN, { x: -200, y: SHOP_SPAWN.y });
  assert.equal(map.walkable(edge.x, edge.y), true);
  // 벽에 붙어 대각선으로 밀면 벽을 따라 미끄러짐
  const left = map.nearest(12, 700);
  const slid = map.step(left, -6, 6);
  assert.equal(slid.x, left.x);
  assert.equal(slid.y, left.y + 6);
  assert.deepEqual(map.step(SHOP_SPAWN, 5, 0), { x: SHOP_SPAWN.x + 5, y: SHOP_SPAWN.y });
});

test("진열 — 가게의 모든 물건이 꼭 한 묶음에 서고(소품 120 · 방 배경 4), 기본형은 팔지 않음", () => {
  const all = SHOP_GROUPS.flatMap((group) => shopShelf(group.id));
  assert.equal(all.length, 124);
  assert.equal(new Set(all.map((row) => row.id)).size, 124);
  const paid = HIDEOUT_ITEMS.filter((item) => item.price).map((item) => item.id);
  assert.deepEqual(all.filter((row) => row.kind === "item").map((row) => row.id).sort(), paid.sort());
  assert.deepEqual(shopShelf("skin").map((row) => row.id), HIDEOUT_SKINS.filter((skin) => skin.price).map((skin) => skin.shopId));
  for (const row of all) {
    const entry = hideoutShopEntry(row.id);
    assert.ok(entry, row.id);
    assert.equal(row.price, entry.price);
    assert.equal(row.buyLevel, entry.buyLevel);
    assert.ok(row.name && row.kindLabel && row.src);
  }
  assert.deepEqual(shopShelf("없는 묶음"), []);
});

test("진열의 표시 — 가진 것 · 레벨이 낮은 것 · 모자란 글냥", () => {
  const rows = shopShelf("furniture", { owned: ["rug-forest"], level: 1, balance: 100 });
  const rug = rows.find((row) => row.id === "rug-forest"), desk = rows.find((row) => row.id === "desk-forest"), cushion = rows.find((row) => row.id === "cushion-forest");
  assert.equal(rug.owned, true);
  assert.equal(desk.owned, false);
  assert.equal(desk.short, 200);
  assert.equal(cushion.short, 0);
  assert.equal(rug.kindLabel, "러그 · 숲속");
  const keep = shopShelf("keepsakes", { level: 6, balance: 9999 });
  assert.equal(keep.find((row) => row.id === "chest-forest").lowLevel, true);
  assert.equal(keep.find((row) => row.id === "music-box-forest").lowLevel, false);
  assert.equal(shopShelf("keepsakes", { level: 7 }).some((row) => row.lowLevel), false);
  const skins = shopShelf("skin", { level: 2, balance: -50 });
  assert.ok(skins.every((row) => row.lowLevel && row.short === GN_SKIN_PRICE), "모자란 글냥은 0냥에서 셈(음수 잔액)");
});

test("상인의 말 — 값 · 모자란 글냥 · 레벨을 말하고, 조사를 받침에 맞춤", () => {
  const rug = shopShelf("furniture", { balance: 50 }).find((row) => row.id === "rug-forest");
  assert.match(shopJosa(SHOP_LINES.offer(rug).text), /‘잎사귀 러그’는 120냥이에요/);
  assert.match(SHOP_LINES.short(rug).text, /70냥 모자라요/);
  assert.equal(SHOP_LINES.short(rug).mood, "sorry");
  const chest = shopShelf("keepsakes", { level: 1 }).find((row) => row.id === "chest-forest");
  assert.match(SHOP_LINES.lowLevel(chest).text, /독서 레벨 7부터/);
  assert.match(SHOP_LINES.bought(rug, 30).text, /남은 글냥은 30냥/);
  assert.equal(SHOP_LINES.bought(rug, -5).text.includes("0냥"), true);
  assert.equal(shopJosa("‘책장’은(는) · ‘소파’은(는) · 가구·러그은(는)"), "‘책장’은 · ‘소파’는 · 가구·러그는");
  assert.equal(shopJosa("ABC은(는)"), "ABC은(는)", "한글로 끝나지 않으면 그대로");
  assert.equal(SHOP_LINES.failed("").text.length > 0, true);
  assert.match(SHOP_REPLIES.item(rug), /잎사귀 러그/);
  for (const say of [SHOP_LINES.greet("민준"), SHOP_LINES.greetTeacher(), SHOP_LINES.menu(), SHOP_LINES.bye(), SHOP_LINES.skinNote()]) {
    assert.equal(say.who, "merchant");
    assert.ok(["neutral", "happy", "sorry"].includes(say.mood));
  }
});
