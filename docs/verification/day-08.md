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

## 사용자 수동 확인 — 대기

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
