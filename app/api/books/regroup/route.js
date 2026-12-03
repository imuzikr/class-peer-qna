import { NextResponse } from "next/server";
import { readingPrincipal } from "@/lib/server/readingService";
import { ReadingHttpError } from "@/lib/server/readingPolicy";
import { regroupConsonant } from "@/lib/server/consonantRegroup";

// [교사] 닿소리 채우기 — 모둠 활동 ↔ 개별 활동 바꾸기(lib/server/consonantRegroup.js).
// 낱말을 넣은 사람을 따라 새 판으로 옮깁니다. 담당 교사 · 관리자만.
// 로그인 확인은 책 나눔 서버와 같은 길(ID 토큰 — readingPrincipal)입니다.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// 낱말이 수백 개면 몇 초가 걸립니다 — 기본 제한(10초)에 걸려 중간에 끊기지 않게
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function POST(request) {
  try {
    const principal = await readingPrincipal(request);
    const raw = await request.text();
    if (raw.length > 40000) throw new ReadingHttpError("입력 내용이 너무 큽니다.", 413, "books/payload-too-large");
    let body;
    try { body = JSON.parse(raw); } catch { throw new ReadingHttpError("요청 형식이 올바르지 않습니다."); }
    return NextResponse.json(await regroupConsonant(principal, body), { headers });
  } catch (error) {
    if (error instanceof ReadingHttpError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers });
    }
    // 내부 사정(인증 정보 · Admin SDK)은 응답에 싣지 않습니다
    console.error("[books/regroup] request failed", error?.code || error?.name || "unknown");
    return NextResponse.json({ error: "활동을 바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요.", code: "books/internal" }, { status: 500, headers });
  }
}
