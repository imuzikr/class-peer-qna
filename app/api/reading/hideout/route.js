import { NextResponse } from "next/server";
import { getClassHideouts, getReadingHideout, saveReadingHideout, warmReadingHideout, readingPrincipal, readingErrorResponse } from "@/lib/server/readingService";
import { ReadingHttpError } from "@/lib/server/readingPolicy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

// 이 서버 인스턴스가 받은 요청 수 — 1이면 막 깨어난 인스턴스(첫 요청은 준비하느라 더 걸림)
let served = 0;

export async function GET(request) {
  const started = performance.now();
  served += 1;
  try {
    const query = request.nextUrl.searchParams;
    // all=1 — 교사의 '아지트 보기' 목록이 반 전체를 한 번에 받습니다(권한 확인은 서버가 한 번 · 학생은 403).
    // 어느 구간에서 시간이 드는지 Server-Timing 헤더로 내보냅니다(걸린 시간뿐 — 브라우저 개발자 도구의 Timing 탭에 보임).
    if (query.get("all") === "1") {
      const marks = [];
      let last = started;
      const mark = (name) => { const now = performance.now(); marks.push(`${name};dur=${(now - last).toFixed(1)}`); last = now; };
      const principal = await readingPrincipal(request);
      mark("auth");
      const result = await getClassHideouts(principal, query.get("classId"), mark);
      marks.push(`total;dur=${(performance.now() - started).toFixed(1)}`, `inst;desc="${served}"`);
      return NextResponse.json(result, { headers: { ...headers, "Server-Timing": marks.join(", ") } });
    }
    // warm=1 — 미리 깨우기(로그인한 사람만 · 반 문서 한 장 · 돌려주는 것 없음)
    if (query.get("warm") === "1") {
      await warmReadingHideout(await readingPrincipal(request), query.get("classId"));
      return NextResponse.json({ ok: true }, { headers: { ...headers, "Server-Timing": `total;dur=${(performance.now() - started).toFixed(1)}, inst;desc="${served}"` } });
    }
    const principal = await readingPrincipal(request);
    return NextResponse.json(await getReadingHideout(principal, query.get("classId"), query.get("uid")), { headers });
  } catch (error) {
    const failure = readingErrorResponse(error);
    return NextResponse.json(failure.body, { status: failure.status, headers });
  }
}

export async function POST(request) {
  try {
    const principal = await readingPrincipal(request);
    const raw = await request.text();
    // Only the thirty fixed slot IDs, the arrangement (each movable piece's
    // integer floor/wall anchor plus flip/turn, a small piece lifted onto a
    // desk, bookshelf or wall shelf as { on, at, flip } — `at` is an integer
    // 0..1000 along that surface — and the return portal's floor position,
    // all re-validated on the server by lib/readingHideoutArrange.js)
    // and a revision travel here. Walking positions,
    // image URLs and reading/achievement data are never accepted in this route.
    if (Buffer.byteLength(raw, "utf8") > 8192) throw new ReadingHttpError("입력 내용이 너무 큽니다.", 413, "reading/payload-too-large");
    let body;
    try { body = JSON.parse(raw); } catch { throw new ReadingHttpError("요청 형식이 올바르지 않습니다."); }
    return NextResponse.json(await saveReadingHideout(principal, body), { headers });
  } catch (error) {
    const failure = readingErrorResponse(error);
    return NextResponse.json(failure.body, { status: failure.status, headers });
  }
}
