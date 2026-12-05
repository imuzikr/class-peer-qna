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

  // ── 익명 광장(이름 표시 plazaNameMode · 함께 읽기 범위 plazaScope — lib/reading.js) ──
  it("익명 광장 — 학생은 사본(목록 · 책 · 댓글)을 곧바로 읽지 못하고, 제 목록 한 장만 읽는다", async () => {
    await seed(env, async (db) => { await updateDoc(doc(db, "classes", "cOn"), { plazaNameMode: "anon" }); });
    const s2 = asStudent(env, "s2").firestore();
    await assertFails(getDocs(collection(s2, "classes", "cOn", "plazaShelves")));
    await assertFails(getDoc(shelf(s2, "cOn", "s1")));
    await assertFails(getDoc(book(s2, "cOn", "s1_b1")));
    await assertFails(getDocs(query(collection(s2, "classes", "cOn", "plazaComments"), where("book", "==", "s1_b1"))));
    // 제가 쓴 댓글 · 제 책에 달린 댓글도 사본에서는 못 읽는다(책 주인의 계정 번호가 들어 있음)
    await assertFails(getDocs(query(collection(s2, "classes", "cOn", "plazaComments"), where("uid", "==", "s2"))));
    await assertFails(getDoc(comment(s2, "cOn", "c1")));
    // 제 목록 한 장(내 책의 댓글 수)은 읽는다 — 남의 것은 못 읽는다
    const s1 = asStudent(env, "s1").firestore();
    await assertSucceeds(getDoc(shelf(s1, "cOn", "s1")));
    await assertFails(getDoc(shelf(s1, "cOn", "s2")));
    await assertFails(getDoc(book(s1, "cOn", "s1_b1")));
    // 담당 교사 · 관리자는 지금처럼 읽는다(실명 · 학번)
    await assertSucceeds(getDocs(collection(asTeacher(env, "teacherA").firestore(), "classes", "cOn", "plazaShelves")));
    await assertSucceeds(getDoc(book(asAdmin(env, "adminA").firestore(), "cOn", "s1_b1")));
    // 광장을 끈 반에서는 제 목록도 못 읽는다(지금까지와 같음)
    await assertFails(getDoc(shelf(s1, "cOff", "s1")));
  });

  it("이름 표시 — 값이 없던 반에 처음 적기만 받고, 적힌 값을 바꾸거나 지우지 못한다(다시 고르기는 서버만)", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertFails(updateDoc(doc(teacher, "classes", "cOn"), { plazaNameMode: "hidden" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { plazaNameMode: "anon" }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOn"), { plazaNameMode: "real" }));
    await assertFails(updateDoc(doc(asAdmin(env, "adminA").firestore(), "classes", "cOn"), { plazaNameMode: "real" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOff"), { plazaNameMode: "real" }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOff"), { plazaNameMode: "anon" }));
    // 다른 칸을 고치는 쓰기는 그대로 된다(이름 표시를 건드리지 않음)
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { plazaTalkEnabled: true }));
    // 보관된 반 · 남의 반 교사 · 학생은 못 적는다
    await assertFails(updateDoc(doc(teacher, "classes", "cOld"), { plazaNameMode: "anon" }));
    await assertFails(updateDoc(doc(asTeacher(env, "teacherB").firestore(), "classes", "cOff"), { plazaScope: "class" }));
    await assertFails(updateDoc(doc(asStudent(env, "s1").firestore(), "classes", "cOn"), { plazaScope: "all" }));
  });

  it("함께 읽기 범위 — '모든 반 함께'는 익명인 반에서만, 언제든 되돌린다", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertFails(updateDoc(doc(teacher, "classes", "cOn"), { plazaScope: "all" }));              // 아직 고르지 않음(실명으로 돎)
    await assertFails(updateDoc(doc(teacher, "classes", "cOn"), { plazaScope: "everyone" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { plazaNameMode: "anon", plazaScope: "all" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { plazaScope: "class" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { plazaScope: "all" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOff"), { plazaNameMode: "real" }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOff"), { plazaScope: "all" }));             // 실명인 반
    // 반을 만들 때도 같은 모양만
    await assertFails(setDoc(doc(teacher, "classes", "cNew1"), { name: "새 반", createdBy: "teacherA", archived: false, readingEnabled: false, plazaScope: "all" }));
    await assertSucceeds(setDoc(doc(teacher, "classes", "cNew2"), { name: "새 반", createdBy: "teacherA", archived: false, readingEnabled: false, plazaNameMode: "anon", plazaScope: "all" }));
  });

  it("익명 광장의 규칙이 게시되었는지 알아보는 자리 — 로그인한 사람만 읽고, 비밀 열쇠 문서는 아무도 못 읽는다", async () => {
    await seed(env, async (db) => { await setDoc(doc(db, "config", "plazaAlias"), { secret: "0".repeat(64) }); });
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(getDoc(doc(teacher, "config", "plazaAnonRules")));
    await assertSucceeds(getDoc(doc(asStudent(env, "s1").firestore(), "config", "plazaAnonRules")));
    await assertFails(setDoc(doc(teacher, "config", "plazaAnonRules"), { ok: true }));
    for (const db of [teacher, asAdmin(env, "adminA").firestore(), asStudent(env, "s1").firestore()]) {
      await assertFails(getDoc(doc(db, "config", "plazaAlias")));
      await assertFails(setDoc(doc(db, "config", "plazaAlias"), { secret: "x" }));
    }
  });
});
