# 8일차 검증 — 2026-11-30

[계획](../plans/day-08.md), [전후 측정과 한계](../metrics/daily/day-08.md), [독립 리뷰와 조치](day-08/review.md).

## AC별 결과

| AC | 상태 | 확인 방법과 실제 결과 |
| --- | --- | --- |
| D8-01 동일 조건 측정 | 충족 | 동일 production build ID/Node24/로컬 DB, 4시나리오 각각 준비3회+본20회, 전후 각80/80 성공. 원본/환경/실패 기록과 요약 재계산. 제어된 Query 생명주기이며 실기기 측정 아님 |
| D8-02 조회 감소 | 충족 | 실패 우선 테스트 3개에서 2회 호출 재현 후 통과. 본20회 포커스40→20요청, 각 중첩80→40요청/취소40→0. 관련 없는 화면 무효화 제거 |
| D8-03 정확성/회귀 | 충족(자동 검증 범위) | 기존 DB/인증/회사 격리/한도 테스트와 추가 mutation 경합·실패 후 복귀·더 보기 중 첫 페이지 승인 반영 통과. 실제 HTTP에서 99,000원/검토 중 유지, 전체 DB 해시 보존 |
| D8-04 자동 검사 | 충족(webpack 대체 빌드), 기본 빌드 미검증 | 최종42파일385테스트, 타입4workspace, style152파일0위반. 기본 Turbopack은 EPERM으로 실패, webpack production 빌드 통과. 기본 빌드 성공으로 해석하지 않음 |
| D8-05 화면/플랫폼 | 충족(브라우저), 실제 기기와 사용자 확인 미검증 | Chrome 데모 홈→내역→상세→홈, production 관리자320/390/768px 넘침 없음. 인증 없는 확인 탭은 로그인 안내. 아래 수동 항목은 대기 |
| D8-06 보존/기록 | 충족 | 초기 사용자 next-env/handoff와 기존 학습 전체 해시 보존. 새 학습은 로컬만, ignore 적용, tracked/staged/현재 origin/main...HEAD 학습 diff 없음. 계획/측정/진행/최신 두 초안 갱신 |

## 실행한 검증 — 8묶음

1. **RED/GREEN:** Node24 `npm test -- apps/mobile/src/benefits/queries.test.ts`에서 3실패/4통과([RED](day-08/red.log)). 초기 테스트 작성 중 간격 위반과 setup에서 queryFn을 덮어쓴 오류를 수정한 뒤 의도한 2→1 실패를 확인했다. 구현 편집 중 SyntaxError도 즉시 정정했고 최종 코드에서는 없음. 독립 리뷰 후 InfiniteQueryObserver 경합 [RED](day-08/pagination-red.log), 최종 `npm test -- apps/mobile/src/benefits` [25통과](day-08/green-final.log).
2. **전체 회귀:** 지원 Node24 PATH, `.env.local`의 DATABASE_URL을 CHAGOK_TEST_DATABASE_URL로 전달하고 SUPABASE_/RECEIPT_ 환경을 제거해 `npm test -- --maxWorkers=2` 실행. 최종 [42파일385통과](day-08/tests-final.log), DB 테스트 생략 없음. 첫 전체384통과는 페이지 경합 테스트 추가 전 결과다.
3. **스타일/타입:** `npm run style:check` [152파일0위반](day-08/style-final.log), `npm run typecheck` [4workspace 통과](day-08/typecheck-final.log). 책임/키/의존성은 독립 리뷰와 diff로 확인.
4. **빌드:** `npm run build:web`는 PostCSS 프로세스 포트 바인딩 EPERM으로 실패([로그](day-08/build.log)). `npm run build -w @chagok/web -- --webpack` [성공](day-08/build-webpack.log). 웹 앱 소스는 변경하지 않았으며 동일 build ID production을 전후 측정에 사용. RN 네이티브 빌드는 미실행, native 의존성/설정 변경 없음.
5. **실측:** Node24 `node --env-file=apps/web/.env.local --experimental-transform-types packages/api/scripts/measure-day08.mjs before|after`. 기존 Playwright 런타임 경로를 PLAYWRIGHT_MODULE_PATH로 전달. [전](day-08/measure-before-reviewed.log)/[후](day-08/measure-after-reviewed.log), 같은 스크립트 해시 사용. before는 이번 수정2파일만 HEAD 원본으로 잠시 실행한 후 finally에서 수정본 복구. 다른 작업과 테스트를 동시 실행하지 않음.
6. **화면:** 측정 스크립트는 관리자 전체 요청 이벤트, 성공 응답과 렌더 상태, pageerror 없음, 320/390/768px를 확인. [320px 화면](day-08/day-08-after-1796019894188-320.png). CUA로 실제 Chrome에 Expo 데모와 production /admin을 열고 데모 홈/내역/상세/복귀를 확인. 사용자가 직접 확인한 결과는 아님.
7. **리뷰/실패 보존:** 독립 리뷰 P2 3개를 보완([상세](day-08/review.md)). [오류 원본 보존 실행](day-08/failure-retention.log)은 DB 접근 EPERM을 실패로 기록하고 보존 미확인을 null로 남김. 정리 단계 자체 오류와 관리자 실패 이벤트는 구현/코드 검토만 했으며 별도 장애 주입 성공으로 주장하지 않음.
8. **문서/보존:** 상대 링크, 원본 요약 재계산, 최종 측정 소스 해시, 학습 규칙/기존 파일 해시와 Git 제외를 점검([결과](day-08/final-checks.json)). `git diff --check`, tracked/staged/전체 branch 학습 경로를 확인. 구현 종료 시점에는 커밋/push/PR을 수행하지 않았고 이후 PR 준비 검증은 아래에 구분했다.

## 초기 사용자 수동 확인 — 2026-11-30 기준 (최신 결과는 아래 추가 기록)

| 항목 | 주소 또는 경로 | 확인할 동작 | 상태 |
| --- | --- | --- | --- |
| 앱 미리보기 | http://localhost:8081/home | 데모 진입, 내역→상세→홈, 월/상태 필터, 새로고침 | 대기 — 개발자가 Chrome 데모 확인, 실제 인증 데이터 조회 검증 대체 아님 |
| 담당자 웹 | http://127.0.0.1:3002/admin | 담당자 로그인 후 목록/상세 새로고침, 반려 사유와 승인 결과 | 대기 — 합성 측정 계정은 삭제되어 인증 없는 탭은 로그인 안내 |
| iOS/Android | 현재 native 개발 앱을 새 Metro 번들로 실행 | 내역 더 보기 중 복귀, 외부 승인/반려 후 재활성화, 홈 한도 반영 | 미검증 — 이번 실기기/시뮬레이터 실행 없음 |
| Safari/실제망/Release | 9일차 환경별 검증 | 재현 빈도와 체감 시간, 기본 Turbopack/설치 확인 | 미검증 |

로컬 production 서버는 127.0.0.1:3002, Expo web은 8081에서 실행했다. 서버 최초 실행도 sandbox 포트 EPERM이 있었고 로컬 연결 권한 확장으로 실행했다. 기존 3000의 다른 프로젝트와 3001 개발 서버를 종료하거나 변경하지 않았다. 서버 실행 승인 검토 거부는 없었다. 기존 next-env 파일은 build가 생성한 뒤 초기 바이트로 보존 복구했다.

## PR 준비 검증 — 2026-11-30

이번 단계는 검증 기록과 두 초안을 갱신하고 8일차 변경을 게시하는 작업이다. 추가 앱 동작·화면 변경이 없어 서버·브라우저 재검증은 해당 없음이며, 앞선 플랫폼 한계와 수동 확인 대기는 유지한다.

1. **브랜치와 범위 — 충족:** 원격 갱신 후 7일차 PR #11의 `main` 병합을 확인했다. `origin/main`의 `fcb854e`와 기존 HEAD는 파일 트리가 같아 변경을 보존한 채 `feat/day-08-query-refresh`를 만들었다. 명시적 파일 선택으로 8일차 코드·테스트·측정·기록만 준비했다.
2. **전체 회귀/스타일 — 충족:** Node24.22.3, 로컬 DATABASE_URL을 CHAGOK_TEST_DATABASE_URL로 전달하고 SUPABASE_/RECEIPT_ 환경을 제거한 `npm test -- --maxWorkers=2` 재실행: 42파일385통과, DB 생략 없음. pretest 스타일152파일0위반([로그](day-08/pr-tests.log)).
3. **타입과 기존 증거 — 충족:** `npm run typecheck` 4workspace 재실행 통과([로그](day-08/pr-typecheck.log)). 전후 측정 원본 재계산과 현재 소스 해시 일치를 재확인했다. 빌드·실측은 구현 단계 결과이며 이번 PR 준비에서 반복하지 않았다. 기본 Turbopack EPERM 실패와 실제 기기 미검증을 유지한다.
4. **보존/문서/게시 범위 — 충족(원본 로그 공백 경고 유지):** 이번 단계 시작 시 학습43파일(새 8일차 포함)과 기존 사용자 next-env/handoff 총45파일의 해시를 기록해 보존 확인했다. 학습 tracked/staged/대상 브랜치 diff 제외, 문서 링크와 초안 형식을 확인했다. `git diff --cached --check`는 새로 포함된 실행 로그의 줄 끝 공백·마지막 빈 줄을 보고해 실패했다. 원본 증거를 보존하므로 로그는 수정하지 않았으며 `git diff --cached --check -- . ':(exclude)docs/verification/day-08/*.log'`는 통과했다. 학습 본문은 추적 문서나 PR에 복사하지 않았다. 기존 로컬 환경 비밀값과 선택 파일의 일치 여부도 검사해 발견0건이다.

빌드·측정의 과거 결과와 이번 재실행을 구분했고, API·DB·권한 영향은 앞선 코드 검토 범위에서 바뀌지 않았다. 커밋/push/PR 생성은 사용자 승인 범위이며 병합은 수행하지 않는다.


## 사용자 피드백 반영 — 2026-12-02

앱 홈→내역→상세→복귀, 월·상태 필터와 새로고침은 Device Hub iOS 앱에서 사용자가 “정상. 확인 완료.”라고 확인했다. 담당자 로그인과 승인·반려 후 직원 앱 반영까지 완료된 것으로 확대하지 않는다.

### 원인과 변경

- 초기 진단에서 로컬 HTTP 화면을 production 서버로 실행한 출처 불일치를 확인했다. 이것만으로 실제 Google 재로그인의 403 원인을 모두 해결한 것은 아니며, 추가 계정 소속 누락은 아래 후속 기록에 구분한다. `review/http.ts`는 production에서 HTTPS Origin을 요구한다. 동일 출처의 잘못된 action 요청으로 로그인·업무 데이터를 변경하지 않고 재현: `http://localhost:3000` POST → 403 / “이 화면에서 다시 시도해 주세요.”. 클라이언트가 모든 403을 권한 안내로 바꾸므로 사용자는 담당자 권한 오류로 보았다. GET에는 POST 출처 검사가 없어 기존 유효 쿠키로 새로고침 시 목록이 표시됐다.
- 3000 서버를 `npm run dev -w @chagok/web -- --port 3000`으로 전환했다. 동일 요청은 이제 400 BAD_REQUEST(출처 검사 통과 후 잘못된 action 차단), 외부 Origin은 계속 403이다. 권한 검사·production HTTPS 정책·쿠키 정책은 수정하지 않았다. iOS가 사용하는 3002 서버와 Metro는 유지했다.
- `AdminReview.tsx`의 상세/로딩 표시를 해당 신청 article 내부로 이동했다. 한 건만 펼치고 접기·다른 신청 선택을 유지하며, 선택한 ID와 상세 ID를 비교해 이전 신청 내용이 새 행에 표시되지 않게 했다. `aria-controls`로 버튼과 패널을 연결했다. 승인·반려 핸들러와 입력 제한은 그대로다.

### AC와 검증 결과 — 구현 시점 (최신 사용자 확인은 아래 PR 준비 기록)

| AC | 상태 | 확인 방법과 실제 결과 |
| --- | --- | --- |
| A1 같은 출처 POST 오류 해소 | 충족(HTTP 검증), 실제 재로그인 미검증 | 변경 전 403 → 개발 서버 전환 후 400 입력 검증 도달. 기존 인증 목록과 로컬 영수증 정상 조회. Google 계정 선택부터 로그인 완료까지는 사용자 재확인 필요 |
| A2 출처·권한 보호 유지 | 충족 | 외부 Origin POST 403, 전체 테스트의 담당자/직원/회사 격리·검토 DB 테스트 통과. 권한/API 코드 변경 없음 |
| A3 선택한 행 아래 상세 | 충족(Chrome), 사용자 재확인 대기 | 변경 전 상세의 article 부모 없음 재현. 변경 후 부모 article/버튼 controls 일치, 영수증 naturalWidth 양수. 다른 신청 전환 시 상세1개·확장 버튼1개, 접기 후 각각0개 |
| A4 검사와 수동 확인 제공 | 충족 | Node24 `npm test -- --maxWorkers=2`: 42파일385통과, DB 생략 없음. pretest style152파일0위반. `npm run typecheck`: 4workspace 통과. 개발 서버 컴파일 및 Chrome http://localhost:3000/admin 표시 확인 |
| A5 앱 사용자 확인 반영·로컬 자료 보존 | 충족 | 앱 이동/필터/새로고침 사용자 완료를 기록. 학습 및 기존 next-env/handoff 해시 보존, 학습 tracked/staged/branch diff 제외 확인. 초안 갱신, 커밋/push/PR 미실행 |

전체 테스트는 로컬 `.env.local`의 DATABASE_URL을 CHAGOK_TEST_DATABASE_URL로 전달하고 테스트 프로세스의 SUPABASE_/RECEIPT_ 변수를 제외했다. 로그: `/tmp/chagok-admin-feedback-tests.log`. UI 위치 변경은 수정 전후 실제 DOM으로 검증했으며 새 테스트 의존성을 추가하지 않았다. production 빌드·네이티브 재빌드·성능 재측정은 미실행: 이번 변경은 웹 상세 배치와 로컬 서버 실행 모드이고, 현재 iOS가 쓰는 production 산출물은 유지했다. 모바일 폭은 이번 수정에서 별도로 재검증하지 않았다.

### 구현 시점의 사용자 확인 요청 — 1·2번은 아래 최종 확인으로 완료

1. http://localhost:3000/admin 에서 로그아웃 후 담당자 Google 계정으로 다시 로그인: 권한 오류/수동 새로고침 없이 목록으로 이동하는지 확인.
2. 사용 월을 2026년11월로 설정하고 각 신청의 검토하기/접기와 영수증 확인.
3. 테스트 신청 승인·반려 후 직원 앱에서 상태·반려 사유·한도 반영 확인. 이번에 개발자가 실제 사용자 신청의 승인/반려 상태를 바꾸지는 않았다.


## 재로그인 403 추가 진단·담당자 지정 — 2026-12-02

사용자가 개발 서버 전환 후에도 Google 재로그인 POST가 403인 화면을 제공했다. 화면 상단 401은 미인증 목록 조회이고, 로그인 POST 403과 구분한다. 브라우저의 실제 요청 Origin/Host는 localhost:3000이었다. 클라이언트는 401/403 응답 본문을 기다리지 않고 abort하므로 DevTools Response에는 본문이 남지 않았다.

로컬 DB에서 재로그인 시각에 생성된 유일한 새 Google 계정의 Membership이 없음을 확인했다. 같은 계정으로 실제 검토 서비스 list를 읽기 전용 호출해 `FORBIDDEN / 복지 담당자 권한이 필요해요.`를 재현했다. 기존 REVIEWER는 별도 계정이었다. 초기 출처 문제 해소와 새 계정의 담당자 지정은 서로 다른 조치다.

사용자가 해당 계정의 로컬 그로브 담당자 지정을 승인한 뒤, 가입 시각·Google 식별자 형식·소속 없음 및 회사 id/slug/name/isSample을 검사하고 Membership 한 행을 REVIEWER로 생성했다. 이메일·Google subject·사용자 ID·토큰은 추적 문서와 초안에 기록하지 않는다.

| AC | 상태 | 확인 방법과 실제 결과 |
| --- | --- | --- |
| R1 추가 403 원인 구분 | 충족 | 새 Google 계정은 Membership 없음, 실제 서비스 list FORBIDDEN 재현. 기존 담당자 쿠키로 목록이 보인 결과를 새 계정의 로그인 성공으로 해석하지 않음 |
| R2 승인한 계정만 지정 | 충족 | 로컬 sample-grove에 Membership1행 생성. 기존 소속 전체 비교 동일, 기존 Claim/BenefitPolicy 전체 해시 동일 |
| R3 지정 후 접근/회귀 | 충족(서버), 실제 Google 재로그인 미검증 | 같은 계정의 실제 서비스 목록14건/검토 중4건·상세·영수증 접근 성공. 실제 브라우저 로그인은 당시 확인 대기였으며 아래 최종 확인에서 완료 |
| R4 검사/기록/보존 | 충족 | Node24 로컬 DB 포함 관련3파일27테스트·pretest style152파일0위반. 두 초안 갱신, 기존 학습·next-env/handoff 보존 및 학습 Git 제외 확인 |

관련 테스트 명령은 `npm test -- packages/api/src/review apps/web/src/components/admin/client.test.ts --maxWorkers=2`이며 DATABASE_URL을 CHAGOK_TEST_DATABASE_URL로 전달하고 자식 프로세스 SUPABASE_/RECEIPT_ 변수를 제외했다. 로그 `/tmp/chagok-admin-role-tests.log`, 개인 식별자 없는 결과 `/tmp/chagok-admin-role-result.json`. 진단 첫 시도는 추정 회사 slug가 실제값과 달라 P2025로 종료됐으며 읽기 전용이었다. 실제 sample-grove 식별자를 조회한 뒤 재실행 성공했다. Node TypeScript 변환/모듈 형식 경고가 있었고 최종 실행 실패는 없다.

이번 후속은 로컬 DB 한 행과 기록 변경이며 제품 코드는 추가 변경하지 않았다. 앞선 상세 배치 변경의 전체385테스트·타입검사 결과는 이전 단계 결과로 유지하고 이번 재실행 결과와 구분한다. 빌드·전체 테스트 재실행은 하지 않았다. 새 담당자는 그로브의 신청/영수증을 조회하고 승인·반려할 수 있으며 자기 신청 처리 금지는 유지된다. 이번 작업에서 신청 승인·반려를 실행하지 않았고 이 단계에서는 실제 Google 재로그인과 직원 앱 반영이 사용자 확인 대기였고, 재로그인은 아래 최종 확인으로 완료됐다. 권한 회수는 이 계정의 새 소속 행을 제거하는 별도 작업이며 실행하지 않았다.


## 담당자 후속 PR 준비·사용자 최종 확인 — 2026-12-02~03

사용자는 지정한 담당자 계정의 Google 로그인과 신청 아래 드롭다운을 직접 확인했다. 계정 식별자는 게시하지 않는다. 앱 이동·필터·새로고침의 기존 사용자 확인과 함께 기록하되, 승인·반려 후 직원 앱 상태·반려 사유·한도 반영까지 확인한 것으로 확대하지 않는다.

이번 게시 범위는 `AdminReview.tsx`, `scripts/check-admin-review.mjs`, 이 검증 기록, 최신 PR·커밋 초안의 다섯 파일이다. 원격 `main`의 8일차 PR #12 병합 커밋 `69cd83c`와 이전 작업 HEAD의 파일 트리가 같음을 확인하고 `feat/day-08-admin-review`를 만들었다. 확인 결과와 게시 범위를 정리했고, 병합 전 리뷰에서 발견한 실패 후 재시도 회귀를 아래와 같이 보완했다.

| AC | 상태 | 확인 방법과 실제 결과 |
| --- | --- | --- |
| P1 사용자 확인 반영 | 충족 | 사용자가 담당자 Google 로그인과 드롭다운 정상 확인. 기존 A1/A3/R3의 사용자 확인 대기를 해소 |
| P2 병합 전 회귀 검사 | 충족 | Node24.22.3에서 `npm test -- --maxWorkers=2`: 42파일385테스트 통과(DB 포함), pretest style152파일0위반. `npm run typecheck`: 4workspace 통과 |
| P3 화면 확인 제공 | 충족 | 기존 브라우저로 연 http://localhost:3000/admin 에서 사용자 확인 완료. 이번 준비 단계 HTTP200 재확인, 추가 UI 변경 없음 |
| P4 게시 범위·로컬 자료 보존 | 충족 | 기존 학습43파일과 next-env/handoff 총45파일 해시 일치. 학습 Git 추적·staged 제외 확인. 명시한 다섯 파일만 커밋 대상으로 선택 |

테스트는 12월2일23:59 KST에 실행했으며 로컬 `.env.local`의 DATABASE_URL을 CHAGOK_TEST_DATABASE_URL로 전달하고 테스트 자식 프로세스의 SUPABASE_/RECEIPT_ 변수를 제외했다. 이번 로그는 `/tmp/chagok-admin-pr-tests.log`, `/tmp/chagok-admin-pr-types.log`다. 앞선385/27테스트 결과와 별도로 재실행한 결과다. production/네이티브 빌드와 성능 재측정은 반복하지 않았다. 웹 상세 배치와 오류 복구 변경을 게시하며, 실행 중인 iOS용 production 산출물을 유지한다.

승인·반려 후 직원 앱 반영, Safari/실제망/Release 검증은 이번 확인 범위 밖이며 미검증으로 유지한다. 원격 검사와 병합 상태는 실제 PR에서 확인하며, 로컬 DB 담당자 지정은 소스 배포로 자동 적용되지 않는다.


### 병합 전 리뷰에서 발견한 실패 복구 회귀 — 2026-12-03

독립 리뷰에서 P2 한 건을 발견했다. 2페이지 이후 신청의 승인·반려 POST가 통신 오류/5xx로 불확실하게 끝나도 `finally`가 첫 페이지로 이동시켜, 현재 목록 안에만 배치된 상세와 재시도 버튼이 사라졌다. 처리 대기 상태가 다른 이동도 막으므로 사용자가 동일 요청을 재시도할 수 없었다.

- **P5 오류 복구 충족:** 첫 페이지 이동을 성공 분기로 옮겼다. 불확실한 처리 중 목록 갱신으로 선택 행이 빠져도 해당 신청을 파생 목록에 유지한다. 신청 ID 중복 없이 기존 pendingDecision과 상세를 사용하며 별도 상태·Effect·자동 재전송은 추가하지 않았다.
- **RED/GREEN 충족:** `scripts/check-admin-review.mjs`는 실제 Chrome의 새 격리 컨텍스트에서 admin API만 테스트 응답으로 바꾼다. 기존 코드에서 실패 후 상세 재시도 안내를 기다리다 실패했고(`/tmp/chagok-admin-retry-red.log`), 수정 후 승인/반려×통신 단절/503 네 조합이 모두 통과했다(`/tmp/chagok-admin-retry-green.log`). 페이지 유지, 목록에서 행이 빠진 뒤 재시도 UI, 원래와 동일한 요청 본문, 성공 안내, pageerror 없음까지 검사한다. 중간 실행에서는 Next 자체 alert와 선택자가 겹친 테스트 오류를 main 범위로 수정했다. 실제 사용자 쿠키·DB 데이터는 사용하지 않았다.
- **재리뷰 충족:** 같은 리뷰어가 수정 코드와 검사 스크립트를 다시 읽고 기존 P2 해소·추가 차단 사항 없음을 확인했다. 승인·반려 업무 규칙, 권한 및 영수증 제한은 유지한다.

브라우저 검사 재실행은 3000 개발 서버를 실행한 상태에서 `PLAYWRIGHT_MODULE_PATH=<기존 Playwright index.mjs 절대 경로> node scripts/check-admin-review.mjs`를 사용한다. 기존 런타임의 Playwright를 사용했으며 저장소 의존성은 추가하지 않았다. 기본 경로는 localhost:3000이고 ADMIN_TEST_ORIGIN으로 다른 로컬 개발 서버를 지정할 수 있다.

최종 수정 후 12월3일00:04 KST에 전체 회귀와 타입 검사를 다시 실행했다. `npm test -- --maxWorkers=2` 42파일385테스트(DB 포함), pretest style153파일0위반, `npm run typecheck` 4workspace 모두 통과했다. 최종 로그는 `/tmp/chagok-admin-pr-tests-final.log`, `/tmp/chagok-admin-pr-types-final.log`다. 사용자 로그인·드롭다운 확인은 실패 복구 보완 전 결과이고, 추가 실패 복구는 위 격리 브라우저 네 시나리오로 확인했다.
