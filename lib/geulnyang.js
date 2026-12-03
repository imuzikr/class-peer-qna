// =============================================================
// 글냥 — 책 나눔에서만 쓰는 화폐의 셈 한 곳 (선생님 요청 · 2026년 12월)
// -------------------------------------------------------------
// 학생이 책을 읽어 글냥을 모으고, 그 글냥으로 개인 아지트의 소품과 방 배경(스킨)을 삽니다
// (옛 싸이월드 미니룸의 도토리처럼). 화면에는 엽전 그림과 함께 '30냥'으로 적습니다.
//
// [버는 법 — 선생님과 정한 표 · 바꾸려면 먼저 여쭙니다]
//   · 독서로 받은 경험치만큼(1 EXP = 1냥) — 읽은 쪽 · 한 권의 책 70 · 연속 독서 · 뱃지
//   · 레벨이 오를 때마다 100냥
//   · 책 광장 댓글 1개 5냥 — 하루 3개까지 · 10자 이상 · 내 책에 단 댓글은 빼고
//   · 독서 TOP 3 — 날마다 1등 10 · 2등 7 · 3등 5냥
//   · 과일 1개 = 10냥 — 학생이 지갑에서 직접 바꿈(되돌릴 수 없음)
//
// [가진 글냥] = 독서로 번 것(경험치 + 레벨 보너스) + 따로 받은 것(bonus) − 쓴 것(spent)
//   · 독서로 번 것은 **어디에도 적지 않고** 서재(독서 기록)에서 그때그때 셉니다. 그래서 지금까지 읽은 것이
//     저절로 소급되고, 발자국을 지우면 번 글냥도 함께 줄어듭니다(가짜 기록으로 사고 지우는 길을 막음).
//     이미 산 소품은 뺏지 않고, 모자란 동안에는 새로 못 삽니다.
//   · 따로 받은 것 · 쓴 것 · 가진 소품은 서버만 읽고 쓰는 지갑(users/{uid}/reading/wallet)에 있습니다.
//
// [값] 소품은 종류마다 한 값(네 테마가 같음), 방 배경은 800냥. 기본 가구 · 기본 방은 값이 없습니다(늘 씀).
//   특별 소품 여섯 종류는 Lv.7부터, 방 배경은 Lv.3부터 삽니다. 환불 · 되팔기는 없습니다.
//
// 이 파일은 순수한 셈입니다(시험 tests/unit/geulnyang.test.mjs). 지갑을 읽고 쓰는 것은 서버
// (lib/server/readingService.js), 체험반은 lib/data/geulnyang.js가 같은 셈을 씁니다.
// =============================================================
import { getExpForReadingLevel, kstToday, READING_LEVEL_MAX } from "./reading.js";

export const GEULNYANG_NAME = "글냥";
export const GEULNYANG_UNIT = "냥";
export const GEULNYANG_ICONS = Object.freeze({ coin: "/reading-hideout/geulnyang/coin.webp", wallet: "/reading-hideout/geulnyang/wallet.webp" });
/** 30 → '30냥' · 1500 → '1,500냥' */
export function geulnyangText(amount) {
  const n = Math.trunc(Number(amount) || 0);
  return `${n < 0 ? "−" : ""}${Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${GEULNYANG_UNIT}`;
}

// ── 버는 법 ────────────────────────────────────────────────
export const GN_LEVEL_BONUS = 100;
export const GN_COMMENT = Object.freeze({ amount: 5, perDay: 3, minChars: 10 });
export const GN_TOP = Object.freeze([10, 7, 5]);
export const GN_FRUIT_RATE = 10;
export const GN_FRUIT_MAX = 100;   // 한 번에 바꿀 수 있는 과일(과일의 천장과 같음)

// ── 값 ────────────────────────────────────────────────────
// 소품의 자리 이름(카탈로그의 slot) → 값. 네 테마가 같은 값입니다.
export const GN_PRICES = Object.freeze({
  rug: 120, cushion: 60, "bookmark-rack": 80,
  desk: 300, bookstand: 50, "pencil-caddy": 250,          // pencil-caddy = 1인 독서 소파
  shelf: 300, bookends: 50, "cover-display": 200,         // cover-display = 큰 나무 화분
  bed: 150, "pet-water": 450, "pet-toys": 70,             // pet-water = 독서 텐트
  lamp: 130, "mood-light": 80, "music-box": 80,
  plant: 80, terrarium: 80, "hanging-planter": 100,
  wall: 120, "memo-board": 120, "wall-shelf": 150,
  clock: 120, hourglass: 200, "desk-calendar": 500,       // hourglass = 지구본 스탠드 · desk-calendar = 독서 침대
  chest: 350, "badge-display": 450, "travel-case": 300,   // badge-display = 스탠드 어항
  garland: 250, "book-trophy": 400, "door-plaque": 300,
});
// 특별 소품 — 이 레벨부터 삽니다(레벨이 여전히 뜻을 갖게 · 선생님 결정)
export const GN_SPECIAL_LEVEL = 7;
export const GN_LEVEL_GATE = Object.freeze({
  chest: GN_SPECIAL_LEVEL, "badge-display": GN_SPECIAL_LEVEL, "travel-case": GN_SPECIAL_LEVEL,
  garland: GN_SPECIAL_LEVEL, "book-trophy": GN_SPECIAL_LEVEL, "door-plaque": GN_SPECIAL_LEVEL,
});
export const GN_SKIN_PRICE = 800;
export const GN_SKIN_LEVEL = 3;

// ── 지갑 ──────────────────────────────────────────────────
export const GN_OWNED_MAX = 200;   // 소품 120 + 방 배경 — 넉넉히
export const GN_LOG_MAX = 40;      // 지갑에 남기는 최근 내역(따로 받은 것 · 쓴 것)
const ID = /^[a-z0-9-]{1,60}$/;
const LOG_KINDS = new Set(["buy", "comment", "top", "fruit"]);
const whole = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function logRow(raw) {
  const t = Number(raw?.t), n = Math.trunc(Number(raw?.n));
  if (!LOG_KINDS.has(raw?.kind) || !Number.isFinite(t) || t <= 0 || !Number.isFinite(n) || n === 0) return null;
  const ref = typeof raw.ref === "string" ? raw.ref.slice(0, 60) : "";
  return { t, kind: raw.kind, n, ...(ref ? { ref } : {}) };
}

/** 저장된 지갑을 다듬습니다 — 없거나 모양이 틀린 칸은 빈 값으로. */
export function normalizeWallet(raw) {
  const data = raw && typeof raw === "object" ? raw : {};
  const owned = [...new Set((Array.isArray(data.owned) ? data.owned : []).filter((id) => typeof id === "string" && ID.test(id)))].slice(0, GN_OWNED_MAX);
  const log = (Array.isArray(data.log) ? data.log : []).map(logRow).filter(Boolean).sort((a, b) => a.t - b.t).slice(-GN_LOG_MAX);
  const day = typeof data.comment?.day === "string" && DAY.test(data.comment.day) ? data.comment.day : "";
  return { version: 1, owned, spent: whole(data.spent), bonus: whole(data.bonus), comment: { day, n: day ? whole(data.comment.n) : 0 }, log };
}

/** 독서로 번 글냥 — 경험치만큼 + 레벨이 오를 때마다 100냥. */
export function geulnyangEarned(summary) {
  const reading = whole(summary?.xp ?? summary?.exp);
  const level = Math.min(READING_LEVEL_MAX, Math.max(1, whole(summary?.level) || 1));
  const levelBonus = (level - 1) * GN_LEVEL_BONUS;
  return { reading, levelBonus, total: reading + levelBonus };
}

/** 지금 가진 글냥(모자라면 음수 — 발자국을 지워 번 것이 쓴 것보다 적어진 때). */
export function walletBalance(wallet, summary) {
  const w = normalizeWallet(wallet);
  return geulnyangEarned(summary).total + w.bonus - w.spent;
}

const fail = (message, status, code) => ({ error: { message, status, code } });
function pushLog(log, row) {
  return [...log, row].slice(-GN_LOG_MAX);
}

/**
 * 구입 — entry는 가게의 한 줄({ id, name, price, buyLevel } · lib/readingHideout.js의 hideoutShopEntry).
 * 돌려주는 값: { error } 또는 { wallet(새 지갑), price }.
 */
export function planPurchase({ wallet, summary, entry, now = Date.now() }) {
  if (!entry || !ID.test(String(entry.id ?? ""))) return fail("가게에 없는 물건이에요.", 404, "reading/shop-missing");
  const price = whole(entry.price);
  if (!price) return fail("기본 소품은 사지 않아도 쓸 수 있어요.", 400, "reading/shop-free");
  const w = normalizeWallet(wallet);
  if (w.owned.includes(entry.id)) return fail("이미 가진 물건이에요.", 409, "reading/shop-owned");
  if (w.owned.length >= GN_OWNED_MAX) return fail("더 살 수 없어요.", 409, "reading/shop-full");
  const level = Math.max(1, whole(summary?.level) || 1);
  if (entry.buyLevel && level < entry.buyLevel) {
    return fail(`독서 레벨 ${entry.buyLevel}부터 살 수 있어요.`, 403, "reading/shop-level");
  }
  const balance = walletBalance(w, summary);
  if (balance < price) return fail(`글냥이 ${geulnyangText(price - Math.max(0, balance))} 모자라요.`, 409, "reading/shop-short");
  return {
    price,
    wallet: { ...w, owned: [...w.owned, entry.id], spent: w.spent + price, log: pushLog(w.log, { t: now, kind: "buy", n: -price, ref: entry.id }) },
  };
}

/** 댓글의 글자 수(띄어쓰기 · 줄바꿈은 세지 않음). */
export const commentChars = (text) => String(text ?? "").replace(/\s/g, "").length;

/**
 * 책 광장 댓글의 글냥 — 받을 것이 없으면 null(내 책 · 짧은 글 · 오늘 몫을 다 받음).
 * 같은 날의 댓글 글냥은 내역 한 줄에 모읍니다(하루 세 줄씩 쌓여 구입 내역을 밀어내지 않게).
 */
export function planCommentReward({ wallet, today, text, ownBook = false, now = Date.now() }) {
  if (ownBook || !DAY.test(String(today ?? "")) || commentChars(text) < GN_COMMENT.minChars) return null;
  const w = normalizeWallet(wallet);
  const count = w.comment.day === today ? w.comment.n : 0;
  if (count >= GN_COMMENT.perDay) return null;
  const last = w.log.at(-1);
  const merged = last?.kind === "comment" && kstToday(new Date(last.t)) === today;
  const log = merged
    ? [...w.log.slice(0, -1), { ...last, t: now, n: last.n + GN_COMMENT.amount }]
    : pushLog(w.log, { t: now, kind: "comment", n: GN_COMMENT.amount });
  return {
    gain: GN_COMMENT.amount,
    left: GN_COMMENT.perDay - count - 1,
    wallet: { ...w, bonus: w.bonus + GN_COMMENT.amount, comment: { day: today, n: count + 1 }, log },
  };
}

/** 과일을 글냥으로 — fruits는 지금 가진 과일, want는 바꿀 수. 돌려주는 값: { error } 또는 { wallet, used, gain }. */
export function planFruitExchange({ wallet, fruits, want, now = Date.now() }) {
  const n = want;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > GN_FRUIT_MAX) return fail("바꿀 과일 수를 확인해 주세요.", 400, "reading/wallet-fruit-count");
  if (whole(fruits) < n) return fail("가진 과일이 모자라요.", 409, "reading/wallet-fruit-short");
  const w = normalizeWallet(wallet);
  const gain = n * GN_FRUIT_RATE;
  return { used: n, gain, wallet: { ...w, bonus: w.bonus + gain, log: pushLog(w.log, { t: now, kind: "fruit", n: gain, ref: String(n) }) } };
}

/** 독서 TOP 3의 글냥 — rank는 0(1등) · 1 · 2. 그 밖은 0. */
export const topReward = (rank) => GN_TOP[rank] ?? 0;
/** TOP 3 글냥의 내역 한 줄(서버가 지갑을 읽지 않고 덧붙임). */
export const topLogRow = (rank, now = Date.now()) => ({ t: now, kind: "top", n: topReward(rank), ref: String(rank + 1) });

// ── 내역 ──────────────────────────────────────────────────
// 독서로 번 것은 서재에서 다시 세어 날짜 · 종류마다 한 줄로, 레벨 보너스는 그 레벨에 닿은 날에 한 줄로 만듭니다.
function readingRows(summary) {
  const events = Array.isArray(summary?.events) ? summary.events : [];
  const rows = new Map();
  let xp = 0, level = 1;
  const out = [];
  for (const e of events) {
    const n = whole(e?.xp);
    if (!n || typeof e?.date !== "string" || !DAY.test(e.date)) continue;
    const kind = ["pages", "review", "streak", "badge"].includes(e.kind) ? e.kind : "pages";
    const key = `${e.date}|${kind}`;
    if (!rows.has(key)) { const row = { date: e.date, kind, n: 0 }; rows.set(key, row); out.push(row); }
    rows.get(key).n += n;
    xp += n;
    while (level < READING_LEVEL_MAX && xp >= getExpForReadingLevel(level + 1)) {
      level += 1;
      out.push({ date: e.date, kind: "level", n: GN_LEVEL_BONUS, ref: String(level) });
    }
  }
  return out;
}

/**
 * 화면에 보낼 지갑 — 가진 글냥 · 어디서 벌었나 · 최근 내역(새것이 위 · limit줄).
 * today(서울 날짜)를 넘기면 오늘 더 받을 수 있는 댓글 글냥 수(commentLeft)도 셉니다.
 */
export function walletView({ wallet, summary, today = "", limit = 30 } = {}) {
  const w = normalizeWallet(wallet);
  const earned = geulnyangEarned(summary);
  const balance = earned.total + w.bonus - w.spent;
  const rows = [
    ...readingRows(summary).map((row, i) => ({ ...row, order: i })),
    ...w.log.map((row, i) => ({ date: kstToday(new Date(row.t)), kind: row.kind, n: row.n, ...(row.ref ? { ref: row.ref } : {}), t: row.t, order: 1e6 + i })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.order - a.order).slice(0, Math.max(0, limit)).map(({ order, ...row }) => row);
  return {
    balance,
    short: Math.max(0, -balance),
    earned: { reading: earned.reading, levelBonus: earned.levelBonus, bonus: w.bonus },
    spent: w.spent,
    owned: w.owned,
    commentLeft: DAY.test(today) ? Math.max(0, GN_COMMENT.perDay - (w.comment.day === today ? w.comment.n : 0)) : GN_COMMENT.perDay,
    recent: rows,
  };
}

/** 내역 한 줄의 말 — nameOf(id)는 가게 물건의 이름을 돌려주는 함수(없으면 '소품'). */
export function walletRowLabel(row, nameOf = () => "") {
  switch (row?.kind) {
    case "pages": return "독서 발자국";
    case "review": return "한 권의 책";
    case "streak": return "연속 독서";
    case "badge": return "뱃지";
    case "level": return `레벨 오름${row.ref ? ` · Lv.${row.ref}` : ""}`;
    case "comment": return "책 광장 댓글";
    case "top": return `독서 TOP 3${row.ref ? ` · ${row.ref}등` : ""}`;
    case "fruit": return `과일 ${row.ref || ""}개 바꿈`.replace("  ", " ");
    case "buy": return `${nameOf(row.ref) || "소품"} 구입`;
    default: return "글냥";
  }
}
