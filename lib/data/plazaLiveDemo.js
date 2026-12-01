// =============================================================
// 책 광장의 실시간 — 데모(체험반 · 체험용 샘플 반)
// -------------------------------------------------------------
// 서버도 Realtime Database도 없으므로 두 가지로 흉내 냅니다.
//   · 가상 친구 — 체험반 학생 몇 명(과 선생님)이 마당을 거닐고, 가판대 · 책꽂이 앞에서 글을 읽고, 가끔 한 명이
//     나가고 다른 한 명이 들어옵니다.
//   · 같은 브라우저의 다른 탭 — 체험반은 탭마다 다른 학생이 될 수 있어(신원 전환 — DEMO_CLASSROOM.md),
//     탭끼리 BroadcastChannel로 자리를 주고받습니다. 두 창을 나란히 두면 한쪽에서 걷는 캐릭터가 다른 쪽에서
//     함께 걷습니다. 다른 탭에 실제로 들어온 사람은 가상 친구에서 뺍니다.
// 자료의 모양(입장권 · 자리)과 맞대는 셈(plazaRoster)은 실서비스와 같은 것을 씁니다 — 무대는 차이를 모릅니다.
//
// **교실**(관리자 설정의 '교실'을 켠 체험반 — me.classroom)
//   · 가상 친구가 광장과 교실에 나뉘어 있고, 포털로 오갑니다. 교실에서는 자리표의 제 책상으로 걸어가(가까운 쪽
//     러그 귀에 올라서서) 앉고, 일어설 때는 앉기 전에 섰던 그 귀로 내려섭니다.
//     가상 선생님은 칠판 앞을 거닙니다(출석은 부르지 않음 — 선생님으로 바꿔 직접 눌러 봅니다).
//   · **앉은 채 다른 사람으로 바꾸면 그 학생은 자리에 남아 있습니다**(stays). 체험반은 한 탭에서 신원을 바꿔 가며 보므로,
//     학생으로 앉은 뒤 선생님으로 바꿔 '출석시작'을 눌러 볼 수 있게 한 것입니다(실서비스에서는 화면을 떠나면 자리에 없음).
//   · 선생님이 출석을 확인하면(반 문서의 classroomCallAt이 바뀜) 앉아 있는 가상 친구 · 남아 있는 학생의 출석을 남깁니다 —
//     실서비스에서 앉아 있던 학생의 화면이 스스로 하는 일을 대신합니다.
//   · 선생님이 모두를 옮기면(맵 위의 '모두 교실로 · 모두 광장으로') 가상 친구도 그 방으로 옮깁니다(gatherBots) — 실서비스에서
//     학생 화면이 스스로 하는 일을 대신합니다. **알림과 10초 카운트다운을 다 센 뒤에** 옮깁니다 — 이 탭의 무대가 따르는 것과
//     같은 신호(lib/classroomMoveStore.js가 내놓은 것)를 봅니다. 교실로 온 친구는 제자리에 바로 앉습니다.
//   · 다른 탭 — 체험반 자료는 탭마다 따로라, 출석시작 · 출석종료 · 남긴 출석을 탭끼리 전해 줍니다(두 창을 나란히 두고 한쪽은
//     선생님, 한쪽은 학생으로 확인할 수 있게). 모두 이동은 반 문서를 쓰는 곳(lib/data/classes.js)이 전합니다 — 책 광장이
//     아닌 화면에 있는 탭도 받아야 해서(알림 띠 · 다른 화면에서 데려오기).
// **광장 대화**(관리자 설정의 '광장 대화') — 가상 친구가 대화 요청을 승인 · 거절하고 대답하며, 가끔 나에게 청하고 친구끼리도
//   이야기합니다(머리 위 말풍선). 셈과 다른 탭과의 주고받기는 lib/data/plazaTalkDemo.js — 여기서는 가상 친구 손잡이만 넘깁니다.
// 이 파일은 데모에서만 내려받습니다(lib/data/plazaLive.js의 import()).
// =============================================================
import { todayDateKey } from "../dates";
import { DEMO_TEACHER_UID, getDemoStudent } from "../demoClassroom";
import { classroomDesks, classroomMoveSeat, classroomMoveSpot, classroomSeatOf, classroomSeatSide } from "../readingClassroom";
import { characterOf } from "../readingCharacterCatalog";
import { CLASSROOM_BOARD, CLASSROOM_SEATS, PLAZA_H, PLAZA_W, plazaArrival, plazaNearest, plazaPath, plazaRoomOf, plazaWalkable } from "../readingPlazaMap";
import { PLAZA_LIVE_TTL_MS, plazaLiveGone, plazaLivePos, plazaLiveWho, plazaRoster, plazaSpawnFor } from "../readingPlazaLive";
import { PLAZA_WALK_SPEED, plazaFacing } from "../readingPlazaSprites";
import { getCurrentUser } from "../user";
import { markStudyAttendance, subscribeClassAttendanceOn, subscribeStudySeatLayout } from "./attendance";
import { stopClassAttendance, subscribeClass } from "./classes";
import { callClassroomRoll } from "./classFeatures";
import { readClassroomMove, subscribeClassroomMove } from "../classroomMoveStore";
import { demoPlazaCharacter, fetchReadingRankings } from "./reading";
import { createDemoTalk } from "./plazaTalkDemo";
import { plazaTalkSpot } from "../readingPlazaTalk";

// 선생님의 '광장 대화' 기록 — 이 탭에서 나눈 대화(lib/data/plazaLive.js의 fetchPlazaTalkHistory가 부름)
export { demoTalkHistory as demoPlazaTalkHistory, demoTalkDelete as demoPlazaTalkDelete } from "./plazaTalkDemo";

// 한 번에 마당에 있는 가상 친구(선생님 빼고) · 가상 친구를 살피는 사이 · 한 명이 나가고 들어오는 사이
const BOTS_AT_ONCE = 7;
const TICK_MS = 600;
const SWAP_MS = [24000, 42000];
const rand = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
// 선생님이 모두를 옮긴 뒤 이만큼은 가상 친구가 저쪽 방으로 건너가지 않습니다(모였다가 곧바로 흩어지면 단추가 듣지 않은 듯 보임)
const GATHER_CALM_MS = 45000;
// 앉은 채 다른 사람으로 바꾼 학생들 — 반 → (uid → 자리 번호). 이 탭이 살아 있는 동안만 기억합니다.
const stays = new Map();

export function openDemoPlazaLive(classId, me, handlers = {}) {
  const uid = me.uid;
  const classroom = !!me.classroom;
  const roomOf = (id) => plazaRoomOf(id, classroom);
  const today = todayDateKey();
  let desks = classroomDesks(null);
  let lastState = null;      // 내가 마지막으로 알린 걸음(앉아 있었는지 — 나갈 때 stays에 남김)
  let relaying = false;      // 다른 탭이 전해 준 출석시작 · 종료를 이 탭의 자료에 옮기는 중(다시 전하지 않음)
  let closed = false;
  let ticker = null;
  let swapAt = 0;
  let myWho = null;
  let myPos = null;          // { pos(올린 모양), at(올린 때) }
  const bots = [];           // { uid, who, x, y, facing, here, muted, busyUntil, todo: [{ at, state }] }
  const peers = new Set();   // 다른 탭에 들어와 있는 사람
  const peerNames = new Map(); // 다른 탭 사람의 이름표(광장 대화가 씀)
  let teacherPeer = false;   // 다른 탭에 선생님이 들어온 적이 있는가(가상 선생님을 물림 — 데모의 선생님 uid는 탭마다 다름)
  let calmUntil = 0;         // 선생님이 모두를 옮긴 뒤 — 이때까지는 가상 친구가 포털로 건너가지 않음
  const guard = (fn) => (...args) => { if (!closed) fn?.(...args); };
  const roster = plazaRoster(uid, {
    onJoin: guard(handlers.onJoin), onWho: guard(handlers.onWho), onMove: guard(handlers.onMove), onLeave: guard(handlers.onLeave),
  });
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(`bookbom.demo.plaza.v1:${classId}`) : null;
  const post = (message) => { try { channel?.postMessage({ ...message, uid }); } catch { /* 닫힌 통로 */ } };
  const announce = () => { if (myWho) post({ k: "here", who: myWho, pos: myPos?.pos ?? null, at: myPos?.at ?? Date.now() }); };

  // ── 가상 친구 ──
  // 알릴 때의 방 · 자리는 그때의 친구 것(bot.room · bot.seat)을 싣습니다
  const emit = (bot, state, now) => roster.pos(bot.uid, { ...plazaLivePos({ ...state, room: bot.room, seat: bot.seat, talk: bot.talk ?? null }), t: now }, now);
  function botEnter(bot, now) {
    // 교실에서 시작하는 친구 — 제 책상이 있으면 앉아서, 없으면 교실 뒤쪽에 서서. 가상 선생님은 칠판 앞.
    const seat = bot.room === "classroom" && bot.desk !== null && !bot.teacher ? CLASSROOM_SEATS[bot.desk] : null;
    const at = seat ? seat.sit : bot.room === "classroom" && bot.teacher ? { x: rand(620, 1050), y: CLASSROOM_BOARD.standY } : plazaSpawnFor(bot.uid, roomOf(bot.room));
    Object.assign(bot, { x: at.x, y: at.y, facing: seat ? "up" : "down", seat: seat ? seat.index : null, here: true, todo: [], busyUntil: now + (seat ? rand(9000, 40000) : rand(600, 7000)) });
    roster.who(bot.uid, bot.who, now);
    emit(bot, bot, now);
  }
  function botLeave(bot, now) {
    bot.here = false;
    bot.todo = [];
    roster.pos(bot.uid, { ...plazaLiveGone(bot), t: now }, now);
  }
  // 그곳으로 걸어가라고 알리고(길을 한 번 — 실서비스와 같은 약속) 걸리는 시간(ms)을 돌려줍니다
  function botWalk(bot, goal, now) {
    const route = plazaPath(bot, goal, roomOf(bot.room));
    let length = 0;
    let from = bot;
    for (const point of route) { length += Math.hypot(point.x - from.x, point.y - from.y); from = point; }
    if (length < 30) return 0;
    emit(bot, { x: bot.x, y: bot.y, path: route, mode: 1, facing: bot.facing }, now);
    const end = route[route.length - 1];
    const before = route.length > 1 ? route[route.length - 2] : bot;
    bot.facing = plazaFacing(null, end.x - before.x, end.y - before.y);
    bot.x = Math.round(end.x);
    bot.y = Math.round(end.y);
    return length / PLAZA_WALK_SPEED * 1000;
  }
  // 포털로 걸어가 다른 방으로 건너갑니다(걸어가는 동안은 지금 방에 있고, 다 가면 저 방의 포털 한가운데에 나타남)
  function botWarp(bot, now) {
    if (now < calmUntil) return false;
    const to = bot.room === "plaza" ? "classroom" : "plaza";
    const gate = roomOf(bot.room).portals.find((g) => g.to === to);
    if (!gate) return false;
    const ms = botWalk(bot, { x: gate.x, y: gate.y }, now);
    const arrive = plazaArrival(roomOf(to), bot.room);
    bot.todo.push({ at: now + ms + 200, set: { room: to, x: arrive.x, y: arrive.y, facing: "down" }, state: { x: arrive.x, y: arrive.y, facing: "down" } });
    bot.busyUntil = now + ms + rand(1200, 2600);
    return true;
  }
  // 교실에서 — 제 책상으로 가서 앉고, 한참 앉아 있다가 가끔 일어나 거닐거나 광장으로 나갑니다
  function botActClass(bot, now) {
    const place = roomOf("classroom");
    if (bot.teacher) {
      // 가상 선생님 — 칠판 앞을 거닙니다
      const ms = botWalk(bot, { x: rand(560, 1110), y: CLASSROOM_BOARD.standY }, now);
      bot.busyUntil = now + ms + rand(6000, 15000);
      return;
    }
    if (bot.seat !== null) {
      if (bot.pinned || Math.random() < 0.72) { bot.busyUntil = now + rand(12000, 32000); return; }
      // 일어섭니다 — 앉기 전에 섰던 쪽 러그 귀에(처음부터 앉아 있었으면 오른쪽)
      const seat = CLASSROOM_SEATS[bot.seat];
      const up = (bot.side === -1 ? seat.sides[0] : seat.sides[1]).stand;
      Object.assign(bot, { seat: null, x: up.x, y: up.y, facing: "down" });
      emit(bot, bot, now);
      bot.busyUntil = now + rand(700, 1800);
      return;
    }
    const roll = Math.random();
    if (bot.desk !== null && roll < 0.66) {
      const seat = CLASSROOM_SEATS[bot.desk];
      const side = classroomSeatSide(bot.desk, bot);
      const ms = botWalk(bot, side.stand, now);
      bot.todo.push({ at: now + ms + 450, set: { seat: seat.index, side: side.side, x: seat.sit.x, y: seat.sit.y, facing: "up" }, state: { x: seat.sit.x, y: seat.sit.y, facing: "up" } });
      bot.busyUntil = now + ms + rand(14000, 36000);
      return;
    }
    if (roll > 0.82 && botWarp(bot, now)) return;
    // 교실을 거닙니다
    let goal = null;
    for (let i = 0; i < 8 && !goal; i += 1) {
      const x = rand(120, PLAZA_W - 140);
      const y = rand(250, PLAZA_H - 30);
      if (plazaWalkable(x, y, place)) goal = { x, y };
    }
    const ms = botWalk(bot, goal ?? place.spawn, now);
    bot.busyUntil = now + ms + rand(1500, 6000);
  }
  function botAct(bot, now) {
    if (bot.room === "classroom") { botActClass(bot, now); return; }
    const place = roomOf("plaza");
    // 교실을 켠 반 — 가끔 포털로 걸어가 교실로 들어갑니다
    if (classroom && !bot.teacher && Math.random() < 0.13 && botWarp(bot, now)) return;
    if (Math.random() < 0.24) {
      // 가판대 · 책꽂이 앞으로 가서 한동안 글을 읽습니다
      const spot = pick(place.spots);
      const ms = botWalk(bot, plazaNearest(spot.stand.x + rand(-36, 36), spot.stand.y + rand(-4, 22), place), now);
      const look = plazaFacing(null, (spot.rect[0] + spot.rect[2]) / 2 - bot.x, (spot.rect[1] + spot.rect[3]) / 2 - bot.y);
      const stay = rand(7000, 16000);
      bot.facing = look;
      bot.todo.push({ at: now + ms + 250, state: { x: bot.x, y: bot.y, facing: look, reading: true } });
      bot.todo.push({ at: now + ms + 250 + stay, state: { x: bot.x, y: bot.y, facing: look } });
      bot.busyUntil = now + ms + stay + rand(900, 3000);
      return;
    }
    // 마당을 거닙니다
    let goal = null;
    for (let i = 0; i < 8 && !goal; i += 1) {
      const x = rand(140, PLAZA_W - 140);
      const y = rand(230, PLAZA_H - 40);
      if (plazaWalkable(x, y, place)) goal = { x, y };
    }
    const ms = botWalk(bot, goal ?? plazaNearest(PLAZA_W / 2, PLAZA_H / 2, place), now);
    bot.busyUntil = now + ms + rand(1800, 9000);
  }
  // 선생님의 '모두 이동'(모두 교실로 · 모두 광장으로) — 가상 친구도 그 방으로 옮깁니다.
  //   · 이미 교실에 서 있던 학생도 제자리에 앉습니다. 이미 앉은 친구와 선생님은 그대로이며 저쪽 방으로 건너가려던 길은
  //     그만둡니다 — 모두 모였는데 한 명이 곧바로 나가 버리면 단추가 듣지 않은 것처럼 보입니다.
  //   · 교실로 — 제 책상이 있으면 바로 앉고, 없으면 교실 뒤쪽에
  //     흩어 섭니다. 가상 선생님은 칠판 앞. 서는 자리는 무대와 같은 셈입니다(lib/readingClassroom.js의 classroomMoveSpot).
  //   · 광장으로 — 흩어 섭니다. 앉은 채 남아 있던 학생(stays)도 일어나 함께 갑니다.
  function gatherBots(to, now) {
    calmUntil = now + GATHER_CALM_MS;
    if (to === "plaza") stays.get(classId)?.clear();
    for (const bot of bots) {
      if (!bot.here || bot.muted) continue;
      const index = classroomMoveSeat({ to, teacher: !!bot.teacher, seat: bot.desk });
      if (bot.room === to && (index === null || bot.seat === index)) {
        if (bot.todo.some((step) => step.set?.room)) { bot.todo = []; bot.busyUntil = now + rand(1500, 5000); }
        continue;
      }
      const spot = classroomMoveSpot({ to, teacher: !!bot.teacher, seat: bot.desk, uid: bot.uid });
      const seat = index === null ? null : CLASSROOM_SEATS[index];
      const side = seat ? classroomSeatSide(index, spot) : null;
      Object.assign(bot, { room: to, seat: index, pinned: false, x: seat?.sit.x ?? spot.x, y: seat?.sit.y ?? spot.y,
        facing: seat ? "up" : spot.facing, side: side?.side, todo: [] });
      emit(bot, bot, now);
      bot.busyUntil = now + (seat ? rand(14000, 36000) : rand(2500, 9000));
    }
  }
  function tick() {
    if (closed) return;
    const now = Date.now();
    for (const bot of bots) {
      if (!bot.here || bot.muted) continue;
      while (bot.todo.length && bot.todo[0].at <= now) {
        const step = bot.todo.shift();
        if (step.set) Object.assign(bot, step.set);
        emit(bot, step.state, now);
      }
      if (bot.busyUntil <= now && !bot.todo.length) botAct(bot, now);
    }
    talkEngine?.tick(now);
    // 교실을 켠 반은 친구들이 모두 들어와 두 방을 오갑니다 — 나가고 들어오는 바꿈은 광장만 있는 반에서만
    if (!classroom && now >= swapAt) {
      swapAt = now + rand(...SWAP_MS);
      // 이야기하는 중인 친구(광장 대화)는 나가지 않습니다
      const inside = bots.filter((b) => b.here && !b.muted && !b.teacher && !b.talk);
      const outside = bots.filter((b) => !b.here && !b.muted && !b.teacher);
      if (inside.length && outside.length) {
        botLeave(pick(inside), now);
        botEnter(pick(outside), now);
      }
    }
  }

  // ── 광장 대화(lib/data/plazaTalkDemo.js) — 가상 친구 손잡이 ──
  const idleBot = (bot) => bot.here && !bot.muted && !bot.talk && bot.seat === null;
  const talkEngine = handlers.talk ? createDemoTalk({
    classId,
    me: {
      uid, teacher: !!me.teacher,
      name: () => myWho?.n ?? "나",
      pos: () => (lastState ? { x: lastState.x, y: lastState.y, room: lastState.room ?? "plaza" } : null),
    },
    bots: {
      find: (id) => bots.find((b) => b.uid === id && b.here && !b.muted) ?? null,
      nameOf: (id) => bots.find((b) => b.uid === id)?.who?.n ?? peerNames.get(id) ?? null,
      // 나와 같은 방에 서 있는 한가한 친구(가상 선생님은 빼고)
      nearMe: () => bots.filter((b) => idleBot(b) && !b.teacher && b.room === (lastState?.room ?? "plaza")),
      // 같은 방에서 서로 가까이 있는 한가한 두 친구
      idlePair() {
        const free = bots.filter((b) => idleBot(b) && !b.teacher);
        for (let n = 0; n < 6; n += 1) {
          const a = pick(free);
          const b = free.filter((x) => x !== a && x.room === a?.room && Math.hypot(x.x - a.x, x.y - a.y) < 520);
          if (a && b.length) return [a, pick(b)];
        }
        return null;
      },
      setTalk(bot, id) { bot.talk = id; emit(bot, bot, Date.now()); },
      stay(bot, ms) { bot.todo = []; bot.busyUntil = Date.now() + ms; },
      resume(bot) { bot.busyUntil = Date.now() + rand(800, 2400); },
      // 상대(target — 내 자리 또는 다른 친구) 곁으로 걸어가 마주 섭니다(앉아 있는 친구는 그대로)
      walkNear(bot, target, others) {
        if (!target || bot.seat !== null || (target.room && target.room !== bot.room)) return;
        const now = Date.now();
        const spot = plazaTalkSpot({ target, mover: bot, room: roomOf(bot.room), others });
        if (!spot) return;
        const ms = botWalk(bot, spot, now);
        bot.todo.push({ at: now + ms + 150, state: { x: spot.x, y: spot.y, facing: spot.facing } });
      },
    },
    post,
    handlers: handlers.talk,
  }) : null;

  // ── 다른 탭 ──
  if (channel) {
    channel.onmessage = (event) => {
      const message = event.data;
      if (closed || !message || typeof message !== "object" || !message.uid || message.uid === uid) return;
      const now = Date.now();
      if (message.k === "hello") { announce(); return; }
      // 광장 대화 — 다른 탭의 요청 · 승인 · 말
      if (message.k === "talk") { talkEngine?.hear(message); return; }
      // 다른 탭의 선생님이 출석을 시작 · 종료했거나, 다른 탭의 학생이 출석을 남겼습니다 — 이 탭의 자료에도 옮깁니다
      if (message.k === "call" || message.k === "stop") {
        if (!classroom) return;
        relaying = true;
        Promise.resolve(message.k === "call" ? callClassroomRoll(classId, today) : stopClassAttendance(classId)).catch(() => {}).finally(() => { relaying = false; });
        return;
      }
      if (message.k === "attended") {
        if (classroom && typeof message.id === "string" && !attended.has(message.id)) {
          relayed.add(message.id);
          markStudyAttendance(classId, getDemoStudent(message.id) ?? { uid: message.id }, today).catch(() => {});
        }
        return;
      }
      if (message.k === "bye") {
        peers.delete(message.uid);
        roster.pos(message.uid, { x: 0, y: 0, m: 0, f: 0, g: 1, t: now }, now);
        return;
      }
      if (message.k !== "here") return;
      if (!peers.has(message.uid)) {
        peers.add(message.uid);
        // 그 사람의 가상 친구는 물립니다 — 이제 진짜가 움직입니다(같은 uid라 명단에서는 진짜의 소식이 그 자리를 덮음)
        const bot = bots.find((b) => b.uid === message.uid);
        if (bot) Object.assign(bot, { muted: true, here: false, todo: [] });
      }
      // 진짜 선생님이 들어오면 가상 선생님도 물립니다(반에 선생님은 한 명)
      if (message.who?.r === 1 && !teacherPeer) {
        teacherPeer = true;
        const bot = bots.find((b) => b.teacher && !b.muted);
        if (bot) {
          if (bot.here) botLeave(bot, now);
          bot.muted = true;
        }
      }
      if (message.who) { roster.who(message.uid, message.who, now); if (message.who.n) peerNames.set(message.uid, message.who.n); }
      if (message.pos) roster.pos(message.uid, { ...message.pos, t: Number(message.at) || now }, now);
    };
  }
  const onPageHide = () => post({ k: "bye" });
  window.addEventListener("pagehide", onPageHide);

  // ── 교실 — 자리표 · 출석 확인 · 남긴 출석 ──
  // (체험반의 구독은 걸자마자 지금 값을 한 번 줍니다 — 아래 친구들을 세울 때 이미 자리표를 압니다)
  const attended = new Set();   // 오늘 출석 기록이 있는 사람(이 탭의 자료)
  const relayed = new Set();    // 다른 탭이 전해 줘서 남긴 출석(다시 전하지 않음)
  const offs = [];
  if (classroom) {
    offs.push(subscribeStudySeatLayout(classId, "default", (layout) => {
      desks = classroomDesks(layout?.seats);
      for (const bot of bots) {
        bot.desk = classroomSeatOf(desks, bot.uid);
        // 앉아 있던 자리가 더는 제 자리가 아니면 일어섭니다
        if (bot.seat !== null && bot.seat !== bot.desk && bot.here) {
          const seat = CLASSROOM_SEATS[bot.seat];
          const up = (bot.side === -1 ? seat.sides[0] : seat.sides[1]).stand;
          Object.assign(bot, { seat: null, pinned: false, x: up.x, y: up.y, facing: "down", todo: [] });
          emit(bot, bot, Date.now());
        }
      }
    }));
    // 선생님의 모두 이동 — 알림과 10초 카운트다운을 다 센 뒤에 내놓인 신호를 보고 가상 친구도 그 방으로 옮깁니다
    // (이 탭의 무대가 따르는 것과 같은 신호 · 같은 순간 — lib/classroomMoveStore.js). 지금 있는 값은 기준일 뿐이고,
    // 이 화면이 지켜보는 동안 온 신호(live)만 따릅니다.
    let movedAt = readClassroomMove(classId).released?.at ?? 0;
    offs.push(subscribeClassroomMove(classId, () => {
      const released = readClassroomMove(classId).released;
      if (closed || !released || !(released.at > movedAt)) return;
      movedAt = released.at;
      if (released.live) gatherBots(released.to, Date.now());
    }));
    // 선생님의 출석 확인 — '확인한 때'가 바뀌면 앉아 있는 가상 친구 · 남아 있는 학생이 출석을 남깁니다
    let seenCall;
    let wasOpen = false;
    offs.push(subscribeClass(classId, (cls) => {
      const open = !!cls?.attendanceOpen && cls?.attendanceOpenDate === today;
      const call = Number(cls?.classroomCallAt) || 0;
      if (seenCall !== undefined && !closed) {
        if (call && call !== seenCall && open) {
          for (const bot of bots) {
            if (!bot.here || bot.muted || bot.teacher || bot.room !== "classroom" || bot.seat === null || attended.has(bot.uid)) continue;
            markStudyAttendance(classId, getDemoStudent(bot.uid) ?? { uid: bot.uid, realName: bot.who?.n }, today).catch(() => {});
          }
          if (!relaying) post({ k: "call" });
        } else if (wasOpen && !open && !relaying) post({ k: "stop" });
      }
      seenCall = call;
      wasOpen = open;
    }));
    let first = true;
    offs.push(subscribeClassAttendanceOn(classId, today, (records) => {
      for (const record of records) {
        if (!record?.uid || attended.has(record.uid)) continue;
        attended.add(record.uid);
        // 이 탭에서 새로 남긴 출석만 다른 탭에 전합니다(처음부터 있던 기록 · 전해 받아 남긴 기록은 빼고)
        if (!first && !relayed.has(record.uid)) post({ k: "attended", id: record.uid });
      }
      first = false;
    }));
  }

  (async () => {
    try {
      const user = getCurrentUser();
      const { rankings } = await fetchReadingRankings(classId, "all-time");
      if (closed) return;
      const now = Date.now();
      const exp = now + PLAZA_LIVE_TTL_MS;
      // 레벨 — 친구의 레벨 옷(Lv.7 · Lv.10)을 고릅니다(서버 입장권의 lv와 같음 · 순위 줄의 레벨)
      const whoOf = (row) => plazaLiveWho({ name: row.name, character: characterOf({ uid: row.uid, character: row.character }), pet: row.pet, level: row.level, exp });
      // 선생님 — '내 프로필'에서 고른 캐릭터(이 브라우저에 남은 값 · 반이 캐릭터를 끄면 기본 캐릭터 — 서버 입장권과 같음)
      const teacherWho = (id) => plazaLiveWho({ name: "선생님", teacher: true, character: characterOf({ uid: id, character: demoPlazaCharacter(classId, id) }), exp });
      const mine = rankings.find((row) => row.uid === uid);
      myWho = me.teacher ? teacherWho(uid)
        : mine ? whoOf(mine)
          : plazaLiveWho({ name: user?.realName || user?.displayName || "나", character: characterOf({ uid, character: null }), exp });
      for (const row of rankings) {
        if (row.uid !== uid) bots.push({ uid: row.uid, who: whoOf(row), here: false, muted: peers.has(row.uid), todo: [], busyUntil: 0, room: "plaza", seat: null, desk: classroomSeatOf(desks, row.uid) });
      }
      // 순서를 섞어 들어올 사람을 고릅니다(볼 때마다 조금씩 다른 얼굴)
      for (let i = bots.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [bots[i], bots[j]] = [bots[j], bots[i]];
      }
      if (!me.teacher && uid !== DEMO_TEACHER_UID) {
        // 가상 선생님 — 교실을 켠 반에서는 교실의 칠판 앞에 있습니다
        bots.push({ uid: DEMO_TEACHER_UID, who: teacherWho(DEMO_TEACHER_UID), teacher: true, here: false, muted: teacherPeer, todo: [], busyUntil: 0, room: classroom ? "classroom" : "plaza", seat: null, desk: null });
      }
      // 앉은 채 다른 사람으로 바꾼 학생들 — 그 자리에 그대로 앉혀 둡니다(내가 그 학생으로 돌아왔으면 걷음)
      const kept = stays.get(classId);
      kept?.delete(uid);
      handlers.onStatus?.("live", "");
      let entered = 0;
      for (const bot of bots) {
        if (bot.muted) continue;
        const stay = classroom ? kept?.get(bot.uid) : undefined;
        if (stay !== undefined && bot.desk === stay) {
          Object.assign(bot, { room: "classroom", pinned: true });
        } else if (!bot.teacher) {
          // 광장에 일곱 — 교실을 켠 반은 나머지가 교실에(제 책상에 앉아), 끈 반은 밖에서 차례를 기다립니다
          if (entered >= BOTS_AT_ONCE) {
            if (!classroom) continue;
            bot.room = "classroom";
          } else entered += 1;
        }
        botEnter(bot, now);
      }
      swapAt = now + rand(...SWAP_MS);
      ticker = setInterval(tick, TICK_MS);
      post({ k: "hello" });
      announce();
    } catch {
      if (!closed) handlers.onStatus?.("off", "server");
    }
  })();

  return {
    publish(state) {
      lastState = state;
      myPos = { pos: plazaLivePos(state), at: Date.now() };
      announce();
    },
    talk: talkEngine?.api ?? null,
    close() {
      if (closed) return;
      post({ k: "bye" });
      closed = true;
      talkEngine?.close();
      // 앉은 채 나갑니다(다른 사람으로 바꿈 · 탭을 옮김) — 그 자리에 남겨 둡니다. 일어서서 나갔으면 걷습니다.
      if (classroom && !me.teacher) {
        const seat = lastState?.room === "classroom" && Number.isInteger(lastState?.seat) ? lastState.seat : null;
        if (seat !== null) { if (!stays.has(classId)) stays.set(classId, new Map()); stays.get(classId).set(uid, seat); }
        else stays.get(classId)?.delete(uid);
      }
      offs.forEach((off) => off?.());
      clearInterval(ticker);
      window.removeEventListener("pagehide", onPageHide);
      try { channel?.close(); } catch { /* 이미 닫힘 */ }
    },
  };
}
