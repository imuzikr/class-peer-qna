// =============================================================
// 책 광장 배경의 둘째 가판대(보라색 차양)를 지우기 — 그 자리에 소품 상점이 섭니다
// -------------------------------------------------------------
//   node scripts/plaza-shop-site.mjs            ← public/reading-plaza/plaza.webp를 제자리에서 고칩니다(한 번만)
//   (배움나눔에는 도트 묶음을 굽는 스크립트가 없어, 배경을 새로 받으면 이 스크립트를 한 번 다시 돌립니다)
// 선생님 요청(2026년 12월): "상점은 보라색 가판대를 지우고 그 자리에 대신 배치". 상점 건물은 배경에 그려 넣지 않고
// 화면이 따로 얹으므로(public/reading-plaza/shop/building.webp · lib/readingPlazaMap.js의 PLAZA_SHOP), 배경에서는
// 가판대만 걷어 맨바닥으로 둡니다.
//   · 가판대의 둘레(차양 · 등불 · 바퀴 · 바닥 그림자)를 다각형으로 잡고, 같은 줄의 오른쪽 바닥(SHIFT px 옆)을 그대로 옮겨 덮습니다.
//     광장 바닥은 가로줄 무늬뿐이라 같은 줄에서 가져오면 이음매가 없습니다. 가장자리는 FEATHER px에 걸쳐 섞습니다.
//   · 왼쪽 위의 돌 테두리 · 꽃(x < 17)과 아래 라벤더는 건드리지 않습니다.
//   · 가판대가 그 자리에 없으면(이미 지웠거나 다른 그림) 아무것도 바꾸지 않고 멈춥니다 — 배경 그림을 바꾸면 이 자리를 다시 재세요.
// sharp는 next가 함께 설치합니다(따로 설치 없음).
// =============================================================
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const PLAZA_SIZE = Object.freeze({ width: 1672, height: 941 });
// 가판대의 둘레(여유 5px쯤) — 시계 방향
export const PLAZA_STALL_OUTLINE = Object.freeze([
  [17, 552], [20, 536], [60, 516], [143, 489], [208, 513], [224, 534], [235, 552], [235, 594], [218, 614], [218, 652],
  [224, 668], [200, 692], [130, 710], [85, 708], [30, 694], [6, 678], [6, 648], [26, 638], [26, 600], [17, 582],
].map((p) => Object.freeze(p)));
const SHIFT = 232;   // 가져올 바닥 — 같은 줄의 오른쪽(가판대 둘레 밖)
const FEATHER = 4;
// 가판대의 나무 판(주황빛 갈색) — 이 네모의 평균색이 나무색이면 가판대가 있는 것입니다(맨바닥은 밝은 살구색).
const STALL_WOOD = Object.freeze([60, 640, 180, 660]);

const averageOf = ({ data, width, channels }, [x0, y0, x1, y1]) => {
  const sum = [0, 0, 0];
  let n = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const i = (y * width + x) * channels;
      sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2];
      n += 1;
    }
  }
  return sum.map((v) => v / n);
};
export const plazaStallPresent = (image) => {
  const [r, g, b] = averageOf(image, STALL_WOOD);
  return r > 150 && g < 150 && b < 90;
};

// 점이 다각형 안에 얼마나 깊이 들어와 있나(px · 밖이면 0)
function depthInside(x, y, poly) {
  let inside = false, nearest = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    nearest = Math.min(nearest, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return inside ? nearest : 0;
}

/** 광장 배경(raw 픽셀)에서 둘째 가판대를 지운 새 버퍼를 돌려줍니다. */
export function removePlazaStall({ data, width, height, channels }) {
  if (width !== PLAZA_SIZE.width || height !== PLAZA_SIZE.height) {
    throw Error(`광장 배경이 ${PLAZA_SIZE.width}×${PLAZA_SIZE.height}가 아니에요(${width}×${height}) — 가판대 자리를 다시 재세요`);
  }
  if (!plazaStallPresent({ data, width, channels })) {
    throw Error("광장 배경의 둘째 가판대 자리에 가판대가 없어요 — 이미 지운 그림이거나 다른 그림입니다(scripts/plaza-shop-site.mjs의 자리를 확인하세요)");
  }
  const xs = PLAZA_STALL_OUTLINE.map((p) => p[0]), ys = PLAZA_STALL_OUTLINE.map((p) => p[1]);
  const out = Buffer.from(data);
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += 1) {
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 1) {
      const mix = Math.min(1, depthInside(x + 0.5, y + 0.5, PLAZA_STALL_OUTLINE) / FEATHER);
      if (!mix) continue;
      const from = (y * width + x + SHIFT) * channels, to = (y * width + x) * channels;
      for (let c = 0; c < channels; c += 1) out[to + c] = Math.round(data[to + c] * (1 - mix) + data[from + c] * mix);
    }
  }
  return out;
}

// 곧바로 부르면 — 지금 앱의 광장 배경을 제자리에서 고칩니다(무손실 원본이 없을 때 · 한 번만).
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { default: sharp } = await import("sharp");
  const WEBP_OPAQUE = { quality: 88, smartSubsample: true, effort: 6 };   // 책이을의 scripts/hideout-furniture-art.mjs와 같은 값
  const target = fileURLToPath(new URL("../public/reading-plaza/plaza.webp", import.meta.url));
  const { data, info } = await sharp(target).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const cleared = removePlazaStall({ data, width: info.width, height: info.height, channels: info.channels });
  const bytes = await sharp(cleared, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .webp({ ...WEBP_OPAQUE, quality: 92 }).toBuffer(); // 한 번 구운 그림을 다시 굽는 것이라 품질을 조금 높입니다
  await fs.writeFile(target, bytes);
  console.log(`둘째 가판대를 지웠습니다 · public/reading-plaza/plaza.webp ${(bytes.length / 1024).toFixed(0)}KB`);
}
