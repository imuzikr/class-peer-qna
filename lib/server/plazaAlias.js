// Imported exclusively by Next.js route handlers. Never import from client code.
// =============================================================
// 책 광장 — 익명 광장의 열쇠(가명 번호)와 별명의 씨앗
// -------------------------------------------------------------
// 익명 광장(lib/readingPlazaAnon.js 머리말)에서 학생에게는 계정 번호(uid) · 반 · 진짜 책 번호를 건네지 않습니다. 그 대신
//   · 책을 가리키는 **열쇠** — (반 · 책 주인 · 책 번호)를 비밀 열쇠로 잠근 글자. 학생 화면은 이 열쇠로 책을 열고 댓글을 답니다.
//     같은 책은 늘 같은 열쇠입니다(목록의 줄 · 열어 둔 책이 다시 받아도 그대로 — 그래서 무작위가 아니라 내용에서 정한 값으로 잠급니다).
//   · 별명의 **씨앗** — 같은 비밀 열쇠로 만든 수. 학생이 열쇠나 별명에서 주인을 거꾸로 알아낼 수 없습니다.
// 비밀 열쇠는 서버만 읽는 문서 `config/plazaAlias`에 한 번 만들어 둡니다(규칙에 match가 없어 앱에서는 못 읽음 ·
// 환경 변수를 따로 넣지 않아도 되게). 서버 인스턴스마다 한 번 읽고 기억합니다.
// **이 문서를 지우거나 바꾸면** 모든 책의 열쇠와 별명이 바뀝니다(글은 그대로 · 학생이 열어 둔 책만 다시 열어야 함).
// =============================================================
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";

const SAFE_CLASS = /^[A-Za-z0-9_-]{1,128}$/;
const SAFE_UID = /^[A-Za-z0-9_-]{1,128}$/;
const SAFE_BOOK = /^[A-Za-z0-9_-]{1,100}$/;
const KEY_SHAPE = /^a[A-Za-z0-9_-]{40,480}$/;

let remembered = new WeakMap();   // 데이터베이스(서버 인스턴스의 Firestore) → 비밀 열쇠
export async function plazaSecret(db) {
  const known = remembered.get(db);
  if (known) return known;
  const ref = db.doc("config/plazaAlias");
  const read = async () => {
    const snap = await ref.get();
    const hex = snap.exists ? snap.data().secret : null;
    return typeof hex === "string" && /^[0-9a-f]{64}$/.test(hex) ? Buffer.from(hex, "hex") : null;
  };
  let secret = await read();
  if (!secret) {
    try {
      await ref.create({ secret: randomBytes(32).toString("hex"), createdAt: FieldValue.serverTimestamp() });
    } catch (error) {
      // 6 ALREADY_EXISTS — 같은 순간 다른 요청이 먼저 만듦(그것을 읽어 씀)
      if (error?.code !== 6) throw error;
    }
    secret = await read();
  }
  if (!secret) throw new Error("plaza alias secret unavailable");
  remembered.set(db, secret);
  return secret;
}
// 시험이 서버를 다시 띄우지 않고 비밀 열쇠를 다시 읽게
export function forgetPlazaSecret() { remembered = new WeakMap(); }

// (반 · 책 주인 · 책 번호) → 열쇠. 같은 값이면 늘 같은 열쇠입니다.
export function sealPlazaKey(secret, { classId, uid, bookId }) {
  const plain = Buffer.from(`${classId}\n${uid}\n${bookId}`, "utf8");
  const iv = createHmac("sha256", secret).update("plaza-key-iv\n").update(plain).digest().subarray(0, 12);
  const cipher = createCipheriv("aes-256-gcm", secret, iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return `a${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url")}`;
}
// 열쇠 → { classId, uid, bookId }. 우리 것이 아니거나 손댄 열쇠면 null.
export function openPlazaKey(secret, key) {
  if (typeof key !== "string" || !KEY_SHAPE.test(key)) return null;
  try {
    const raw = Buffer.from(key.slice(1), "base64url");
    if (raw.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", secret, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const [classId, uid, bookId, ...rest] = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8").split("\n");
    if (rest.length || !SAFE_CLASS.test(classId) || !SAFE_UID.test(uid) || !SAFE_BOOK.test(bookId)) return null;
    return { classId, uid, bookId };
  } catch {
    return null;
  }
}
// 별명의 씨앗(0 이상의 정수) — 무엇의 별명인지(kind)와 그것을 가리키는 값들로.
export function plazaSeed(secret, kind, ...parts) {
  return createHmac("sha256", secret).update(`plaza-nick\n${kind}\n${parts.join("\n")}`).digest().readUInt32BE(0);
}
