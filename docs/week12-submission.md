# [12주차] 단위 테스트 커버리지·TDD·E2E 테스트

| 과제 조건 | 제출 증빙 |
| --- | --- |
| 단위 테스트 80% 이상 커버리지 | [커버리지 설정](../vite.config.js), [변경 전](evidence/week12-coverage-before.json) → [변경 후](evidence/week12-coverage-after.json) 수치, [CI 커버리지 리포트 아티팩트](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48565793477/artifacts/16414847012) |
| CI 자동 실행 | [테스트 매트릭스 워크플로](../.github/workflows/reusable-test.yml), [PR #40](https://github.com/HereHear-OSS/HereHear-OSS/pull/40), [CI 실행 #48565793477](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48565793477) |
| TDD(Red-Green-Refactor)로 핵심 기능 5개 구현 | 아래 사이클 표의 커밋 15개, [PR #40 커밋 목록](https://github.com/HereHear-OSS/HereHear-OSS/pull/40/commits) |
| (선택) Playwright E2E 시나리오 1개 | [발견·등록 시나리오](../tests/e2e/discovery.spec.js), [Supabase 모의 응답](../tests/e2e/support/mockSupabase.js), [Playwright 설정](../playwright.config.js) |
| (선택) 실패 시 스크린샷 아티팩트 저장 | [실패 아티팩트 검증 워크플로](../.github/workflows/e2e-failure-artifact.yml), [실패 스크린샷 아티팩트](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48565793787/artifacts/16414991542) ([실행 기록](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48565793787)) |
| (선택) 레거시 코드 테스트 보강 후 리팩토링 안정성 검증 | [특성화 테스트 커밋](https://github.com/HereHear-OSS/HereHear-OSS/commit/602a83e), 아래 레거시 절 |

## 단위 테스트와 커버리지

테스트 도구는 기존 Vite와 같은 설정을 쓰는 **Vitest**(Jest 호환 API)입니다. 커버리지는 `@vitest/coverage-v8`로 측정합니다.
DOM이 필요한 컴포넌트와 훅은 jsdom과 Testing Library로 실행합니다.

측정 범위는 일부 파일만 고르지 않은 **`src/` 전체**(`*.js`, `*.jsx`)입니다. 진입점인 `main.jsx`와 테스트 파일만 제외해서, 테스트가 없는 파일도 0%로 집계됩니다.

| 지표 | 변경 전 (`014e6f6`) | 변경 후 | 기준 |
| --- | --- | --- | --- |
| Lines | 20.66% (149/721) | **99.22%** (772/778) | 80% |
| Statements | 20.66% | **99.22%** | 80% |
| Functions | 30.23% (13/43) | **98.57%** (69/70) | 80% |
| Branches | 67.03% (61/91) | **97.24%** (282/290) | 80% |

테스트는 161개(17개 파일)입니다. 외부 의존성은 다음처럼 처리했습니다.

| 대상 | 테스트에서의 처리 | 실제 코드로 남긴 부분 |
| --- | --- | --- |
| Supabase | `requireSupabase()`를 가짜 RPC 클라이언트로 교체 | RPC 이름·인자·응답 변환·오류 전달 |
| react-leaflet | 마커를 버튼으로 그리는 [테스트 대역](../src/test/leafletStub.jsx) | 마커 색·크기·선택 콜백 |
| 위치·오디오·fetch | `navigator.geolocation`, `Audio`, `fetch`를 테스트에서 주입 | 훅의 상태 전이, 시간 초과, 정리(cleanup) |

[지도 화면 통합 테스트](../src/pages/pages.test.jsx)는 서버 응답만 가짜로 바꿉니다. `useFootprints`, 반경 판정, `useAudioPlayer`는 실제 코드로 실행합니다.

### CI 자동 실행

PR과 `main` push마다 [CI](../.github/workflows/ci.yml)가 [테스트 매트릭스](../.github/workflows/reusable-test.yml)를 호출합니다. 매트릭스는 Ubuntu·Windows × Node 22·24, 모두 4개 조합입니다.

1. **커버리지 게이트:** 모든 조합에서 `npm run test:coverage`를 실행합니다. 4개 지표 중 하나라도 80% 미만이면 Vitest가 종료 코드 1을 반환해 PR 검사가 실패합니다. 기준을 99.9%로 올려 실행해 보고 실제로 실패(종료 코드 1)하는 것을 로컬에서 확인했습니다.
2. **요약과 리포트:** Ubuntu·Node 24 조합에서 Job Summary에 지표 표를 남기고, HTML 리포트를 `coverage-report` 아티팩트로 올립니다.
3. **E2E:** 같은 조합에서 Playwright E2E를 실행하고, 실패하면 `test-results/`를 아티팩트로 올립니다.

Node 25 이상에서는 Node 자체 `localStorage` 전역이 jsdom 구현을 가리는 문제가 있습니다. 그래서 테스트 워커에서만 `--no-experimental-webstorage` 플래그를 씁니다. 이 플래그는 Node 22에서도 동작하는 것을 확인했습니다.

## TDD 사이클: 핵심 기능 5개

각 기능은 **실패하는 테스트 커밋(`[RED]`) → 통과시키는 최소 구현 커밋(`[GREEN]`) → 동작은 그대로 둔 정리 커밋(`refactor`)** 순서로 남겼습니다.
Red 단계의 실패 출력은 [TDD 로그](evidence/week12-tdd-log.md)에 기록했습니다.

| # | 기능 (기존 TODO) | Red | Green | Refactor | Red 실패 수 |
| --- | --- | --- | --- | --- | --- |
| 1 | 두 좌표 사이 거리, Haversine (`geo.js` 6주차) | [`f26f3b1`](https://github.com/HereHear-OSS/HereHear-OSS/commit/f26f3b1) | [`a861566`](https://github.com/HereHear-OSS/HereHear-OSS/commit/a861566) | [`580a849`](https://github.com/HereHear-OSS/HereHear-OSS/commit/580a849) | 4/6 |
| 2 | 반경 2km 판정: 경계 포함, 잘못된 좌표는 반경 밖으로 처리 | [`3e3ecbe`](https://github.com/HereHear-OSS/HereHear-OSS/commit/3e3ecbe) | [`0eebd11`](https://github.com/HereHear-OSS/HereHear-OSS/commit/0eebd11) | [`7be417a`](https://github.com/HereHear-OSS/HereHear-OSS/commit/7be417a) | 5/16 |
| 3 | Supabase·네트워크 오류 → `ERROR_CODES` 변환 (13주차) | [`a1519f1`](https://github.com/HereHear-OSS/HereHear-OSS/commit/a1519f1) | [`8695b22`](https://github.com/HereHear-OSS/HereHear-OSS/commit/8695b22) | [`9f2e631`](https://github.com/HereHear-OSS/HereHear-OSS/commit/9f2e631) | 10/15 |
| 4 | 등록 결과 처리: 성공하면 지도로 이동, 실패하면 원인 안내 (7·8주차) | [`8846285`](https://github.com/HereHear-OSS/HereHear-OSS/commit/8846285) | [`7cdb7b7`](https://github.com/HereHear-OSS/HereHear-OSS/commit/7cdb7b7) | [`ba391c1`](https://github.com/HereHear-OSS/HereHear-OSS/commit/ba391c1) | 5/7 |
| 5 | 재생 종료·재생 중 오류 처리 (`useAudioPlayer` 10주차) | [`f7dc8e8`](https://github.com/HereHear-OSS/HereHear-OSS/commit/f7dc8e8) | [`7764081`](https://github.com/HereHear-OSS/HereHear-OSS/commit/7764081) | [`d85e5f4`](https://github.com/HereHear-OSS/HereHear-OSS/commit/d85e5f4) | 2/8 |

**1. 거리 계산.** 같은 좌표 0m, 적도 위도 1° ≈ 111,195m, 고위도에서 경도 거리 감소, 대칭성, 날짜 변경선 통과를 검증합니다.
- 처음 Red 테스트에는 서울–부산 거리를 325km로 잘못 적었습니다. 직접 계산하면 약 329.4km입니다.
- 구현 결과를 그대로 베끼지 않으려고, 독립적인 평면 근사값과 0.5% 이내로 맞는지 비교하는 테스트로 고쳤습니다. 이 수정은 Green 커밋에 함께 기록했습니다.
- Refactor 단계에서는 지구 반지름 상수와 라디안 변환 함수를 분리했습니다.

**2. 반경 판정.** 1,999m는 포함, 2,001m는 제외, 정확한 경계 거리는 포함합니다. 위치가 없거나, 숫자가 아니거나, 범위를 벗어난 좌표는 예외 없이 `false`(반경 밖)로 처리합니다.
- Red 단계에서 문자열 좌표 케이스가 우연히 통과했습니다(두 점이 원래 9km 떨어져 있었음). 같은 지점으로 바꿔 실제 검증이 되도록 보강했습니다.
- Refactor 단계에서 `isValidCoordinate`를 분리해 export했습니다.

**3. 오류 변환.** SQL 함수가 던지는 `DUPLICATE_SONG`·`OUT_OF_RADIUS`·`INVALID_MESSAGE`, check 제약 위반(`23514`), 브라우저별 네트워크 실패 메시지를 각각의 화면 코드로 바꿉니다. 모르는 서버 메시지는 내부 정보가 드러나지 않도록 `UNKNOWN`으로 숨깁니다.

**4. 등록 결과.** 위치 훅과 서비스를 모의 객체로 바꾼 컴포넌트 테스트로 다음을 정의했습니다.
- 성공하면 앞뒤 공백을 정리한 메시지로 저장하고 지도로 이동합니다.
- 중복이나 네트워크 실패면 원인별 안내를 보여 주고 등록 화면에 머뭅니다.
- 등록 요청 중에는 버튼을 잠가 중복 제출을 막습니다.

Red 단계에서 통과한 2개(오래된 위치 차단, 기능 꺼짐 안내)는 기존 동작을 지키는 회귀 테스트입니다. Refactor 단계에서는 두 페이지에 중복돼 있던 "준비 중" 화면을 `FeatureUnavailable`로 묶었습니다.

**5. 재생 종료.** 곡이 끝나거나 재생 중 오디오 오류가 나면 재생 상태를 해제합니다. 이미 다른 곡으로 바뀐 이전 오디오의 이벤트는 무시합니다.
- 이 가드를 일부러 지웠을 때 해당 테스트가 실패하는 것을 확인했습니다(변이 확인).
- Refactor 단계에서 두 이벤트 처리 로직을 하나의 함수로 합쳤습니다.

## (선택) Playwright E2E 시나리오와 실패 시 스크린샷

기존 E2E는 Supabase 없이 돌기 때문에 핵심 흐름을 확인할 수 없었습니다. 그래서 Playwright 프로젝트를 두 개로 나눴습니다.

| 프로젝트 | 개발 서버 | 대상 |
| --- | --- | --- |
| `offline` | Supabase 설정 없음 (5173) | 기존 내비게이션·Feature Flag·Canary 테스트 |
| `mocked-backend` | Supabase 주소 = 같은 출처 `/__supabase` (5174) | 12주차 발견·등록 시나리오 |

`mocked-backend`는 브라우저에서 나가는 Supabase Auth(`/auth/v1/signup`)와 RPC 요청을 `page.route`로 받아 정해 둔 응답을 돌려줍니다. 실제 Supabase 프로젝트에는 요청하지 않고 키도 필요 없습니다. 지도 타일 요청은 외부 네트워크 상태에 흔들리지 않도록 차단합니다.

[시나리오](../tests/e2e/discovery.spec.js): 서울시청 위치의 여행자가 반경 안 발자국만 열어 보고, 같은 곡 중복 등록 안내를 본 뒤 다른 곡을 등록합니다.

1. 지도에 약 1.0km 거리의 발자국은 활성(분홍), 약 2.5km 거리의 발자국은 비활성(회색)으로 표시됩니다. 실제 Leaflet SVG 마커로 확인합니다.
2. 반경 밖 마커를 누르면 접근 제한 안내만 나오고 재생 버튼은 없습니다.
3. 반경 안 마커를 누르면 재생 시트가 열립니다.
4. 같은 곡을 등록하면 서버의 `DUPLICATE_SONG` 응답에 따라 "이미 등록된 노래입니다"가 보이고 `/register`에 머뭅니다. 서버로 보낸 요청 본문(곡 ID, 공백을 정리한 메시지, 현재 좌표)도 검증합니다.
5. 다른 곡으로 등록에 성공하면 지도(`/`)로 돌아옵니다.

이 시나리오는 사이클 1·2·3·4의 결과를 브라우저에서 함께 확인합니다. 거리 계산이 항상 `Infinity`를 반환하던 이전 코드에서는 1번 단계의 활성 마커가 0개라 실패합니다.

**실패 시 스크린샷.** [Playwright 설정](../playwright.config.js)에서 `screenshot: 'only-on-failure'`, `trace: 'retain-on-failure'`를 켰습니다. 실패한 테스트는 `test-results/**/test-failed-1.png`와 `trace.zip`을 남깁니다.
- CI 테스트 매트릭스는 E2E가 실패하면 `test-results/`를 `playwright-failure-<attempt>` 아티팩트로 올립니다.
- 실제로 실패할 때 아티팩트가 남는지는 [전용 워크플로](../.github/workflows/e2e-failure-artifact.yml)로 검증합니다. `E2E_FAILURE_DEMO=1`일 때만 도는 [의도적 실패 시나리오](../tests/e2e/screenshot.demo.spec.js)를 실행합니다.
- 이 워크플로는 테스트가 실패했고 PNG가 생성된 경우에만 성공합니다. 시나리오가 통과해 버리면 오히려 실패 처리합니다.

개발 중 이 시나리오의 첫 실행이 실제로 실패했고, 저장된 스크린샷을 보고 원인을 찾았습니다. 3.7km 떨어진 마커가 줌 14의 모바일 화면 바깥에 그려져 클릭되지 않은 것이었습니다. 그래서 반경 밖 마커를 화면 안에 들어오는 2.5km 지점으로 옮겼습니다.

## (선택) 레거시 코드 테스트 보강 후 리팩토링 안정성 검증

테스트가 없던 훅 3개를 골라 다음 순서로 진행했습니다.

1. **특성화 테스트 먼저.** 소스를 한 줄도 바꾸지 않은 상태에서 현재 동작을 고정하는 테스트 20개를 작성해 통과시키고, 테스트 파일만 커밋했습니다([`602a83e`](https://github.com/HereHear-OSS/HereHear-OSS/commit/602a83e)).
2. **리팩토링.** 같은 테스트를 수정 없이 다시 통과시키는 것을 기준으로 리팩토링했습니다.

| 대상 | 고정한 동작 | 리팩토링 |
| --- | --- | --- |
| `useGeolocation` | 구독 옵션, 좌표 변환, 권한 거부와 측정 실패 구분, 측정 실패 시 마지막 위치 유지, 오류 해제, 언마운트 시 구독 해제, 위치 API 미지원 | 순수 함수 `toAppPosition`·`toLocationErrorCode`·`GEOLOCATION_OPTIONS`를 `lib/location.js`로 분리하고 상태를 하나로 합침 ([`e4c6dc6`](https://github.com/HereHear-OSS/HereHear-OSS/commit/e4c6dc6)) |
| `useReleaseConfig` | 캐시 없이 읽기, 잘못된 설정·HTTP·네트워크 실패 시 null, 5초 폴링과 롤백 반영, 3초 시간 초과, 언마운트 시 요청 취소 | 한 번 읽기 `loadReleaseConfig`와 폴링을 분리하고 시간 상수에 이름을 붙임 ([`ad4e06c`](https://github.com/HereHear-OSS/HereHear-OSS/commit/ad4e06c)) |
| `useFootprints` | Supabase 미설정 시 호출 안 함, 2km 활성화, 위치 없음, 이동에 따른 진입·이탈 갱신(9주차 TODO 확인), 오류 후 다시 불러오기 | 동작 고정만 함 (사이클 2의 반경 판정이 실제로 적용되는지 확인) |

**안전망이 잡은 회귀.** `useReleaseConfig`의 첫 리팩토링 시도는 `AbortSignal.timeout/any`를 썼는데, 특성화 테스트 중 "3초 시간 초과"가 실패했습니다.
- 이 API는 기존의 `setTimeout` 기반 타이머와 다르게 동작합니다.
- `AbortSignal.any`가 없는 브라우저에서는 시간 제한 자체가 사라집니다.

그래서 요청마다 `AbortController`와 `setTimeout`을 쓰던 원래 방식을 유지하고 구조만 분리했습니다. 이 과정은 커밋 메시지에도 남겼습니다.
리팩토링 전후로 특성화 테스트 20개가 모두 통과했고 세 훅의 라인 커버리지는 100%입니다. 브라우저 E2E(`features.spec.js`의 Canary 런타임 변경·롤백)도 리팩토링 후 통과했습니다.

## 검증 결과와 제출 범위

| 검증 항목 | 결과 | 증빙 |
| --- | --- | --- |
| 단위 테스트 + 커버리지 게이트 (로컬) | 161개 통과, Lines 99.22%, 기준 80% 통과 | [변경 후 수치](evidence/week12-coverage-after.json) |
| CI 테스트 매트릭스 | Ubuntu·Windows × Node 22·24 모두 성공. Ubuntu·Node 24 로그 기준 161개 통과, Lines 99.22%, E2E 5개 통과(기능 끄기 모드 1개 통과) | [CI 실행 #48565793477](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48565793477) |
| E2E (로컬, Chromium) | 기본 모드 5개 통과·5개 skip, 기능 끄기 모드 1개 통과 | [시나리오](../tests/e2e/discovery.spec.js) |
| 실패 시 스크린샷 | 의도적 실패 시나리오 실패 → `test-failed-1.png`, `trace.zip`이 아티팩트에 포함됨(내려받아 확인) | [실패 스크린샷 아티팩트](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48565793787/artifacts/16414991542) ([실행 기록](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48565793787)) |
| 린트 | `npm run lint` 오류 없음 | — |

제출 범위와 한계는 다음과 같습니다.
- 커버리지 수치는 `src/` 앱 코드 기준입니다. `api/health.js`와 `scripts/lib`는 기존 `node:test` 테스트로 따로 검증하며 이 수치에 들어가지 않습니다.
- 단위 테스트와 E2E는 Supabase를 가짜 응답으로 대체합니다. 그래서 SQL 함수(현재 `NOT_IMPLEMENTED`)의 반경·중복 검사를 검증하지 않고, 서버가 문서화된 오류 코드를 던진다고 가정합니다. 실제 DB 통합 검증은 14주차 [핵심 흐름 E2E](../tests/e2e/flow.spec.js)의 범위입니다.
- 지도 마커 재생 버튼은 아직 서버 상세 조회(10주차 TODO)와 연결되지 않았습니다. 이번 주 범위는 재생 훅의 상태 처리입니다.
- 이미 `*.unit.test.js`가 같은 내용을 검증하던 `location.test.js`·`validators.test.js`의 `test.todo` 자리표시를 제거했습니다.
- fork에서 올린 PR이라 Vercel Preview는 Vercel 팀 구성원의 승인이 있어야 배포됩니다. PR의 Vercel 검사 실패는 이 승인 대기 때문이며 테스트 결과와는 관계없습니다.

## 로컬 재현

```bash
npm ci
npm run test:coverage            # 단위 테스트 + 80% 게이트
npx playwright install chromium
npm run test:e2e                 # offline + mocked-backend 프로젝트
E2E_FAILURE_DEMO=1 npx playwright test tests/e2e/screenshot.demo.spec.js  # 의도적 실패 → test-results/**/test-failed-1.png
```
