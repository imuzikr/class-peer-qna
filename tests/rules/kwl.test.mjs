// =============================================================
// KWL 기록 — kwl/{kwlId}
// -------------------------------------------------------------
// 공부방 하루 KWLS(kwl/{uid}_{classId}_{date})는 걷었습니다(선생님 요청 ·
// 2026년 12월). 이제 kwl에 새로 쓰고 고치는 것은 책방 'KWLS로 성찰하기'
// 활동 기록뿐입니다(saveKwlsActivityEntry — 문서 id
// `${uid}_${classId}_act_${activityId}` + activityId 칸). 옛 하루 기록은
// 읽기 · 지우기만 남습니다 — 반 완전 삭제 · 학생 탈퇴가 찾아 지웁니다.
// =============================================================
import { describe, it, before, after, beforeEach } from "node:test";
import { assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc } from "firebase/firestore";
import { makeEnv, asStudent, asTeacher, seed } from "./helpers.mjs";

const DAY = "2026-12-05";
const DAILY_ID = `stu1_cA_${DAY}`;
const ACT_ID = "stu1_cA_act_act1";

// saveKwlsActivityEntry가 처음 쓸 때의 모양
const activityEntry = (over = {}) => ({
  classId: "cA",
  userId: "stu1",
  answers: { know: "안다", want: "", learned: "", still: "" },
  activityId: "act1",
  activityTitle: "KWLS",
  topic: "",
  authorName: "학생A",
  authorEmoji: "🙂",
  K: "안다", W: "", L: "", S: "",
  date: DAY,
  createdAt: new Date(),
  ...over,
});

// 걷은 addKwl이 쓰던 하루 기록의 모양
const dailyEntry = (over = {}) => ({
  classId: "cA",
  userId: "stu1",
  date: DAY,
  answers: { know: "안다", want: "", learned: "", still: "" },
  K: "안다", W: "", L: "", S: "",
  authorName: "학생A",
  authorEmoji: "🙂",
  createdAt: new Date(),
  ...over,
});

describe("KWL 기록 규칙 — 책방 활동 기록만 새로 쓰기 · 고치기", () => {
  let env;

  before(async () => {
    env = await makeEnv("demo-rules-kwl");
  });
  after(async () => {
    await env.cleanup();
  });

  beforeEach(async () => {
    await env.clearFirestore();
    await seed(env, async (db) => {
      await setDoc(doc(db, "classes", "cA"), { createdBy: "teacherA", archived: false });
      await setDoc(doc(db, "memberships", "stu1_cA"), { uid: "stu1", classId: "cA" });
    });
  });

  it("공부방 하루 기록(uid_classId_date)은 새로 만들 수 없다", async () => {
    const db = asStudent(env, "stu1").firestore();
    await assertFails(setDoc(doc(db, "kwl", DAILY_ID), dailyEntry()));
    // activityId를 끼워 넣어도 문서 id가 활동 모양이 아니면 거부
    await assertFails(setDoc(doc(db, "kwl", DAILY_ID), dailyEntry({ activityId: "act1" })));
  });

  it("책방 활동 기록은 만들고, 같은 문서에 merge로 다시 저장할 수 있다", async () => {
    const db = asStudent(env, "stu1").firestore();
    await assertSucceeds(setDoc(doc(db, "kwl", ACT_ID), activityEntry()));
    // 다시 저장 — date · createdAt 없이 merge(saveKwlsActivityEntry의 두 번째 저장)
    const again = activityEntry({ answers: { know: "고쳤다", want: "", learned: "", still: "" }, K: "고쳤다" });
    delete again.date;
    delete again.createdAt;
    await assertSucceeds(setDoc(doc(db, "kwl", ACT_ID), again, { merge: true }));
  });

  it("활동 기록의 문서 id가 활동 · 반 · 사람과 맞지 않으면 거부한다", async () => {
    const db = asStudent(env, "stu1").firestore();
    await assertFails(setDoc(doc(db, "kwl", "stu1_cA_act_other"), activityEntry()));
    await assertFails(setDoc(doc(db, "kwl", ACT_ID), activityEntry({ activityId: "" })));
  });

  it("남의 명의 · 속하지 않은 반의 활동 기록은 만들 수 없다", async () => {
    const db = asStudent(env, "stu1").firestore();
    await assertFails(setDoc(doc(db, "kwl", "stu2_cA_act_act1"), activityEntry({ userId: "stu2" })));
    await assertFails(setDoc(doc(db, "kwl", "stu1_cB_act_act1"), activityEntry({ classId: "cB" })));
  });

  it("활동 기록의 날짜 · 활동은 고칠 수 없다", async () => {
    await seed(env, (db) => setDoc(doc(db, "kwl", ACT_ID), activityEntry()));
    const db = asStudent(env, "stu1").firestore();
    await assertFails(setDoc(doc(db, "kwl", ACT_ID), { date: "2026-12-06" }, { merge: true }));
    await assertFails(setDoc(doc(db, "kwl", ACT_ID), { activityId: "act2" }, { merge: true }));
  });

  it("옛 하루 기록은 고칠 수 없다", async () => {
    await seed(env, (db) => setDoc(doc(db, "kwl", DAILY_ID), dailyEntry()));
    const db = asStudent(env, "stu1").firestore();
    await assertFails(setDoc(doc(db, "kwl", DAILY_ID), { K: "고쳤다" }, { merge: true }));
    await assertFails(setDoc(doc(db, "kwl", DAILY_ID), { activityId: "act1" }, { merge: true }));
  });

  it("옛 하루 기록은 본인 · 담당 교사가 읽고, 지울 수 있다(반 완전 삭제 · 학생 탈퇴)", async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, "kwl", DAILY_ID), dailyEntry());
      await setDoc(doc(db, "kwl", `stu1_cA_2026-12-04`), dailyEntry({ date: "2026-12-04" }));
    });
    const stu = asStudent(env, "stu1").firestore();
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(getDoc(doc(stu, "kwl", DAILY_ID)));
    await assertSucceeds(getDoc(doc(teacher, "kwl", DAILY_ID)));
    await assertFails(getDoc(doc(asTeacher(env, "teacherB").firestore(), "kwl", DAILY_ID)));
    await assertSucceeds(deleteDoc(doc(teacher, "kwl", DAILY_ID)));
    await assertSucceeds(deleteDoc(doc(stu, "kwl", "stu1_cA_2026-12-04")));
  });

  it("책방 활동 기록은 담당 교사가 읽는다(KwlsBoard · 책 나눔 대시보드)", async () => {
    await seed(env, (db) => setDoc(doc(db, "kwl", ACT_ID), activityEntry()));
    await assertSucceeds(getDoc(doc(asTeacher(env, "teacherA").firestore(), "kwl", ACT_ID)));
    await assertFails(getDoc(doc(asStudent(env, "stu2").firestore(), "kwl", ACT_ID)));
  });
});
