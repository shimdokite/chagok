# 8일차 실측 기반 조회 최적화 Implementation Plan

> 실행: superpowers:executing-plans, test-driven-development. 사용자 요청 범위대로 현재 checkout에서 구현·측정·학습 기록까지 수행한다. 기존 사용자 파일과 로컬 환경을 보존하며 commit/push/PR은 하지 않는다.

**Goal:** 실제 조회 중복을 재현하고 정확성을 유지하면서 불필요한 요청을 줄인다.
**Architecture:** 기존 TanStack Query와 tRPC를 유지한다. 포커스는 정확한 화면 키만 무효화하며 앱 활성화와 겹치는 진행 중 조회는 공유한다. mutation 이후 명시적 invalidate는 기존 취소·재조회 동작을 유지한다.
**Tech Stack:** Node24, React Native/Expo, TanStack Query, Next production, PostgreSQL, Vitest. 신규 의존성 없음.
**Spec:** [원본 8일차 목표](day-01.md), [7일차 측정 가설](../metrics/daily/day-07.md).

## 선택·제약

- 담당자 목록과 상세는 서로 다른 데이터다. 요청 2개라는 이유만으로 API 통합·캐시를 추가하지 않는다. 20회 production 브라우저 기준선을 먼저 측정한다.
- 후보: 전체 조회를 debounce(시간 임계값과 지연 추가), API 통합(계약·권한 검증 범위 확대), 정확한 query 키와 진행 중 promise 공유(기존 라이브러리 사용). 마지막 접근을 구현자가 선택하며 중복 재현이 선행 조건이다.
- 앱 활성화는 마운트된 화면들의 외부 승인/반려 변경 반영을 위해 전체 무효화를 유지한다. 화면 포커스만 범위를 좁힌다. TTL 증가와 mutation 재시도 정책 변경은 없다.
- 측정은 동일 production 서버/합성 데이터에서 준비 3회, 본 20회. 성공/실패/취소, 요청 수, 수신 JSON 바이트, 단조 시계 지연을 기록한다. 제어된 중첩 이벤트와 실제 기기 빈도·사용자 체감은 구분한다.
- 합성 fixture만 생성/삭제하고 기존 DB를 정렬 해시로 전후 비교한다. 인증 토큰·업무 데이터는 원본에 저장하지 않는다.
- 학습 본문은 로컬 `docs/learning/day-08.md`에만 작성. 추적 문서에는 검증과 변경 근거만 기록한다.

## AC

| ID | 기준 | 확인 방법 |
| --- | --- | --- |
| D8-01 | production 동일 조건, 준비 3회/본 20회 이상 원본·환경·실패 포함 | 측정 스크립트, 원본 재계산, 소스 해시 |
| D8-02 | 재현된 중복 조회 감소, 불필요한 화면 쿼리 갱신 감소 | RED/GREEN, 전후 요청/취소/응답량 |
| D8-03 | 최신 승인·반려/한도, mutation 중 경합, 세션 경계·오류 복구 유지 | 실제 QueryObserver와 HTTP, 전체 DB 테스트 |
| D8-04 | 스타일·전체 테스트·타입·웹 빌드 | 실행 로그, 실패·우회 구분 |
| D8-05 | 화면 접근 제공, 좁은 화면 확인, 실제 기기 한계 구분 | 브라우저 production /admin 및 RN 미리보기, 수동 대기 별도 |
| D8-06 | 기존 변경/학습 보존, Git 제외, 기록과 두 초안 | 초기/종료 해시, ignore/tracked/staged/branch diff |

## Task 1 — 기준선과 실패 재현

- 파일: `packages/api/scripts/measure-day08.mjs`, `apps/mobile/src/benefits/queries.test.ts`, `cache.test.ts`.
- [x] 준비/본 표본 분리, 실제 production HTTP와 담당자 브라우저 조회를 측정한다.
- [x] 포커스가 관련 없는 활성 쿼리까지 재조회하는 테스트, 앱 활성화와 포커스 중첩 취소 테스트 RED.

## Task 2 — 최소 수정

- 파일: `apps/mobile/src/benefits/cache.ts`, `queries.ts`.
- 인터페이스: `refreshBenefits(client: QueryClient, queryKey?: readonly unknown[])`. key 없음은 전체, 있음은 exact. 생명주기 조회만 cancelRefetch:false. `useBenefitAccess(resource, ...filters)`가 key를 만들고 반환하며 화면 hook이 재사용한다.
- [x] 구현 후 관련 테스트 GREEN. 양쪽 이벤트 순서, 다시 복귀, 다른 월/상세, 명시적 mutation 갱신 경합과 오류 후 재시도 검사.
- [x] 동일 조건 후 측정. 관리자는 변경 없음을 명시하고 기준선만 기록.

## Task 3 — 검증과 기록

- 파일: `docs/verification/day-08.md`, `day-08/*`, `docs/metrics/{raw,environments,daily}/day-08*`, `docs/progress.md`, 로컬 학습, 두 최신 초안.
- [x] 검증 최대 10묶음: RED/GREEN, 전체 DB 테스트, style, typecheck, build, 실측/브라우저, 독립 리뷰, 문서/보존.
- [x] 브라우저 주소와 사용자 수동 확인 항목, 미검증 플랫폼을 기록한다.
- [x] 초안을 한 번 갱신한다. Git 게시 작업 없음.

## 검토 초점

1. 읽기 중 mutation이 완료되면 오래된 응답을 재사용하지 않는가.
2. 계정·회사 전환/만료에서 진행 중 요청과 캐시가 제거되는가.
3. 포커스 키가 월/상태/상세 변경 뒤 이전 값을 참조하지 않는가.
4. 오류 중첩 뒤 수동 재시도가 동작하고 후속 복귀가 새 상태를 읽는가.
5. 측정의 abort를 성공으로 세거나 성능 수치를 실제 기기 결과로 확대하지 않는가.

## 실행 기록

- 최초 branch `feat/day-07-recovery`, HEAD와 파일 해시는 `../verification/day-08/initial-state.json`. 기존 변경 next-env와 handoff는 보존한다.

## 최종 실행 결과

- 독립 리뷰 P2 3건 보완: fetchMore 경합은 취소 후 전체 재조회, 정리 오류는 단계별 수집, 관리자 모든 요청 이벤트 집계. 페이지 경합 RED 후 관련25테스트 GREEN, 최종 전체385테스트 통과.
- 최종 전후 본80/80 성공, 동일 production build ID와 측정 스크립트 해시. 요청 감소는 재현 조건에 한정하며 실제 기기 체감 주장은 보류한다.
- 기본 Turbopack EPERM, webpack production 통과. 브라우저와 사용자/기기 검증은 [AC별 결과](../verification/day-08.md)에서 구분한다. 체크는 계획 실행 완료이며 미검증 플랫폼까지 통과라는 뜻이 아니다.
