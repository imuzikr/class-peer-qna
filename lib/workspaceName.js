// lib/user.js에서 떼어 낸 순수 함수 — 서버(lib/server/readingService.js)도 같은 셈을 씁니다
// (lib/user.js는 브라우저용 Firebase를 가져와 서버가 읽을 수 없음). 화면은 지금까지처럼 lib/user.js에서 가져갑니다.
// 학교 구글 워크스페이스 계정 이름을 학번과 이름으로 분리합니다.
//   "21031홍길동"  → { studentId: "21031", realName: "홍길동" }
//   "30105 홍길동" → { studentId: "30105", realName: "홍길동" }
// 앞 5자리 숫자가 학번, 그 뒤 전체가 이름입니다. 학교 계정은 대부분 공백 없이
// 붙여 쓰므로 사이 공백은 있어도 되고 없어도 됩니다.
// 형식이 다르면 null을 반환해, 호출부가 원래 이름을 그대로 쓰게 합니다.
export function splitWorkspaceName(raw) {
  const m = /^(\d{5})\s*(\S.*)$/.exec(String(raw ?? "").trim());
  if (!m) return null;
  const realName = m[2].trim();
  // 이름이 숫자뿐이면 학번을 잘못 자른 것(예: 학번 9자리 오입력)이므로
  // 분리하지 않습니다. 지나치게 긴 값도 이름으로 보지 않습니다.
  if (!realName || realName.length > 20 || !/\D/.test(realName)) return null;
  return { studentId: m[1], realName };
}
