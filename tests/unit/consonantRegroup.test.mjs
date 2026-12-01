import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanRegroupGroups, planConsonantRegroup, regroupBlockedText, regroupDoneText, regroupSetName,
} from "../../lib/consonantRegroup.js";

const roster = [
  { uid: "a", name: "가람", studentId: "30101" },
  { uid: "b", name: "나래", studentId: "30102" },
  { uid: "c", name: "다온", studentId: "30103" },
  { uid: "d", name: "라온", studentId: "30104" },
];
const word = (id, boardId, authorId, authorName = "") => ({ id, boardId, authorId, authorName });
const groupBoards = [{ id: "group_1" }, { id: "group_2" }];
const groupWords = [
  word("w1", "group_1", "a"), word("w2", "group_1", "b"), word("w3", "group_1", "a"),
  word("w4", "group_2", "c"), word("w5", "group_2", "d"),
];

test("모둠 → 개별: 학생마다 판이 서고 낱말이 넣은 학생의 판으로 간다", () => {
  const plan = planConsonantRegroup({ to: "solo", boards: groupBoards, words: groupWords, roster, setName: "책 개별 활동" });
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.boards.map((b) => b.id), ["solo_a", "solo_b", "solo_c", "solo_d"]);
  assert.deepEqual(plan.boards.map((b) => b.fields.groupIndex), [1, 2, 3, 4]);
  assert.deepEqual(plan.boards[0].fields.memberUids, ["a"]);
  assert.equal(plan.boards[0].fields.groupName, "가람");
  assert.equal(plan.boards[0].fields.retired, false);
  assert.deepEqual(plan.moves, [
    { id: "w1", from: "group_1", to: "solo_a" }, { id: "w2", from: "group_1", to: "solo_b" },
    { id: "w3", from: "group_1", to: "solo_a" }, { id: "w4", from: "group_2", to: "solo_c" },
    { id: "w5", from: "group_2", to: "solo_d" },
  ]);
  assert.deepEqual(plan.retire, ["group_1", "group_2"]);
  assert.equal(plan.stats.boards, 4);
  assert.equal(plan.stats.words, 5);
});

test("낱말이 없는 학생에게도 판이 선다 · 학번순", () => {
  const plan = planConsonantRegroup({ to: "solo", boards: groupBoards, words: [], roster: [...roster].reverse(), setName: "" });
  assert.deepEqual(plan.boards.map((b) => b.id), ["solo_a", "solo_b", "solo_c", "solo_d"]);
  assert.deepEqual(plan.moves, []);
});

test("모둠 → 개별: 반을 떠난 학생의 낱말은 그 학생 이름의 판에 남긴다", () => {
  const words = [...groupWords, word("w9", "group_2", "gone", "떠난이")];
  const plan = planConsonantRegroup({ to: "solo", boards: groupBoards, words, roster, setName: "" });
  const left = plan.boards.find((b) => b.id === "solo_gone");
  assert.equal(left.fields.groupName, "떠난이");
  assert.equal(left.fields.retired, false);
  assert.equal(left.fields.groupIndex, 5);
  assert.deepEqual(plan.moves.at(-1), { id: "w9", from: "group_2", to: "solo_gone" });
  assert.equal(plan.stats.left, 1);
  assert.equal(plan.stats.leftWords, 1);
});

const soloBoards = [{ id: "solo_a" }, { id: "solo_b" }, { id: "solo_c" }, { id: "solo_d" }];
const soloWords = [word("w1", "solo_a", "a"), word("w2", "solo_b", "b"), word("w4", "solo_c", "c"), word("w5", "solo_d", "d")];
const two = cleanRegroupGroups([{ index: 1, name: "새싹", memberUids: ["a", "b"] }, { index: 2, name: "", memberUids: ["c", "d"] }]);

test("개별 → 모둠: 모둠원의 낱말이 그 모둠 판에 모인다", () => {
  const plan = planConsonantRegroup({ to: "group", boards: soloBoards, words: soloWords, roster, groups: two, setName: "책 활동 모둠" });
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.boards.map((b) => b.id), ["group_1", "group_2"]);
  assert.equal(plan.boards[1].fields.groupName, "2모둠");
  assert.deepEqual(plan.boards[0].fields.memberUids, ["a", "b"]);
  assert.deepEqual(plan.boards[0].fields.members.map((m) => m.name), ["가람", "나래"]);
  assert.deepEqual(plan.moves.map((m) => m.to), ["group_1", "group_1", "group_2", "group_2"]);
  assert.deepEqual(plan.retire, ["solo_a", "solo_b", "solo_c", "solo_d"]);
});

test("개별 → 모둠: 낱말을 넣었는데 모둠이 없는 학생이 있으면 막는다(낱말이 없으면 통과)", () => {
  const partial = cleanRegroupGroups([{ index: 1, name: "새싹", memberUids: ["a", "b"] }, { index: 2, name: "", memberUids: ["c"] }]);
  const blocked = planConsonantRegroup({ to: "group", boards: soloBoards, words: soloWords, roster, groups: partial, setName: "" });
  assert.equal(blocked.ok, false);
  assert.deepEqual(blocked.unplaced, [{ uid: "d", name: "라온", studentId: "30104", words: 1 }]);
  assert.match(regroupBlockedText(blocked.unplaced), /30104 라온/);
  const fine = planConsonantRegroup({ to: "group", boards: soloBoards, words: soloWords.filter((w) => w.authorId !== "d"), roster, groups: partial, setName: "" });
  assert.equal(fine.ok, true);
});

test("개별 → 모둠: 반을 떠난 학생의 낱말은 물린 판에 보관한다", () => {
  const boards = [...soloBoards, { id: "group_5" }];
  const words = [...soloWords, word("w9", "group_5", "gone", "떠난이")];
  const plan = planConsonantRegroup({ to: "group", boards, words, roster, groups: two, setName: "" });
  const parked = plan.boards.find((b) => b.parked);
  assert.equal(parked.id, "solo_gone");
  assert.equal(parked.fields.retired, true);
  assert.deepEqual(parked.fields.memberUids, []);
  assert.deepEqual(plan.moves.at(-1), { id: "w9", from: "group_5", to: "solo_gone" });
  assert.ok(plan.retire.includes("group_5"));
  assert.equal(plan.stats.boards, 2);
  assert.match(regroupDoneText("group", plan.stats), /따로 보관/);
});

test("판 id가 겹쳐도(처음부터 개별로 만든 활동의 group_N) 낱말이 넣은 사람을 따라간다", () => {
  // 처음부터 개별 활동이면 학생 판이 group_1 … group_4입니다
  const boards = [{ id: "group_1" }, { id: "group_2" }, { id: "group_3" }, { id: "group_4" }];
  const words = [word("w1", "group_1", "a"), word("w2", "group_2", "b"), word("w3", "group_3", "c"), word("w4", "group_4", "d")];
  const plan = planConsonantRegroup({ to: "group", boards, words, roster, groups: two, setName: "" });
  assert.deepEqual(plan.moves, [
    { id: "w2", from: "group_2", to: "group_1" },
    { id: "w3", from: "group_3", to: "group_2" },
    { id: "w4", from: "group_4", to: "group_2" },
  ]);
  assert.equal(plan.stats.stay, 1);
  assert.deepEqual(plan.retire, ["group_3", "group_4"]);
});

test("되풀이해도 같은 곳 — 이미 옮겨진 낱말은 다시 옮기지 않는다", () => {
  const first = planConsonantRegroup({ to: "solo", boards: groupBoards, words: groupWords, roster, setName: "" });
  // 절반만 옮겨진 채 멈춘 상태: w1 · w2는 새 판에도 있고 옛 판에도 남아 있음
  const boards = [...groupBoards, ...first.boards.map((b) => ({ id: b.id, retired: true }))];
  const words = [...groupWords, word("w1", "solo_a", "a"), word("w2", "solo_b", "b")];
  const again = planConsonantRegroup({ to: "solo", boards, words, roster, setName: "" });
  assert.deepEqual(again.moves.map((m) => `${m.id}:${m.from}>${m.to}`), [
    "w1:group_1>solo_a", "w2:group_1>solo_b", "w3:group_1>solo_a", "w4:group_2>solo_c", "w5:group_2>solo_d",
  ]);
  assert.equal(again.stats.stay, 2);
  // 다 옮겨진 뒤에는 옮길 것이 없음
  const done = planConsonantRegroup({ to: "solo", boards, words: words.filter((w) => w.boardId.startsWith("solo_")).concat(
    [word("w3", "solo_a", "a"), word("w4", "solo_c", "c"), word("w5", "solo_d", "d")]), roster, setName: "" });
  assert.deepEqual(done.moves, []);
});

test("넣은 사람을 알 수 없는 낱말은 제자리에 둔다", () => {
  const plan = planConsonantRegroup({ to: "solo", boards: groupBoards, words: [word("w0", "group_1", null)], roster, setName: "" });
  assert.deepEqual(plan.moves, []);
  assert.equal(plan.stats.orphan, 1);
});

test("cleanRegroupGroups — 모양이 틀리면 null · 같은 학생은 앞 모둠만", () => {
  assert.equal(cleanRegroupGroups(null), null);
  assert.equal(cleanRegroupGroups([]), null);
  assert.equal(cleanRegroupGroups([{ index: 0, memberUids: [] }]), null);
  assert.equal(cleanRegroupGroups([{ index: 1, memberUids: ["a"] }, { index: 1, memberUids: ["b"] }]), null);
  assert.equal(cleanRegroupGroups([{ index: 1, memberUids: ["bad uid!"] }]), null);
  assert.equal(cleanRegroupGroups([{ index: 1, memberUids: "a" }]), null);
  assert.deepEqual(cleanRegroupGroups([{ index: 2, name: " 둘 ", memberUids: ["a", "b"] }, { index: 1, memberUids: ["a", "c"] }]), [
    { index: 1, name: "1모둠", memberUids: ["c"] }, { index: 2, name: "둘", memberUids: ["a", "b"] },
  ]);
});

test("모둠에 적힌 학생이 지금 반에 없으면 그 모둠에서 뺀다", () => {
  const groups = cleanRegroupGroups([{ index: 1, memberUids: ["a", "ghost"] }, { index: 2, memberUids: ["b", "c", "d"] }]);
  const plan = planConsonantRegroup({ to: "group", boards: soloBoards, words: soloWords, roster, groups, setName: "" });
  assert.deepEqual(plan.boards[0].fields.memberUids, ["a"]);
});

test("판 묶음 이름과 끝난 뒤의 한 줄", () => {
  assert.equal(regroupSetName({ topic: "소년이 온다", title: "닿소리" }, "solo"), "소년이 온다 개별 활동");
  assert.equal(regroupSetName({ title: "닿소리" }, "group"), "닿소리 활동 모둠");
  assert.equal(regroupDoneText("solo", { boards: 4, words: 5 }), "개별 활동으로 바꿨어요. 학생 판 4개 · 낱말 5개.");
  assert.throws(() => planConsonantRegroup({ to: "other" }));
});
