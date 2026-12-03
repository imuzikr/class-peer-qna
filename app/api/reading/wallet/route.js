import { NextResponse } from "next/server";
import { getReadingWallet, getReadingWalletBrief, readingWalletAction, readingPrincipal, readingErrorResponse } from "@/lib/server/readingService";
import { ReadingHttpError } from "@/lib/server/readingPolicy";

// 글냥 지갑 — GET: 내 지갑(가진 글냥 · 어디서 벌었나 · 최근 내역 · 바꿀 수 있는 과일)
//   GET ?brief=1(&uid=학생) — 소개 카드용 두 수({ net, owned }) · uid는 담당 교사 · 관리자만
// POST { classId, action } — "buy"(id: 소품 · 방 배경) 사기 · "exchange"(count: 과일 수) 과일을 글냥으로 바꾸기.
// 학생 본인만, 개인 아지트를 켠 반에서만(lib/server/readingService.js · 셈은 lib/geulnyang.js). 과일은 서버가 줄입니다.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(request) {
  try {
    const principal = await readingPrincipal(request);
    const params = request.nextUrl.searchParams;
    // brief=1 — 책 나눔 소개 카드의 '가진 글냥'에 쓰는 두 수만(uid가 있으면 [선생님] 그 반 학생의 것)
    if (params.get("brief") === "1") return NextResponse.json(await getReadingWalletBrief(principal, params.get("classId"), params.get("uid") || null), { headers });
    return NextResponse.json(await getReadingWallet(principal, params.get("classId")), { headers });
  } catch (error) {
    const failure = readingErrorResponse(error);
    return NextResponse.json(failure.body, { status: failure.status, headers });
  }
}

export async function POST(request) {
  try {
    const principal = await readingPrincipal(request);
    const raw = await request.text();
    if (raw.length > 500) throw new ReadingHttpError("입력 내용이 너무 큽니다.", 413, "reading/payload-too-large");
    let body;
    try { body = JSON.parse(raw); } catch { throw new ReadingHttpError("요청 형식이 올바르지 않습니다."); }
    return NextResponse.json(await readingWalletAction(principal, body), { headers });
  } catch (error) {
    const failure = readingErrorResponse(error);
    return NextResponse.json(failure.body, { status: failure.status, headers });
  }
}
