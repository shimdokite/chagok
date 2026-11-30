# 7일차 PR 전체 범위 재확인

2026-11-30, Asia/Seoul. 사용자 요청에 따라 `origin/main`의 `36a0531`에서 `feat/day-07-recovery`를 생성했다. 6일차 PR #10은 병합됐고 이전 작업 HEAD와 main의 파일 트리가 같음을 확인했다. 제품 코드는 이번 PR 준비에서 추가 수정하지 않았다.

## 범위와 보존

- 포함: 모바일 세션 만료 경계와 회귀, 관리자 요청/사유/미확정 결정 보호와 테스트, 상세 reviewerId 계약/API, 합성 복구 스크립트, 7일차 계획·측정·검증·진행 기록과 최신 초안.
- 제외: 기존 사용자 수정 `apps/web/next-env.d.ts`, 미추적 `handoff.md`, 로컬 학습 폴더 전체. 이 파일들과 학습 파일 총 44개의 SHA-256을 준비 전후 비교했다. 삭제·복원·강제 추가하지 않았다.
- 커밋 직전 staged diff와 커밋 후 `origin/main...HEAD` 전체 diff에서 학습 경로와 두 사용자 파일의 부재를 각각 검사한다. [범위 검사 기록](day-07/pr-scope-check.json).
- 학습 본문은 추적 문서나 PR 본문에 복사하지 않았다. 기존 착수 기록의 파일 경로/해시는 보존 검증 메타데이터다.

## 이번 검증 — 6개 묶음

1. **전체 테스트·스타일 — 통과:** Node 24.22.3에서 `.env.local`의 DB URL을 `CHAGOK_TEST_DATABASE_URL`에 전달하고 SUPABASE/RECEIPT 환경을 제외한 `npm test -- --maxWorkers=2`. [연결 허용 재실행](day-07/pr-tests-connected.log) 42개 파일, 379개 테스트 통과, skip 없음. pretest 스타일 151개 파일, 위반 0건. [첫 실행](day-07/pr-tests.log)은 DB 접속 EPERM으로 28실패/340통과/11skip이었으며 코드 변경 없이 연결 권한을 바꾼 뒤 통과했다.
2. **타입 — 통과:** 같은 Node에서 `npm run typecheck`, 4개 workspace 성공([로그](day-07/pr-typecheck.log)).
3. **브라우저·DB 복구 — 통과:** 기존 3001 개발 서버와 PostgreSQL 18.6에서 `PLAYWRIGHT_MODULE_PATH`로 기존 런타임을 지정하고 `node --env-file=apps/web/.env.local --experimental-transform-types packages/api/scripts/verify-recovery.mjs` 재실행. 실행 `day-07-1796017197175`, 복구 33/33, 7개 경계 확인, 기존 DB 7개 테이블 전후 동일. [로그](day-07/pr-recovery.log), [원본](../metrics/raw/day-07-1796017197175.json), [환경](../metrics/environments/day-07-1796017197175.json). 전체 테스트와 병행하지 않았다.
4. **기존 측정·빌드 근거 — 재확인:** 이전 최종 원본 `day-07-1796016215867`의 성공/시도·중앙값·p95를 재계산해 일치를 확인했다. 이전 Node24 [webpack 성공](day-07/build-webpack-node24.log)과 [기본 Turbopack EPERM 실패](day-07/build-node24.log) 로그를 확인했다. 제품 코드가 같아 빌드를 반복하지 않았으며 이번 실행 성공으로 바꾸어 적지 않는다. 기존 독립 리뷰 4건의 수정과 회귀도 diff/테스트로 대조했다.
5. **전체 diff·문서:** 원격 main을 fetch하고 포함 파일의 제품 코드, 호출부, 측정 스크립트와 증거를 검토했다. 원본 로그의 공백/ANSI는 증거로 구분하고 소스·문서의 공백을 검사한다. 두 초안을 전체 범위로 갱신하고 상대 링크와 게시 대상의 토큰·비밀키 패턴을 검사한다. 최종 결과는 범위 검사 기록에 남긴다.
6. **학습·기존 변경:** tracked/staged/PR 전체 diff에서 학습 경로 없음, 로컬 ignore와 보호 파일 해시를 확인한다. 기존 next-env와 handoff는 작업 폴더에 남긴다. 병합은 이번 승인 범위에 없다.

## AC 상태

| AC | 상태 | 확인 방법과 결과 |
| --- | --- | --- |
| PR-01 7일차 전체 범위 | 충족 | main 기준 새 브랜치, 이전 일차와 기존 사용자 변경 제외, staged/전체 diff 검사 |
| PR-02 검증 결과 재확인 | 충족 | 379테스트·타입 통과, 복구 재실행 33/33, 기존 측정 재계산. 기본 빌드 실패와 기기 미검증 유지 |
| PR-03 로컬 학습 보존 | 충족 | ignore, 44개 보호 파일 해시 동일, 학습 tracked/staged/전체 diff 검사 |
| PR-04 검토 가능한 PR | 게시 단계에서 확인 | 전체 범위로 초안 갱신. 원격 생성 후 실제 파일·본문 일치를 확인해 최종 응답에서 보고 |

제품 AC D7-01~04·06은 충족이며 D7-05는 기본 빌드 환경 미충족을 유지한다([원래 AC](day-07.md)). 이번 실제 iOS/Android, Safari와 사용자의 직접 조작은 미검증이다. 이번 준비에서 화면을 추가 수정하지 않았고 기존 사용자용 [담당자 화면](http://localhost:3001/admin)과 별도 합성 Chrome 390px 검증을 사용했다.

## 영향과 남은 제한

새 의존성·DB 마이그레이션은 없다. reviewerId 때문에 웹/API를 함께 배포한다. 서버 권한·회사 경계·금액과 상태 전이는 유지된다. 시간 제한이 서버 처리를 취소하지 않으므로 미확정 입력 보호는 열린 화면에서 동일 입력 재시도로 제한한다. 전체 reload 뒤 입력 영속 복원과 실시간 다른 탭 계정 알림은 제공하지 않는다. 롤백은 이번 클라이언트 보호와 응답 필드를 함께 되돌리고 저장 데이터를 유지한다.
