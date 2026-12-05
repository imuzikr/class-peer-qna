"use client";
// =============================================================
// 책 광장 — 책 나눔의 셋째 탭(광장을 켠 반에서 '우리 반 랭킹' 자리에 섬 · 선생님 요청)
// -------------------------------------------------------------
// 광장 그림 위를 내 캐릭터(와 펫)가 걸어 다닙니다 — 누른 곳으로 걸어가고, **방향키**로도 걷습니다.
//   · 가판대(셋) = 반 친구들의 독서 발자국(완독한 책도 남음)
//   · 책꽂이    = 반 친구들의 완독 감상(한 권의 책)
// 앞에 서면(또는 눌러서) 창이 열려 책을 고르고, 글을 읽고, 댓글을 남깁니다(PlazaPanel).
// 걷는 길 · 여는 곳은 lib/readingPlazaMap.js, 목록의 셈은 lib/readingPlaza.js, 자료는 lib/data/plaza.js.
// 이 화면(과 창 PlazaPanel)은 광장 탭을 열 때만 내려받습니다(ReadingHub의 dynamic import).
//
// **방이 둘입니다 — 책 광장과 교실**(선생님 요청 · 관리자 설정의 '교실'을 켠 반). 광장 왼쪽 아래의 포털에 올라서면
// 교실로, 교실 왼쪽 아래의 포털에 올라서면 광장으로 옮겨 갑니다. 두 그림이 같은 크기라 무대 · 시점의 셈은
// 그대로이고, 방마다 다른 것(바닥 · 여는 곳 · 포털)은 방 정의(lib/readingPlazaMap.js의 plazaRoomOf)가 듭니다.
// 책 광장 탭을 열면 **마지막에 있던 방**에서 시작합니다(이 기기에 기억).
// **포털 · 러그 · 책상과 의자는 배경에 그려져 있지 않습니다**(선생님이 주신 분리 그림) — 방 정의의 좌표대로 따로 그립니다
// (포털은 여기서, 교실의 러그 · 책상은 PlazaClassroom.jsx의 PlazaFurniture가). 겹치는 차례는 바닥 → 러그 → 그 위로
// **책상·의자와 캐릭터가 바닥에 닿는 높이 차례로 섞입니다**(lib/readingPlazaMap.js의 plazaLayer — 앞뒤 줄 사이가 가로로 다니는
// 길이라, 책상 뒤에 선 캐릭터는 그 책상에 다리가 가림). 앉은 캐릭터 위에는 의자 등받이를 한 번 더 그립니다.
// 교실에서는 —
//   · 학생: 자리표('자리 배정하기')의 **제 책상의 러그**에 올라서면 책상 위에 물음표가 뜹니다(러그가 그 자리의 범위 —
//     선생님 요청). A → [앉기(S) · 취소(C)], 앉은 채 A → [다시 서기(S) · 취소(C)]. 앉아 있는 동안은 걷지 않습니다.
//   · 선생님: 칠판에 붙인 출석부 앞에서 A → [출석시작(S) · 출석종료(C)]. **출석시작을 누르는 순간 제자리에 앉아 있던 학생만**
//     출석이 됩니다(셈과 까닭은 lib/readingClassroom.js 머리말 — 앉아 있던 학생의 화면이 스스로 출석을 남김).
// **걷는 키는 방향키뿐입니다**(선생님 결정 — A · S · C가 행동 키가 되어 W · A · S · D로는 걷지 않습니다. 광장에서도 A는
// 앞에 선 책꽂이 · 가판대를 엽니다). 한글 입력 상태에서도 듣게 키의 자리(code)를 함께 봅니다.
//
// 맵이 화면을 가득 채웁니다(선생님 요청) — **상단바 바로 아래부터 화면 바닥 · 좌우 끝까지**가 무대(.plaza-stage = 보이는 창)이고
// (광장 탭에서는 책방 머리말 · 탭 줄 · 옆 패널을 가림 — plaza.css의 '광장 탭'), 나가는 길은 맵 위의 '나가기'입니다.
// 그림(.plaza-world)은 그 창을 빈틈없이 덮도록 키웁니다(셈은 lib/readingPlazaMap.js의 plazaView · plazaCamera).
// 그림과 화면의 비율이 달라 넘치는 쪽은 **시점이 캐릭터를 따라가며** 보여 줍니다(넓은 화면은 위아래로,
// 폰처럼 좁은 화면은 좌우로). 제목과 가판대 · 책꽂이 단추는 줄을 따로 차지하지 않고 맵 위 모서리에 얹습니다(.plaza-hud).
// 한때 제목 줄 · 안내 줄이 따로 있고 그림 전체가 한 화면에 들어오게 줄여, 넓은 화면에서 맵이 가운데에 작게 섰습니다 — 되돌리지 마세요.
//
// 캐릭터와 펫은 **걷는 그림**(도트 · 방향마다 정지 · 걷기 A · 걷기 B)으로 그립니다 — PlazaSprite.jsx(캔버스),
// 방향 · 그림 차례 · 펫이 따라올 자리의 셈은 lib/readingPlazaSprites.js. 걷는 동안 펫은 지나온 길을 조금 뒤에서
// 따라오고(아래쪽으로 걸을 때는 몸에 가리지 않게 옆으로 비켜서), 멈추면 곁자리로 옵니다.
// 펫은 단계가 오를수록 크게 그립니다(선생님 결정). 알은 공통 알 그림 그대로.
//
// **함께 있는 친구들**(선생님 요청) — 광장 탭을 연 반 친구와 선생님의 캐릭터가 서로의 화면에서 함께 걷습니다.
// 자료는 Realtime Database(lib/readingPlazaLive.js 머리말 — 입장권은 서버가, 자리는 본인이), 잇고 놓는 일은
// lib/data/plazaLive.js가 합니다. 걸음마다 올리지 않습니다 — 누른 곳으로 걸을 때는 길을 한 번, 방향키로 걸을 때는
// 0.3초에 한 번, 멈출 때 한 번(아래 tell). 친구의 캐릭터는 받은 소식대로 같은 빠르기로 걷습니다(plazaRemoteStep).
// 자리에는 **어느 방인지 · 어느 책상에 앉았는지**가 함께 실립니다 — 무대는 나와 같은 방에 있는 친구만 세우고,
// 앉은 친구는 그 의자에 앉혀 그립니다(그 책상이 자리표에서 그 친구의 것일 때만).
// 주소(NEXT_PUBLIC_FIREBASE_DATABASE_URL)를 넣지 않은 배포에서는 지금까지처럼 내 캐릭터만 보입니다(앉기 · 출석은 그대로 됨).
//
// **광장 대화**(선생님 요청 · 관리자 설정의 '광장 대화'를 켠 반 — READING_GROWTH.md의 '광장 대화') — 친구(또는 선생님)를
// 누르면 발밑에 선택 타원과 머리 위에 'A'가 뜨고, A(또는 'A'를 누름) → [대화 초대(S) · 취소(C)]. 상대 화면에는
// '○○님이 대화를 요청합니다' [승인(S) · 취소(C)](20초). 승인하면 요청한 사람이 상대 곁으로 걸어가 마주 서고(무리로의
// 초대면 초대받은 사람이 걸어감 — 선생님 결정), 든 사람들의 머리 위에 말풍선(내용 없음)이 뜨며, 오른쪽에 대화창이 열립니다.
// 대화 중에 다른 친구를 골라 초대하면 4명까지 함께 이야기합니다. 상태와 할 일은 usePlazaTalk.js, 조각은 PlazaTalk.jsx,
// 셈은 lib/readingPlazaTalk.js. 선생님의 '모두 이동'은 대화도 닫습니다(선생님 결정). 광장 탭을 나가면 대화에서 나옵니다.
// 대화창에 쓰는 동안의 자판은 무대가 듣지 않습니다(대화창은 무대 밖 — 캐릭터가 걷지 않음).
//
// 캐릭터 · 펫의 움직임, 바라보는 쪽, 걷는 그림, 시점은 React 상태가 아니라 ref와 requestAnimationFrame으로
// DOM(과 캔버스)에 곧바로 적습니다(프레임마다 다시 그리지 않게 — 캐릭터 한 명의 DOM은 PlazaActor.jsx).
// 어느 방인지 · 어디 앞인지 · 앉았는지 · 무엇을 고르는 중인지 · 갈 곳 표시 · 누가 함께 있는지(이름표)만 상태입니다.
// =============================================================
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { subscribeMyReadingCharacter, subscribeMyReadingPet } from "@/lib/data/reading";
import { subscribePlazaShelves } from "@/lib/data/plaza";
import { joinPlazaLive, plazaLiveConfigured } from "@/lib/data/plazaLive";
import { subscribeStudySeatLayout } from "@/lib/store";
import { todayDateKey } from "@/lib/dates";
import { characterOf } from "@/lib/readingCharacterCatalog";
import { TEACHER_OUTFIT_LEVEL } from "@/lib/readingCharacter";
import { petProgress, publicPetProgress } from "@/lib/readingPet";
import { careAway, careStatus } from "@/lib/petCare";
import { kstToday } from "@/lib/reading";
import { plazaItems } from "@/lib/readingPlaza";
import {
  CLASSROOM_MOVE_LATE_MS, classroomAct, classroomAtBoard, classroomAttendance, classroomBoardAt, classroomBoardMark, classroomBoardStand, classroomDesks,
  classroomMoveCall, classroomMoveSeat, classroomMoveSpot,
  classroomNearSeat, classroomRollCall, classroomSeatAt, classroomSeatLabel, classroomSeatOf, classroomSeatSide, classroomUnseated, plazaArrowKey, plazaLetterKey,
} from "@/lib/readingClassroom";
import { PLAZA_LIVE_KEY_MS, PLAZA_LIVE_PATH_MAX, plazaRemoteEnter, plazaRemoteHear, plazaRemoteStep, plazaSpawnFor } from "@/lib/readingPlazaLive";
import {
  CLASSROOM_ATTENDANCE_RECORD, CLASSROOM_SEATS, PLAZA_H, PLAZA_NEAR, PLAZA_W, PORTAL_ART,
  plazaArrival, plazaCamera, plazaClear, plazaDetourRoom, plazaNearest, plazaPath, plazaLayer, plazaPortalAt, plazaPortalClicked, plazaRoomOf, plazaShopAt, plazaShopNear, plazaSpotAt, plazaSpotNear, plazaStep, plazaView, plazaWalkable,
} from "@/lib/readingPlazaMap";
import { PLAZA_AVATAR_SEPARATION, plazaAvoidPath, plazaAvoidStep } from "@/lib/readingPlazaAvoidance";
import { PET_STRIDE, PLAZA_EGG_SIZE, PLAZA_PET_BODY, PLAZA_WALK_SPEED, SPRITE_IDLE, plazaCharacterSize, plazaFacing, plazaPetFollow, plazaPetScale, plazaPetStart, plazaShownFrame } from "@/lib/readingPlazaSprites";
import { PLAZA_STAGE_MIN_H, plazaRoom as stageRoom, plazaScroller } from "@/lib/plazaStageRoom";
import { plazaTalkSpot, talkAskTitle, talkBubbles, talkCallName } from "@/lib/readingPlazaTalk";
import PlazaActor from "./PlazaActor";
import PlazaClassroom, { PlazaFurniture } from "./PlazaClassroom";
import PlazaPanel from "./PlazaPanel";
import PetInfoModal from "./PetInfoModal";
import { PlazaTalkAsk, PlazaTalkFocus, PlazaTalkPanel, PlazaTalkWaiting } from "./PlazaTalk";
import usePlazaTalk from "./usePlazaTalk";
import "./plaza.css";

// [선생님] 맵 위의 '대화 목록' — 이 반에서 나눈 광장 대화(누를 때만 내려받음 · 배움나눔 · 선생님 요청)
const PlazaTalkHistory = dynamic(() => import("./PlazaTalkHistory"), { ssr: false, loading: () => null });

// 걷는 빠르기(그림 원본 px/초) — 내 캐릭터와 친구들의 캐릭터가 같은 값으로 걷습니다(lib/readingPlazaSprites.js).
const SPEED = PLAZA_WALK_SPEED;
// 시점이 캐릭터를 따라붙는 빠르기(초) — 작을수록 바짝 붙습니다. 걸음을 떼고 멈출 때 화면이 덜컥거리지 않게 조금 늦춥니다.
const CAM_EASE = 0.14;
// 무대의 바닥 높이(px) — 창이 아주 낮으면 이만큼은 지키고 화면이 구릅니다. 재는 셈과 함께 lib/plazaStageRoom.js에
// 있습니다(광장을 내려받는 동안의 자리 — ReadingHub의 PlazaLoading — 가 같은 셈으로 같은 높이에 섭니다).
const STAGE_MIN_H = PLAZA_STAGE_MIN_H;
// 방향키를 누르고 있지만 이만큼(초) 제자리면 막힌 것 — 친구들에게는 '섰다'고 한 번만 알립니다
// (막힌 채 누르고 있는 동안 0.3초마다 같은 자리를 올리지 않게).
const STUCK_S = 0.25;
// 포털에서 나온 뒤(옮겨 온 직후에는 포털 한가운데에 섭니다) 이만큼 벗어나야 다시 들어설 수 있습니다(원본 px)
const PORTAL_REARM = 22;
// 맵 아래쪽에 잠깐 뜨는 한 줄(왜 안 되는지 · 어떻게 하는지)이 머무는 시간
const NOTE_MS = 4600;
const PLACE_NAME = { stall: "독서 발자국", shelf: "완독 감상" };
const ROOM_NAME = { plaza: "책 광장", classroom: "교실" };
// 모두 이동(선생님의 '모두 교실로 · 모두 광장으로') — 선생님 단추의 글자 · 옮겨진 학생에게 뜨는 한 줄
const GATHER_LABEL = { classroom: "모두 교실로", plaza: "모두 광장으로" };
const GATHER_ROOMS = ["classroom", "plaza"];
const GATHER_NOTE = { classroom: "선생님이 모두를 교실로 불렀어요.", plaza: "선생님이 모두를 책 광장으로 불렀어요." };
// 누른 선생님에게 뜨는 한 줄 — 10초를 다 세고 옮겨 온 뒤(다른 화면에 있던 학생도 책 광장 탭으로 데려옵니다)
const GATHER_DONE = {
  classroom: "모두 교실로 불렀어요. 학생들이 함께 옮겨 와요.",
  plaza: "모두 책 광장으로 불렀어요. 학생들이 함께 옮겨 와요.",
};
// 선생님이 이미 그 방에 있을 때(다른 곳에 있는 학생을 이리로 부름 — 배움나눔 · 선생님 요청으로 두 단추를 늘 함께 둠)
const GATHER_HERE = {
  classroom: "다른 곳에 있던 학생들을 교실로 불렀어요.",
  plaza: "다른 곳에 있던 학생들을 책 광장으로 불렀어요.",
};
// 선생님이 '모두 이동'을 누른 뒤 다시 누를 수 있을 때까지(ms) — 두 번 눌려 신호가 두 번 나가지 않게(누른 값이 이 화면에
// 닿아 '세는 중'이 되기 전의 짧은 틈. 세는 동안에는 단추가 쉽니다 — 거두는 길은 화면 위 알림 띠의 '취소')
const GATHER_GAP_MS = 1500;
const NO_KEYS = () => ({ left: false, right: false, up: false, down: false });
const pct = (value, whole) => `${(value / whole * 100).toFixed(3)}%`;
// 함께 보기를 잇지 못했을 때 선생님께만 보이는 한 줄(학생에게는 광장이 지금까지처럼 보일 뿐)
const LIVE_NOTES = {
  server: "친구들의 캐릭터를 함께 보지 못하고 있어요 — Realtime Database를 만들었는지, 주소(환경변수)가 맞는지 확인해 주세요.",
  denied: "친구들의 캐릭터를 함께 보지 못하고 있어요 — Realtime Database 규칙이 게시되었는지 확인해 주세요.",
};
// 소품 상점 — 개인 아지트를 켠 반에서만 들어갑니다(건물은 책 광장을 켠 모든 반에 보임 — 선생님 결정)
const SHOP_CLOSED_NOTE = "소품 상점은 아직 문을 열지 않았어요. 선생님이 ‘개인 아지트’를 켜면 열려요.";
const SIT_HELP = "앉아 있어요. 일어서려면 A를 누르거나 내 자리를 누른 뒤 ‘다시 서기(S)’를 골라요.";
// 마지막에 있던 방(이 기기 — 다음에 책 광장 탭을 열면 그 방에서 시작) · 앉아 있던 자리(이 탭 — 새로고침해도 앉은 채로) ·
// 이 기기가 마지막으로 따른 '모두 이동' 신호의 보낸 때(같은 신호를 화면을 열 때마다 다시 따르지 않게)
const roomKey = (classId, uid) => `bookbom.plaza.room:${classId}:${uid}`;
const seatKey = (classId, uid) => `bookbom.plaza.seat:${classId}:${uid}`;
const moveKey = (classId, uid) => `bookbom.plaza.move:${classId}:${uid}`;
// 광장 탭을 나가며 나온 대화(쉬는 화면이라 서버에 닿지 못했어도 다음에 이어 가지 않게 — usePlazaTalk.js)
const talkLeftKey = (classId, uid) => `bookbom.plaza.talkLeft:${classId}:${uid}`;
// 광장 대화 — A를 눌렀는데 고른 친구가 없을 때 곁의 친구를 고르는 거리(그림 원본 px · 자판만 쓰는 사람의 길)
const TALK_PICK_NEAR = 140;
// 친구를 눌렀다고 치는 자리(그림 원본 px) — 몸(키 PLAZA_BODY)과 머리 위 이름표까지
const TALK_HIT_HALF = 34;
// 펫을 누르는 범위(원본 px) — 그림의 폭 · 키에 맞추되 작은 펫도 누르기 쉽게 좌우 PET_HIT_MIN은 늘 · 발 아래로 PET_HIT_BELOW
const PET_HIT_MIN = 18;
const PET_HIT_BELOW = 8;
const TALK_HIT_HEAD = 122;
function recall(store, key) {
  try { return window[store].getItem(key); } catch { return null; }
}
function remember(store, key, value) {
  try {
    if (value == null) window[store].removeItem(key);
    else window[store].setItem(key, value);
  } catch { /* 저장소를 못 쓰는 창(사생활 보호 모드 등) — 기억하지 않을 뿐입니다 */ }
}
// 입장권의 펫({ species, stage } · 알이면 species가 없음)을 PlazaActor가 받는 모양으로
const friendPet = (pet) => (pet ? { species: pet.species, stage: pet.stage, hatched: !!pet.species, ready: false } : null);
// level — 친구의 레벨 옷(입장권의 lv · 선생님은 늘 Lv.10 — lib/readingCharacter.js)
const friendRow = (uid, who, friend) => ({
  uid, name: who.name, teacher: who.teacher, character: characterOf({ uid, character: who.character }), pet: friendPet(who.pet),
  level: who.teacher ? TEACHER_OUTFIT_LEVEL : who.level ?? null,
  reading: !!friend.reading, room: friend.room, seat: friend.seat, talk: friend.talk ?? null,
});
// 친구가 다 와서 설 자리(걷는 중이면 남은 길의 끝)
const restOf = (actor) => (actor.queue?.length ? actor.queue[actor.queue.length - 1] : { x: actor.x, y: actor.y });

// Only characters currently drawn in this room are moving obstacles. Chairs
// already cover seated students, and pets never block a classroom aisle.
function peopleInRoom(members, roomId) {
  const people = [];
  for (const [uid, friend] of members) {
    const actor = friend.actor;
    if (friend.room !== roomId || friend.seat !== null || !Number.isFinite(actor.x) || !Number.isFinite(actor.y)) continue;
    people.push({ uid, x: actor.x, y: actor.y, moving: actor.walking && actor.queue.length > 0 });
  }
  return people;
}
const samePoint = (a, b) => a && b && Math.hypot(a.x - b.x, a.y - b.y) < .5;
function routeAroundPeople(from, goal, people, room, { seat = null, portal = false, spot = null, board = false, talk = false } = {}) {
  const candidates = seat !== null ? CLASSROOM_SEATS[seat].sides.map((side) => side.stand)
    : board ? [goal, classroomBoardStand(goal.x - 80), classroomBoardStand(goal.x + 80)] : [goal];
  let best = null;
  let cost = Infinity;
  for (const candidate of candidates) {
    const route = plazaAvoidPath(from, candidate, people, room);
    if (!route.length) continue;
    const end = route[route.length - 1];
    if (seat !== null && !classroomNearSeat(end, seat)) continue;
    if (spot && Math.hypot(end.x - spot.stand.x, end.y - spot.stand.y) > PLAZA_NEAR) continue;
    if (board && !classroomAtBoard(end)) continue;
    // A crowded portal must keep its real destination: wait for the core to
    // clear rather than finishing beside it or warping outside its trigger.
    if (portal && !samePoint(end, goal)) {
      if (!plazaClear(end, goal, room)) continue;
      route.push({ ...goal });
    }
    let length = 0;
    let previous = from;
    for (const point of route) { length += Math.hypot(point.x - previous.x, point.y - previous.y); previous = point; }
    if (length < cost) { cost = length; best = route; }
  }
  return best ? { route: best, waiting: false }
    : { route: seat !== null || portal || spot || board || talk ? plazaPath(from, goal, room) : [], waiting: true };
}

// initialBook — 책꽂이에서 '광장에서 보기'로 넘어올 때 곧바로 열 책({ uid, bookId, place })
// onExit — 맵 위의 '나가기'(광장에서 나가 책 나눔의 첫 탭 '책꽂이'로 — 광장 탭에서는 탭 줄을 가리므로 나가는 길은 이 단추)
// classroom — 교실(관리자 설정의 '교실'을 켠 반 · 책방 페이지가 넘김):
//   { on, openToday(오늘 출석이 열려 있나), attended([학생] 오늘 출석했나), presentUids([선생님] 오늘 출석한 uid들),
//     rollCall(반 문서의 classroomCallAt — 선생님이 출석을 확인한 때), roster([선생님] 명단), seatLayout([선생님] 자리표),
//     moveTo · moveAt(선생님의 '모두 이동' 신호: 어느 방으로 · 보낸 때 — **알림과 10초 카운트다운을 다 센 뒤에 내놓인 것**만
//       옵니다. 세는 것은 lib/classroomMoveStore.js · 띠는 ClassMoveBanner) · moveTick(이 화면이 지켜보는 동안 온 신호면
//       그것을 내놓은 때 · 아니면 0) · moveWaiting(세는 중인가 — [선생님] 단추를 쉬게 함),
//     onAttend([학생] 출석 남기기) · onRollCall([선생님] 출석시작) · onStop([선생님] 출석종료) · onSeatSetup([선생님] 자리 배정하기 열기) ·
//     onMoveAll([선생님] 모두 이동 — 방 id를 받아 신호를 적음) }
// talkOn — 광장 대화(관리자 설정의 '광장 대화' — lib/reading.js의 plazaTalkOn · 책 광장이 켜져 있어야 켬)
// level — 내 독서 레벨(레벨 옷 · 책 나눔이 넘김). 선생님은 무엇을 받든 늘 Lv.10 옷(선생님 결정).
export default function ReadingPlaza({ classId, user, isTeacher = false, characterOn = true, petOn = false, petFeed = null, growthXp = null, level = null, fruits = 0, initialBook = null, onExit = null, classroom = null, hideoutOn = false, onEnterHideout = null, initialRoom = null, startRoom = null, talkOn = false, shopOn = false, onEnterShop = null, arriveFrom = null, plazaShare = null }) {
  const myUid = user?.uid;
  // 광장 대화 — 반 설정을 켰고, 이 배포가 함께 보기(실시간)를 쓸 때만(대화는 같은 연결로 오감)
  const talkLive = !!talkOn && plazaLiveConfigured() && !!myUid;
  const classroomOn = !!classroom?.on;
  // 아지트 포털은 교실과 따로입니다(선생님 요청 · 2026년 12월 — 교실을 끈 반도 광장 오른쪽 위 포털로 들어감)
  const hideoutEntryOn = hideoutOn === true && typeof onEnterHideout === "function";
  const returningFromHideout = initialRoom === "plaza" || (initialRoom === "classroom" && classroomOn);
  const [shelves, setShelves] = useState(null);
  // 이름 표시 · 함께 읽기 범위(app/books/page.js의 plazaShare — 없으면 실명 · 반별)
  const shareAnon = plazaShare?.anon === true;
  // 함께 읽는 반들은 열쇠(반 번호들)가 바뀔 때만 다시 구독합니다 — 반 문서가 바뀔 때마다(모두 이동 등) 새 배열이 오므로 ref로 듭니다
  const shareGroupRef = useRef(null);
  shareGroupRef.current = plazaShare?.group ?? null;
  const shareGroupKey = shareGroupRef.current ? shareGroupRef.current.map((c) => `${c.id}:${c.name}`).join(",") : "";
  const [error, setError] = useState("");
  const [character, setCharacter] = useState(null);
  const [petState, setPetState] = useState(null);
  // 무대(보이는 창)의 크기 { w, h } — 폭은 본문 칸의 폭, 높이는 무대 위쪽부터 화면(구르는 칸) 바닥까지 남은 만큼(아래 measure)
  const [size, setSize] = useState(null);
  const [nearId, setNearId] = useState(null);
  const [marker, setMarker] = useState(null);
  // 걷는 법 안내(맵 아래쪽에 얹은 한 줄) — 그 방에서 첫걸음을 떼면 사라집니다
  const [walked, setWalked] = useState(false);
  // 함께 있는 친구들 — 이름표 · 캐릭터 · 펫 · 어느 방 · 어느 자리(그릴 것만. 자리와 걸음은 cast에) · 연결 상태
  const [friends, setFriends] = useState([]);
  // 펫 정보 창(펫을 누르면 — PetInfoModal) — { own: true } 내 펫 · { uid, name, pet } 친구의 펫(누른 순간의 입장권 — 종 · 단계)
  const [petInfo, setPetInfo] = useState(null);
  // [선생님] '대화 목록' 창
  const [talkListOpen, setTalkListOpen] = useState(false);
  const openTalkList = useCallback(() => setTalkListOpen(true), []);
  const [live, setLive] = useState({ status: "off", why: "" });
  // 방 — 교실을 켠 반은 마지막에 있던 방에서 시작합니다. 책꽂이에서 '광장에서 보기'로 넘어왔으면 광장에서.
  const [roomId, setRoomId] = useState(() => {
    if (returningFromHideout) return initialRoom;
    // startRoom — 들어올 방을 고른 입구([선생님] 아지트 보기의 '광장으로 · 교실로'). 설 자리는 그 방의 보통 자리입니다
    if (startRoom === "plaza") return "plaza";
    if (startRoom === "classroom" && classroomOn) return "classroom";
    return !initialBook && classroomOn && myUid && recall("localStorage", roomKey(classId, myUid)) === "classroom" ? "classroom" : "plaza";
  });
  const here = classroomOn && roomId === "classroom" ? "classroom" : "plaza";
  // 입구가 방을 골라 들어왔으면(startRoom) 그 방을 '마지막 방'으로 적어 둡니다 — 새로고침해도 그 방에서 시작하게
  const startedIn = useRef(startRoom === "plaza" || startRoom === "classroom" ? here : null);
  useEffect(() => {
    if (startedIn.current && classroomOn && myUid) remember("localStorage", roomKey(classId, myUid), startedIn.current);
    startedIn.current = null;
  }, [classroomOn, classId, myUid]);
  const room = plazaRoomOf(here, classroomOn, hideoutEntryOn);
  const [panel, setPanel] = useState(() => initialBook ? { place: initialBook.place || "stall", book: { uid: initialBook.uid, bookId: initialBook.bookId } } : null);
  // 교실 — [학생] 자리표(아직 못 받았으면 undefined · 없으면 null) · 앉아 있는 자리 · 고르는 중인 것 · 지금 A를 누르면 물을 것 ·
  // 출석부의 물음표 자리 · 잠깐 뜨는 한 줄 · 방을 옮길 때의 반짝임
  const [layout, setLayout] = useState(undefined);
  const [sitting, setSitting] = useState(null);
  const [menu, setMenu] = useState(null);
  const [hint, setHint] = useState(null);
  const [boardMark, setBoardMark] = useState(() => classroomBoardMark({ x: PLAZA_W / 2 }));
  const [note, setNote] = useState(null);
  const [warp, setWarp] = useState(0);
  // 방을 막 건너와 서 있는 포털(그 id) — 벗어날 때까지 그 포털의 이름표를 걷습니다(이름표가 내 캐릭터의 얼굴 높이라 가림)
  const [onGate, setOnGate] = useState(null);
  // 광장 대화 — 고른 친구({ uid, open: 고르는 상자를 열었나 }) · 없으면 null
  const [pick, setPick] = useState(null);

  const stageRef = useRef(null);
  const wrapRef = useRef(null);
  const worldRef = useRef(null);
  // 내 캐릭터(와 펫)의 DOM — PlazaActor가 내어 준 손잡이(place · show · placePet · showPet)
  const meRef = useRef(null);
  // 지금 방(걸음 루프가 봄) — 방을 옮길 때는 다시 그려지기 전에 먼저 바꿔 둡니다(enterRoom)
  const roomRef = useRef(room);
  roomRef.current = room;
  const hereRef = useRef(here);
  hereRef.current = here;
  const classroomOnRef = useRef(classroomOn);
  classroomOnRef.current = classroomOn;
  const hideoutEntryRef = useRef(hideoutEntryOn);
  hideoutEntryRef.current = hideoutEntryOn;
  const onEnterHideoutRef = useRef(onEnterHideout);
  onEnterHideoutRef.current = onEnterHideout;
  const enteringHideout = useRef(false);
  // 소품 상점 — 들어갈 수 있는가(아지트를 켠 반) · 들어가기(부모가 상점 화면을 세우고 무대를 내림)
  const shopEntryOn = shopOn === true && typeof onEnterShop === "function";
  const shopEntryRef = useRef(shopEntryOn);
  shopEntryRef.current = shopEntryOn;
  const onEnterShopRef = useRef(onEnterShop);
  onEnterShopRef.current = onEnterShop;
  const [shopNear, setShopNear] = useState(false);
  const shopNearRef = useRef(false);
  const enterShopRef = useRef(null);
  // 처음 서는 자리 — 함께 보는 광장에서는 사람마다 조금씩 다른 자리(모두 한 점에 겹치지 않게), 아니면 늘 같은 자리
  const pos = useRef(null);
  if (pos.current === null) pos.current = returningFromHideout
    ? plazaArrival(room, arriveFrom === "shop" ? "shop" : "hideout")
    : myUid && plazaLiveConfigured() ? plazaSpawnFor(myUid, room) : { ...room.spawn };
  // 그림을 얼마나 키웠나(plazaView) · 시점(그림의 어느 자리가 창의 왼쪽 위인가, 화면 px)
  const view = useRef(plazaView(0, 0));
  const cam = useRef({ x: 0, y: 0 });
  // 광장 대화창이 맵을 가린 만큼(화면 px — 오른쪽 · 아래) — 시점이 내 캐릭터를 그 나머지의 가운데에 둡니다
  const camCover = useRef({ right: 0, bottom: 0 });
  const camAim = useCallback(() => {
    const k = view.current.scale > 0 ? view.current.scale : 1;
    return { x: pos.current.x + camCover.current.right / 2 / k, y: pos.current.y + camCover.current.bottom / 2 / k };
  }, []);
  const path = useRef([]);
  const keys = useRef(NO_KEYS());
  // 방향키로 걷다 분수에 막혔을 때 어느 쪽으로 돌고 있는지(lib/readingPlazaMap.js의 plazaStep이 적음)
  const round = useRef({ turn: 0, key: "" });
  const avoidance = useRef({});
  const walkGoal = useRef(null);
  const replanAt = useRef(0);
  const routeChanged = useRef(false);
  const announcedEnd = useRef(null);
  const pendingSpot = useRef(null);
  // 걸어가서 물을 것("seat" 내 책상을 눌렀음 · "board" 출석부를 눌렀음)
  const pendingAct = useRef(null);
  const raf = useRef(0);
  const lastTick = useRef(0);
  const movingRef = useRef(false);
  // 바라보는 쪽(down · right · up · left)과 걸은 거리 — 걷는 그림은 거리로 넘깁니다(lib/readingPlazaSprites.js)
  const facingRef = useRef("down");
  const stride = useRef(0);
  // 내 펫의 걸음(자리 · 바라보는 쪽 · 걸은 거리 · 지나온 길 — lib/readingPlazaSprites.js의 plazaPetStart). 펫이 없으면 null
  const myPet = useRef(null);
  // 함께 있는 친구들 — uid → { actor(받은 소식대로 걷는 캐릭터), pet(펫의 걸음 · 없으면 null), handle(PlazaActor), dirty,
  //   reading, room(어느 방) · seat(앉은 자리 · 자리표와 맞을 때만), heard(받은 소식 그대로) · heardAt(들은 때) }
  const cast = useRef(new Map());
  const castRefs = useRef(new Map());
  const session = useRef(null);
  // 지금 걸음(0 섬 · 1 길을 따라 · 2 방향키) · 방향키를 누른 채 제자리인 시간(초) · 친구들에게 마지막으로 알린 걸음과 그때
  const walkMode = useRef(0);
  const stuck = useRef(0);
  const told = useRef(0);
  const toldAt = useRef(0);
  const nearRef = useRef(null);
  const calm = useRef(false);
  const panelOpen = useRef(false);
  panelOpen.current = !!panel;
  // 교실 — 걸음 루프와 자판이 보는 값들
  const sittingRef = useRef(null);
  const menuRef = useRef(null);
  menuRef.current = menu;
  const hintRef = useRef(null);
  const boardX = useRef(boardMark.x);
  const portalArmed = useRef(!returningFromHideout);
  const sitFrom = useRef(null);
  const noteTimer = useRef(0);
  const seatRestored = useRef(returningFromHideout);
  const seenCall = useRef(undefined);
  // 모두 이동(선생님의 '모두 교실로 · 모두 광장으로') — 지금까지 본 신호의 '보낸 때' 가운데 가장 큰 값(화면을 열고 처음이면
  // undefined) · 옮겨 온 까닭을 알리는 한 줄을 붙들어 둘 때까지(그사이 물음표가 떠도 걷지 않음) ·
  // 쓰던 댓글이 있어 창을 닫지 않고 옮겼을 때, 창을 닫으면 띄울 한 줄 · [선생님] 단추를 다시 들을 때(그 전에 누른 것은 흘림)
  const seenMove = useRef(undefined);
  const noteHold = useRef(0);
  const lateNote = useRef("");
  const movingAll = useRef(0);
  // [학생] 모두 이동 뒤 배정 자리를 기다리는 위치와 신호({ x, y, at }). 자리표가 오면 자동으로 앉습니다.
  // 그사이 학생이 걷거나 다른 방/새 신호로 바뀌었으면 대기를 걷어, 늦게 다시 끌어오지 않습니다.
  const seatOwed = useRef(null);
  // 광장 대화 — 내가 든 대화 번호(내 자리와 함께 올림 — 친구 화면의 말풍선) · 고른 친구 · 그 머리 위 조각의 손잡이 ·
  // 걸어가서 마주 볼 사람(다 와서 그쪽을 봄) · 친구들(uid → 이름표 줄) · 대화 상태(usePlazaTalk)
  const talkKeyRef = useRef(null);
  const pickRef = useRef(null);
  pickRef.current = pick;
  const focusRef = useRef(null);
  const pendingFace = useRef(null);
  const friendMapRef = useRef(new Map());
  const talkerRef = useRef(null);
  const talkLiveRef = useRef(talkLive);
  talkLiveRef.current = talkLive;

  // 아지트의 포털로 교실에 돌아온 때 — 곧바로 방향키로 이어 걷게 무대에 초점을 둡니다(아지트의 무대가 사라져 초점이
  // 본문으로 떨어지면 무대를 한 번 눌러야 방향키가 들었습니다). 이 길에는 열려 있는 창이 없어 빼앗을 초점도 없습니다.
  useEffect(() => {
    if (returningFromHideout) stageRef.current?.focus({ preventScroll: true });
  }, [returningFromHideout]);

  // 자리표 — 선생님은 책방 페이지가 이미 받아 둔 것을, 학생은 여기서 한 장 구독합니다(반 학생에게 읽기가 열려 있음)
  useEffect(() => {
    setLayout(undefined);
    if (!classroomOn || isTeacher || !classId) return undefined;
    return subscribeStudySeatLayout(classId, "default", (doc) => setLayout(doc ?? null));
  }, [classroomOn, isTeacher, classId]);
  const seats = isTeacher ? classroom?.seatLayout?.seats : layout?.seats;
  const desks = useMemo(() => classroomDesks(seats), [seats]);
  const mySeat = isTeacher || !classroomOn ? null : classroomSeatOf(desks, myUid);
  const desksRef = useRef(desks);
  desksRef.current = desks;
  const mySeatRef = useRef(mySeat);
  mySeatRef.current = mySeat;
  const openToday = !!classroom?.openToday;
  const attended = !isTeacher && !!classroom?.attended;
  const openTodayRef = useRef(openToday);
  openTodayRef.current = openToday;
  const attendedRef = useRef(attended);
  attendedRef.current = attended;
  const classroomRef = useRef(classroom);
  classroomRef.current = classroom;

  useEffect(() => {
    setShelves(null); setError("");
    if (!classId) return undefined;
    // 익명 광장의 학생은 사본을 구독하지 않고 서버에 묻습니다(별명 · 열쇠만 받음). 선생님의 '모든 반 함께'는 함께 읽는 반들을 모아 구독합니다.
    return subscribePlazaShelves(classId, (rows) => { setShelves(rows); setError(""); },
      (e) => setError(e?.code === "permission-denied"
        ? "책 광장을 불러오지 못했어요. 선생님께 규칙이 게시되었는지 확인을 부탁해 주세요."
        : e?.message || "책 광장을 불러오지 못했어요."),
      { anon: shareAnon && !isTeacher, group: isTeacher && shareGroupKey ? shareGroupRef.current : null });
  }, [classId, shareAnon, isTeacher, shareGroupKey]);
  useEffect(() => (myUid ? subscribeMyReadingCharacter(myUid, setCharacter) : undefined), [myUid]);
  useEffect(() => {
    if (!myUid || !petOn || isTeacher) { setPetState(null); return undefined; }
    return subscribeMyReadingPet(myUid, setPetState);
  }, [myUid, petOn, isTeacher]);
  // 움직임을 줄여 달라고 한 기기에서는 시점이 미끄러지지 않고 캐릭터에 바로 붙습니다.
  // **걷는 그림은 이 설정과 상관없이 넘깁니다**(선생님 신고 — 한때 여기서 걷는 그림도 껐더니, 그 설정이 켜진 기기에서
  // 캐릭터가 발을 안 움직이고 미끄러져 다녔습니다. lib/readingPlazaSprites.js의 plazaShownFrame). calm을 걷는 그림에 다시 걸지 마세요.
  useEffect(() => {
    const query = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    if (!query) return undefined;
    const sync = () => { calm.current = query.matches; };
    sync();
    query.addEventListener?.("change", sync);
    return () => query.removeEventListener?.("change", sync);
  }, []);
  // 다른 방의 그림을 미리 받아 둡니다 — 포털에 올라섰을 때 빈 화면이 스치지 않게
  useEffect(() => {
    if (!classroomOn || typeof Image === "undefined") return;
    for (const id of ["plaza", "classroom"]) new Image().src = plazaRoomOf(id, true).art;
  }, [classroomOn]);

  const counts = useMemo(() => {
    const stall = plazaItems(shelves ?? [], { place: "stall" });
    const shelf = plazaItems(shelves ?? [], { place: "shelf" });
    return { stall: stall.week.length + stall.earlier.length, shelf: shelf.week.length + shelf.earlier.length, stallWeek: stall.week.length, shelfWeek: shelf.week.length };
  }, [shelves]);

  // 맵 아래쪽에 잠깐 뜨는 한 줄(빈 값이면 곧바로 걷음 — 앉고 일어서고 방을 옮기면 앞의 안내는 지난 말입니다)
  const say = useCallback((text) => {
    clearTimeout(noteTimer.current);
    if (!text) { setNote(null); return; }
    setNote({ text, key: Date.now() });
    noteTimer.current = setTimeout(() => setNote(null), NOTE_MS);
  }, []);
  useEffect(() => () => clearTimeout(noteTimer.current), []);

  // 지금 내 걸음 — 친구들에게 알릴 모양(lib/readingPlazaLive.js의 plazaLivePos가 받음). 길을 따라 걷는 중이면
  // '지금 자리에서 남은 길'을 줍니다(연결이 끊겼다 이어져 다시 알릴 때도 처음부터 다시 걷지 않게).
  const liveState = useCallback(() => {
    const mode = walkMode.current;
    return {
      x: pos.current.x, y: pos.current.y, path: mode === 1 ? path.current.slice() : [], mode, facing: facingRef.current,
      reading: panelOpen.current, room: hereRef.current, seat: sittingRef.current, talk: talkKeyRef.current,
    };
  }, []);
  // 친구들에게 알립니다 — 걸음마다가 아니라 걸음이 바뀔 때만(아래 tick · walkTo · 창을 여닫을 때 · 앉고 일어설 때 · 방을 옮길 때)
  const tell = useCallback((time = performance.now()) => {
    if (enteringHideout.current) return;
    const state = liveState();
    told.current = state.mode;
    toldAt.current = time;
    announcedEnd.current = state.mode === 1 ? state.path[Math.min(state.path.length, PLAZA_LIVE_PATH_MAX) - 1] ?? null : null;
    routeChanged.current = false;
    session.current?.publish(state);
  }, [liveState]);
  // ── 광장 대화(상태와 할 일 — usePlazaTalk.js) ──
  // 새 대화가 승인되면 요청한 내가 상대 곁으로 걸어가고, 무리로의 초대를 내가 승인했으면 초대한 사람 곁으로 걸어갑니다.
  // 내가 새 대화를 승인했으면 걸어올 친구 쪽으로 돌아서기만 합니다(아래 talkWalk · talkTurn).
  const talkMovesRef = useRef({ walk() {}, turn() {} });
  const talker = usePlazaTalk({
    on: talkLive, sessionRef: session, idRef: talkKeyRef, storeKey: myUid ? talkLeftKey(classId, myUid) : "",
    nameOf: (uid) => friendMapRef.current.get(uid) ?? null,
    say,
    onChange: () => tell(),
    onAccepted: ({ to, invited }) => { if (!invited) talkMovesRef.current.walk(to); },
    onJoined: ({ from, invited }) => { if (invited) talkMovesRef.current.walk(from); else talkMovesRef.current.turn(from); },
    // 새 요청이 오면 열려 있던 고르는 상자를 닫습니다 — S · C가 승인창의 것이 되게
    onAsked: () => { setPick((current) => (current?.open ? { ...current, open: false } : current)); setMenu(null); },
  });
  talkerRef.current = talker;
  // 시점을 DOM에 적습니다 — 그림을 통째로 밉니다(transform이라 다시 칠하지 않음)
  const look = useCallback(() => {
    const el = worldRef.current;
    if (el) el.style.transform = `translate3d(${-cam.current.x}px, ${-cam.current.y}px, 0)`;
  }, []);
  // 걸음을 멈춥니다(길 · 누르고 있던 방향키 · 걸어가서 하려던 일을 모두 걷음)
  const halt = useCallback(() => {
    path.current = [];
    walkGoal.current = null;
    avoidance.current = {};
    routeChanged.current = false;
    pendingSpot.current = null;
    pendingAct.current = null;
    pendingFace.current = null;
    keys.current = NO_KEYS();
    walkMode.current = 0;
  }, []);

  const openSpot = useCallback((spot) => {
    halt();
    // 여는 곳을 바라봅니다 — 책꽂이 앞에서는 뒷모습, 가판대 앞에서는 옆모습
    facingRef.current = plazaFacing(null, (spot.rect[0] + spot.rect[2]) / 2 - pos.current.x, (spot.rect[1] + spot.rect[3]) / 2 - pos.current.y);
    meRef.current?.show(facingRef.current, SPRITE_IDLE);
    setPanel({ place: spot.place });
  }, [halt]);

  // 걸음 루프를 깨우는 함수는 tick보다 먼저 쓰여야 해서(방을 옮기는 enterRoom이 부름) ref로 둡니다
  const wakeRef = useRef(() => {});
  const wake = useCallback(() => wakeRef.current(), []);

  // ── 방을 옮깁니다(포털 · 선생님의 '모두 이동') ──
  // 포털로 건너왔으면 건너온 포털의 한가운데에 서고, 그 포털을 벗어날 때까지는 다시 들어서지 않습니다.
  // 선생님이 모두를 옮겼으면(forced — { at: 서는 위치, seat: 앉을 자리, note: 알릴 한 줄, settle: 늦게 온 자리표 반영 })
  // 학생은 자기 배정 의자에 앉습니다. at는 일어설 때 돌아갈 러그 귀라 걷기 가능한지 따로 확인합니다.
  // 친구들에게는 새 방 · 새 자리를 알립니다.
  const enterRoom = useCallback((nextId, forced = null) => {
    const from = hereRef.current;
    const next = plazaRoomOf(nextId, classroomOnRef.current, hideoutEntryRef.current);
    const id = next.id;
    const spot = forced?.at && plazaWalkable(forced.at.x, forced.at.y, next) ? forced.at : null;
    const requestedSeat = classroomMoveSeat({ to: id, teacher: isTeacher, seat: forced?.seat });
    const seat = requestedSeat !== null && requestedSeat === mySeatRef.current ? CLASSROOM_SEATS[requestedSeat] : null;
    const arrival = spot ? { x: spot.x, y: spot.y } : plazaArrival(next, from);
    halt();
    seatOwed.current = null;
    hereRef.current = id;
    roomRef.current = next;
    pos.current = seat ? { x: seat.sit.x, y: seat.sit.y } : arrival;
    // 서 있는 포털(있으면) — 포털로 건너왔으면 그 포털, 옮겨진 자리가 마침 포털 위면 그 포털
    const gate = spot ? plazaPortalAt(pos.current, next, PORTAL_REARM) : next.portals.find((g) => g.to === from) ?? null;
    portalArmed.current = spot ? !gate : false;
    sitFrom.current = seat && spot ? { x: spot.x, y: spot.y } : null;
    sittingRef.current = seat?.index ?? null;
    stride.current = 0;
    round.current = { turn: 0, key: "" };
    facingRef.current = seat ? "up" : spot?.facing ?? "down";
    hintRef.current = null;
    nearRef.current = null;
    if (myPet.current) myPet.current = plazaPetStart(seat ? arrival : pos.current, facingRef.current, next);
    // 새 방에 있는 친구들은 마지막 소식에서 그동안 걸었을 만큼 가 있는 자리에 세웁니다
    const now = performance.now();
    for (const friend of cast.current.values()) {
      if (friend.room !== id) continue;
      friend.actor = plazaRemoteEnter(friend.state, now - friend.heardAt, now);
      if (friend.pet) friend.pet = plazaPetStart(friend.actor, friend.actor.facing, next);
      friend.dirty = true;
    }
    const goal = plazaCamera(view.current, camAim(), camCover.current);
    cam.current = { x: Math.round(goal.x), y: Math.round(goal.y) };
    look();
    meRef.current?.place(pos.current.x, pos.current.y);
    meRef.current?.show(facingRef.current, SPRITE_IDLE);
    if (myPet.current) meRef.current?.placePet(myPet.current.x, myPet.current.y);
    setRoomId(id);
    setSitting(seat?.index ?? null);
    setMenu(null);
    setHint(null);
    setNearId(null);
    setMarker(null);
    setWalked(false);
    setOnGate(gate?.id ?? null);
    // 늦게 온 자리표로 앉을 때(settle)는 반짝임 · 떠 있는 한 줄을 그대로 둡니다.
    if (!forced?.settle) {
      // 선생님이 옮겼으면 그 까닭을 한 줄로 — 옮겨 선 자리가 내 러그라 곧바로 물음표가 떠도 이 한 줄은 잠시 붙들어 둡니다
      noteHold.current = forced?.note ? now + NOTE_MS : 0;
      say(forced?.note ?? "");
      setWarp((n) => n + 1);
    }
    if (myUid) {
      remember("localStorage", roomKey(classId, myUid), id);
      remember("sessionStorage", seatKey(classId, myUid), seat ? `${todayDateKey()}:${seat.index}` : null);
    }
    tell(now);
    wake();
  }, [classId, myUid, isTeacher, halt, look, say, tell, wake, camAim]);

  // ── 앉기 · 다시 서기(교실) ──
  const sitDown = useCallback((quiet = false) => {
    const index = mySeatRef.current;
    if (index === null || hereRef.current !== "classroom" || sittingRef.current !== null) return;
    const seat = CLASSROOM_SEATS[index];
    // 일어설 때 돌아갈 자리 — 앉기 전에 서 있던 복도 자리
    sitFrom.current = plazaWalkable(pos.current.x, pos.current.y, roomRef.current) ? { x: pos.current.x, y: pos.current.y } : null;
    halt();
    pos.current = { x: seat.sit.x, y: seat.sit.y };
    stride.current = 0;
    facingRef.current = "up";
    sittingRef.current = index;
    setSitting(index);
    setMenu(null);
    setMarker(null);
    meRef.current?.place(seat.sit.x, seat.sit.y);
    meRef.current?.show("up", SPRITE_IDLE);
    if (myUid) remember("sessionStorage", seatKey(classId, myUid), `${todayDateKey()}:${index}`);
    tell();
    wake();
    // 출석이 이미 열려 있는데 아직 출석 전이면 — 확인하는 순간이 지난 뒤입니다
    say(!quiet && openTodayRef.current && !attendedRef.current ? "지금은 출석 확인이 지난 뒤예요. 선생님이 ‘출석시작’을 한 번 더 누르면 출석이 돼요." : "");
  }, [classId, myUid, halt, say, tell, wake]);
  const standUp = useCallback(() => {
    const index = sittingRef.current;
    if (index === null) return;
    const seat = CLASSROOM_SEATS[index];
    // 앉기 전에 서 있던 러그 위로 돌아갑니다(모르면 — 새로고침으로 앉은 채 시작했으면 — 펫이 기다리는 쪽 귀)
    const back = sitFrom.current && plazaWalkable(sitFrom.current.x, sitFrom.current.y, roomRef.current) ? sitFrom.current : classroomSeatSide(index, myPet.current).stand;
    sitFrom.current = null;
    pos.current = { x: back.x, y: back.y };
    // 일어서면 책상 쪽을 봅니다
    facingRef.current = seat.rug.x >= back.x ? "right" : "left";
    // 펫이 책상 건너편에서 기다리고 있었으면 곁으로 데려옵니다(곧게만 걸어 건너오지 못함)
    if (myPet.current && (myPet.current.x - seat.rug.x) * (back.x - seat.rug.x) < 0) {
      myPet.current = plazaPetStart(pos.current, facingRef.current, roomRef.current);
      meRef.current?.placePet(myPet.current.x, myPet.current.y);
    }
    sittingRef.current = null;
    setSitting(null);
    setMenu(null);
    meRef.current?.place(back.x, back.y);
    meRef.current?.show(facingRef.current, SPRITE_IDLE);
    if (myUid) remember("sessionStorage", seatKey(classId, myUid), null);
    say("");
    tell();
    wake();
  }, [classId, myUid, say, tell, wake]);

  // 한 프레임 — 방향키가 눌려 있으면 그쪽으로, 아니면 정해 둔 길을 따라 걷습니다. 걸은 쪽 · 걸은 거리로 걷는 그림을
  // 고르고, 펫은 지나온 길을 따라오며, 시점은 캐릭터를 조금 늦게 따라붙습니다.
  // 멈추고 펫이 곁에 서고 시점도 다 따라붙으면 되풀이를 쉽니다.
  const tick = useCallback((time) => {
    if (enteringHideout.current) { raf.current = 0; lastTick.current = 0; return; }
    const place = roomRef.current;
    const inClass = hereRef.current === "classroom";
    const seated = sittingRef.current !== null;
    const dt = Math.min(0.05, Math.max(0, (time - (lastTick.current || time)) / 1000));
    lastTick.current = time;
    const k = keys.current;
    const dx = seated ? 0 : (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const dy = seated ? 0 : (k.down ? 1 : 0) - (k.up ? 1 : 0);
    const from = pos.current;
    const people = peopleInRoom(cast.current, hereRef.current);
    const step = SPEED * dt;
    let proposed = from;
    let target = null;
    let avoiding = false;
    let blocked = false;
    if (dx || dy) {
      if (walkGoal.current) avoidance.current = {};
      path.current = [];
      walkGoal.current = null;
      pendingSpot.current = null;
      pendingAct.current = null;
      pendingFace.current = null;
      const len = Math.hypot(dx, dy);
      proposed = plazaStep(from, dx / len * step, dy / len * step, round.current, place);
    } else if (path.current.length && !seated) {
      target = path.current[0];
      const distance = Math.hypot(target.x - from.x, target.y - from.y);
      if (distance <= step) {
        proposed = { x: target.x, y: target.y };
      } else {
        proposed = { x: from.x + (target.x - from.x) / distance * step, y: from.y + (target.y - from.y) / distance * step };
      }
    }
    if (!seated && (dx || dy || target)) {
      const waitingPortal = target && walkGoal.current?.portal
        && Math.hypot(from.x - walkGoal.current.point.x, from.y - walkGoal.current.point.y) <= PLAZA_AVATAR_SEPARATION + 8
        && people.some((p) => plazaPortalAt(p, place)
          && Math.hypot(p.x - from.x, p.y - from.y) <= PLAZA_AVATAR_SEPARATION + 6
          && Math.hypot(p.x - walkGoal.current.point.x, p.y - walkGoal.current.point.y) < PLAZA_AVATAR_SEPARATION);
      let next = waitingPortal ? { ...from, avoiding: true, blocked: true }
        : plazaAvoidStep(from, proposed, { peers: people, memo: avoidance.current, room: place, id: myUid, goal: target, maxStep: step });
      // Keep an interaction pending if a crowd fills its whole usable range.
      // Circling forever or silently finishing too far away would lose the A action.
      const enteringOverlap = people.some((p) => Math.hypot(p.x - from.x, p.y - from.y) < PLAZA_AVATAR_SEPARATION - .001);
      if (target && walkGoal.current?.waiting && next.avoiding && !enteringOverlap) next = { ...from, avoiding: true, blocked: true };
      pos.current = { x: next.x, y: next.y };
      avoiding = next.avoiding;
      blocked = next.blocked;
      // A* is only retried after a real obstruction, at most once per600ms.
      // Per-frame steering keeps its chosen side without rebuilding the map.
      const destinationOccupied = target && walkGoal.current && people.some((p) =>
        Math.hypot(p.x - walkGoal.current.point.x, p.y - walkGoal.current.point.y) < PLAZA_AVATAR_SEPARATION + 4
        || Math.hypot(p.x - target.x, p.y - target.y) < PLAZA_AVATAR_SEPARATION + 4);
      if (target && (blocked || (avoiding && destinationOccupied)) && !waitingPortal && walkGoal.current && time - replanAt.current >= 600) {
        replanAt.current = time;
        const intent = walkGoal.current;
        // 광장 대화 — 가는 동안 곁 자리에 다른 친구가 섰으면, 그 자리 언저리에서 멈추지 않고 상대 곁의 빈 자리를 새로 고릅니다
        let aim = intent.point;
        const partner = intent.talk && pendingFace.current ? cast.current.get(pendingFace.current) : null;
        if (partner && partner.room === hereRef.current) {
          const others = [];
          for (const [id, friend] of cast.current) if (id !== pendingFace.current && friend.room === hereRef.current) others.push(restOf(friend.actor));
          const spot = plazaTalkSpot({ target: restOf(partner.actor), mover: pos.current, room: place, others, seat: partner.seat });
          if (spot) aim = { x: spot.x, y: spot.y };
        }
        const plan = routeAroundPeople(pos.current, aim, people, place, {
          seat: intent.act === "seat" ? mySeatRef.current : null, portal: intent.portal, spot: intent.spot, board: intent.act === "board", talk: intent.talk,
        });
        if (plan.route.length) {
          path.current = plan.route;
          intent.waiting = plan.waiting;
          if (!intent.portal && !plan.waiting) intent.point = { ...plan.route[plan.route.length - 1] };
          routeChanged.current = true;
        }
      }
      // Consume only points actually reached after avoidance. In particular a
      // detour must not accidentally finish a seat, shelf or portal action.
      while (path.current.length && samePoint(pos.current, path.current[0])) {
        const reached = path.current.shift();
        if (samePoint(reached, announcedEnd.current) && path.current.length) routeChanged.current = true;
      }
      if (!path.current.length && !dx && !dy) walkGoal.current = null;
    }
    const mx = pos.current.x - from.x;
    const my = pos.current.y - from.y;
    const moved = Math.hypot(mx, my);
    const walking = moved > 0.01;
    const me = meRef.current;
    if (moved > 0.01 || dt === 0) me?.place(pos.current.x, pos.current.y);
    // 바라보는 쪽 — 움직인 쪽으로. 방향키를 눌렀는데 막혀서 못 움직였으면 누른 쪽을 봅니다. 앉아 있으면 칠판 쪽.
    if (seated) facingRef.current = "up";
    else if (moved > 0.01) facingRef.current = plazaFacing(facingRef.current, mx, my);
    else if (dx || dy) facingRef.current = plazaFacing(facingRef.current, dx, dy);

    // 포털 — 발이 안쪽에 들어서면 그 방으로 옮겨 갑니다. 방금 건너온 포털은 벗어난 뒤에야 다시 듣습니다.
    if (!seated && place.portals.length) {
      if (!portalArmed.current) {
        if (!plazaPortalAt(pos.current, place, PORTAL_REARM)) { portalArmed.current = true; setOnGate(null); }
      } else {
        const gate = plazaPortalAt(pos.current, place);
        // 다른 곳으로 가는 길에 포털 위를 지나는 것은 건너가지 않습니다 — 포털로 가려고 누른 길 · 방향키로 들어섬 · 그 위에 멈춤만 건넙니다
        // (교실 포털이 마당 안쪽 · 소품 상점 옆에 있어, 상점이나 가판대를 눌러 걷다가 교실로 넘어가던 것을 막음)
        const passing = !!gate && !dx && !dy && path.current.length > 0 && !!walkGoal.current && !walkGoal.current.portal;
        if (gate && !passing) {
          raf.current = 0;
          lastTick.current = 0;
          movingRef.current = false;
          if (gate.to === "hideout") {
            // 개인 방에 있는 동안 교실 자리·걸음을 보내지 않습니다. 부모가 개인 화면을 세우고 무대를 내립니다.
            // 현재 권한과 콜백을 다시 보므로 설정을 끈 순간의 오래된 입력으로 들어가지 않습니다.
            if (hideoutEntryRef.current && typeof onEnterHideoutRef.current === "function") {
              enteringHideout.current = true;
              portalArmed.current = false;
              halt();
              // 아지트는 혼자 있는 방 — 광장 대화에서 나오고 요청을 닫은 뒤 연결을 놓습니다
              talkerRef.current?.shutdown();
              session.current?.close();
              session.current = null;
              if (myUid) remember("sessionStorage", seatKey(classId, myUid), null);
              onEnterHideoutRef.current(hereRef.current);
            }
          } else enterRoom(gate.to);
          return;
        }
      }
    }

    const near = plazaSpotNear(pos.current, PLAZA_NEAR, place)?.id ?? null;
    if (near !== nearRef.current) { nearRef.current = near; setNearId(near); }
    // 'A 또는 눌러서 들어가기'는 문 앞에 **서 있을 때**만 — 건물을 눌러 들어가려고 걸어오는 중(pendingAct 'shop')에는 띄우지 않습니다.
    // 걸어오다 문 앞 범위에 들어선 순간 떴다가 다 오자마자 상점으로 들어가 1초도 안 되게 번쩍였습니다(선생님 신고 · 2026년 12월).
    const atShop = !!plazaShopNear(pos.current, place) && pendingAct.current !== "shop";
    if (atShop !== shopNearRef.current) { shopNearRef.current = atShop; setShopNear(atShop); }
    // 교실 — 지금 A를 누르면 물을 것이 있는가(내 자리의 러그 위 · 앉아 있음 · 출석부 앞)
    let ask = null;
    if (inClass) {
      if (isTeacher) ask = classroomAtBoard(pos.current) ? "board" : null;
      else if (seated || (mySeatRef.current !== null && classroomNearSeat(pos.current, mySeatRef.current))) ask = "seat";
    }
    if (ask !== hintRef.current) {
      hintRef.current = ask;
      setHint(ask);
      // 물을 것이 생겼으면(러그에 올라섬 · 출석부 앞에 섬) '어디로 가라'던 한 줄은 걷습니다.
      // 선생님이 방금 옮겨 놓아 뜬 한 줄('선생님이 모두를 교실로 불렀어요')은 잠시 그대로 둡니다 — 옮겨 선 자리가 내 러그입니다.
      if (ask && time >= noteHold.current) say("");
    }
    if (ask === "board") {
      const mark = classroomBoardMark(pos.current);
      if (mark.x !== boardX.current) { boardX.current = mark.x; setBoardMark(mark); }
    }
    // 고르는 중에 걸어 나가면(또는 물을 것이 없어지면) 단추를 걷습니다
    if (menuRef.current && (!ask || (moved > 0.5 && !seated))) setMenu(null);

    const active = walking || dx !== 0 || dy !== 0 || (path.current.length > 0 && !seated);
    if (active !== movingRef.current) {
      movingRef.current = active;
      if (active) {
        setWalked(true);
        stride.current = 0;
      } else setMarker(null);
    }
    // 걷는 그림 — 걸은 거리로 넘깁니다. 멈추면 그쪽을 본 채 선 그림.
    stride.current = walking ? stride.current + moved : 0;
    me?.show(facingRef.current, plazaShownFrame(walking, stride.current));
    if (!path.current.length && !dx && !dy && !seated) {
      if (pendingSpot.current) {
        const spot = pendingSpot.current;
        pendingSpot.current = null;
        if (Math.hypot(pos.current.x - spot.stand.x, pos.current.y - spot.stand.y) <= PLAZA_NEAR) openSpot(spot);
      } else if (pendingAct.current) {
        // 내 책상 · 출석부를 눌러 걸어왔습니다 — 다 왔으면 고르는 단추를 엽니다
        const want = pendingAct.current;
        pendingAct.current = null;
        // 상점 건물을 눌러 걸어왔습니다 — 문 앞에 다 왔으면 들어갑니다
        if (want === "shop") { if (plazaShopNear(pos.current, place)) enterShopRef.current?.(); }
        else if (want === ask) setMenu(want === "board" ? { kind: "board", x: pos.current.x } : { kind: "sit" });
      } else if (pendingFace.current) {
        // 광장 대화 — 대화 상대 곁에 다 왔습니다. 상대를 봅니다(아래에서 '섰다'와 함께 친구들에게 알림)
        const friend = cast.current.get(pendingFace.current);
        pendingFace.current = null;
        if (friend && friend.room === hereRef.current) {
          facingRef.current = plazaFacing(null, friend.actor.x - pos.current.x, friend.actor.y - pos.current.y);
          me?.show(facingRef.current, SPRITE_IDLE);
        }
      }
    }

    // 친구들에게 알리기 — 방향키로 걷는 동안은 0.3초에 한 번 지금 자리를, 멈추면 한 번(누른 곳으로 걷기는 walkTo가 알림).
    // 방향키를 누른 채 막혀 있으면 선 것으로 봅니다(누른 쪽을 본 채 — 받는 쪽도 그렇게 그림).
    if (dx || dy) stuck.current = moved > 0.01 ? 0 : stuck.current + dt;
    else stuck.current = 0;
    // A click detour uses the existing position-update mode while sidestepping;
    // observers must not keep extrapolating the old straight path through peers.
    // An occupied passage reports a stop, then reannounces the route on resume.
    const mode = dx || dy ? (stuck.current > STUCK_S ? 0 : 2) : path.current.length && !seated ? (blocked ? 0 : avoiding ? 2 : 1) : 0;
    walkMode.current = mode;
    const due = time - toldAt.current >= PLAZA_LIVE_KEY_MS;
    if (mode === 2 ? due || ((dx || dy) && told.current !== 2)
      : mode === 1 ? due && (told.current !== 1 || routeChanged.current)
        : told.current !== 0) tell(time);

    // 펫 — 걷는 동안은 캐릭터가 지나온 길을 조금 뒤에서, 멈추면 곁자리로 옵니다(lib/readingPlazaSprites.js의 plazaPetFollow).
    // 주인이 자리에 앉아 있는 동안에는 그 책상의 러그 귀에서 기다립니다(책상이 한 줄씩이라 양옆이 복도 — 펫이 있는 쪽으로.
    // 반대쪽은 책상에 막혀 곧게는 못 갑니다).
    let petBusy = false;
    const pet = myPet.current;
    if (pet) {
      const stay = seated ? classroomSeatSide(sittingRef.current, pet).pet : null;
      const step = plazaPetFollow(pet, { x: pos.current.x, y: pos.current.y, facing: facingRef.current }, dt, { active, moved, from, room: place, stay });
      petBusy = step.busy;
      if (step.walking || dt === 0) me?.placePet(pet.x, pet.y);
      // 알(과 걷는 그림이 없는 펫)은 걷는 동안 통통 뜁니다 — PlazaActor가 CSS로
      me?.showPet(pet.facing, plazaShownFrame(step.walking, pet.stride, PET_STRIDE), step.walking);
    }

    // 함께 있는 친구들(나와 같은 방에 있는 사람만) — 받은 소식대로 걷습니다. 펫은 내 펫과 같은 셈으로 그 뒤를 따릅니다.
    let castBusy = false;
    for (const [uid, friend] of cast.current) {
      if (friend.room !== hereRef.current) continue;
      const actor = friend.actor;
      const handle = friend.handle;
      const fresh = friend.dirty && !!handle;
      const was = { x: actor.x, y: actor.y };
      const sat = friend.seat !== null;
      // 앉아 있는 친구는 걷지 않습니다(의자에 앉아 칠판 쪽을 봄)
      const obstacles = people.filter((p) => p.uid !== uid);
      if (!seated) obstacles.push({ uid: myUid, ...pos.current, moving: walking });
      const step = sat ? { moved: 0, walking: false, busy: false } : plazaRemoteStep(actor, dt, time, {
        peers: obstacles, memo: friend.avoidance ??= {}, room: place, id: uid,
      });
      // Later actors in this frame must avoid the already drawn new position,
      // not the old snapshot. Otherwise two received movers can both advance
      // into the same small gap on a third observer's screen.
      const drawn = people.find((p) => p.uid === uid);
      if (drawn) { drawn.x = actor.x; drawn.y = actor.y; drawn.moving = step.walking && actor.queue.length > 0; }
      if (handle && (fresh || step.moved > 0.01)) handle.place(actor.x, actor.y);
      handle?.show(sat ? "up" : actor.facing, plazaShownFrame(step.walking, actor.stride));
      // 이번에 걸었으면 한 프레임 더 — 다 와서 선 자세로 바꿔 그린 뒤에 쉽니다
      if (step.busy || step.moved > 0.01) castBusy = true;
      if (friend.pet) {
        const hop = plazaPetFollow(friend.pet, actor, dt, { active: step.walking, moved: step.moved, from: was, room: place, stay: sat ? classroomSeatSide(friend.seat, friend.pet).pet : null });
        if (handle && (fresh || hop.walking)) handle.placePet(friend.pet.x, friend.pet.y);
        handle?.showPet(friend.pet.facing, plazaShownFrame(hop.walking, friend.pet.stride, PET_STRIDE), hop.walking);
        if (hop.busy) castBusy = true;
      }
      if (fresh) friend.dirty = false;
    }
    // 광장 대화 — 고른 친구의 머리 위 조각('A' · 고르는 상자)이 친구를 따라갑니다
    const picked = pickRef.current;
    if (picked) {
      const friend = cast.current.get(picked.uid);
      if (friend && friend.room === hereRef.current) focusRef.current?.place(friend.actor.x, friend.actor.y);
    }

    // 시점 — 따라붙는 중이면 한 프레임 더. 다 왔으면 정수 px에 맞춰 멈춥니다(이름표 글자가 흐려지지 않게).
    const goal = plazaCamera(view.current, camAim(), camCover.current);
    const ease = calm.current ? 1 : 1 - Math.exp(-dt / CAM_EASE);
    cam.current = { x: cam.current.x + (goal.x - cam.current.x) * ease, y: cam.current.y + (goal.y - cam.current.y) * ease };
    const trailing = Math.abs(goal.x - cam.current.x) > 0.5 || Math.abs(goal.y - cam.current.y) > 0.5;
    if (active || trailing || petBusy || castBusy) raf.current = requestAnimationFrame(tick);
    else {
      cam.current = { x: Math.round(goal.x), y: Math.round(goal.y) };
      raf.current = 0;
      lastTick.current = 0;
    }
    look();
  }, [isTeacher, enterRoom, halt, myUid, classId, look, openSpot, say, tell, camAim]);

  useLayoutEffect(() => {
    wakeRef.current = () => {
      if (enteringHideout.current) return;
      if (!raf.current) { lastTick.current = 0; raf.current = requestAnimationFrame(tick); }
    };
  }, [tick]);

  useEffect(() => () => { if (raf.current) cancelAnimationFrame(raf.current); raf.current = 0; }, []);

  // ── 함께 있는 친구들 ──
  // 광장 탭을 연 동안만 잇습니다(나가면 놓음). 소식은 네 가지 — 들어옴 · 이름표가 바뀜(펫이 자람) · 걸음 · 나감.
  // 자리와 걸음은 cast(ref)에 두고 걸음 루프가 그리며, 상태(friends)는 누가 어느 방 · 어느 자리에 있는지 · 이름표만 듭니다.
  // 앉았다는 소식은 **그 책상이 자리표에서 그 친구의 것일 때만** 믿습니다(남의 의자에 앉아 보이지 않게) — 믿으면 의자의 자리로 고쳐 둡니다.
  const settle = useCallback((uid, state) => {
    const seat = state.room === "classroom" && state.seat !== null && desksRef.current[state.seat] === uid ? state.seat : null;
    const fixed = seat !== null
      ? { ...state, x: CLASSROOM_SEATS[seat].sit.x, y: CLASSROOM_SEATS[seat].sit.y, mode: 0, path: [], facing: "up", seat }
      : { ...state, seat: null };
    return { seat, fixed };
  }, []);
  useEffect(() => {
    if (!classId || !myUid) return undefined;
    const members = cast.current;
    const attaches = castRefs.current;
    const roomFor = (id) => plazaRoomOf(id, classroomOnRef.current);
    // 광장 대화의 소식 — 늘 같은 묶음(usePlazaTalk). 반 설정을 꺼 둔 반에서도 받는 요청함 하나만 듣습니다(화면이 걸러 냄)
    const talkHandlers = talkerRef.current?.handlers;
    const joined = joinPlazaLive(classId, { uid: myUid, teacher: isTeacher, classroom: classroomOn }, {
      current: liveState,
      talk: talkHandlers,
      // 자리에 앉아 있는 동안은 가만히 있어도 연결을 놓지 않습니다(선생님이 출석을 확인할 때 앉아 있는 모습이 보여야 함)
      keep: () => sittingRef.current !== null,
      onJoin(uid, who, state, ageMs) {
        const now = performance.now();
        const { seat, fixed } = settle(uid, state);
        const actor = plazaRemoteEnter(fixed, ageMs, now);
        const friend = {
          actor, pet: who.pet ? plazaPetStart(actor, actor.facing, roomFor(state.room)) : null, handle: members.get(uid)?.handle ?? null, dirty: true,
          reading: state.reading, room: state.room, seat, state: fixed, heard: state, heardAt: now - ageMs, talk: state.talk ?? null,
        };
        members.set(uid, friend);
        setFriends((list) => [...list.filter((f) => f.uid !== uid), friendRow(uid, who, friend)]);
        wake();
      },
      onWho(uid, who) {
        const friend = members.get(uid);
        if (!friend) return;
        if (!who.pet) friend.pet = null;
        else if (!friend.pet) friend.pet = plazaPetStart(friend.actor, friend.actor.facing, roomFor(friend.room));
        friend.dirty = true;
        setFriends((list) => list.map((f) => (f.uid === uid ? friendRow(uid, who, friend) : f)));
        wake();
      },
      onMove(uid, state) {
        const friend = members.get(uid);
        if (!friend) return;
        const now = performance.now();
        const { seat, fixed } = settle(uid, state);
        const moved = friend.room !== state.room;
        friend.state = fixed;
        friend.heard = state;
        friend.heardAt = now;
        if (!moved && state.room === hereRef.current) {
          plazaRemoteHear(friend.actor, fixed, now, roomRef.current);
          friend.dirty = true;
        }
        else {
          // 방을 옮겼거나, 내가 보지 않는 방에 있습니다 — 걸어가지 않고 그 자리에 곧바로 세웁니다
          friend.actor = plazaRemoteEnter(fixed, 0, now);
          if (moved && friend.pet) friend.pet = plazaPetStart(friend.actor, friend.actor.facing, roomFor(state.room));
          friend.dirty = true;
        }
        // 자리에서 일어선 친구 — 펫이 책상 건너편에서 기다리고 있었으면 곁으로 데려옵니다(곧게만 걸어 건너오지 못함)
        if (!moved && friend.seat !== null && seat === null && friend.pet) {
          const desk = CLASSROOM_SEATS[friend.seat].rug.x;
          if ((friend.pet.x - desk) * (friend.actor.x - desk) < 0) { friend.pet = plazaPetStart(friend.actor, friend.actor.facing, roomRef.current); friend.dirty = true; }
        }
        const talk = state.talk ?? null;
        if (moved || friend.seat !== seat || friend.reading !== state.reading || friend.talk !== talk) {
          friend.room = state.room;
          friend.seat = seat;
          friend.reading = state.reading;
          friend.talk = talk;
          setFriends((list) => list.map((f) => (f.uid === uid ? { ...f, reading: state.reading, room: state.room, seat, talk } : f)));
        }
        // 고른 친구가 다른 방으로 갔으면 고르기를 걷습니다
        if (moved && pickRef.current?.uid === uid && state.room !== hereRef.current) setPick(null);
        wake();
      },
      onLeave(uid) {
        members.delete(uid);
        attaches.delete(uid);
        setFriends((list) => list.filter((f) => f.uid !== uid));
        if (pickRef.current?.uid === uid) setPick(null);
        wake();
      },
      onStatus(status, why) {
        setLive({ status, why: why || "" });
        // 이어졌으면 — 쉬는 동안 못 보낸 '나가기'를 보내고, 처음이면 내가 든 대화를 되찾습니다
        if (status === "live") talkerRef.current?.onLive();
      },
    });
    session.current = joined;
    return () => {
      // 광장 탭을 나갑니다 — 대화에서 나오고 요청을 닫은 뒤 연결을 놓습니다(선생님 결정 — 나가면 대화도 나감)
      talkerRef.current?.shutdown();
      session.current = null;
      joined.close();
      members.clear();
      attaches.clear();
      setFriends([]);
      setLive({ status: "off", why: "" });
    };
  }, [classId, myUid, isTeacher, classroomOn, liveState, settle, wake]);
  // '내 프로필'에서 캐릭터를 바꾸면(상단바가 저장을 마치고 알림 — 학생 · 선생님) 입장권을 곧바로 새로 받습니다 —
  // 친구들 화면에도 새 캐릭터가 가게(내 화면의 내 캐릭터는 프로필 구독으로 이미 바뀜 · lib/plazaLiveSession.js의 refresh).
  useEffect(() => {
    const changed = () => session.current?.refresh?.();
    window.addEventListener("reading-character-change", changed);
    return () => window.removeEventListener("reading-character-change", changed);
  }, []);
  // 자리표가 (늦게) 오거나 바뀌면 — 친구들이 앉았다는 소식을 다시 맞춰 봅니다
  useEffect(() => {
    const now = performance.now();
    const changed = new Map();
    for (const [uid, friend] of cast.current) {
      const { seat, fixed } = settle(uid, friend.heard);
      if (seat === friend.seat) continue;
      friend.seat = seat;
      friend.state = fixed;
      friend.actor = plazaRemoteEnter(fixed, 0, now);
      friend.dirty = true;
      changed.set(uid, seat);
    }
    if (!changed.size) return;
    setFriends((list) => list.map((f) => (changed.has(f.uid) ? { ...f, seat: changed.get(f.uid) } : f)));
    wake();
  }, [desks, settle, wake]);
  // 친구 캐릭터의 DOM이 서면(PlazaActor의 손잡이) 지금 자리에 놓습니다 — 사람마다 늘 같은 함수(다시 그릴 때마다 뗐다 붙이지 않게)
  const castRef = useCallback((uid) => {
    let attach = castRefs.current.get(uid);
    if (!attach) {
      attach = (handle) => {
        const friend = cast.current.get(uid);
        if (!friend) return;
        friend.handle = handle;
        if (handle) { friend.dirty = true; wake(); }
      };
      castRefs.current.set(uid, attach);
    }
    return attach;
  }, [wake]);
  // 창(가판대 · 책꽂이)을 여닫으면 '글을 읽는 중'이 바뀝니다 — 친구들에게 알립니다
  const reading = !!panel;
  useEffect(() => { tell(); }, [reading, tell]);

  // ── 교실의 사정이 바뀌면 ──
  // 교실을 끈 반이 되었는데 교실에 있으면 광장으로 나옵니다.
  useEffect(() => {
    if (!classroomOn && roomId === "classroom") enterRoom("plaza");
  }, [classroomOn, roomId, enterRoom]);
  // 방의 바닥이 달라졌으면(교실을 켜고 꺼 광장의 문이 생기고 사라짐) 바닥이 아닌 곳에 서 있지 않게 옮깁니다.
  useEffect(() => {
    if (sittingRef.current !== null || plazaWalkable(pos.current.x, pos.current.y, room)) return;
    pos.current = plazaNearest(pos.current.x, pos.current.y, room);
    path.current = [];
    meRef.current?.place(pos.current.x, pos.current.y);
    wake();
  }, [room, wake]);
  // 내 자리가 (늦게) 정해지거나 바뀌면 — 앉아 있던 자리가 더는 내 자리가 아니면 일어서고, 이 탭에서 앉아 있었으면 다시 앉습니다.
  useEffect(() => {
    if (isTeacher || !classroomOn || layout === undefined) return;
    if (sittingRef.current !== null && sittingRef.current !== mySeat) standUp();
    if (!seatRestored.current) {
      seatRestored.current = true;
      if (here === "classroom" && mySeat !== null && myUid && recall("sessionStorage", seatKey(classId, myUid)) === `${todayDateKey()}:${mySeat}`) sitDown(true);
    }
    // 모두 이동 때 자리표/배정을 아직 못 받은 학생은, 같은 신호를 따르는 동안 걷지 않았다면 배정 즉시 앉습니다.
    const owed = seatOwed.current;
    if (owed) {
      const waiting = hereRef.current === "classroom" && classroomRef.current?.moveTo === "classroom"
        && !classroomRef.current?.moveWaiting && Number(classroomRef.current?.moveAt) === owed.at && sittingRef.current === null && !path.current.length
        && pos.current.x === owed.x && pos.current.y === owed.y;
      if (!waiting || mySeat !== null) seatOwed.current = null;
      if (waiting && mySeat !== null) {
        enterRoom("classroom", { at: classroomMoveSpot({ to: "classroom", seat: mySeat, uid: myUid }), seat: mySeat, settle: true });
      }
    }
    wake();
  }, [isTeacher, classroomOn, layout, mySeat, here, classId, myUid, sitDown, standUp, wake, enterRoom]);
  // 선생님의 '모두 이동'(모두 교실로 · 모두 광장으로) — 신호(어느 방으로 · 보낸 때)를 보고 그 방으로 옮깁니다.
  // 학생 화면도, 단추를 누른 선생님 자신의 화면도 같은 길입니다(lib/readingClassroom.js의 classroomMoveCall).
  // **여기 오는 신호는 알림과 10초 카운트다운을 다 센 뒤의 것**입니다(책방 페이지가 lib/classroomMoveStore.js에서 내놓인
  // 것만 넘김 — 세는 동안에는 아무도 옮기지 않습니다).
  //   · 보는 동안 새 신호가 오면 곧바로(기기 시계를 보지 않음). 교실에서는 서 있는 학생도 자기 자리에 앉습니다.
  //   · 무대가 설 때 이미 있던 신호는 이 기기가 아직 따르지 않았을 때만 —
  //       이 화면이 지켜보는 동안 온 신호(moveTick — 다른 화면에서 막 데려와 무대가 지금 선 학생)는 시계를 보지 않고,
  //       화면을 열었을 때 이미 있던 신호는 한 시간 안의 것만(늦게 들어온 학생).
  //     책꽂이에서 '광장에서 보기'로 넘어온 화면(initialBook)은 그 책을 보러 온 것이라 처음에는 옮기지 않습니다.
  //   · 가판대 · 책꽂이 창을 열어 둔 학생 — 쓰던 댓글이 없으면 창을 닫고, 있으면 창은 둔 채 방만 옮깁니다(글이 날아가지 않게.
  //     창을 닫으면 옮겨 온 방이 보이고 그때 한 줄이 뜹니다).
  // 그리기 전에 맞춥니다(useLayoutEffect) — 화면을 열 때 옛 방이 한 번 보였다가 바뀌지 않게.
  const moveTo = classroom?.moveTo ?? null;
  const moveAt = Number(classroom?.moveAt) || 0;
  const moveTick = Number(classroom?.moveTick) || 0;
  const moveWaiting = !!classroom?.moveWaiting;
  useLayoutEffect(() => {
    // 지금까지 본 '보낸 때' 가운데 가장 큰 값을 기억합니다 — 값이 잠깐 비었다 돌아와도 새 신호로 보지 않게
    const prev = seenMove.current;
    seenMove.current = Math.max(prev ?? 0, moveAt);
    if (seatOwed.current && (moveWaiting || moveTo !== "classroom" || seatOwed.current.at !== moveAt)) seatOwed.current = null;
    if (!classroomOn || !myUid) return;
    if (prev === undefined && initialBook) return;
    const seen = prev === undefined ? Number(recall("localStorage", moveKey(classId, myUid))) || 0 : 0;
    // 이 화면이 지켜보는 동안 온 신호인가 — 내놓은 지 한 시간 안일 때만(이 기기 안에서의 차이라 시계가 틀려도 됨)
    const sinceTick = Date.now() - moveTick;
    const live = moveTick > 0 && sinceTick <= CLASSROOM_MOVE_LATE_MS && sinceTick > -CLASSROOM_MOVE_LATE_MS;
    const target = classroomMoveCall({ prev, to: moveTo, at: moveAt, seen, now: Date.now(), live });
    if (!target) return;
    remember("localStorage", moveKey(classId, myUid), String(moveAt));
    // 광장 대화도 닫습니다 — 대화 · 보낸 요청 · 받은 요청(선생님 결정 — 이동과 함께 대화도 닫힘)
    const talkClosed = talkerRef.current?.endAll() ?? false;
    setPick(null);
    const seat = classroomMoveSeat({ to: target, teacher: isTeacher, seat: mySeatRef.current });
    if (target === hereRef.current && (isTeacher || target !== "classroom" || (seat !== null && sittingRef.current === seat))) {
      if (talkClosed) say("선생님이 모두를 불러 대화가 닫혔어요.");
      // [선생님] 지금 있는 방으로 불렀을 때 — 방금 누른 신호에만 한 줄(다른 곳의 학생이 이리로 옴)
      else if (isTeacher && (prev !== undefined || live)) say(GATHER_HERE[target]);
      return;
    }
    // 알리는 한 줄 — 학생에게는 옮겨 온 까닭을, 선생님에게는(방금 눌렀을 때만) 누가 함께 옮겨 오는지를
    const baseNote = !isTeacher ? GATHER_NOTE[target] : prev !== undefined || live ? GATHER_DONE[target] : "";
    const note = talkClosed ? `${baseNote ? `${baseNote} ` : ""}대화는 닫혔어요.` : baseNote;
    // 쓰던 댓글이 있는 창은 닫지 않습니다(창 안의 글 칸에 글이 들어 있는가 — 창은 이 화면에 하나뿐)
    const drafting = panelOpen.current && typeof document !== "undefined"
      && [...document.querySelectorAll(".plaza-panel textarea")].some((el) => el.value.trim());
    if (panelOpen.current && !drafting) setPanel(null);
    lateNote.current = drafting ? note : "";
    enterRoom(target, {
      at: classroomMoveSpot({ to: target, teacher: isTeacher, seat: mySeatRef.current, uid: myUid }),
      seat,
      note: drafting ? "" : note,
    });
    // 배정을 모르면 우선 뒤쪽에서 기다립니다. 배정이 오면 위 효과가 같은 신호의 대기만 이어받습니다.
    seatOwed.current = !isTeacher && target === "classroom" && seat === null ? { ...pos.current, at: moveAt } : null;
  }, [moveTo, moveAt, moveTick, moveWaiting, classroomOn, classId, myUid, isTeacher, initialBook, enterRoom, say]);
  // [선생님] 맵 위의 '모두 교실로 · 모두 광장으로' — 신호를 적습니다. 반의 모든 화면에 알림과 10초 카운트다운이 뜨고,
  // 다 세면 모두(선생님 자신도) 그 신호를 따라 옮겨 갑니다 — 위.
  //   · **세는 동안에는 듣지 않습니다**(moveWaiting — 단추가 쉼). 거두려면 화면 위 알림 띠의 '취소'.
  //   · 누른 뒤 잠깐(GATHER_GAP_MS)도 다시 눌러도 듣지 않습니다 — 누른 값이 이 화면에 닿아 '세는 중'이 되기 전의 틈에
  //     두 번 눌리면(더블클릭 · Enter를 누른 채) 신호가 두 번 나갑니다. 저장이 끝나기를 기다리는 잠금이 아니라 시간으로
  //     막습니다 — 연결이 끊긴 동안에는 저장이 끝나지 않아 단추가 죽은 채 남습니다.
  //   · 누르고 나면 초점을 무대로 돌려 곧바로 방향키 · A로 움직일 수 있게 합니다(단추에 초점이 남으면 Enter · Space가
  //     다시 단추를 누릅니다).
  const moveAll = useCallback((room) => {
    const send = classroomRef.current?.onMoveAll;
    const now = performance.now();
    if (!send || classroomRef.current?.moveWaiting || now < movingAll.current) return;
    movingAll.current = now + GATHER_GAP_MS;
    stageRef.current?.focus({ preventScroll: true });
    // room — 누른 단추의 방. 지금 있는 방을 눌러도 됩니다(다른 곳에 있는 학생을 이리로 부름)
    Promise.resolve(send(room === "plaza" ? "plaza" : "classroom")).catch(() => {});
  }, []);
  // [학생] 선생님의 출석 확인 — 반 문서의 '확인한 때'가 바뀌는 것을 본 순간 제자리에 앉아 있으면 출석을 남깁니다.
  // 화면을 열고 처음 본 값은 기준일 뿐입니다(그 뒤에 들어온 학생은 그때 접속하지 않은 학생 — lib/readingClassroom.js).
  const rollCall = classroom?.rollCall ?? null;
  useEffect(() => {
    const prev = seenCall.current;
    seenCall.current = rollCall;
    if (isTeacher || !classroomOn) return;
    if (classroomRollCall({ prev, call: rollCall, openToday: openTodayRef.current, seated: sittingRef.current !== null, attended: attendedRef.current })) {
      classroomRef.current?.onAttend?.();
    }
  }, [rollCall, isTeacher, classroomOn]);

  // 무대의 크기 — 탭 바로 아래부터 화면 바닥까지를 맵이 채웁니다(선생님 요청).
  // 책방 본문은 제 안에서 구르는 칸(.books-main)이라 CSS만으로는 '남은 높이'를 모릅니다. 그 칸의 높이에서 무대 위쪽까지의
  // 거리와 무대 아래에 남는 것(책 나눔 틀 · 본문 칸의 아래 여백 — 무대 크기와 무관한 값)을 빼서 정합니다.
  // 창이 아주 낮으면 STAGE_MIN_H까지만 줄고 나머지는 구릅니다. 그리기 전에 재야 처음부터 제 크기로 섭니다(useLayoutEffect).
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const scroller = plazaScroller(wrap);
    // 구르는 칸(없으면 본문 main)의 바로 아래 자식 가운데 무대를 품은 것 — 책 나눔 틀(교사 화면은 명단까지 품은 틀)
    const frame = scroller ?? wrap.closest("main") ?? document.body;
    let top = wrap;
    while (top.parentElement && top.parentElement !== frame && top.parentElement !== document.body) top = top.parentElement;
    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      const left = stageRoom(wrap, scroller);
      const below = Math.max(0, top.getBoundingClientRect().bottom - rect.bottom) + (parseFloat(getComputedStyle(frame).paddingBottom) || 0);
      const next = { w: Math.ceil(rect.width), h: Math.max(STAGE_MIN_H, Math.floor(left - below)) };
      setSize((current) => (current && current.w === next.w && current.h === next.h ? current : next));
    };
    measure();
    window.addEventListener("resize", measure);
    // 옆 패널을 접고 펴면 폭이, 위에 알림 줄이 생기면 무대의 자리가 바뀝니다 — 틀 · 무대 칸 · 구르는 칸을 함께 지켜봅니다.
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (observer) {
      observer.observe(wrap);
      if (top !== wrap) observer.observe(top);
      if (scroller) observer.observe(scroller);
    }
    return () => { window.removeEventListener("resize", measure); observer?.disconnect(); };
  }, []);

  // 무대 크기가 정해지면(바뀌면) 그림 크기와 시점을 맞춥니다 — 이때는 미끄러지지 않고 곧바로.
  useLayoutEffect(() => {
    if (!size) return;
    view.current = plazaView(size.w, size.h);
    const goal = plazaCamera(view.current, camAim(), camCover.current);
    cam.current = { x: Math.round(goal.x), y: Math.round(goal.y) };
    look();
  }, [size, look, camAim]);
  // 광장 대화창이 맵을 가린 만큼(PlazaTalkPanel이 알림) — 시점이 그 나머지의 가운데로 미끄러집니다
  const onTalkCover = useCallback((cover) => {
    const prev = camCover.current;
    if (prev.right === cover.right && prev.bottom === cover.bottom) return;
    camCover.current = cover;
    wake();
  }, [wake]);

  // 광장 대화 — 그 친구를 봅니다(대화 상대 곁에 이미 서 있을 때)
  const faceToward = useCallback((uid) => {
    const friend = cast.current.get(uid);
    if (!friend || friend.room !== hereRef.current || sittingRef.current !== null) return;
    facingRef.current = plazaFacing(null, friend.actor.x - pos.current.x, friend.actor.y - pos.current.y);
    meRef.current?.show(facingRef.current, SPRITE_IDLE);
    tell();
  }, [tell]);
  // 그곳으로 걸어갑니다 — spot(다 와서 열 곳) · act(다 와서 물을 것 — "seat" · "board") · options.face(다 와서 볼 친구 — 광장 대화)
  const walkTo = useCallback((point, spot = null, act = null, options = null) => {
    const place = roomRef.current;
    const goal = plazaNearest(point.x, point.y, place);
    const face = options?.face ?? null;
    const people = peopleInRoom(cast.current, hereRef.current);
    const portal = place.portals.some((gate) => samePoint(gate, goal));
    // 포털로 가는 길이 아니면 포털을 비켜 갑니다(길이 없으면 본래의 방으로 다시 찾음)
    const routeOptions = { seat: act === "seat" ? mySeatRef.current : null, portal, spot, board: act === "board", talk: !!face };
    const detour = portal ? place : plazaDetourRoom(place, pos.current, goal);
    let plan = routeAroundPeople(pos.current, goal, people, detour, routeOptions);
    if (!plan.route.length && detour !== place) plan = routeAroundPeople(pos.current, goal, people, place, routeOptions);
    const route = plan.route;
    // 이미 그 자리면(길이 없음) — 광장 대화는 곧바로 친구를 봅니다
    if (!route.length) { if (face) faceToward(face); return; }
    seatOwed.current = null;
    path.current = route;
    walkGoal.current = { point: { ...(portal || plan.waiting ? goal : route[route.length - 1]) }, portal, act, spot, talk: !!face, waiting: plan.waiting };
    avoidance.current = {};
    replanAt.current = performance.now();
    pendingSpot.current = spot;
    pendingAct.current = act;
    pendingFace.current = face;
    setMarker(spot || act || face ? null : { x: goal.x, y: goal.y, key: Date.now() });
    // 어디에서 어느 길로 걷는지를 한 번 알립니다(걸음마다 올리지 않음 — 친구 화면이 같은 빠르기로 그림)
    walkMode.current = 1;
    tell();
    wake();
  }, [faceToward, tell, wake]);

  // ── 광장 대화 — 걸어가 마주 서기 ──
  // 걸어가는 사람(새 대화는 요청한 사람, 무리로의 초대는 초대받은 사람 — 선생님 결정)이 상대 곁의 걸을 수 있는 자리로 가서
  // 상대를 봅니다(lib/readingPlazaTalk.js의 plazaTalkSpot — 다른 사람 · 포털 · 바닥 밖을 피함, 앉은 상대는 그 책상의 러그 귀).
  // 앉아 있으면 걷지 않습니다(일어서지 않음). 상대가 다른 방이면 그대로 둡니다(대화는 방을 옮겨도 이어짐).
  const othersBut = useCallback((skip) => {
    const list = [];
    for (const [uid, friend] of cast.current) if (uid !== skip && friend.room === hereRef.current) list.push(restOf(friend.actor));
    return list;
  }, []);
  const talkWalk = useCallback((uid) => {
    const friend = cast.current.get(uid);
    if (!friend || friend.room !== hereRef.current || sittingRef.current !== null || enteringHideout.current) return;
    const spot = plazaTalkSpot({ target: restOf(friend.actor), mover: pos.current, room: roomRef.current, others: othersBut(uid), seat: friend.seat });
    if (spot) walkTo({ x: spot.x, y: spot.y }, null, null, { face: uid });
  }, [othersBut, walkTo]);
  // 내가 새 대화를 승인했습니다 — 걸어올 친구가 설 쪽으로 돌아섭니다(걷는 중 · 앉아 있으면 그대로)
  const talkTurn = useCallback((uid) => {
    const friend = cast.current.get(uid);
    if (!friend || friend.room !== hereRef.current || sittingRef.current !== null || path.current.length || walkMode.current === 2) return;
    const spot = plazaTalkSpot({ target: pos.current, mover: restOf(friend.actor), room: roomRef.current, others: othersBut(uid) });
    if (!spot?.back) return;
    facingRef.current = spot.back;
    meRef.current?.show(spot.back, SPRITE_IDLE);
    tell();
  }, [othersBut, tell]);
  talkMovesRef.current = { walk: talkWalk, turn: talkTurn };

  // 책꽂이 · 가판대로 — 이미 그 앞이면 곧바로 열고, 아니면 걸어가서 엽니다.
  // 이름표(단추)를 눌러도 초점은 무대에 둡니다 — 이어서 방향키로 걸을 수 있게.
  const goSpot = useCallback((spot) => {
    stageRef.current?.focus({ preventScroll: true });
    if (plazaSpotNear(pos.current, PLAZA_NEAR, roomRef.current)?.id === spot.id) { openSpot(spot); return; }
    walkTo(spot.stand, spot);
  }, [openSpot, walkTo]);
  // 소품 상점으로 — 문 앞이면 곧바로 들어가고, 아니면 문 앞까지 걸어가서 들어갑니다(건물 · 이름표를 누르거나 문 앞에서 A).
  // 상점은 개인 아지트처럼 혼자 들어가는 방이라, 들어갈 때 광장 대화에서 나오고 함께 보기 연결을 놓습니다.
  const enterShop = useCallback(() => {
    if (enteringHideout.current) return;
    if (!shopEntryRef.current || typeof onEnterShopRef.current !== "function") { say(SHOP_CLOSED_NOTE); return; }
    enteringHideout.current = true;
    halt();
    talkerRef.current?.shutdown();
    session.current?.close();
    session.current = null;
    onEnterShopRef.current();
  }, [halt, say]);
  enterShopRef.current = enterShop;
  const goShop = useCallback(() => {
    const shop = roomRef.current.shop;
    if (!shop || enteringHideout.current) return;
    stageRef.current?.focus({ preventScroll: true });
    if (!shopEntryRef.current) { say(SHOP_CLOSED_NOTE); return; }
    if (plazaShopNear(pos.current, roomRef.current)) { enterShop(); return; }
    walkTo(shop.stand, null, "shop");
  }, [enterShop, say, walkTo]);
  // 포털로 — 한가운데로 걸어가면 옮겨 갑니다
  const goPortal = useCallback((gate) => {
    if (!roomRef.current.portals.some((active) => active.id === gate.id) || enteringHideout.current) return;
    stageRef.current?.focus({ preventScroll: true });
    if (sittingRef.current !== null) { say(SIT_HELP); return; }
    walkTo({ x: gate.x, y: gate.y });
  }, [say, walkTo]);

  // ── 광장 대화 — 친구 고르기 ──
  // 누른 자리의 친구(같은 방 · 몸과 머리 위 이름표까지 · 겹치면 앞에 선 친구)
  const friendAt = useCallback((x, y) => {
    let best = null;
    for (const [uid, friend] of cast.current) {
      if (friend.room !== hereRef.current || !friend.handle) continue;
      const a = friend.actor;
      if (x < a.x - TALK_HIT_HALF || x > a.x + TALK_HIT_HALF || y < a.y - TALK_HIT_HEAD || y > a.y + 10) continue;
      if (!best || a.y > best.y) best = { uid, y: a.y };
    }
    return best?.uid ?? null;
  }, []);
  // 곁의 친구 — A를 눌렀는데 고른 친구가 없을 때(자판만 쓰는 사람의 길 · 가장 가까운 친구)
  const friendNear = useCallback(() => {
    let best = null;
    for (const [uid, friend] of cast.current) {
      if (friend.room !== hereRef.current || !friend.handle) continue;
      const d = Math.hypot(friend.actor.x - pos.current.x, friend.actor.y - pos.current.y);
      if (d <= TALK_PICK_NEAR && (!best || d < best.d)) best = { uid, d };
    }
    return best?.uid ?? null;
  }, []);
  // 고르는 상자의 S(대화 초대) · C(취소) — 어느 쪽이든 상자를 닫고 고르기를 걷습니다
  const chooseTalk = useCallback((primary) => {
    const picked = pickRef.current;
    setPick(null);
    stageRef.current?.focus({ preventScroll: true });
    if (!primary || !picked) return;
    talkerRef.current?.invite(picked.uid, cast.current.get(picked.uid)?.talk ?? null);
  }, []);

  // ── A(행동) · S · C ──
  // A — 고른 친구가 있으면 그 친구의 고르는 상자(광장 대화)를 열고 닫습니다. 아니면 광장에서는 앞에 선 책꽂이 · 가판대를
  // 열고, 교실에서는 고르는 단추를 엽니다(다시 누르면 닫음). 그럴 것이 없고 곁에 친구가 있으면 그 친구를 골라 상자를 엽니다.
  const act = useCallback(() => {
    if (talkLiveRef.current) {
      const picked = pickRef.current;
      // 받은 요청이 떠 있는 동안에는 S · C가 그 창의 것 — 고르는 상자를 새로 열지 않습니다
      if (talkerRef.current?.incoming) {
        if (picked || friendNear()) { say("받은 대화 요청에 먼저 대답해 주세요 — 승인(S) · 취소(C)"); return true; }
      } else if (picked) {
        setMenu(null);
        setPick({ ...picked, open: !picked.open });
        return true;
      }
    }
    const pickNear = () => {
      if (!talkLiveRef.current || talkerRef.current?.incoming) return false;
      const uid = friendNear();
      if (!uid) return false;
      halt();
      setMarker(null);
      setMenu(null);
      setPick({ uid, open: true });
      return true;
    };
    if (hereRef.current !== "classroom") {
      const spot = roomRef.current.spots.find((s) => s.id === nearRef.current);
      if (spot) { openSpot(spot); return true; }
      // 소품 상점의 문 앞 — A로 들어갑니다
      if (plazaShopNear(pos.current, roomRef.current)) { enterShop(); return true; }
      return pickNear();
    }
    if (menuRef.current) { setMenu(null); return true; }
    const what = classroomAct({ teacher: isTeacher, point: pos.current, seat: mySeatRef.current, sitting: sittingRef.current });
    if (what.kind === "sit" || what.kind === "stand" || what.kind === "board") {
      halt();
      setMarker(null);
      // 칠판의 고르는 단추는 선생님 옆에 뜹니다 — 선 자리(x)를 함께 듭니다(단추가 떠 있는 동안에는 걷지 않음 · 걸으면 닫힘)
      setMenu(what.kind === "board" ? { kind: "board", x: pos.current.x } : { kind: what.kind });
      return true;
    }
    if (pickNear()) return true;
    if (what.kind === "noseat") say("아직 내 자리가 없어요. 선생님께 자리 배정을 부탁해 주세요.");
    else if (what.kind === "other") say(`여기는 ${desksRef.current[what.at] ? "다른 친구의 자리" : "빈자리"}예요. 내 자리는 ${classroomSeatLabel(what.seat)}예요.`);
    else if (isTeacher) say("칠판에 붙인 출석부 앞에서 A를 누르면 출석시작(S) · 출석종료(C)를 고를 수 있어요.");
    else say(`내 자리의 러그에 올라서서 A를 누르면 앉을 수 있어요. 내 자리는 ${classroomSeatLabel(what.seat)}예요.`);
    return true;
  }, [isTeacher, halt, openSpot, say, friendNear, enterShop]);
  // S(첫 단추) · C(둘째 단추)
  const choose = useCallback((primary) => {
    const kind = menuRef.current?.kind;
    if (!kind) return;
    stageRef.current?.focus({ preventScroll: true });
    if (kind === "sit") { if (primary) sitDown(); else setMenu(null); return; }
    if (kind === "stand") { if (primary) standUp(); else setMenu(null); return; }
    // 칠판 — 출석시작은 열려 있어도 다시 누를 수 있고(한 번 더 확인), 출석종료는 열려 있을 때만(아니면 그냥 닫음)
    setMenu(null);
    if (primary) classroomRef.current?.onRollCall?.();
    else if (openTodayRef.current) classroomRef.current?.onStop?.();
  }, [sitDown, standUp]);
  const pressAct = useCallback(() => {
    stageRef.current?.focus({ preventScroll: true });
    act();
  }, [act]);
  // The document is an explicit attendance target. Clicking it from afar walks
  // to the document first; merely standing elsewhere at the board does nothing.
  const goAttendanceRecord = useCallback(() => {
    if (!isTeacher || hereRef.current !== "classroom") return;
    stageRef.current?.focus({ preventScroll: true });
    // Attendance is the chosen action now; an earlier talk selection must not
    // capture S and send an invitation instead of starting the roll call.
    setPick(null);
    setMenu(null);
    if (classroomAtBoard(pos.current)) {
      halt(); setMarker(null); setMenu({ kind: "board", x: pos.current.x });
    } else walkTo(classroomBoardStand(CLASSROOM_ATTENDANCE_RECORD.x), null, "board");
  }, [isTeacher, halt, walkTo]);

  // 누르기(click)에만 걷습니다 — pointerdown에 걸면 손가락으로 화면을 굴리려던 것도 걷기로 읽힙니다.
  // 누른 자리는 그림(.plaza-world)의 화면 자리로 셉니다 — 시점이 옮겨 가 있어도 그대로 맞습니다.
  function onStageClick(e) {
    if (e.target.closest?.("button")) return;
    const world = worldRef.current;
    if (!world) return;
    const rect = world.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (e.clientX - rect.left) / rect.width * PLAZA_W;
    const y = (e.clientY - rect.top) / rect.height * PLAZA_H;
    stageRef.current.focus({ preventScroll: true });
    // 펫을 누르면 그 펫의 정보 창(걷지 않음 — 선생님 요청). 펫은 작아서 친구 캐릭터보다 먼저 봅니다. 앉아 있어도 열립니다.
    const petHit = petAtPoint(x, y);
    if (petHit) {
      halt();
      if (menuRef.current) setMenu(null);
      if (pickRef.current) setPick(null);
      setPetInfo(petHit.own ? { own: true } : { uid: petHit.uid, name: petHit.name, pet: petHit.pet });
      return;
    }
    // 광장 대화 — 친구를 누르면 고릅니다(걷지 않음 · 발밑에 선택 타원, 머리 위에 'A'). 고른 친구를 한 번 더 누르면
    // 고르는 상자를 열고 닫습니다. 다른 곳을 누르면 고르기를 걷고 지금까지처럼 걷습니다.
    if (talkLive) {
      const uid = friendAt(x, y);
      if (uid) {
        if (menuRef.current) setMenu(null);
        const busy = !!talkerRef.current?.incoming;
        setPick((current) => (current?.uid === uid && !busy ? { uid, open: !current.open } : { uid, open: false }));
        return;
      }
      if (pickRef.current) setPick(null);
    }
    if (sittingRef.current !== null) {
      // 앉아 있는 동안 — 내 자리를 누르면 다시 서기를 묻고(자판이 없는 기기), 다른 곳을 누르면 어떻게 일어서는지 알려 줍니다
      if (classroomSeatAt(x, y) === sittingRef.current) setMenu((current) => (current ? null : { kind: "stand" }));
      else say(SIT_HELP);
      return;
    }
    if (menuRef.current) setMenu(null);
    const spot = plazaSpotAt(x, y, room);
    if (spot) { goSpot(spot); return; }
    if (plazaShopAt(x, y, room)) { goShop(); return; }
    if (here === "classroom") {
      // 내 책상을 누르면 그 러그로 가서 앉기를 묻고, 선생님이 출석부를 누르면 그 앞으로 가서 출석을 묻습니다.
      if (mySeat !== null && classroomSeatAt(x, y) === mySeat) {
        if (classroomNearSeat(pos.current, mySeat)) { halt(); setMenu({ kind: "sit" }); } else walkTo(classroomSeatSide(mySeat, pos.current).stand, null, "seat");
        return;
      }
      if (isTeacher && classroomBoardAt(x, y)) {
        goAttendanceRecord();
        return;
      }
    }
    const gate = plazaPortalClicked(x, y, room);
    walkTo(gate ? { x: gate.x, y: gate.y } : { x, y });
  }
  function onKeyDown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // 무대 자체, 또는 무대 안의 고르는 단추(.plaza-act) · 물음표에 초점이 있을 때만 듣습니다
    const onButton = e.target !== e.currentTarget;
    if (onButton && !e.target.closest?.(".plaza-act, .plaza-mark, .plaza-talk-focus")) return;
    const dir = plazaArrowKey(e);
    if (dir) {
      e.preventDefault();   // 방향키가 페이지를 굴리지 않게
      if (sittingRef.current !== null) { if (!e.repeat) say(SIT_HELP); return; }
      seatOwed.current = null;
      keys.current[dir] = true;
      wake();
      return;
    }
    if (e.key === "Escape") {
      // 고르는 단추 · 고른 친구만 걷습니다(preventDefault — 공통 Esc 처리가 이 키를 또 쓰지 않게)
      if (pickRef.current) { e.preventDefault(); setPick(null); return; }
      if (menuRef.current) { e.preventDefault(); setMenu(null); }
      return;
    }
    if (e.repeat) return;
    const letter = plazaLetterKey(e);
    // 광장 대화의 고르는 상자 — S 대화 초대 · C 취소. (받은 요청 창의 S · C는 그 창이 듣습니다 — PlazaTalkAsk)
    if (pickRef.current?.open && (letter === "s" || letter === "c")) {
      e.preventDefault();
      chooseTalk(letter === "s");
      return;
    }
    if (menuRef.current && (letter === "s" || letter === "c")) {
      e.preventDefault();
      choose(letter === "s");
      return;
    }
    // A — 행동. Enter · Space도 같은 일을 합니다(단추에 초점이 있으면 그 단추를 누르는 키라 건드리지 않음).
    if (letter === "a" || (!onButton && (e.key === "Enter" || e.key === " "))) {
      if (act() || letter === "a") e.preventDefault();
    }
  }
  function onKeyUp(e) {
    const dir = plazaArrowKey(e);
    if (dir) keys.current[dir] = false;
  }
  function stopKeys() {
    keys.current = NO_KEYS();
  }
  // 창 밖에 있는 이름표에 Tab으로 초점이 가면 브라우저가 무대를 굴려 보여 주려 합니다 — 시점은 transform이 맡으므로 되돌립니다.
  function keepStill(e) {
    const el = e.currentTarget;
    if (el.scrollTop) el.scrollTop = 0;
    if (el.scrollLeft) el.scrollLeft = 0;
  }

  // 펫 먹이를 켠 반 — 먹이를 찾아 떠난 펫은 따라오지 않습니다(표시 없이 · 친구 화면의 입장권도 서버가 같은 셈으로 뺌)
  const petGone = !!petFeed?.on && careAway(petState?.mirror ?? null, petFeed, kstToday());
  const pet = petOn && !isTeacher && !petGone ? petProgress(petState?.mirror ?? null, growthXp ?? 0) : null;
  // 펫이 (늦게) 나타나면 지금 캐릭터 곁에 세웁니다 — 펫 자료가 늦게 와 그사이 걸어 나갔을 수 있습니다.
  // 그리면서 맞춥니다(한 번) — 처음 자리에 한 번 보였다가 옮겨 가지 않게.
  if (!pet) myPet.current = null;
  else if (!myPet.current) myPet.current = plazaPetStart(pos.current, facingRef.current, room);

  // ── 펫 정보 창(선생님 요청) — 누른 자리의 펫: 내 펫 · 같은 방 친구의 펫(그림 크기만큼 · 겹치면 앞에 선 것) ──
  function petAtPoint(x, y) {
    const hit = (at, p) => {
      if (!at || !p) return false;
      const body = p.hatched ? PLAZA_PET_BODY * plazaPetScale(p.stage) : PLAZA_EGG_SIZE;
      const half = Math.max(PET_HIT_MIN, body * 0.6);
      return x >= at.x - half && x <= at.x + half && y >= at.y - body * 1.15 && y <= at.y + PET_HIT_BELOW;
    };
    let best = null;
    if (pet && myPet.current && hit(myPet.current, pet)) best = { own: true, y: myPet.current.y };
    for (const f of friends) {
      if (f.room !== here || !f.pet) continue;
      const at = cast.current.get(f.uid)?.pet;
      if (hit(at, f.pet) && (!best || at.y > best.y)) best = { uid: f.uid, name: f.name, pet: f.pet, y: at.y };
    }
    return best;
  }
  // 창에 실을 것 — 내 펫은 지금 모습 그대로(먹이를 주면 배부름이 따라 바뀜), 친구의 펫은 누른 순간의 종 · 단계만(경험치 · 배부름 없음)
  const petInfoProgress = !petInfo ? null : petInfo.own ? pet : publicPetProgress(petInfo.pet);
  const petInfoCare = petInfo?.own && pet && petFeed?.on ? careStatus(petState?.mirror ?? null, petFeed, kstToday(), pet.stage) : null;
  // 내 펫이 창을 연 사이 먹이를 찾아 떠났거나(펫 먹이) 펫이 꺼졌으면 창을 닫습니다
  const petInfoGone = !!petInfo && !petInfoProgress;
  useEffect(() => { if (petInfoGone) setPetInfo(null); }, [petInfoGone]);
  const closePetInfo = useCallback(() => {
    setPetInfo(null);
    stageRef.current?.focus({ preventScroll: true });
  }, []);

  // 고른 친구가 이 방을 떠났거나 광장 대화를 껐으면 고르기를 걷습니다
  const pickGone = !!pick && (!talkLive || !friends.some((f) => f.uid === pick.uid && f.room === here));
  useEffect(() => { if (pickGone) setPick(null); }, [pickGone]);

  const world = size ? plazaView(size.w, size.h) : null;
  const who = useMemo(() => characterOf({ uid: myUid || "", character: characterOn ? character : null }), [myUid, characterOn, character]);
  const myName = isTeacher ? "선생님" : user?.realName || user?.displayName || "나";
  const liveNote = live.status === "off" && isTeacher ? LIVE_NOTES[live.why] : "";
  // 나와 같은 방에 있는 친구들 · 의자에 앉아 있는 자리들(그 책상의 이름표는 몸에 가려 걷습니다)
  const mates = friends.filter((f) => f.room === here);
  const inClass = here === "classroom";
  // 광장 대화 — 친구들(uid → 이름표 줄 — 요청 창 · 안내의 이름) · 내가 든 대화 · 머리 위 말풍선(같은 방에 보이는 사람끼리)
  const friendMap = useMemo(() => new Map(friends.map((f) => [f.uid, f])), [friends]);
  friendMapRef.current = friendMap;
  const myTalk = talkLive && talker.talk && !talker.talk.ended ? talker.talk.id : null;
  const bubbles = talkLive ? talkBubbles([{ uid: myUid, talk: myTalk }, ...mates.map((f) => ({ uid: f.uid, talk: f.talk }))]) : new Map();
  const badgeOf = (uid) => (talkLive ? talker.marks.get(uid)?.kind ?? bubbles.get(uid) ?? null : null);
  const myBadge = talkLive ? (talker.pending ? "waiting" : bubbles.get(myUid) ?? null) : null;
  const picked = talkLive && pick ? mates.find((f) => f.uid === pick.uid) ?? null : null;
  const pickedMember = picked ? cast.current.get(picked.uid) : null;
  const incoming = talkLive ? talker.incoming : null;
  const incomingFrom = incoming ? friendMap.get(incoming.from) ?? null : null;
  // [선생님] 모두 이동 단추가 서는가 · 옮길 저쪽 방 · 지금 세는 중인가(그동안 단추가 쉼)
  const canGather = isTeacher && classroomOn && !!classroom?.onMoveAll;
  // [선생님] 맵 위의 '대화 목록' — 광장 대화를 켠 반에서(꺼 둔 반의 지난 대화는 교사 책 나눔의 학생 화면 '광장 대화'에서)
  const canTalkList = isTeacher && talkOn === true && !!classId;
  const gathering = canGather && !!classroom?.moveWaiting;
  const roster = isTeacher ? classroom?.roster ?? null : null;
  const names = useMemo(() => new Map((roster ?? []).map((s) => [s.uid, s])), [roster]);
  const seated = useMemo(() => {
    const set = new Set(friends.filter((f) => f.room === "classroom" && f.seat !== null).map((f) => f.seat));
    if (sitting !== null) set.add(sitting);
    return set;
  }, [friends, sitting]);
  const presentUids = isTeacher ? classroom?.presentUids ?? null : null;
  const roll = useMemo(() => (roster ? classroomAttendance(roster, presentUids) : null), [roster, presentUids]);
  const unseated = useMemo(() => (inClass && roster ? classroomUnseated(desks, roster) : []), [inClass, roster, desks]);
  const talkLabel = talkLive ? " 친구를 누르거나 친구 곁에서 A를 누르면 대화 초대(S)와 취소(C)를 고릅니다." : "";
  const stageLabel = (!inClass
    ? "책 광장 마당. 누른 곳으로 걸어가고 방향키로도 걷습니다. 책꽂이나 가판대 앞에서 A 또는 Enter로 엽니다."
    : isTeacher ? "교실. 누른 곳으로 걸어가고 방향키로도 걷습니다. 칠판에 붙인 출석부 앞에서 A를 누르면 출석시작(S)과 출석종료(C)를 고릅니다."
      : "교실. 누른 곳으로 걸어가고 방향키로도 걷습니다. 내 자리의 러그에 올라서서 A를 누르면 앉기(S)와 취소(C)를 고르고, 앉은 채 A를 누르면 다시 서기(S)를 고릅니다.") + talkLabel;
  // 머리 위 조각의 높이 — 이름표가 서는 자리(서 있으면 몸 + 5px, 앉아 있으면 머리)
  const bodyPx = world ? plazaCharacterSize(world.scale).body : 0;

  return (
    <section className="plaza" aria-label={ROOM_NAME[here]}>
      <div className={`plaza-stage-wrap${live.status !== "off" || liveNote ? " has-live" : ""}${canGather ? " has-gather" : ""}`} ref={wrapRef}>
        <div className={`plaza-stage plaza-stage--${here}`} ref={stageRef} tabIndex={0} role="application" aria-label={stageLabel}
          style={size ? { height: size.h } : undefined}
          onClick={onStageClick} onKeyDown={onKeyDown} onKeyUp={onKeyUp} onBlur={stopKeys} onScroll={keepStill}>
          {/* 그림 — 무대를 빈틈없이 덮게 키운 크기. 자리(transform)는 시점이 DOM에 곧바로 적습니다(look) */}
          {world && (
            <div className="plaza-world" ref={worldRef} style={{ width: world.worldW, height: world.worldH }}>
              <img className="plaza-bg" src={room.art} alt="" width={PLAZA_W} height={PLAZA_H} draggable={false} />
              {/* 교실 — 러그와 책상·의자(배경에는 없음). 자리 좌표대로 서른 벌 */}
              {inClass && <PlazaFurniture />}
              {/* 포털 — 바닥에 놓는 그림 위에 도는 빛을 얹고, 어디로 가는지 이름표를 답니다 */}
              {room.portals.map((gate) => (
                <Fragment key={gate.id}>
                  <img className="plaza-portal-base" src={PORTAL_ART.src} alt="" draggable={false}
                    style={{ left: pct(gate.art.x - gate.art.w / 2, PLAZA_W), top: pct(gate.art.y - gate.art.h / 2, PLAZA_H), width: pct(gate.art.w, PLAZA_W), height: pct(gate.art.h, PLAZA_H) }} />
                  <span className="plaza-portal" aria-hidden="true"
                    style={{ left: pct(gate.x - gate.swirl.rx, PLAZA_W), top: pct(gate.y - gate.swirl.ry, PLAZA_H), width: pct(gate.swirl.rx * 2, PLAZA_W), height: pct(gate.swirl.ry * 2, PLAZA_H), "--portal-k": (gate.swirl.ry / gate.swirl.rx).toFixed(4) }}>
                    <img src={PORTAL_ART.swirl} alt="" draggable={false} />
                  </span>
                  {/* 이름표 — 포털에 선 캐릭터(발이 못 안쪽)보다 뒤 층에 두어 얼굴을 덮지 않고, 내가 막 건너와 서 있는 동안에는 걷습니다 */}
                  <button type="button" className={`plaza-sign plaza-sign--portal${onGate === gate.id ? " is-under" : ""}`}
                    style={{ left: pct(gate.sign.x, PLAZA_W), top: pct(gate.sign.y, PLAZA_H), zIndex: 9 + Math.floor(gate.y - gate.ry) }}
                    tabIndex={onGate === gate.id ? -1 : undefined} aria-hidden={onGate === gate.id || undefined}
                    onClick={() => goPortal(gate)} aria-label={`${gate.label} — 포털로 걸어가기`}>{gate.label}</button>
                </Fragment>
              ))}
              {/* 소품 상점 — 배경에 없는 건물을 따로 얹습니다. 바닥에 닿는 아랫변의 높이로 캐릭터와 겹치는 차례를 정합니다
                  (지붕 뒤를 지나는 캐릭터는 지붕에 가리고, 문 앞에 선 캐릭터는 건물 위). 건물을 누르는 것은 무대의 누르기가 받습니다. */}
              {room.shop && <>
                <img className="plaza-shop" src={room.shop.src} alt="" draggable={false}
                  style={{ left: pct(room.shop.art.x - room.shop.art.w / 2, PLAZA_W), top: pct(room.shop.art.base - room.shop.art.h, PLAZA_H), width: pct(room.shop.art.w, PLAZA_W), height: pct(room.shop.art.h, PLAZA_H), zIndex: plazaLayer(room.shop.art.base) }} />
                <button type="button" className={`plaza-sign plaza-sign--shop${room.shop.align ? ` plaza-sign--${room.shop.align}` : ""}${shopNear ? " is-near" : ""}${shopEntryOn ? "" : " is-closed"}`}
                  style={{ left: pct(room.shop.sign.x, PLAZA_W), top: pct(room.shop.sign.y, PLAZA_H), zIndex: plazaLayer(room.shop.art.base) + 1 }}
                  onClick={goShop} aria-label={`${room.shop.label} — ${shopEntryOn ? (shopNear ? "들어가기" : "걸어가서 들어가기") : "아직 문을 열지 않았어요"}`}>
                  {room.shop.label}{shopNear && shopEntryOn && <em>A 또는 눌러서 들어가기</em>}
                </button>
              </>}
              {room.spots.map((spot) => (
                <button key={spot.id} type="button" className={`plaza-sign plaza-sign--${spot.place} plaza-sign--${spot.align}${nearId === spot.id ? " is-near" : ""}`}
                  style={{ left: pct(spot.place === "stall" ? (spot.rect[0] + spot.rect[2]) / 2 : spot.sign.x, PLAZA_W), top: pct(spot.sign.y, PLAZA_H) }}
                  onClick={() => goSpot(spot)}
                  aria-label={`${spot.label} — ${PLACE_NAME[spot.place]}${spot.place === "shelf" ? ` ${counts.shelf}권` : ""}${nearId === spot.id ? " · 열기" : " · 걸어가기"}`}>
                  {spot.place === "stall" ? (
                    <svg className="plaza-stall-book" viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">
                      <path d="M3 7c5-2 9-1 13 1 4-2 8-3 13-1v18c-5-2-9-1-13 1-4-2-8-3-13-1V7Z" fill="#77977c" stroke="#5a3a1b" strokeWidth="1.8" strokeLinejoin="round" />
                      <path d="M5 5c4-1 8 0 11 2 3-2 7-3 11-2v17c-4-1-8 0-11 2-3-2-7-3-11-2V5Z" fill="#fff6df" stroke="#5a3a1b" strokeWidth="1.6" strokeLinejoin="round" />
                      <path d="M16 7v17" stroke="#5a3a1b" strokeWidth="1.5" />
                      <path d="m8 10 5 1.5M8 14l5 1.5m6-4 5-1.5m-5 5.5 5-1.5" stroke="#baa88a" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                  ) : <>
                    <span className="plaza-sign-name">{PLACE_NAME[spot.place]}</span>
                    <b>{counts[spot.place]}</b>
                    {counts[`${spot.place}Week`] > 0 && <i>이번 주 {counts[`${spot.place}Week`]}</i>}
                    {nearId === spot.id && <em>눌러서 열기</em>}
                  </>}
                </button>
              ))}
              {inClass && (
                <PlazaClassroom teacher={isTeacher} desks={desks} names={names} mySeat={mySeat} sitting={sitting} hint={hint} boardMark={boardMark} menu={menu}
                  present={presentUids} attended={attended} openToday={openToday} roll={roll} seated={seated} onAct={pressAct} onChoose={choose} onAttendanceRecord={goAttendanceRecord} />
              )}
              {marker && <span key={marker.key} className="plaza-marker" style={{ left: pct(marker.x, PLAZA_W), top: pct(marker.y, PLAZA_H) }} aria-hidden="true" />}
              {/* 캐릭터 · 펫(PlazaActor) — 닻(크기 0)이 발이 닿는 점에 서고, 그림 · 이름표 · 그림자가 그 점을 기준으로 놓입니다.
                  자리는 걷는 동안 DOM에 곧바로 적습니다 — 다시 그릴 때도 지금 자리(at · petAt)를 그대로 적어 튀지 않게.
                  함께 있는 친구들이 먼저, 내 캐릭터가 나중(같은 높이에 겹치면 내가 앞) */}
              {mates.map((friend) => {
                const member = cast.current.get(friend.uid);
                if (!member) return null;
                return (
                  <PlazaActor key={friend.uid} ref={castRef(friend.uid)} character={friend.character} level={friend.level} pet={member.pet ? friend.pet : null}
                    name={friend.name} teacher={friend.teacher} reading={friend.reading} scale={world.scale} at={member.actor} petAt={member.pet}
                    seat={friend.seat !== null ? CLASSROOM_SEATS[friend.seat] : null} checked={inClass && !friend.teacher && !!presentUids?.has(friend.uid)}
                    ring={picked?.uid === friend.uid} badge={badgeOf(friend.uid)} />
                );
              })}
              <PlazaActor ref={meRef} me character={who} level={isTeacher ? TEACHER_OUTFIT_LEVEL : level} pet={pet} name={myName} reading={reading} scale={world.scale} at={pos.current} petAt={myPet.current}
                seat={inClass && sitting !== null ? CLASSROOM_SEATS[sitting] : null} checked={inClass && attended} badge={myBadge} />
              {/* 광장 대화 — 고른 친구의 머리 위('A' · 고르는 상자). 친구를 따라 걸음 루프가 옮깁니다 */}
              {picked && pickedMember && (
                <PlazaTalkFocus ref={focusRef} at={pickedMember.actor} lift={Math.round(bodyPx) + (picked.seat !== null ? 0 : 5)}
                  seated={picked.seat !== null} raised={!!badgeOf(picked.uid)} call={talkCallName(picked.name, picked.teacher)}
                  open={!!pick?.open} choice={talker.choiceFor(picked.uid, picked.talk)} group={!!myTalk}
                  onOpen={() => { stageRef.current?.focus({ preventScroll: true }); setMenu(null); setPick((current) => (current ? { ...current, open: true } : current)); }}
                  onChoose={chooseTalk} />
              )}
            </div>
          )}
          {/* 방을 옮길 때의 반짝임 — 옮길 때마다 새로 그려 한 번 돕니다 */}
          {warp > 0 && <span key={warp} className="plaza-warp" aria-hidden="true" />}
        </div>
        {/* 맵 위에 얹는 것 — 제목과 '나가기'(왼쪽 위) · 가판대/책꽂이 단추 또는 교실의 알림(오른쪽 위) · 걷는 법(아래, 첫걸음 전까지).
            무대 밖(형제)에 두어 여기를 눌러도 캐릭터가 걷지 않습니다. */}
        <div className="plaza-hud">
          <div className="plaza-hud-lead">
            {/* 선생님(교실을 켠 반) — 방 이름 팻말 자리에 '모두 교실로 · 모두 광장으로'(선생님 요청). 누르면 반의 모든 화면에
                알림과 10초 카운트다운이 뜨고, 다 세면 학생 모두(다른 화면에 있던 학생도)와 선생님 자신을 저쪽 방으로
                옮깁니다. 세는 동안에는 단추가 쉽니다(aria-disabled — 초점은 그대로 둠 · 거두는 길은 알림 띠의 '취소').
                학생과 교실을 끈 반은 지금처럼 방 이름입니다. */}
            {/* **두 단추를 늘 함께 둡니다**(배움나눔 · 선생님 요청 · 2026-12-01 "항상 모두 교실로와 모두 광장으로는 버튼이 모두 표시 —
                다른 공간에 있는 학생들을 부르기 위해서도"). 지금 있는 방의 단추는 선생님은 그대로 두고 다른 곳의 학생만 이리로 부릅니다.
                한때 저쪽 방의 단추 하나만 섰습니다 — 되돌리려면 선생님께 먼저 여쭙니다. */}
            {canGather
              ? GATHER_ROOMS.map((room) => {
                  const mine = room === here;
                  const to = `${ROOM_NAME[room]}${room === "classroom" ? "로" : "으로"}`;
                  return (
                    <button key={room} type="button" className={`plaza-title plaza-gather${gathering ? " is-waiting" : ""}`} onClick={() => moveAll(room)} aria-disabled={gathering || undefined}
                      title={gathering ? "곧 모두 옮겨요 — 거두려면 화면 위 알림의 ‘취소’를 눌러 주세요"
                        : mine ? `10초 뒤 다른 곳에 있는 학생을 모두 ${to} 불러요 — 학생 화면에 알림이 떠요`
                          : `10초 뒤 학생 모두와 선생님을 ${to} 옮깁니다 — 학생 화면에 알림이 떠요`}
                      aria-label={`${GATHER_LABEL[room]} — 지금은 ${ROOM_NAME[here]}. ${gathering ? "곧 모두 옮깁니다" : mine ? "10초 뒤 다른 곳에 있는 학생을 이리로 부릅니다" : "10초 뒤 학생 모두와 선생님을 옮깁니다"}`}>{GATHER_LABEL[room]}</button>
                  );
                })
              : <h3 className="plaza-title">{ROOM_NAME[here]}</h3>}
            {onExit && <button type="button" className="plaza-exit" onClick={onExit} aria-label={`${ROOM_NAME[here]}에서 나가기`}>나가기</button>}
          </div>
          {!inClass ? (
            <div className={`plaza-hud-actions${canTalkList ? " plaza-hud-actions--three" : ""}`}>
              <button type="button" onClick={() => setPanel({ place: "stall" })}>가판대 <small>{PLACE_NAME.stall}</small> <b>{counts.stall}</b></button>
              <button type="button" onClick={() => setPanel({ place: "shelf" })}>책꽂이 <small>{PLACE_NAME.shelf}</small> <b>{counts.shelf}</b></button>
              {/* [선생님] 대화 목록 — 이 반에서 나눈 광장 대화(배움나눔 · 선생님 요청). 교실에서는 오른쪽 알림 줄 맨 위에 같은 단추 */}
              {canTalkList && <button type="button" className="plaza-talklist" onClick={openTalkList} title="이 반 학생들이 책 광장 · 교실에서 나눈 대화를 봐요(선생님만)">대화 목록</button>}
            </div>
          ) : (
            <div className="plaza-hud-room">
              {canTalkList && <button type="button" className="plaza-talklist plaza-talklist--room" onClick={openTalkList} title="이 반 학생들이 책 광장 · 교실에서 나눈 대화를 봐요(선생님만)">대화 목록</button>}
              {/* 선생님 — 오늘 출석(받는 중이면 그 사실) · 자리표에 없는 학생 */}
              {isTeacher && roll && (openToday || roll.present > 0) && (
                <p className={`plaza-roll${openToday ? " is-open" : ""}`} role="status">
                  <i aria-hidden="true" />{openToday ? "출석 받는 중" : "오늘 출석"}<span><b>{roll.present}</b>/{roll.total}</span>
                </p>
              )}
              {isTeacher && unseated.length > 0 && (
                <p className="plaza-roll plaza-roll--warn" role="status">
                  <span>자리표에 없는 학생 <b>{unseated.length}</b>명</span>
                  {classroom?.onSeatSetup && <button type="button" onClick={classroom.onSeatSetup}>자리 배정하기</button>}
                </p>
              )}
              {/* 학생 — 내 자리가 어디인지(없으면 그 사실) · 오늘 출석했는지 */}
              {!isTeacher && layout !== undefined && (
                mySeat === null
                  ? <p className="plaza-roll plaza-roll--warn" role="status">아직 내 자리가 없어요 — 선생님께 자리 배정을 부탁해 주세요</p>
                  : <p className={`plaza-roll${attended ? " is-done" : ""}`} role="status">
                      {attended ? <><i aria-hidden="true" />오늘 출석 완료</> : <>내 자리 · {classroomSeatLabel(mySeat)}</>}
                    </p>
              )}
            </div>
          )}
          {/* 함께 있는 사람 — 이어졌으면 '지금 n명'(나 포함 · 이 방에 있는 사람), 쉬는 화면이면 그 사실. 잇지 못했을 때의 까닭은 선생님께만 */}
          {live.status === "live" && <p className="plaza-live" role="status" title={`지금 ${ROOM_NAME[here]}에 함께 있는 사람(나 포함)`}><i aria-hidden="true" /><span>지금 <b>{mates.length + 1}</b>명</span></p>}
          {live.status === "connecting" && <p className="plaza-live plaza-live--connecting" role="status"><i aria-hidden="true" />친구들을 찾는 중…</p>}
          {live.status === "resting" && <p className="plaza-live plaza-live--resting" role="status"><i aria-hidden="true" />쉬는 중 — 움직이면 친구들이 다시 보여요</p>}
          {liveNote && <p className="plaza-live plaza-live--note" role="status">{liveNote}</p>}
          {/* 광장 대화 — 대답을 기다리는 내 요청(맵 아래쪽 · 폰에서는 위쪽) */}
          {talkLive && talker.pending && (
            <PlazaTalkWaiting call={talkCallName(friendMap.get(talker.pending.to)?.name, !!friendMap.get(talker.pending.to)?.teacher)}
              left={talker.pendingLeft} onCancel={() => { talker.cancelOut(); stageRef.current?.focus({ preventScroll: true }); }} />
          )}
          {error && <div className="plaza-hud-error" role="alert">{error}</div>}
          {note
            ? <p key={note.key} className="plaza-hint plaza-hint--note" role="status">{note.text}</p>
            : !walked && (
              !inClass ? <p className="plaza-hint" aria-hidden="true">마당을 누르면 그곳으로 걸어가요<span> · 방향키로도 걷고, 책꽂이와 가판대 앞에서 A(또는 눌러서)로 열어요{classroomOn ? " · 왼쪽 아래 포털은 교실로 가요" : ""}{hideoutEntryOn ? " · 오른쪽 위 포털은 나의 아지트로 가요" : ""}{talkLive ? " · 친구를 누르고 A로 대화를 청해요" : ""}</span></p>
                : isTeacher ? <p className="plaza-hint" aria-hidden="true">칠판의 출석부 앞에서 A를 누르면<span> 출석시작(S) · 출석종료(C)를 골라요 · 방향키나 누르기로 걸어요</span></p>
                  : sitting !== null ? <p className="plaza-hint" aria-hidden="true">자리에 앉아 있어요<span> · 일어서려면 A를 누르고 다시 서기(S)를 골라요</span></p>
                    : <p className="plaza-hint" aria-hidden="true">내 자리의 러그에 올라서면 물음표가 떠요<span> · A를 누르고 앉기(S)를 골라요 · 방향키나 누르기로 걸어요</span></p>
            )}
        </div>
        {/* 광장 대화 — 오른쪽 대화창(접으면 작은 단추 · 폰에서는 아래쪽 창). 무대 밖이라 여기에 쓰는 동안 캐릭터가 걷지 않습니다 */}
        {talkLive && talker.talk && (
          <PlazaTalkPanel key={talker.talk.id} talk={talker.talk} myUid={myUid} onSend={talker.send} onCover={onTalkCover}
            onLeave={() => { talker.leave(); stageRef.current?.focus({ preventScroll: true }); }}
            onDismiss={() => { talker.dismiss(); stageRef.current?.focus({ preventScroll: true }); }} />
        )}
      </div>
      {/* 광장 대화 — 나에게 온 요청(책 보기 창 위에 뜸 · S 승인 · C 취소) */}
      {incoming && (
        <PlazaTalkAsk title={talkAskTitle(incomingFrom?.name, !!incomingFrom?.teacher, !!incoming.k)} left={incoming.left}
          more={talker.incomingMore} group={!!incoming.k} stageRef={stageRef}
          onAccept={() => talker.accept(incoming)} onDecline={() => talker.decline(incoming)} />
      )}
      {/* [선생님] 대화 목록 — 반 전체의 광장 대화(읽기 · 지우기는 서버가 담당 교사인지 확인). 닫으면 초점을 무대로 */}
      {talkListOpen && canTalkList && (
        <PlazaTalkHistory classId={classId} viewerUid={myUid} onClose={() => { setTalkListOpen(false); stageRef.current?.focus({ preventScroll: true }); }} />
      )}
      {/* 펫 정보 창 — 펫을 누르면(내 펫 · 친구의 펫). 책 나눔 '나의 펫'의 자세히 보기와 같은 창 */}
      {petInfo && petInfoProgress && (
        <PetInfoModal classId={classId} own={!!petInfo.own} owner={petInfo.name} progress={petInfoProgress}
          care={petInfoCare} read={petFeed?.read} fruits={fruits} onClose={closePetInfo} />
      )}
      {panel && (
        <PlazaPanel classId={classId} user={user} isTeacher={isTeacher} shelves={shelves ?? []} loading={shelves === null}
          place={panel.place} friendUid={panel.friendUid ?? null} book={panel.book ?? null} share={plazaShare}
          onNavigate={(next) => setPanel((current) => ({ ...current, ...next }))}
          onClose={() => {
            setPanel(null);
            stageRef.current?.focus({ preventScroll: true });
            // 창을 열어 둔 사이(쓰던 댓글이 있어 닫지 않음) 선생님이 방을 옮겨 놓았으면 이제 알립니다
            if (lateNote.current) {
              noteHold.current = performance.now() + NOTE_MS;
              say(lateNote.current);
              lateNote.current = "";
            }
          }} />
      )}
    </section>
  );
}
