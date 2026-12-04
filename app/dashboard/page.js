import Dashboard from "@/components/dashboard/Dashboard";

// 책 나눔 대시보드 — 책이을의 분석 리포트를 옮겨 온 것(선생님 요청 · 2026년 12월). 교사의 '학생 분석'(/admin) ·
// 학생의 '학습 리포트'(/report) 위 탭 줄(components/DashboardTabs.jsx)의 둘째 탭입니다. 탭 제목은 로그인 전 기본값이고,
// 들어오면 화면이 역할에 맞게 바꿉니다(교사 '책 나눔 대시보드' · 학생 '나의 독서 기록' — components/dashboard/Dashboard.jsx).
export const metadata = {
  title: "책 나눔 대시보드 | 배움나눔",
  description: "우리 반의 독서 활동과 나의 독서 기록을 살펴봅니다.",
};

export default function DashboardPage() {
  return <Dashboard />;
}
