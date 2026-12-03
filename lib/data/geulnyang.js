// 글냥 지갑의 자료 함수 — 보기 · 사기 · 과일을 글냥으로 바꾸기(셈은 lib/geulnyang.js).
// 실서비스는 서버(/api/reading/wallet)만 지갑을 읽고 씁니다. 체험반은 같은 셈을 이 브라우저의 저장소에 적용합니다.
import { isFirebaseConfigured } from "../firebase";
import { demoSuspendedSet, isTeacher } from "../user";
import { deriveReading, hideoutOn, kstToday } from "../reading";
import { GN_FRUIT_RATE, planFruitExchange, planPurchase, walletView } from "../geulnyang";
import { hideoutShopEntry } from "../readingHideout";
import { replaceDoc } from "../mockDocs";
import { mock, mockListeners } from "./shared";
import { demoReadingAccess, demoReadingState, readingRequest } from "./reading";
import { demoWallet, saveDemoWallet } from "./geulnyangDemo";

const fail = (message, code = "reading/invalid-request") => Object.assign(new Error(message), { code });

// 체험반 — 서버의 walletAccess와 같은 판정(책 나눔 · 개인 아지트를 켠 반 · 학생 본인 · 사용 중지 아님)
function demoGate(classId) {
  if (typeof classId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(classId)) throw fail("반을 먼저 선택해 주세요.");
  const user = demoReadingAccess(classId);
  if (!hideoutOn(mock.classes.find((cls) => cls.id === classId))) throw fail("이 반에서는 개인 아지트를 사용하지 않습니다.", "reading/hideout-disabled");
  if (isTeacher(user) || (user.role || "student") !== "student") throw fail("글냥 지갑은 학생만 써요.", "reading/wallet-students-only");
  if (user.suspended === true || demoSuspendedSet().has(user.uid)) throw fail("사용이 중지된 계정입니다.", "reading/suspended");
  return user.uid;
}
const demoFruit = (classId, uid) => (mock.rewards ?? []).find((r) => r.classId === classId && r.uid === uid) ?? null;
function demoResult(classId, uid, wallet, extra = {}) {
  const now = new Date();
  const summary = deriveReading(demoReadingState(uid), now);
  const fruit = demoFruit(classId, uid);
  return {
    wallet: walletView({ wallet, summary, today: kstToday(now) }),
    level: summary.level, fruits: Math.max(0, Math.floor(Number(fruit?.count) || 0)), fruitRate: GN_FRUIT_RATE, ...extra,
  };
}

/** [학생] 내 지갑 — { wallet(가진 글냥 · 번 곳 · 최근 내역), level, fruits, fruitRate }. */
export async function fetchGeulnyangWallet(classId) {
  if (isFirebaseConfigured) return readingRequest(`/api/reading/wallet?classId=${encodeURIComponent(classId)}`);
  const uid = demoGate(classId);
  return demoResult(classId, uid, demoWallet(uid));
}

// 지갑이 바뀌었음을 같은 화면의 다른 조각에 알립니다(책 나눔 소개 카드의 '가진 글냥'이 다시 물음 — 구입 · 과일 바꾸기 뒤)
export const GEULNYANG_CHANGED_EVENT = "geulnyang:changed";
const announce = () => { try { window.dispatchEvent(new Event(GEULNYANG_CHANGED_EVENT)); } catch { /* 창이 없는 곳 */ } };

/**
 * 소개 카드의 '가진 글냥'에 쓰는 두 수 — { net(따로 받은 글냥 − 쓴 글냥), owned(가진 물건 수) }.
 * 가진 글냥 = 독서로 번 글냥(화면이 든 서재 요약으로 셈 — geulnyangEarned) + net. studentUid가 있으면 [선생님] 그 반 학생의 것.
 */
export async function fetchGeulnyangBrief(classId, studentUid = null) {
  if (isFirebaseConfigured) return readingRequest(`/api/reading/wallet?classId=${encodeURIComponent(classId)}&brief=1${studentUid ? `&uid=${encodeURIComponent(studentUid)}` : ""}`);
  const user = demoReadingAccess(classId, studentUid);
  if (!hideoutOn(mock.classes.find((cls) => cls.id === classId))) throw fail("이 반에서는 개인 아지트를 사용하지 않습니다.", "reading/hideout-disabled");
  const uid = studentUid || user.uid;
  if (uid === user.uid && isTeacher(user)) throw fail("글냥 지갑은 학생만 써요.", "reading/wallet-students-only");
  const wallet = demoWallet(uid);
  return { net: wallet.bonus - wallet.spent, owned: wallet.owned.length };
}

/** [학생] 사기 — id는 소품 또는 방 배경(skin-…). 돌려주는 값에 새 지갑이 함께 옵니다. */
export async function buyGeulnyangItem(classId, id) {
  if (isFirebaseConfigured) {
    const result = await readingRequest("/api/reading/wallet", { method: "POST", body: JSON.stringify({ classId, action: "buy", id }) });
    announce();
    return result;
  }
  const uid = demoGate(classId);
  const entry = hideoutShopEntry(id);
  if (!entry) throw fail("가게에 없는 물건이에요.", "reading/shop-missing");
  const plan = planPurchase({ wallet: demoWallet(uid), summary: deriveReading(demoReadingState(uid), new Date()), entry });
  if (plan.error) throw fail(plan.error.message, plan.error.code);
  const result = demoResult(classId, uid, saveDemoWallet(uid, plan.wallet), { bought: entry.id, price: plan.price });
  announce();
  return result;
}

/** [학생] 과일을 글냥으로 — count개(1개 = 10냥 · 되돌릴 수 없음). */
export async function exchangeFruitForGeulnyang(classId, count) {
  if (isFirebaseConfigured) {
    const result = await readingRequest("/api/reading/wallet", { method: "POST", body: JSON.stringify({ classId, action: "exchange", count }) });
    announce();
    return result;
  }
  const uid = demoGate(classId);
  const fruit = demoFruit(classId, uid);
  const plan = planFruitExchange({ wallet: demoWallet(uid), fruits: fruit?.count ?? 0, want: count });
  if (plan.error) throw fail(plan.error.message, plan.error.code);
  replaceDoc(mock.rewards, fruit, { count: Math.max(0, Math.floor(Number(fruit.count) || 0)) - plan.used });
  mockListeners.rewards?.forEach((cb) => cb());
  const result = demoResult(classId, uid, saveDemoWallet(uid, plan.wallet), { used: plan.used, gain: plan.gain });
  announce();
  return result;
}
