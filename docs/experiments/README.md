# 실험 백로그 (Build-Measure-Learn)

HereHear 의 Lean Startup 실험을 관리합니다. 실험 하나는 GitHub 이슈 하나이며 [실험 가설 이슈 양식](../../.github/ISSUE_TEMPLATE/experiment.yml)으로 만듭니다.

## 운영 방식

| 단계 | GitHub 기능 | 내용 |
| --- | --- | --- |
| 백로그 | Issues + 라벨 `experiment: backlog` | 가설·지표·사전 판정 기준·ICE 점수를 양식으로 등록 |
| 보드 | Projects (Backlog → Running → Analyzing → Decided) | 이슈를 열 하나씩 옮기며 진행 상태 공유 |
| 측정 | Feature Flag + 이벤트 (`exposure` → `cta_click` → `register_success`) | [할당](../../src/lib/experiments.js), [추적](../../src/lib/experimentEvents.js), [집계·판정](../../src/lib/experimentMetrics.js) |
| 리포팅 | Actions [`experiment-report.yml`](../../.github/workflows/experiment-report.yml) | 매주 월요일 09:00(KST) 집계 → Job Summary, 아티팩트, `experiment-report` 이슈 자동 생성 |
| 결정 | ADR | Persevere / Pivot 결정과 근거를 [ADR](../adr/README.md)로 남김 |

## 판정 규칙 (모든 실험 공통, 사전 등록)

[`DECISION_RULES`](../../src/lib/experimentMetrics.js)에 코드로 고정했습니다.

- 핵심 지표: **등록 전환율** = 노출 방문자 중 등록에 성공한 방문자 비율
- 최소 **14일**, variant 별 노출 **200명** 이상이 되기 전에는 결과가 좋아 보여도 `계속 관찰`
- **Persevere**: 양측 두 비율 z-검정 p < 0.05, 상대 개선 10% 이상 → 이긴 variant 채택, 현재 방향 유지
- **Pivot**: 더 나은 variant 도 등록 전환율 5% 미만 → 문구가 아니라 가치 제안 자체를 바꿔야 한다는 신호

## 백로그

ICE = Impact × Confidence × Ease (각 1~5). 근거는 [페르소나 피드백](../evidence/week13/persona-feedback.json)과 [시나리오 실행 결과](../evidence/week13/scenario-results.json)입니다.

| ID | 가설 | 핵심 지표 | 근거 | ICE | 상태 |
| --- | --- | --- | --- | --- | --- |
| EXP-01 | 지도 안내 CTA를 '이 장소에 첫 음악 남기기'(B)로 바꾸면 등록 전환율이 오른다 | 등록 전환율 | P01·P07 | 4×3×5=60 | **완료 → B 채택** ([ADR-0002](../adr/0002-persevere-discovery-cta-b.md)) |
| EXP-02 | 주변에 발자국이 있으면 '이 장소에 음악 더하기', 재방문자는 '음악 남기기'로 문맥별 문구를 쓰면 B의 과장 문제 없이 전환율을 유지한다 | 등록 전환율 (세그먼트별) | P03·P09 | 4×4×4=64 | 다음 실험 |
| EXP-03 | 반경 안 발자국 시트에 곡·메시지·재생을 연결하면 발견→재생률과 재방문이 오른다 | 시트 열람 대비 재생률 | P01·P02 | 5×4×3=60 | 백로그 |
| EXP-04 | 빈 지도에 다른 지역 인기 발자국 미리보기와 공개 범위 안내를 보여주면 첫 방문 이탈이 줄어든다 | 빈 지도 방문자의 CTA 클릭률 | P08 | 5×3×3=45 | 백로그 · **Pivot 감시 지표** |
| EXP-05 | 위치 거부 사용자에게 CTA 대신 권한 안내를 보여주면 권한 허용률이 오른다 | 권한 허용 후 재방문률 | P04 | 3×4×4=48 | 백로그 |
| EXP-06 | 반경 밖 안내에 남은 거리를 표시하면 반경 밖 마커를 연 사용자의 이동·재방문이 늘어난다 | 반경 밖 열람 후 24시간 내 반경 안 열람 | P05 | 3×3×4=36 | 백로그 |
| EXP-07 | 브라우저 언어가 한국어가 아니면 영어 문구와 아이콘을 보여주면 외국인 CTR이 오른다 | 비한국어 방문자 CTR | P06 | 3×3×3=27 | 백로그 |

실험이 아닌 바로 고칠 결함(접근성)은 실험과 분리해 `accessibility` 라벨 이슈로 관리합니다.

| 결함 | 근거 |
| --- | --- |
| 지도 발자국 마커에 접근 가능한 이름이 없음 | P10 시나리오 자동 점검 실패 |
| 곡 선택(select)·메시지(textarea)에 레이블이 없음 (placeholder 만 존재) | P10 시나리오 자동 점검 실패 |
| 곡·메시지 입력 오류가 한 문장으로 묶여 원인이 모호함 | P07 시나리오 |
