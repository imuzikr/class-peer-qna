// =============================================================
// 책 광장의 지도 — 방(광장 · 교실) · 걷는 길 · 여는 곳 · 포털 · 시점 (components/reading/ReadingPlaza.jsx의 무대만 씀)
// -------------------------------------------------------------
// 공유 사본 · 목록의 셈(lib/readingPlaza.js)과 갈라 둡니다 — 이 파일은 광장 탭을 열 때만 내려받습니다
// (ReadingHub가 무대를 그때 불러옴). 서버는 쓰지 않습니다.
//
// **방이 둘입니다**(선생님 요청 — 교실). 책 광장(마당)과 교실이 같은 크기의 그림 한 장씩이고, 바닥의 포털로 오갑니다.
//   · PLAZA_ROOM       책 광장 — 문이 없는 그림(plaza.webp). 관리자 설정의 '교실'을 끈 반은 이 방 하나뿐입니다.
//   · PLAZA_DOOR_ROOM  책 광장 — 같은 문 없는 그림에 왼쪽 아래 교실 포털. 기존 이름은 호출부 호환을 위해 유지합니다.
//   · PLAZA_HIDEOUT_ROOM 책 광장 — 교실 포털과 오른쪽 위 개인 아지트 포털. 교실 · 아지트를 모두 켠 반.
//   · PLAZA_HIDEOUT_ONLY_ROOM 책 광장 — 오른쪽 위 개인 아지트 포털 하나. 교실은 끄고 아지트만 켠 반(아지트는 교실과 따로 —
//     선생님 요청 · 2026년 12월).
//   · CLASSROOM_ROOM   교실 — 칠판 · 책상 30개(자리표의 30자리와 같은 6칸 × 5줄 · 책상마다 동그란 러그) · 왼쪽 아래 광장 포털.
// 걷는 길의 셈(plazaWalkable · plazaPath …)은 모두 마지막 인자로 방을 받습니다(안 주면 문 없는 광장 — 예전 그대로).
// **포털 · 러그 · 책상과 의자는 배경에 그려져 있지 않습니다**(선생님이 주신 분리 그림) — 화면이 이 파일의 좌표대로 따로
// 그립니다. 그래서 자리의 좌표를 바꾸면 그림 · 걷는 길 · '내 자리'의 범위가 함께 바뀝니다.
// =============================================================

// ── 지도 — 걷는 길 ─────────────────────────────────────────────
// 좌표는 배경 그림(public/reading-plaza/*.webp)의 원본 크기(1672×941) 기준 px입니다 — 세 그림이 모두 같은 크기라
// 화면 확대 · 시점의 셈(아래 plazaView · plazaCamera)을 방마다 따로 두지 않습니다. 화면은 %로 바꿔 놓습니다.
// 캐릭터의 자리는 '발'입니다. 캐릭터는 늘 배경 그림 위에 그려지므로, 배경에 그려진 키 큰 물건(가판대 · 분수 ·
// 그네)의 **뒤쪽**까지 못 가는 곳으로 막아 캐릭터가 지붕 위에 올라선 듯 보이지 않게 합니다. 교실의 책상·의자는
// 따로 세워 그리는 그림이라 뒤쪽을 막지 않고, 책상 뒤에 선 캐릭터를 책상이 가리게 그립니다(아래 plazaLayer).
// 배경 그림을 바꾸면 이 값들도 함께 다시 재세요(시험 tests/unit/readingPlaza.test.mjs · readingClassroom.test.mjs가
// 길이 이어지는지 봅니다).
export const PLAZA_W = 1672;
export const PLAZA_H = 941;
export const PLAZA_CELL = 16;
// 그 앞에 섰다고 치는 거리(px) — 이 안이면 '열기' 안내가 뜨고 A(또는 Enter)로 엽니다.
export const PLAZA_NEAR = 96;

// 방 하나 — { id, art(배경 그림의 주소 — 앱에 든 그림), floor(걸을 수 있는 바닥의 테두리 · 시계 방향), ellipses · rects(바닥 안의 못 가는 곳),
//             spawn(처음 서는 자리), spawnArea(여럿이 흩어 설 띠), spots(눌러서 여는 곳), portals(다른 방으로 가는 포털) }
const frozenPoint = (p) => Object.freeze({ x: p.x, y: p.y });
function defineRoom(def) {
  return Object.freeze({
    ...def,
    floor: Object.freeze(def.floor.map((p) => Object.freeze(p))),
    ellipses: Object.freeze((def.ellipses ?? []).map((e) => Object.freeze({ ...e }))),
    rects: Object.freeze((def.rects ?? []).map((r) => Object.freeze([...r]))),
    spawn: frozenPoint(def.spawn),
    spawnArea: Object.freeze({ ...def.spawnArea }),
    spots: Object.freeze((def.spots ?? []).map((s) => Object.freeze({ ...s, stand: frozenPoint(s.stand), sign: frozenPoint(s.sign), rect: Object.freeze([...s.rect]) }))),
    portals: Object.freeze((def.portals ?? []).map((g) => Object.freeze({ ...g, art: Object.freeze({ ...g.art }), sign: frozenPoint(g.sign), rect: g.rect ? Object.freeze([...g.rect]) : null }))),
  });
}

// ── 책 광장 ──
// 걸을 수 있는 바닥(돌 깔린 마당)의 테두리 — 시계 방향. 교실을 켜도 같은 문 없는 마당을 씁니다.
const PLAZA_FLOOR_HEAD = [
  [352, 216], [1300, 216], [1368, 240], [1492, 264], [1452, 290], [1452, 452], [1596, 456], [1602, 484],
  [1626, 556], [1660, 590], [1392, 596], [1392, 804], [1470, 850], [1432, 926], [244, 926],
];
const PLAZA_FLOOR_TAIL = [[212, 500], [60, 498], [60, 466], [208, 464], [208, 292], [108, 270], [256, 208], [330, 184]];
// 문 없는 그림 — 소품 상점(한때 둘째 가판대) 아래까지 마당
const PLAZA_CORNER = [[216, 862], [132, 782], [52, 704], [212, 694]];
// 바닥 안의 못 가는 곳 — 분수(둥근 받침 + 그 뒤의 물줄기 기둥)
const PLAZA_FOUNTAIN = [{ cx: 836, cy: 496, rx: 136, ry: 66 }, { cx: 836, cy: 426, rx: 78, ry: 54 }];
// 처음 서는 자리 — 책꽂이와 분수 사이(마당 위쪽 가운데).
// 맵이 화면을 가득 채우면서 넓은 화면에서는 그림의 위아래 일부만 보이는데(아래 plazaView), 처음에 책꽂이와 가판대가
// 함께 보이려면 위쪽에 서야 합니다. 한때 마당 아래쪽(836, 760)이었고, 그러면 책꽂이가 화면 밖이었습니다.
// 책꽂이 앞(stand)에서는 PLAZA_NEAR보다 멀어, 들어서자마자 '눌러서 열기'가 깜빡이지 않습니다.
export const PLAZA_SPAWN = Object.freeze({ x: 836, y: 330 });
// 여럿이 흩어 설 띠(lib/readingPlazaLive.js의 plazaSpawnFor) — 책꽂이와 분수 사이
const PLAZA_SPAWN_AREA = { cx: 836, halfW: 250, top: 296, h: 68 };
// 눌러서 여는 곳 — rect는 그림에서 그 물건이 차지한 자리(누르는 곳), stand는 그 앞에 서는 자리,
// sign은 이름표 자리(align — 그 점이 이름표의 왼쪽 끝 · 가운데 · 오른쪽 끝인가. 가장자리의 가판대는
// 이름표가 그림 밖으로 잘리지 않게 안쪽으로 뻗습니다).
// 가판대는 둘입니다 — 왼쪽 아래의 둘째 가판대(보라색 차양 · stall-2)는 배경에서 지우고 그 자리에 소품 상점을 지었습니다
// (선생님 요청 · 2026년 12월 · scripts/plaza-shop-site.mjs). 가판대는 어느 것이든 같은 '독서 발자국' 창을 엽니다.
const PLAZA_SPOT_LIST = [
  { id: "shelf", place: "shelf", label: "책꽂이", rect: [542, 0, 1134, 205], stand: { x: 836, y: 222 }, sign: { x: 836, y: 30 }, align: "center" },
  { id: "stall-1", place: "stall", label: "가판대", rect: [36, 292, 206, 462], stand: { x: 250, y: 436 }, sign: { x: 40, y: 290 }, align: "left" },
  { id: "stall-3", place: "stall", label: "가판대", rect: [1456, 282, 1620, 446], stand: { x: 1414, y: 420 }, sign: { x: 1636, y: 278 }, align: "right" },
];
// 포털 — 바닥에 따로 놓는 그림(PORTAL_ART — 두 방이 같은 그림)과 그 안에서 도는 빛. 발이 안쪽 타원(rx · ry)에
// 들어서면 to의 방으로 옮겨 갑니다.
//   x · y  못(안쪽 소용돌이)의 가운데 — 들어서는 타원의 가운데이자 건너와 서는 자리
//   art    포털 그림을 놓을 상자 { x · y(가운데), w, h } — 도트 포털은 금빛 테가 고르게 둘러 그림의 가운데가 곧 못의 가운데
//   swirl  도는 빛을 얹을 크기(반지름 — 안쪽 청록 소용돌이의 크기, 도는 빛 그림은 그 안의 72%) · ring 금빛 테 · 손잡이까지의
//          크기(누르면 포털로 걸어감). 셋 다 **새 도트 포털의 보이는 크기**로 잽니다(선생님 요청 — 2026년 11월 도트 그림으로
//          바꾸며 포털의 보이는 폭이 227 → 156px로 좁아짐). 예전 크기(도는 빛 90 × 33 · 테 112 × 46 · 들어서는 곳 58 × 20)를
//          되살리면 도는 빛이 금테를 덮고, 포털 밖을 눌러도 포털로 걸어갑니다. 들어서는 타원도 소용돌이에 대한 비율(64%)을 그대로 두었습니다.
//   sign   이름표 자리(이름표의 아랫변) · rect 실제 문 그림이 있는 경우에만 추가로 누르는 자리(없으면 null)
// 교실 포털 — 마당 왼쪽 아래. 소품 상점을 처음 지을 때 잠깐 (510,810)으로 옮겼다가, 상점을 둘째 가판대 자리에 놓으며
// 원래 자리로 되돌렸습니다(선생님 요청 · 2026년 12월 "포털 위치도 원래 위치로").
export const PLAZA_PORTAL = Object.freeze({ x: 254, y: 810 });
// ── 소품 상점(건물) — 둘째 가판대(보라색 차양)가 있던 자리(선생님 요청 · 2026년 12월) ──
// 배경에 그려져 있지 않습니다 — 배경에서는 그 가판대만 지우고(scripts/plaza-shop-site.mjs), 건물은 화면이 이 상자대로
// 따로 얹습니다(그림 public/reading-plaza/shop/building.webp · 480×513).
//   art    놓는 상자 { x(가운데) · base(바닥에 닿는 아랫변) · w · h } — 그림의 비율 그대로
//   rect   누르는 곳(그림의 상자) · block 건물이 바닥을 차지하는 자리(못 지나감 — 두 가판대 사이의 좁은 틈과 오른쪽 처마 ·
//          등불 밑까지 막아, 건물 뒤에 가려 서는 일이 없게. 건물의 왼쪽 · 가운데는 본디 마당 밖입니다)
//   stand  문 앞에 서는 자리(들어갈 때 걸어가는 곳 · 상점에서 나와 서는 자리) · near 그 앞에 섰다고 치는 거리
//   sign   이름표 자리(이름표의 아랫변 — 지붕 높이) · align 그 점이 이름표의 왼쪽 끝(가장자리의 건물이라, 가운데에 맞추면
//          좁은 화면에서 '눌러서 들어가기'까지 뜬 이름표가 그림 밖으로 잘립니다 — 가판대의 이름표와 같은 까닭)
// 그림 · 자리를 바꾸면 함께 다시 재세요(tests/unit/shopArtFit.test.mjs가 그림의 비율 · 길을 봅니다).
// 들어가는 것은 포털처럼 밟아서가 아니라 **건물을 누르거나 문 앞에서 A**입니다(지나가다 빨려 들어가지 않게).
export const PLAZA_SHOP = Object.freeze({
  id: "shop", label: "소품 상점", src: "/reading-plaza/shop/building.webp",
  art: Object.freeze({ x: 122, base: 712, w: 220, h: 235 }),
  rect: Object.freeze([12, 477, 232, 712]),
  block: Object.freeze([8, 466, 236, 714]),
  stand: Object.freeze({ x: 122, y: 732 }),
  sign: Object.freeze({ x: 64, y: 535 }),
  align: "left",
  near: 56,
});
// 책꽂이 오른쪽과 정자 사이, 가장자리의 아지트 포털. 책꽂이 · 가판대로 오가는 길에서는 조금 떨어져 있습니다.
export const PLAZA_HIDEOUT_PORTAL = Object.freeze({ x: 1240, y: 270 });
// 아지트에서 광장으로 돌아오면 포털 아래의 빈 바닥에 섭니다(재진입 여유 타원 밖).
export const PLAZA_HIDEOUT_RETURN = Object.freeze({ x: 1240, y: 350 });
export const CLASSROOM_PORTAL = Object.freeze({ x: 180, y: 850 });
// 교실 뒤쪽은 왼쪽이 광장, 오른쪽 문 앞이 개인 아지트입니다. 둘 다 책상 줄에서 떨어진 자리입니다.
export const CLASSROOM_HIDEOUT_PORTAL = Object.freeze({ x: 1475, y: 855 });
// 아지트에서 돌아오면 포털 밖에 섭니다. 돌아온 즉시 다시 들어가거나 책상 앞에 앉지 않게 합니다.
export const CLASSROOM_HIDEOUT_RETURN = Object.freeze({ x: 1295, y: 829 });
export const PORTAL_ART = Object.freeze({ src: "/reading-plaza/portal.webp", swirl: "/reading-plaza/portal-swirl.webp", w: 230, h: 100, drop: 0 });
const PORTAL_SIZE = { rx: 37, ry: 19, swirl: Object.freeze({ rx: 58, ry: 30 }), ring: Object.freeze({ rx: 77, ry: 47 }) };
// 이름표는 포털 그림의 윗변 바로 위에 답니다(못에서 이만큼 위가 이름표의 아랫변 · 원본 px).
// 그 자리는 포털 한가운데에 선 캐릭터의 머리 높이라, 방을 막 건너온 동안에는 무대가 그 이름표를 잠깐 걷습니다
// (ReadingPlaza의 onGate — 벗어나면 다시 보임). 캐릭터의 머리 위로 올려 띄우는 길은 쓰지 않습니다 — 캐릭터의 키(88px)와
// 이름표(화면 px)를 넘기려면 포털에서 80px 넘게 떨어져, 무엇의 이름표인지 알 수 없게 됩니다.
const PORTAL_SIGN_UP = 53;
const portalAt = (center) => ({
  ...center, ...PORTAL_SIZE,
  art: { x: center.x, y: center.y + PORTAL_ART.drop, w: PORTAL_ART.w, h: PORTAL_ART.h },
  sign: { x: center.x, y: center.y - PORTAL_SIGN_UP },
});

export const PLAZA_ROOM = defineRoom({
  id: "plaza", name: "책 광장", art: "/reading-plaza/plaza.webp",
  floor: [...PLAZA_FLOOR_HEAD, ...PLAZA_CORNER, ...PLAZA_FLOOR_TAIL], ellipses: PLAZA_FOUNTAIN, rects: [PLAZA_SHOP.block],
  spawn: PLAZA_SPAWN, spawnArea: PLAZA_SPAWN_AREA, spots: PLAZA_SPOT_LIST,
  // 소품 상점 — 광장의 모든 변형에 같은 건물이 섭니다(들어갈 수 있는가는 화면이 반 설정으로 가림)
  shop: PLAZA_SHOP,
});
export const PLAZA_DOOR_ROOM = defineRoom({
  ...PLAZA_ROOM,
  portals: [{ id: "to-classroom", to: "classroom", ...portalAt(PLAZA_PORTAL), label: "교실로" }],
});
export const PLAZA_HIDEOUT_ROOM = defineRoom({
  ...PLAZA_DOOR_ROOM,
  portals: [...PLAZA_DOOR_ROOM.portals, { id: "to-hideout", to: "hideout", ...portalAt(PLAZA_HIDEOUT_PORTAL), label: "나의 아지트로" }],
});
export const PLAZA_HIDEOUT_ONLY_ROOM = defineRoom({
  ...PLAZA_ROOM,
  portals: [{ id: "to-hideout", to: "hideout", ...portalAt(PLAZA_HIDEOUT_PORTAL), label: "나의 아지트로" }],
});
// 책 광장의 여는 곳(책꽂이 하나 · 가판대 둘) — 모든 광장 변형은 같은 그림과 서는 자리를 씁니다.
export const PLAZA_SPOTS = PLAZA_ROOM.spots;

// ── 교실 ──
// 책상 30개 — 6칸 × 5줄이 **한 줄씩 떨어져** 놓입니다(선생님 요청 — 한때 두 칸씩 짝지은 세 묶음이었음). **자리표의 30자리와
// 같은 차례**입니다(자리 번호 i = 줄 × 6 + 칸 · '학생 보기' — 칠판이 위).
// 책상마다 **동그란 러그**가 깔려 있고, 그 러그가 곧 '내 자리에서 무엇을 할 수 있는 범위'입니다(선생님 요청 — 러그 위에
// 서면 책상 위에 물음표가 뜸 · 판정은 lib/readingClassroom.js의 classroomNearSeat).
// 값은 선생님이 주신 배치 자료(layout.json)의 것입니다 — 러그의 가운데(가로 6 · 세로 5).
export const CLASSROOM_COLS = 6;
export const CLASSROOM_ROWS = 5;
const DESK_X = [355, 550, 748, 945, 1144, 1332];
const RUG_Y = [369, 460, 552, 644, 734];
// 러그 — 그림(rug.webp · 투명한 가장자리가 있음)을 놓는 상자(w × h)와 그 안에서 **실제로 보이는** 타원의 반지름(rx · ry).
// 도트 러그(넓은 타원 수정본)의 보이는 반지름은 83.1 × 34.2입니다 — 처음 받은 도트 러그는 폭이 좁아(63) 책상 옆에 서는 자리 ·
// 펫 자리가 러그 밖이었고, 작가가 예전 러그의 폭으로 다시 그렸습니다.
export const CLASSROOM_RUG = Object.freeze({ src: "/reading-plaza/rug.webp", w: 190, h: 84, rx: 84, ry: 35 });
// 러그에 '올라섰다'고 치는 여유(원본 px) — 발이 닿는 점은 한 점이지만 캐릭터의 발은 폭이 있어, 가장자리를 밟으면 올라선 것으로 봅니다.
// 옆 책상의 러그와는 20~31px(복도 한가운데의 맨바닥), 앞뒤 줄의 러그와는 20~22px 떨어져 있어 여유를 두어도 겹치지 않습니다.
export const CLASSROOM_RUG_REACH = 5;
// 책상과 의자 한 세트 — 그림(desk-chair.webp)을 놓는 상자(w × h). 상자의 위쪽은 러그 가운데보다 lift만큼 위입니다.
// chair는 같은 상자에 겹쳐 그리는 '의자만'의 그림 — 앉은 캐릭터 위에 한 번 더 그려 등받이가 몸을 가리게 합니다
// (바닥 → 러그 → 책상·의자 → 캐릭터 → 의자). 그림(360 × 312)은 이 상자의 네 배입니다(scripts/import-pixel-art.mjs가 크기를 확인).
export const CLASSROOM_DESK = Object.freeze({ src: "/reading-plaza/desk-chair.webp", chair: "/reading-plaza/chair-front.webp", w: 90, h: 78, lift: 59 });
// **못 가는 곳은 책상·의자 한 벌이 바닥에서 차지하는 자리뿐입니다** — 자리마다 하나(아래 CLASSROOM_ROOM.rects · 러그 가운데 기준).
// 그림(desk-chair.webp)을 재 보면 책상 윗판은 상자 위에서 5~33px에 그려지고, 책상 다리는 60px · 의자 앞다리는 74px에서
// 바닥에 닿습니다. 윗판의 앞뒤 폭(28px)만큼 다리를 거슬러 올라가면 책상 뒷다리가 바닥에 닿는 곳은 상자 위에서 32px쯤 —
// 그래서 바닥의 자리는 러그 가운데 위 27px(책상 뒤) ~ 아래 15px(의자 앞다리)이고, 발이 거기에 붙지 않게 뒤로 4px · 앞으로
// 6px 여유를 둡니다. 윗판은 그 자리보다 위(화면에서)로 솟아 있으므로, 책상 뒤에 선 캐릭터는 다리가 책상에 가립니다
// (겹치는 차례 — 아래 plazaLayer · PlazaClassroom.jsx의 PlazaFurniture).
// **앞뒤 줄 사이는 가로로 다니는 길입니다**(선생님 요청 — 앞줄 의자 앞다리와 뒷줄 책상 뒷다리 사이, 발이 설 수 있는 폭 38~40px).
// 한때 책상 줄을 세로 띠(첫 줄 책상 위 ~ 맨 뒷줄 의자 아래)로 통째로 막아, 가로로는 칠판 앞 · 교실 뒤쪽으로만 돌아가야 했고,
// 첫 줄의 왼쪽 · 오른쪽 끝은 교탁 · 책장에 막혀 칠판 앞으로도 못 건넜습니다(왼쪽 끝에서 오른쪽 끝으로 가려면 교실 뒤로 돌아감).
// 그 띠를 되살리지 마세요. 첫 줄 책상 뒤(교탁 · 칠판 · 책장 앞)도 같은 길로 이어집니다.
// 다니는 길은 그 줄 사이 길과 책상 사이의 복도(80~91px) · 칠판 앞 · 교실 뒤쪽입니다. 러그는 책상보다 넓어 **양옆 복도로
// 30px 남짓씩** 나와 있고(앞뒤로도 의자 앞 · 책상 뒤로 조금), 거기에 서면 러그 위입니다. 복도 한가운데는 어느 러그도 아닌 맨바닥입니다.
const DESK_HALF = 54;        // 책상의 보이는 반폭(41) + 옆에 선 몸(반폭 25쯤)이 책상에 깊이 겹치지 않을 여유
export const DESK_BACK = 31; // 러그 가운데에서 위로 — 책상 뒷다리(27) + 4
export const DESK_FRONT = 21; // 러그 가운데에서 아래로 — 의자 앞다리(15) + 6
// 자리 하나 —
//   rug    러그의 가운데 · box 책상·의자 그림을 놓는 상자 [x0, y0, x1, y1]
//   desk   책상 윗면의 가운데(이름표 자리) · mark 물음표가 뜨는 자리(책상 윗면 — 말풍선의 아래 끝이 윗면의 앞쪽 가장자리.
//          책상 위쪽 허공에 띄우면 줄 사이가 좁아 앞줄 친구의 의자 · 이름표를 가립니다)
//   sit    앉았을 때 발이 닿는 점(의자) · chair 의자의 상자(등받이 위부터 다리까지 — 앉은 캐릭터의 이름표를 등받이에 답니다)
//   sides  책상 양옆의 러그 귀 — [왼쪽, 오른쪽] 저마다 { side(−1 · 1), stand(걸어와 서는 자리 · 일어섰을 때 서는 자리),
//          pet(주인이 앉아 있는 동안 펫이 기다리는 자리) }. 책상이 한 줄씩이라 어느 쪽 복도로든 다가옵니다.
//   stand · pet  오른쪽 귀의 것(어느 쪽인지 모를 때 쓰는 기본값)
const SEAT_STAND = 72;
const SEAT_PET = 70;
export const CLASSROOM_SEATS = Object.freeze(Array.from({ length: CLASSROOM_COLS * CLASSROOM_ROWS }, (_, index) => {
  const col = index % CLASSROOM_COLS;
  const row = (index - col) / CLASSROOM_COLS;
  const x = DESK_X[col];
  const rugY = RUG_Y[row];
  const top = rugY - CLASSROOM_DESK.lift;
  const sides = Object.freeze([-1, 1].map((side) => Object.freeze({
    side,
    stand: frozenPoint({ x: x + side * SEAT_STAND, y: rugY }),
    pet: frozenPoint({ x: x + side * SEAT_PET, y: rugY + 12 }),
  })));
  return Object.freeze({
    index, col, row,
    rug: frozenPoint({ x, y: rugY }),
    box: Object.freeze([x - CLASSROOM_DESK.w / 2, top, x + CLASSROOM_DESK.w / 2, top + CLASSROOM_DESK.h]),
    desk: frozenPoint({ x, y: top + 19 }),
    mark: frozenPoint({ x, y: top + 32 }),
    sit: frozenPoint({ x, y: top + 62 }),
    chair: Object.freeze([x - 26, top + 32, x + 26, top + 76]),
    sides,
    stand: sides[1].stand,
    pet: sides[1].pet,
  });
}));
// 앉은 캐릭터 — 뒷모습(칠판 쪽)으로 의자에 내려앉고, 의자 등받이 위쪽만 보입니다. 발에서 이만큼 위까지를 가립니다(원본 px —
// 가린 선이 등받이의 윗선(책상 상자의 위에서 32px — 도트 의자. 예전 의자는 35px)과 맞아, 등받이 옆으로 몸이 삐져나오지 않습니다).
export const CLASSROOM_SIT_HIDE = 30;
// 칠판의 그림과 앞쪽 바닥 — 가운데는 선생님이 처음 서는 자리일 뿐, 출석 상호작용은 아래 출석부 앞에서만 합니다.
export const CLASSROOM_BOARD = Object.freeze({ rect: Object.freeze([490, 84, 1182, 254]), x0: 440, x1: 1232, y: 330, standY: 292, markY: 160 });
// 칠판 오른쪽에 붙인 출석부 — x는 그림의 가운데, y는 아래 끝(원본 px). 그림을 누르는 상자와, 그 앞 바닥에
// 서서 A를 누르는 범위를 나눕니다. reach.minY는 벽 아래 바닥의 시작이라 벽 위의 점에서는 동작하지 않습니다.
// mark는 출석부 위에 고정해 선생님이 조금 움직여도 물음표가 따라다니지 않습니다.
export const CLASSROOM_ATTENDANCE_RECORD = Object.freeze({
  src: "/reading-plaza/attendance-register.webp", x: 1128, y: 224, w: 86, h: 116,
  rect: Object.freeze([1085, 108, 1171, 224]),
  stand: frozenPoint({ x: 1128, y: 292 }),
  reach: Object.freeze({ rx: 72, ry: 30, minY: 278 }),
  mark: frozenPoint({ x: 1128, y: 92 }),
});
// 벽시계 — 칠판 위 벽시계는 도트 배경에 빈 크림색 동그라미로 그려져 있어, 그 시계판(가운데 x · y, 지름 d — 원본 px)에
// 선생님이 주신 숫자 없는 벽시계의 시계판(점 12개 · 10시 10분의 두 바늘 · 금빛 축)을 얹습니다(PlazaClassroom.jsx의 PlazaFurniture).
// 그림은 scripts/prepare-classroom-clock.mjs가 아지트 시계 그림에서 떠냅니다 — 바늘은 움직이지 않습니다(진짜 시각이 아님).
// 배경을 바꾸면 이 숫자를 다시 재세요(시험 tests/unit/plazaArtFit.test.mjs가 그림과 견줌).
export const CLASSROOM_CLOCK = Object.freeze({ src: "/reading-plaza/classroom-clock.webp", x: 835, y: 44, d: 59 });

export const CLASSROOM_ROOM = defineRoom({
  id: "classroom", name: "교실", art: "/reading-plaza/classroom.webp",
  // 바닥 — 교탁(왼쪽 위 · 다리가 y 297에서 끝남) · 책장과 사물함(오른쪽 위 · 290) · 화분을 돌아, 오른쪽 벽과 열린 문,
  // 왼쪽 창가의 낮은 책장 앞까지. 교탁 · 책장 바로 앞은 첫 줄 책상 뒤와 이어지는 가로 길입니다(교탁 앞이 306이던 때는 첫 줄
  // 왼쪽 책상 위로 걸을 틈이 없었음).
  floor: [
    [192, 300], [440, 300], [440, 278], [1210, 278], [1210, 298], [1536, 298], [1536, 326], [1580, 332],
    [1600, 440], [1606, 560], [1592, 640], [1592, 876], [1650, 928], [1650, 932], [16, 932], [16, 905], [48, 885],
  ],
  // 책상·의자마다 한 칸(위 DESK_BACK · DESK_FRONT) — 앞뒤 줄 사이 · 첫 줄 뒤 · 맨 뒷줄 앞은 다니는 바닥
  rects: CLASSROOM_SEATS.map((seat) => [seat.rug.x - DESK_HALF, seat.rug.y - DESK_BACK, seat.rug.x + DESK_HALF, seat.rug.y + DESK_FRONT]),
  // 교실 뒤쪽 가운데 — 책 광장 탭을 교실에서 시작할 때(마지막에 있던 방) 서는 자리
  spawn: { x: 836, y: 806 }, spawnArea: { cx: 836, halfW: 430, top: 772, h: 96 },
  portals: [{ id: "to-plaza", to: "plaza", ...portalAt(CLASSROOM_PORTAL), label: "책 광장으로", rect: [65, 800, 295, 903] }],
});

// 개인 입구가 허용된 학생의 화면에서만 씁니다. 공용 교실 정의와 걸을 바닥은 그대로 둡니다.
// 아지트는 실시간 공유 방(plaza/classroom)에 추가하지 않고 입구에서 개인 화면으로 나갑니다.
export const CLASSROOM_HIDEOUT_ROOM = defineRoom({
  ...CLASSROOM_ROOM,
  portals: [...CLASSROOM_ROOM.portals, {
    id: "to-hideout", to: "hideout", ...portalAt(CLASSROOM_HIDEOUT_PORTAL), label: "나의 아지트로",
    rect: [1598, 645, 1672, 941],
  }],
});

// 방 고르기 — id("plaza" · "classroom")와 그 반이 교실 · 아지트를 켰는가로. 교실을 끈 반은 광장 하나뿐입니다
// (아지트를 켰으면 그 광장에 아지트 포털만).
export function plazaRoomOf(id, classroom = false, hideout = false) {
  if (!classroom) return hideout === true ? PLAZA_HIDEOUT_ONLY_ROOM : PLAZA_ROOM;
  return id === "classroom" ? (hideout === true ? CLASSROOM_HIDEOUT_ROOM : CLASSROOM_ROOM) : (hideout === true ? PLAZA_HIDEOUT_ROOM : PLAZA_DOOR_ROOM);
}

// ── 겹치는 차례 ──────────────────────────────────────────────
// 그림 위에 따로 세우는 것(캐릭터 · 펫 · 교실의 책상·의자)은 **바닥에 닿는 높이(y)가 클수록 앞(위 층)**에 그립니다.
// 캐릭터 · 펫은 발, 책상·의자 한 벌은 러그 가운데(책상 다리와 의자 다리 사이 — 위 DESK_BACK · DESK_FRONT의 안)가 그 높이입니다.
// 그래서 책상 뒤(앞줄과의 사이 길 · 첫 줄 뒤)를 지나는 캐릭터는 그 책상에 다리가 가리고, 의자 앞을 지나는 캐릭터는
// 그 줄의 책상 · 앉은 친구 위에 섭니다. 앉은 캐릭터(발 = 의자 · 러그 가운데보다 3px 아래)는 늘 제 책상 위입니다.
// 한때 책상을 모두 캐릭터 아래 한 층(z 4)에 깔았는데, 그때는 책상 줄을 통째로 막아 책상 뒤에 설 일이 없었습니다.
export const plazaLayer = (y) => 10 + Math.round(y);

// ── 무대 — 그림이 화면(보이는 창)을 가득 덮게 ───────────────────────
// 광장에서 캐릭터의 키(그림 원본 px) — 무대가 그리는 크기(lib/readingPlazaSprites.js)와 시점의 셈이 함께 씁니다.
// 걷는 그림 묶음의 기준(72px)보다 조금 크게 잡았습니다 — 맵을 키운 배율을 따라 노트북 화면에서는 65~75px,
// 큰 화면에서는 100px 가까이, 폰에서는 47px쯤으로 섭니다(실측). 한때 그림 폭의 7.8%짜리 네모(PLAZA_AVATAR)였습니다(걷는 그림을 넣기 전).
export const PLAZA_BODY = 88;
// 보이는 창(w×h, 화면 px)을 빈틈없이 덮는 그림의 크기 — 가로 · 세로 가운데 더 크게 키워야 하는 쪽에 맞춥니다.
// 그림(16:9)보다 넓적한 창은 폭에 맞아 위아래가, 길쭉한 창(폰)은 높이에 맞아 좌우가 창 밖으로 넘칩니다.
// 돌려주는 값 { w, h, scale(그림 원본 px → 화면 px), worldW, worldH }
export function plazaView(w, h) {
  const width = Math.max(0, Number(w) || 0);
  const height = Math.max(0, Number(h) || 0);
  const scale = Math.max(width / PLAZA_W, height / PLAZA_H);
  return { w: width, h: height, scale, worldW: PLAZA_W * scale, worldH: PLAZA_H * scale };
}
// 시점 — 그림의 어느 자리가 창의 왼쪽 위에 오는가(화면 px). 캐릭터의 몸 가운데(발에서 그림 키의 절반 위)를
// 창 가운데에 두되, 그림 바깥이 보이지 않게 가장자리에서 멈춥니다. pos는 그림 원본 px(발).
// slack — 창을 가린 것이 있을 때(광장 대화창 — 오른쪽 · 폰은 아래, 화면 px) 그만큼은 그림 끝을 넘어 밀 수 있습니다.
//   그 자리는 대화창 뒤라 빈 바닥이 보이지 않고, 맵 끝에 선 캐릭터가 대화창에 가리지 않습니다.
export function plazaCamera(view, pos, slack = null) {
  if (!view || !(view.scale > 0)) return { x: 0, y: 0 };
  const maxX = Math.max(0, view.worldW - view.w) + Math.max(0, Number(slack?.right) || 0);
  const maxY = Math.max(0, view.worldH - view.h) + Math.max(0, Number(slack?.bottom) || 0);
  const bodyY = (pos.y - PLAZA_BODY * 0.5) * view.scale;
  return {
    x: Math.min(maxX, Math.max(0, pos.x * view.scale - view.w / 2)),
    y: Math.min(maxY, Math.max(0, bodyY - view.h / 2)),
  };
}

function inPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inEllipse = (e, x, y) => ((x - e.cx) / e.rx) ** 2 + ((y - e.cy) / e.ry) ** 2 <= 1;
const inRect = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
export function plazaWalkable(x, y, room = PLAZA_ROOM) {
  if (!(x >= 0 && y >= 0 && x <= PLAZA_W && y <= PLAZA_H) || !inPolygon(x, y, room.floor)) return false;
  for (const e of room.ellipses) if (inEllipse(e, x, y)) return false;
  for (const r of room.rects) if (inRect(r, x, y)) return false;
  return true;
}

const COLS = Math.ceil(PLAZA_W / PLAZA_CELL);
const ROWS = Math.ceil(PLAZA_H / PLAZA_CELL);
// 방마다 한 번만 만드는 칸 지도(걸을 수 있으면 1)
const grids = new WeakMap();
function grid(room) {
  let cells = grids.get(room);
  if (cells) return cells;
  cells = new Uint8Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      if (plazaWalkable((c + 0.5) * PLAZA_CELL, (r + 0.5) * PLAZA_CELL, room)) cells[r * COLS + c] = 1;
    }
  }
  grids.set(room, cells);
  return cells;
}
const cellOf = (x, y) => [Math.min(COLS - 1, Math.max(0, Math.floor(x / PLAZA_CELL))), Math.min(ROWS - 1, Math.max(0, Math.floor(y / PLAZA_CELL)))];
const centerOf = (c, r) => ({ x: (c + 0.5) * PLAZA_CELL, y: (r + 0.5) * PLAZA_CELL });
const opener = (room) => {
  const cells = grid(room);
  return (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && cells[r * COLS + c] === 1;
};

// 그 점에서 가장 가까운 걸을 수 있는 자리 — 가판대나 꽃밭 · 책상을 눌러도 그 앞까지 걸어갑니다.
export function plazaNearest(x, y, room = PLAZA_ROOM) {
  if (plazaWalkable(x, y, room)) return { x, y };
  const open = opener(room);
  const [c0, r0] = cellOf(x, y);
  let best = null;
  let bestD = Infinity;
  const reach = Math.max(COLS, ROWS);
  for (let ring = 1; ring <= reach; ring += 1) {
    // 이미 찾은 자리보다 가까운 칸이 이 고리에는 없으면 그만
    if (best && (ring - 1) * PLAZA_CELL > bestD) break;
    for (let dc = -ring; dc <= ring; dc += 1) {
      for (let dr = -ring; dr <= ring; dr += 1) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring || !open(c0 + dc, r0 + dr)) continue;
        const p = centerOf(c0 + dc, r0 + dr);
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = p; }
      }
    }
  }
  return best ?? { ...room.spawn };
}

// 두 점 사이를 곧게 걸을 수 있는가(6px마다 짚어 봄)
export function plazaClear(a, b, room = PLAZA_ROOM) {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(1, Math.ceil(dist / 6));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    if (!plazaWalkable(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, room)) return false;
  }
  return true;
}

// 그 점(바닥)에서 곧게 닿는 가장 가까운 열린 칸 — 길 찾기의 첫 칸 · 끝 칸. 점이 바닥이어도 그 점이 든 칸의 한가운데는
// 막혀 있을 수 있습니다(교실의 줄 사이 길은 38~40px이라 가장자리를 누르면 칸 한가운데가 책상 자리에 걸림). 그때 옆 칸을
// 씁니다 — 한때 그 칸만 보고 '길이 없다'며 아무 데도 걷지 않았습니다(빈 책상 뒤에서 그 의자 앞을 누르면 그대로 서 있음).
function openCellNear(point, room, open) {
  const [c0, r0] = cellOf(point.x, point.y);
  let best = null;
  let bestD = Infinity;
  for (let dc = -2; dc <= 2; dc += 1) {
    for (let dr = -2; dr <= 2; dr += 1) {
      if (!open(c0 + dc, r0 + dr)) continue;
      const p = centerOf(c0 + dc, r0 + dr);
      const d = Math.hypot(p.x - point.x, p.y - point.y);
      if (d < bestD && plazaClear(point, p, room)) { bestD = d; best = [c0 + dc, r0 + dr]; }
    }
  }
  return best;
}

// 길 찾기 — from에서 to까지 걸어갈 점들(from은 빼고, 마지막이 도착점). 길이 없으면 빈 배열.
// 칸(16px) 위의 A*로 찾고, 곧게 갈 수 있는 구간은 한 번에 잇습니다(지그재그로 걷지 않게).
export function plazaPath(from, to, room = PLAZA_ROOM) {
  const start = plazaNearest(from.x, from.y, room);
  const goal = plazaNearest(to.x, to.y, room);
  if (plazaClear(start, goal, room)) return [goal];
  const open = opener(room);
  const startCell = openCellNear(start, room, open);
  const goalCell = openCellNear(goal, room, open);
  if (!startCell || !goalCell) return [];
  const [sc, sr] = startCell;
  const [gc, gr] = goalCell;
  const total = COLS * ROWS;
  const cost = new Float64Array(total).fill(Infinity);
  const prev = new Int32Array(total).fill(-1);
  const done = new Uint8Array(total);
  const startIdx = sr * COLS + sc;
  const goalIdx = gr * COLS + gc;
  const h = (c, r) => Math.hypot(c - gc, r - gr);
  cost[startIdx] = 0;
  // 작은 판(6천 칸 남짓)이라 열린 목록을 배열로 두고 가장 싼 것을 훑어 고릅니다.
  const openList = [startIdx];
  const score = new Float64Array(total).fill(Infinity);
  score[startIdx] = h(sc, sr);
  while (openList.length) {
    let at = 0;
    for (let i = 1; i < openList.length; i += 1) if (score[openList[i]] < score[openList[at]]) at = i;
    const current = openList[at];
    openList[at] = openList[openList.length - 1];
    openList.pop();
    if (current === goalIdx) break;
    if (done[current]) continue;
    done[current] = 1;
    const c = current % COLS;
    const r = (current - c) / COLS;
    for (let dc = -1; dc <= 1; dc += 1) {
      for (let dr = -1; dr <= 1; dr += 1) {
        if (!dc && !dr) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (!open(nc, nr)) continue;
        // 모서리를 가로질러 막힌 칸을 스치지 않게
        if (dc && dr && (!open(c + dc, r) || !open(c, r + dr))) continue;
        const next = nr * COLS + nc;
        const g = cost[current] + (dc && dr ? Math.SQRT2 : 1);
        if (g >= cost[next]) continue;
        cost[next] = g;
        prev[next] = current;
        score[next] = g + h(nc, nr);
        openList.push(next);
      }
    }
  }
  if (prev[goalIdx] === -1 && goalIdx !== startIdx) return [];
  const cells = [];
  for (let at = goalIdx; at !== -1 && at !== startIdx; at = prev[at]) cells.push(at);
  cells.reverse();
  const points = cells.map((idx) => centerOf(idx % COLS, Math.floor(idx / COLS)));
  // 끝 칸의 한가운데 다음에 도착점 — 끝 칸이 도착점이 든 칸이 아닐 수 있어(위 openCellNear) 갈아 끼우지 않고 덧붙입니다
  // (곧게 닿으면 아래에서 끝 칸을 건너뜀). 첫 칸도 마찬가지 — 출발점에서 다음 칸으로 곧게 못 가면 첫 칸의 한가운데를 거칩니다.
  points.push(goal);
  if (!plazaClear(start, points[0], room)) points.unshift(centerOf(sc, sr));
  // 곧게 갈 수 있는 가장 먼 점까지 한 번에
  const path = [];
  let here = start;
  let i = 0;
  while (i < points.length) {
    let far = i;
    for (let j = points.length - 1; j > i; j -= 1) {
      if (plazaClear(here, points[j], room)) { far = j; break; }
    }
    path.push(points[far]);
    here = points[far];
    i = far + 1;
  }
  return path;
}

// 방향키로 한 걸음 — 막히면 벽을 따라 미끄러집니다(대각선이면 가로만 · 세로만 차례로 시도).
// 가로로만(세로로만) 걷다 교실의 책상 모서리에 걸렸으면 가까운 틈으로 비켜 섭니다(plazaNudge — 줄 사이 길로 들어가기 쉽게).
// 분수에 막혔으면 그 둘레를 따라 돌아갑니다(plazaRound) — 처음 서는 자리가 분수 바로 위라, 아래 방향키 하나만
// 눌러도 분수를 돌아 내려가야 합니다(안 그러면 몇 걸음 만에 멈춰 섬).
// memo — 걷는 쪽이 들고 있는 작은 기억({ turn, key }). 분수를 어느 쪽으로 돌고 있는지 적어 둡니다. 분수는 타원 둘
// (받침 · 기둥)이 겹친 모양이라, 프레임마다 새로 고르면 둘이 만나는 오목한 자리에서 오도 가도 못합니다(실측).
// 곧게 걸을 수 있게 되거나 방향키가 바뀌면 지웁니다. 안 넘기면 그때그때 고릅니다.
export function plazaStep(from, dx, dy, memo = null, room = PLAZA_ROOM) {
  const key = `${Math.sign(dx)},${Math.sign(dy)}`;
  if (memo && memo.key !== key) { memo.key = key; memo.turn = 0; }
  const free = (x, y) => {
    if (!plazaWalkable(x, y, room)) return null;
    if (memo) memo.turn = 0;
    return { x, y };
  };
  const straight = free(from.x + dx, from.y + dy);
  if (straight) return straight;
  // 분수가 막았으면 둘레를 돕니다 — 대각선 걸음도 '가로만 · 세로만'보다 이것이 먼저입니다(그 둘을 번갈아 쓰면
  // 받침과 기둥이 만나는 오목한 자리에서 제자리걸음을 합니다 — 실측).
  const round = plazaRound(from, dx, dy, memo, room);
  if (round) return round;
  const slide = dx && dy ? free(from.x + dx, from.y) ?? free(from.x, from.y + dy) : null;
  if (slide) return slide;
  const nudge = plazaNudge(from, dx, dy, room);
  if (nudge) return nudge;
  if (memo) memo.turn = 0;
  return { x: from.x, y: from.y };
}
// 책상 모서리에 걸렸을 때 — 가로로만(또는 세로로만) 걷다 **책상(방의 네모)**에 막혔고, 옆으로 PLAZA_NUDGE px 안에 지나갈
// 틈이 있으면 그쪽으로 비켜 섭니다(선생님 요청 — 교실의 줄 사이 길은 40px 남짓이라 방향키로 딱 맞춰 들어가기 어렵습니다).
// 책상의 한가운데 앞(러그의 귀 — 책상 양옆에 선 자리)에서는 틈이 멀어 비키지 않고 멈춥니다(책상에 막힌 것이 보이게).
// 벽 · 가판대 · 마당 가장자리에 막힌 때는 지금처럼 멈춥니다(네모만 봄 — 광장에는 네모가 없음).
export const PLAZA_NUDGE = 16;
function plazaNudge(from, dx, dy, room) {
  if (!room.rects.length || (dx && dy) || (!dx && !dy)) return null;
  if (!room.rects.some((r) => inRect(r, from.x + dx, from.y + dy))) return null;
  const len = Math.abs(dx || dy);
  for (let off = 1; off <= PLAZA_NUDGE; off += 1) {
    for (const sign of [1, -1]) {
      // 가로로 걸으면 위아래로, 세로로 걸으면 좌우로 비킵니다
      const sx = dx ? 0 : sign * off;
      const sy = dx ? sign * off : 0;
      if (!plazaWalkable(from.x + sx + dx, from.y + sy + dy, room)) continue;
      const k = Math.min(len, off) / off;
      const to = { x: from.x + sx * k, y: from.y + sy * k };
      if (plazaWalkable(to.x, to.y, room)) return to;
    }
  }
  return null;
}
// 분수(둥근 것) 둘레를 따라 한 걸음 — 같은 빠르기로 걷습니다. 도는 쪽(turn: 1 = 화면에서 시계 방향 · -1 = 반대)은
// 가려던 쪽에 가까운 접선으로 정하고, 정면으로 부딪혔으면 지금 치우쳐 있는 쪽으로(한가운데면 시계 방향) 정합니다.
// 한 조각의 둘레를 따라가다 다른 조각에 막히면 같은 쪽으로 그 조각의 둘레로 갈아탑니다.
// 둥근 것이 아닌 것(마당 가장자리 · 가판대 · 책상)에 막혔으면 null — 거기서는 멈춰 서거나 책상 모서리면 비켜 섭니다(plazaNudge).
function plazaRound(from, dx, dy, memo, room) {
  const len = Math.hypot(dx, dy);
  if (!len) return null;
  const hit = room.ellipses.filter((b) => inEllipse(b, from.x + dx, from.y + dy));
  if (!hit.length) return null;
  let turn = memo?.turn || 0;
  for (const e of [...hit, ...room.ellipses.filter((b) => !hit.includes(b))]) {
    // 타원의 바깥 법선 ∝ ((x−cx)/rx², (y−cy)/ry²), 접선은 그것을 90° 돌린 것(화면에서 시계 방향)
    let nx = (from.x - e.cx) / (e.rx * e.rx);
    let ny = (from.y - e.cy) / (e.ry * e.ry);
    const n = Math.hypot(nx, ny);
    if (!n) continue;
    nx /= n; ny /= n;
    const sx = -ny;
    const sy = nx;
    if (!turn) {
      let along = sx * dx + sy * dy;
      if (Math.abs(along) < len * 0.08) along = sx * (from.x - e.cx) + sy * (from.y - e.cy);
      turn = along < 0 ? -1 : 1;
    }
    // 둘레가 굽어 있어 접선으로 가면 살짝 안으로 파고들 수 있습니다 — 그때는 바깥으로 조금 밀어 냅니다.
    for (const push of [0, 0.5, 1, 2, 4]) {
      const x = from.x + turn * sx * len + nx * push;
      const y = from.y + turn * sy * len + ny * push;
      if (plazaWalkable(x, y, room)) {
        if (memo) memo.turn = turn;
        return { x, y };
      }
    }
  }
  return null;
}

// 그 자리에서 열 수 있는 곳(가장 가까운 것) — 없으면 null
export function plazaSpotNear(point, near = PLAZA_NEAR, room = PLAZA_ROOM) {
  let best = null;
  let bestD = near;
  for (const spot of room.spots) {
    const d = Math.hypot(point.x - spot.stand.x, point.y - spot.stand.y);
    if (d <= bestD) { bestD = d; best = spot; }
  }
  return best;
}
// 그 점이 어느 물건(책꽂이 · 가판대) 위인가 — 눌렀을 때
export function plazaSpotAt(x, y, room = PLAZA_ROOM) {
  return room.spots.find((s) => inRect(s.rect, x, y)) ?? null;
}

// ── 소품 상점 ────────────────────────────────────────────────
// 그 점이 상점 건물 위인가(눌렀을 때) · 문 앞에 서 있는가(A로 들어감) — 상점이 없는 방(교실)은 null
export function plazaShopAt(x, y, room = PLAZA_ROOM) {
  return room.shop && inRect(room.shop.rect, x, y) ? room.shop : null;
}
export function plazaShopNear(point, room = PLAZA_ROOM) {
  return room.shop && Math.hypot(point.x - room.shop.stand.x, point.y - room.shop.stand.y) <= room.shop.near ? room.shop : null;
}

// ── 포털 ─────────────────────────────────────────────────────
// 발이 포털 안쪽(타원)에 들어섰는가 — 들어선 포털을 돌려줍니다(없으면 null). grow는 타원을 그만큼 키워 봅니다
// (옮겨 온 뒤 '포털 밖으로 나갔는가'를 볼 때 — 가장자리에서 들락날락하지 않게 조금 넉넉히).
export function plazaPortalAt(point, room = PLAZA_ROOM, grow = 0) {
  return room.portals.find((g) => ((point.x - g.x) / (g.rx + grow)) ** 2 + ((point.y - g.y) / (g.ry + grow)) ** 2 <= 1) ?? null;
}
// 그 점이 포털로 가는 물건(문 그림 · 포털의 금빛 테 안) 위인가 — 눌렀을 때 포털 한가운데로 걸어갑니다
export function plazaPortalClicked(x, y, room = PLAZA_ROOM) {
  return room.portals.find((g) => (g.rect && inRect(g.rect, x, y)) || ((x - g.x) / g.ring.rx) ** 2 + ((y - g.y) / g.ring.ry) ** 2 <= 1) ?? null;
}
// 포털을 비켜 가는 방 — 다른 곳으로 가는 길이 포털 위를 지나지 않게, 포털의 들어서는 타원(조금 넉넉히)을 못 가는 곳으로
// 더한 방을 돌려줍니다(길 찾기에만 씀 — 걸을 수 있는가의 판정은 본래의 방). 떠나는 자리 · 가려는 자리가 그 포털 안이면
// 그 포털은 그대로 둡니다(포털에서 걸어 나올 때 · 포털로 갈 때). 방마다 조합별로 한 번만 만듭니다(칸 지도를 다시 짓지 않게).
// 교실 포털을 소품 상점 옆(마당 안쪽)으로 옮기면서, 상점 · 가판대로 가는 길이 포털을 밟고 교실로 넘어가던 것을 막습니다.
export const PORTAL_DETOUR_PAD = 12;
const detours = new WeakMap();
export function plazaDetourRoom(room, from = null, to = null) {
  const inside = (g, p) => !!p && ((p.x - g.x) / (g.rx + PORTAL_DETOUR_PAD)) ** 2 + ((p.y - g.y) / (g.ry + PORTAL_DETOUR_PAD)) ** 2 <= 1;
  const avoid = room.portals.filter((g) => !inside(g, from) && !inside(g, to));
  if (!avoid.length) return room;
  const key = avoid.map((g) => g.id).join("|");
  let made = detours.get(room);
  if (!made) { made = new Map(); detours.set(room, made); }
  if (!made.has(key)) {
    made.set(key, Object.freeze({ ...room, ellipses: Object.freeze([...room.ellipses, ...avoid.map((g) => Object.freeze({ cx: g.x, cy: g.y, rx: g.rx + PORTAL_DETOUR_PAD, ry: g.ry + PORTAL_DETOUR_PAD }))]) }));
  }
  return made.get(key);
}
// 그 방에 들어설 때 서는 자리 — 건너온 포털(from: 떠나온 방의 id)의 한가운데. 포털이 없으면 처음 서는 자리.
export function plazaArrival(room, from) {
  if (room.id === "classroom" && from === "hideout") return { ...CLASSROOM_HIDEOUT_RETURN };
  if (room.id === "plaza" && from === "hideout") return { ...PLAZA_HIDEOUT_RETURN };
  // 소품 상점에서 나오면 문 앞에 섭니다
  if (room.id === "plaza" && from === "shop" && room.shop) return { ...room.shop.stand };
  const gate = room.portals.find((g) => g.to === from);
  return gate ? { x: gate.x, y: gate.y } : { ...room.spawn };
}
