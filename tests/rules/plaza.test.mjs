// =============================================================
// 책 광장 — 공유 사본과 댓글 (책 나눔 3단계 · docs/reading.md)
//   classes/{cId}/plazaShelves/{학생 uid} · plazaBooks/{학생uid_책id} · plazaComments/{id} · plazaCommentLog/{id}
// -------------------------------------------------------------
// 넷 다 서버(Vercel API · Admin SDK)만 씁니다. 규칙은 읽기만 엽니다.
//
// 여기서 지키려는 것:
//  · 같은 반 학생은 **그 반이 책 나눔과 책 광장을 켰을 때만** 읽는다(목록 · 책 한 권 · 댓글 질의)
//  · 광장을 끈 반 · 보관된 반의 학생, 다른 반 학생, 로그인 안 한 사람은 못 읽는다
//  · 담당 교사 · 관리자는 꺼 둔 동안에도 읽는다 — 남의 반 교사는 못 읽는다
//  · **아무도 앱에서 직접 쓰지 못한다** — 학생 본인도, 담당 교사도(글 · 댓글 · 댓글 수를 꾸며 넣지 못하게)
//  · 댓글 이력(고치기 전 글 · 지운 글)은 **담당 교사 · 관리자만** 읽는다
//  · 반 문서의 교실 신호(출석 확인 · 모두 이동)는 담당 교사만 적고, 반 학생은 읽는다
// =============================================================
import { describe, it, before, after, beforeEach } from "node:test";
import { assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
import { makeEnv, asStudent, asTeacher, asAdmin, seed } from "./helpers.mjs";

const shelf = (db, cId, uid) => doc(db, "classes", cId, "plazaShelves", uid);
const book = (db, cId, key) => doc(db, "classes", cId, "plazaBooks", key);
const comment = (db, cId, id) => doc(db, "classes", cId, "plazaComments", id);
const commentLog = (db, cId, id) => doc(db, "classes", cId, "plazaCommentLog", id);

describe("책 광장 규칙", () => {
  let env;
  before(async () => { env = await makeEnv("demo-rules-plaza"); });
  after(async () => { await env.cleanup(); });

  beforeEach(async () => {
    await env.clearFirestore();
    await seed(env, async (db) => {
      await setDoc(doc(db, "classes", "cOn"), { name: "광장 켠 반", createdBy: "teacherA", archived: false, readingEnabled: true, plazaEnabled: true });
      await setDoc(doc(db, "classes", "cOff"), { name: "광장 끈 반", createdBy: "teacherA", archived: false, readingEnabled: true });
      await setDoc(doc(db, "classes", "cNoReading"), { name: "책 나눔 끈 반", createdBy: "teacherA", archived: false, plazaEnabled: true });
      await setDoc(doc(db, "classes", "cOld"), { name: "보관된 반", createdBy: "teacherA", archived: true, readingEnabled: true, plazaEnabled: true });
      for (const [uid, cId] of [["s1", "cOn"], ["s2", "cOn"], ["s1", "cOff"], ["s1", "cNoReading"], ["s1", "cOld"]]) {
        await setDoc(doc(db, "memberships", `${uid}_${cId}`), { uid, classId: cId });
      }
      for (const cId of ["cOn", "cOff", "cNoReading", "cOld"]) {
        await setDoc(shelf(db, cId, "s1"), { uid: "s1", name: "김하나", studentId: "30101", rule: 4, books: [{ id: "b1", title: "책", place: "stall" }], counts: { b1: 1 } });
        await setDoc(book(db, cId, "s1_b1"), { uid: "s1", name: "김하나", studentId: "30101", bookId: "b1", title: "책", place: "stall", logs: [{ id: "l1", notes: "발자국" }], review: null });
        await setDoc(comment(db, cId, "c1"), { book: "s1_b1", ownerUid: "s1", bookId: "b1", uid: "s2", name: "이두리", studentId: "30102", byTeacher: false, text: "잘 읽었어요" });
        await setDoc(commentLog(db, cId, "g1"), { commentId: "c1", kind: "edit", uid: "s2", name: "이두리", ownerUid: "s1", bookId: "b1", text: "잘 읽었어여", after: "잘 읽었어요" });
      }
    });
  });

  it("같은 반 학생은 광장을 켠 반에서 목록 · 책 · 댓글을 읽는다", async () => {
    const db = asStudent(env, "s2").firestore();
    await assertSucceeds(getDocs(collection(db, "classes", "cOn", "plazaShelves")));
    await assertSucceeds(getDoc(shelf(db, "cOn", "s1")));
    await assertSucceeds(getDoc(book(db, "cOn", "s1_b1")));
    await assertSucceeds(getDocs(query(collection(db, "classes", "cOn", "plazaComments"), where("book", "==", "s1_b1"))));
    // 아직 없는 책도 읽기 자체는 된다(없다는 답)
    await assertSucceeds(getDoc(book(db, "cOn", "s2_none")));
  });

  it("광장을 끈 반 · 책 나눔을 끈 반 · 보관된 반의 학생, 다른 반 학생, 로그인 안 한 사람은 못 읽는다", async () => {
    const mine = asStudent(env, "s1").firestore();
    for (const cId of ["cOff", "cNoReading", "cOld"]) {
      await assertFails(getDoc(shelf(mine, cId, "s1")));
      await assertFails(getDoc(book(mine, cId, "s1_b1")));
      await assertFails(getDocs(collection(mine, "classes", cId, "plazaComments")));
    }
    const outsider = asStudent(env, "sX").firestore();
    await assertFails(getDoc(shelf(outsider, "cOn", "s1")));
    await assertFails(getDocs(collection(outsider, "classes", "cOn", "plazaShelves")));
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(book(anon, "cOn", "s1_b1")));
  });

  it("담당 교사 · 관리자는 꺼 둔 반에서도 읽고, 남의 반 교사는 못 읽는다", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(getDoc(shelf(teacher, "cOff", "s1")));
    await assertSucceeds(getDocs(collection(teacher, "classes", "cOn", "plazaComments")));
    await assertSucceeds(getDoc(book(asAdmin(env, "boss").firestore(), "cOff", "s1_b1")));
    const other = asTeacher(env, "teacherB").firestore();
    await assertFails(getDoc(shelf(other, "cOn", "s1")));
    await assertFails(getDocs(collection(other, "classes", "cOn", "plazaComments")));
  });

  it("아무도 앱에서 직접 쓰지 못한다 — 본인의 글도, 댓글도, 담당 교사도", async () => {
    const mine = asStudent(env, "s1").firestore();
    await assertFails(setDoc(shelf(mine, "cOn", "s1"), { uid: "s1", name: "김하나", books: [] }));
    await assertFails(updateDoc(book(mine, "cOn", "s1_b1"), { title: "바꾼 제목" }));
    await assertFails(setDoc(comment(mine, "cOn", "new"), { book: "s1_b1", ownerUid: "s1", uid: "s1", name: "김하나", text: "직접 쓴 댓글" }));
    const friend = asStudent(env, "s2").firestore();
    await assertFails(updateDoc(comment(friend, "cOn", "c1"), { text: "몰래 고침" }));
    await assertFails(deleteDoc(comment(friend, "cOn", "c1")));
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertFails(updateDoc(shelf(teacher, "cOn", "s1"), { counts: { b1: 99 } }));
    await assertFails(deleteDoc(comment(teacher, "cOn", "c1")));
  });

  it("댓글 이력 — 담당 교사 · 관리자만 읽고, 쓴 학생 · 책 주인 · 남의 반 교사는 못 읽는다 · 아무도 못 쓴다", async () => {
    await assertSucceeds(getDoc(commentLog(asTeacher(env, "teacherA").firestore(), "cOn", "g1")));
    await assertSucceeds(getDocs(collection(asTeacher(env, "teacherA").firestore(), "classes", "cOff", "plazaCommentLog")));
    await assertSucceeds(getDoc(commentLog(asAdmin(env, "boss").firestore(), "cOn", "g1")));
    await assertFails(getDoc(commentLog(asStudent(env, "s2").firestore(), "cOn", "g1")));
    await assertFails(getDoc(commentLog(asStudent(env, "s1").firestore(), "cOn", "g1")));
    await assertFails(getDoc(commentLog(asTeacher(env, "teacherB").firestore(), "cOn", "g1")));
    await assertFails(deleteDoc(commentLog(asTeacher(env, "teacherA").firestore(), "cOn", "g1")));
    await assertFails(setDoc(commentLog(asStudent(env, "s2").firestore(), "cOn", "new"), { commentId: "c1", kind: "edit", uid: "s2" }));
  });

  it("교실의 신호 — 담당 교사만 출석 확인 · 모두 이동을 적고, 반 학생은 그 값을 읽는다", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { attendanceOpen: true, attendanceOpenDate: "2026-12-01", classroomCallAt: 1764547200000 }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { classroomMoveTo: "classroom", classroomMoveAt: 1764547200001, classroomMoveWait: 10 }));
    const student = asStudent(env, "s1").firestore();
    await assertSucceeds(getDoc(doc(student, "classes", "cOn")));
    await assertFails(updateDoc(doc(student, "classes", "cOn"), { classroomMoveTo: "plaza", classroomMoveAt: 1764547200002, classroomMoveWait: 0 }));
    await assertFails(updateDoc(doc(asTeacher(env, "teacherB").firestore(), "classes", "cOn"), { classroomCallAt: 1 }));
  });
});
