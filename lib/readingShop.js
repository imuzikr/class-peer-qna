// =============================================================
// 소품 상점 — 책 광장의 상점 건물 안(선생님 요청 · 2026년 12월)
// -------------------------------------------------------------
// 학생이 책 광장의 상점 건물을 눌러 들어오면, 가만히 서 있는 상인과 이야기하며 글냥으로 아지트의 소품 · 방 배경을 삽니다
// (글냥의 셈 · 값은 lib/geulnyang.js, 지갑은 서버 — GEULNYANG.md). 상점은 개인 아지트처럼 **혼자 들어가는 방**입니다:
// 들어올 때 광장의 실시간 연결을 놓고, 자리 · 걸음을 어디에도 적지 않습니다(규칙 · Realtime Database를 건드리지 않음).
//
// 이 파일은 순수한 셈입니다(시험 tests/unit/readingShop.test.mjs) — 방의 자리 · 걷는 길 · 진열(무엇을 파나) · 상인의 말.
// 화면은 components/reading/ReadingShop.jsx.
//
// [그림과 자리] 방 그림(public/reading-plaza/shop/interior.webp)은 광장 · 교실과 같은 크기(1672×941)입니다.
// 아래 좌표(바닥 · 상인이 서는 자리 · 문턱)는 **그림에서 잰 값**이라, 그림을 바꾸면 다시 재세요.
// =============================================================
import { GN_SKIN_LEVEL, geulnyangText } from "./geulnyang.js";
import { HIDEOUT_ITEMS, HIDEOUT_SKINS, HIDEOUT_SLOTS } from "./readingHideout.js";

export const SHOP_SCENE = Object.freeze({ width: 1672, height: 941, background: "/reading-plaza/shop/interior.webp" });
export const SHOP_ART = Object.freeze({
  // 상인 — 서 있는 전신(도트 · 투명 배경)과 대화창의 초상화 셋(기본 · 반가움 · 곤란함)
  merchant: "/reading-plaza/shop/merchant.webp",
  portraits: Object.freeze({ neutral: "/reading-plaza/shop/merchant-neutral.webp", happy: "/reading-plaza/shop/merchant-happy.webp", sorry: "/reading-plaza/shop/merchant-sorry.webp" }),
});
export const SHOP_MERCHANT_NAME = "부엉이 상인";

// ── 방의 자리(그림에서 잰 값 · 2026년 12월 선생님이 주신 상점 안 그림) ──────────
// 걸을 수 있는 바닥(발이 닿는 점) · 상인이 서는 자리(발) · 말을 걸 수 있는 거리 · 들어와 서는 자리 · 나가는 문턱(타원)
//   그림에서: 뒤쪽 벽(진열 선반)의 아랫변 y≈322 · 가운데 둥근 러그 (832, 358) 반지름 127 × 47 — 상인이 서는 자리 ·
//   그 오른쪽 계산대 x 987~1344 · y 255~362 · 왼쪽 책장 x 25~180(아랫변 395) · 오른쪽 1인 소파 x 1432~1562(발 355) ·
//   큰 화분 x 1580~1645(아랫변 372) · 양옆 기둥(아랫변 412) · 아래쪽 발판 x 668~1005 · y 857~925.
export const SHOP_FLOOR = Object.freeze([[10, 334], [1662, 334], [1662, 936], [10, 936]].map((p) => Object.freeze(p)));
// 상인 — 둥근 러그 위에 섭니다. width · height는 그림(public/reading-plaza/shop/merchant.webp 240×294)의 비율 그대로
// (상점 안의 내 캐릭터는 몸의 키가 170쯤으로 크게 섭니다 — 상인은 그보다 조금 크게)
export const SHOP_MERCHANT = Object.freeze({ x: 832, y: 376, width: 150, height: 184 });
// 상인 앞에 서는 자리 — 상인의 왼쪽 앞(둘이 겹쳐 서로의 얼굴 · 이름표를 가리지 않게)
export const SHOP_TALK_SPOT = Object.freeze({ x: 722, y: 442 });
export const SHOP_TALK_NEAR = 150;
export const SHOP_SPAWN = Object.freeze({ x: 836, y: 806 });
export const SHOP_EXIT = Object.freeze({ x: 836, y: 896, rx: 140, ry: 28 });
// 못 지나가는 자리(상인의 발자리 · 가구 · 계산대 · 기둥) — [x0, y0, x1, y1]. 걷는 길은 여기에 발의 반지름만큼 더 물러섭니다.
export const SHOP_BLOCKS = Object.freeze([
  [SHOP_MERCHANT.x - 62, SHOP_MERCHANT.y - 38, SHOP_MERCHANT.x + 62, SHOP_MERCHANT.y + 10],
  [0, 300, 180, 384],        // 왼쪽 책장
  [0, 300, 22, 412],         // 왼쪽 기둥
  [987, 300, 1344, 358],     // 계산대
  [1432, 300, 1562, 350],    // 1인 소파
  [1578, 300, 1650, 368],    // 큰 화분
  [1648, 300, 1672, 412],    // 오른쪽 기둥
].map((block) => Object.freeze(block)));
const FOOT = 18;   // 발의 반지름 — 벽 · 가구에 이만큼 못 다가감

function insidePolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inBlock = (x, y, [x0, y0, x1, y1], pad = 0) => x > x0 - pad && x < x1 + pad && y > y0 - pad && y < y1 + pad;

/**
 * 상점의 걷는 길 — 바닥(다각형) 안이고 막힌 자리 밖이면 걸을 수 있습니다. 방이 작고 가운데가 비어 있어 길 찾기 없이
 * 곧게 걷습니다(누른 곳으로 걸어가다 막히면 섬). 방향키는 막힌 쪽을 빼고 미끄러집니다.
 *   walkable(x, y) · step(지금, dx, dy) → 다음 자리 · nearest(x, y) → 가장 가까운 걸을 수 있는 자리 · reach(지금, 목표) → 곧게 갈 수 있는 끝
 */
export function createShopWalkMap({ floor = SHOP_FLOOR, blocks = SHOP_BLOCKS, scene = SHOP_SCENE } = {}) {
  const walkable = (x, y) => x >= FOOT && y >= FOOT && x <= scene.width - FOOT && y <= scene.height - 8
    && insidePolygon(x, y, floor) && insidePolygon(x - FOOT, y, floor) && insidePolygon(x + FOOT, y, floor)
    && !blocks.some((block) => inBlock(x, y, block, FOOT));
  const step = (from, dx, dy) => {
    const full = { x: from.x + dx, y: from.y + dy };
    if (walkable(full.x, full.y)) return full;
    if (dx && walkable(from.x + dx, from.y)) return { x: from.x + dx, y: from.y };
    if (dy && walkable(from.x, from.y + dy)) return { x: from.x, y: from.y + dy };
    return from;
  };
  const nearest = (x, y) => {
    if (walkable(x, y)) return { x, y };
    let best = null;
    for (let r = 8; r <= 900 && !best; r += 8) {
      for (let a = 0; a < 24; a += 1) {
        const px = x + Math.cos(a * Math.PI / 12) * r, py = y + Math.sin(a * Math.PI / 12) * r;
        if (walkable(px, py)) { best = { x: Math.round(px), y: Math.round(py) }; break; }
      }
    }
    return best ?? { ...SHOP_SPAWN };
  };
  // 곧게 걸어 닿을 수 있는 가장 먼 자리(4px씩 나아가며 봄) — 막히면 그 앞에서 섬
  const reach = (from, to) => {
    const target = nearest(to.x, to.y), length = Math.hypot(target.x - from.x, target.y - from.y);
    if (length < 1) return { ...from };
    let last = { ...from };
    for (let d = 4; d <= length; d += 4) {
      const point = { x: from.x + (target.x - from.x) * d / length, y: from.y + (target.y - from.y) * d / length };
      if (!walkable(point.x, point.y)) return last;
      last = point;
    }
    return target;
  };
  return { walkable, step, nearest, reach, spawn: { ...SHOP_SPAWN } };
}
/** 문턱 위에 서 있나(나가는 자리). */
export function shopAtExit(point, margin = 0) {
  const dx = (point.x - SHOP_EXIT.x) / (SHOP_EXIT.rx + margin), dy = (point.y - SHOP_EXIT.y) / (SHOP_EXIT.ry + margin);
  return dx * dx + dy * dy <= 1;
}
/** 상인에게 말을 걸 수 있는 거리인가. */
export const shopNearMerchant = (point) => Math.hypot(point.x - SHOP_TALK_SPOT.x, point.y - SHOP_TALK_SPOT.y) <= SHOP_TALK_NEAR;

// ── 진열 — 무엇을 파나 ──────────────────────────────────────
// 묶음은 아지트의 '아지트 꾸미기' 패널과 같은 차례 · 같은 이름입니다(자리 이름은 카탈로그의 slot).
export const SHOP_GROUPS = Object.freeze([
  { id: "skin", label: "방 배경", slots: [] },
  { id: "furniture", label: "가구·러그", slots: ["rug", "cushion", "desk", "pencil-caddy", "shelf", "wall-shelf", "desk-calendar"] },
  { id: "reading", label: "독서 도구", slots: ["bookmark-rack", "bookstand", "bookends", "pet-water", "hourglass"] },
  { id: "pet", label: "펫 소품", slots: ["bed", "pet-toys", "badge-display"] },
  { id: "garden", label: "조명·정원", slots: ["lamp", "mood-light", "plant", "cover-display", "terrarium", "hanging-planter"] },
  { id: "wall", label: "벽·시간", slots: ["wall", "memo-board", "clock"] },
  { id: "keepsakes", label: "보물·기념", slots: ["music-box", "chest", "travel-case", "garland", "book-trophy", "door-plaque"] },
].map((group) => Object.freeze({ ...group, slots: Object.freeze(group.slots) })));
const SLOT_LABEL = new Map(HIDEOUT_SLOTS.map((slot) => [slot.id, slot.label]));
const THEME_NAME = { forest: "숲속", starlight: "별빛", explorer: "탐험", coastal: "바닷가" };

/**
 * 한 묶음의 진열 — 파는 물건들(값이 있는 것만 · 기본형은 팔지 않음).
 * 줄마다 { id(지갑에 적히는 id), kind, name, kindLabel(종류 · 테마), price, buyLevel, src, owned, lowLevel, short(모자란 글냥) }.
 * owned — 가진 물건의 id 목록 · level — 독서 레벨 · balance — 가진 글냥.
 */
export function shopShelf(groupId, { owned = [], level = 1, balance = 0 } = {}) {
  const group = SHOP_GROUPS.find((entry) => entry.id === groupId);
  if (!group) return [];
  const mine = new Set(owned);
  const row = (entry) => ({
    ...entry, owned: mine.has(entry.id), lowLevel: entry.buyLevel > 0 && level < entry.buyLevel,
    short: Math.max(0, entry.price - Math.max(0, balance)),
  });
  if (group.id === "skin") {
    return HIDEOUT_SKINS.filter((skin) => skin.price).map((skin) => row({
      id: skin.shopId, kind: "skin", name: skin.name, kindLabel: "방 배경", price: skin.price, buyLevel: skin.buyLevel, src: skin.src, theme: skin.theme,
    }));
  }
  return group.slots.flatMap((slot) => HIDEOUT_ITEMS.filter((item) => item.slot === slot && item.price).map((item) => row({
    id: item.id, kind: "item", name: item.name, kindLabel: `${SLOT_LABEL.get(slot) ?? "소품"} · ${THEME_NAME[item.theme] ?? "기본"}`,
    price: item.price, buyLevel: item.buyLevel, src: item.src, theme: item.theme, slot,
  })));
}

// ── 상인의 말 ────────────────────────────────────────────────
// mood — 초상화(neutral · happy · sorry). 말은 한 곳에 모아 둡니다(화면이 지어내지 않게).
const line = (mood, text) => ({ who: "merchant", mood, text });
export const SHOP_LINES = Object.freeze({
  greet: (name) => line("happy", `어서 와요, ${name}! 책을 읽어 모은 글냥으로 아지트를 꾸밀 소품을 골라 봐요.`),
  greetTeacher: () => line("happy", "어서 오세요, 선생님! 선생님은 아지트의 모든 소품을 그냥 쓰실 수 있어요. 진열만 둘러보고 가세요."),
  menu: () => line("neutral", "무엇을 보여 드릴까요?"),
  browse: (label) => line("neutral", `${label}은(는) 이런 것들이 있어요. 마음에 드는 것을 골라 봐요.`),
  offer: (entry) => line("neutral", `‘${entry.name}’은(는) ${geulnyangText(entry.price)}이에요. 사 갈래요? 산 뒤에는 되돌릴 수 없어요.`),
  owned: (entry) => line("happy", `‘${entry.name}’은(는) 이미 가지고 있네요. 아지트의 ‘아지트 꾸미기’에서 놓아 봐요.`),
  lowLevel: (entry) => line("sorry", `미안해요, ‘${entry.name}’은(는) 독서 레벨 ${entry.buyLevel}부터 팔 수 있어요. 조금만 더 읽고 다시 와요.`),
  short: (entry) => line("sorry", `어쩌죠, 글냥이 ${geulnyangText(entry.short)} 모자라요. 책을 더 읽고 다시 와요. 기다릴게요.`),
  bought: (entry, balance) => line("happy", `고마워요! ‘${entry.name}’은(는) 이제 손님 거예요. 남은 글냥은 ${geulnyangText(Math.max(0, balance))}이에요. 아지트에 가서 놓아 봐요.`),
  failed: (message) => line("sorry", message || "미안해요, 지금은 팔 수가 없네요. 잠시 뒤에 다시 말해 줘요."),
  bye: () => line("happy", "또 와요! 좋은 책 많이 읽어요."),
  skinNote: () => line("neutral", `방 배경은 독서 레벨 ${GN_SKIN_LEVEL}부터 살 수 있어요. 방의 분위기를 통째로 바꿔 준답니다.`),
});
/** 조사 '은(는)'을 받침에 맞게 — 상인의 말을 자연스럽게(한글로 끝나지 않으면 '은(는)' 그대로). */
export function shopJosa(text) {
  return String(text).replace(/([가-힣])([’'”"]?)은\(는\)/g, (all, ch, quote) => `${ch}${quote}${(ch.charCodeAt(0) - 0xac00) % 28 ? "은" : "는"}`);
}
/** 학생이 고른 말(대화창에 내 초상화와 함께 잠깐 섬). */
export const SHOP_REPLIES = Object.freeze({
  pick: (label) => `${label} 보여 주세요.`,
  item: (entry) => `‘${entry.name}’ 살게요.`,
  buy: () => "네, 살게요!",
  back: () => "다른 것도 볼게요.",
  bye: () => "다음에 올게요.",
});
