# [13주차] Lean Startup 실험 운영

| 과제 조건 | 제출 증빙 |
| --- | --- |
| 사용자 시나리오 기반 코드 생성·평가 | [페르소나 시나리오 러너](../tests/e2e/personas.spec.js), [실행 결과](evidence/week13/scenario-results.json), [결과 수집 스크립트](../scripts/collect-persona-results.js) |
| LLM 페르소나 10명의 사용자 피드백 | [페르소나 10명](evidence/week13/personas.json), [피드백 10건](evidence/week13/persona-feedback.json), [생성 프롬프트](evidence/week13/persona-prompt.md) |
| Feature Flag 기반 A/B 테스트 2주 운영·핵심 지표 측정 | [등록 성공 추적](../src/pages/RegisterPage.jsx), [지표 집계·판정](../src/lib/experimentMetrics.js), [14일 시뮬레이션](../scripts/simulate-experiment.js), [이벤트 로그](evidence/week13/ab-events.json), [1주차 리포트](evidence/week13/ab-report-week1.md), [최종 리포트](evidence/week13/ab-report-final.md) |
| (선택) Issues/Projects/Actions 실험 백로그·지표 수집·주간 리포팅 자동화 | [실험 이슈 양식](../.github/ISSUE_TEMPLATE/experiment.yml), [실험 백로그](experiments/README.md), [주간 리포트 워크플로](../.github/workflows/experiment-report.yml) |
| (선택) Pivot / Persevere 결정 문서화 | [ADR-0002: Persevere, CTA B 채택](adr/0002-persevere-discovery-cta-b.md) |

> **데이터에 대한 정직한 안내**
> - 페르소나와 피드백은 LLM(Claude)이 만든 **가상 사용자**입니다. 실제 사람을 인터뷰한 결과가 아닙니다.
> - 페르소나가 겪은 화면 반응은 **실제 앱을 Playwright로 실행해 기록한 것**입니다(Supabase 응답만 모의). 피드백은 그 기록을 입력으로 작성했습니다.
> - 운영 트래픽과 중앙 이벤트 수집 서버가 없어, **2주 A/B 운영은 페르소나 가정값으로 만든 합성 트래픽 시뮬레이션**입니다. 할당·중복 제거·이벤트 형식은 앱 코드를 그대로 사용했습니다.

## 1. Build-Measure-Learn 한눈에 보기

```text
가설 ─► 페르소나 10명 ─► 시나리오 실행(실제 앱) ─► 페르소나 피드백 ─► 행동 가정값
                                                                     │
결정(ADR) ◄─ 사전 판정 규칙 ◄─ 주간 리포트(Actions) ◄─ 14일 A/B 시뮬레이션 ◄┘
   │
   └─► 다음 실험 백로그(Issues)
```

**가설(EXP-01):** 처음 방문한 여행자에게 지도 안내 CTA를 '이 장소에 첫 음악 남기기'(B)로 보여주면 '음악 남기기'(A)보다 **등록 전환율**이 10% 이상 오른다.

## 2. 사용자 시나리오 기반 코드 생성과 평가

### 2-1. 페르소나 10명

LLM에 서비스 설명·핵심 흐름·A/B 문구를 주고, 연령·여행 방식·기기·언어·개인정보 태도·접근성이 겹치지 않는 10명을 요청했습니다([프롬프트](evidence/week13/persona-prompt.md)).
각 페르소나에는 서로 다른 시나리오(정상 흐름, 위치 거부, 반경 밖, 중복 곡, 네트워크 끊김, 입력 실수, 빈 지도, 스크린리더)를 하나씩 배정했습니다.

| ID | 페르소나 | 배정 variant | 시나리오 |
| --- | --- | --- | --- |
| P01 | 김하늘, 24, 혼자 여행하는 대학생 | B | 반경 안 발자국 확인 → CTA → 등록 성공 |
| P02 | 박정우, 43, 가족여행 아빠 | A | 반경 안 발자국을 열어 듣기만 함 |
| P03 | 이수아, 21, 인디 음악 팬 | B | 같은 곡 중복 → 다른 곡으로 재등록 |
| P04 | 최민석, 36, 출장 직장인 | A | 위치 권한 거부 상태로 CTA 진입 |
| P05 | 정예린, 29, 사진작가 | B | 반경 밖(약 2.17km) 발자국 열기 |
| P06 | Tanaka Yuki, 32, 일본인 관광객 | A | 한국어 CTA 의미를 몰라 누르지 않음 |
| P07 | 한도윤, 64, 시니어 여행자 | B | 메시지 없이 제출 → 검증 안내 → 재입력 |
| P08 | 오세린, 27, 개인정보 민감 디자이너 | A | 발자국이 하나도 없는 빈 지도 |
| P09 | 강태호, 31, 동네 러너 | A | 네트워크 끊김 → 재시도 성공 |
| P10 | 윤지민, 26, 스크린리더 사용자 | B | 접근성 자동 점검 + 등록 |

### 2-2. 시나리오를 코드로: 페르소나 시나리오 러너

[`tests/e2e/personas.spec.js`](../tests/e2e/personas.spec.js)는 [personas.json](evidence/week13/personas.json)의 시나리오 정의를 읽어 페르소나마다 Playwright 테스트를 **자동 생성**합니다.
시나리오 필드(`variant`, `location`, `markers`, `openMarker`, `clickCta`, `registerAttempts`, `message`, `accessibilityAudit`)가 바뀌면 테스트 단계도 그대로 바뀝니다.

- 위치: 서울시청 좌표 주입 또는 권한 거부
- 서버: [모의 Supabase](../tests/e2e/support/mockSupabase.js)가 발자국 목록과 등록 응답(성공·`DUPLICATE_SONG`·연결 끊김)을 순서대로 반환. 13주차에 연결 끊김(`abort`)을 추가
- 실험: 앱이 시작되기 전에 방문자 ID를 넣어 원하는 variant 를 고정 (임의 방문자 노출이 섞이지 않도록 `addInitScript` 사용)
- 기록: 단계 성공/실패, 화면 안내 문구, 서버 호출 수, 실험 이벤트, 접근성 점검 결과를 페르소나별 JSON으로 저장

### 2-3. 평가 결과

| 지표 | 결과 |
| --- | --- |
| 시나리오 실행 | **10/10 통과** (앱이 정의된 대로 반응) |
| 목표 달성(등록 성공) | 5/10 (P01·P03·P07·P09·P10) |
| CTA 클릭 | 6/10 |
| 실험 이벤트 | 10명 모두 자신의 variant 로만 `exposure` 1회, 클릭·등록은 퍼널 순서대로 기록 |
| 접근성 자동 점검 실패 | 3건: 지도 발자국 마커 이름 없음, `select`·`textarea` 레이블 없음 |

시나리오 실행으로 드러난 실제 결함은 [실험 백로그](experiments/README.md)의 접근성 결함 표에 옮겼습니다.

## 3. 페르소나 10명의 피드백

각 페르소나 역할로, **자신의 시나리오 실행 기록만을 근거로** 만족도·소감·문제점·CTA 반응·재사용 의향을 작성했습니다([전체](evidence/week13/persona-feedback.json)).

| ID | 만족도 | 목표 달성 | 재사용 | 핵심 피드백 |
| --- | :---: | :---: | :---: | --- |
| P01 | 4 | O | yes | B 문구 덕에 바로 누름. 발자국 상세가 'TODO'라 누가 남겼는지 모름 |
| P02 | 2 | X | maybe | 듣는 게 먼저인데 곡 정보·재생이 없음 |
| P03 | 3 | O | yes | 근처에 이미 발자국이 있는데 '첫 음악'은 과장. 중복 안내에 기존 위치가 없음 |
| P04 | 1 | X | no | 위치 거부인데 CTA가 보이고 누르면 등록 버튼이 잠긴 막다른 길 |
| P05 | 2 | X | maybe | 반경 밖 안내에 남은 거리·방향이 없음 |
| P06 | 2 | X | maybe | 번역 앱이 '남기기'를 'leave(그만두다)'로 번역 |
| P07 | 3 | O | yes | 곡은 골랐는데 '곡을 선택하고…' 오류가 함께 나와 혼란 |
| P08 | 2 | X | no | 빈 지도라 서비스 가치를 모르겠고, 위치 공개 범위 설명이 없음 |
| P09 | 4 | O | yes | 네트워크 실패 후 입력이 유지돼 재시도 쉬움. 매일 쓰는 사람에게 '첫'은 안 맞음 |
| P10 | 2 | O | maybe | CTA 링크는 읽히지만 지도 마커·폼 레이블이 읽히지 않음 |

- 평균 만족도 **2.5 / 5**, 목표 달성 5/10, 재사용 의향 yes 4명
- variant 별: A 5명 평균 2.2·달성 1명, B 5명 평균 2.8·달성 4명 (배정 시나리오 차이가 커서 문구 효과로 해석하지 않음)
- **학습:** "여행지에 음악을 남긴다"는 가치 자체를 거부한 페르소나는 없었고, 실패 원인은 위치 권한·빈 지도·미구현 상세·접근성 같은 **실행 문제**였습니다. 한편 B 문구는 처음 온 여행자에게 강하지만 재방문자(P09)와 주변 발자국이 있는 경우(P03)에는 맞지 않습니다.

## 4. Feature Flag 기반 A/B 테스트 2주 운영

### 4-1. 실험 설정

| 항목 | 내용 |
| --- | --- |
| Flag | `VITE_EXPERIMENT_DISCOVERY_ENABLED` (OFF면 A 문구, 이벤트 기록 안 함) · `VITE_FLAG_DISCOVERY_GUIDE` |
| 할당 | 방문자 ID + 실험 ID 해시 버킷 0~49 → A, 50~99 → B ([experiments.js](../src/lib/experiments.js), 11주차) |
| 이벤트 | `exposure`(안내 노출, 방문자당 1회) → `cta_click` → **`register_success`(13주차 추가)** |
| 핵심 지표 | **등록 전환율** = 노출 방문자 중 등록 성공 방문자 / 노출 방문자 |
| 보조 지표 | CTR = 클릭 방문자 / 노출 방문자, 클릭→등록 비율 |
| 판정 규칙 | 14일 이상, variant 별 노출 200명 이상, 양측 z-검정 p < 0.05 + 상대 개선 10% 이상 → Persevere / 더 나은 쪽도 5% 미만 → Pivot ([`DECISION_RULES`](../src/lib/experimentMetrics.js)) |
| 기간 | 2026-11-26 ~ 2026-12-09 (14일) |

`register_success`는 [등록 화면](../src/pages/RegisterPage.jsx)에서 서버 등록이 **성공한 경우에만**, 실험 대상(variant 있음)일 때 같은 variant 로 기록합니다.
실패하거나 실험이 꺼져 있으면 기록하지 않습니다([단위 테스트](../src/pages/RegisterPage.test.jsx)).
집계는 방문자 단위이며, 노출 없이 들어온 클릭·등록은 분모와 분자에서 모두 제외합니다.

### 4-2. 14일 운영 시뮬레이션

[`scripts/simulate-experiment.js`](../scripts/simulate-experiment.js) (seed 13)는 하루 약 170명(주말 1.35배)의 방문자를 페르소나 비율(`trafficShare`)로 만들고,
각 방문자에게 **앱의 실제 할당 함수와 이벤트 추적 함수**를 적용합니다. 방문자마다 별도 저장소를 써서 브라우저 localStorage 를 흉내 내며, 20%는 1~3일 뒤 재방문합니다(노출 중복 제거 확인).
클릭·등록 확률은 피드백에서 각 페르소나가 밝힌 의향을 옮긴 가정값입니다(`personas.json`의 `behavior`).

### 4-3. 결과

**1주차 중간 리포트** (11-26 ~ 12-02, [리포트](evidence/week13/ab-report-week1.md))

| Variant | 노출 | 클릭 | 등록 | CTR | 등록 전환율 |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 655 | 156 | 73 | 23.8% | 11.2% |
| B | 670 | 207 | 111 | 30.9% | 16.6% |

p=0.0043로 이미 유의했지만 판정은 **계속 관찰**(운영 7일 < 14일)입니다. 중간에 결과를 보고 일찍 멈추는 것(peeking)을 규칙으로 막았습니다.

**최종 리포트** (11-26 ~ 12-09, 14일, [리포트](evidence/week13/ab-report-final.md) · [JSON](evidence/week13/ab-report-final.json))

| Variant | 노출 방문자 | CTA 클릭 | 등록 성공 | CTR | 등록 전환율 | 클릭→등록 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A | 1,314 | 304 | 140 | 23.1% | 10.7% | 46.1% |
| B | 1,344 | 413 | 214 | 30.7% | **15.9%** | 51.8% |

- 핵심 지표(등록 전환율) B−A: **+5.3%p, 상대 +49.5%, p=0.0001**
- 보조 지표(CTR) B−A: +7.6%p, 상대 +32.8%, p<0.0001
- **판정: Persevere · B 채택**

**페르소나(세그먼트)별 등록 전환율** — 개인 속성은 이벤트에 넣지 않고 시뮬레이션 요약에만 남겼습니다.

| 세그먼트 | A | B | 해석 |
| --- | ---: | ---: | --- |
| P01 배낭여행자 | 21.2% | 33.1% | B 효과가 가장 큼 |
| P03 음악 팬 | 17.3% | 31.3% | |
| P07 시니어 여행자 | 3.9% | 12.9% | |
| P09 동네 러너 | 23.9% | 19.9% | **B에서 낮음** — 반복 사용자에게 '첫'이 맞지 않음 |
| P10 스크린리더 | 8.7% | 7.4% | 문구보다 접근성 결함이 병목 |
| P04 위치 거부 / P06 외국인 / P08 빈 지도 | 0~4.4% | 0~2.9% | 문구로 해결되지 않는 문제 |

## 5. GitHub Issues / Projects / Actions 자동화 (선택)

| 구성 | 내용 |
| --- | --- |
| 실험 백로그 (Issues) | [실험 가설 이슈 양식](../.github/ISSUE_TEMPLATE/experiment.yml): 가설·Flag·지표·사전 판정 기준·ICE·근거를 필수 입력. 라벨 `experiment: backlog → running → done` |
| 실험 보드 (Projects) | Backlog → Running → Analyzing → Decided 열로 이슈를 옮겨 진행 상태 공유 ([백로그 표](experiments/README.md)에 EXP-01~07) |
| 지표 수집 (Actions) | [주간 리포트 워크플로](../.github/workflows/experiment-report.yml)가 지표 계산 단위 테스트를 먼저 통과시킨 뒤 이벤트 로그를 앱과 같은 코드로 집계 |
| 주간 리포팅 (Actions) | 매주 월요일 09:00(KST) 또는 수동 실행 → Job Summary 표, `experiment-report` 아티팩트(JSON·MD), `[실험 리포트]` 이슈 자동 생성 |
| 시나리오 평가 (CI) | 페르소나 시나리오 러너는 기존 CI의 Playwright `mocked-backend` 프로젝트에 포함되어 PR마다 실행 |
| 실행 증빙: 14일 전체 | [Actions 실행 #1](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48605873789) → [리포트 이슈 #42](https://github.com/HereHear-OSS/HereHear-OSS/issues/42) · 판정 **Persevere, B 채택** |
| 실행 증빙: 1주차 (~12-02) | [Actions 실행 #2](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48606051334) → [리포트 이슈 #43](https://github.com/HereHear-OSS/HereHear-OSS/issues/43) · 판정 **계속 관찰** (7일 < 14일, 사전 규칙으로 조기 결정 방지) |

수동 실행 시 `events`, `from`, `to` 입력으로 실제 브라우저에서 내보낸 로그나 특정 주간만 집계할 수 있습니다.

## 6. Pivot or Persevere 결정

**결정: Persevere** — 핵심 가치 가설("여행지에 음악을 남긴다")을 유지하고, 지도 안내 CTA는 B를 채택합니다. 상세 근거와 대안 비교는 [ADR-0002](adr/0002-persevere-discovery-cta-b.md)에 기록했습니다.

| 질문 | 답 |
| --- | --- |
| 사전 규칙을 충족했나? | 14일, 노출 각 1,300명 이상, p=0.0001, 상대 개선 49.5% → Persevere 조건 충족 |
| Pivot 신호가 있나? | 더 나은 variant 전환율 15.9%로 Pivot 기준(5%)보다 높음. 가치 자체를 거부한 페르소나 없음 |
| 무엇을 배웠나? | B는 처음 온 여행자에게 효과적이지만 재방문자·발자국이 있는 장소에서는 부정확 → **EXP-02 문맥형 문구** |
| 다음에 Pivot 을 검토할 조건 | 실제 트래픽에서 B 전환율 5% 미만, 또는 EXP-04(빈 지도) 후에도 첫 방문 CTR 개선 없음 |

다음 실험 우선순위(ICE): EXP-02 문맥형 CTA(64) → EXP-03 발자국 상세·재생(60) → EXP-05 위치 거부 대체 CTA(48) → EXP-04 빈 지도 콜드 스타트(45).

## 7. 검증 방법

```bash
npm run lint
npm test                                                   # 지표 계산 11개 + 등록 이벤트 3개 포함
npx playwright test tests/e2e/personas.spec.js             # 페르소나 시나리오 10개
node scripts/collect-persona-results.js                    # → docs/evidence/week13/scenario-results.json
node scripts/simulate-experiment.js --seed 13              # → docs/evidence/week13/ab-events.json (같은 seed 면 같은 결과)
node scripts/experiment-report.js docs/evidence/week13/ab-events.json --to 2026-12-02 --out docs/evidence/week13/ab-report-week1
node scripts/experiment-report.js docs/evidence/week13/ab-events.json --out docs/evidence/week13/ab-report-final
```

실제 브라우저 로그로 리포트를 만들려면 개발자 도구에서 `localStorage.getItem('herehear.experiment-events.v1')` 값을 JSON 파일로 저장한 뒤 같은 스크립트에 넘깁니다.

| 항목 | 로컬 확인 결과 |
| --- | --- |
| Lint | 통과 |
| 단위 테스트 | 175개 통과 (18개 파일) |
| E2E | 페르소나 10개 + 기존 발견·기능 시나리오 통과 |
| 시뮬레이션 재현성 | seed 13 에서 방문자 2,658명, 이벤트 3,782건 |

## 한계

- 사용자 피드백은 LLM이 생성한 가상 응답이므로 실제 사용자 조사를 대체하지 않습니다. 실제 사용자 5명 이상으로 같은 시나리오를 확인하는 것이 다음 단계입니다.
- A/B 수치는 가정값으로 만든 시뮬레이션이라 B의 실제 효과 크기를 주장하지 않습니다. 방법(할당·지표·판정·자동 리포팅)이 실제 데이터에 그대로 적용되도록 만드는 데 목적이 있습니다.
- 이벤트는 여전히 브라우저 localStorage 에만 저장됩니다. 실제 2주 운영에는 Supabase 이벤트 테이블 등 중앙 수집 저장소가 필요합니다.
