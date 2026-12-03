// 소품 상점의 그림과 숫자가 맞는가 — 그림을 직접 재어 봅니다(sharp). 그림을 바꾸면 이 시험이 어긋난 곳을 알려 줍니다.
//   · 책 광장의 상점 건물: lib/readingPlazaMap.js의 PLAZA_SHOP(놓는 상자 · 누르는 곳 · 막힌 자리 · 문 앞)
//   · 상점 안: lib/readingShop.js(바닥 · 상인 · 문턱 · 가구)
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";
import {
  CLASSROOM_ROOM, PLAZA_DOOR_ROOM, PLAZA_H, PLAZA_HIDEOUT_ROOM, PLAZA_NEAR, PLAZA_ROOM, PLAZA_SHOP, PLAZA_W, PORTAL_DETOUR_PAD,
  plazaArrival, plazaDetourRoom, plazaPath, plazaPortalAt, plazaPortalClicked, plazaShopAt, plazaShopNear, plazaSpotAt, plazaSpotNear, plazaWalkable,
} from "../../lib/readingPlazaMap.js";
import { PLAZA_STALL_OUTLINE, plazaStallPresent } from "../../scripts/plaza-shop-site.mjs";
import { SHOP_ART, SHOP_BLOCKS, SHOP_EXIT, SHOP_MERCHANT, SHOP_SCENE, SHOP_SPAWN, SHOP_TALK_SPOT, createShopWalkMap } from "../../lib/readingShop.js";

const file = (src) => path.join(path.resolve("public"), src.replace(/^\//, ""));
const meta = (src) => sharp(file(src)).metadata();
const PLAZAS = [PLAZA_ROOM, PLAZA_DOOR_ROOM, PLAZA_HIDEOUT_ROOM];
const route = (from, to, room) => plazaPath(from, to, room).length > 0;

test("상점 건물 — 그림의 비율이 놓는 상자와 같고, 투명한 가장자리 없이 상자를 꽉 채움", async () => {
  const { data, info } = await sharp(file(PLAZA_SHOP.src)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { w, h, x, base } = PLAZA_SHOP.art;
  assert.ok(Math.abs(info.width / info.height - w / h) < .01, `그림 ${info.width}×${info.height} · 상자 ${w}×${h}`);
  // 네 변에 그림이 닿아 있어야(잘라 낸 그림) 상자의 아랫변이 곧 건물이 바닥에 닿는 곳
  const alpha = (px, py) => data[(py * info.width + px) * 4 + 3];
  const touches = (points) => points.some(([px, py]) => alpha(px, py) > 128);
  const cols = Array.from({ length: info.width }, (_, i) => i), rows = Array.from({ length: info.height }, (_, i) => i);
  assert.ok(touches(cols.map((c) => [c, info.height - 2])), "아랫변");
  assert.ok(touches(cols.map((c) => [c, 1])), "윗변");
  assert.ok(touches(rows.map((r) => [1, r])) && touches(rows.map((r) => [info.width - 2, r])), "양옆");
  // 누르는 곳은 그림의 상자, 막힌 자리는 그 상자를 조금 넉넉히 덮음(건물 뒤 · 처마 밑에 가려 서지 않게) — 문 앞은 열어 둠
  assert.deepEqual(PLAZA_SHOP.rect, [x - w / 2, base - h, x + w / 2, base]);
  const [bx0, by0, bx1, by1] = PLAZA_SHOP.block;
  assert.ok(bx0 <= PLAZA_SHOP.rect[0] && by0 <= PLAZA_SHOP.rect[1] && bx1 >= PLAZA_SHOP.rect[2] && by1 >= base && by1 < PLAZA_SHOP.stand.y);
  assert.ok(bx1 - PLAZA_SHOP.rect[2] <= 8 && by1 - base <= 8 && PLAZA_SHOP.rect[1] - by0 <= 16, "막힌 자리가 건물보다 많이 넓지 않음");
  assert.ok(PLAZA_SHOP.rect[0] >= 0 && PLAZA_SHOP.rect[2] <= PLAZA_W && PLAZA_SHOP.rect[3] <= PLAZA_H);
  // 문은 그림의 아래쪽 가운데 — 문 앞에 서는 자리는 건물의 가운데 줄, 아랫변 바로 아래
  assert.equal(PLAZA_SHOP.stand.x, x);
  assert.ok(PLAZA_SHOP.stand.y > base && PLAZA_SHOP.stand.y - base <= 24);
  // 이름표는 지붕 높이(건물 상자의 위쪽 절반 안) · 가장자리의 건물이라 왼쪽 끝을 맞춤(좁은 화면에서 그림 밖으로 잘리지 않게)
  assert.ok(PLAZA_SHOP.sign.y > PLAZA_SHOP.rect[1] && PLAZA_SHOP.sign.y < base - h / 2);
  assert.ok(PLAZA_SHOP.sign.x >= PLAZA_SHOP.rect[0] && PLAZA_SHOP.sign.x < x);
  assert.equal(PLAZA_SHOP.align, "left");
});

test("책 광장 — 모든 변형에 같은 상점이 서고, 문 앞까지 길이 이어지며 다른 여는 곳 · 포털과 겹치지 않음", () => {
  for (const room of PLAZAS) {
    assert.equal(room.shop, PLAZA_SHOP);
    const { stand, rect, block } = room.shop;
    assert.equal(plazaWalkable(stand.x, stand.y, room), true, "문 앞");
    assert.equal(plazaWalkable((block[0] + block[2]) / 2, (block[1] + block[3]) / 2, room), false, "건물 안은 못 지나감");
    assert.equal(plazaWalkable(stand.x, rect[1] + 30, room), false, "건물 뒤로는 못 감");
    assert.equal(plazaWalkable(rect[2] - 6, (rect[1] + rect[3]) / 2, room), false, "오른쪽 처마 · 등불 밑도 못 감");
    assert.equal(plazaWalkable(rect[2] + 12, (rect[1] + rect[3]) / 2, room), true, "건물 오른쪽은 마당");
    assert.ok(route(room.spawn, stand, room), "처음 서는 자리 → 문 앞");
    for (const spot of room.spots) assert.ok(route(spot.stand, stand, room) && route(stand, spot.stand, room), spot.id);
    for (const gate of room.portals) {
      assert.ok(route(stand, gate, room), `문 앞 → ${gate.id}`);
      assert.equal(plazaShopAt(gate.x, gate.y, room), null, "포털은 건물 밖");
      // 포털의 금빛 테(누르는 곳)가 건물의 누르는 곳과 겹치지 않음
      assert.ok(gate.x + gate.ring.rx < rect[0] || gate.x - gate.ring.rx > rect[2] || gate.y + gate.ring.ry < rect[1] || gate.y - gate.ring.ry > rect[3], gate.id);
    }
    // 문 앞에 서면 A는 상점의 것 — 가판대 · 책꽂이 · 포털이 함께 듣지 않음
    assert.equal(plazaShopNear(stand, room), room.shop);
    assert.equal(plazaSpotNear(stand, PLAZA_NEAR, room), null);
    assert.equal(plazaPortalAt(stand, room, 22), null);
    assert.equal(plazaPortalClicked(stand.x, stand.y, room), null);
    // 가판대 앞에서는 상점이 듣지 않고, 건물을 누르면 상점 · 가판대를 누르면 가판대
    for (const spot of room.spots) assert.equal(plazaShopNear(spot.stand, room), null, spot.id);
    assert.equal(plazaShopAt(stand.x, block[3] - 30, room), room.shop);
    assert.equal(plazaSpotAt(stand.x, block[3] - 30, room), null);
    // 상점은 둘째 가판대(보라색 차양)가 있던 자리 — 그 가판대는 없고, 그 자리를 누르면 상점
    assert.deepEqual(room.spots.map((spot) => spot.id), ["shelf", "stall-1", "stall-3"]);
    assert.equal(plazaSpotAt(120, 560, room), null);
    assert.equal(plazaShopAt(120, 560, room), room.shop);
    // 위의 첫째 가판대와 겹치지 않음
    const stall1 = room.spots.find((spot) => spot.id === "stall-1");
    assert.ok(rect[1] > stall1.rect[3], "첫째 가판대 아래");
    // 상점에서 나오면 문 앞에 섬(공유 상수를 고치지 않는 새 좌표)
    const back = plazaArrival(room, "shop");
    assert.deepEqual(back, stand);
    assert.notEqual(back, stand);
  }
  assert.equal(CLASSROOM_ROOM.shop, undefined, "교실에는 상점이 없음");
  assert.equal(plazaShopAt(PLAZA_SHOP.art.x, PLAZA_SHOP.art.base - 30, CLASSROOM_ROOM), null);
  assert.equal(plazaShopNear(PLAZA_SHOP.stand, CLASSROOM_ROOM), null);
});

test("광장 배경 — 둘째 가판대(보라색 차양)는 지워져 있고, 그 자리는 상점 건물의 상자 안", async () => {
  const { data, info } = await sharp(file(PLAZA_ROOM.art)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [PLAZA_W, PLAZA_H]);
  assert.equal(plazaStallPresent({ data, width: info.width, channels: info.channels }), false, "가판대가 남아 있음 — node scripts/plaza-shop-site.mjs");
  // 지운 자리는 밝은 살구색 맨바닥(가판대의 나무 · 차양 색이 아님)
  for (const [x, y] of [[60, 545], [110, 525], [120, 600], [120, 650], [190, 660], [225, 570]]) {
    const i = (y * info.width + x) * info.channels;
    assert.ok(data[i] > 225 && data[i + 1] > 180 && data[i + 2] > 135, `${x},${y}: ${data[i]},${data[i + 1]},${data[i + 2]}`);
  }
  // 가판대가 있던 자리는 건물이 덮음 — 둘레의 점이 모두 건물의 막힌 자리 안(1px 여유)
  const [bx0, by0, bx1, by1] = PLAZA_SHOP.block;
  for (const [x, y] of PLAZA_STALL_OUTLINE) assert.ok(x >= bx0 - 2 && x <= bx1 + 1 && y >= by0 && y <= by1, `${x},${y}`);
});

test("포털을 비켜 가는 길 — 상점 · 가판대로 가는 길이 교실 포털 위를 지나지 않음(지나가다 교실로 넘어가지 않게)", () => {
  const room = PLAZA_HIDEOUT_ROOM;
  const gate = room.portals.find((g) => g.to === "classroom");
  // 길의 모든 구간을 4px마다 짚어, 포털의 들어서는 타원 안에 드는 점이 있는가
  const crosses = (from, path) => {
    let prev = from;
    for (const point of path) {
      const length = Math.hypot(point.x - prev.x, point.y - prev.y), steps = Math.max(1, Math.ceil(length / 4));
      for (let i = 0; i <= steps; i += 1) {
        if (plazaPortalAt({ x: prev.x + (point.x - prev.x) * i / steps, y: prev.y + (point.y - prev.y) * i / steps }, room)) return true;
      }
      prev = point;
    }
    return false;
  };
  // 포털의 오른쪽에서 왼쪽으로 — 곧은 길은 포털을 밟지만, 비켜 가는 방에서는 밟지 않음
  const from = { x: gate.x + 220, y: gate.y }, to = { x: gate.x - 84, y: gate.y - 10 };
  assert.equal(crosses(from, plazaPath(from, to, room)), true, "본래의 방에서는 곧게 가로지름(그래서 비켜 가는 방이 필요)");
  for (const [a, b] of [[from, to], [from, room.shop.stand], [room.spawn, room.shop.stand], [room.shop.stand, room.spawn], [{ x: 700, y: 700 }, room.shop.stand]]) {
    const detour = plazaDetourRoom(room, a, b);
    const path = plazaPath(a, b, detour);
    assert.ok(path.length > 0, "길이 이어짐");
    assert.equal(crosses(a, path), false, `${a.x},${a.y} → ${b.x},${b.y}`);
    assert.equal(plazaDetourRoom(room, a, b), detour, "같은 조합이면 같은 방(칸 지도를 다시 짓지 않음)");
  }
  // 포털로 갈 때 · 포털에서 나올 때는 그 포털을 막지 않음
  assert.equal(plazaDetourRoom(PLAZA_DOOR_ROOM, room.spawn, gate), PLAZA_DOOR_ROOM);
  assert.equal(plazaDetourRoom(PLAZA_DOOR_ROOM, { x: gate.x + gate.rx + PORTAL_DETOUR_PAD - 2, y: gate.y }, room.spawn), PLAZA_DOOR_ROOM);
  assert.ok(plazaPath(gate, room.shop.stand, plazaDetourRoom(room, gate, room.shop.stand)).length > 0, "포털 한가운데에서 걸어 나옴");
  // 포털이 없는 방은 그대로
  assert.equal(plazaDetourRoom(PLAZA_ROOM, room.spawn, room.shop.stand), PLAZA_ROOM);
  assert.ok(plazaDetourRoom(room, room.spawn, room.shop.stand).ellipses.length > room.ellipses.length);
});

test("상점 안 — 배경은 광장과 같은 크기, 상인 그림의 비율이 놓는 상자와 같고 초상화 셋은 같은 크기", async () => {
  const bg = await meta(SHOP_SCENE.background);
  assert.deepEqual([bg.width, bg.height], [SHOP_SCENE.width, SHOP_SCENE.height]);
  const merchant = await meta(SHOP_ART.merchant);
  assert.equal(merchant.hasAlpha, true);
  assert.ok(Math.abs(merchant.width / merchant.height - SHOP_MERCHANT.width / SHOP_MERCHANT.height) < .01, `${merchant.width}×${merchant.height}`);
  const faces = await Promise.all(Object.values(SHOP_ART.portraits).map(meta));
  for (const face of faces) {
    assert.equal(face.width, face.height, "정사각형");
    assert.deepEqual([face.width, face.hasAlpha], [faces[0].width, true]);
  }
});

test("상점 안 — 상인은 둥근 러그 위, 문턱은 아래쪽 발판 위이고 가구 · 계산대는 못 지나감(그림에서 잰 자리)", async () => {
  const map = createShopWalkMap();
  // 그림의 자리(public/reading-plaza/shop/interior.webp) — 둥근 러그 · 계산대 · 책장 · 소파 · 화분 · 발판
  const RUG = { x: 832, y: 358, rx: 127, ry: 47 }, MAT = [668, 857, 1005, 925];
  assert.ok(((SHOP_MERCHANT.x - RUG.x) / RUG.rx) ** 2 + ((SHOP_MERCHANT.y - RUG.y) / RUG.ry) ** 2 < 1, "상인의 발이 둥근 러그 위");
  assert.ok(SHOP_EXIT.x - SHOP_EXIT.rx >= MAT[0] && SHOP_EXIT.x + SHOP_EXIT.rx <= MAT[2] && SHOP_EXIT.y - SHOP_EXIT.ry >= MAT[1], "문턱은 발판 위");
  for (const [name, x, y] of [["계산대", 1165, 330], ["책장", 100, 360], ["1인 소파", 1497, 340], ["큰 화분", 1612, 350], ["뒤쪽 벽", 500, 300]]) {
    assert.equal(map.walkable(x, y), false, name);
  }
  for (const [name, x, y] of [["계산대 앞", 1165, 400], ["책장 앞", 100, 430], ["계산대와 소파 사이", 1388, 345], ["왼쪽 끝", 40, 600], ["오른쪽 끝", 1632, 600], ["방 한가운데", 836, 600]]) {
    assert.equal(map.walkable(x, y), true, name);
  }
  // 들어와 서는 자리에서 상인 앞 · 계산대 앞 · 문턱까지 곧게 닿음
  for (const to of [SHOP_TALK_SPOT, { x: 1165, y: 400 }, { x: SHOP_EXIT.x, y: SHOP_EXIT.y }]) assert.deepEqual(map.reach(SHOP_SPAWN, to), to);
  // 막힌 자리는 모두 그림 안
  for (const [x0, y0, x1, y1] of SHOP_BLOCKS) assert.ok(x0 >= 0 && y0 >= 0 && x1 <= SHOP_SCENE.width && y1 <= SHOP_SCENE.height && x0 < x1 && y0 < y1);
  // 상인 자리 · 상인 앞의 바닥은 가구가 아닌 밝은 나무 바닥 · 러그(그림의 그 점이 어둡지 않음)
  const { data, info } = await sharp(file(SHOP_SCENE.background)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const light = (x, y) => { const i = (Math.round(y) * info.width + Math.round(x)) * 3; return data[i] + data[i + 1] + data[i + 2]; };
  for (const p of [SHOP_TALK_SPOT, SHOP_SPAWN, { x: 1165, y: 400 }]) assert.ok(light(p.x, p.y) > 330, `바닥 ${p.x},${p.y} 밝기 ${light(p.x, p.y)}`);
});
