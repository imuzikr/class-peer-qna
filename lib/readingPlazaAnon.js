// =============================================================
// 책 광장 — 익명(별명) 셈만 모은 곳
// -------------------------------------------------------------
// 선생님 요청 · 2026년 12월 — 기준 문서는 docs/reading.md의 '책 광장 — 익명 · 모든 반 함께'.
// 이름 표시를 '익명'으로 고른 반(lib/reading.js의 plazaAnon)에서는 학생이 광장의 사본(실명 · 학번 · 계정 번호가 든 원본)을
// 곧바로 읽지 못하고(규칙), **서버가 걸러서 건네는 것만** 봅니다(/api/reading/plaza의 feed · book). 이 파일은 그때 서버와
// 체험반(lib/data/plaza.js)이 함께 쓰는 셈입니다 — 무엇을 내보내는가(아래 anon… 함수들이 **적어 둔 칸만** 옮김)와 별명.
//
// 별명(선생님 결정 — 배움나눔의 "다급한 달팽이" 식 · 캐릭터와 펫은 그리지 않음)
//   · 책마다 하나 — 같은 학생이라도 책이 다르면 별명이 다릅니다(한 학생의 책들이 서로 이어지지 않게).
//   · 댓글 쓴 사람은 그 책의 댓글 줄 안에서만 같은 별명 — 책이 바뀌면 다른 별명. 책 주인이 제 책에 단 댓글은
//     책의 별명 그대로 + '글쓴이'. 한 댓글 줄 안에서는 별명이 겹치지 않습니다(plazaThreadNicks).
//   · 선생님의 댓글은 '선생님'.
//   · 어느 별명이 되는지는 씨앗(정수)으로 정합니다 — 서버는 비밀 열쇠로 만든 씨앗(lib/server/plazaAlias.js), 체험반은
//     글자의 셈(plazaDemoSeed). 같은 씨앗이면 늘 같은 별명이라 따로 적어 둘 것이 없습니다.
// 학생에게 건네는 것에 **싣지 않는 것** — 계정 번호(uid) · 실명 · 학번 · 반 · 진짜 책 번호 · 발자국 번호.
// =============================================================

const ADJECTIVES = [
  "다급한", "여유로운", "나른한", "흥겨운", "씩씩한", "호기심 많은", "느긋한", "재빠른",
  "수줍은", "용감한", "엉뚱한", "명랑한", "차분한", "신나는", "진지한", "꿈꾸는",
  "다정한", "반짝이는", "조용한", "든든한", "포근한", "슬기로운", "산뜻한", "날으는",
];
const ANIMALS = [
  { name: "달팽이", emoji: "🐌" }, { name: "돌고래", emoji: "🐬" }, { name: "판다", emoji: "🐼" }, { name: "나무늘보", emoji: "🦥" },
  { name: "고슴도치", emoji: "🦔" }, { name: "수달", emoji: "🦦" }, { name: "펭귄", emoji: "🐧" }, { name: "부엉이", emoji: "🦉" },
  { name: "다람쥐", emoji: "🐿️" }, { name: "고래", emoji: "🐋" }, { name: "여우", emoji: "🦊" }, { name: "거북이", emoji: "🐢" },
  { name: "문어", emoji: "🐙" }, { name: "코알라", emoji: "🐨" }, { name: "토끼", emoji: "🐰" }, { name: "햄스터", emoji: "🐹" },
  { name: "고양이", emoji: "🐱" }, { name: "강아지", emoji: "🐶" }, { name: "사슴", emoji: "🦌" }, { name: "기린", emoji: "🦒" },
  { name: "코끼리", emoji: "🐘" }, { name: "오리", emoji: "🦆" }, { name: "꿀벌", emoji: "🐝" }, { name: "나비", emoji: "🦋" },
];
export const PLAZA_NICK_COUNT = ADJECTIVES.length * ANIMALS.length;

// 익명 목록에서 책 한 권이 서는 자리의 이름 — 진짜 책 번호를 싣지 않으려고 모든 책이 같은 이름을 씁니다
// (책을 가리키는 것은 서버가 만든 열쇠 key — 목록 한 줄의 uid 자리).
export const PLAZA_ANON_BOOK = "book";

const index = (seed) => {
  const n = Math.floor(Number(seed));
  return Number.isFinite(n) ? ((n % PLAZA_NICK_COUNT) + PLAZA_NICK_COUNT) % PLAZA_NICK_COUNT : 0;
};
// 씨앗 → 별명 { name: "다급한 달팽이", emoji: "🐌" }
export function plazaNick(seed) {
  const i = index(seed);
  const animal = ANIMALS[i % ANIMALS.length];
  return { name: `${ADJECTIVES[Math.floor(i / ANIMALS.length)]} ${animal.name}`, emoji: animal.emoji };
}
export function plazaNickLabel(nick) {
  return nick?.name ? `${nick.emoji ? `${nick.emoji} ` : ""}${nick.name}` : "익명의 독자";
}

// 한 책의 댓글 줄에서 사람마다의 별명 자리 — Map(uid → 씨앗 자리).
//   ownerUid · ownerSeed  책 주인과 그 책의 별명 씨앗(주인은 제 책에서 늘 책의 별명)
//   writers               [{ uid, seed }] — **처음 댓글을 단 차례로**(같은 사람이 여러 번 와도 됨)
// 같은 자리가 겹치면 다음 빈 자리로 밀립니다(먼저 단 사람이 제 별명을 지킴).
export function plazaThreadNicks({ ownerUid = null, ownerSeed = 0, writers = [] } = {}) {
  const taken = new Set();
  const out = new Map();
  if (ownerUid) { out.set(ownerUid, index(ownerSeed)); taken.add(index(ownerSeed)); }
  for (const w of writers) {
    if (!w?.uid || out.has(w.uid)) continue;
    let i = index(w.seed);
    for (let step = 0; taken.has(i) && step < PLAZA_NICK_COUNT; step += 1) i = (i + 1) % PLAZA_NICK_COUNT;
    taken.add(i);
    out.set(w.uid, i);
  }
  return out;
}

// 체험반의 씨앗 — 서버가 없어 글자로 셉니다(FNV-1a 32비트). 비밀이 아닙니다(체험반의 학생은 가상).
export function plazaDemoSeed(...parts) {
  let h = 0x811c9dc5;
  for (const ch of parts.join("\n")) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const text = (v, max) => String(v ?? "").slice(0, max);
const count = (v) => Math.max(0, Math.floor(Number(v)) || 0);
const preview = (p) => (p && typeof p === "object" && !Array.isArray(p)
  ? { last: typeof p.last === "string" ? p.last : null, excerpt: text(p.excerpt, 80) } : null);

// 목록 한 줄(lib/readingPlaza.js의 plazaProjection이 만든 entry) → 익명으로 내보낼 한 줄. **적어 둔 칸만** 옮깁니다.
export function anonEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  return {
    id: PLAZA_ANON_BOOK,
    title: text(entry.title, 200), author: text(entry.author, 200),
    cover: typeof entry.cover === "string" && /^https:\/\//.test(entry.cover) ? entry.cover.slice(0, 1000) : null,
    total: count(entry.total), read: count(entry.read),
    status: ["completed", "paused", "reading"].includes(entry.status) ? entry.status : "reading",
    place: entry.place === "shelf" ? "shelf" : "stall",
    rating: Number.isInteger(entry.rating) && entry.rating >= 1 && entry.rating <= 5 ? entry.rating : null,
    last: typeof entry.last === "string" ? entry.last : null,
    logs: count(entry.logs), lastDate: typeof entry.lastDate === "string" ? entry.lastDate : null,
    excerpt: text(entry.excerpt, 80),
    previews: { stall: preview(entry.previews?.stall), shelf: preview(entry.previews?.shelf) },
  };
}
// 익명 목록의 한 장 — 화면의 목록 셈(plazaItems)이 그대로 받도록 '학생마다 한 장'의 모양을 흉내 냅니다(책 한 권이 한 장).
//   key 서버가 만든 책의 열쇠(uid 자리 — 계정 번호가 아님) · nick 그 책의 별명 · mine 내 책인가 · comments 댓글 수
export function anonShelf({ key, nick, mine = false, entry, comments = 0 }) {
  const row = anonEntry(entry);
  if (!row || typeof key !== "string" || !key) return null;
  return { id: key, uid: key, anon: true, mine: mine === true, nick, name: nick?.name ?? "", studentId: "", books: [row], counts: { [PLAZA_ANON_BOOK]: count(comments) } };
}
// 책 한 권(사본 plazaBooks) → 익명으로 내보낼 책. 발자국의 번호는 차례로 다시 매깁니다.
export function anonBook(book, { key, nick, mine = false } = {}) {
  if (!book || typeof book !== "object") return null;
  const head = anonEntry({ ...book, logs: book.logCount });
  const logs = (Array.isArray(book.logs) ? book.logs : []).map((log, i) => ({
    id: `log${i}`, date: text(log?.date, 10), startPage: count(log?.startPage), endPage: count(log?.endPage),
    notes: text(log?.notes, 20000), createdAt: typeof log?.createdAt === "string" ? log.createdAt : null,
  }));
  const review = book.review && typeof book.review === "object"
    ? { text: text(book.review.text, 20000), rating: head.rating ?? (Number.isInteger(book.review.rating) ? book.review.rating : null),
      createdAt: typeof book.review.createdAt === "string" ? book.review.createdAt : null,
      updatedAt: typeof book.review.updatedAt === "string" ? book.review.updatedAt : null } : null;
  return {
    id: key, uid: key, anon: true, mine: mine === true, nick, name: nick?.name ?? "", studentId: "", bookId: PLAZA_ANON_BOOK,
    title: head.title, author: head.author, cover: head.cover, total: head.total, read: head.read, status: head.status, place: head.place,
    logCount: count(book.logCount ?? logs.length), logs, review, comments: count(book.comments),
  };
}
// 댓글 한 줄 → 익명으로 내보낼 댓글. viewer(보는 사람의 uid) · ownerUid(책 주인) · nicks(plazaThreadNicks의 Map)
//   at · editedAt은 ms(수). 선생님 댓글은 별명 없이 byTeacher.
export function anonComment(row, { viewer = null, ownerUid = null, nicks = new Map() } = {}) {
  const byTeacher = row?.byTeacher === true;
  const nick = byTeacher ? null : plazaNick(nicks.get(row?.uid) ?? 0);
  const ms = (v) => (Number.isFinite(v) ? v : null);
  return {
    id: String(row?.id ?? ""), anon: true, mine: !!viewer && row?.uid === viewer, owner: !byTeacher && !!ownerUid && row?.uid === ownerUid,
    byTeacher, nick, name: byTeacher ? "선생님" : nick.name, studentId: "",
    text: text(row?.text, 2000), at: ms(row?.at), edits: count(row?.edits), editedAt: ms(row?.editedAt),
  };
}
