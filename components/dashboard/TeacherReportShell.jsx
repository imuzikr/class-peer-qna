"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import "./TeacherReportShell.css";

const reportTabs = [
  { id: "personal", label: "개인별 분석 리포트" },
  { id: "class", label: "학급별 분석 리포트" },
  { id: "overall", label: "전체 분석 리포트" },
];

function mergeStudents(students) {
  const users = new Map();
  for (const student of Array.isArray(students) ? students : []) {
    if (student?.uid == null || student.uid === "") continue;
    const previous = users.get(student.uid);
    const classes = new Map();
    for (const classroom of [...(previous?.classes || []), ...(Array.isArray(student.classes) ? student.classes : [])]) {
      if (!classroom || (!classroom.id && !classroom.name)) continue;
      const key = classroom.id || classroom.name;
      if (!classes.has(key)) classes.set(key, { ...classroom });
    }
    users.set(student.uid, {
      ...student,
      ...previous,
      name: previous?.name || student.name || "",
      studentId: previous?.studentId || student.studentId || "",
      emoji: previous?.emoji || student.emoji || "",
      classes: [...classes.values()],
    });
  }
  return [...users.values()];
}

/** Report content and class scope are supplied by the parent dashboard. */
export default function TeacherReportShell({
  tab = "class",
  onTabChange,
  students = [],
  selectedUid = null,
  onSelectStudent,
  loading = false,
  busy = false,
  children,
}) {
  const id = useId();
  const tabRefs = useRef([]);
  const directoryRef = useRef(null);
  const contentRef = useRef(null);
  const contentHeight = useRef(0);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  // 사용자 목록 카드는 **화면 아래 끝까지** 내려옵니다(선생님 요청 · 2026년 12월 — 한때 목록이 560px에서 끊겨 카드가 화면
  // 중간에서 끝났음). 카드가 선 자리(위쪽 머리말만큼 내려와 있다가, 굴리면 위 20px에 붙음)를 재어 남은 높이를 줍니다 —
  // CSS만으로는 카드가 지금 어디에 서 있는지 알 수 없습니다. 굴리기 · 창 크기 · 문서 높이가 바뀔 때 한 프레임에 한 번.
  useEffect(() => {
    const card = directoryRef.current;
    if (!card) return undefined;
    let frame = 0;
    const fit = () => {
      frame = 0;
      const top = Math.max(card.getBoundingClientRect().top, 0);
      card.style.setProperty("--bb-directory-max", `${Math.max(Math.round(window.innerHeight - top - 20), 260)}px`);
    };
    const ask = () => { if (!frame) frame = requestAnimationFrame(fit); };
    fit();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    const watcher = typeof ResizeObserver === "function" ? new ResizeObserver(ask) : null;
    watcher?.observe(document.body);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
      watcher?.disconnect();
    };
  }, []);

  // 리포트를 다시 받는 동안(다른 학생 · 기간을 고름) 본문 칸의 높이를 붙들어 둡니다 — 받는 동안 본문이 '모으고 있습니다'
  // 한 줄로 줄면 문서가 짧아져 **보던 자리(스크롤)가 맨 위로 튀었습니다**. 높이는 다 그려진 본문에서만 잽니다.
  useEffect(() => {
    const box = contentRef.current;
    if (!box || typeof ResizeObserver !== "function") return undefined;
    const watcher = new ResizeObserver(() => { if (!busyRef.current) contentHeight.current = box.offsetHeight; });
    watcher.observe(box);
    return () => watcher.disconnect();
  }, []);
  useLayoutEffect(() => {
    const box = contentRef.current;
    if (!box) return;
    box.style.minHeight = busy && contentHeight.current ? `${contentHeight.current}px` : "";
  }, [busy]);
  const [query, setQuery] = useState("");
  const activeTab = reportTabs.find((item) => item.id === tab) || reportTabs[1];
  const users = useMemo(() => mergeStudents(students), [students]);
  const search = query.trim().toLocaleLowerCase("ko");
  const visibleUsers = users.filter((student) => !search || [
    student.name,
    student.studentId,
    ...student.classes.map((classroom) => classroom.name),
  ].filter(Boolean).join(" ").toLocaleLowerCase("ko").includes(search));
  const panelId = `${id}-report-panel`;
  const directoryId = `${id}-directory-heading`;
  const countId = `${id}-directory-count`;

  function handleTabKeyDown(event, index) {
    let nextIndex;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % reportTabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index + reportTabs.length - 1) % reportTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = reportTabs.length - 1;
    else return;
    event.preventDefault();
    tabRefs.current[nextIndex]?.focus();
    onTabChange?.(reportTabs[nextIndex].id);
  }

  return <div className="bb-report-shell">
    <div className="bb-report-tabs" role="tablist" aria-label="분석 리포트 유형">
      {reportTabs.map((item, index) => <button
        key={item.id}
        ref={(node) => { tabRefs.current[index] = node; }}
        type="button"
        role="tab"
        id={`${id}-tab-${item.id}`}
        aria-selected={activeTab.id === item.id}
        aria-controls={panelId}
        tabIndex={activeTab.id === item.id ? 0 : -1}
        className="bb-report-tab"
        onClick={() => onTabChange?.(item.id)}
        onKeyDown={(event) => handleTabKeyDown(event, index)}
      >{item.label}</button>)}
    </div>

    <div className="bb-report-layout">
      <aside ref={directoryRef} className="bb-report-directory" aria-labelledby={directoryId} aria-busy={loading}>
        <div className="bb-report-directory-heading">
          <h2 id={directoryId}>사용자 목록</h2>
          <span id={countId} className="bb-report-directory-count" role="status">
            {loading && !users.length ? "불러오는 중" : `${visibleUsers.length} / ${users.length}명`}
          </span>
        </div>
        <label className="bb-report-search">
          <span className="bb-report-visually-hidden">이름, 학번 또는 학급 검색</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="이름 · 학번 · 학급 검색"
            aria-describedby={countId}
          />
        </label>
        <p className="bb-report-directory-hint">사용자를 선택해 개인별 기록을 살펴보세요.</p>
        <div className="bb-report-directory-scroll">
          {visibleUsers.length ? <ul className="bb-report-user-list">
            {visibleUsers.map((student) => <li key={student.uid}>
              <button
                type="button"
                className="bb-report-user"
                aria-pressed={selectedUid === student.uid}
                onClick={() => onSelectStudent?.(student)}
              >
                <span className="bb-report-user-avatar" aria-hidden="true">{student.emoji || "📖"}</span>
                <span className="bb-report-user-info">
                  <span className="bb-report-user-name">{student.name || "이름 미등록"}</span>
                  <span className="bb-report-user-meta">{student.studentId || "학번 미등록"}</span>
                  {student.classes.length > 0 && <span className="bb-report-user-classes">{student.classes.map((classroom) => classroom.name).filter(Boolean).join(" · ")}</span>}
                </span>
                {selectedUid === student.uid && <span className="bb-report-user-selected">선택</span>}
              </button>
            </li>)}
          </ul> : <p className="bb-report-directory-empty" role="status">
            {loading ? "사용자 목록을 불러오고 있어요." : users.length ? "검색 결과가 없습니다." : "등록된 사용자가 없습니다."}
          </p>}
        </div>
        {loading && users.length > 0 && <p className="bb-report-directory-updating" role="status">사용자 목록을 갱신하고 있어요.</p>}
      </aside>

      <div ref={contentRef} className={`bb-report-content${busy ? " is-holding" : ""}`} role="tabpanel" id={panelId} aria-labelledby={`${id}-tab-${activeTab.id}`} tabIndex={0}>
        {children}
      </div>
    </div>
  </div>;
}
