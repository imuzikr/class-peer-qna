"use client";
// =============================================================
// 상단바가 책 나눔에서 쓰는 것들 — 독서 TOP 3 · 내 캐릭터 · 알 받기 · 펫 먹이 알림 (배움나눔)
// -------------------------------------------------------------
// 책이을에서는 상단바(TopNav)가 이 일을 곧바로 했습니다. 배움나눔의 상단바는 질문방 · 공부방 · 리포트에도
// 떠 있고 대부분의 반은 책 나눔을 켜지 않으므로, **책 나눔을 켠 반에서만** 책 나눔의 자료 함수를 내려받습니다
// (아래 import() — 안 켠 반의 화면은 지금까지와 같은 무게).
//
// 받는 것: 상단바가 이미 구독하는 반 문서 하나(classDoc — 읽기가 늘지 않음) · 내 소속(memberships).
// 돌려주는 것:
//   topOn · topCharacters   상단바 가운데 '독서 TOP 3'를 세울지 · 고른 캐릭터로 그릴지
//   character               내 캐릭터({ number, style } — 첫 답이 오기 전 · 캐릭터를 끈 반은 null)
//   characterLevel          레벨 옷을 고르는 내 독서 레벨(선생님은 늘 마스터 옷)
//   saveCharacter           '내 캐릭터' 창의 저장(캐릭터를 끈 반은 null)
//   toast · clearToast      '알을 받았어요' · 펫이 배고플 때의 알림 한 줄
// 책이을의 '첫 만남'(반에 막 들어온 학생의 큰 알 화면)은 옮기지 않았습니다 — 알은 여기서 무작위로 받습니다.
// 기준 문서는 docs/reading.md, 펫과 캐릭터의 자세한 약속은 READING_GROWTH.md.
// =============================================================
import { useCallback, useEffect, useMemo, useState } from "react";
import { kstToday, readingEnabled, readingTopOn } from "@/lib/reading";
import { characterChoiceEnabled, TEACHER_OUTFIT_LEVEL } from "@/lib/readingCharacter";
import { petCareRules, petEnabled } from "@/lib/readingPet";
import { careRulesFor, careStatus } from "@/lib/petCare";

// 펫 먹이 알림을 이미 띄운 날(이 탭이 떠 있는 동안) — 상단바는 화면을 옮길 때마다 새로 서므로 모듈에 둡니다
const petCareTold = new Map();
const NO_PET = { loaded: false, mirror: null, fromCache: false, failed: false };

export function useTopbarReading({ classId, classDoc, user, admin, memberships }) {
  const myUid = user?.uid ?? null;
  const live = !!classDoc && !classDoc.archived && classDoc.id === classId;
  const growthOn = live && readingEnabled(classDoc);
  const topOn = live && readingTopOn(classDoc);
  const topCharacters = live && characterChoiceEnabled(classDoc);
  const characterOn = growthOn && characterChoiceEnabled(classDoc);
  const petOn = !admin && live && petEnabled(classDoc);
  const petFeedKey = petOn ? JSON.stringify(petCareRules(classDoc)) : "";

  // 책 나눔의 자료 함수 — 캐릭터나 펫을 쓰는 반에서만 내려받습니다
  const [api, setApi] = useState(null);
  const needApi = !!myUid && (characterOn || petOn);
  useEffect(() => {
    if (!needApi || api) return undefined;
    let alive = true;
    import("@/lib/data/reading").then((mod) => { if (alive) setApi(mod); }).catch(() => {});
    return () => { alive = false; };
  }, [needApi, api]);

  // ── 내 캐릭터 · 레벨 옷 ──
  const [myCharacter, setMyCharacter] = useState(null);
  const [characterLoaded, setCharacterLoaded] = useState(false);
  useEffect(() => {
    setMyCharacter(null);
    setCharacterLoaded(false);
    if (!api || !myUid || !characterOn) return undefined;
    return api.subscribeMyReadingCharacter(myUid, (value) => {
      setMyCharacter(value);
      setCharacterLoaded(true);
    });
  }, [api, myUid, characterOn]);
  const [myLevel, setMyLevel] = useState({ loaded: false, level: null });
  useEffect(() => {
    setMyLevel({ loaded: false, level: null });
    if (!api || admin || !myUid || !characterOn) return undefined;
    return api.subscribeMyReadingLevel(myUid, (level) => setMyLevel({ loaded: true, level }));
  }, [api, admin, myUid, characterOn]);
  const saveCharacter = useCallback(async (next) => {
    if (!api || !classId) throw new Error("잠시 후 다시 시도해 주세요.");
    const result = await api.saveReadingCharacter(classId, next);
    // 떠 있는 리더보드 · 책 광장이 새 모습을 다시 읽게 알립니다
    window.dispatchEvent(new Event("reading-character-change"));
    return result;
  }, [api, classId]);

  // ── 알 받기 ── 서버에서 확인된 답이 '없음'일 때만 부릅니다(기기에 남은 옛 값 · 아직 안 온 첫 답으로 부르지 않게).
  // 종은 서버가 무작위로 고르고 알 단계 동안 비밀입니다(/api/reading/pet).
  const [myPet, setMyPet] = useState(NO_PET);
  useEffect(() => {
    setMyPet(NO_PET);
    if (!api || !myUid || !petOn) return undefined;
    return api.subscribeMyReadingPet(myUid, setMyPet);
  }, [api, myUid, petOn]);
  const [toast, setToast] = useState("");
  const clearToast = useCallback(() => setToast(""), []);
  const needsEgg = petOn && myPet.loaded && !myPet.failed && !myPet.fromCache && !myPet.mirror;
  useEffect(() => {
    if (!api || !needsEgg || !classId || !myUid) return;
    api.ensureReadingPet(classId, myUid).catch((e) => console.warn("[독서 펫] 알을 받지 못했어요:", e?.code || e?.message));
  }, [api, needsEgg, classId, myUid]);
  useEffect(() => {
    if (!api || admin || !myUid) return undefined;
    const onAdopted = (e) => {
      if (e.detail?.uid !== myUid) return;
      setToast("🥚 책 친구 알을 받았어요! 책 나눔에서 만나 보세요.");
    };
    window.addEventListener(api.READING_PET_EVENT, onAdopted);
    return () => window.removeEventListener(api.READING_PET_EVENT, onAdopted);
  }, [api, admin, myUid]);

  // ── 펫 먹이 알림 ── 펫이 배고프거나 먹이를 찾아 떠났으면 어느 화면에서든 하루에 한 번 알립니다.
  // 배부름은 이미 구독한 내 프로필의 펫과 반 문서로 셉니다(읽기 0). 내가 이 반에 들어온 날부터 셉니다.
  const [careDay, setCareDay] = useState(() => kstToday());
  useEffect(() => {
    if (!petFeedKey) return undefined;
    const timer = setInterval(() => setCareDay(kstToday()), 60000);
    return () => clearInterval(timer);
  }, [petFeedKey]);
  const myPetMirror = myPet.loaded && !myPet.failed ? myPet.mirror : null;
  const myMembership = admin ? null : (memberships || []).find((m) => m.classId === classId) ?? null;
  const myJoinedAt = myMembership?.joinedAt ?? null;
  const myFeedKey = useMemo(
    () => (petFeedKey && myMembership ? JSON.stringify(careRulesFor(JSON.parse(petFeedKey), myJoinedAt)) : ""),
    [petFeedKey, myMembership, myJoinedAt]
  );
  useEffect(() => {
    if (admin || !myUid || !myFeedKey || !myPetMirror) return undefined;
    const rules = JSON.parse(myFeedKey);
    const status = rules.on ? careStatus(myPetMirror, rules, careDay) : null;
    if (!status) return undefined;
    let alive = true;
    import("./PetCard").then(({ petCareNotice }) => {
      if (!alive) return;
      const notice = petCareNotice(status, myPetMirror);
      if (!notice) return;
      const key = `bookbom.pet.care.v1:${encodeURIComponent(myUid)}`;
      const mark = `${careDay}:${status.away ? "away" : "hungry"}`;
      if (petCareTold.get(key) === mark) return;
      try {
        if (window.localStorage.getItem(key) === mark) { petCareTold.set(key, mark); return; }
        window.localStorage.setItem(key, mark);
      } catch { /* 저장이 막힌 기기 — 아래 기억으로만 */ }
      petCareTold.set(key, mark);
      setToast(notice);
    }).catch(() => {});
    return () => { alive = false; };
  }, [admin, myUid, myFeedKey, myPetMirror, careDay]);

  const characterReady = characterOn && !!myUid && characterLoaded && (admin || myLevel.loaded);
  return {
    topOn,
    topCharacters,
    myCharacter,
    character: characterReady ? { uid: myUid, character: myCharacter } : null,
    characterLevel: admin ? TEACHER_OUTFIT_LEVEL : myLevel.level,
    saveCharacter: characterOn && api ? saveCharacter : null,
    toast,
    clearToast,
  };
}
