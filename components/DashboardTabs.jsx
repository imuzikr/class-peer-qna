"use client";

import Link from "next/link";
import "./DashboardTabs.css";

// 대시보드 두 갈래(선생님 요청 · 2026년 12월) — '배움나눔 대시보드'(질문방 · 공부방 · 책방 — 교사 /admin · 학생 /report,
// 원래 있던 화면)와 '책 나눔 대시보드'(/dashboard — 책이을의 분석 리포트를 옮겨 온 것: 독서 활동 보고서 · 책 나눔 독서 기록).
// 세 화면이 이 조각 하나를 같은 자리(상단바 바로 아래 왼쪽)에 답니다 — 서로 떨어진 같은 크기 네모 탭 둘, 지금 화면이 진하게.
export default function DashboardTabs({ active, teacher }) {
  const tabs = [
    { key: "learning", label: "배움나눔 대시보드", href: teacher ? "/admin" : "/report" },
    { key: "reading", label: "책 나눔 대시보드", href: "/dashboard" },
  ];
  return <nav className="dash-tabs" aria-label="대시보드 고르기">
    {tabs.map((tab) => <Link key={tab.key} href={tab.href} prefetch
      className={"dash-tab" + (tab.key === active ? " is-active" : "")}
      aria-current={tab.key === active ? "page" : undefined}>{tab.label}</Link>)}
  </nav>;
}
