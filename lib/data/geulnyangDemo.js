// 체험반의 글냥 지갑 — 학생마다 이 브라우저의 저장소에 둡니다(서버를 부르지 않음 · 새로고침해도 남음).
// 실서비스의 지갑은 서버만 읽고 씁니다(users/{uid}/reading/wallet — lib/server/readingService.js).
// Firebase를 끌어오지 않는 파일이라 아지트 자료 계층과 시험이 그대로 가져다 씁니다.
import { normalizeWallet } from "../geulnyang";

const wallets = new Map();
const key = (uid) => `bookbom.reading.wallet.v1:${encodeURIComponent(uid)}`;

/** 그 학생의 지갑(다듬은 것) — 없으면 빈 지갑. */
export function demoWallet(uid) {
  if (wallets.has(uid)) return normalizeWallet(wallets.get(uid));
  try {
    if (typeof window !== "undefined") {
      const value = window.localStorage.getItem(key(uid));
      if (value != null) return normalizeWallet(JSON.parse(value));
    }
  } catch { /* 막히거나 깨진 저장소 — 이번 탭의 메모리만 씁니다 */ }
  return normalizeWallet(null);
}

export function saveDemoWallet(uid, wallet) {
  const next = normalizeWallet(wallet);
  wallets.set(uid, next);
  try { window.localStorage.setItem(key(uid), JSON.stringify(next)); wallets.delete(uid); } catch { /* 메모리에 남김 */ }
  return next;
}

/** 학생 탈퇴 때 — 지갑도 함께 지웁니다. */
export function clearDemoWallet(uid) {
  wallets.delete(uid);
  try { window.localStorage.removeItem(key(uid)); } catch { /* 메모리는 이미 지움 */ }
}
