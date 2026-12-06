# 책 나눔 — 독서 기록 · 성장 (책이을에서 옮겨 옴)

학생의 책꽂이 · 독서 발자국 · 경험치 · 레벨 · 뱃지, 그리고 뒤 단계에서 여는 리더보드 · 캐릭터 · 펫 ·
책 광장 · 교실 · 개인 아지트의 배움나눔 쪽 기준 문서입니다.

## 먼저 지킬 것

- 메뉴 이름은 **'책 나눔'**(띄어 씀 · 선생님 요청 · 2026년 12월 — 한때 '책 봄'). 옛 이름을 화면 · 문서에 다시 쓰지 않습니다. 원래 앱(class-book-worksheets)은 한때 이름이 '책나눔'이었고 지금은 **책이을**이라, 이 문서는 그 앱을 '책이을'로 적습니다. 저장 경로 · 기술 식별자(`bookbom` 등)는 그대로입니다.
- 책 나눔의 자료(서재 · 경험치 · 뱃지 · 반 집계 · 순위 · 펫)는 **서버만** 읽고 씁니다(Vercel의 `app/api/reading/` — Admin SDK). 화면에서 Firestore로 곧바로 읽거나 쓰는 길을 만들지 않습니다(규칙도 닫혀 있음).
- 서버의 `firebase-admin`은 **13.x**입니다. 14로 올리지 않습니다(책이을에서 올렸다가 Vercel에서 책 나눔 API가 모두 500이 됨 — 로컬 빌드 · 시험은 통과했음).
- 서버 쪽(`lib/server/` · `app/api/`)을 고치면 **main에 올리기 전에 Vercel 미리 보기 주소에서** 실제로 눌러 봅니다. 로컬 통과는 Vercel에서 도는 것을 보장하지 않습니다.
- 기능은 **단계별로** 엽니다(`lib/readingRollout.js`의 `READING_STAGE`). 선생님과 정한 차례이고, 숫자를 올리기 전에 그 단계의 규칙 · 설정 · 확인이 끝나야 합니다(아래 '단계').
- 책 나눔은 **반마다 기본 꺼짐**입니다(`readingEnabled`). 선생님이 '책 나눔 설정'에서 켠 반에만 보입니다.
- 순위 · 광장 이름표 · 댓글 · 광장 대화의 이름은 **실명**입니다(선생님 결정 — 프로필의 `realName` · `studentId`). 익명 닉네임(`displayName`)을 쓰지 않습니다.
  - **하나만 예외 — 책 광장의 글과 댓글**은 선생님이 책 나눔 설정에서 이름 표시를 **익명**으로 고른 반에서 별명("다급한 달팽이" 식)으로 보입니다(선생님 요청 · 2026년 12월 — 아래 '책 광장 — 익명 · 모든 반 함께'). 광장을 걷는 캐릭터의 이름표 · 광장 대화 · 순위는 그때도 실명입니다. 이 별명은 프로필의 `displayName`과 무관합니다(책마다 서버가 정함).
- **익명인 반의 학생에게는 계정 번호(uid)가 닿으면 안 됩니다**(반 친구의 프로필을 읽을 수 있으므로). 규칙의 `plazaOpenHere`(`plazaNameMode != 'anon'`)를 풀지 않고, 서버가 건네는 칸(`lib/readingPlazaAnon.js`의 `anon…`)에 uid · 이름 · 학번 · 반 · 진짜 책 번호를 더하지 않습니다. `config/plazaAlias`(서버만 읽는 비밀)의 읽기를 규칙에 열지 않습니다.
- 이름 표시(실명 · 익명)는 **한 번 정하면 광장에 글 · 댓글이 있는 동안 바꿀 수 없습니다**(서버가 막음 · 선생님 결정). 화면이 곧바로 바꾸는 길을 만들지 않습니다. 익명 광장의 학생 화면에 '친구별' 고르개 · '○○의 다른 책'을 되살리지 않습니다(책마다 별명이 다름).
- **학생이 탈퇴해도, 익명인 반에서 그 학생이 친구 책에 단 댓글 · 이력은 지우지 않습니다**(선생님 결정 · 2026년 12월 — 제 반 친구의 책이든 다른 반의 책이든 · 별명으로만 보여 누구의 글인지 알 수 없으므로. 지우는 것은 그 학생의 책과 거기 달린 댓글 · 실명인 반은 쓴 댓글도 지금처럼 지움 · `purgeStudentData`에 지우기를 되살리지 마세요).
- 책이을에서 가져온 것은 **틀(코드 · 그림)뿐**입니다. 계정 · 반 · 독서 기록은 옮기지 않습니다(선생님 결정).
- 프로필의 `readingPet` · `readingLevel`은 서버만 적습니다 — 가입 · 고치기 규칙에 그 칸을 열지 않습니다.
- 프로필 메뉴의 '관리자 설정'(역할 관리 · 최고 관리자)과 '책 나눔 설정'(교사)은 다른 화면입니다. 이름을 합치지 않습니다.
- 책 나눔 설정의 스위치는 **내가 만든 반에만** 적습니다(최고 관리자도 — 다른 선생님 반을 한꺼번에 켜지 않게).
- 책 나눔 설정은 **왼쪽에 묶음 목록(이름 · 설명 · 켜진 수), 오른쪽에 고른 묶음의 설정**입니다(선생님 요청 · 2026년 12월 — 한때 묶음마다 카드를 늘어놓았음 · 되돌리지 마세요). 오른쪽은 묶음 이름이 맨 위에 선 흰 상자에 기능마다 한 줄(스위치 오른쪽)이고, 고른 묶음은 이 기기에 기억합니다. 묶음은 독서 기록 · 리더보드(리더보드 · 독서 TOP 3 · 독서 맵) · 책 광장(상자 둘 — '책 광장': 책 광장 → 광장 대화 · 교실 · 개인 아지트 / '독서 캐릭터와 펫': 독서 캐릭터(책 광장과 따로) → 독서 펫, 독서 펫을 켜면 그 아래에 펫 미리보기 · 펫 먹이 · 독서량 · 쉬는 날 — 선생님 요청 · 2026년 12월, 직전의 '독서 광장' · '함께 읽기'를 합침)이고, 화면 이름은 '독서 캐릭터 · 독서 펫'입니다(선생님 요청 · 2026년 12월). 화면은 책이을과 같은 `components/AdminSettingsPanel.jsx` · `app/styles/62-reading-settings.css`(책이을 `READING_GROWTH.md`의 '관리자 설정').
- 교실의 출석부로 출석을 확인한 날에는 공부방의 '출석하기' 단추를 그리지 않습니다(선생님 결정). 되살리지 않습니다.
- 상단바 가운데는 독서 TOP 3입니다(선생님 결정). 전광판을 그 자리에 되살리지 않습니다.
- 대시보드는 **두 갈래 탭**입니다(선생님 요청 · 2026년 12월) — '배움나눔 대시보드'(교사 `/admin` · 학생 `/report`, 원래 화면)와 '책 나눔 대시보드'(`/dashboard` — 아래 '책 나눔 대시보드' 절). 탭 줄은 `components/DashboardTabs.jsx` 하나를 세 화면이 상단바 바로 아래에 답니다 — 한쪽에만 따로 만들지 않습니다.

## 단계

| 단계 | 여는 것 | 상태 |
|---|---|---|
| 1 | 서버 · 책꽂이 · 독서 발자국 · 한 권의 책 · 경험치 · 레벨 · 뱃지 · 도서 검색(카카오 — 기본 꺼짐) | 미리 보기에서 확인함(2026-12-01 — 읽기 · 저장 · 교사 화면) |
| 2 | 리더보드 · 독서 맵 · 독서 TOP 3(상단바 가운데 — 전광판 자리) · 학생 캐릭터 · 학생 펫(미리보기 · 먹이) · '우리 반 랭킹' 탭 | 미리 보기에서 확인함(2026-12-01) |
| 3 | 책 광장 · 교실 · 광장 대화(Realtime Database) | 미리 보기에서 확인함(2026-12-01 — 규칙 두 개 게시 · 자리표대로 책상 · 함께 있는 친구) |
| 4 | 개인 아지트 | 코드 완료(`READING_STAGE` 4) · 미리 보기 확인 대기 |

- 잠금은 `lib/readingRollout.js` 한 곳입니다. 아직 열지 않은 단계의 기능은 **반 설정과 상관없이 꺼진 것으로** 판정합니다 — 화면도 서버도 같은 함수를 씁니다(`lib/reading.js`의 `rankingEnabled` · `readingTopOn` · `plazaOn` · `hideoutOn`, `lib/readingPet.js`의 `petEnabled`, `lib/readingCharacter.js`의 `characterChoiceEnabled`). 책 나눔 설정 화면도 열린 단계의 스위치만 그립니다(`featureOpen`).
- 단계를 올릴 때는 `READING_STAGE` 숫자 하나를 고칩니다. 미리 보기에서만 다음 단계를 켜 보려면 Vercel의 Preview 환경에 `NEXT_PUBLIC_READING_STAGE=2`처럼 넣습니다(화면은 빌드할 때, 서버는 실행할 때 읽음).
- 단위 시험 · 서버 시험은 모든 단계를 연 채 돕니다(`tests/unit/register.mjs` · `npm run test:reading-server`).

### 다음 단계에서 할 일 (아직 안 한 것)

- **2단계에서 남긴 것**: 개인정보처리방침(`components/policies/PrivacyContent.jsx`)에 '책 나눔의 순위에 실명이 반 친구에게 보인다'는 안내(문구는 선생님이 정함) · 책이을의 '첫 만남'(반에 막 들어온 학생의 큰 알 화면)과 '내 프로필' 창 안의 캐릭터 · 펫 칸은 옮기지 않음.
- **3단계에서 남긴 것**: 반에서 빼기만 한 학생의 광장 입장권은 곧바로 걷지 않습니다(서버가 다시 내주지 않아 만료되면 사라짐) · App Check를 Realtime Database에 강제할지는 정하지 않음(지금은 규칙과 서버가 내주는 입장권으로 막음).
- **main에 올리기 전**: 함수를 한 번 다시 배포합니다(3단계의 광장 정리 · `functions/plazaLive.js` — 아래 '배포 차례').

## 2단계에서 배움나눔에 맞춘 것

- **상단바 가운데**: **독서 TOP 3가 기본**입니다(선생님 결정 · 2026-12-01 "독서 TOP 3를 기본값으로"). 책 나눔을 켜고 '독서 TOP 3'를 끄지 않은 반에서 `components/ClassTopReaders.jsx`가 서고, 그 밖의 반 · 반이 없는 화면에서는 그 자리가 비어 있습니다(`components/TopNav.jsx`). 한때 그 밖의 반에서는 전광판(`AppMarquee`)이 섰는데 상단바에서 내렸습니다 — **되살리지 마세요**(되살리려면 선생님께 먼저 여쭙니다). 전광판의 조각(`components/AppMarquee.jsx`) · 자료 함수 · 규칙(`meta/marquee`)은 지우지 않고 남겨 두었습니다(부르는 화면이 없음). CSS는 `app/styles/63-reading-topbar.css`.
- **상단바의 책 나눔 일**(TOP 3를 세울지 · 내 캐릭터 · 알 받기 · 펫 먹이 알림)은 `components/reading/useTopbarReading.js` 한 곳입니다. 상단바가 이미 구독하는 반 문서로 판정하고, 책 나눔의 자료 함수(`lib/data/reading.js`)는 **캐릭터나 펫을 쓰는 반에서만** 내려받습니다 — 책 나눔을 안 켠 반의 화면은 그대로입니다.
- **내 캐릭터**: 프로필 메뉴의 **'내 캐릭터'**(`components/UserProfile.jsx` — 책 나눔과 학생 캐릭터를 켠 반에서만)가 고르기 창(`components/reading/CharacterChooser.jsx`)을 엽니다. 프로필 동그라미의 얼굴은 지금까지처럼 이모지입니다(질문방의 익명 닉네임과 함께 쓰는 자리라 바꾸지 않음). 리더보드의 내 줄에서도 고릅니다.
- **알**: 학생이 책 나눔을 켠 반의 화면을 열면 상단바가 알을 한 번 받아 줍니다(무작위 · 알 단계 동안 비밀). 책이을의 '첫 만남'은 없습니다.
- **교사 명단의 펫**: 사용자 디렉터리(`lib/data/users.js`)가 `readingPet`을 싣고 `lib/roster.js`가 `pet`으로 붙입니다. 학생마다 이 반에 들어온 날은 펫 먹이를 켠 반의 책 나눔을 연 동안에만 따로 받습니다(`subscribeClassJoinDates` — `lib/data/rewards.js`).
- **순위의 이름**: 서버가 프로필의 실명을 싣되, 옛 계정처럼 실명 칸에 '학번+이름'이 한 덩이로 든 경우 학번과 이름으로 가릅니다(`lib/workspaceName.js` — 화면의 명단과 같은 셈 · `lib/server/readingService.js`의 `plazaIdentity`).

## 3단계에서 배움나눔에 맞춘 것

- **Realtime Database**: 주소(싱가포르)는 `next.config.mjs`가 `NEXT_PUBLIC_FIREBASE_DATABASE_URL`의 기본값으로 넣습니다(공개 주소 — Vercel 환경 변수로 넣으면 그 값이 이김). CSP `connect-src`에 `*.firebasedatabase.app`을 더했습니다. 규칙은 `database.rules.json`(책이을 것 그대로) — **`npm run deploy`가 저절로 올리지 않습니다**. `npm run deploy -- --database-only` 또는 콘솔의 Realtime Database → 규칙에 붙여 넣습니다.
- **Firestore 규칙**: `classes/{c}` 아래 `plazaShelves` · `plazaBooks` · `plazaComments`(반 학생은 책 나눔과 책 광장을 켠 반에서만 읽음) · `plazaCommentLog`(담당 교사 · 관리자만) — 읽기만 열고 쓰기는 서버만. 시험 `tests/rules/plaza.test.mjs` · `tests/rules/plazaLive.test.mjs`(규칙 시험이 Realtime Database 에뮬레이터도 띄움).
- **교실의 출석 · 자리표**: 배움나눔의 것을 그대로 읽습니다 — 자리표는 `seatLayouts/default`, 출석은 공부방의 '출석하기'와 같은 기록(`markStudyAttendance`). 책방 페이지(`app/books/page.js`)가 묶음(`classroomProps`)을 만들어 무대에 넘깁니다. 학생의 오늘 출석은 교실을 켠 반의 책 나눔을 연 동안에만 한 건 구독합니다(`subscribeMyAttendanceOn`). 무대의 '자리 배정하기'는 공부방의 수업 관리로 갑니다.
- **모두 이동**(선생님의 '모두 교실로 · 모두 광장으로'): 알림 띠(`components/reading/ClassMoveBanner.jsx`)는 상단바가 아니라 **책방 페이지가, 교실을 켠 반의 책 나눔 · 리더보드를 보는 동안에만** 답니다. 책이을은 어느 화면에 있든 책 광장으로 데려오지만, 배움나눔은 공부방 · 질문방 · 독서 활동처럼 글을 쓰는 화면이 많아 그 화면의 학생은 데려오지 않습니다. 신호는 반 목록을 받는 그 자리에서 먼저 먹입니다(`moveWatchRef` — 그린 뒤에만 먹이면 10초를 세지 않고 곧바로 옮겨 감).
- **맵 위의 '모두 교실로 · 모두 광장으로'는 두 단추를 늘 함께 둡니다**(선생님 요청 · 2026-12-01 "항상 … 버튼이 모두 표시 — 다른 공간에 있는 학생들을 부르기 위해서도"). 책이을은 저쪽 방의 단추 하나만 둡니다. 지금 있는 방의 단추를 누르면 선생님은 그대로 있고 다른 곳의 학생만 이리로 옵니다(끝나면 '다른 곳에 있던 학생들을 … 불렀어요' 한 줄). 왼쪽 팻말이 셋(463px)이라 무대 칸이 860px 아래면 오른쪽 단추 줄 · 책꽂이 이름표를 한 줄 내립니다(`components/reading/plaza.css`의 `.has-gather` — 한때 520px). **되돌리려면 선생님께 먼저 여쭙니다.**
- **맵 위의 '대화 목록'**(선생님만 · 광장 대화를 켠 반 — 선생님 요청 · 2026-12-01): 광장에서는 가판대 · 책꽂이 옆 같은 크기의 셋째 단추, 교실에서는 오른쪽 알림 줄 맨 위. 누르면 **반 전체의 광장 대화**(함께한 사람 이름 · 펴면 말 전체 · 지우기)가 뜹니다 — 교사 책 나눔의 학생 화면 '광장 대화' 창(`components/reading/PlazaTalkHistory.jsx`)을 학생 없이 연 모습입니다. 서버는 `talkHistory`에 `all: true`를 받아(`lib/server/readingService.js`) 사람마다의 기록 찾기(`plazaTalkBy/{반}`)를 통째로 읽고 가장 최근 40개를 고릅니다 — 대화 번호가 무작위라 때의 차례로 곧바로 물을 수 없어서이고, **규칙 · 색인은 그대로**입니다. **창은 탭 둘**입니다(선생님 요청 · 2026-12-01) — 왼쪽 '선생님과 나눈 대화' · 오른쪽 '학생끼리 나눈 대화'(같은 크기 · 탭마다 개수 · '모두 지우기'와 개수 줄은 지금 탭의 것). 가르는 셈은 `lib/readingPlazaTalk.js`의 `splitTalksByTeacher`(함께했던 사람에 선생님이 한 번이라도 있으면 왼쪽 — 서버가 응답에 싣는 이 반 선생님의 `teacherUid`와 지금 보는 사람으로)이고, 서버는 **탭마다 40개씩** 고릅니다(한데 묶어 40개면 학생끼리의 대화가 많은 반에서 선생님과 나눈 대화가 밀림). 담당 교사 · 관리자만(학생 · 다른 반 선생님 403). 자료 함수 `fetchClassPlazaTalks`(`lib/data/plazaLive.js`). 시험 `tests/server/plazaTalk.test.mjs`('선생님의 대화 목록').
  - 실측(데모): 1440 · 1100 · 900px 한 줄(왼쪽 셋 144px씩 · 오른쪽 셋 171/104px씩) · 768 · 600px 오른쪽 단추가 둘째 줄 · 420 · 360px 겹침 0 · 교실 '대화 목록' 87px · 가로 넘침 0 · 대화 하나를 나눈 뒤 목록에 '송다은 · 선생님 · 말 3개'.
- **공부방의 '출석하기' 단추**: 교실의 출석부로 출석을 확인한 날에는 그리지 않습니다(선생님 결정 · 2026-12-01 — 제자리에 앉아야만 출석. 안 가리면 앉지 않은 학생이 공부방에 와서 단추로 출석함). `app/study/page.js`의 `classroomRollDay`(판정 `lib/reading.js`의 `classroomRollToday`). '출석 관리' 창으로만 출석을 받은 날 · 교실을 켜지 않은 반은 지금까지처럼 단추. 가리는 것은 화면이고 규칙은 그대로입니다.
- **탈퇴 · 반 삭제**: `functions/index.js`가 광장의 공유 사본과 댓글 · 댓글 이력을 지우고, `functions/plazaLive.js`가 Realtime Database의 입장권 · 자리 · 광장 대화를 지웁니다.

## 4단계에서 배움나눔에 맞춘 것

- **개인 아지트**는 책이을의 화면 · 셈 · 그림을 그대로 씁니다(`components/reading/ReadingHideout.jsx` · `TeacherHideoutBrowser.jsx` · `TeacherHideoutGallery.jsx` · `lib/readingHideout*.js` · `public/reading-hideout/`). 약속은 `HIDEOUT.md`가 기준입니다. 고친 것은 잠금 숫자 하나(`READING_STAGE` 4)와 아래 데모 자료뿐입니다.
- **켜는 곳**: 책 나눔 설정의 '책 광장' 묶음 **'개인 아지트'** — 책 광장이 켜져 있어야 켤 수 있고(**교실과는 따로** — 선생님 요청 · 2026년 12월, 교실을 끈 반은 광장 오른쪽 위 포털 하나) 기본 꺼짐입니다.
- **들어가는 길**: 학생과 선생님 모두 책 광장 오른쪽 위 · 교실 오른쪽 아래의 **'나의 아지트로'** 포털. 선생님이 학생 방을 볼 때는 교사 책 나눔에서 학생을 고른 뒤 탭 줄의 **'아지트 보기'**(반 전체 목록 → 학생 방 · 읽기만).
- **자료**: 방은 `users/{uid}/reading/hideout` 한 장(서버만 — `/api/reading/hideout`). **규칙 · 색인 · Realtime Database는 4단계에서 바뀌지 않습니다.** 학생 탈퇴 때는 `functions/index.js`가 `users/{uid}/reading` 아래를 통째로 지우므로 방도 함께 지워집니다(1단계에 넣은 그 정리).
- **데모 자료**: 체험반에 `hideoutEnabled`를 켜 두었고(`lib/demoClassroom.js`), 선생님이 학생 방을 볼 때 학생을 찾는 자리는 책이을의 `mock.demoUsers` 대신 체험반 명단(`DEMO_STUDENTS`)을 봅니다(`lib/data/readingHideout.js` — 배움나눔의 데모 자료에는 그 목록이 없어 '이 반의 학생이 아닙니다'로 막혔음).
- **'아지트 보기' 목록은 반 전체를 한 번의 요청으로 받습니다**(선생님 신고 · 2026-12-01 "학생 수가 많으니 모든 아지트가 보이기까지 시간이 걸린다"). 책이을은 학생마다 한 번씩(넷씩 나란히) 부르는데, 요청마다 토큰 · 반 · 소속 · 프로필을 다시 확인해 스물몇 명이면 한참 걸렸습니다. 배움나눔은 `/api/reading/hideout?classId=…&all=1`(`lib/server/readingService.js`의 `getClassHideouts`)이 담당 교사 · 관리자인지 **한 번** 확인하고 명단 · 프로필 · 서재 · 방을 묶어 읽어, 학생마다 받던 것과 **같은 모양**(`{ room, progress, petGrowthXp }`)으로 돌려줍니다 — 읽는 문서도 줄어듭니다(학생마다 7건쯤 → 3건). 화면(`components/reading/TeacherHideoutGallery.jsx` · `lib/data/readingHideout.js`의 `fetchClassHideouts`)은 그 응답에 없는 학생과 묶음 요청이 실패한 때만 예전처럼 학생마다 묻습니다('다시 불러오기'도 그 길). 학생 방 상세 · 이전 · 다음은 받아 둔 것을 그대로 씁니다. 서버는 트랜잭션 없이 읽습니다(권한 확인과 명단 질의를 나란히 → 학생 문서 한 묶음 — 왕복 두 번). 응답의 `Server-Timing` 헤더가 구간마다 걸린 시간(`auth` 토큰 확인 · `access` 권한과 명단 · `rooms` 학생 문서 · `shape` 셈 · `total` · `inst` 이 서버 인스턴스가 받은 요청 수 — 1이면 막 깨어남)을 적습니다 — 느리다는 신고가 오면 추측하지 말고 이 값부터 봅니다. **미리 깨우기**: 실측(미리 보기 · 28명)에서 서버 안은 0.41 ~ 0.49초인데 브라우저는 1.2 ~ 1.8초였고 두 번 모두 `inst` 1(막 깨어난 인스턴스)이라, 교사 책 나눔 화면(`components/reading/TeacherReadingView.jsx`의 `warmGallery`)이 열릴 때와 '아지트 보기' 단추에 마우스 · 초점이 갈 때 목록의 코드를 미리 내려받고 서버를 깨웁니다(`warmClassHideouts` → `?warm=1` — 반 문서 한 장 · 반마다 45초에 한 번 · 돌려주는 것 없음). 미리 깨운 뒤의 실측(같은 반 28명 · 2026-12-01): 서버 안 0.16초 · 0.11초(`inst` 2 → 3 · `auth` 1ms 미만), 브라우저 0.21초 · 0.15초 — 처음(학생마다 넷씩)에는 다 보이기까지 여러 초였습니다. **학생마다 넷씩 부르는 길로 되돌리지 마세요.** 시험 `tests/server/hideout.test.mjs`('반 전체 아지트 한 번에').
- **아지트 머리의 단추는 '나가기'이고 들어온 곳으로 돌아갑니다**(선생님 요청 · 2026-12-01 — 광장에서 왔으면 책 광장 · 교실에서 왔으면 교실, 방의 포털과 같은 곳). 책이을(`HIDEOUT.md`)은 이 단추가 '광장으로'이고 어디서 왔든 책 광장으로 갑니다 — **배움나눔에서는 '광장으로'로 되돌리지 않습니다**. `components/reading/ReadingHideout.jsx`의 `requestExit()`(들어온 곳) · 저장 전의 꾸미기가 있으면 '저장하고 교실로 / 책 광장으로'를 되묻는 창은 그대로. 교사가 학생 방을 볼 때의 '광장으로 · 학생 서재로'는 다른 단추라 그대로입니다.
- **선생님의 아지트 보기 — '광장으로 · 교실로 · 학생 서재로'**(선생님 요청 · 2026-12-01): 목록과 학생 방 머리의 오른쪽 단추에 **'교실로'**를 더했습니다(교실을 켠 반 · 같은 크기 · 글자는 단추 한가운데 — 목록의 단추는 `.btn-ghost`가 글자를 왼쪽에 붙여 그렸음). '광장으로'는 책 광장, '교실로'는 교실에서 시작합니다(`TeacherReadingView`의 `openPlaza(room)` → `TeacherPlaza` · `ReadingPlaza`의 `startRoom` — 들어온 방을 '마지막 방'으로도 적음). 명단 위 '책 광장 들어가기'는 지금처럼 마지막에 있던 방입니다.
- **선생님이 학생 방을 둘러볼 때는 소품 패널을 걷고 방 그림만 가운데에 크게**(선생님 요청 · 2026-12-01 "소품은 볼 필요가 없으니"): `ReadingHideout`의 `hidePanel`(읽기 전용일 때만) → `.hideout--solo`(`components/reading/hideout.css` — 한 칸 · 가운데 · 그림 폭은 화면 높이에 맞춤). 본인 방의 두 칸 배치는 그대로입니다. 실측(데모): 1440×900 그림 957×638(좌우 여백 36px씩 · 안내 한 줄까지 한 화면) · 1920×1080 1227×818 · 1280×720 687×458 · 420px 칸 폭 가득 · 가로 넘침 0.
- **새로고침해도 책 광장 · 교실에 그대로**(선생님 요청 · 2026-12-01 — 한때 새로고침하면 책꽂이(선생님은 명단)로 돌아갔음): 보던 탭을 주소의 `?tab=`에 적습니다 — 책 광장 · 교실 · 아지트는 `plaza`(어느 방이었는지는 이 기기가 기억하는 '마지막 방'), 우리 반 랭킹은 `ranking`, 선생님의 아지트 보기는 `hideout`, 책꽂이 · 명단은 칸을 뺍니다. 학생은 `ReadingHub`의 `onTabChange`, 선생님은 `TeacherReadingView`의 `onTabChange`가 알리고 책방 페이지(`app/books/page.js`의 `syncReadingTab`)가 주소를 갈아 끼웁니다(`router.replace` — 뒤로 가기 기록을 쌓지 않음 · `?tab=growth`는 그대로 둠). 처음 여는 값은 지금까지의 `initialTab` 그대로라 '모두 이동'이 다른 화면의 학생을 `?tab=plaza`로 데려오는 길과 같습니다. 실측(데모): 선생님 — 교실에서 새로고침 → 교실 · 광장에서 → 광장 · 나간 뒤 → 명단 / 학생 — 광장 → 광장 · 포털로 교실에 간 뒤 → 교실 · 나간 뒤 → 책꽂이.
- 실측(데모 1440px): 책 나눔 설정에 '개인 아지트' · 교사 '아지트 보기' 16명 모두 불러옴 → 학생 방 읽기 전용('1 / 16' · 이전 · 다음) · 선생님 본인 방('모든 소품 사용 가능') · 학생이 포털로 들어가 러그를 바꿔 '꾸미기 완료' → 다시 열어도 그대로 · '광장으로'로 복귀 · 420px 가로 넘침 0 · 오류 0.

## 화면 — 어디서 여나

- **상단바**: 지금 반이 책 나눔을 켰으면 '책방' 오른쪽에 **'책 나눔'**(→ `/books?area=reading`)이 섭니다. 판정은 상단바가 이미 구독하는 반 문서 하나(`components/TopNav.jsx`의 `classDoc`)로 합니다 — 읽기가 늘지 않습니다. 2단계부터 '리더보드'도 같은 자리에 섭니다.
- **책방 페이지**(`app/books/page.js`)가 주소의 `?area=`로 세 화면을 엽니다(활동 주소 `?activity=`에서는 서지 않음).
  - `reading` — 학생은 `components/reading/ReadingHub.jsx`(제 책꽂이), 교사는 `components/reading/TeacherReadingView.jsx`(왼쪽 학생 명단 · 고른 학생의 책꽂이 — 읽기 전용, 책 정보 고치기만 예외).
  - `leaderboard` — `components/reading/ReadingLeaderboard.jsx`(독서 맵 · 독서 랭킹 — 리더보드를 끄지 않은 반).
  - `settings` — `components/AdminSettingsPanel.jsx`(교사만).
  - 세 화면은 열 때만 내려받습니다(`dynamic`) — 책 나눔을 안 쓰는 반의 책방 첫 화면이 무거워지지 않게.
  - 이 영역에서는 왼쪽 '오늘' 패널을 접습니다(KWLS 칸은 2026년 12월에 걷음). 오른쪽 '멋진 순간'은 그대로입니다.
- **책 나눔 설정**으로 가는 길: 교사 프로필 메뉴의 **'책 나눔 설정'**(`components/UserProfile.jsx`의 `onOpenReadingSettings`). 책이을에서는 상단바 단추('관리자 설정')였는데, 배움나눔 상단바에는 자리가 없고 같은 이름의 메뉴(역할 관리)가 이미 있어 이름과 자리를 바꿨습니다.
- **성장·뱃지**: 책 나눔 화면의 **'성장·뱃지' 단추**(`components/reading/ReadingBadgeButton.jsx`)가 화면 오른쪽 아래에 창을 엽니다. 책이을에서는 떠 있는 동그라미의 행성이었는데, 배움나눔의 동그라미는 행성이 이미 여덟이라(하나 더하면 서로 겹침) 단추로 바꿨습니다. 창은 같은 것(`components/reading/ReadingBadgePanel.jsx` · 틀 `components/HubPanel.jsx`)이고, 자료는 책 나눔이 들고 있는 뱃지를 `lib/readingBadgeBridge.js`로 받아 그립니다(읽기 0).
- **소개 카드의 대표 뱃지 · 펫은 누르면 상세 창이 뜹니다**(선생님 요청 · 2026-12 — 한때 교사 화면의 두 카드는 보기만 하는 칸이라 눌러도 아무 일이 없었음). 대표 뱃지 카드는 뱃지가 있을 때 단추(`.reading-featured--open` → '성장·뱃지' 창에서 뱃지를 눌렀을 때와 같은 뱃지 상세 창 — 학생은 '대표 뱃지로 선택'까지 · 선생님은 읽기만), 선생님이 보는 학생의 펫 카드(`components/reading/PetCard.jsx`의 `StudentPetSummary`)는 '나의 펫'과 같은 자세히 보기 창을 **읽기만**(먹이 주기 · 알 깨우기 · 다시 부르기 단추 없음 — `mine={false}`). 읽는 문서는 안 늡니다.
- **새 반**은 선생님의 다른 반 설정을 따릅니다(`components/ClassManagerModal.jsx` → `addClass(user, name, featuresForNewClass(내 반))`).

## 서버 — Vercel API + Admin SDK

- 경로: `app/api/reading/route.js`(서재 읽기 · 저장) · `app/api/reading/rankings/route.js` · `app/api/reading/top/route.js` · `app/api/reading/character/route.js` · `app/api/reading/pet/route.js` · `app/api/reading/plaza/route.js` · `app/api/reading/hideout/route.js` · `app/api/books/search/route.js`(카카오 도서 검색 — 로그인한 사용자만). 구현은 `lib/server/readingService.js` · `lib/server/readingPolicy.js`.
- 화면은 로그인 토큰(ID 토큰)을 실어 부르고(`lib/data/reading.js`의 `request`), 서버가 토큰을 검증한 뒤 **반 문서 · 소속을 직접 읽어** 권한을 봅니다 — 책 나눔이 켜진 반인가(`readingEnabled`), 보관되지 않았는가, 담당 교사(`classes.createdBy`)인가, 그 반 학생(`memberships/{uid}_{classId}`)인가. 역할은 토큰의 `role` 클레임을 먼저 봅니다(배움나눔의 역할 부여 방식 그대로).
- Cloud Functions가 아니라 Vercel에 둔 것은 선생님 결정입니다(책이을과 같은 코드를 그대로 씀). App Check는 이 길에 걸리지 않습니다(Admin SDK).
- **환경 변수**(Vercel 프로젝트 — Production과 Preview 둘 다):
  - `FIREBASE_ADMIN_PROJECT_ID` · `FIREBASE_ADMIN_CLIENT_EMAIL` · `FIREBASE_ADMIN_PRIVATE_KEY` — Firebase 서비스 계정 열쇠. 없으면 책 나눔 API가 503(`reading/server-not-configured`)으로 답하고 화면은 '불러오지 못했어요'를 보입니다(다른 기능은 그대로).
  - `KAKAO_REST_API_KEY` — 도서 검색을 쓸 때만(없으면 직접 입력만).
  - `NEXT_PUBLIC_READING_STAGE` — 미리 보기에서만 다음 단계를 켜 볼 때(위 '단계').
  - 열쇠는 Vercel 환경 변수에만 넣습니다. 저장소 · 대화 · 문서에 적지 않습니다.

## 데이터

| 자리 | 누가 | 내용 |
|---|---|---|
| `users/{uid}/reading/main` | 서버만 | 개인 서재 정본(책 · 독서 발자국 · 한 권의 책 · 경험치 요약) |
| `users/{uid}/reading/pet` · `hideout` | 서버만 | 알 단계 펫의 비밀 · 아지트 방(2 · 4단계) |
| `users/{uid}/readingRequests/{요청 id}` | 서버만 | 저장 영수증(같은 요청이 두 번 와도 한 번만) |
| `users/{uid}.readingPet` · `readingLevel` · `readingCharacter` | 서버만 씀 · 급우도 읽음 | 펫 · 레벨 옷 · 캐릭터(2단계) |
| `classes/{c}/readingMembers/{uid}` | 서버만 | 학생마다의 반 집계(경험치 · 뱃지 수) |
| `classes/{c}/readingRank/current` · `readingTop/current` | 서버만 | 저장해 둔 반 순위 · TOP 3 장(2단계) |
| `classes/{c}`의 스위치 칸 | 담당 교사 | `readingEnabled` · `bookSearchEnabled` · (2단계~) `rankingEnabled` · `petEnabled` … |

- 규칙에 위 서버 전용 자리의 `match`를 두지 않습니다 — 없으면 아무도 못 읽고 못 씁니다. 시험 `tests/rules/readingProfile.test.mjs`.
- 반 문서의 스위치는 반 문서 고치기 규칙 그대로입니다(담당 교사 · 관리자). 쓰는 함수는 `lib/data/classFeatures.js`(`setTeacherFeature` …) — 화면은 `lib/store.js`에서 가져갑니다.
- **탈퇴**: `functions/index.js`의 `purgeStudentData`가 그 학생의 서재 · 영수증 · 반 집계를 지우고 순위 장을 지워 다시 세게 합니다. **반 삭제**: `functions/purgeClass.js`가 반 문서 아래를 통째로 지웁니다(책 나눔 컬렉션 포함). 반에서 빼기만 한 학생의 서재는 남습니다(다시 들어오면 이어짐).

## 책 광장 — 익명 · 모든 반 함께 (책이을과 함께 만듦 · 2026-12)

선생님 요청 — 책 광장의 완독 · 독서 발자국을 반 구분 없이 함께 읽되, 다른 학생의 반 · 이름 · 이메일을 서로 알 수 없게(선생님은 모두 봄). 자세한 약속 · 읽기 수 · 실측은 `READING_GROWTH.md`의 '익명 · 모든 반 함께' 절에 있고, 여기는 배움나눔에서 알아야 할 것만 적습니다.

- **고르는 곳** — 책 나눔 설정의 '책 광장' 스위치 바로 아래 두 줄(`components/PlazaShareSettings.jsx`): **이름 표시**(실명 · 익명 — 반 문서의 `plazaNameMode` · 고르기 전에는 실명 · 책 광장을 처음 켤 때는 켜기 전에 고름)와 **함께 읽기 범위**(반별 · 모든 반 함께 — `plazaScope` · 익명일 때만 '모든 반 함께' · 언제든 바꿈). 둘 다 선생님의 운영 중인 반 모두에 한 값이고 새 반도 따릅니다. 배포만으로는 아무것도 안 바뀝니다(모든 반이 실명 · 반별).
- **이름 표시는 한 번 정하면 광장에 글 · 댓글이 있는 동안 못 바꿉니다** — 다시 고르는 것은 운영 중인 반들의 광장이 비었을 때(새 학기에 지난 반을 보관한 뒤)뿐이고, 서버가 확인합니다(`/api/reading/plaza`의 `nameMode`). 이미 광장을 쓰던 반도 한 번은 고릅니다.
- **합쳐지는 반** — 같은 선생님이 만든 · 운영 중인 · 책 광장을 켠 · 익명 · '모든 반 함께'인 반들(`lib/reading.js`의 `plazaShareGroup`).
- **학생이 보는 것** — 별명(동물 이모지 + "다급한 달팽이" 식 · **책마다 다름** · 캐릭터와 펫은 안 그림) · 내 것에 '나' · 책 주인의 댓글에 '글쓴이'. 댓글 쓴 사람은 그 책의 댓글 줄 안에서만 같은 별명입니다. 댓글은 실시간이 아니라 책을 연 동안 30초마다 달라진 것만 묻습니다.
- **선생님이 보는 것** — 지금처럼 이름 · 학번, '모든 반 함께'면 책마다 반 이름, 그 옆에 학생 화면의 별명. 댓글 이력 창은 함께 읽는 반을 모아 봅니다.
- **어떻게 지키나** — 익명인 반의 학생은 광장의 사본(`plazaShelves` · `plazaBooks` · `plazaComments`)을 규칙에 막혀 읽지 못하고(제 목록 한 장만), 서버가 걸러 건넨 것(`feed` · `book`)만 봅니다. 책은 서버가 만든 열쇠로 가리키고(`lib/server/plazaAlias.js` — 비밀은 `config/plazaAlias`), 댓글도 열쇠로 답니다. 다른 반의 책에 단 댓글은 **그 책의 반**에 적힙니다(`fromClass`).
- **규칙에서 바뀐 것** — 반 문서(`classes/{c}`)의 update · create에 이름 표시 · 범위의 모양과 '처음 적기만'을 보는 조건이 붙었습니다(`plazaShareOk` · `plazaShareWriteOk` — 다른 칸은 지금처럼 자유롭게 고침). `plazaOpenHere`에 익명 조건, 제 목록 한 장 읽기, `config/plazaAnonRules`(새 규칙이 게시되었는지 화면이 알아보는 자리 — 옛 규칙에서는 익명을 고르지 못하게 막음).
- **배포 차례 — 규칙 → (함수) → 앱.** 함수(`purgeStudentData`)는 안 올려도 앱은 돌지만, **올려야 익명인 반에서 탈퇴한 학생이 친구 책에 단 댓글이 남습니다**(선생님 결정 · 2026년 12월 — 옛 함수는 제 반에서 쓴 댓글을 모두 지움 · 새 함수는 반 문서의 `plazaNameMode`가 익명이면 그 학생의 책과 거기 달린 댓글만 지우고, 탈퇴한 학생의 반에서 익명 목록 묶음도 지움 — 안 올리면 묶음은 길어야 한 시간 뒤 다시 만들어짐). 다른 반의 책에 단 댓글은 옛 함수 · 새 함수 모두 지우지 않습니다. 색인은 없습니다.
- 시험 — `tests/rules/plaza.test.mjs` · `tests/server/plazaAnon.test.mjs`(응답에 uid · 실명 · 학번 · 반 · 책 번호가 없는지) · `tests/unit/readingPlazaAnon.test.mjs`.

## 글냥 · 소품 상점 (책이을에서 옮겨 옴 · 2026-12)

- **글냥**은 책 나눔의 화폐이고, 학생이 그 글냥으로 개인 아지트의 **소품과 방 배경**을 삽니다. 사는 곳은 **책 광장의 소품 상점 하나**
  (광장 왼쪽 — 보라색 가판대를 지운 자리의 건물을 누르거나 문 앞에서 A · 상인과 이야기하며 삼). 아지트의 '아지트 꾸미기'는 **가진 것을 놓고
  사기 전에 놓아 보기만** 합니다. 약속 · 숫자는 저장소 루트의 `GEULNYANG.md`가 기준입니다(책이을과 같은 문서 — 셈 `lib/geulnyang.js` ·
  `lib/readingShop.js` · 화면 `components/reading/ReadingShop.jsx` · 지갑 창 `components/reading/GeulnyangWalletPanel.jsx`).
- **레벨로 열리던 소품은 걷었습니다** — 이제 산 것만 방에 놓습니다. 이미 꾸민 방은 읽을 때 가진 소품만 남고(문서는 그대로), 처음 저장할 때
  옛 배치를 `legacy`에 옮겨 둡니다. 지금까지 읽은 것은 글냥으로 소급됩니다(독서로 번 글냥은 서재에서 그때그때 셈 — 어디에도 적지 않음).
- **지갑은 서버만** 읽고 씁니다(`users/{uid}/reading/wallet` · `/api/reading/wallet`). 사기 · 과일 바꾸기 · 댓글 · TOP 3의 글냥은 모두
  서버 트랜잭션입니다. **규칙 · 색인 · Realtime Database는 바뀌지 않습니다 — 배포는 앱만.** 학생 탈퇴 때는 `functions/index.js`가
  `users/{uid}/reading`을 통째로 지우므로 지갑도 함께 지워집니다(책이을의 탈퇴 정리 파일 고침은 가져오지 않음).
- **글냥 지갑은 떠 있는 동그라미의 행성**입니다(책이을과 같음) — 배움나눔에서는 **한때 투표가 서던 자리**입니다(선생님 요청 ·
  2026년 12월 — 투표는 걷음, `docs/realtime.md`의 '투표 — 걷었습니다'). 학생에게만, 개인 아지트를 켠 반에서만 섭니다
  (`components/FloatingHub.jsx`의 `walletOn` ← `TopNav`). 한때 책 나눔 학생 소개 카드의 단추였는데 걷었습니다 — 소개 카드의 가진 글냥은
  책이을과 같은 알약입니다.
- 소품 상점 배경 고치기(`scripts/plaza-shop-site.mjs`)는 `public/reading-plaza/plaza.webp`를 제자리에서 고치는 한 번짜리 스크립트입니다 —
  배움나눔에는 도트 묶음을 다시 굽는 스크립트가 없어, 배경을 새로 받으면 이것을 한 번 다시 돌립니다.

## 책 나눔 대시보드 (책이을에서 옮겨 옴 · 2026-12)

교사의 '학생 분석'(`/admin`)과 학생의 '학습 리포트'(`/report`) 위에 탭 둘이 섭니다(선생님 요청 — 상단바 아래 왼쪽에 서로 떨어진 같은 크기 네모 탭 둘, `components/DashboardTabs.jsx` · 한때 가운데의 알약 하나 안에 두 칸이었음):
**배움나눔 대시보드**(원래 화면 — 질문방 · 공부방 · 책방)와 **책 나눔 대시보드**(`/dashboard` — 책이을의 분석 리포트).

- 책 나눔 대시보드는 책이을의 `DASHBOARD.md`가 기준입니다 — 교사는 개인별 · 학급별 · 전체 탭과 왼쪽 사용자 목록, 학생은 제 독서 기록
  (숫자 · 이어서 해 볼 일 · 독서 달력 · 누적 성장 · 활동 모음). 개인별 보고서의 숫자 네 칸은 제목 카드 안입니다.
- 파일은 책이을과 같은 이름 그대로입니다: 셈 `lib/dashboard.js` · `lib/dashboardReports.js` · `lib/activityReport.js`, 서버
  `lib/server/dashboardService.js` · `app/api/dashboard/route.js`(로그인 · 권한은 책 나눔 API와 같은 `readingPrincipal`), 화면
  `components/dashboard/`, 자료 `lib/data/dashboard.js`(store에서 `fetchDashboard` · `saveDashboardSemester`). 책이을에서 고치면 함께 옮깁니다.
- **배움나눔에 맞춘 것**: 반 목록은 `subscribeClasses(callback)`(모든 반)을 받아 화면이 거릅니다(교사 내가 만든 반 · 관리자 전체 · 학생 내가 든 반 —
  서버도 반마다 다시 확인) · 학생 프로필 창(편집 · 반에서 빼기 · 사용 중지 · 탈퇴 — 책이을의 `StudentProfileDialog`)은 옮기지 않았습니다(배움나눔은
  학생 분석의 학생 목록에서 고침) · 상단바는 교사 '관리자' · 학생 '학습 리포트'를 켬 · 반이 없을 때의 길은 교사 '수업 관리'(`/study?panel=lessons`) ·
  학생 '수업 코드로 반 입장하기'(`/`) · 체험 모드의 학기 설정은 `lib/data/classes.js`의 `setDemoDashboardSemester`(반 문서를 갈아 끼움).
- 질문방 · 공부방 자료는 이 대시보드에 넣지 않습니다(그것은 배움나눔 대시보드). 책방의 독서 활동은 두 곳에 다 보입니다 — 배움나눔 대시보드는 학습 활동의
  하나로, 책 나눔 대시보드는 활동마다의 원문 보고서로.
- 서버가 한 번에 읽는 양에는 한도가 있습니다(`lib/server/dashboardService.js` — 반 학생 100 · 독서 활동 200 · 한 활동의 모둠(판) 300 · 한 질의 4,000 · 모두 6,500건). 넘으면 화면이 **어느 한도인지**를 함께 적습니다('조회할 자료가 너무 많아 보고서를 만들지 못했습니다 (… 초과)'). KWLS 기록은 'KWLS로 성찰하기' 활동마다 그 활동의 것만 묻습니다(교사 학급별 보기는 고른 활동이 KWLS일 때만). 한때 판 한도가 30이라 모둠 ↔ 개별을 바꿔 물러난 판이 남은 개별 활동에서, 또 반의 kwl을 통째로 읽어 배움나눔처럼 날마다의 성찰이 쌓인 반에서 보고서가 '너무 많습니다'로 멈췄습니다(실제 신고 · 2026년 12월 — 시험 `tests/server/dashboard.test.mjs`).
- **'내 생각은요' 메모는 학생 한 명을 볼 때도 활동의 것을 통째로 읽고 거릅니다**(`where authorId`를 쓰지 않음). 배움나눔은 `opinionNotes.authorId`의 단일 필드 색인을 컬렉션 그룹 범위로만 두어(`firestore.indexes.json`의 fieldOverrides) 컬렉션 범위의 그 질의가 색인 오류로 실패합니다 — 한때 그 탓에 '내 생각은요'가 있는 반의 개인별 보고서와 학생 본인의 분석 리포트가 '책 나눔 요청을 처리하지 못했습니다'로 멈췄습니다(실제 신고 · 2026년 12월). 서버에 새 `where`를 쓸 때는 그 칸에 fieldOverrides가 있는지 먼저 보세요(에뮬레이터는 색인을 안 따져 시험으로 못 잡음).
- 개인별 분석 — **다른 학생을 골라도 보던 활동이 그대로 열립니다**(선생님 요청 · 2026년 12월 — 낱말 빙고 판을 보다가 왼쪽에서 다른 학생을 고르면 그 학생의 낱말 빙고. 한때 학생을 바꿀 때마다 첫 활동으로 돌아갔음 — 보고서 조각이 학생마다 새로 만들어지므로). 반마다 마지막으로 **고른** 것(활동 또는 모아 보기)을 이 탭이 떠 있는 동안 기억합니다(`lib/activityReportView.js` — 저장하지 않음 · 읽기 0 · 시험 `tests/unit/activityReportView.test.mjs`). 새 학생이 그 활동에 아직 참여하지 않았으면 첫 활동을 보여 주고 탭 줄 위에 한 줄로 까닭을 말하며(`.bb-ar-missed`), 기억은 그대로라 다음 학생에서 다시 그 활동이 열립니다. **보던 자리(스크롤)도 지킵니다** — 다시 받는 동안 본문 칸의 높이를 붙들어 두어(`TeacherReportShell`의 `busy` · `.is-holding`) 문서가 짧아지며 맨 위로 튀지 않습니다. 받는 동안 앞 학생의 보고서를 그대로 두는 방식으로 바꾸지 마세요(다른 학생의 기록이 잠깐 섞여 보임 — `useReportRequest`의 약속).
- 왼쪽 **사용자 목록 카드는 화면 아래 끝까지 내려옵니다**(선생님 요청 · 2026년 12월 — 한때 목록이 560px에서 끊겨 카드가 화면 중간에서 끝났음): `TeacherReportShell.jsx`가 카드가 선 자리를 재어 남은 높이(`--bb-directory-max` · 아래 여백 20px)를 주고, 넘치면 목록 칸만 구릅니다(학생이 적어 목록이 짧으면 카드도 짧음 · 760px 아래는 예전처럼 240px).
- 활동 보고서의 **낱말 빙고는 실제 판**을 읽기 전용으로 그립니다 — 부른 칸은 옅은 초록, 완성한 줄은 붉은 직선(빙고 화면과 같은 `BingoGrid` · 판 자료는 `lib/activityReport.js`의 `marked` · `lineKeys`). 그 학생이 참여한 낱말 빙고가 **둘 이상이면** 판 위에 작은 판 카드 띠가 서서 좌우로 넘겨 보고(가로 스크롤 · 양옆 단추), 카드를 누르면 그 원래 활동으로 갑니다(`ActivityReport.jsx`의 `BoardStrip` · 지금 보는 빙고는 테두리). 한때 '판에 담긴 낱말'을 글자로만 늘어놓았습니다(선생님 요청 · 2026년 12월). 판의 칸은 누를 수 없는 단추라 대시보드의 '꺼진 단추 흐리게'에서 뺍니다. **가로세로 낱말 퀴즈도 같은 모양**입니다 — 실제 퍼즐판을 읽기 전용으로(우리 모둠 낱말은 열쇠 칸 베이지 · 맞힌 낱말 초록 · 적어 둔 글자 그대로 — 가로세로 화면과 같은 `CrosswordGrid` · 자료는 `report.crossword`, 낱말의 자리 · 번호만 싣고 지문 · 힌트는 안 실음), 위에 맞힌 낱말 · 우리 모둠 낱말 · 내가 쓴 힌트 세 칸, 아래에 '내가 맡은 낱말과 힌트'. 가로세로가 둘 이상이면 같은 판 카드 띠(`BoardStrip` — 종류끼리 따로)가 섭니다(선생님 요청 · 2026년 12월). **마인드맵도 같은 모양**입니다 — 실제 마인드맵(`MindmapCanvas`, 전과 같음) 위에 가지 · 가장 깊은 단계 · 그림 세 칸(`report.mapStats`)을 두고, 마인드맵이 둘 이상이면 같은 판 카드 띠가 섭니다. 카드 안의 작은 그림은 앱과 같은 배치(`layoutPositions`)로 노드를 단계 색 네모와 선으로만 그립니다(`MindmapMini` — 큰 캔버스를 카드마다 띄우지 않음). 배움나눔의 `lib/bingo.js`에는 `bingoProgress`의 `total`(판 칸 수)이 빠져 '25 / —'로 보였던 것을 더했습니다.
- 학기 기간은 반 문서의 `dashboardSemesterStart` · `dashboardSemesterEnd`(서버만 씀 — 규칙 그대로). **배포는 앱만**(규칙 · 색인 그대로).
- 시험 `tests/unit/dashboardReports.test.mjs` · `tests/server/dashboard.test.mjs`(앞 시험 파일의 반이 섞이지 않게 처음에 에뮬레이터를 비움).

## 책이을과 다른 곳

- 옮겨 온 파일(`components/reading/` · `lib/reading*.js` · `lib/pet*.js` · `lib/plaza*.js` · `lib/server/` · `app/api/`)은 되도록 **그대로** 두었습니다 — 책이을에서 고친 것을 다시 가져오기 쉽게. 배움나눔에서 손댄 곳:
  - `lib/reading.js` · `lib/readingPet.js` · `lib/readingCharacter.js` — 단계 잠금 한 줄씩.
  - `components/AdminSettingsPanel.jsx` — 열린 단계의 스위치만 · 책방 · 과일 바구니 스위치는 없음(책이을에만 있는 기능).
  - `components/reading/TeacherReadingView.jsx` — '프로필 편집' 단추와 창을 뺌(배움나눔은 기존 학생 관리 화면에서 고침) · 댓글 이력 · 광장 대화 단추는 3단계부터.
  - `components/reading/ReadingHub.jsx` — '우리 반 랭킹' 탭을 2단계 전에는 감추는 칸(`rankingTab`).
  - `app/api/books/search/route.js` — 로그인 확인을 제 안에서(책이을의 독서로 검색 파일을 안 가져옴).
  - `lib/data/plazaLiveDemo.js` — `callClassroomRoll`을 `lib/data/classFeatures.js`에서 가져옴.
  - `components/reading/ReadingHideout.jsx` · `hideout.css` · `TeacherHideoutBrowser.jsx` · `TeacherHideoutGallery.jsx` — 머리의 '나가기'(들어온 곳으로) · 아지트 보기의 '교실로' · 학생 방 둘러보기의 한 칸 배치(4단계 절). `ReadingHub.jsx` · `TeacherReadingView.jsx` — 보던 탭을 주소에 적음(`onTabChange`).
  - `components/reading/ReadingPlaza.jsx` · `plaza.css` — '모두 이동' 두 단추를 늘 함께 · 선생님의 '대화 목록' 단추(3단계 절). `components/reading/PlazaTalkHistory.jsx` — 학생 없이 열면 반 전체 목록.
  - `lib/data/readingHideout.js` — 데모에서 학생을 찾는 자리가 체험반 명단(`DEMO_STUDENTS`)도 봄 · `fetchClassHideouts`(4단계).
  - `components/reading/TeacherHideoutGallery.jsx` · `lib/server/readingService.js` · `app/api/reading/hideout/route.js` — 반 전체 아지트를 한 번에 받는 길(4단계 — 책이을에는 없음).
- 가져오지 않은 것: 독서로 검색(학교 도서관 소장 검색) · 공지 보내기 창 · 분석 리포트(`/dashboard`) · 학생 사용 중지 · 체험용 샘플 반 · 책방/과일 바구니 스위치.
- 책 나눔의 자세한 약속 · 경위 · 실측은 책이을에서 옮겨 온 기준 문서 두 개(저장소 루트의 `READING_GROWTH.md` · `HIDEOUT.md`)에 있습니다. 그 문서와 이 문서가 어긋나면 이 문서와 코드를 따릅니다.
- 데모 모드(Firebase 미설정)에는 가상의 '책 나눔 체험반'과 학생 15명이 얹힙니다(`lib/demoClassroom.js` · `lib/demoReading.js` · `lib/demoPets.js` — `lib/data/shared.js`의 맨 아래). 실제 데이터베이스에는 만들지 않습니다.

## 서버가 도는 곳 — 서울

- `vercel.json`의 `"regions": ["icn1"]`이 Vercel 서버 함수(`app/api/` — 책 나눔 · 도서 검색)를 **서울**에서 돌립니다(선생님 확인 · 2026-12-01 — Firestore가 서울 `asia-northeast3`). 따로 정하지 않으면 Vercel은 미국 동부에서 돌려, 서버가 데이터베이스에 한 번 물을 때마다 태평양을 오갔습니다(요청 하나에 서너 번).
- 화면(정적 페이지)은 이 설정과 무관합니다 — 지금까지처럼 가까운 곳에서 내려받습니다.
- 지역은 **하나만** 적습니다(무료 요금제는 하나까지). 데이터베이스를 다른 곳으로 옮기지 않는 한 바꾸지 않습니다.

## 배포 차례

1. **규칙**(Firestore) — 가입 규칙에 `readingPet` · `readingLevel` 막는 두 줄(1단계) · 책 광장 사본 읽기(3단계 — 이것이 없으면 광장에 친구의 책이 안 보임). **Realtime Database 규칙**(3단계 — 없으면 함께 있는 친구들 · 광장 대화가 안 됨).
2. **함수** — `purgeStudentData`의 책 나눔 기록 지우기. 안 올려도 앱은 돌지만, 탈퇴한 학생의 서재가 남습니다.
3. **Vercel 환경 변수**(위 '서버') — Production · Preview.
4. **앱** — 작업 브랜치의 미리 보기에서 확인한 뒤 main.

미리 보기 주소에서 로그인하려면 그 주소가 Firebase 콘솔의 Authentication → 설정 → **승인된 도메인**에 있어야 하고, App Check(reCAPTCHA Enterprise)를 강제하는 동안에는 reCAPTCHA 키의 **도메인 목록**에도 있어야 Firestore가 읽힙니다.

## 시험

- `npm run test:unit` — 책 나눔의 셈(경험치 · 레벨 · 뱃지 · 펫 · 광장 · 교실 · 아지트)을 책이을에서 그대로 옮긴 시험이 함께 돕니다.
- `npm run test:rules` — `tests/rules/readingProfile.test.mjs`(서버만 쓰는 자리 · 가입 때 끼워 넣기 · 반 스위치).
- `npm run test:reading-server` — 에뮬레이터(Auth · Firestore · Realtime Database)로 서버 함수를 직접 부릅니다(토큰 검증 · 기본 꺼짐 · 반 소속 · 중복 요청 · 순위 · 펫 · 광장 · 아지트). CI에는 아직 넣지 않았습니다.
