# 8일차 독립 리뷰와 보완

2026-11-30, 별도 에이전트가 현재 diff와 계획, 설치된 Query 구현을 읽고 메모리 전용 InfiniteQueryObserver로 재현했다. DB와 로컬 학습 파일을 변경하지 않았다.

| 우선순위 | 발견 | 조치와 근거 |
| --- | --- | --- |
| P2 | 진행 중 fetchNextPage를 공유하면 첫 페이지가 SUBMITTED로 남고 무효화 표시까지 해제됨 | fetchMore는 기본 취소 후 전체 재조회, 일반 재조회만 공유. `pagination-red.log`의 실패 후 `green-final.log` 25테스트 통과. 실제 InfiniteQueryObserver로 첫 페이지 APPROVED와 이전 페이지 요청 취소 확인 |
| P2 | finally의 정리 오류가 원본 저장을 중단함 | 정리 단계별 오류 수집, 후속 정리 지속, preserved 미확인은 null. 실제 로컬 DB 접근 EPERM에서 failure 원본 저장을 `failure-retention.log`로 확인. 정리 단계 자체의 강제 실패는 별도 주입하지 않음 |
| P2 | 관리자 요청 수가 선택한 성공 응답 2개만 집계되어 중복/실패를 놓침 | request/response/requestfailed 이벤트에서 모든 관측 요청 기록, 본문 바이트·HTTP 상태·실패/취소 구분. 개선된 동일 도구로 before/after 각 20회 재측정하여 각각 40요청 확인 |

일반 렌더에서 SessionController snapshot 참조는 안정적이며 focus callback의 무한 갱신 회귀는 발견하지 않았다. 계정/회사별 키, 캐시 폐기, mutation 완료 후 기본 invalidate 동작은 유지했다. 두 번의 predicate 순회는 fetchMore 재조회를 먼저 시작한 뒤 나머지 진행 중 조회를 공유하므로 새로 시작한 전체 재조회를 다시 취소하지 않는다.

추가 독립 재리뷰를 완료했다고 주장하지 않는다. 수정 결과는 회귀 테스트와 최종 42파일 385테스트, 타입 검사로 확인했다.
