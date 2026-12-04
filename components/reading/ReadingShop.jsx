"use client";
// =============================================================
// 소품 상점의 안 — 상인과 이야기하며 글냥으로 소품 · 방 배경을 삽니다(선생님 요청 · 2026년 12월)
// -------------------------------------------------------------
// 책 광장의 상점 건물을 누르면 이 방으로 들어옵니다(개인 아지트처럼 혼자 들어가는 방 — 자리 · 걸음을 어디에도 적지 않음).
// 상인은 제자리에 서 있고, 다가가 누르거나 A를 누르면 **아래에 대화창**이 열립니다: 왼쪽에 상인과 내 캐릭터의 네모난
// 초상화, 오른쪽에 대화와 고르는 단추. 종류를 고르면 대화창 위에 진열이 펼쳐지고, 고른 물건을 상인이 값과 함께 되묻습니다.
//   · 셈 — 방의 자리 · 진열 · 상인의 말은 lib/readingShop.js, 글냥 · 값은 lib/geulnyang.js(서버가 지갑에서 빼고 더함)
//   · 걷는 키는 방향키뿐 · A는 말 걸기(책 광장 · 교실과 같게 — 한글 입력 상태의 ㅁ도 들음) · Esc는 대화 그만하기
//   · 선생님은 들어와 진열을 둘러보기만 합니다(모든 소품을 그냥 쓰므로 지갑이 없음)
//   · 문턱(아래쪽 가운데)에 서거나 '나가기'를 누르면 책 광장으로 돌아갑니다
// 이 파일은 책 광장에서 상점에 들어갈 때만 내려받습니다(ReadingHub의 dynamic).
// =============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GEULNYANG_ICONS, geulnyangText } from "@/lib/geulnyang";
import { buyGeulnyangItem, fetchGeulnyangWallet } from "@/lib/data/geulnyang";
import { subscribeMyReadingCharacter } from "@/lib/data/reading";
import { characterImage, characterName, characterOf } from "@/lib/readingCharacterCatalog";
import { TEACHER_OUTFIT_LEVEL } from "@/lib/readingCharacter";
import { plazaLetterKey } from "@/lib/readingClassroom";
import { PLAZA_WALK_SPEED, SPRITE_BODY, SPRITE_CELL, SPRITE_FOOT, plazaCharacterSheet, plazaFacing, plazaWalkFrame } from "@/lib/readingPlazaSprites";
import {
  SHOP_ART, SHOP_EXIT, SHOP_GROUPS, SHOP_LINES, SHOP_MERCHANT, SHOP_MERCHANT_NAME, SHOP_REPLIES, SHOP_SCENE, SHOP_TALK_SPOT,
  createShopWalkMap, shopAtExit, shopJosa, shopNearMerchant, shopShelf,
} from "@/lib/readingShop";
import { hasModalAbove } from "@/lib/modal";
import PlazaSprite from "./PlazaSprite";
import "./shop.css";

const WALK_KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const pct = (value, of) => `${value / of * 100}%`;
const disabledError = (error) => /disabled|reading-off/.test(String(error?.code || ""));

// 출구 팻말의 그림 — 열린 문과 밖으로 나가는 화살표(흰 선)
function ExitDoorIcon() {
  return (
    <svg className="shop-exit-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M3.5 2.5h8v15h-8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="9" cy="10.4" r="1" fill="currentColor" />
      <path d="M13 10h5.2m-2.3-2.6 2.6 2.6-2.6 2.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function Coin({ amount }) {
  return <span className="shop-coin"><img src={GEULNYANG_ICONS.coin} alt="" width={16} height={16} draggable={false} />{geulnyangText(amount)}</span>;
}

export default function ReadingShop({ classId, user, isTeacher = false, characterOn = true, level = null, onExit, onDisabled }) {
  const uid = user?.uid || "";
  const myName = isTeacher ? "선생님" : user?.realName || user?.name || user?.displayName || "나";
  const map = useMemo(() => createShopWalkMap(), []);
  // 지갑(학생만) — 가진 글냥 · 가진 물건 · 독서 레벨. 들어올 때 한 번 묻고, 산 뒤에는 돌아온 값으로 바꿉니다.
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [character, setCharacter] = useState(null);
  const [spriteMissing, setSpriteMissing] = useState(false);
  const [sceneWidth, setSceneWidth] = useState(0);
  // 대화 — null(이야기하지 않음) 또는 { step: 'menu' | 'browse' | 'offer' | 'done' | 'bye', group, entry, line, reply }
  const [talk, setTalk] = useState(null);
  const [buying, setBuying] = useState(false);
  const [near, setNear] = useState(false);
  const alive = useRef(true);
  const exitRef = useRef(onExit), disabledRef = useRef(onDisabled);
  exitRef.current = onExit; disabledRef.current = onDisabled;
  const spriteRef = useRef(null);
  const firstChoice = useRef(null);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (isTeacher || !classId) return undefined;
    let current = true;
    setLoadError("");
    fetchGeulnyangWallet(classId).then((value) => { if (current) setData(value); }).catch((e) => {
      if (!current) return;
      setLoadError(e?.message || "지갑을 불러오지 못했어요.");
      if (disabledError(e)) disabledRef.current?.();
    });
    return () => { current = false; };
  }, [classId, isTeacher, reload]);
  useEffect(() => {
    setCharacter(null); setSpriteMissing(false);
    if (!uid || !characterOn) return undefined;
    let current = true;
    const off = subscribeMyReadingCharacter(uid, (value) => { if (current) setCharacter(value); });
    return () => { current = false; off?.(); };
  }, [uid, characterOn]);

  const wallet = data?.wallet ?? null;
  const myLevel = isTeacher ? TEACHER_OUTFIT_LEVEL : data?.level ?? level ?? 1;
  const appearance = characterOf({ uid, character: characterOn ? character : null });
  const spriteSrc = plazaCharacterSheet(appearance, myLevel);
  const talking = !!talk;

  const openTalk = useCallback(() => {
    setTalk((current) => current ?? { step: "menu", group: null, entry: null, line: isTeacher ? SHOP_LINES.greetTeacher() : SHOP_LINES.greet(myName), reply: "" });
  }, [isTeacher, myName]);
  const walk = useShopWalk({ enabled: !talking, map, spriteRef, onExit: () => exitRef.current?.(), onNear: setNear });
  const { focusStage, stageRef } = walk;
  useEffect(() => { focusStage(); }, [focusStage]);
  useEffect(() => {
    const scene = stageRef.current;
    if (!scene) return undefined;
    const measure = () => setSceneWidth(scene.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure); observer.observe(scene);
    return () => observer.disconnect();
  }, [stageRef]);
  // 대화가 열리거나 단계가 바뀌면 첫 단추에 초점(키보드로 곧바로 고르게) · 닫히면 무대로
  const talkKey = talk ? `${talk.step}|${talk.group ?? ""}|${talk.entry?.id ?? ""}` : "";
  useEffect(() => { if (talkKey) firstChoice.current?.focus({ preventScroll: true }); else focusStage(); }, [talkKey, focusStage]);

  function closeTalk() { setTalk(null); }
  function sayBye() {
    setTalk((current) => current && { ...current, step: "bye", entry: null, line: SHOP_LINES.bye(), reply: SHOP_REPLIES.bye() });
  }
  function showMenu(reply = "") {
    setTalk((current) => current && { ...current, step: "menu", group: null, entry: null, line: SHOP_LINES.menu(), reply });
  }
  function pickGroup(group) {
    const lowSkin = group.id === "skin" && !isTeacher && shopShelf("skin", { level: myLevel }).some((row) => row.lowLevel);
    setTalk((current) => current && { ...current, step: "browse", group: group.id, entry: null, line: lowSkin ? SHOP_LINES.skinNote() : SHOP_LINES.browse(group.label), reply: SHOP_REPLIES.pick(group.label) });
  }
  function pickEntry(entry) {
    if (buying) return;
    const line = isTeacher ? SHOP_LINES.greetTeacher() : entry.owned ? SHOP_LINES.owned(entry) : entry.lowLevel ? SHOP_LINES.lowLevel(entry) : entry.short > 0 ? SHOP_LINES.short(entry) : SHOP_LINES.offer(entry);
    const offer = !isTeacher && !entry.owned && !entry.lowLevel && entry.short <= 0;
    setTalk((current) => current && { ...current, step: offer ? "offer" : "browse", entry, line, reply: isTeacher ? "" : SHOP_REPLIES.item(entry) });
  }
  async function buy() {
    const entry = talk?.entry;
    if (!entry || buying || isTeacher) return;
    setBuying(true);
    try {
      const result = await buyGeulnyangItem(classId, entry.id);
      if (!alive.current) return;
      setData(result);
      setTalk((current) => current && { ...current, step: "done", line: SHOP_LINES.bought(entry, result.wallet.balance), reply: SHOP_REPLIES.buy() });
    } catch (e) {
      if (!alive.current) return;
      setTalk((current) => current && { ...current, step: "browse", line: SHOP_LINES.failed(e?.message), reply: SHOP_REPLIES.buy() });
      if (disabledError(e)) disabledRef.current?.();
      else setReload((n) => n + 1);   // 가진 글냥 · 가진 물건이 달라졌을 수 있어 다시 묻습니다
    } finally { if (alive.current) setBuying(false); }
  }

  const shelf = useMemo(() => talk?.group ? shopShelf(talk.group, { owned: wallet?.owned ?? [], level: myLevel, balance: wallet?.balance ?? 0 }) : [],
    [talk?.group, wallet, myLevel]);
  const group = talk?.group ? SHOP_GROUPS.find((entry) => entry.id === talk.group) : null;
  const choices = !talk ? [] : talk.step === "menu" ? [...SHOP_GROUPS.map((entry) => ({ key: entry.id, label: entry.label, run: () => pickGroup(entry) })), { key: "bye", label: "그만 볼게요", quiet: true, run: sayBye }]
    : talk.step === "offer" ? [{ key: "buy", label: buying ? "사는 중…" : `네, 살게요 · ${geulnyangText(talk.entry.price)}`, primary: true, busy: buying, run: buy }, { key: "back", label: "다른 것 볼게요", busy: buying, run: () => setTalk((current) => current && { ...current, step: "browse", entry: null, line: SHOP_LINES.browse(group?.label ?? "소품"), reply: SHOP_REPLIES.back() }) }]
    : talk.step === "bye" ? [{ key: "close", label: "나가기", primary: true, run: closeTalk }]
    : [{ key: "menu", label: "다른 종류 보기", run: () => showMenu(SHOP_REPLIES.back()) }, { key: "bye", label: "그만 볼게요", quiet: true, run: sayBye }];

  function onKeyDown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (talking) { if (e.key === "Escape") { e.preventDefault(); closeTalk(); } return; }
    if (plazaLetterKey(e) === "a" && near) { e.preventDefault(); walk.stop(); openTalk(); return; }
    if (e.target === stageRef.current) walk.onKeyDown(e);
  }

  const actorSize = 252 * sceneWidth / SHOP_SCENE.width * 0.9;
  return <section className="shop" aria-label="소품 상점">
    <header className="shop-heading">
      <div className="shop-title"><p className="shop-eyebrow">책 광장의 작은 가게</p><h2>소품 상점</h2></div>
      {wallet && <p className="shop-purse" aria-label={`가진 글냥 ${geulnyangText(Math.max(0, wallet.balance))}`}><span>가진 글냥</span><Coin amount={Math.max(0, wallet.balance)} /></p>}
      <button type="button" className="shop-leave" onClick={() => { walk.stop(); exitRef.current?.(); }} title="책 광장으로 돌아가요">나가기</button>
    </header>
    {loadError && <div className="shop-error" role="alert"><p>{loadError}</p><button type="button" onClick={() => setReload((n) => n + 1)}>다시 불러오기</button></div>}
    {/* 바깥 칸(.shop-scene)은 그림 칸(.shop-stage)과 진열 · 대화창을 함께 쌉니다 — 넓은 화면에서는 진열 · 대화창이 그림 위에 얹히고,
        좁은 화면에서는 그림 아래로 내려갑니다. 자리(%)는 그림 칸을 기준으로 하므로 그림 칸의 크기는 늘 그림의 비율 그대로입니다. */}
    <div className={`shop-scene${talking ? " is-talking" : ""}`} onKeyDown={onKeyDown}>
    <div className="shop-stage" ref={stageRef} tabIndex={0} role="application"
      aria-label={talking ? "상인과 이야기하는 중. Esc로 그만합니다." : "소품 상점. 누른 곳으로 걸어가고 방향키로도 걷습니다. 상인 앞에서 A를 누르면 이야기합니다."}
      onClick={walk.onClick} onBlur={walk.stop}>
      <img className="shop-background" src={SHOP_SCENE.background} width={SHOP_SCENE.width} height={SHOP_SCENE.height} alt="짙은 갈색 나무로 지은 소품 상점의 안" draggable={false} />
      {/* 문턱 — 여기에 서면 책 광장으로 나갑니다. 출구라는 것이 한눈에 보이게(선생님 요청 · 2026년 12월 — 한때 러그 위 점선과
          작은 '책 광장으로' 글자뿐이라 나가는 곳인지 잘 안 보였음): 바깥 햇빛이 비쳐 드는 듯 빛나는 러그 · 아래로 가리키는 화살표 ·
          러그 위에 얹은 초록 '출구' 팻말(러그 위쪽은 상점에 막 들어와 선 자리라 캐릭터의 발을 가리지 않게 · 누르면 머리의 '나가기'와 같음 — 무대의 '누른 곳으로 걷기'로 번지지 않게 멈춤). */}
      <span className="shop-exit" aria-hidden="true" style={{ left: pct(SHOP_EXIT.x, SHOP_SCENE.width), top: pct(SHOP_EXIT.y, SHOP_SCENE.height), width: pct(SHOP_EXIT.rx * 2, SHOP_SCENE.width), height: pct(SHOP_EXIT.ry * 2, SHOP_SCENE.height) }}>
        <span className="shop-exit-arrows"><i /><i /></span>
      </span>
      <button type="button" className="shop-exit-sign" style={{ left: pct(SHOP_EXIT.x, SHOP_SCENE.width), top: pct(SHOP_EXIT.y, SHOP_SCENE.height) }}
        onClick={(e) => { e.stopPropagation(); walk.stop(); exitRef.current?.(); }} title="책 광장으로 나가요" aria-label="출구 — 책 광장으로 나가기">
        <ExitDoorIcon /><b>출구</b><small>책 광장으로</small>
      </button>
      {/* 상인 — 제자리에 서 있습니다. 누르면 그 앞으로 걸어가 이야기합니다 */}
      <button type="button" className={`shop-merchant${near && !talking ? " is-near" : ""}`} disabled={talking}
        style={{ left: pct(SHOP_MERCHANT.x, SHOP_SCENE.width), top: pct(SHOP_MERCHANT.y, SHOP_SCENE.height), width: pct(SHOP_MERCHANT.width, SHOP_SCENE.width), aspectRatio: `${SHOP_MERCHANT.width}/${SHOP_MERCHANT.height}`, zIndex: 100 + SHOP_MERCHANT.y }}
        aria-label={`${SHOP_MERCHANT_NAME}과 이야기하기`} title="이야기하기 (A)"
        onClick={(e) => { e.stopPropagation(); walk.walkTo(SHOP_TALK_SPOT, openTalk); }}>
        <img src={SHOP_ART.merchant} alt="" draggable={false} />
        {near && !talking && <span className="shop-merchant-cue" aria-hidden="true">A</span>}
        <span className="shop-merchant-name">{SHOP_MERCHANT_NAME}</span>
      </button>
      {walk.marker && <span className="shop-walk-marker" aria-hidden="true" style={{ left: pct(walk.marker.x, SHOP_SCENE.width), top: pct(walk.marker.y, SHOP_SCENE.height) }} />}
      <div className="shop-resident" ref={walk.avatarRef} role="img" aria-label={`${myName}, ${characterName(appearance)}`}
        style={{ left: pct(walk.position.current.x, SHOP_SCENE.width), top: pct(walk.position.current.y, SHOP_SCENE.height), zIndex: 100 + Math.round(walk.position.current.y) }}>
        <span className="shop-resident-shadow" style={{ width: actorSize * .35, height: actorSize * .05 }} />
        {spriteSrc && !spriteMissing ? <PlazaSprite ref={spriteRef} src={spriteSrc} size={actorSize || 1} style={{ position: "absolute", left: -actorSize / 2, top: -actorSize * SPRITE_FOOT.y / SPRITE_CELL }} onMissing={() => setSpriteMissing(true)} />
          : <img className="shop-resident-fallback" src={characterImage(appearance, myLevel)} alt="" draggable={false} style={{ width: actorSize, height: actorSize, left: -actorSize / 2, top: -actorSize * .92 }} />}
        <span className="shop-resident-name" style={{ bottom: Math.round(actorSize * (spriteSrc && !spriteMissing ? SPRITE_BODY / SPRITE_CELL : .92)) + 5 }}>{myName}</span>
      </div>
    </div>

      {/* 진열 — 종류를 고르면 대화창 위에 펼쳐집니다(가로로 넘기는 한 줄 — 방 그림을 다 가리지 않게) */}
      {talk?.group && talk.step !== "bye" && <div className="shop-shelf" role="group" aria-label={`${group?.label ?? "소품"} 진열`}>
        {shelf.map((entry) => <button type="button" key={entry.id} data-shop-item={entry.id} disabled={buying}
          className={`shop-card${talk.entry?.id === entry.id ? " is-picked" : ""}${entry.owned ? " is-owned" : ""}${entry.kind === "skin" ? " shop-card--skin" : ""}`}
          aria-pressed={talk.entry?.id === entry.id} aria-label={`${entry.name} · ${entry.kindLabel} · ${isTeacher ? "둘러보기" : entry.owned ? "보유" : geulnyangText(entry.price)}`}
          onClick={() => pickEntry(entry)}>
          <img src={entry.src} alt="" loading="lazy" draggable={false} />
          <strong>{entry.name}</strong><span>{entry.kindLabel}</span>
          <small>{isTeacher ? "둘러보기" : entry.owned ? "보유" : entry.lowLevel ? `Lv.${entry.buyLevel}부터` : <Coin amount={entry.price} />}</small>
        </button>)}
      </div>}

      {/* 대화창 — 왼쪽에 상인과 내 초상화(네모), 오른쪽에 대화와 고르는 단추 */}
      {talk && <div className="shop-talk" role="dialog" aria-label={`${SHOP_MERCHANT_NAME}과의 대화`}>
        <div className="shop-talk-faces" aria-hidden="true">
          <figure className="shop-face is-speaking"><img src={SHOP_ART.portraits[talk.line.mood] ?? SHOP_ART.portraits.neutral} alt="" draggable={false} /><figcaption>{SHOP_MERCHANT_NAME}</figcaption></figure>
          <figure className="shop-face shop-face--me"><img src={characterImage(appearance, myLevel)} alt="" draggable={false} /><figcaption>{myName}</figcaption></figure>
        </div>
        <div className="shop-talk-main">
          {talk.reply && <p className="shop-talk-reply"><b>{myName}</b>{talk.reply}</p>}
          <p className="shop-talk-line" aria-live="polite"><b>{SHOP_MERCHANT_NAME}</b>{shopJosa(talk.line.text)}</p>
          <div className={`shop-talk-choices${talk.step === "menu" ? " is-menu" : ""}`} role="group" aria-label="고르기">
            {choices.map((choice, index) => <button type="button" key={choice.key} ref={index === 0 ? firstChoice : null} disabled={!!choice.busy}
              className={choice.primary ? "is-primary" : choice.quiet ? "is-quiet" : ""} onClick={choice.run}>{choice.label}</button>)}
          </div>
        </div>
      </div>}
    </div>
    <p className="shop-help">{talking ? "고를 것을 누르세요. Esc를 누르면 이야기를 그만해요." : "빈 바닥을 누르거나 방향키로 걸어요. 상인을 누르거나 그 앞에서 A를 누르면 이야기해요. 아래쪽 문턱이나 ‘나가기’로 책 광장에 돌아가요."}</p>
  </section>;
}

// 걷기 — 자리는 ref에 두고 걷는 그림은 캔버스에 곧바로 그립니다(React가 다시 그리지 않음). 자리 · 방향을 어디에도 적지 않습니다.
// walkTo(목표, 닿으면 할 일) — 누른 곳까지 곧게 걷고, 닿으면 then을 부릅니다(상인을 눌렀을 때 그 앞에서 대화 열기).
function useShopWalk({ enabled, map, spriteRef, onExit, onNear }) {
  const stageRef = useRef(null), avatarRef = useRef(null);
  const position = useRef({ ...map.spawn });
  const [marker, setMarker] = useState(null);
  const enabledRef = useRef(enabled), exitRef = useRef(onExit), nearRef = useRef(onNear);
  enabledRef.current = enabled; exitRef.current = onExit; nearRef.current = onNear;
  const target = useRef(null), arrive = useRef(null), held = useRef(new Set());
  const raf = useRef(0), previous = useRef(0), distance = useRef(0), facing = useRef("up"), tickRef = useRef(null);
  const armed = useRef(false), wasNear = useRef(false);
  const stop = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = 0; previous.current = 0; target.current = null; arrive.current = null; held.current.clear();
    setMarker(null); spriteRef.current?.show(facing.current, 0);
  }, [spriteRef]);
  const draw = useCallback(() => {
    if (!avatarRef.current) return;
    const point = position.current;
    avatarRef.current.style.left = pct(point.x, SHOP_SCENE.width);
    avatarRef.current.style.top = pct(point.y, SHOP_SCENE.height);
    avatarRef.current.style.zIndex = String(100 + Math.round(point.y));
    const near = shopNearMerchant(point);
    if (near !== wasNear.current) { wasNear.current = near; nearRef.current?.(near); }
  }, []);
  const tick = useCallback((time) => {
    if (!enabledRef.current || document.hidden || hasModalAbove(stageRef.current)) { stop(); return; }
    const dt = Math.min(.05, Math.max(0, (time - (previous.current || time)) / 1000)); previous.current = time;
    let dx = 0, dy = 0;
    for (const code of held.current) { dx += WALK_KEYS[code][0]; dy += WALK_KEYS[code][1]; }
    const before = position.current;
    let done = null;
    if (dx || dy) {
      target.current = null; arrive.current = null;
      const length = Math.hypot(dx, dy);
      position.current = map.step(before, dx / length * PLAZA_WALK_SPEED * dt, dy / length * PLAZA_WALK_SPEED * dt);
    } else if (target.current) {
      const to = target.current, length = Math.hypot(to.x - before.x, to.y - before.y), amount = PLAZA_WALK_SPEED * dt;
      if (length <= amount) { position.current = { ...to }; target.current = null; done = arrive.current; arrive.current = null; }
      else position.current = { x: before.x + (to.x - before.x) / length * amount, y: before.y + (to.y - before.y) / length * amount };
    }
    const mx = position.current.x - before.x, my = position.current.y - before.y, moved = Math.hypot(mx, my), walking = moved > .001;
    if (walking) { facing.current = plazaFacing(facing.current, mx, my); distance.current += moved; }
    spriteRef.current?.show(facing.current, walking ? plazaWalkFrame(distance.current) : 0); draw();
    // 문턱 — 한 번 벗어났다가 다시 들어서야 나갑니다(들어오자마자 나가 버리지 않게)
    if (!shopAtExit(position.current, 14)) armed.current = true;
    if (armed.current && shopAtExit(position.current)) { armed.current = false; stop(); exitRef.current?.(); return; }
    if (done) { stop(); done(); return; }
    if (walking || dx || dy || target.current) raf.current = requestAnimationFrame(tickRef.current);
    else { raf.current = 0; previous.current = 0; setMarker(null); }
  }, [draw, map, spriteRef, stop]);
  tickRef.current = tick;
  const wake = useCallback(() => { if (!raf.current) { previous.current = 0; raf.current = requestAnimationFrame(tickRef.current); } }, []);
  useEffect(() => { if (!enabled) stop(); draw(); }, [enabled, draw, stop]);
  useEffect(() => {
    const heldSet = held.current;
    const release = (e) => { held.current.delete(e.code); };
    const hidden = () => { if (document.hidden) stop(); };
    window.addEventListener("keyup", release); window.addEventListener("blur", stop); document.addEventListener("visibilitychange", hidden);
    return () => { window.removeEventListener("keyup", release); window.removeEventListener("blur", stop); document.removeEventListener("visibilitychange", hidden); if (raf.current) cancelAnimationFrame(raf.current); heldSet.clear(); };
  }, [stop]);
  const focusStage = useCallback(() => { stageRef.current?.focus({ preventScroll: true }); }, []);
  const walkTo = useCallback((point, then = null) => {
    if (!enabledRef.current) return;
    const end = map.reach(position.current, point);
    stageRef.current?.focus({ preventScroll: true });
    // 이미 그 자리면 곧바로
    if (Math.hypot(end.x - position.current.x, end.y - position.current.y) < 2) { then?.(); return; }
    target.current = end; arrive.current = then; setMarker(then ? null : end); wake();
  }, [map, wake]);
  function onClick(e) {
    if (!enabledRef.current || e.target.closest?.("button") || hasModalAbove(stageRef.current)) return;
    const r = stageRef.current.getBoundingClientRect();
    walkTo({ x: (e.clientX - r.left) / r.width * SHOP_SCENE.width, y: (e.clientY - r.top) / r.height * SHOP_SCENE.height });
  }
  function onKeyDown(e) {
    if (!enabledRef.current) return;
    if (e.code === "Escape") { e.preventDefault(); stop(); return; }
    if (!WALK_KEYS[e.code]) return;
    e.preventDefault();
    held.current.add(e.code); setMarker(null); wake();
  }
  return { stageRef, avatarRef, position, marker, stop, walkTo, focusStage, onClick, onKeyDown };
}
