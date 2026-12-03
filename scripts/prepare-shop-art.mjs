// =============================================================
// 소품 상점의 그림 — 선생님이 주신 여섯 장을 화면에 쓸 크기로(2026년 12월)
// -------------------------------------------------------------
//   node scripts/prepare-shop-art.mjs <원본 폴더>
//
// 원본 폴더에는 아래 이름의 그림 여섯 장(.png 또는 .webp)이 있어야 합니다.
//   interior          상점 안 배경 — 1672×941(책 광장 · 교실과 같은 크기 · 불투명). 크기가 다르면 멈춥니다.
//   building          책 광장에 얹는 상점 건물(도트 · 투명 배경)
//   merchant          상점 안에 세우는 상인의 전신(도트 · 투명 배경)
//   merchant-neutral · merchant-happy · merchant-sorry   대화창의 상인 초상화(정사각형 · 투명 배경)
//
// public/reading-plaza/shop/에 WebP로 굽습니다.
//   · 건물 · 상인 전신은 투명한 가장자리를 잘라 내고(그림의 테두리 상자가 곧 놓는 상자) 표시 폭의 두 배 남짓으로 줄입니다.
//   · 초상화 셋은 **자르지 않고 같은 크기로** 줄입니다 — 표정이 바뀔 때 얼굴이 움직이지 않게.
// 그림을 바꾸면 자리도 다시 재세요: 안 배경은 lib/readingShop.js(바닥 · 상인 자리 · 문턱 · 가구),
// 건물은 lib/readingPlazaMap.js의 PLAZA_SHOP(놓는 상자의 비율 · 문 앞 자리). tests/unit/shopArtFit.test.mjs가 견줍니다.
// sharp는 next가 함께 설치합니다(따로 설치 없음).
// =============================================================
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const OUT = path.join(ROOT, "public", "reading-plaza", "shop");
const [from] = process.argv.slice(2);
const find = (name) => [".png", ".webp"].map((ext) => path.join(from || "", name + ext)).find((file) => existsSync(file));
const NAMES = ["interior", "building", "merchant", "merchant-neutral", "merchant-happy", "merchant-sorry"];
if (!from || NAMES.some((name) => !find(name))) {
  console.error(`사용법: node scripts/prepare-shop-art.mjs <원본 폴더>\n필요한 그림: ${NAMES.join(" · ")} (.png 또는 .webp)`);
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });

const interior = await sharp(find("interior")).metadata();
if (interior.width !== 1672 || interior.height !== 941) {
  console.error(`상점 안 배경은 1672×941이어야 합니다(지금 ${interior.width}×${interior.height}) — 걷는 길의 좌표가 이 크기에 맞춰 있습니다.`);
  process.exit(1);
}
await sharp(find("interior")).webp({ quality: 88, effort: 6 }).toFile(path.join(OUT, "interior.webp"));

// 투명한 가장자리를 잘라 내고 폭을 맞춥니다
for (const [name, width] of [["building", 480], ["merchant", 240]]) {
  const trimmed = await sharp(find(name)).ensureAlpha().trim({ threshold: 16 }).toBuffer();
  const info = await sharp(trimmed).resize({ width, kernel: "lanczos3" }).webp({ quality: 92, alphaQuality: 100, effort: 6 }).toFile(path.join(OUT, `${name}.webp`));
  console.log(`${name}.webp ${info.width}×${info.height}`);
}
for (const mood of ["neutral", "happy", "sorry"]) {
  await sharp(find(`merchant-${mood}`)).ensureAlpha().resize(320, 320, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: "lanczos3" })
    .webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(path.join(OUT, `merchant-${mood}.webp`));
}
console.log("public/reading-plaza/shop/ 에 여섯 장을 구웠습니다.");
