# 7일차 오류와 복구 Implementation Plan

> 실행: superpowers:executing-plans와 테스트 우선 순서로 현재 작업 폴더에서 진행한다. 사용자가 구현부터 기록까지 요청했으므로 별도 설계 승인 대기로 중단하지 않는다. 커밋, push, PR은 이번 범위에 없다.

**Goal:** 세션 경계와 담당자 장애 복구를 보완하고 복구 성공/시도를 실측한다.
**Architecture:** 기존 SessionController, ClaimHost, 관리자 fetch와 React 상태를 유지한다. 관리자 요청은 8초 제한, 수동 재시도와 최신 상태 확인을 사용한다. DB 구조는 유지하고 상세 응답에 검증된 reviewerId만 추가한다.
**Tech Stack:** 기존 TypeScript, React Native, Next.js, Vitest, Prisma/PostgreSQL. 새 의존성 없음.
**Spec:** [원본 7일차 목표](day-01.md), [제품 범위](../product.md).

## 선택과 제약

- 현재 폴더의 사용자 변경과 로컬 학습을 보존한다. 최초 상태는 `../verification/day-07/initial-state.json`에 기록한다. 기존 개발 서버와 설치된 의존성을 사용하며 분리 checkout으로 로컬 상태를 누락하지 않는다.
- 자동 mutation 재시도와 범용 상태 관리 전환 대신 기존 수동 재시도를 유지한다. 네트워크 오류는 서버 실패 확정이 아니므로 최신 상태를 확인하고 동일 결정만 재시도한다. 자동 재시도는 의도하지 않은 처리와 재시도 폭주 위험이 있다.
- 관리자 GET/POST의 응답 본문 수신까지 8초 제한을 적용한다. 외부 취소와 timeout을 구분하며 HTML 오류에도 HTTP 401/403 상태를 보존한다. 서버 내부 오류 본문은 사용자에게 그대로 노출하지 않는다.
- 반려 사유는 같은 신청의 새로고침/실패에서 보존한다. 선택, 필터, 로그인 경계에서 지운다.
- ClaimHost는 NaN과 만료 시각을 차단한다. 기존 세션 복원, 로그아웃 실패, 계정 격리 흐름은 회귀 검증한다.
- 합성 로컬 회사/사용자만 만들고 종료 시 본 실행 fixture만 정리한다. 실제 계정과 기존 신청을 바꾸지 않는다. 측정은 로컬 개발 HTTP/브라우저 결과로 한정한다.
- 학습 본문은 `docs/learning/day-07.md`에만 둔다. 8일차 최적화는 가설까지이며 구현은 하지 않는다.

## AC

| ID | 기준 | 확인 방법 |
| --- | --- | --- |
| D7-01 | 잘못된/만료 세션 차단, 복원 실패 후 재시도, 로그아웃 실패 경계 유지 | 단위/기존 회귀, 실제 HTTP 세션 검증 |
| D7-02 | 관리자 8초 제한, 취소/HTTP/통신 오류 구분, 사유 보존과 재시도 | 실패 우선 테스트, 브라우저 장애 주입 |
| D7-03 | 신청/결정 응답 유실 후 재시도해도 단일 저장과 단일 한도 반영 | 실제 DB+HTTP 재시도, 기존 신청 회귀 |
| D7-04 | 복구 성공/시도, 실패 원본, 환경과 지연 표본 기록 | 반복 측정 스크립트, JSON 재계산 |
| D7-05 | 스타일, 전체 테스트, 타입, 웹 빌드와 화면 접근 확인 | 이번 명령 로그, 브라우저, 기기 한계 구분 |
| D7-06 | 학습 로컬 보존, 8일차 가설, 진행 기록과 두 초안 | 해시, ignore/tracked/staged/브랜치 diff, 문서 확인 |

## 작업 순서

### Task 1: 세션 경계와 담당자 요청 복구

- 파일: `apps/mobile/src/bridge/claim-host.ts`, `claim-host.test.ts`, `apps/mobile/src/auth/session.test.ts`, `apps/web/src/components/admin/client.ts`, `client.test.ts`.
- 인터페이스: 기존 `claimAccess(state)`, `adminRequest<T>(query?, body?, signal?)` 유지.
- [x] NaN 세션, HTML 401/503, timeout과 caller abort 테스트를 작성하고 RED 확인.
- [x] 최소 수정 후 동일 테스트 GREEN과 관련 회귀 확인.

### Task 2: 담당자 입력 보존과 실제 장애 복구

- 파일: `apps/web/src/components/admin/AdminReview.tsx`, `packages/api/scripts/verify-recovery.mjs`.
- 인터페이스: Task 1의 adminRequest를 사용. 오류 후 mutation 자동 재전송 없이 조회 후 수동 재시도.
- [x] 합성 DB/브라우저로 반려 실패 후 사유 유실을 재현.
- [x] 선택과 인증 경계에서만 사유 초기화, 실패 후 보존을 구현.
- [x] 반복 HTTP 응답 유실/재시도, 브라우저 503/timeout/복구/세션 만료를 검사하고 fixture 정리.

### Task 3: 검증과 기록

- 파일: `docs/verification/day-07.md`, `docs/verification/day-07/*`, `docs/metrics/{raw,environments,daily}/day-07*`, `docs/progress.md`, `docs/learning/day-07.md`, `docs/changes/latest-{pr.md,commit.txt}`.
- [x] 최대 10개 검증 묶음: RED/GREEN, 전체 DB 테스트, style, typecheck, build, HTTP/브라우저 측정, 독립 리뷰, 문서/보존 확인.
- [x] 원본/환경/복구 분모, 8일차 가설과 미검증 플랫폼을 기록.
- [x] 로컬 학습 작성, 사용자 확인 URL과 항목 제공, 초안 갱신. PR 게시 없음.

## 검토 초점

1. timeout 뒤 서버가 이미 저장한 결정에 반대 처리를 다시 보내지 않는가.
2. 비 JSON 401/403에서도 이전 회사 정보가 제거되는가.
3. 외부 취소 뒤 늦은 응답이 이전 화면을 덮어쓰지 않는가.
4. 새 신청 선택 시 이전 사유가 전달되지 않는가.
5. 측정 성공 분모에서 실패/중단을 숨기지 않고 기존 데이터가 보존되는가.

## 실행 기록

- 착수: 원본 일정과 현재 코드, Git diff/staged diff, 하위 규칙 확인. 이번 수정 전 변경은 next-env, 두 초안, handoff다.
- 실행 판단: 사용자 요청에 따라 현재 checkout에서 구현하며 자동 커밋/새 worktree/승인 대기를 추가하지 않는다. 초안은 마지막에 이번 작업으로 교체한다.

- 독립 리뷰 후 범위 보완: `packages/contracts/src/benefits.ts`, `packages/api/src/review/service.ts`, `service.integration.test.ts`에서 상세의 현재 담당자 식별값 추가. 같은 신청이라도 계정 전환 시 작성 사유를 제거하고 미확정 결정은 같은 결정/사유로만 재시도한다. 401/403 헤더는 본문 대기 전에 처리한다.
- 측정 보완: Next의 빈 route-announcer alert를 제품 오류로 오인한 실패 원본을 보존한다. 목록과 상세의 새 HTTP200, 상세 렌더, 제품 오류 숨김을 모두 기다린 뒤 복구 성공으로 센다.

- 최종 결과: [AC별 상태](../verification/day-07.md). Node24 전체379테스트/스타일151파일/타입4workspace와 webpack빌드 통과, 최종복구33/33. 기본Turbopack EPERM과 사용자/기기 수동확인은 남아 있다. 체크는 실행을 마쳤다는 뜻이며 미검증 환경까지 통과했다는 뜻이 아니다.
