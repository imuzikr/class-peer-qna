"use client";
// =============================================================
// 책 광장의 창 — 가판대(독서 발자국) · 책꽂이(완독 감상)의 목록과, 책 한 권 보기 · 댓글
// -------------------------------------------------------------
// 연 장소 안에서 목록 ↔ 책 한 권(← 목록으로)을 오갑니다. 다른 장소는 창을 닫고 광장에서 엽니다.
//   · 목록 — '이번 주'에 글이 있는 책이 앞, 그전 책이 뒤(lib/readingPlaza.js의 plazaItems). '친구별'로 한 친구만.
//   · 가판대는 발자국만, 책꽂이는 한 권의 책만. '○○의 다른 책'도 같은 장소의 기록만 보여 줍니다.
//   · 완독해도 발자국은 가판대에 남고, 한 권의 책을 쓰면 그 감상이 책꽂이에 더해집니다.
// 목록은 광장이 이미 구독해 둔 것(shelves)을 받아 쓰고, 책 한 권 · 댓글은 그 책을 연 동안만 구독합니다.
// 댓글: 실명(학번 이름 · 선생님은 '선생님') · 고치기는 쓴 사람만('수정' → 저장 · 취소, 고친 댓글에는 '수정됨') ·
// 지우기는 쓴 사람과 선생님만(책 주인은 못 지움). 고치기 전 글과 지운 글은 담당 선생님만 읽는 이력에 남고
// (선생님 요청 — 교사 책 나눔의 '댓글 이력'), 학생 화면의 입력칸 아래에 '모든 댓글은 선생님이 확인할 수 있습니다.'가 섭니다.
// Enter는 줄바꿈, Ctrl/⌘+Enter가 보내기 · 저장(앱의 다른 채팅 칸과 같음). 고치는 칸의 Esc는 고치기만 접습니다.
// Esc · 배경 누르기로 닫힙니다 — 쓰던 댓글이 있으면 Esc로는 안 닫힙니다(lib/modal.js).
//
// **익명 광장**(share.anon — 이름 표시를 익명으로 고른 반 · 선생님 요청 2026년 12월 · docs/reading.md의 '책 광장 — 익명 · 모든 반 함께')
//   · 학생: 목록 · 책 · 댓글을 서버가 걸러 건넨 것으로 그립니다(별명 '🐌 다급한 달팽이' · 내 것에는 '나' · 책 주인의 댓글에는
//     '글쓴이'). 책은 열쇠(목록 한 줄의 uid 자리)로 가리키고, 연 책과 댓글은 30초마다 달라진 것이 있는지 묻습니다(실시간 아님).
//     '친구별' 고르개와 '○○의 다른 책'은 없습니다(한 학생의 책들이 서로 이어지지 않게 — 책마다 별명이 다름).
//   · 선생님: 지금처럼 실명 · 학번으로 보고, 그 옆에 학생 화면의 별명을 함께 봅니다. '모든 반 함께'(share.group)이면 책마다 반 이름.
// =============================================================
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { backdropClose } from "@/lib/modal";
import { formatTime } from "@/lib/dates";
import { addPlazaComment, deletePlazaComment, editPlazaComment, fetchPlazaNicks, refreshPlazaFeed, subscribePlazaBook, subscribePlazaComments, watchPlazaAnonBook } from "@/lib/data/plaza";
import { plazaNickLabel } from "@/lib/readingPlazaAnon";
import { geulnyangText } from "@/lib/geulnyang";
import { PLAZA_COMMENT_MAX, plazaCommentEdited, plazaDayLabel, plazaEntryForPlace, plazaFriends, plazaItems, plazaLogsNewestFirst, plazaNameLabel } from "@/lib/readingPlaza";

const PLACES = { stall: { name: "가판대", description: "독서 발자국" }, shelf: { name: "책꽂이", description: "완독 감상" } };
const number = (v) => Number(v || 0).toLocaleString("ko-KR");
const percent = (item) => Math.min(100, Math.max(0, Math.round((Number(item.read) || 0) / Math.max(1, Number(item.total) || 1) * 100)));

function Cover({ item, small = false }) {
  const [failed, setFailed] = useState(null);
  const image = item.cover && failed !== item.cover;
  // 표지가 없는 책은 제목으로 색을 정한 책등(네 가지 색 — 서재의 책 카드와 같은 생각)
  const tone = [...String(item.title || "")].reduce((sum, ch) => sum + ch.codePointAt(0), 0) % 4;
  return (
    <span className={`plaza-cover plaza-cover--${tone}${small ? " plaza-cover--small" : ""}${image ? " has-image" : ""}`} aria-hidden="true">
      {image ? <img src={item.cover} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(item.cover)} />
        : <span className="plaza-cover-title">{item.title}</span>}
    </span>
  );
}

function Stars({ rating }) {
  const n = Math.min(5, Math.max(0, Math.round(Number(rating) || 0)));
  return <span className="plaza-stars" role="img" aria-label={`별점 ${n} / 5`}>{"★".repeat(n)}<i>{"★".repeat(5 - n)}</i></span>;
}

function BookCard({ item, mine, onOpen }) {
  return (
    <li>
      <button type="button" className="plaza-card" onClick={onOpen}>
        <Cover item={item} />
        <span className="plaza-card-body">
          <span className="plaza-card-who">{plazaNameLabel(item)}{mine && <em>나</em>}{item.className && <small className="plaza-card-class">{item.className}</small>}</span>
          <strong className="plaza-card-title">{item.title}</strong>
          <span className="plaza-card-author">{item.author}</span>
          {item.place !== "shelf"
            ? <span className="plaza-card-progress"><span className="reading-progress"><i style={{ width: `${percent(item)}%` }} /></span>{number(item.read)} / {number(item.total)}쪽</span>
            // 완독한 책 — 한 권의 책을 썼으면 별점, 아직이면 '완독'(별 0개로 보이지 않게)
            : item.rating ? <Stars rating={item.rating} /> : <span className="plaza-card-progress">완독 · {number(item.total)}쪽</span>}
          {item.excerpt && <span className="plaza-card-excerpt">{item.excerpt}</span>}
          <span className="plaza-card-meta">
            {item.logs > 0 && <span>발자국 {number(item.logs)}</span>}
            <span className={item.comments ? "has" : ""}>댓글 {number(item.comments)}</span>
          </span>
        </span>
      </button>
    </li>
  );
}

function BookList({ place, shelves, loading, friendUid, myUid, anonStudent, share, onNavigate }) {
  const friends = useMemo(() => (anonStudent ? [] : plazaFriends(shelves).filter((f) => f[place] > 0)), [shelves, place, anonStudent]);
  // 고른 친구가 이쪽(가판대/책꽂이)에 책이 없으면 모두 보기로
  const friend = friendUid && friends.some((f) => f.uid === friendUid) ? friendUid : null;
  const { week, earlier } = useMemo(() => plazaItems(shelves, { place, friendUid: friend }), [shelves, place, friend]);
  const open = (item) => onNavigate({ book: { uid: item.uid, bookId: item.id, ...(item.classId ? { classId: item.classId } : {}) } });
  const isMine = (item) => item.mine ?? item.uid === myUid;
  const empty = !week.length && !earlier.length;
  return (
    <div className="plaza-list">
      <div className="plaza-list-tools">
        {/* 익명 광장의 학생에게는 '친구별'이 없습니다 — 책마다 별명이 달라 한 친구의 책을 모을 수 없고, 모아서도 안 됩니다 */}
        {!anonStudent && (
          <label className="plaza-friend">{share?.group ? "학생별" : "친구별"}
            <select value={friend ?? ""} onChange={(e) => onNavigate({ friendUid: e.target.value || null })}>
              <option value="">{share?.group ? "학생 모두" : "친구 모두"}</option>
              {friends.map((f) => <option key={f.uid} value={f.uid}>{plazaNameLabel(f)} · {f[place]}권</option>)}
            </select>
          </label>
        )}
        <p>{place === "stall" ? "책을 누르면 친구들이 남긴 독서 발자국을 읽을 수 있어요. 완독한 책의 발자국도 이곳에 남아요." : "책을 누르면 친구들이 쓴 완독 감상 ‘한 권의 책’을 읽을 수 있어요."}</p>
      </div>
      {share?.anon && (
        <p className="plaza-anon-note" role="note">
          {anonStudent
            ? `이 광장에서는 모두 별명으로 보여요 — 누가 쓴 글인지 친구들에게 보이지 않아요.${share.scope === "all" ? " 선생님의 다른 반 친구들의 책도 함께 놓여 있어요." : ""}`
            : `학생들에게는 이름 대신 별명으로 보여요(선생님께만 이름 · 학번이 보입니다).${share.group ? ` 함께 읽는 반 ${share.group.length}개의 책이 모여 있어요.` : ""}`}
        </p>
      )}
      {loading ? <div className="reading-loading" role="status"><span className="reading-loader" />광장의 책을 모으고 있어요.</div>
        : empty ? (
          <div className="reading-empty plaza-empty">
            <h3>{place === "stall" ? "아직 가판대에 놓인 책이 없어요." : "아직 책꽂이에 놓인 책이 없어요."}</h3>
            <p>{place === "stall" ? "독서 발자국을 남기면 그 기록이 이곳 가판대에 놓여요." : "‘한 권의 책’을 쓰면 완독 감상이 이곳 책꽂이에 놓여요."}</p>
          </div>
        ) : (
          <>
            <section className="plaza-group" aria-label="이번 주">
              <h4>이번 주 <span>{week.length}</span></h4>
              {week.length ? <ul className="plaza-grid">{week.map((item) => <BookCard key={item.key} item={item} mine={isMine(item)} onOpen={() => open(item)} />)}</ul>
                : <p className="reading-muted">이번 주에 새로 쓴 글이 아직 없어요. 아래에서 그전 책을 볼 수 있어요.</p>}
            </section>
            {earlier.length > 0 && (
              <section className="plaza-group" aria-label="그전">
                <h4>그전 <span>{earlier.length}</span></h4>
                <ul className="plaza-grid">{earlier.map((item) => <BookCard key={item.key} item={item} mine={isMine(item)} onOpen={() => open(item)} />)}</ul>
              </section>
            )}
          </>
        )}
    </div>
  );
}

// rows — 책 한 권 보기(BookView)가 받아 둔 댓글(null 아직). anon — 익명 광장의 학생 { key(책의 열쇠), refresh() }.
// nicks — [선생님 · 익명 광장] 학생 화면의 별명 { [uid]: 별명 }. 책이 바뀌면 key로 새로 섭니다(쓰던 칸 · 고치던 칸을 비움).
function Comments({ classId, owner, bookId, myUid, isTeacher, rows, anon = null, nicks = null }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmId, setConfirmId] = useState(null);
  const [editing, setEditing] = useState(null);   // 고치는 중인 내 댓글 { id, text }
  const [saving, setSaving] = useState(false);
  const inputId = useId();
  // 익명 광장의 학생은 책을 열쇠로 가리키고, 쓴 뒤 곧바로 다시 받습니다(실시간이 아니라서) — 목록의 댓글 수도 함께
  const keyed = anon ? { key: anon.key } : {};
  const changed = () => { if (anon) { anon.refresh(); refreshPlazaFeed(classId); } };
  // 고치던 댓글이 지워지면(다른 화면 · 선생님) 고치기를 접습니다
  useEffect(() => {
    if (editing && rows && !rows.some((c) => c.id === editing.id)) setEditing(null);
  }, [rows, editing]);
  useEffect(() => {
    if (!confirmId) return undefined;
    const timer = setTimeout(() => setConfirmId(null), 4000);
    return () => clearTimeout(timer);
  }, [confirmId]);

  // 방금 댓글로 받은 글냥({ gain, left }) — 한 줄 알림(6초 뒤 사라짐)
  const [gain, setGain] = useState(null);
  useEffect(() => {
    if (!gain) return undefined;
    const timer = setTimeout(() => setGain(null), 6000);
    return () => clearTimeout(timer);
  }, [gain]);

  async function submit() {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true); setError("");
    try {
      const result = await addPlazaComment(classId, owner, bookId, clean, undefined, keyed);
      setText("");
      changed();
      // 글냥 — 친구 책에 남긴 10자 이상 댓글에 5냥(하루 3개까지 · lib/geulnyang.js). 받았을 때만 한 줄로 알립니다.
      setGain(result?.geulnyang?.gain > 0 ? result.geulnyang : null);
    } catch (e) {
      setError(e?.message || "댓글을 남기지 못했어요.");
    } finally { setBusy(false); }
  }
  async function remove(id) {
    if (confirmId !== id) { setConfirmId(id); return; }
    setConfirmId(null); setError("");
    try { await deletePlazaComment(classId, id, keyed); changed(); } catch (e) { setError(e?.message || "댓글을 지우지 못했어요."); }
  }
  function startEdit(c) {
    setConfirmId(null); setError("");
    setEditing({ id: c.id, text: c.text });
  }
  async function saveEdit() {
    if (!editing || saving) return;
    const clean = editing.text.trim();
    if (!clean) { setError("댓글을 적어 주세요. 지우려면 ‘지우기’를 눌러 주세요."); return; }
    setSaving(true); setError("");
    try {
      await editPlazaComment(classId, editing.id, clean, keyed);
      setEditing(null);
      changed();
    } catch (e) {
      setError(e?.message || "댓글을 고치지 못했어요.");
    } finally { setSaving(false); }
  }
  return (
    <section className="plaza-comments" aria-label="댓글">
      <h4>댓글 <span>{rows?.length ?? 0}</span></h4>
      {rows === null ? <p className="reading-muted">댓글을 불러오고 있어요.</p>
        : rows.length === 0 ? <p className="reading-muted">아직 댓글이 없어요. 첫 댓글을 남겨 보세요.</p>
          : (
            <ol className="plaza-comment-list">
              {rows.map((c) => {
                const mine = c.mine ?? c.uid === myUid;
                const editingThis = editing?.id === c.id;
                // [선생님] 익명 광장 — 학생 화면에서 이 사람이 어떤 별명으로 보이는지 함께
                const seen = !c.byTeacher && nicks?.[c.uid] ? plazaNickLabel(nicks[c.uid]) : null;
                return (
                  <li key={c.id} className={c.byTeacher ? "by-teacher" : mine ? "by-me" : ""}>
                    <div className="plaza-comment-head">
                      <strong>{plazaNameLabel(c)}</strong>
                      {c.anon && c.owner && <em className="plaza-comment-tag">글쓴이</em>}
                      {c.anon && mine && <em className="plaza-comment-tag plaza-comment-tag--me">나</em>}
                      {seen && <span className="plaza-nick-hint" title="학생 화면에서는 이 별명으로 보여요">{seen}</span>}
                      <span>{c.at ? formatTime(c.at) : "방금 전"}</span>
                      {plazaCommentEdited(c) && <span className="plaza-comment-edited" title={c.editedAt ? `${formatTime(c.editedAt)} 고침` : "고친 댓글"}>수정됨</span>}
                      {(isTeacher || mine) && !editingThis && (
                        <span className="plaza-comment-tools">
                          {/* 고치기는 쓴 사람만(선생님도 학생 댓글은 지우기만) */}
                          {mine && <button type="button" className="plaza-comment-edit-btn" onClick={() => startEdit(c)}>수정</button>}
                          <button type="button" className="reading-text-danger" onClick={() => remove(c.id)}>{confirmId === c.id ? "한 번 더 누르면 지워요" : "지우기"}</button>
                        </span>
                      )}
                    </div>
                    {editingThis ? (
                      <div className="plaza-comment-edit">
                        <label className="reading-sr-only" htmlFor={`${inputId}-edit`}>댓글 고치기</label>
                        {/* autoFocus — '수정'을 누른 그 칸에서 곧바로 고쳐 쓰게(누른 사람이 연 칸이라 초점을 옮겨도 놀라지 않음) */}
                        <textarea id={`${inputId}-edit`} rows={2} maxLength={PLAZA_COMMENT_MAX} value={editing.text} disabled={saving} autoFocus
                          onChange={(e) => setEditing({ id: c.id, text: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing) return;
                            // Esc는 고치기만 접습니다(창은 그대로 — lib/modal.js가 preventDefault를 보고 비켜 감)
                            if (e.key === "Escape") { e.preventDefault(); setEditing(null); }
                            else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveEdit(); }
                          }} />
                        <div className="plaza-comment-send">
                          <span className="reading-field-count">{editing.text.length} / {PLAZA_COMMENT_MAX} · Ctrl+Enter로 저장</span>
                          <span className="plaza-comment-edit-actions">
                            <button type="button" className="btn-ghost" disabled={saving} onClick={() => setEditing(null)}>취소</button>
                            <button type="button" className="btn-primary" disabled={saving || !editing.text.trim() || editing.text.trim() === c.text} onClick={saveEdit}>{saving ? "저장 중…" : "저장"}</button>
                          </span>
                        </div>
                      </div>
                    ) : <p>{c.text}</p>}
                  </li>
                );
              })}
            </ol>
          )}
      {error && <div className="reading-error" role="alert">{error}</div>}
      <div className="plaza-comment-form">
        <label className="reading-sr-only" htmlFor={inputId}>댓글 쓰기</label>
        <textarea id={inputId} rows={2} maxLength={PLAZA_COMMENT_MAX} value={text} disabled={busy}
          placeholder="읽고 든 생각이나 궁금한 점을 남겨 보세요."
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
        {/* 학생에게 — 고치거나 지운 댓글도 선생님이 볼 수 있다는 것을 미리 알립니다(선생님이 정한 말) */}
        {!isTeacher && <p className="plaza-comment-notice">{anon ? "익명으로 보이지만, 모든 댓글은 선생님이 누가 썼는지 확인할 수 있습니다." : "모든 댓글은 선생님이 확인할 수 있습니다."}</p>}
        {gain && <p className="plaza-comment-gain" role="status">글냥 +{geulnyangText(gain.gain)} · {gain.left > 0 ? `오늘 ${gain.left}번 더 받을 수 있어요` : "오늘 받을 댓글 글냥을 모두 받았어요"}</p>}
        <div className="plaza-comment-send">
          <span className="reading-field-count">{text.length} / {PLAZA_COMMENT_MAX} · Ctrl+Enter로 보내기</span>
          <button type="button" className="btn-primary" disabled={busy || !text.trim()} onClick={submit}>{busy ? "보내는 중…" : "댓글 남기기"}</button>
        </div>
      </div>
    </section>
  );
}

function BookView({ classId, shelves, target, place, myUid, isTeacher, anonStudent, share, onNavigate }) {
  const [book, setBook] = useState(undefined);   // undefined 아직 · null 광장에 없음
  const [comments, setComments] = useState(null);
  const [bookKey, setBookKey] = useState(null);   // [익명 광장의 학생] 서버가 준 이 책의 열쇠
  const watch = useRef(null);
  // 그 책의 반 — 선생님의 '모든 반 함께'에서는 다른 반의 책일 수 있습니다(댓글도 그 반에 적힘)
  const home = target.classId ?? classId;
  useEffect(() => {
    setBook(undefined); setComments(null); setBookKey(null);
    if (anonStudent) {
      // 서버에 묻습니다 — 목록에서 고른 책은 열쇠(uid 자리)로, 책꽂이의 '광장에서 보기'로 온 내 책은 책 번호로
      const off = watchPlazaAnonBook(classId, target.uid === myUid ? { bookId: target.bookId } : { key: target.uid },
        (value) => { setBook(value.book ?? null); setComments(value.comments ?? []); setBookKey(value.key ?? null); },
        () => { setBook((now) => now ?? null); setComments((now) => now ?? []); });
      watch.current = off;
      return () => { watch.current = null; off(); };
    }
    const offBook = subscribePlazaBook(home, target.uid, target.bookId, setBook, () => setBook(null));
    const offComments = subscribePlazaComments(home, target.uid, target.bookId, setComments, () => setComments([]));
    return () => { offBook(); offComments(); };
  }, [classId, home, target.uid, target.bookId, anonStudent, myUid]);
  // [선생님 · 익명 광장] 학생 화면의 별명 — 책을 열 때와 댓글 쓴 사람이 늘 때 한 번씩(서버의 셈 — 읽기는 접근 확인뿐)
  const writerIds = useMemo(() => [...new Set((comments ?? []).filter((c) => !c.byTeacher && c.uid).map((c) => c.uid))].join(","), [comments]);
  const [nicks, setNicks] = useState(null);
  const teacherAnon = isTeacher && share?.anon === true;
  const commentsReady = comments !== null;
  useEffect(() => {
    setNicks(null);
    if (!teacherAnon || !commentsReady) return undefined;
    let alive = true;
    fetchPlazaNicks(home, target.uid, target.bookId, writerIds ? writerIds.split(",") : [])
      .then((value) => { if (alive) setNicks(value); }).catch(() => {});
    return () => { alive = false; };
  }, [teacherAnon, home, target.uid, target.bookId, writerIds, commentsReady]);
  const owner = anonStudent ? null : shelves.find((s) => s.uid === target.uid && (s.classId ?? home) === home);
  const others = (owner?.books ?? []).filter((b) => b.id !== target.bookId).map((b) => plazaEntryForPlace(b, place)).filter(Boolean);
  const logs = useMemo(() => plazaLogsNewestFirst(book?.logs ?? []), [book]);

  if (book === undefined) return <div className="reading-loading" role="status"><span className="reading-loader" />책을 펼치고 있어요.</div>;
  if (!book || (place === "shelf" ? !book.review : logs.length === 0)) {
    return (
      <div className="reading-empty plaza-empty">
        <h3>{!book ? "광장에서 내려간 책이에요." : `이 책의 ${PLACES[place].description}이 없어요.`}</h3>
        <p>지금은 이곳에서 볼 기록이 없어요. 목록에서 다른 책을 골라 보세요.</p>
        <button type="button" className="btn-primary" onClick={() => onNavigate({ book: null })}>목록으로</button>
      </div>
    );
  }
  const mine = book.mine ?? book.uid === myUid;
  return (
    <div className="plaza-book">
      <div className="plaza-book-top">
        <Cover item={book} />
        <div className="plaza-book-info">
          <span className="plaza-card-who">{plazaNameLabel(book)}{mine && <em>나</em>}{owner?.className && <small className="plaza-card-class">{owner.className}</small>}
            {nicks?.owner && <span className="plaza-nick-hint" title="학생 화면에서는 이 별명으로 보여요">{plazaNickLabel(nicks.owner)}</span>}</span>
          <h3>{book.title}</h3>
          <p>{book.author}</p>
          <span className="plaza-card-progress"><span className="reading-progress"><i style={{ width: `${percent(book)}%` }} /></span>{number(book.read)} / {number(book.total)}쪽 · {book.status === "completed" ? "완독" : book.status === "paused" ? "잠시 멈춤" : "읽는 중"}</span>
        </div>
      </div>
      {place === "shelf" && book.review && (
        <section className="plaza-review" aria-label="한 권의 책">
          <h4>한 권의 책 <Stars rating={book.review.rating} /></h4>
          <p>{book.review.text}</p>
        </section>
      )}
      {place === "stall" && (
        <section className="plaza-logs" aria-label="독서 발자국">
          <h4>독서 발자국 <span>{number(book.logCount ?? logs.length)}</span></h4>
          {logs.length ? (
            <ol>
              {logs.map((log) => (
                <li key={log.id}>
                  <div className="plaza-log-date"><strong>{plazaDayLabel(log.date)}</strong><span>{log.startPage}–{log.endPage}쪽</span></div>
                  <p>{log.notes}</p>
                </li>
              ))}
            </ol>
          ) : <p className="reading-muted">아직 남긴 발자국이 없어요.</p>}
          {(book.logCount ?? 0) > logs.length && <p className="reading-help">최근 발자국 {logs.length}개만 보여요.</p>}
        </section>
      )}
      {others.length > 0 && (
        <section className="plaza-others" aria-label="다른 책">
          <h4>{mine ? "광장에 있는 나의 다른 책" : `${book.name || "이 친구"}의 다른 책`}</h4>
          <ul>
            {others.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => onNavigate({ book: { uid: target.uid, bookId: b.id, ...(target.classId ? { classId: target.classId } : {}) } })}>
                  <Cover item={b} small />
                  <span><strong>{b.title}</strong><small>{PLACES[place].description} · {PLACES[place].name}</small></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Comments key={`${home}:${target.uid}:${target.bookId}`} classId={anonStudent ? classId : home} owner={target.uid} bookId={target.bookId} myUid={myUid} isTeacher={isTeacher} rows={comments}
        anon={anonStudent ? { key: bookKey, refresh: () => watch.current?.refresh() } : null} nicks={nicks?.writers ?? null} />
    </div>
  );
}

// share — { anon, scope, group } 이 반의 이름 표시 · 함께 읽기 범위(app/books/page.js의 plazaShare). 없으면 실명 · 반별.
export default function PlazaPanel({ classId, user, isTeacher = false, shelves, loading = false, place, friendUid, book, share = null, onNavigate, onClose }) {
  const titleId = useId();
  const panelRef = useRef(null);
  const myUid = user?.uid;
  const anonStudent = share?.anon === true && !isTeacher;
  // 익명 광장의 목록은 실시간이 아닙니다 — 목록이 보일 때(창을 열 때 · 책에서 돌아올 때) 다시 받습니다(받은 지 15초 안이면 그대로)
  const onList = !book;
  useEffect(() => { if (anonStudent && onList) refreshPlazaFeed(classId, 15000); }, [anonStudent, onList, classId]);
  // 열릴 때 창으로 초점을 옮기고, 닫히면 광장이 무대로 되돌립니다(ReadingPlaza의 onClose).
  useEffect(() => { panelRef.current?.focus({ preventScroll: true }); }, []);
  // 책을 바꾸거나 목록으로 돌아오면 창 맨 위부터
  useEffect(() => { if (panelRef.current) panelRef.current.scrollTop = 0; }, [book?.uid, book?.bookId, book?.classId, place]);
  return (
    <div className="plaza-panel-backdrop" {...backdropClose(onClose)}>
      <section className="plaza-panel" ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <header className="plaza-panel-head">
          {book ? <button type="button" className="btn-ghost plaza-back" onClick={() => onNavigate({ book: null })}>← 목록</button> : null}
          <h2 id={titleId}>{PLACES[place].name}<small>{PLACES[place].description}</small></h2>
          <button type="button" className="reading-close plaza-close" aria-label="닫기" onClick={onClose}>×</button>
        </header>
        {book
          ? <BookView classId={classId} shelves={shelves} target={book} place={place} myUid={myUid} isTeacher={isTeacher} anonStudent={anonStudent} share={share} onNavigate={onNavigate} />
          : <BookList place={place} shelves={shelves} loading={loading} friendUid={friendUid} myUid={myUid} anonStudent={anonStudent} share={share} onNavigate={onNavigate} />}
      </section>
    </div>
  );
}
