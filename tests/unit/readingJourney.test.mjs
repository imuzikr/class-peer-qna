// 리더보드 · 독서 여정의 셈 (lib/readingJourney.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { initialReadingState, applyReadingAction, deriveReading } from "../../lib/reading.js";
import {
  journeyTitle, currentStreakOf, memberSnapshot, memberStats, journeyNarrative,
  RANKING_PERIODS, rankingsForPeriod, sortReadingRankings, isRankedStudent,
  RANKING_REFRESH_MS, rankingResponse, rankingCacheFresh, rankingAsOf,
} from "../../lib/readingJourney.js";
import { RANKING_POLL_MS } from "../../lib/visiblePoll.js";
import { sortReadingRankings as serverSort } from "../../lib/server/readingPolicy.js";

const NOW = "2026-10-29T03:00:00.000Z";
const ctx = (id) => ({ uid: "s", classId: "c", now: NOW, id });

function sample() {
  let s = applyReadingAction(initialReadingState(), { type: "addBook", title: "어린 왕자", author: "작가", totalPages: 50 }, ctx("b1"));
  s = applyReadingAction(s, { type: "addLog", bookId: "b1", date: "2026-10-27", startPage: 1, endPage: 20, notes: "읽었어요." }, ctx("l1"));
  s = applyReadingAction(s, { type: "addLog", bookId: "b1", date: "2026-10-28", startPage: 21, endPage: 50, notes: "읽었어요." }, ctx("l2"));
  return deriveReading(s, new Date(NOW));
}

test("레벨별 칭호", () => {
  assert.equal(journeyTitle(5), "열정적인 독서가");
});

test("오늘 기준 연속 독서일 — 어제까지 읽었으면 잇고, 그 전이면 0", () => {
  assert.equal(currentStreakOf(3, "2026-10-29", "2026-10-29"), 3);
  assert.equal(currentStreakOf(3, "2026-10-28", "2026-10-29"), 3);
  assert.equal(currentStreakOf(3, "2026-10-26", "2026-10-29"), 0);
  assert.equal(currentStreakOf(0, "2026-10-29", "2026-10-29"), 0);
});

test("반 집계에 적는 값 — 책 제목 없이 수와 뱃지 id만", () => {
  const summary = sample();
  const snap = memberSnapshot(summary);
  assert.equal(snap.totalPages, 50);
  assert.equal(snap.completedBooks, 1);
  assert.equal(snap.lastReadDate, "2026-10-28");
  assert.equal(snap.streakRun, 2);
  assert.ok(snap.badges.includes("completion_1"));
  assert.ok(!JSON.stringify(snap).includes("어린 왕자"));
  const stats = memberStats(snap, "2026-10-29");
  assert.equal(stats.currentStreak, 2);
  assert.equal(stats.badgeCount, snap.badges.length);
});

test("옛 집계(칸이 없음)는 null — 화면이 '—'로", () => {
  const stats = memberStats({ level: 2, events: [] }, "2026-10-29");
  assert.equal(stats.totalPages, null);
  assert.equal(stats.badges, null);
  assert.equal(stats.currentStreak, null);
  assert.deepEqual(memberStats({ badges: ["nope", "shelf_1", "shelf_1"] }, "2026-10-29").badges, ["shelf_1"]);
});

test("나의 독서 여정 이야기", () => {
  assert.match(journeyNarrative(deriveReading(initialReadingState(), new Date(NOW)), "2026-10-29")[0], /아직 독서 여정이/);
  const lines = journeyNarrative(sample(), "2026-10-29");
  assert.match(lines[0], /「어린 왕자」를 펼치며/);
  assert.ok(lines.some((l) => /1권을 완독/.test(l)));
  assert.ok(lines.some((l) => /레벨 \d/.test(l)));
});

// ---- 경험치 균형: 연속 보너스 상한 · 최소 쪽수 · 과일은 경험치 아님 ----
import { STREAK_MIN_PAGES } from "../../lib/reading.js";

function dailyReads(days, pagesPerDay) {
  let s = applyReadingAction(initialReadingState(), { type: "addBook", title: "긴 책", author: "작가", totalPages: 1000 }, ctx("b1"));
  let page = 1;
  for (let i = 0; i < days; i += 1) {
    const date = new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10);
    s = applyReadingAction(s, { type: "addLog", bookId: "b1", date, startPage: page, endPage: page + pagesPerDay - 1, notes: "읽었어요." }, ctx(`l${i}`));
    page += pagesPerDay;
  }
  return deriveReading(s, new Date(NOW));
}
const streakXp = (summary) => summary.events.filter((e) => e.kind === "streak").reduce((t, e) => t + e.xp, 0);

test("연속 보너스는 7일째부터 하루 105로 고정", () => {
  const s = dailyReads(10, 5);
  assert.equal(s.longestStreak, 10);
  assert.equal(streakXp(s), 15 * (1 + 2 + 3 + 4 + 5 + 6 + 7) + 105 * 3);
});

test(`하루에 ${STREAK_MIN_PAGES}쪽이 안 되면 연속일이 아님`, () => {
  const s = dailyReads(5, 4);
  assert.equal(s.longestStreak, 0);
  assert.equal(streakXp(s), 0);
  assert.equal(s.xp, 20 + 20); // 쪽 20 + '독자의 길' 초급 뱃지 20
});

test("같은 날 나눠 읽은 쪽은 합쳐서 셈", () => {
  let s = applyReadingAction(initialReadingState(), { type: "addBook", title: "책", author: "작가", totalPages: 100 }, ctx("b1"));
  s = applyReadingAction(s, { type: "addLog", bookId: "b1", date: "2026-10-28", startPage: 1, endPage: 3, notes: "읽었어요." }, ctx("l1"));
  s = applyReadingAction(s, { type: "addLog", bookId: "b1", date: "2026-10-28", startPage: 4, endPage: 6, notes: "읽었어요." }, ctx("l2"));
  assert.equal(deriveReading(s, new Date(NOW)).longestStreak, 1);
});

test("과일은 경험치가 아님 — 옛 화면이 실어 보낸 과일 날이 있어도 안 셈(선생님 요청 · 과일은 펫 먹이로만)", () => {
  const fruits = [{ classId: "c", date: "2026-10-29", count: 25 }];
  // 상태에 실려 와도, 셋째 인자로 와도(옛 서버 · 옛 화면) 경험치 · 레벨 · 뱃지가 그대로
  for (const summary of [deriveReading({ ...initialReadingState(), fruits }, new Date(NOW)), deriveReading(initialReadingState(), new Date(NOW), { fruits })]) {
    assert.equal(summary.xp, 0);
    assert.equal(summary.level, 1);
    assert.equal(summary.earnedBadges.length, 0);
    assert.equal(summary.events.some((e) => e.kind === "fruit"), false);
    assert.equal(Object.hasOwn(summary, "fruitXp"), false);
    assert.equal(Object.hasOwn(summary, "fruitCount"), false);
  }
});

import { READING_BADGES } from "../../lib/reading.js";
import { badgeHint } from "../../lib/readingJourney.js";
test("뱃지 툴팁 — 18종 모두 조건 숫자와 보상을 말함", () => {
  for (const b of READING_BADGES) {
    const lines = badgeHint(b);
    assert.ok(lines.length >= 2, b.id);
    assert.ok(lines[0].includes(String(b.threshold)), b.id);
    assert.equal(lines.at(-1), `받으면 +${b.expReward} EXP`);
  }
  assert.match(badgeHint(READING_BADGES.find((b) => b.id === "streak_2"))[0], /하루 5쪽 이상 읽은 날이 7일 연속/);
});

import { rankingEnabled } from "../../lib/reading.js";
test("리더보드(rankingEnabled) — 책 나눔이 켜져 있고 끄지 않았을 때만", () => {
  assert.equal(rankingEnabled({ readingEnabled: true }), true);
  assert.equal(rankingEnabled({ readingEnabled: true, rankingEnabled: false }), false);
  assert.equal(rankingEnabled({ readingEnabled: false }), false);
  assert.equal(rankingEnabled(null), false);
});

test("상단바 독서 TOP 3 — 레벨 → 경험치 → 그 경험치에 먼저 이른 학생, 0 EXP는 빼고 셋까지", async () => {
  const { topReaders, xpReachedOn } = await import("../../lib/readingJourney.js");
  assert.equal(xpReachedOn([{ date: "2026-10-01", xp: 10 }, { date: "2026-10-05", xp: 0 }, { date: "2026-10-03", xp: 5 }]), "2026-10-03");
  const rows = [
    { uid: "a", studentId: "1", level: 3, totalXp: 300, xpReachedOn: "2026-10-09" },
    { uid: "b", studentId: "2", level: 4, totalXp: 260, xpReachedOn: "2026-10-09" },
    { uid: "c", studentId: "3", level: 3, totalXp: 300, xpReachedOn: "2026-10-02" },
    { uid: "d", studentId: "4", level: 3, totalXp: 320, xpReachedOn: "2026-10-10" },
    { uid: "e", studentId: "5", level: 1, totalXp: 0 },
  ];
  assert.deepEqual(topReaders(rows).map((r) => r.uid), ["b", "d", "c"]);
  assert.deepEqual(topReaders(rows, 5).map((r) => r.uid), ["b", "d", "c", "a"]);
  assert.deepEqual(topReaders([{ uid: "z", totalXp: 0 }]), []);
});

test("독서 TOP 3의 하루 — 서울 시각 날마다 07:00에 바뀜", async () => {
  const { readingTopDay, nextReadingTopRefresh } = await import("../../lib/reading.js");
  const kst = (s) => new Date(`${s}+09:00`);
  // 07:00 전은 아직 어제의 하루 — 월요일(2026-11-09)이든 주말이든 같음
  assert.equal(readingTopDay(kst("2026-11-09T06:59:59")), "2026-11-08");
  assert.equal(readingTopDay(kst("2026-11-09T07:00:00")), "2026-11-09");
  assert.equal(readingTopDay(kst("2026-11-09T23:59:59")), "2026-11-09");
  assert.equal(readingTopDay(kst("2026-11-10T00:00:00")), "2026-11-09");
  assert.equal(readingTopDay(kst("2026-11-10T07:00:00")), "2026-11-10");
  assert.equal(readingTopDay(kst("2026-11-15T12:00:00")), "2026-11-15"); // 일요일에도 바뀜
  // 다음에 바뀌는 때 — 다음 07:00(서울). 바로 그 순간이면 그 다음 날.
  assert.equal(nextReadingTopRefresh(kst("2026-11-09T06:59:59")), kst("2026-11-09T07:00:00").getTime());
  assert.equal(nextReadingTopRefresh(kst("2026-11-09T07:00:00")), kst("2026-11-10T07:00:00").getTime());
  assert.equal(nextReadingTopRefresh(kst("2026-11-12T20:00:00")), kst("2026-11-13T07:00:00").getTime());
});

test("독서 TOP 3는 그날 전날(어제)까지의 기록으로 — 오늘과 그 뒤의 몫은 덜어 냄", async () => {
  const { readingTopAsOf } = await import("../../lib/readingJourney.js");
  const snap = {
    totalXp: 300,
    events: [
      { date: "2026-11-01", xp: 100 }, // 한참 전 — 셈에 듦
      { date: "2026-11-08", xp: 150 }, // 오늘의 TOP 3가 정해지기 전날(어제) — 셈에 듦
      { date: "2026-11-09", xp: 30 },  // 오늘 — 내일의 TOP 3에
      { date: "2026-11-11", xp: 20 },
    ],
  };
  assert.deepEqual(readingTopAsOf(snap, "2026-11-09"), { totalXp: 250, level: 3, xpReachedOn: "2026-11-08" });
  // 한 주 전의 TOP 3 자리에서 보면
  assert.deepEqual(readingTopAsOf(snap, "2026-11-02"), { totalXp: 100, level: 2, xpReachedOn: "2026-11-01" });
  // 누적 칸이 없는 옛 집계는 그 반 기록의 합으로
  assert.deepEqual(readingTopAsOf({ events: snap.events }, "2026-11-09"), { totalXp: 250, level: 3, xpReachedOn: "2026-11-08" });
  // 오늘 처음 읽은 학생은 0 — 오늘의 TOP 3에서 빠지고 내일 섬
  assert.deepEqual(readingTopAsOf({ totalXp: 40, events: [{ date: "2026-11-10", xp: 40 }] }, "2026-11-09"), { totalXp: 0, level: 1, xpReachedOn: null });
  assert.deepEqual(readingTopAsOf(undefined, "2026-11-09"), { totalXp: 0, level: 1, xpReachedOn: null });
});

test("순위 — 한 번 받은 네 기간의 경험치로 기간 단추마다 그 자리에서 다시 세움(다시 묻지 않음)", () => {
  assert.deepEqual(RANKING_PERIODS, ["daily", "weekly", "monthly", "all-time"]);
  // 서버와 화면이 같은 셈 하나를 씀
  assert.equal(serverSort, sortReadingRankings);
  const rows = [
    { uid: "a", studentId: "10102", xp: 5, rank: 2, xpBy: { daily: 0, weekly: 5, monthly: 40, "all-time": 90 } },
    { uid: "b", studentId: "10101", xp: 5, rank: 2, xpBy: { daily: 3, weekly: 5, monthly: 10, "all-time": 200 } },
    { uid: "c", studentId: "10103", xp: 9, rank: 1, xpBy: { daily: 3, weekly: 9, monthly: 40, "all-time": 50 } },
  ];
  const view = (period) => rankingsForPeriod(rows, period).map((r) => [r.uid, r.xp, r.rank]);
  // 같은 경험치는 공동 순위, 그다음 학번(숫자로) 차례
  assert.deepEqual(view("daily"), [["b", 3, 1], ["c", 3, 1], ["a", 0, 3]]);
  assert.deepEqual(view("weekly"), [["c", 9, 1], ["b", 5, 2], ["a", 5, 2]]);
  assert.deepEqual(view("monthly"), [["a", 40, 1], ["c", 40, 1], ["b", 10, 3]]);
  assert.deepEqual(view("all-time"), [["b", 200, 1], ["a", 90, 2], ["c", 50, 3]]);
  // 받아 둔 줄은 그대로(단추를 오가도 처음 값으로 다시 셈)
  assert.deepEqual(rows.map((r) => [r.xp, r.rank]), [[5, 2], [5, 2], [9, 1]]);
  // 다른 칸(이름 · 캐릭터 · 쪽수)은 그대로 따라감
  const withInfo = rankingsForPeriod([{ uid: "z", studentId: "1", name: "홍길동", totalPages: 30, xpBy: { weekly: 4 } }], "weekly");
  assert.deepEqual(withInfo, [{ uid: "z", studentId: "1", name: "홍길동", totalPages: 30, xpBy: { weekly: 4 }, xp: 4, rank: 1 }]);
  // 기간 칸이 비었거나 이상하면 0
  assert.equal(rankingsForPeriod([{ uid: "q", xpBy: { weekly: -3 } }], "weekly")[0].xp, 0);
  assert.equal(rankingsForPeriod([{ uid: "q", xpBy: {} }], "monthly")[0].xp, 0);
  // xpBy가 없는 줄(옛 서버)은 받아 온 xp 그대로 · uid가 없어도 멈추지 않음
  assert.deepEqual(rankingsForPeriod([{ uid: "x", xp: 7 }, { uid: "y", xp: 9 }], "monthly").map((r) => [r.uid, r.rank]), [["y", 1], ["x", 2]]);
  assert.deepEqual(rankingsForPeriod([{ xp: 1 }, { xp: 1 }], "daily").map((r) => r.rank), [1, 1]);
  assert.deepEqual(rankingsForPeriod(undefined, "weekly"), []);
});

test("순위에 서는 학생 — 교사 · 관리자와 사용 중지된 학생은 빼고, 역할이 비어 있으면 학생", () => {
  assert.equal(isRankedStudent({ role: "student" }), true);
  assert.equal(isRankedStudent({}), true); // 옛 계정 — 역할 칸이 없으면 학생
  assert.equal(isRankedStudent({ role: "student", suspended: false }), true);
  assert.equal(isRankedStudent({ role: "student", suspended: true }), false);
  assert.equal(isRankedStudent({ suspended: true }), false);
  assert.equal(isRankedStudent({ role: "teacher" }), false);
  assert.equal(isRankedStudent({ role: "admin" }), false);
  // 사용 중지는 참일 때만 — 이상한 값은 빼지 않음(규칙 · 서버 API의 판정과 같음)
  assert.equal(isRankedStudent({ role: "student", suspended: "true" }), true);
  assert.equal(isRankedStudent(null), false);
  assert.equal(isRankedStudent(undefined), false);
});

// ── 반 순위 — 10분에 한 번 셈해 저장하고 여럿이 그대로 씀 · 학생 · 교사 모두 반 전체(선생님 결정) ──
// 학생 25명 반: 이번 주 경험치는 학번 차례로 250, 240, … 10 / 오늘은 셋만 / 누적은 9~12번째가 같은 점수(600)
function classRows() {
  return Array.from({ length: 25 }, (_, i) => ({
    uid: `s${String(i + 1).padStart(2, "0")}`, studentId: `301${String(i + 1).padStart(2, "0")}`, name: `학생${i + 1}`,
    totalPages: i, character: null,
    xpBy: { daily: i < 3 ? 30 - i : 0, weekly: (25 - i) * 10, monthly: (25 - i) * 20, "all-time": i >= 8 && i <= 11 ? 600 : (25 - i) * 40 },
  }));
}

test("반 순위 응답 — 학생 · 교사 모두 반 전체, 물어 온 기간으로 세우고 네 기간 경험치를 함께", () => {
  const res = rankingResponse(classRows(), { period: "weekly", computedAt: "2026-11-11T09:30:00.000Z" });
  assert.deepEqual([res.period, res.computedAt, res.refreshMs], ["weekly", "2026-11-11T09:30:00.000Z", RANKING_REFRESH_MS]);
  // 반 전체 25명 — 10위 밖 학생도 함께(한때 학생에게는 상위 10명과 본인만 보냄)
  assert.deepEqual(res.rankings.map((r) => [r.uid, r.rank, r.xp]),
    Array.from({ length: 25 }, (_, i) => [`s${String(i + 1).padStart(2, "0")}`, i + 1, (25 - i) * 10]));
  assert.ok(JSON.stringify(res).includes("학생25"));
  // 줄마다 다른 칸과 네 기간 경험치(xpBy)가 그대로 — 화면은 기간 단추를 누를 때 이것으로 다시 셈(다시 묻지 않음)
  const s20 = res.rankings.find((r) => r.uid === "s20");
  assert.deepEqual([s20.name, s20.totalPages, s20.xpBy.daily, s20.xpBy["all-time"]], ["학생20", 19, 0, 240]);
  // 오늘 — 경험치 0도 공동 순위로(셋 다음은 모두 4위)
  const daily = rankingsForPeriod(res.rankings, "daily");
  assert.equal(daily.length, 25);
  assert.deepEqual(daily.slice(2, 5).map((r) => [r.uid, r.rank, r.xp]), [["s03", 3, 28], ["s04", 4, 0], ["s05", 4, 0]]);
  // 누적 — 같은 점수(600)인 넷은 공동 9위, 그다음은 13위
  const allTime = rankingsForPeriod(res.rankings, "all-time");
  assert.deepEqual(allTime.slice(7, 13).map((r) => [r.uid, r.rank]), [["s08", 8], ["s09", 9], ["s10", 9], ["s11", 9], ["s12", 9], ["s13", 13]]);
  // 응답이 기간마다 따로 고른 줄(옛 people · periods · 상위 10명)을 담지 않음
  assert.deepEqual(Object.keys(res).sort(), ["computedAt", "period", "rankings", "refreshMs"]);
  // 학생이 없으면 빈 줄 · 기간을 안 주면 이번 주
  assert.deepEqual([rankingResponse([]).rankings, rankingResponse([]).period], [[], "weekly"]);
});

test("저장한 반 순위 — 10분 안이고 서울 날짜가 같을 때만 그대로 씀", () => {
  // 리더보드가 다시 묻는 주기와 같은 10분
  assert.equal(RANKING_REFRESH_MS, 600000);
  assert.equal(RANKING_REFRESH_MS, RANKING_POLL_MS);
  const at = Date.parse("2026-11-11T09:30:00Z"); // 서울 18:30
  assert.equal(rankingCacheFresh(at, at + 9 * 60000 + 59000), true);
  assert.equal(rankingCacheFresh(at, at + 10 * 60000), false);
  // 서울 자정을 넘기면 '오늘' 순위가 어제 것으로 남지 않게 다시 셈(23:58에 셈 → 00:02)
  assert.equal(rankingCacheFresh(Date.parse("2026-11-11T14:58:00Z"), Date.parse("2026-11-11T15:02:00Z")), false);
  // 서버끼리 시계가 조금 달라 살짝 미래로 보여도 그대로 · 크게 어긋나면 다시 셈
  assert.equal(rankingCacheFresh(at + 30000, at), true);
  assert.equal(rankingCacheFresh(at + 5 * 60000, at), false);
  // 시험용 — 0이면 늘 다시 셈
  assert.equal(rankingCacheFresh(at, at, 0), false);
  assert.equal(rankingCacheFresh(NaN, at), false);
  assert.equal(rankingCacheFresh(undefined, at), false);
});

test("저장한 반 순위의 기준 시각 — 서울 시각으로", () => {
  assert.equal(rankingAsOf("2026-11-11T09:30:00.000Z"), "오후 6:30");
  assert.equal(rankingAsOf(Date.parse("2026-11-11T00:05:00Z")), "오전 9:05");
  assert.equal(rankingAsOf(null), "");
  assert.equal(rankingAsOf("아님"), "");
});
