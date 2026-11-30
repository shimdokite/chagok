# 7일차 기본 Turbopack 빌드 후속 확인

2026-11-30, Asia/Seoul. 현재 7일차 코드의 기본 Turbopack production 빌드는 일반 macOS 터미널에서 성공했다. 사용자가 exit 0을 보고했고 로그·manifest·CSS 및 실제 production 응답을 직접 확인했다. Codex 실행 환경의 PostCSS 통신 포트 EPERM은 남지만 제품 빌드 실패와 구분한다. 코드·의존성·빌드 설정은 변경하지 않았다.

## AC 결과

| AC | 상태 | 근거 |
| --- | --- | --- |
| T7-01 실패 조건 확인 | 충족 | Node24 권한 확장 실행에서도 PostCSS 포트 EPERM 재현. 같은 코드·명령의 일반 터미널 실행은 성공 |
| T7-02 기본 빌드 성공 | 충족 | 사용자 exit 0, Turbopack 컴파일·타입·페이지 생성 로그, 서버 manifest와 CSS, production HTTP 확인 |
| T7-03 회귀·보존 | 충족 | 최종 42파일·379테스트, 스타일 151파일·0위반, 타입 4workspace 통과. 코드·설정 175파일 해시 동일, 보호 파일 44개 보존 |
| T7-04 PR 반영·병합 조건 | 충족 | 빌드 증거와 전체 범위 초안 갱신, 학습 제외 및 사용자 변경 보존 검사. 실제 원격 반영·병합 상태는 [PR #11](https://github.com/shimdokite/chagok/pull/11)에서 확인 |

## 검증 — 5개 묶음

1. **기본 빌드:** `PATH="$PWD/.local-tools/node24/node_modules/.bin:$PATH" npm run build:web`. [Codex 권한 확장 실패](day-07/build-turbopack-node24-connected.log), [일반 터미널 성공](day-07/build-turbopack-terminal.log). Next.js 16.4.6 Turbopack 컴파일·타입 검사·정적 페이지 5/5 생성 완료. 이전 일차의 성공을 재사용하지 않았다. 컴파일 1,411ms는 단일 실행 로그 값이며 성능 개선율을 주장하지 않는다.
2. **산출물:** BUILD_ID `MZV8a70CRgZD4H3DwRCoH`, app-paths manifest의 서버 파일 존재, CSS 16,767바이트 확인([기록](day-07/turbopack-artifacts.json)). `/admin`, `/apply`, `/api/admin`, `/api/receipts`, `/api/trpc/[trpc]` 경로를 포함한다.
3. **production 응답:** Node24 `npm run start -w @chagok/web -- --port 3002`에서 `/`, `/admin`, `/apply` HTML과 CSS가 HTTP200, 미인증 `/api/admin?month=2026-11`이 HTTP401임을 확인했다([기록](day-07/turbopack-smoke.json)). 인증·DB 변경 없이 읽기 전용으로 검사했으며 실제 브라우저 상호작용 검사를 대신하지 않는다.
4. **회귀:** Node24, 로컬 DB 연결 허용 환경에서 `npm test -- --maxWorkers=2` 42파일·379테스트 통과, pretest 스타일 151파일·0위반([최종 로그](day-07/merge-tests-final.log)). 테스트 DB 변수만 전달하고 SUPABASE/RECEIPT 환경은 제외했다. `npm run typecheck` 4workspace 통과([로그](day-07/merge-typecheck.log)). 앞선 병합 준비 테스트 [로그](day-07/merge-tests.log)도 보존했다.
5. **문서·Git 보존:** 제품 코드·설정 175파일 해시가 착수 시점과 같다. 빌드가 재생성한 next-env는 착수 당시 파일로 복원했고 학습·handoff 포함 보호 파일 44개 해시 일치를 확인했다. staged와 main 대비 전체 diff에서 학습·next-env·handoff를 제외한다. 원본 로그의 줄 끝 공백은 증거로 보존하고 그 외 diff 공백·상대 링크·초안 형식을 검사한다.

## 원인 판단과 영향

설치된 Next 문서와 [6일차 비교](day-06/turbopack.md)에 따르면 기본 PostCSS 평가 프로세스는 소켓으로 통신한다. 이번 동일 소스 비교에서도 Codex 도구 실행만 포트 생성에서 실패했다. OS 내부 차단 지점까지 추적한 것은 아니며 Codex 제한 자체가 해결됐다고 주장하지 않는다. 일반 터미널을 기본 빌드 검증 경로로 사용한다. 실험적 workerThreads 강제나 Node 하향, webpack 기본 전환은 하지 않았다.

제품 코드·설정·화면 변경이 없어 새로운 브라우저 수동 확인은 해당 없음이다. 기본 빌드 미충족 항목은 해소했지만 실제 iOS/Android·Safari·Google 재로그인·사용자 직접 조작 미검증은 그대로다. 사용자는 기본 빌드 확인 후 PR 갱신·병합을 승인했고, 학습 기록은 계속 로컬에만 남긴다.
