# 7일차 오류와 복구 검증

2026-11-30, Asia/Seoul. [계획](../plans/day-07.md)에 따라 현재 작업 폴더에서 진행했다. 구현, 자동 검증, 측정과 기록을 수행했으며 사용자 수동 확인과 이번 실제 기기 검증은 별도다.

최신 후속: 현재 코드의 기본 Turbopack 빌드가 일반 터미널에서 성공했고 산출물·production 응답·최종 회귀를 확인했다([후속 결과](day-07-turbopack.md)). 아래 초기 실패 기록은 당시 증거로 보존한다.

## AC 결과

| AC | 상태 | 이번 확인과 실제 결과 |
| --- | --- | --- |
| D7-01 세션 경계 | 충족 | 잘못된 만료 문자열/빈 문자열/과거 시각 차단. 세션 연결 실패 뒤 토큰 보존과 서버 재검증, 로그아웃 실패/늦은 응답 회귀, 실제 HTTP401 후 목록/상세 제거 |
| D7-02 오류 복구와 입력 | 충족 | 8초 본문 포함 제한, 외부 취소, HTML401/403/503, 내부 오류 비노출. 같은 신청의 사유 보존, 계정 전환 시 제거, 미확정 결정 입력 잠금과 동일 결정 재시도 |
| D7-03 단일 처리 | 충족 | 실제 신청/결정 응답을 버린 뒤10회씩 재시도. 신청1행, 감사 필드 불변, 반려 후100,000원 확인. 기존 동시 결정/승인 한도 회귀 포함 |
| D7-04 실측과 원본 | 충족 | 최종33성공/33시도. 원본/환경/실패와 중단 기록 보존. 기존 DB7테이블 전후 전체 필드 일치, fixture 정리 |
| D7-05 전체 검사와 화면 | 충족(확인한 환경 범위) | 최종 Node24 전체42파일379테스트, 스타일151파일0위반, 타입4workspace 통과. 기본 Turbopack 일반 터미널 빌드·산출물·production 응답 확인. Codex 내부 EPERM은 유지. 기존 Chrome390px 확인, 이번 실제 기기/Safari/사용자 직접 조작은 미검증 |
| D7-06 기록과 로컬 제외 | 충족 | 8일차 가설/진행/초안 작성, 기존 학습/사용자 파일 해시와 ignore·tracked·staged·브랜치diff 확인. 학습 본문은 로컬 전용 |

## 검증 명령과 근거 — 8개 묶음

1. **실패 우선 재현/회귀:** [초기10실패](day-07/red.log) → [관련51통과](day-07/green.log). 본문 정지401/403은 [추가2실패](day-07/review-red.log), reviewerId는 [DB1실패](day-07/identity-red.log). 최종 전체 검사에 모두 포함했다. RED 실행의 rejection assertion 관련 오류도 원본에 보존했다.
2. **전체 테스트:** Node24.22.3 PATH에서 `.env.local`의 DB URL만 테스트용 변수에 전달하고 SUPABASE/RECEIPT 환경을 제거한 `npm test -- --maxWorkers=2`. [최종42파일379테스트 통과](day-07/tests-final.log). 실제 DB 테스트를 skip하지 않았다. 초기 Node25의375통과는 최종 결과와 구분한다.
3. **스타일/타입:** `npm run style:check`151파일0위반([로그](day-07/style.log)), 최종 `npm test` pretest에서도 재확인. Node24 `npm run typecheck`4workspace 성공([로그](day-07/typecheck-node24.log)). 이름/책임/흐름은 diff와 [독립 리뷰](day-07/review.md)로 확인했다.
4. **빌드:** 기본 `npm run build:web`는 Node25 기본/권한확장 및 Node24에서 PostCSS 포트 생성EPERM. [Node24 실패](day-07/build-node24.log), [권한확장 실패](day-07/build-escalated.log). Node24 `npm run build -w @chagok/web -- --webpack` 성공([로그](day-07/build-webpack-node24.log)). 기본 빌드 설정을 바꾸지 않았으며 이전 일차의 일반 터미널 성공을 이번 성공으로 재사용하지 않았다.
5. **실제 브라우저/HTTP 측정:** Node24 `node --env-file=apps/web/.env.local --experimental-transform-types packages/api/scripts/verify-recovery.mjs`, 기존 런타임 Playwright를 `PLAYWRIGHT_MODULE_PATH`로 지정. [최종 실행](day-07/recovery-complete.log), [원본](../metrics/raw/day-07-1796016215867.json), [환경](../metrics/environments/day-07-1796016215867.json), [측정 상세](../metrics/daily/day-07.md). 390px 가로 넘침 없음, 실행 중 pageerror없음. [사유 보존 화면](day-07/day-07-1796016215867-retry.png), [만료 화면](day-07/day-07-1796016215867-expired.png).
6. **독립 리뷰와 수정 검증:** 4개 지적 모두 재현 후 보완. [결과](day-07/review.md). 미확정 결정 보호는 열린 화면 범위이며 전체 reload 뒤 영속 복원은 범위 밖이다.
7. **데이터/사용자 변경 보존:** [착수 상태](day-07/initial-state.json). 중단된 실행의 합성3사용자/1회사만 [후속 정리](day-07/interrupted-cleanup.json), 최종 실행은7테이블 전후 동일. 기존 학습과 handoff, next-env를 초기 해시와 비교한다. 두 latest 초안은 규칙에 따라 이번 작업으로 교체하며 기존 내용은 임시 백업했다.
8. **문서/Git 제외:** 상대 링크와 학습5문답/3문장 구성, diff 공백, 학습 tracked/staged/`origin/main...HEAD`diff 없음과 ignore 적용 확인([검사 기록](day-07/artifacts-check.json)). 원본 로그의 ANSI/줄 끝 공백은 증거이므로 정리하지 않는다.

## 수동 확인 제공과 남은 범위

- 현재 개발 서버: [담당자 화면](http://localhost:3001/admin). Chrome 탭을 실제 열었고 기존 담당자 로그인으로 회사 목록 표시를 확인했다. 3000은 다른 프로젝트가 사용하므로 해당 프로세스를 중지하지 않았다.
- 사용자 확인 대기: 검토 중 신청에 사유를 입력한 뒤 **새로고침**하면 사유가 유지되는지, 다른 신청을 선택하면 사유가 비워지는지 확인한다. 이 확인을 위해 실제 승인/반려를 제출할 필요는 없다.
- 자동 브라우저의 장애/계정 전환은 별도 합성 컨텍스트로 수행했고 실계정 쿠키나 기존 업무 데이터를 변경하지 않았다.
- 이번 실제 iOS/Android 기기, Safari, Google 재로그인과 운영 네트워크는 미검증이다. 기존6일차 검증을 이번 변경의 통과로 표시하지 않는다.
- 기본 Turbopack은 일반 터미널에서 성공했다. Codex 내부 포트 제한은 남으며 모든 실행 환경의 성공을 의미하지 않는다([후속 근거](day-07-turbopack.md)).

## 영향과 실행 판단

DB 마이그레이션/새 의존성 없음. 상세 응답에 현재 담당자 reviewerId가 추가되므로 웹/API를 함께 배포한다. 인증/회사 검증과 DB 상태 전이는 변경하지 않았다. 타임아웃은 서버 작업 취소를 보장하지 않으므로 UI는 결과 미확정을 유지한다. 롤백은 이번 클라이언트 보호와 추가 응답 필드를 함께 되돌리되 저장된 신청은 변경하지 않는다.

최초 구현 시에는 이 checkout에서 작업하고 커밋·push·PR 생성은 하지 않았다. 이후 사용자 승인으로 PR #11을 생성했으며, 이번 기본 빌드 후속 결과를 전체 범위에 반영한다. 후속 검증과 병합 승인 범위는 위 결과 문서를 따른다.
