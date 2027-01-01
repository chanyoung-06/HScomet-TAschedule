@AGENTS.md
@CLAUDE.local.md

# 혜성 물리 조교 일정

혜성 코멧 학원 물리 조교의 일정·출근·대타·정산 사이트. https://hscomet-ta-schedule.vercel.app

## 구조
- Next.js 16 + React 19 + Supabase + Vercel. 화면은 `app/page.jsx` 한 파일(CSS도 파일 안 문자열)
- 데이터: Supabase `app_state` 테이블의 `id='main'` 한 행에 JSON 전체 저장, 실시간 구독으로 기기 간 반영
  - 주요 키: `lessons, assistants, inactiveAssistants, adminAssistants, baseSchedule, allowances, events, rates, settleSubs, authRev`
  - 수업(lesson): `attendance{이름}`, `lateMin{이름}`, `swapRequests[]`, `swapInfo{요청자:{why, ans{이름:yes|no}}}`, `swapHistory[]`, `unavail[]`(불가 표시)
- 비밀번호: `auth_secret` 테이블. 브라우저는 DB 함수(`auth_login, auth_change_own, auth_list, auth_set_password, auth_set_admin`)로만 접근. 정의는 `supabase/01_auth.sql`, `app_state` 보호 트리거는 `supabase/02_guard.sql`
- 푸시: `push_subs` 테이블 + `lib/push.js` + `public/sw.js`. 알림 문구는 `app/page.jsx`의 `diffLessonsForPush`
- 예약 실행(`vercel.json`, UTC): `/api/push/daily` 매일 22시 KST(내일 출근, 미체크, 8일 정산 재알림), `/api/push/settle` 매일 18시 KST에 돌고 말일에만 정산 미제출자에게 발송. `?dry=1`은 발송 없이 대상 수만 확인

## 수정할 때 주의
- DB에서 받은 값은 반드시 `applyRemoteState`로 적용. `remoteTick`이 바뀐 렌더는 다시 저장하지 않음. 이걸 깨면 기기끼리 저장을 무한 반복함
- 조교 여러 명이 동시에 누를 수 있는 동작은 `mutateFresh`로 감싸서 최신 값 위에 반영
- `buildData`에 필드를 추가하면 `applySavedState`와 저장 effect의 의존성 배열에도 추가
- 비밀번호를 `app_state`나 코드에 넣지 않음
- DB 변경이 필요한 기능은 SQL 실행 → 배포 순서

## 작업 규칙
- 커밋 후 `main`에 바로 푸시하면 Vercel이 자동 배포. 푸시 전 `npm run build` 확인
- 문구는 풀어 쓰지 말고 전형적인 UI 단어 사용 (예: "한 번 더" → "확인", "안 써도 됨" → "선택")
- 휴대폰(390px)과 큰 화면(1000px 이상, 오른쪽 캘린더) 둘 다 확인
- 실제 조교에게 알림이 가는 동작은 테스트로 실행하지 않음
- 기존 파일은 새 이름을 만들지 말고 덮어씀
