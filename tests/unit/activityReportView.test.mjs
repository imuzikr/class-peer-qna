// 활동 보고서 — 학생을 바꿔도 보던 활동을 이어 보기(lib/activityReportView.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { forgetReportViews, pickReportView, recalledReportView, rememberReportView } from "../../lib/activityReportView.js";

const A = { id: "a1", label: "닿소리 채우기" };
const B = { id: "b1", label: "RAFT 글쓰기" };
const BINGO = { id: "bingo1", label: "낱말 빙고", title: "먼저 온 미래" };

test("고른 것이 없으면 첫 활동", () => {
  assert.deepEqual(pickReportView(null, [A, B, BINGO]), { showAll: false, current: A, missed: null });
  assert.deepEqual(pickReportView(null, []), { showAll: false, current: null, missed: null });
});

test("고른 활동에 새 학생도 참여했으면 그 활동", () => {
  const picked = pickReportView("bingo1", [A, BINGO]);
  assert.equal(picked.current, BINGO);
  assert.equal(picked.missed, null);
  assert.equal(picked.showAll, false);
});

test("새 학생이 그 활동에 참여하지 않았으면 첫 활동 + 무엇을 못 보여 줬는지", () => {
  const picked = pickReportView("bingo1", [A, B], [BINGO]);
  assert.equal(picked.current, A);
  assert.equal(picked.missed, BINGO);
});

test("이 반에 없는 활동 id(다른 반에서 고른 것 · 지워진 활동)는 조용히 첫 활동", () => {
  assert.deepEqual(pickReportView("gone", [A, B], [BINGO]), { showAll: false, current: A, missed: null });
});

test("모아 보기도 이어집니다", () => {
  assert.deepEqual(pickReportView("all", [A, B]), { showAll: true, current: null, missed: null });
});

test("기억은 반마다 따로 · 지우면 잊음 · 반이 없으면 기억하지 않음", () => {
  forgetReportViews();
  assert.equal(recalledReportView("c1"), null);
  rememberReportView("c1", "bingo1");
  rememberReportView("c2", "all");
  assert.equal(recalledReportView("c1"), "bingo1");
  assert.equal(recalledReportView("c2"), "all");
  rememberReportView("c1", null); // '하나씩 보기'로 돌아감
  assert.equal(recalledReportView("c1"), null);
  rememberReportView("", "x");
  rememberReportView(undefined, "x");
  assert.equal(recalledReportView(""), null);
  assert.equal(recalledReportView(undefined), null);
  forgetReportViews();
});

test("참여하지 않은 학생을 지나도 기억은 남아 다음 학생에서 다시 열림", () => {
  forgetReportViews();
  rememberReportView("c1", "bingo1");
  // 둘째 학생: 빙고에 참여하지 않음 — 화면은 첫 활동이지만 기억은 그대로
  assert.equal(pickReportView(recalledReportView("c1"), [A], [BINGO]).current, A);
  // 셋째 학생: 다시 빙고
  assert.equal(pickReportView(recalledReportView("c1"), [A, BINGO]).current, BINGO);
  forgetReportViews();
});
