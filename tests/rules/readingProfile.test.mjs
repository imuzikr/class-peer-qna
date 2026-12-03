// =============================================================
// 책 나눔(독서 기록 · 성장) — 화면이 직접 건드릴 수 없는 것들
//
// 책 나눔의 자료는 서버(Vercel의 /api/reading/* — Admin SDK)만 읽고 씁니다.
// 여기서는 '화면을 거치지 않고 직접 써도 안 된다'를 봅니다.
//  · 가입할 때 프로필에 독서 펫 · 독서 레벨을 끼워 넣기
//  · 학생 · 교사가 프로필의 독서 펫 · 독서 레벨 · 캐릭터를 고치기
//  · 개인 서재(users/{uid}/reading) · 반 집계(readingMembers · readingRank · readingTop) 읽고 쓰기
//  · 반 설정(책 나눔 스위치)은 담당 교사만
// =============================================================
import { describe, it, before, after, beforeEach } from "node:test";
import { assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { makeEnv, seed, asStudent, asTeacher } from "./helpers.mjs";

const asSchool = (env, uid) =>
  env.authenticatedContext(uid, { email: `${uid}@hansung.hs.kr`, email_verified: true });

// 가입 시 실제로 쓰는 프로필 모양(lib/auth.js ensureUserProfile와 같은 필드)
const profile = (extra) => ({
  role: "student",
  displayName: "다급한 달팽이",
  emoji: "🐌",
  realName: "새학생",
  studentId: null,
  requestedRole: null,
  homeClassId: "",
  regCode: "SCHOOLCODE",
  ...extra,
});

describe("책 나눔 — 서버만 쓰는 자리", () => {
  let env;

  before(async () => {
    env = await makeEnv("demo-rules-reading");
  });
  after(async () => {
    await env.cleanup();
  });

  beforeEach(async () => {
    await env.clearFirestore();
    await seed(env, async (db) => {
      await setDoc(doc(db, "registrationCodes", "SCHOOLCODE"), { active: true });
      await setDoc(doc(db, "classes", "c1"), { name: "1반", createdBy: "teacherA", archived: false });
      await setDoc(doc(db, "classes", "c2"), { name: "2반", createdBy: "teacherB", archived: false });
      await setDoc(doc(db, "users", "stu1"), {
        role: "student", displayName: "느긋한 고래", emoji: "🐳", realName: "김학생", studentId: "30101", classIds: ["c1"],
        readingPet: { species: "egg", stage: 1 }, readingLevel: 3, readingCharacter: { number: 1, style: "zodiac" },
      });
      await setDoc(doc(db, "memberships", "stu1_c1"), { uid: "stu1", classId: "c1" });
      await setDoc(doc(db, "users", "stu1", "reading", "main"), { books: {} });
      await setDoc(doc(db, "classes", "c1", "readingMembers", "stu1"), { xp: 120 });
      await setDoc(doc(db, "classes", "c1", "readingRank", "current"), { members: [] });
      await setDoc(doc(db, "classes", "c1", "readingTop", "current"), { top: [] });
    });
  });

  describe("가입할 때", () => {
    it("보통 프로필은 지금까지처럼 가입된다", async () => {
      const db = asSchool(env, "new1").firestore();
      await assertSucceeds(setDoc(doc(db, "users", "new1"), profile()));
    });
    it("독서 펫을 끼워 넣으면 막힌다", async () => {
      const db = asSchool(env, "new1").firestore();
      await assertFails(setDoc(doc(db, "users", "new1"), profile({ readingPet: { species: "dragon", stage: 10 } })));
    });
    it("독서 레벨을 끼워 넣으면 막힌다", async () => {
      const db = asSchool(env, "new1").firestore();
      await assertFails(setDoc(doc(db, "users", "new1"), profile({ readingLevel: 10 })));
    });
  });

  describe("프로필 고치기", () => {
    it("학생이 제 독서 펫 · 레벨 · 캐릭터를 고칠 수 없다", async () => {
      const db = asStudent(env, "stu1").firestore();
      await assertFails(updateDoc(doc(db, "users", "stu1"), { readingPet: { species: "dragon", stage: 10 } }));
      await assertFails(updateDoc(doc(db, "users", "stu1"), { readingLevel: 10 }));
      await assertFails(updateDoc(doc(db, "users", "stu1"), { readingCharacter: { number: 30, style: "fantasy" } }));
    });
    it("교사도 학생의 독서 펫 · 레벨을 고칠 수 없다", async () => {
      const db = asTeacher(env, "teacherA").firestore();
      await assertFails(updateDoc(doc(db, "users", "stu1"), { readingPet: { species: "dragon", stage: 10 } }));
      await assertFails(updateDoc(doc(db, "users", "stu1"), { readingLevel: 10 }));
    });
  });

  describe("개인 서재 · 반 집계", () => {
    it("학생이 제 서재 정본을 직접 읽거나 쓸 수 없다", async () => {
      const db = asStudent(env, "stu1").firestore();
      await assertFails(getDoc(doc(db, "users", "stu1", "reading", "main")));
      await assertFails(setDoc(doc(db, "users", "stu1", "reading", "main"), { books: {}, xp: 99999 }));
      await assertFails(setDoc(doc(db, "users", "stu1", "reading", "pet"), { species: "dragon" }));
    });
    it("교사도 학생의 서재 정본을 직접 읽을 수 없다", async () => {
      const db = asTeacher(env, "teacherA").firestore();
      await assertFails(getDoc(doc(db, "users", "stu1", "reading", "main")));
    });
    it("반 집계 · 순위 · TOP 3를 화면이 직접 읽거나 쓸 수 없다", async () => {
      const student = asStudent(env, "stu1").firestore();
      const teacher = asTeacher(env, "teacherA").firestore();
      for (const db of [student, teacher]) {
        await assertFails(getDoc(doc(db, "classes", "c1", "readingMembers", "stu1")));
        await assertFails(getDoc(doc(db, "classes", "c1", "readingRank", "current")));
        await assertFails(getDoc(doc(db, "classes", "c1", "readingTop", "current")));
        await assertFails(setDoc(doc(db, "classes", "c1", "readingMembers", "stu1"), { xp: 99999 }));
      }
    });
  });

  describe("반 설정(책 나눔 스위치)", () => {
    it("담당 교사는 제 반의 스위치를 켠다", async () => {
      const db = asTeacher(env, "teacherA").firestore();
      await assertSucceeds(updateDoc(doc(db, "classes", "c1"), { readingEnabled: true }));
    });
    it("다른 반 교사 · 학생은 스위치를 못 바꾼다", async () => {
      await assertFails(updateDoc(doc(asTeacher(env, "teacherA").firestore(), "classes", "c2"), { readingEnabled: true }));
      await assertFails(updateDoc(doc(asStudent(env, "stu1").firestore(), "classes", "c1"), { readingEnabled: true }));
    });
  });
});
