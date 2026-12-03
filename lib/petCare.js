// =============================================================
// 독서 펫의 먹이 — 셈(순수 함수 · 서버와 화면 · 체험반이 함께 씀)
// -------------------------------------------------------------
// 선생님과 정한 것(되돌리려면 먼저 여쭙니다 — 기준 문서는 READING_GROWTH.md의 '펫 먹이'):
//   · 펫의 배부름은 0~100. **매일 10씩** 줄어듭니다 — 단계와 상관없이, **알도**(알은 과일을 먹지 않음).
//   · **과일 1개 = 배부름 +10.** 100이면 더 먹지 않습니다(과일이 버려지지 않게).
//   · **'읽은 날'에는 줄지 않습니다**(다시 차는 것이 아니라 **유지**) — 오늘 날짜로 남긴 독서 발자국이
//     **선생님이 정한 쪽수 · 글자 수 이상**일 때(여러 번에 나눠 남겨도 그날 것을 합쳐서 셈). 그 분량은 **선생님이 관리자 설정에서
//     정합니다**(선생님 요청 · 2026년 11월 — 반 문서의 petReadPages · petReadChars, 선생님의 모든 반에 한 값 · 새 반도 따름).
//     값이 없으면 처음 정한 **5쪽 · 250자**입니다(careReadRule).
//   · 30 이하가 되면 펫이 배고프다고 말하고, **0이 되면 먹이를 찾아 떠납니다**. 30 아래에서도 책을 읽지 않으면
//     날마다 10씩 줄어듭니다(한때 '그 말을 들은 날에만 줄어든다'를 제안했는데 선생님이 빼셨습니다).
//   · 줄지 않는 날은 **선생님이 관리자 설정에 넣은 기간뿐**입니다 — 방학 · 시험 기간 · 기타(명절 · 예외적인 연휴).
//     넣어 둔 기간 안에서는 주말도 줄지 않고(요일을 보지 않음 · 시작일 · 끝일 포함), 기간 밖에서는
//     **주말에도 줄어듭니다**('매일 -10' — 선생님 결정). 한때 주말은 쉬고 관리자 설정의 '주말에는 줄지 않아요' 칸으로만
//     세게 했는데, 선생님이 "주말에도 줄어들게 · 설정에 넣을 필요가 없다"고 하셔서 칸과 셈을 걷었습니다 — 되살리지 마세요.
//     반 문서에 남은 옛 칸(petRestWeekend)은 아무도 읽지 않습니다(규칙은 옛 화면이 쓸 수 있게 그 칸을 그대로 받아 둠).
//   · 떠난 펫은 **같은 펫이 돌아옵니다**(새 알을 주지 않음 — 일부러 떠나보내 바꾸지 못하게). '다시 부르기'
//     걸음을 채우면 배부름 60으로 돌아옵니다 — 읽은 날 하루 = 1걸음 · 과일 2개 = 1걸음, 필요한 걸음은
//     알~5단계 3 · 6~8단계 4 · 9~10단계 5.
//
// 자료 — 프로필의 펫(users/{uid}.readingPet)에 care 한 칸. **서버만 씁니다**(lib/server/readingService.js).
//   care: { full — 배부름(day까지 셈한 값), day — 'YYYY-MM-DD' 이 날까지 셈함, kept — 마지막 '읽은 날',
//           away — 떠났으면 { on: 떠난 날, days: 걸음이 된 읽은 날들, fruit: 과일로 낸 걸음 수 },
//           back — 돌아온 횟수, fed — 마지막으로 먹인 때(ms) }
//   care가 없는 펫은 '알을 받은 날(선생님이 펫 먹이를 그 뒤에 켰으면 켠 날)에 100'에서 시작한 것으로 셉니다
//   — 그래서 이 기능을 켤 때 옮길 자료가 없습니다.
//
// **껐다 다시 켜면 끈 순간의 배부름에서 이어집니다**(선생님 결정) — 꺼 둔 기간(반 문서의 petFeedOffAt · petFeedOnAt ·
// petFeedPauses)의 날은 세지 않습니다(carePausesOf).
//
// **시간이 지나 줄어드는 것은 어디에도 적지 않습니다.** 화면도 서버도 (care · 반 설정 · 오늘 날짜)로 그때그때
// 셉니다(읽기 · 쓰기 0 — careStatus). 적는 때는 먹이를 줄 때 · 오늘이 '읽은 날'이 될 때 · 다시 부르기 걸음이
// 늘 때뿐입니다. 하루는 그날이 **끝날 때** 줄어듭니다 — 그날 안에는 책을 읽거나 과일을 주어 막을 수 있습니다.
// 날짜는 모두 서울 날짜입니다(lib/reading.js의 kstToday). 시험 tests/unit/petCare.test.mjs.
// =============================================================
import { isReadingDay, kstToday, readingDayKey, readingDayNumber } from "./reading.js";

export const CARE_MAX = 100;
// 하루에 줄어드는 배부름(매일 — 선생님 결정)
export const CARE_DAY_DROP = 10;
// 과일 1개가 채우는 배부름(선생님 결정)
export const CARE_FRUIT = 10;
// 이 값 이하면 펫이 배고프다고 말합니다
export const CARE_HUNGRY = 30;
// '읽은 날' — 그날의 독서 발자국이 이만큼이면 배부름이 줄지 않습니다. **선생님이 관리자 설정에서 정합니다**(반 문서의
// petReadPages · petReadChars — careReadRule). 아래 둘은 값이 없을 때의 처음 값(선생님이 처음 정한 5쪽 · 250자)이고,
// 범위는 쪽수 1~100 · 글자 수 0~2000(0이면 글자 수는 보지 않음 — 발자국에는 어차피 감상이 있어야 함).
// firestore.rules의 classSettingsShapeOk가 같은 범위만 받습니다(바꾸면 둘을 함께).
export const CARE_READ_PAGES = 5;
export const CARE_READ_CHARS = 250;
export const CARE_READ_PAGES_MIN = 1;
export const CARE_READ_PAGES_MAX = 100;
export const CARE_READ_CHARS_MIN = 0;
export const CARE_READ_CHARS_MAX = 2000;
// 돌아온 펫의 배부름
export const CARE_RETURN = 60;
// 다시 부르기 — 과일 몇 개가 한 걸음인가
export const CARE_STEP_FRUIT = 2;
// 한 번에 줄 수 있는 과일(100까지 채우는 데 드는 만큼)
export const CARE_FEED_MAX = CARE_MAX / CARE_FRUIT;
// 줄지 않는 기간의 종류(관리자 설정 — 선생님이 고름). '기타'는 명절 · 예외적인 연휴.
export const CARE_REST_KINDS = Object.freeze([
  Object.freeze({ key: "vacation", label: "방학" }),
  Object.freeze({ key: "exam", label: "시험 기간" }),
  Object.freeze({ key: "other", label: "기타" }),
]);
export const CARE_RESTS_MAX = 20;
// 펫 먹이를 꺼 둔 기간(반 문서의 petFeedPauses)의 천장 — 넘치면 **가장 오래된 두 줄을 하나로 합칩니다**
// (firestore.rules의 검사와 같은 값 · 아래 compactCarePauses). 지우지 않습니다.
export const CARE_PAUSES_MAX = 40;
export const CARE_REST_NOTE_MAX = 20;
const REST_KEYS = CARE_REST_KINDS.map((k) => k.key);
// 한 번의 셈에서 넘겨 보는 날 수의 천장(10년) — 망가진 날짜로 끝없이 돌지 않게
const WALK_MAX = 3660;
const STEP_DAYS_MAX = 10;

const whole = (v, min, max) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};
const fail = (message, status, code) => ({ message, status, code });
const OFF = fail("이 반에서는 펫 먹이를 쓰지 않아요.", 403, "reading/pet-feed-disabled");

export function careRestLabel(kind) {
  return CARE_REST_KINDS.find((k) => k.key === kind)?.label ?? "기타";
}

/** 줄지 않는 기간 목록을 고른 모양으로 — 날짜가 틀린 줄은 버리고, 시작일 차례로. */
export function normalizeCareRests(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    if (!isReadingDay(raw.from) || !isReadingDay(raw.to) || raw.to < raw.from) continue;
    const note = typeof raw.note === "string" ? raw.note.replace(/\s+/g, " ").trim().slice(0, CARE_REST_NOTE_MAX) : "";
    out.push({ kind: REST_KEYS.includes(raw.kind) ? raw.kind : "other", from: raw.from, to: raw.to, ...(note ? { note } : {}) });
    if (out.length >= CARE_RESTS_MAX) break;
  }
  return out.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

// 셀 수 있는 때의 끝 — 그 뒤의 값(아주 큰 수)은 모르는 때로 봅니다. 날짜로 바꾸다 오류가 나면(kstToday)
// 그 반의 화면 · 서버가 통째로 멈추므로, 규칙이 모양을 못 박지 않은 길(옛 값 · 콘솔에서 고친 값)로 들어와도 안전하게.
const CARE_MS_MAX = Date.UTC(2100, 0, 1);

// 때(ms 수 · Date · Firestore의 Timestamp(브라우저 · 서버) · JSON으로 옮긴 Timestamp) → ms.
// 모르는 모양이거나 셀 수 있는 범위(1970년 뒤 ~ 2100년 앞) 밖이면 null.
function msOf(value) {
  if (value == null) return null;
  const ms = typeof value === "number" ? value
    : typeof value.toMillis === "function" ? value.toMillis()
      : value instanceof Date ? value.getTime()
        : typeof value.seconds === "number" ? value.seconds * 1000
          : typeof value._seconds === "number" ? value._seconds * 1000 : NaN;
  return Number.isFinite(ms) && ms > 0 && ms < CARE_MS_MAX ? ms : null;
}

/** 쪽수 · 글자 수 한 칸이 저장할 수 있는 값인가(정수 · 범위 안 — 규칙과 같은 검사). */
export function isCareReadPages(value) {
  return Number.isInteger(value) && value >= CARE_READ_PAGES_MIN && value <= CARE_READ_PAGES_MAX;
}
export function isCareReadChars(value) {
  return Number.isInteger(value) && value >= CARE_READ_CHARS_MIN && value <= CARE_READ_CHARS_MAX;
}
/** '읽은 날'의 기준 { pages, chars }를 고른 모양으로 — 칸마다 따로, 없거나 틀리면(범위 밖 · 정수가 아님) 처음 값(5쪽 · 250자). */
export function normalizeCareRead(read) {
  return {
    pages: isCareReadPages(read?.pages) ? read.pages : CARE_READ_PAGES,
    chars: isCareReadChars(read?.chars) ? read.chars : CARE_READ_CHARS,
  };
}
/** 반 문서 → '읽은 날'의 기준(petReadPages · petReadChars — 선생님이 관리자 설정에서 정함). */
export function careReadRule(classDoc) {
  return normalizeCareRead({ pages: classDoc?.petReadPages, chars: classDoc?.petReadChars });
}
/**
 * 관리자 설정 — 선생님의 운영 중인 반들에 저장된 '읽은 날' 기준. 선생님의 모든 반에 한 값이라 운영 중인 첫 반의 값을 읽고,
 * 반마다 다르면 mixed(저장하면 모두 같게 맞춤 — lib/data/classes.js의 setTeacherPetReadRule). 돌려줌 { pages, chars, mixed }.
 */
export function teacherPetReadSettings(classes = []) {
  const live = (classes || []).filter((c) => c && !c.archived);
  const first = careReadRule(live[0]);
  const key = JSON.stringify(first);
  return { ...first, mixed: live.some((c) => JSON.stringify(careReadRule(c)) !== key) };
}
/** 기준을 화면에 적는 말 — '5쪽 · 250자'(글자 수가 0이면 '5쪽'만). */
export function careReadLabel(read) {
  const { pages, chars } = normalizeCareRead(read);
  return chars > 0 ? `${pages.toLocaleString("ko-KR")}쪽 · ${chars.toLocaleString("ko-KR")}자` : `${pages.toLocaleString("ko-KR")}쪽`;
}

/**
 * 그 학생에게 적용할 규칙 — **그 반에 들어온 날(joinedAt — 소속 문서의 때)보다 앞의 날은 세지 않습니다.**
 * 반을 미리 만들어 펫 먹이를 켜 두고 학생이 나중에 들어오면(새 학기 반 · 전학생 · 다른 반에서 옮겨 온 학생),
 * 그 사이의 날을 세어 들어오자마자 펫이 배고프거나 떠나 있는 일이 없게 합니다. 들어온 날을 모르면 그대로.
 *
 * today — **서버가 넘깁니다**(서울 날짜). 소속 문서는 학생이 참여 코드로 스스로 만드는 문서라, 들어온 때를
 * 먼 앞날로 꾸며 적으면 그날까지 아무 날도 세지 않아 펫이 영영 배고파지지 않습니다. 그래서 서버는 **내일보다
 * 뒤인 '들어온 날'을 믿지 않고** 모르는 것으로 봅니다(켠 날부터 셈 · 하루의 여유는 서버끼리의 시계 차이).
 * 규칙도 학생이 만드는 소속의 joinedAt을 서버 시각으로만 받습니다(firestore.rules의 memberships).
 * 화면은 today를 넘기지 않습니다 — 기기 시계가 틀린 학교 PC에서 멀쩡한 펫이 떠난 것으로 보이지 않게
 * (화면은 보여 주기만 하고, 먹이 · 걸음 · 떠남을 적는 것은 서버입니다).
 */
export function careRulesFor(rules, joinedAt, today = null) {
  const ms = msOf(joinedAt);
  if (!rules?.from || ms === null) return rules;
  const day = kstToday(new Date(ms));
  if (isReadingDay(today) && day > readingDayKey(readingDayNumber(today) + 1)) return rules;
  return day > rules.from ? { ...rules, from: day } : rules;
}

/**
 * 반 문서 → 먹이의 규칙. on은 부르는 쪽이 정합니다(lib/readingPet.js의 petFeedOn — 책 나눔 · 학생 펫 · 펫 먹이가 모두 켜짐).
 *   from    이 날부터 셉니다(그 전의 날은 세지 않음) — 선생님이 펫 먹이를 켠 날과 그 학생이 반에 들어온 날
 *           (joinedAt) 가운데 늦은 날. 켠 날이 없으면 null — 그때는 아무 날도 세지 않습니다
 *           (켠 날을 모르는 채로 '알을 받은 날부터' 세면 켜자마자 펫이 한꺼번에 떠남).
 *           켠 때(petFeedFrom)는 실서비스에서 **서버 시각**(Firestore의 Timestamp — 규칙이 request.time만 받음)이고,
 *           체험반 · 옛 값은 ms 수입니다. 한때 기기 시계로 적어, 시계가 뒤로 틀린 PC에서 켜면 그 앞의 날이 모두
 *           세어져 펫이 한꺼번에 떠날 수 있었습니다(lib/data/classes.js의 featureWrite).
 *   rests   줄지 않는 기간들(방학 · 시험 기간 · 기타 — 주말은 쉬지 않음, 위 머리말)
 *   pauses  펫 먹이를 꺼 둔 기간들(carePausesOf) — 그 사이의 날은 세지 않아, 다시 켜면 끈 순간의 배부름에서 이어집니다
 *   read    '읽은 날'의 기준 { pages, chars } — 선생님이 관리자 설정에서 정한 값(careReadRule · 없으면 5쪽 · 250자)
 * today는 서버만 넘깁니다(careRulesFor — 꾸며 적은 '들어온 날'을 걸러 냄).
 */
export function careRules(classDoc, on = true, joinedAt = null, today = null) {
  const from = msOf(classDoc?.petFeedFrom);
  return careRulesFor({
    on: !!on,
    from: from !== null ? kstToday(new Date(from)) : null,
    rests: normalizeCareRests(classDoc?.petRests),
    pauses: carePausesOf(classDoc),
    read: careReadRule(classDoc),
  }, joinedAt, today);
}

/**
 * 펫 먹이를 꺼 둔 기간들 — 서울 날짜의 [{ from, to }]. **그 사이의 날은 세지 않습니다**(선생님 결정 — 껐다 다시 켜면 끈 순간의
 * 배부름 그대로 이어짐. 한때 다시 켤 때 '켠 때'를 새로 적어, 펫마다 마지막으로 적힌 배부름으로 돌아가 50 → 100처럼 회복되었습니다).
 * 반 문서의 지난 쉰 기간(petFeedPauses — { off, on } 서버 시각)과 지난번 쉰 기간(petFeedOffAt ~ petFeedOnAt — 다시 켠 뒤
 * 다음에 끌 때 목록으로 옮겨짐)을 함께 봅니다. 끈 때를 모르는 옛 반(petFeedOffAt 없이 다시 켬)은 처음 켠 때부터 다시 켠 때까지를
 * 쉰 것으로 봅니다(다시 켠 때부터 새로 세는 것과 같음 — 꺼 둔 날을 세어 한꺼번에 떠나지 않게).
 * 끈 날과 다시 켠 날도 세지 않습니다 — 끈 순간 화면의 배부름은 그 전날까지 센 값이고, 다시 켠 날은 처음 켠 날처럼 안 셉니다.
 * 모양이 틀리거나 앞뒤가 뒤집힌 줄은 버립니다(lib/data/classes.js의 featureWrite가 적고, 규칙이 서버 시각만 받음).
 */
export function carePausesOf(classDoc) {
  const out = [];
  const add = (off, on) => {
    const a = msOf(off);
    const b = msOf(on);
    if (a === null || b === null || b < a) return;
    out.push({ from: kstToday(new Date(a)), to: kstToday(new Date(b)) });
  };
  // 천장을 넘는 목록(규칙상 생기지 않음 — 콘솔에서 고친 값 등)도 지우지 않고 합쳐 읽습니다(compactCarePauses)
  const list = Array.isArray(classDoc?.petFeedPauses) ? classDoc.petFeedPauses.filter((p) => p && typeof p === "object" && !Array.isArray(p)) : [];
  for (const pause of compactCarePauses(list)) add(pause.off, pause.on);
  if (classDoc?.petFeedOnAt != null) add(classDoc.petFeedOffAt ?? classDoc.petFeedFrom, classDoc.petFeedOnAt);
  return out;
}

/**
 * 꺼 둔 기간 목록을 천장(CARE_PAUSES_MAX) 안으로 — 넘치면 **가장 오래된 두 줄을 하나로 합칩니다**(첫째 줄의 끈 때 off부터
 * 둘째 줄의 다시 켠 때 on까지). 한때 가장 오래된 줄을 지웠는데, 지운 기간이 다시 '배부름이 줄어드는 날'로 세어져
 * 그 뒤로 배부름이 한 번도 새로 적히지 않은 펫(그동안 읽지도 먹이를 받지도 않은 학생)이 한꺼번에 떠났습니다
 * (검토에서 찾음 — 껐다 켜기가 42번 쌓이면 생김 · 방학 두 달이 지워지면 배부름 100 → 0). 합치면 꺼 둔 날을 다시 세는 일이
 * 없고, 대신 두 줄 사이에 켜 있던 날도 쉰 날로 쳐집니다 — 그 사이에도 배부름이 새로 적히지 않은 펫에게만 해당하고
 * 덜 배고파지는 쪽입니다(빠르게 껐다 켠 줄은 그 사이가 몇 분이라 차이가 없음). **지우는 쪽으로 되돌리지 마세요**(선생님 결정).
 * 규칙(firestore.rules의 petFeedPauseMoved)이 같은 모양만 받습니다.
 */
export function compactCarePauses(list) {
  const next = Array.isArray(list) ? [...list] : [];
  while (next.length > CARE_PAUSES_MAX) {
    const [first, second] = next;
    next.splice(0, 2, { off: first?.off ?? null, on: second?.on ?? null });
  }
  return next;
}

/** 꺼 둔 기간 목록 끝에 한 줄을 덧붙인 새 목록(넘치면 가장 오래된 두 줄을 합침 — compactCarePauses). */
export function appendCarePause(list, pause) {
  return compactCarePauses([...(Array.isArray(list) ? list : []), pause]);
}

/** 그날은 펫 먹이를 꺼 두었던 날인가(그날은 줄지 않음 — carePausesOf). */
export function isCarePausedDay(key, rules) {
  return isReadingDay(key) && (rules?.pauses ?? []).some((p) => p.from <= key && key <= p.to);
}

/** 그날은 배부름이 줄지 않는 날인가 — 선생님이 넣은 기간(방학 · 시험 기간 · 기타)에 든 날뿐. 요일을 보지 않아 기간 안의 주말도
 *  줄지 않고(시작일 · 끝일 포함), 기간 밖의 주말은 줄어듭니다(선생님 결정). */
export function isCareRestDay(key, rules) {
  if (!isReadingDay(key)) return false;
  return (rules?.rests ?? []).some((r) => r.from <= key && key <= r.to);
}
/** 그날이 든 기간(없으면 null) — 화면이 '방학 중이라 줄지 않아요'를 말할 때. */
export function careRestOf(key, rules) {
  return (rules?.rests ?? []).find((r) => r.from <= key && key <= r.to) ?? null;
}

/** 다시 부르기에 필요한 걸음 — 알~5단계 3 · 6~8단계 4 · 9~10단계 5. */
export function careStepsNeeded(stage) {
  const n = Math.floor(Number(stage) || 1);
  return n >= 9 ? 5 : n >= 6 ? 4 : 3;
}

function normalizeAway(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !isReadingDay(raw.on)) return null;
  const days = Array.isArray(raw.days) ? [...new Set(raw.days.filter(isReadingDay))].sort().slice(-STEP_DAYS_MAX) : [];
  return { on: raw.on, days, fruit: whole(raw.fruit, 0, STEP_DAYS_MAX) };
}

/** 프로필에 적힌 care를 고른 모양으로 — 없거나 모양이 틀리면 null(그때는 '처음부터 100'으로 셈). */
export function normalizeCare(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !isReadingDay(raw.day)) return null;
  const fed = Number(raw.fed);
  return {
    full: whole(raw.full, 0, CARE_MAX),
    day: raw.day,
    kept: isReadingDay(raw.kept) ? raw.kept : null,
    away: normalizeAway(raw.away),
    back: whole(raw.back, 0, 9999),
    fed: Number.isFinite(fed) && fed > 0 ? Math.round(fed) : null,
  };
}

// 셈을 시작할 자리 — care가 있으면 그것, 없으면 '알을 받은 날에 100'. 펫 먹이를 처음 켠 날(rules.from — 그 학생이 반에
// 들어온 날이 더 늦으면 그날)보다 앞의 날은 세지 않습니다. 껐다 켠 사이의 날은 여기가 아니라 settle에서 건너뜁니다(rules.pauses).
function anchorOf(mirror, rules, today) {
  const care = normalizeCare(mirror?.care);
  const assigned = Number(mirror?.assignedAt) > 0 ? kstToday(new Date(Number(mirror.assignedAt))) : null;
  let day = care?.day ?? assigned ?? today;
  // 켠 날을 모르면(값이 없는 반) 아무 날도 세지 않습니다
  const from = rules?.from ?? today;
  if (from > day) day = from;
  return { full: care ? care.full : CARE_MAX, day, kept: care?.kept ?? null, away: care?.away ?? null, back: care?.back ?? 0, fed: care?.fed ?? null };
}

// 어제까지의 날을 넘겨 셈한 care — day는 '어제'(이미 그 뒤면 그대로). 떠났으면 away가 채워집니다.
function settle(mirror, rules, today) {
  const a = anchorOf(mirror, rules, today);
  let { full, away } = a;
  const start = readingDayNumber(a.day);
  const last = readingDayNumber(today) - 1;
  if (!away && full <= 0) away = { on: readingDayKey(start + 1), days: [], fruit: 0 };
  if (!away) {
    const end = Math.min(last, start + WALK_MAX);
    for (let n = start + 1; n <= end; n += 1) {
      const key = readingDayKey(n);
      if (key === a.kept || isCareRestDay(key, rules) || isCarePausedDay(key, rules)) continue;
      full -= CARE_DAY_DROP;
      if (full <= 0) { away = { on: readingDayKey(n + 1), days: [], fruit: 0 }; break; }
    }
  }
  return {
    full: away ? 0 : Math.max(0, full),
    day: readingDayKey(Math.max(start, last)),
    kept: a.kept,
    away,
    back: a.back,
    fed: a.fed,
  };
}

/**
 * 펫의 지금 배부름 — mirror: 프로필의 펫(lib/readingPet.js의 normalizePetMirror), rules: careRules, today: 서울 날짜,
 * stage: 펫의 단계(다시 부르기 걸음 수에만 씀). 펫 먹이를 쓰지 않는 반 · 펫이 없으면 null.
 * 돌려줌 {
 *   full       지금 배부름(0~100)
 *   hungry     30 이하(떠나지 않은 펫)      low  10 이하 — 오늘 못 먹으면 떠남
 *   away       먹이를 찾아 떠남              awayOn  떠난 날
 *   keptToday  오늘은 '읽은 날'이라 줄지 않음   restToday  오늘은 선생님이 넣은 기간(방학 · 시험 기간 · 기타)이라 줄지 않음
 *   daysLeft   지금 배부름으로 버티는 날 수(쉬는 날 · 읽은 날은 안 셈)
 *   room       지금 먹을 수 있는 과일 수(떠났으면 0 — 알인지는 부르는 쪽이 봄)
 *   steps      떠났을 때 { need, done, days(읽은 날 걸음), fruit(과일 걸음) }
 *   care       지금까지 셈한 care(서버가 적을 때의 바탕)
 * }
 */
export function careStatus(mirror, rules, today, stage = 1) {
  if (!mirror || typeof mirror !== "object" || !rules?.on || !isReadingDay(today)) return null;
  const care = settle(mirror, rules, today);
  const away = !!care.away;
  const need = careStepsNeeded(stage);
  const done = away ? care.away.days.length + care.away.fruit : 0;
  return {
    full: care.full,
    hungry: !away && care.full <= CARE_HUNGRY,
    low: !away && care.full <= CARE_DAY_DROP,
    away,
    awayOn: away ? care.away.on : null,
    keptToday: care.kept === today,
    restToday: isCareRestDay(today, rules),
    daysLeft: away ? 0 : Math.ceil(care.full / CARE_DAY_DROP),
    room: away ? 0 : Math.floor((CARE_MAX - care.full) / CARE_FRUIT),
    steps: away ? { need, done: Math.min(need, done), days: care.away.days.length, fruit: care.away.fruit } : null,
    care,
  };
}

/** 화면에 돌려줄 배부름 요약 — care 자체(다음 셈의 바탕)는 뺍니다(화면은 프로필의 펫을 구독해 스스로 셈). */
export function careView(status) {
  if (!status) return null;
  return {
    full: status.full, hungry: status.hungry, low: status.low, away: status.away, awayOn: status.awayOn,
    keptToday: status.keptToday, restToday: status.restToday, daysLeft: status.daysLeft, room: status.room, steps: status.steps,
  };
}

/** 친구 화면(리더보드 · 책 광장)에서 이 펫을 감출까 — 먹이를 찾아 떠난 펫은 표시 없이 안 보입니다(선생님 결정). */
export function careAway(mirror, rules, today) {
  return careStatus(mirror, rules, today)?.away === true;
}

/**
 * 그날이 '읽은 날'인가 — summary: lib/reading.js의 deriveReading 결과, dateKey: 그 날짜,
 * rules: 그 반의 먹이 규칙(careRules — 그 안의 read가 선생님이 정한 기준 · 없으면 처음 값 5쪽 · 250자).
 * 그날 날짜로 남긴 독서 발자국의 **새로 읽은 쪽**(겹친 쪽은 한 번만 — 경험치와 같은 셈)과 **글자 수**(앞뒤 공백을 뺀
 * 길이 — 화면의 글자 수와 같음)를 합쳐, 기준 이상이면 읽은 날입니다(어느 반에서 남겼든 — 기준은 저장한 반의 것).
 * 돌려줌 { pages, chars, need: { pages, chars }, ok }.
 */
export function readingDayProof(summary, dateKey, rules = null) {
  const need = normalizeCareRead(rules?.read);
  let pages = 0;
  let chars = 0;
  for (const event of summary?.events ?? []) if (event?.kind === "pages" && event.date === dateKey) pages += Number(event.xp) || 0;
  for (const log of summary?.logs ?? []) if (log?.date === dateKey) chars += String(log.notes ?? "").trim().length;
  return { pages, chars, need, ok: pages >= need.pages && chars >= need.chars };
}

function returned(care, today) {
  return {
    full: CARE_RETURN,
    // 돌아온 날은 세지 않습니다(다음 날부터 줄어듦)
    day: today,
    kept: care.away?.days.includes(today) ? today : care.kept,
    away: null,
    back: (care.back ?? 0) + 1,
    fed: care.fed ?? null,
  };
}
function afterStep(care, today, stage, event) {
  const done = care.away.days.length + care.away.fruit;
  return done >= careStepsNeeded(stage) ? { care: returned(care, today), event: "returned" } : { care, event };
}

/**
 * [학생] 먹이 주기 — want개를 주려 할 때(가진 과일 fruits). 알 · 떠난 펫 · 배부른 펫은 먹지 않습니다.
 * 돌려줌 { care, used(쓴 과일 수) } 또는 { error }.
 */
export function planCareFeed({ mirror, rules, today, stage = 1, fruits = 0, want = 1, now = Date.now() } = {}) {
  const status = careStatus(mirror, rules, today, stage);
  if (!status) return { error: OFF };
  if (!mirror.species) return { error: fail("알은 아직 과일을 먹지 않아요. 책을 읽고 발자국을 남기면 따뜻하게 지켜져요.", 409, "reading/pet-egg") };
  if (status.away) return { error: fail("펫이 먹이를 찾아 떠나 있어요. 먼저 다시 불러 주세요.", 409, "reading/pet-away") };
  if (status.room < 1) return { error: fail("지금은 배가 불러요. 조금 뒤에 주세요.", 409, "reading/pet-full") };
  const have = Math.max(0, Math.floor(Number(fruits) || 0));
  if (have < 1) return { error: fail("줄 과일이 없어요. 수업 활동으로 과일을 모아 보세요.", 409, "reading/pet-no-fruit") };
  const used = Math.max(1, Math.min(Math.floor(Number(want) || 1), status.room, have, CARE_FEED_MAX));
  return { care: { ...status.care, full: status.care.full + used * CARE_FRUIT, fed: Math.round(Number(now) || Date.now()) }, used };
}

/**
 * 독서를 저장한 뒤 — 오늘이 '읽은 날'인가(ok)에 맞춥니다. 바뀔 것이 없으면 { care: null, event: null }(쓰기 없음).
 * event: "kept"(오늘은 줄지 않음) · "unkept"(기록을 지우거나 줄여 풀림) · "step"(다시 부르기 한 걸음) ·
 *        "unstep"(걸음이 풀림) · "returned"(펫이 돌아옴)
 */
export function planCareReadDay({ mirror, rules, today, stage = 1, ok = false } = {}) {
  const status = careStatus(mirror, rules, today, stage);
  if (!status) return { care: null, event: null };
  const care = status.care;
  if (status.away) {
    const has = care.away.days.includes(today);
    if (ok && !has) {
      return afterStep({ ...care, away: { ...care.away, days: [...care.away.days, today].slice(-STEP_DAYS_MAX) } }, today, stage, "step");
    }
    if (!ok && has) return { care: { ...care, away: { ...care.away, days: care.away.days.filter((d) => d !== today) } }, event: "unstep" };
    return { care: null, event: null };
  }
  // 쉬는 날은 어차피 줄지 않습니다 — 적지 않습니다(쓰기를 아낌)
  if (ok && care.kept !== today && !status.restToday) return { care: { ...care, kept: today }, event: "kept" };
  if (!ok && care.kept === today) return { care: { ...care, kept: null }, event: "unkept" };
  return { care: null, event: null };
}

/** [학생] 다시 부르기 — 과일 2개로 한 걸음. 돌려줌 { care, event: "step" | "returned", used } 또는 { error }. */
export function planCareStep({ mirror, rules, today, stage = 1, fruits = 0 } = {}) {
  const status = careStatus(mirror, rules, today, stage);
  if (!status) return { error: OFF };
  if (!status.away) return { error: fail("펫이 곁에 있어요.", 409, "reading/pet-not-away") };
  if (Math.floor(Number(fruits) || 0) < CARE_STEP_FRUIT) {
    return { error: fail(`과일 ${CARE_STEP_FRUIT}개가 있어야 한 걸음을 낼 수 있어요.`, 409, "reading/pet-no-fruit") };
  }
  const care = { ...status.care, away: { ...status.care.away, fruit: status.care.away.fruit + 1 } };
  return { ...afterStep(care, today, stage, "step"), used: CARE_STEP_FRUIT };
}

/** [선생님] 불러 주기 — 걸음과 상관없이 곧바로 돌아옵니다(긴 병결 같은 예외). 돌려줌 { care, event } 또는 { error }. */
export function planCareRecall({ mirror, rules, today, stage = 1 } = {}) {
  const status = careStatus(mirror, rules, today, stage);
  if (!status) return { error: OFF };
  if (!status.away) return { error: fail("이 학생의 펫은 곁에 있어요.", 409, "reading/pet-not-away") };
  return { care: returned(status.care, today), event: "returned" };
}

/** 알이 깨어날 때의 care — 깨어난 펫은 배부름 100에서 시작합니다. 펫 먹이를 쓰지 않는 반이면 null(건드리지 않음). */
export function careAfterHatch(mirror, rules, today) {
  const status = careStatus(mirror, rules, today);
  if (!status) return null;
  return { full: CARE_MAX, day: today, kept: status.care.kept, away: null, back: status.care.back ?? 0, fed: status.care.fed ?? null };
}

/**
 * 순위 한 장에 적어 둘 만큼만 추린 care — 보낼 때 반 설정 · 그날 날짜로 '떠났나'를 셉니다(서버의 getReadingRankings).
 * joinedAt — 그 학생이 반에 들어온 때(careRulesFor에 넘길 값 · ms로 적어 둠).
 */
export function careSeed(mirror, joinedAt = null) {
  if (!mirror || typeof mirror !== "object") return null;
  const care = normalizeCare(mirror.care);
  return {
    joined: msOf(joinedAt),
    assignedAt: Number(mirror.assignedAt) > 0 ? Math.round(Number(mirror.assignedAt)) : null,
    care: care ? { full: care.full, day: care.day, kept: care.kept, away: care.away ? { on: care.away.on } : null } : null,
  };
}
