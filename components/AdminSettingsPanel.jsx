"use client";
// =============================================================
// 관리자 설정 — /books?area=settings (교사만)
// 선생님의 **모든 운영 중인 반에 같은 값**으로 켜고 끕니다(선생님 요청 — 한때 반마다
// 한 줄씩 따로였음). 값은 지금처럼 반 문서마다 적습니다 — 서버 API · 규칙 · 학생 화면이
// 반 문서를 읽기 때문입니다(setTeacherFeature가 한 묶음으로 씀). 새 반은 만들 때
// 같은 값을 따릅니다(addClass의 features · lib/reading.js featuresForNewClass).
// **책방 · 펫 미리보기 둘만은 반마다 따로**입니다(선생님 요청 · 2026년 11월 — 책방 "이 옵션만 반별로 · 기본값은 모든 반이 활성",
// 펫 미리보기 "펫 미리보기 하나만 반별 설정을" — lib/reading.js의 PER_CLASS_FEATURES). 그 카드는 운영 중인 반마다 한 칸씩 스위치를
// 세우고, 누르면 그 반 문서 한 장에만 씁니다(setPerClassFeature). 새 반은 다른 반의 값을 따르지 않고 기본값으로 시작합니다(책방은
// 켜짐 · 펫 미리보기는 꺼짐). 펫 먹이(배부름)의 스위치 · 독서량 · 쉬는 날은 그대로 모든 반에 한 값입니다(선생님 결정).
//   · 책방(bookActivitiesEnabled — **값이 없으면 켜짐** · 선생님 요청). 끈 반은 **학생 화면에서** 상단바의 '책방' · 활동 목록 ·
//     활동(주소로 와도)이 사라지고, 책 나눔이 켜져 있으면 그 자리에 책 나눔이 섭니다. 선생님 화면은 그대로(그 반 목록 위에 '학생에게는
//     보이지 않아요' 띠 — 끈 동안에도 활동을 미리 만들고 지난 글을 봄). 글 · 기록은 지우지 않습니다(lib/reading.js의 bookActivitiesOn).
//   · 책 나눔 성장 기능(readingEnabled — 기본 꺼짐)
//   · 도서 검색(bookSearchEnabled — 기본 꺼짐, 카카오 REST API 키가 있어야 씀. 끄면 책꽂이
//     새 책 등록이 직접 입력만, 켜면 '도서 검색' 단추가 섬)
//   · 리더보드(rankingEnabled — 값이 없으면 켜짐). 상단바 리더보드 화면만 켜고 끕니다(선생님 요청 — 한때 이름이
//     '랭킹 시스템'). 경험치 · 레벨 · 순위 집계와 책 나눔의 '우리 반 랭킹' 탭은 책 나눔만 켜지면 늘 돕니다.
//   · 독서 TOP 3(readingTopEnabled — 값이 없으면 켜짐, 책 나눔이 켜져 있어야 씀). 상단바 가운데의 오늘의 TOP 3를
//     보이고 숨깁니다(선생님 요청 — 한때 리더보드 스위치를 함께 따랐음 · 판정 lib/reading.js의 readingTopOn).
//   · 학생 캐릭터(characterEnabled — 값이 없으면 켜짐, 책 나눔이 켜져 있어야 씀. 리더보드를 꺼도 '내 프로필'에서 고름)
//   · 과일 바구니(fruitBasketEnabled — 값이 없으면 켜짐, 끄면 떠 있는 동그라미에서도 가림)
//   · 학생 펫(petEnabled — 값이 없으면 켜짐, 책 나눔이 켜져 있어야 씀 · lib/readingPet.js)
//   · 펫 미리보기(petPreviewEnabled — 기본 꺼짐, 학생 펫이 켜져 있어야 씀 · **반마다 따로** · 선생님 요청). 켜면 학생이 열 가지 펫이 알에서
//     10단계까지 자라는 모습을 보고 **알일 때** 깨어날 친구를 직접 고릅니다(책 나눔의 '나의 펫' — components/reading/PetPreview.jsx).
//     깨어난 펫은 바꾸지 않습니다(선생님 결정 — 보기만). 끄면 지금 고른 그대로 · 새 알은 무작위.
//     카드의 '독서 펫 미리보기'로 선생님도 같은 창을 봅니다(고르는 단추 없이 · 스위치가 꺼져 있어도).
//   · 펫 먹이(petFeedEnabled — 기본 꺼짐, 학생 펫이 켜져 있어야 씀 · lib/petCare.js). 켜면 그날부터 펫(알 포함)이
//     날마다 배가 고파지고(하루 10), 과일(1개에 +10)과 독서(그날 발자국이 선생님이 정한 쪽수 · 글자 수 이상이면 유지)로 돌봅니다.
//     0이 되면 먹이를 찾아 떠나고 책을 읽어 다시 부릅니다 — 펫이 떠날 수 있는 기능이라 **켤 때만** 한 번 되묻습니다.
//     껐다 다시 켜면(학생 펫 · 책 나눔 · 반 보관도) 꺼 둔 동안의 날은 세지 않고 끈 순간의 배부름에서 이어집니다(선생님 결정 —
//     lib/readingPet.js의 petFeedTimesPatch가 끈 때 · 다시 켠 때를 서버 시각으로 적음).
//     바로 아래 '배부름이 줄지 않는 독서량'(PetReadSettings — '읽은 날'의 쪽수 · 글자 수, 처음 5쪽 · 250자 · 선생님 요청 2026년 11월)과
//     '펫이 배고파지지 않는 날'(PetRestSettings — 방학 · 시험 기간 · 기타의 기간. 주말에도 줄어듦 · 선생님 결정)이 함께 섭니다.
//   · 책 광장(plazaEnabled — 기본 꺼짐, 책 나눔이 켜져 있어야 씀 · lib/readingPlaza.js). 켜면 책 나눔의 셋째 탭이
//     '우리 반 랭킹' 대신 '책 광장'이 되고, **그 반에서 쓴 독서 발자국 · 한 권의 책이 모두 반 친구에게 보입니다**
//     (켜기 전에 쓴 글도 · 학생이 고르는 것이 없음 — 선생님 결정). 끄면 본인과 선생님만 봅니다. 켜는 순간 무엇이
//     공개되는지를 이 스위치의 설명이 말해 주어야 합니다(선생님이 학생에게 미리 알릴 수 있게).
//   · 교실(classroomEnabled — 기본 꺼짐, 책 광장이 켜져 있어야 씀 · lib/readingClassroom.js). 켜면 책 광장에 교실로 가는
//     문과 포털이 생기고, 학생이 자리표의 제 책상에 앉아 있으면 선생님이 칠판에서 출석을 확인합니다(선생님 요청).
//   · 독서 맵(readingMapTheme — 모험 · 천공)
// 쓰기는 반 문서의 설정 칸이고, 규칙이 값과 보관 안 된 반만 받습니다.
// =============================================================
import { useEffect, useId, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { setPerClassFeature, setTeacherFeature, setTeacherReadingMapTheme } from "@/lib/store";
import { featureValue, isPerClassFeature, teacherFeatureSettings, teacherPlazaShareSettings } from "@/lib/reading";
import { featureOpen, stageOpen } from "@/lib/readingRollout";
import { READING_MAP_THEMES, readingMapThemeSettings } from "@/lib/readingMapCatalog";
import ConfirmModal from "./ConfirmModal";
import PetReadSettings from "./PetReadSettings";
import PetRestSettings from "./PetRestSettings";
import PlazaShareSettings, { PlazaNameChooser } from "./PlazaShareSettings";
import { IconGroup } from "./StatusIcons";

// '독서 펫 미리보기'를 누를 때만 내려받습니다(책방 첫 화면에 싣지 않게)
const PetPreviewModal = dynamic(() => import("./reading/PetPreview"), { ssr: false, loading: () => null });

const CAT_KEY = "adm_settings_cat";
const byName = (a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ko", { numeric: true });

function Switch({ on, disabled, busy, label, describedBy, onClick }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} aria-describedby={describedBy}
      className={`adm-switch ${on ? "on" : ""}`} disabled={disabled || busy} onClick={onClick}>
      <span className="adm-switch-track" aria-hidden="true"><span className="adm-switch-knob" /></span>
      <span className="adm-switch-text">{busy ? "저장 중…" : on ? "켜짐" : "꺼짐"}</span>
    </button>
  );
}

// 반마다 따로인 스위치의 카드(책방 · 펫 미리보기 — lib/reading.js의 PER_CLASS_FEATURES). 이름 · 설명 아래에 운영 중인 반마다
// 한 칸씩 반 이름과 스위치가 섭니다(같은 폭의 격자 — 44-admin-settings.css의 adm-class-switches). 이름 옆 '켜진 반 n / N'은 한눈에
// 보는 요약입니다. 스위치마다 그 반 이름을 읽어 줍니다(aria-label — 여럿이 같은 '켜짐'이라 무엇을 켜는지 모름).
// ready — 먼저 켜야 하는 스위치(needs — 모든 반에 한 값: 펫 미리보기는 책 나눔 · 학생 펫)가 켜졌는가. 아니면 카드가 쉬고(스위치 꺼짐 ·
// 누를 수 없음) 저장된 반마다의 값은 그대로 둡니다 — 학생 펫을 다시 켜면 반마다 고른 그대로 돌아옵니다.
// onPeek — '펫 미리보기'의 '독서 펫 미리보기'(선생님도 학생과 같은 창 · 스위치와 상관없이).
function PerClassSwitches({ feature: f, rows, busy, ready = true, onToggle, onPeek }) {
  const onCount = ready ? rows.filter((c) => featureValue(c, f.key)).length : 0;
  return (
    <li className={`adm-feature adm-feature--per-class${ready ? "" : " is-off"}`} title={ready ? undefined : f.needsText}>
      <div className="adm-feature-text">
        <span className="adm-feature-title">
          <strong>{f.label}</strong>
          <span className="adm-feature-count">{ready ? `켜진 반 ${onCount} / ${rows.length}` : f.needsText}</span>
        </span>
        <small id={`adm-hint-${f.key}`}>{f.hint}</small>
        {f.peek && onPeek && <button type="button" className="adm-feature-peek" onClick={onPeek}>독서 펫 미리보기</button>}
      </div>
      <ul className="adm-class-switches" aria-label={`반마다 ${f.label} 켜고 끄기`}>
        {rows.map((c) => {
          const on = ready && featureValue(c, f.key);
          return (
            <li key={c.id} className={`adm-class-switch${on ? " is-on" : ""}`}>
              <span className="adm-class-switch-name" title={c.name}>{c.name}</span>
              <Switch on={on} disabled={!ready || !!busy} busy={busy === `${f.key}:${c.id}`} describedBy={`adm-hint-${f.key}`}
                label={`${c.name} ${f.label}`} onClick={() => onToggle(f, c)} />
            </li>
          );
        })}
      </ul>
    </li>
  );
}

const FEATURES = [
  // 책방 — **반마다 따로** 켜고 끕니다(선생님 요청 · 2026년 11월 — lib/reading.js의 PER_CLASS_FEATURES). 카드 안에 반마다 한 칸씩
  // 스위치가 서고(PerClassSwitches), 알림은 그 반의 이름으로(onFor · offFor). 끌 때도 되묻지 않습니다(다른 스위치와 같게 ·
  // 학생이 쓰던 글은 화면을 떠날 때 저장되고, 다시 켜면 그대로 이어짐).
  { key: "bookActivitiesEnabled", label: "책방",
    hint: "닿소리 채우기 · RAFT 글쓰기 · 낱말 빙고 같은 열한 가지 독서 활동을 하는 곳이에요. 반마다 따로 켜고 꺼요. 끈 반은 학생 화면에서 책방(활동 목록 · 활동)이 사라지고, 책 나눔을 켠 반은 그 자리에 책 나눔이 보여요. 선생님 화면에는 그대로 남아 활동을 미리 준비할 수 있고, 학생이 쓴 글과 기록은 모두 보관돼요.",
    onFor: (name) => `‘${name}’의 책방을 켰어요. 이 반 학생 화면에 활동 목록이 다시 보여요.`,
    offFor: (name) => `‘${name}’의 책방을 껐어요. 이 반 학생 화면에서 책방이 사라지고, 쓴 글과 기록은 그대로 보관돼요.` },
  { key: "readingEnabled", label: "책 나눔 성장 기능", hint: stageOpen(2) ? "책꽂이 · 경험치 · 레벨업 · 뱃지 · 우리 반 랭킹이 함께 켜져요. 꺼도 독서 활동은 그대로예요." : "책꽂이 · 경험치 · 레벨업 · 뱃지가 함께 켜져요. 꺼도 독서 활동은 그대로예요.",
    on: "책 나눔 성장 기능을 켰어요.", off: "책 나눔 성장 기능을 껐어요. 기존 기록은 보관됩니다." },
  { key: "bookSearchEnabled", label: "도서 검색", needs: ["readingEnabled"], needsText: "책 나눔 성장 기능을 먼저 켜 주세요",
    hint: "책꽂이에 책을 담을 때 카카오 책 검색으로 표지 · 정보를 채워요. 카카오 REST API 키가 있어야 써요. 끄면 직접 입력만 해요.",
    on: "도서 검색을 켰어요. 책꽂이의 새 책 등록에 '도서 검색' 단추가 생겨요.", off: "도서 검색을 껐어요. 책 정보는 직접 입력해요." },
  { key: "rankingEnabled", label: "리더보드", needs: ["readingEnabled"], needsText: "책 나눔 성장 기능을 먼저 켜 주세요",
    hint: "상단바 리더보드(독서 맵 · 독서 랭킹)를 보여요. 꺼도 경험치 · 레벨과 책 나눔의 '우리 반 랭킹'은 그대로예요.",
    on: "리더보드를 켰어요. 그동안 쌓인 순위가 곧바로 보여요.", off: "리더보드를 껐어요. 상단바 리더보드만 숨고, '우리 반 랭킹'과 경험치 · 레벨은 그대로예요." },
  { key: "readingTopEnabled", label: "독서 TOP 3", needs: ["readingEnabled"], needsText: "책 나눔 성장 기능을 먼저 켜 주세요",
    hint: "상단바 가운데에 우리 반 독서 TOP 3(캐릭터 · 레벨 · 이름)를 보여요. 어제까지의 기록으로 날마다 아침 7시에 바뀌어요.",
    on: "독서 TOP 3를 켰어요. 상단바 가운데에 TOP 3가 보여요.", off: "독서 TOP 3를 껐어요. 상단바에서만 숨고, 순위 셈은 그대로예요." },
  // 독서 캐릭터 — 책 광장 묶음 안에 서지만 **책 광장과 따로** 켜고 끕니다(선생님 결정 · 2026년 12월 — 캐릭터는 리더보드 ·
  // 독서 TOP 3 · 내 프로필에도 나옴). 끄면 모두 기본 캐릭터, 켜면 학생이 여러 캐릭터 가운데 직접 고릅니다.
  { key: "characterEnabled", label: "독서 캐릭터", needs: ["readingEnabled"], needsText: "책 나눔 성장 기능을 먼저 켜 주세요",
    hint: "켜면 학생이 여러 캐릭터 가운데 직접 골라요(내 프로필). 끄면 모두 기본 캐릭터로 보여요. 책 광장과 상관없이 리더보드 · 독서 TOP 3에도 나오고, 끄면 독서 펫도 함께 쉬어요.",
    on: "학생이 캐릭터를 고를 수 있어요.", off: "캐릭터 고르기를 껐어요. 모두 기본 캐릭터로 보이고 독서 펫도 함께 쉬어요. 고른 캐릭터와 키우던 펫은 보관됩니다." },
  { key: "fruitBasketEnabled", label: "과일 바구니",
    hint: "학생이 받은 과일을 바구니에 담아 이벤트에 응모해요. 끄면 오른쪽 아래 동그라미 메뉴에서도 가려져요.",
    on: "과일 바구니를 켰어요.", off: "과일 바구니를 껐어요. 담긴 과일과 응모 기록은 보관됩니다." },
  { key: "petEnabled", label: "독서 펫", needs: ["readingEnabled", "characterEnabled"], needsText: "독서 캐릭터를 먼저 켜 주세요",
    hint: "학생마다 알을 하나씩 받아 독서 경험치로 키워요. 책 나눔 · 리더보드 · 내 프로필에 보여요. 선생님은 펫이 없어요.",
    on: "독서 펫을 켰어요. 학생마다 알을 하나씩 받아요.", off: "독서 펫을 껐어요. 키우던 펫은 보관되고, 다시 켜면 그대로 이어져요." },
  // 펫 미리보기 — **반마다 따로** 켜고 끕니다(선생님 요청 · 2026년 11월 "펫 미리보기 하나만 반별 설정을" — PER_CLASS_FEATURES).
  // 카드 안에 반마다 한 칸씩 스위치(PerClassSwitches) · 알림은 그 반의 이름으로(onFor · offFor). 학생 펫(모든 반에 한 값)이 꺼져
  // 있으면 카드가 쉽니다(needs). 새 반은 다른 반과 상관없이 꺼진 채 시작합니다.
  { key: "petPreviewEnabled", label: "펫 미리보기", needs: ["readingEnabled", "characterEnabled", "petEnabled"], needsText: "독서 펫을 먼저 켜 주세요",
    hint: "열 가지 펫이 알에서 10단계까지 자라는 모습을 학생이 보고, 알일 때 깨어날 친구를 직접 골라요(책 나눔의 ‘나의 펫’). 반마다 따로 켜고 꺼요. 이미 깨어난 펫은 바꾸지 않고 보기만 해요. 끈 반은 지금 고른 펫 그대로이고, 새로 받는 알은 다시 무작위예요.",
    onFor: (name) => `‘${name}’의 펫 미리보기를 켰어요. 이 반에서 알을 가진 학생이 책 나눔의 ‘나의 펫’에서 깨어날 친구를 골라요.`,
    offFor: (name) => `‘${name}’의 펫 미리보기를 껐어요. 이 반 학생은 지금 고른 펫 그대로 키우고, 새로 받는 알은 다시 무작위예요.`,
    // 카드 안에 '독서 펫 미리보기' — 선생님도 학생과 같은 창을 봅니다(고르는 단추 없이 · 스위치와 상관없이)
    peek: true },
  { key: "petFeedEnabled", label: "펫 먹이", needs: ["readingEnabled", "characterEnabled", "petEnabled"], needsText: "독서 펫을 먼저 켜 주세요",
    hint: "펫(알 포함)이 날마다 배가 고파져요(하루에 배부름 10). 과일 1개를 먹이면 +10, 그날 독서 발자국을 아래에서 정한 만큼(처음 5쪽 · 250자) 남기면 줄지 않아요. 배부름이 0이 되면 펫이 먹이를 찾아 떠나고, 책을 읽으면 같은 펫이 돌아와요.",
    on: "펫 먹이를 켰어요. 오늘부터 펫이 날마다 배가 고파져요.", off: "펫 먹이를 껐어요. 꺼 둔 동안은 배고파지지 않고 떠난 펫도 곁에 보여요. 다시 켜면 끈 순간의 배부름에서 이어져요.",
    // 켠 날부터 펫이 배고파지고 떠날 수도 있으므로 **켤 때만** 한 번 되묻습니다(끌 때는 곧바로).
    ask: { title: "펫 먹이를 켤까요?", confirmLabel: "켜기", icon: "fruit",
      description: "켜면 오늘부터 모든 학생의 펫(알 포함)이 날마다 배가 고파져요. 책을 읽지도 과일을 주지도 않으면 열흘쯤 뒤에 펫이 먹이를 찾아 떠나요(책을 읽으면 같은 펫이 돌아와요)." } },
  { key: "plazaEnabled", label: "책 광장", needs: ["readingEnabled"], needsText: "책 나눔 성장 기능을 먼저 켜 주세요",
    hint: "책 나눔의 셋째 탭이 ‘우리 반 랭킹’ 대신 ‘책 광장’이 돼요. 켜면 학생들이 이 반에서 쓴 독서 발자국과 ‘한 권의 책’이 모두 반 친구들에게 보이고(켜기 전에 쓴 글도 · 학생이 따로 고르지 않아요) 서로 댓글을 남겨요. 이름을 실명으로 보일지 별명(익명)으로 보일지, 반별로 읽을지 모든 반이 함께 읽을지는 바로 아래에서 정해요. 끄면 자기 글은 본인과 선생님만 봐요. 순위는 상단바 리더보드에서 봐요.",
    on: "책 광장을 켰어요. 학생들이 쓴 독서 발자국과 ‘한 권의 책’이 모두 반 친구들에게 보여요.", off: "책 광장을 껐어요. 이제 자기 글은 본인과 선생님만 봐요. 광장의 글과 댓글은 보관되고, 책 나눔에는 ‘우리 반 랭킹’ 탭이 다시 서요.",
    // 켜는 순간 학생들이 지금까지 써 둔 글이 반 친구에게 보이므로(되돌려도 이미 본 것은 못 물림), **켤 때만** 한 번 되묻습니다.
    // 끌 때는 곧바로 끕니다(보이는 범위를 좁히는 쪽).
    ask: { title: "책 광장을 켤까요?", confirmLabel: "켜기",
      description: "켜면 학생들이 이 반에서 지금까지 쓴 독서 발자국과 ‘한 권의 책’이 모두 반 친구들에게 보여요. 학생이 따로 고르지 않아요. 켜기 전에 학생들에게 먼저 알려 주세요." } },
  { key: "plazaTalkEnabled", label: "광장 대화", needs: ["readingEnabled", "plazaEnabled"], needsText: "책 광장을 먼저 켜 주세요",
    hint: "책 광장 · 교실에서 친구 캐릭터를 누르고 A → 대화 초대(S)로 이야기를 청해요. 친구가 승인(S)하면 곁으로 걸어가 마주 서고, 화면 오른쪽 대화창에서 이야기해요(4명까지). 다른 친구에게는 머리 위 말풍선만 보이고, 대화 내용은 선생님이 책 나눔 학생 화면의 ‘광장 대화’에서 볼 수 있어요. 친구들의 캐릭터가 함께 보이는 배포에서만 돌아요.",
    on: "광장 대화를 켰어요. 책 광장에서 친구를 누르고 A → 대화 초대(S)로 이야기를 나눠요.", off: "광장 대화를 껐어요. 열려 있던 대화창이 닫히고, 지난 대화 기록은 그대로예요." },
  { key: "classroomEnabled", label: "교실", needs: ["readingEnabled", "plazaEnabled"], needsText: "책 광장을 먼저 켜 주세요",
    hint: "책 광장 왼쪽 아래에 교실로 가는 포털이 생겨요. 학생이 ‘자리 배정하기’의 제 책상 옆에서 A → 앉기(S)로 앉고, 선생님이 칠판에 붙인 출석부 앞에서 A → 출석시작(S)을 누르면 그 순간 앉아 있던 학생만 출석으로 확인돼요.",
    on: "교실을 켰어요. 책 광장 왼쪽 아래의 포털로 교실에 들어가요.", off: "교실을 껐어요. 교실로 가는 포털이 사라지고, 출석 기록은 그대로예요." },
  // 개인 아지트 — 책 광장만 켜져 있으면 됩니다(교실과 따로 · 선생님 요청 · 2026년 12월 — 한때 교실도 켜야 했음).
  { key: "hideoutEnabled", label: "개인 아지트", needs: ["readingEnabled", "plazaEnabled"], needsText: "책 광장을 먼저 켜 주세요",
    hint: "책 광장 오른쪽 위 포털(교실을 켠 반은 교실 오른쪽 아래 포털도)로 학생과 선생님이 자신의 아지트에 들어가요. 교실을 켜지 않아도 돼요. 학생은 책을 읽어 모은 글냥으로 책 광장의 소품 상점에서 산 소품으로, 선생님은 모든 소품으로 꾸며요. 돌아오는 포털은 들어온 광장이나 교실로 이어져요. 학생의 방은 본인과 담당 교사만 확인해요.",
    on: "개인 아지트를 켰어요. 책 광장 오른쪽 위(교실을 켠 반은 교실 오른쪽 아래에도)에 아지트 포털이 생기고, 책 광장의 소품 상점이 문을 열어요.", off: "개인 아지트를 껐어요. 입구와 소품 상점은 닫고, 저장한 꾸미기와 글냥은 보관해요." },
];

// 성격이 같은 기능끼리 묶습니다 — 왼쪽 목록에 묶음(이름 · 설명 · 켜진 수), 오른쪽에 고른 묶음의 기능이 한 줄씩 섭니다
// (선생님 요청 · 2026년 12월 — 한때 묶음마다 카드를 늘어놓았음). 화면 모양은 44-admin-settings.css(배움나눔 62-reading-settings.css).
const GROUPS = [
  { key: "books", title: "독서 활동", desc: "책방의 열한 가지 활동 · 반마다 따로", keys: ["bookActivitiesEnabled"] },
  { key: "reading", title: "독서 기록", desc: "학생의 책꽂이와 책 정보", keys: ["readingEnabled", "bookSearchEnabled"] },
  // 리더보드 — 상단바 리더보드 · 독서 TOP 3 · 독서 맵(지도 고르기는 스위치 목록 아래 상자)
  { key: "ranking", title: "리더보드", desc: "상단바 리더보드 · 독서 TOP 3 · 독서 맵", keys: ["rankingEnabled", "readingTopEnabled"] },
  // 책 광장 — 책 광장을 먼저 묻고 그 아래 광장 대화 · 교실 · 개인 아지트(셋 다 책 광장을 켜야 켬 · 서로는 따로), 이어서 독서
  // 캐릭터(책 광장과 따로) → 독서 펫(캐릭터를 켜야 켬)(선생님 요청 · 2026년 12월 — 한때 '독서 광장'(캐릭터 · 펫)과 '함께 읽기'
  // (책 광장 · 대화 · 교실 · 아지트) 두 묶음이었음. '독서 광장'은 책 광장의 옛 이름이라 쓰지 않습니다). 펫을 돌보는 설정
  // (PET_DETAILS · 펫 먹이의 독서량 · 쉬는 날)은 독서 펫을 켜야 그 아래에 이어서 섭니다.
  // 상자는 둘 — 책 광장(광장 · 대화 · 교실 · 아지트)과 독서 캐릭터 · 펫(책 광장과 따로 켜고 끄는 것이 보이게).
  { key: "square", title: "책 광장", desc: "책 광장 · 광장 대화 · 교실 · 아지트 · 독서 캐릭터와 펫",
    keys: ["plazaEnabled", "plazaTalkEnabled", "classroomEnabled", "hideoutEnabled", "characterEnabled", "petEnabled", "petPreviewEnabled", "fruitBasketEnabled", "petFeedEnabled"],
    cards: [
      { title: "책 광장", keys: ["plazaEnabled", "plazaTalkEnabled", "classroomEnabled", "hideoutEnabled"] },
      { title: "독서 캐릭터와 펫", keys: ["characterEnabled", "petEnabled"] },
    ] },
];
// 예전 묶음의 이름(이 기기에 기억된 것) — 합쳐진 묶음으로 엽니다
const GROUP_ALIAS = { share: "square" };
// 독서 펫을 켜야 그 아래에 이어서 서는 설정(선생님 요청 · 2026년 12월 — 한때 '교실 보상' 묶음). 펫이 꺼져 있으면 줄도 그리지 않습니다.
const PET_DETAILS = new Set(["petPreviewEnabled", "fruitBasketEnabled", "petFeedEnabled"]);

// 배움나눔 — 열린 단계의 스위치만 보여 줍니다(lib/readingRollout.js). 책이을에만 있는 스위치(책방 · 과일 바구니)와
// 아직 열지 않은 단계의 기능은 카드도 묶음도 그리지 않습니다.
const OPEN_GROUPS = GROUPS.map((g) => ({
  ...g, keys: g.keys.filter(featureOpen),
  // 상자를 나눈 묶음(책 광장)은 상자마다도 거르고, 열린 기능이 없는 상자는 빼냅니다
  ...(g.cards ? { cards: g.cards.map((c) => ({ ...c, keys: c.keys.filter(featureOpen) })).filter((c) => c.keys.length > 0) } : {}),
})).filter((g) => g.keys.length > 0);

export default function AdminSettingsPanel({ classes = [], onToast }) {
  const rows = useMemo(() => classes.filter((c) => !c.archived).slice().sort(byName), [classes]);
  const settings = useMemo(() => teacherFeatureSettings(rows), [rows]);
  const mapSetting = useMemo(() => readingMapThemeSettings(rows), [rows]);
  // 책 광장의 이름 표시(실명 · 익명) · 함께 읽기 범위(반별 · 모든 반 함께) — 스위치가 아니라 둘 중 하나를 고르는 줄(PlazaShareSettings)
  const share = useMemo(() => teacherPlazaShareSettings(rows), [rows]);
  // 이름 표시를 고르는 창 — { preset, then(정한 뒤 이어서 켤 스위치 — 책 광장을 처음 켤 때) }
  const [naming, setNaming] = useState(null);
  const mapId = useId();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  // 켤 때 한 번 되묻는 스위치(책 광장 — FEATURES의 ask)의 되묻는 창
  const [asking, setAsking] = useState(null);
  // '펫 미리보기' 카드의 '독서 펫 미리보기' — 선생님이 학생과 같은 창을 봄(고르는 단추 없음)
  const [peek, setPeek] = useState(false);
  // 왼쪽에서 고른 묶음 — 이 기기에 기억합니다(다시 열면 보던 묶음). 첫 그림은 맨 위 묶음(서버 그림과 같게) · 읽기는 그린 뒤.
  const [cat, setCat] = useState("");
  useEffect(() => {
    try { const saved = localStorage.getItem(CAT_KEY); if (saved) setCat(saved); } catch { /* 저장소를 못 쓰면 맨 위 묶음 */ }
  }, []);
  const current = OPEN_GROUPS.find((g) => g.key === (GROUP_ALIAS[cat] || cat)) || OPEN_GROUPS[0];
  function pick(key, focus = false) {
    setCat(key);
    try { localStorage.setItem(CAT_KEY, key); } catch { /* 기억만 못 함 */ }
    if (focus) requestAnimationFrame(() => document.getElementById(`adm-tab-${key}`)?.focus());
  }
  function onNavKey(e) {
    const i = OPEN_GROUPS.indexOf(current);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: OPEN_GROUPS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    pick(OPEN_GROUPS[(to + OPEN_GROUPS.length) % OPEN_GROUPS.length].key, true);
  }
  // 독서 펫이 켜져 있는가 — 켜야 그 아래 펫을 돌보는 설정(PET_DETAILS)이 섭니다(독서 펫은 책 나눔 성장 기능 · 독서 캐릭터가 켜져 있어야 켬)
  const petShown = settings.readingEnabled.on && settings.characterEnabled.on && settings.petEnabled.on;
  // 묶음의 켜진 수 — 반마다 따로인 기능은 한 반이라도 켜져 있으면 켜짐으로 셉니다. 먼저 켜야 하는 것이 꺼져 있으면 꺼짐.
  // 펫을 돌보는 설정은 독서 펫을 켰을 때만 세어 줄 수가 화면에 보이는 줄과 같습니다.
  function groupCount(g) {
    const keys = g.keys.filter((k) => petShown || !PET_DETAILS.has(k));
    const on = keys.filter((k) => {
      const f = FEATURES.find((x) => x.key === k);
      if (!(f?.needs || []).every((n) => settings[n].on)) return false;
      return isPerClassFeature(k) ? rows.some((c) => featureValue(c, k)) : settings[k].on;
    }).length;
    return { on, total: keys.length };
  }

  async function toggle(f, confirmed = false) {
    if (busy) return;
    // 반마다 달랐으면(mixed) 켜짐이 아닌 것으로 보이므로 누르면 모두 켭니다.
    const enabled = !settings[f.key].on;
    // 되묻는 창을 띄울 때는 떠 있던 알림 줄을 걷습니다 — 좁은 화면에서 창의 단추를 가립니다(실측 420px)
    if (enabled && f.ask && !confirmed) { onToast?.(""); setAsking(f); return; }
    // 책 광장을 켜는데 이름 표시(실명 · 익명)를 아직 고르지 않았으면 **켜기 전에** 고릅니다 — 켠 뒤에 고르면 그사이 실명이 보입니다.
    if (enabled && f.key === "plazaEnabled" && share.name.pending && confirmed !== "named") { onToast?.(""); setNaming({ preset: null, then: f }); return; }
    setBusy(f.key);
    setError("");
    try {
      // rows — 쓰기 전의 반 문서(이 쓰기로 펫 먹이가 다시 켜지는 반에만 '켠 때'를 새로 적음 — 학생 펫 · 책 나눔을 다시 켤 때도)
      await setTeacherFeature(rows.map((c) => c.id), f.key, enabled, rows);
      onToast?.(`${enabled ? f.on : f.off}${rows.length > 1 ? ` (반 ${rows.length}개 모두)` : ""}`);
    } catch (e) {
      setError(e?.message || "설정을 저장하지 못했어요.");
    } finally {
      setBusy("");
    }
  }

  // 반마다 따로인 스위치(책방 · 펫 미리보기) — 누른 반의 문서 한 장에만 씁니다(lib/data/classes.js의 setPerClassFeature).
  // c — 쓰기 전의 그 반 문서(화면이 들고 있는 값). 먼저 켜야 하는 스위치(needs)가 꺼져 있으면 누르지 않습니다(단추도 쉼).
  async function toggleClass(f, c) {
    if (busy || !(f.needs || []).every((k) => settings[k].on)) return;
    const enabled = !featureValue(c, f.key);
    setBusy(`${f.key}:${c.id}`);
    setError("");
    try {
      await setPerClassFeature(c.id, f.key, enabled, c);
      onToast?.(enabled ? f.onFor(c.name) : f.offFor(c.name));
    } catch (e) {
      setError(e?.message || "설정을 저장하지 못했어요.");
    } finally {
      setBusy("");
    }
  }

  async function chooseMap(theme) {
    if (busy || (!mapSetting.mixed && mapSetting.value === theme.id)) return;
    setBusy(`readingMapTheme:${theme.id}`);
    setError("");
    try {
      await setTeacherReadingMapTheme(rows.map((c) => c.id), theme.id);
      onToast?.(`독서 맵을 ‘${theme.name}’으로 바꿨어요.${rows.length > 1 ? ` (반 ${rows.length}개 모두)` : ""}`);
    } catch (e) {
      setError(e?.message || "독서 맵을 저장하지 못했어요.");
    } finally {
      setBusy("");
    }
  }

  // 기능 한 줄 — 이름 · 설명 왼쪽, 스위치 오른쪽(반마다 따로인 기능은 그 아래 반마다 스위치)
  function featureRow(key) {
    const f = FEATURES.find((x) => x.key === key);
    const ready = (f.needs || []).every((k) => settings[k].on);
    if (isPerClassFeature(f.key)) {
      return <PerClassSwitches key={f.key} feature={f} rows={rows} busy={busy} onToggle={toggleClass}
        ready={ready} onPeek={f.peek ? () => setPeek(true) : null} />;
    }
    const st = settings[f.key];
    const row = (
      <li key={f.key} className={`adm-feature${ready ? "" : " is-off"}`}>
        <div className="adm-feature-text">
          <strong>{f.label}</strong>
          <small id={`adm-hint-${f.key}`}>{f.hint}</small>
          {!ready && <small className="adm-feature-needs">{f.needsText}</small>}
          {st.mixed && <small className="adm-feature-mixed">반마다 다르게 켜져 있어요 — 누르면 모든 반을 같게 맞춰요.</small>}
          {f.peek && <button type="button" className="adm-feature-peek" onClick={() => setPeek(true)}>독서 펫 미리보기</button>}
        </div>
        <Switch on={ready && st.on} disabled={!ready || !!busy} busy={busy === f.key} describedBy={`adm-hint-${f.key}`}
          label={f.label} onClick={() => toggle(f)} />
      </li>
    );
    // 책 광장 바로 아래 — 이름 표시 · 함께 읽기 범위(책 광장을 켜야 고름)
    if (f.key !== "plazaEnabled") return row;
    return [row, <PlazaShareSettings key="plazaShare" rows={rows} share={share} on={ready && st.on}
      onChooseName={(preset) => { onToast?.(""); setNaming({ preset, then: null }); }} onToast={onToast} onError={setError} />];
  }

  return (
    <section className="adm-settings" aria-label="책 나눔 설정">
      {error && <p className="form-error" role="alert">{error}</p>}
      {rows.length === 0 ? (
        <p className="adm-settings-empty">운영 중인 반이 없어요. 반 관리하기에서 반을 만들어 주세요.</p>
      ) : (
        <div className="adm-layout">
          {/* 왼쪽 — 묶음 목록(이름 · 설명 · 켜진 수). 누르면 오른쪽에 그 묶음의 설정이 섭니다(선생님 요청 · 2026년 12월 —
              한때 묶음마다 카드를 위아래로 늘어놓아 한 화면에 스위치 스무 개가 흩어졌음). 방향키 ↑↓로도 옮깁니다. */}
          <nav className="adm-nav" aria-label="설정 묶음">
            <ul className="adm-nav-list" role="tablist" aria-orientation="vertical" onKeyDown={onNavKey}>
              {OPEN_GROUPS.map((g) => {
                const sel = g.key === current.key;
                const count = groupCount(g);
                return (
                  <li key={g.key} role="presentation">
                    <button type="button" role="tab" id={`adm-tab-${g.key}`} aria-selected={sel} aria-controls="adm-pane"
                      tabIndex={sel ? 0 : -1} className={`adm-nav-item${sel ? " is-on" : ""}`} onClick={() => pick(g.key)}>
                      <span className="adm-nav-title">
                        <strong>{g.title}</strong>
                        <span className="adm-nav-count" aria-label={`${count.total}개 가운데 ${count.on}개 켜짐`}>{count.on} / {count.total}</span>
                      </span>
                      <span className="adm-nav-desc">{g.desc}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          {/* 오른쪽 — 고른 묶음의 설정. 기능마다 한 줄(이름 · 설명 왼쪽, 스위치 오른쪽), 반마다 따로인 기능은 그 아래 반마다 스위치. */}
          <div className="adm-pane" id="adm-pane" role="tabpanel" aria-labelledby="adm-pane-title">
            {/* 묶음 이름은 목록 상자 안 맨 위 — 왼쪽 목록과 상자의 위 끝이 맞습니다(선생님 요청 · 2026년 12월 — 한때 상자 위에 제목 · 설명이 따로 섰음) */}
            {/* 묶음이 상자를 나누면(cards — 책 광장) 상자마다 제 이름 · 첫 상자의 이름이 이 칸의 이름 */}
            {(current.cards || [{ title: current.title, keys: current.keys }]).map((card, i) => (
              <section key={card.title} className="adm-card" aria-labelledby={i === 0 ? "adm-pane-title" : `adm-card-${current.key}-${i}`}>
                <h3 className="adm-card-title" id={i === 0 ? "adm-pane-title" : `adm-card-${current.key}-${i}`}>{card.title}</h3>
                <ul className="adm-features">
                  {card.keys.filter((k) => !PET_DETAILS.has(k)).map(featureRow)}
                </ul>
              </section>
            ))}
            {/* 독서 펫을 켜면 그 아래에 이어서 — 펫 미리보기 · 과일 바구니 · 펫 먹이가 저마다 제 카드(선생님 요청 · 2026년 12월 — 한때 위 상자 안에
                들여 쓴 줄이었음). 아래의 독서량 · 쉬는 날 상자와 같은 모양입니다. */}
            {petShown && current.keys.filter((k) => PET_DETAILS.has(k)).map((k) => (
              <ul key={k} className="adm-features adm-card adm-card--detail">{featureRow(k)}</ul>
            ))}
            {current.key === "ranking" && stageOpen(2) && (
              <section className="adm-group adm-map-group" aria-labelledby={`${mapId}-title`}>
                <header className="adm-group-head">
                  <h3 id={`${mapId}-title`}>독서 맵</h3>
                  <span>캐릭터와 함께 걸을 지도</span>
                </header>
                <div className="adm-map-picker" role="radiogroup" aria-labelledby={`${mapId}-title`}
                  aria-describedby={`${mapId}-hint`} aria-busy={busy.startsWith("readingMapTheme:")}>
                  <p className="adm-map-picker-hint" id={`${mapId}-hint`}>
                    {settings.readingEnabled.on && settings.rankingEnabled.on
                      ? "선택한 지도는 리더보드의 ‘독서 맵’에 보여요."
                      : "지도를 미리 골라 두세요. 책 나눔 성장 기능과 리더보드를 켜면 보여요."}
                  </p>
                  {mapSetting.mixed && <p className="adm-map-picker-mixed">반마다 지도가 달라요. 하나를 고르면 모든 반에 같이 적용돼요.</p>}
                  <div className="adm-map-options">
                    {READING_MAP_THEMES.map((theme) => {
                      const selected = !mapSetting.mixed && mapSetting.value === theme.id;
                      const saving = busy === `readingMapTheme:${theme.id}`;
                      const descriptionId = `${mapId}-${theme.id}-description`;
                      const previewSrc = theme.preview || theme.image;
                      return (
                        <label key={theme.id} className={`adm-map-option${selected ? " is-selected" : ""}${busy ? " is-busy" : ""}`}>
                          <img src={previewSrc} alt={theme.alt} width={384} height={256} loading="lazy" decoding="async" />
                          <span className="adm-map-option-body">
                            <span className="adm-map-option-head">
                              <input type="radio" name={`${mapId}-theme`} value={theme.id} checked={selected} disabled={!!busy}
                                aria-label={theme.name} aria-describedby={descriptionId} onChange={() => chooseMap(theme)} />
                              <strong>{theme.name}</strong>
                              <span className="adm-map-option-state">{saving ? "저장 중…" : selected ? "선택됨" : "선택하기"}</span>
                            </span>
                            <span className="adm-map-option-description" id={descriptionId}>{theme.description}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}
            {/* 펫 먹이의 '읽은 날' 기준(쪽수 · 글자 수) · '배고파지지 않는 날' — 책 광장 묶음에서 독서 펫을 켰을 때 목록 아래 */}
            {current.key === "square" && petShown && (
              <>
                <PetReadSettings classes={rows} feedOn={settings.petFeedEnabled.on}
                  ready={petShown} onToast={onToast} />
                <PetRestSettings classes={rows} feedOn={settings.petFeedEnabled.on}
                  ready={petShown} onToast={onToast} />
              </>
            )}
          </div>
        </div>
      )}
      <p className="adm-settings-foot">보관된 반은 바꿀 수 없어 빼고 적용해요. {stageOpen(2) ? "새로 만드는 반은 펫 미리보기가 꺼진 채 시작하고, 나머지는 지금 설정을 따라요." : "새로 만드는 반은 지금 설정을 따라요."}</p>
      {peek && <PetPreviewModal mode="teacher" onClose={() => setPeek(false)} />}
      {naming && (
        <PlazaNameChooser rows={rows} preset={naming.preset} chosen={share.name.pending ? null : share.name.value}
          thenLabel={naming.then ? "정하고 책 광장 켜기" : null}
          onClose={() => setNaming(null)}
          onDone={(mode) => {
            const then = naming.then;
            setNaming(null);
            if (then) toggle(then, "named");
            else onToast?.(mode === "anon" ? "책 광장의 이름 표시를 익명으로 정했어요. 학생들에게는 별명으로 보여요." : "책 광장의 이름 표시를 실명으로 정했어요. 학번 · 이름으로 보여요.");
          }} />
      )}
      {asking && (
        <ConfirmModal
          icon={asking.ask.icon === "fruit" ? <span className="adm-ask-fruit" aria-hidden="true">🍊</span> : <IconGroup size={30} />}
          title={asking.ask.title}
          description={`${asking.ask.description}${asking.key === "plazaEnabled" && share.name.pending ? " 이어서 이름을 실명 · 익명(별명) 가운데 어떻게 보일지 골라요." : ""}${rows.length > 1 && asking.key !== "petFeedEnabled" ? ` 선생님의 반 ${rows.length}개 모두에 적용돼요.` : ""}`}
          confirmLabel={asking.ask.confirmLabel}
          onConfirm={() => { const f = asking; setAsking(null); toggle(f, true); }}
          onClose={() => setAsking(null)}
        />
      )}
    </section>
  );
}
