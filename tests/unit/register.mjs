// node --import ./tests/unit/register.mjs --test … — 경로 해석기를 겁니다(resolve.mjs).
import { register } from "node:module";

register("./resolve.mjs", import.meta.url);

// 책 나눔의 단계별 잠금(lib/readingRollout.js) — 단위 시험은 모든 단계를 연 채 돕니다
// (셈과 판정을 시험하는 자리라, 아직 열지 않은 단계의 기능도 함께 봅니다).
process.env.NEXT_PUBLIC_READING_STAGE ??= "4";
