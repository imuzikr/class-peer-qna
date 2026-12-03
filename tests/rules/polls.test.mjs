// =============================================================
// 투표(걷었습니다) — classes/{cId}/polls/{pId} (+ votes/{uid})
// -------------------------------------------------------------
// 투표는 앱에서 걷었습니다(선생님 요청 · 2026년 12월 — 동그라미의 그 자리에 글냥 지갑). 옛 투표 · 표는 지우지 않고,
// 규칙은 담당 교사 · 관리자의 읽기 · 지우기만 남깁니다. 만들기 · 고치기 · 학생의 읽기와 표는 닫혀 있어야 합니다.
// =============================================================
import { describe, it, before, after, beforeEach } from "node:test";
import { assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, serverTimestamp } from "firebase/firestore";
import { makeEnv, asStudent, asTeacher, seed } from "./helpers.mjs";

const C = "cA";
const OPTS = [{ key: "o1", text: "사과" }, { key: "o2", text: "배" }];
const poll = (extra = {}) => ({
  classId: C, kind: "single", title: "좋아하는 과일은?", options: OPTS, byUid: "teacherA",
  open: true, shared: false, results: {}, voters: 0, createdAt: serverTimestamp(),
  closedAt: null, sharedAt: null, ...extra,
});
const pRef = (db, id = "p1") => doc(db, "classes", C, "polls", id);
const vRef = (db, uid, id = "p1") => doc(db, "classes", C, "polls", id, "votes", uid);

describe("투표(걷음) — 정리 길만", () => {
  let env;
  before(async () => { env = await makeEnv("demo-rules-polls"); });
  after(async () => { await env.cleanup(); });
  beforeEach(async () => {
    await env.clearFirestore();
    await seed(env, async (db) => {
      await setDoc(doc(db, "classes", C), { createdBy: "teacherA", archived: false });
      await setDoc(doc(db, "memberships", `stu1_${C}`), { uid: "stu1", classId: C });
      await setDoc(pRef(db), { ...poll(), createdAt: new Date() });
      await setDoc(vRef(db, "stu1"), { classId: C, pollId: "p1", uid: "stu1", picks: ["o1"], at: new Date() });
    });
  });

  it("담당 교사는 옛 투표 · 표를 읽고 지울 수 있음(반 정리)", async () => {
    const t = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(getDoc(pRef(t)));
    await assertSucceeds(getDocs(collection(t, "classes", C, "polls", "p1", "votes")));
    await assertSucceeds(deleteDoc(vRef(t, "stu1")));
    await assertSucceeds(deleteDoc(pRef(t)));
  });

  it("새 투표를 만들거나 고칠 수 없음 — 담당 교사도", async () => {
    const t = asTeacher(env, "teacherA").firestore();
    await assertFails(setDoc(pRef(t, "p2"), poll()));
    await assertFails(updateDoc(pRef(t), { open: false, closedAt: serverTimestamp() }));
  });

  it("학생은 투표를 읽지도, 표를 적지도 못함", async () => {
    const s = asStudent(env, "stu1").firestore();
    await assertFails(getDoc(pRef(s)));
    await assertFails(getDoc(vRef(s, "stu1")));
    await assertFails(setDoc(vRef(s, "stu1"), { classId: C, pollId: "p1", uid: "stu1", picks: ["o2"], at: serverTimestamp() }));
  });

  it("다른 반 교사는 못 읽고 못 지움", async () => {
    const o = asTeacher(env, "teacherB").firestore();
    await assertFails(getDoc(pRef(o)));
    await assertFails(deleteDoc(pRef(o)));
  });
});
