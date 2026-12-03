// =============================================================
// 책 나눔을 배움나눔에 단계별로 여는 잠금
// -------------------------------------------------------------
// 책 나눔(책이을에서 옮겨 온 독서 기록 · 성장 기능)은 네 단계로 나눠 엽니다(선생님과 정한 차례).
//   1  책꽂이 · 경험치 · 레벨 · 뱃지
//   2  리더보드 · 독서 맵 · 독서 TOP 3 · 학생 캐릭터 · 학생 펫(펫 미리보기 · 펫 먹이)
//   3  책 광장 · 교실 · 광장 대화
//   4  개인 아지트
// 아직 열지 않은 단계의 기능은 **반 설정과 상관없이 꺼진 것으로** 봅니다 — 화면도 서버도 같은 판정을 씁니다
// (lib/reading.js의 rankingEnabled · plazaOn …, lib/readingPet.js의 petEnabled, lib/readingCharacter.js의
// characterChoiceEnabled). 관리자 설정 화면도 열린 단계의 스위치만 보여 줍니다(featureOpen).
//
// 단계를 올릴 때는 아래 READING_STAGE 숫자 하나를 고칩니다. 배포 전에 미리 보기(Vercel Preview)에서만 다음 단계를
// 켜 보려면 그 환경에 NEXT_PUBLIC_READING_STAGE=2 처럼 넣습니다(빌드할 때 화면에, 실행할 때 서버에 함께 듭니다).
// 단위 시험은 모든 단계를 연 채 돕니다(tests/unit/register.mjs).
// =============================================================
export const READING_STAGE = 4;
export const READING_STAGE_MAX = 4;

export function readingStage() {
  const n = Number(process.env.NEXT_PUBLIC_READING_STAGE);
  return Number.isInteger(n) && n >= 1 && n <= READING_STAGE_MAX ? n : READING_STAGE;
}
export function stageOpen(stage) {
  return readingStage() >= stage;
}

// 관리자 설정의 스위치가 열리는 단계. 여기 없는 칸(책방 bookActivitiesEnabled · 과일 바구니 fruitBasketEnabled)은
// 책이을에만 있는 스위치라 배움나눔의 관리자 설정에는 두지 않습니다.
const FEATURE_STAGE = Object.freeze({
  readingEnabled: 1, bookSearchEnabled: 1,
  rankingEnabled: 2, readingTopEnabled: 2, characterEnabled: 2, petEnabled: 2, petPreviewEnabled: 2, petFeedEnabled: 2,
  plazaEnabled: 3, plazaTalkEnabled: 3, classroomEnabled: 3,
  hideoutEnabled: 4,
});
export function featureOpen(key) {
  const stage = FEATURE_STAGE[key];
  return !!stage && stageOpen(stage);
}
