# [11주차] Feature Flag 및 A/B 테스트

| 과제 조건 | 제출 증빙 |
| --- | --- |
| 최소 3개 Feature Flag 도입 | [플래그 판정 코드](../src/lib/featureFlags.js), [앱 연결](../src/components/common/FeatureProvider.jsx), 아래 기능별 적용 표 |
| 환경 변수·대상 사용자 기준 토글 | [환경 변수 예시](../.env.example), [사용자 타기팅 검증](../src/lib/features.unit.test.js) |
| A/B 2개 variant 및 할당 일관성 | [할당 코드](../src/lib/experiments.js), [실제 화면](../src/components/common/DiscoveryGuide.jsx), [브라우저 검증](../tests/e2e/features.spec.js) |
| 이벤트 추적·실험 로그 | [추적 코드](../src/lib/experimentEvents.js), [검증 로그](evidence/week11-experiment-log.json), [재현 스크립트](../scripts/verify-experiment.js) |
| Canary 1% → 10% → 50% → 100% 및 자동 롤백 | [런타임 설정](../public/release-config.json), [제어 코드](../scripts/lib/canary-controller.js), [HTTP 검증 로그](evidence/week11-canary-log.json), [검증 워크플로](../.github/workflows/canary-verify.yml) |

## 기능 플래그 구현

기능별 전역 스위치와 대상 사용자 목록을 함께 평가합니다. 스위치가 OFF이면 대상 목록에 포함되어도 비활성화합니다.
ON이고 목록이 비어 있으면 전체 사용자, 목록이 있으면 해당 ID에만 기능을 노출합니다.
누락된 스위치는 기존 동작을 유지하도록 ON이며, 잘못된 값은 OFF로 처리합니다.

| 플래그 | 환경 변수 | 앱에서 제어하는 기능 |
| --- | --- | --- |
| `musicRegistration` | `VITE_FLAG_MUSIC_REGISTRATION` | 등록 내비게이션·지도 CTA·등록 페이지·등록 요청 |
| `savedFootprints` | `VITE_FLAG_SAVED_FOOTPRINTS` | 저장 내비게이션·저장 목록 페이지 |
| `discoveryGuide` | `VITE_FLAG_DISCOVERY_GUIDE` | 지도 위 음악 등록 안내와 A/B CTA 노출 |

[하단 내비게이션](../src/components/common/BottomNav.jsx)에서 진입 링크를 숨기는 것 외에도,
[/register](../src/pages/RegisterPage.jsx)와 [/saved](../src/pages/SavedPage.jsx) 직접 접근 시 비활성화 안내를 표시합니다.
등록 요청 핸들러도 플래그를 재확인합니다. 기존 저장 목록과 음악 상세 등의 미완성 기능을 새로 완성한 것은 아닙니다.

대상 ID는 Supabase 세션이 있으면 `user.id`, 없으면 브라우저에 저장한 방문자 ID입니다.
클라이언트 플래그는 화면과 사용자 경험을 제어하며 서버 권한 검증을 대체하지 않습니다.
공개 번들에 포함되는 환경 변수에는 비밀 정보나 이메일·이름을 넣지 않습니다.

## 환경 변수와 롤아웃 설정

다음은 음악 등록을 지정된 두 사용자에게만 공개하는 예시입니다. 나머지 플래그도 같은 방식입니다.

```dotenv
VITE_FLAG_MUSIC_REGISTRATION=true
VITE_FLAG_MUSIC_REGISTRATION_USERS=example-user-1,example-user-2
VITE_FLAG_SAVED_FOOTPRINTS=true
VITE_FLAG_SAVED_FOOTPRINTS_USERS=
VITE_FLAG_DISCOVERY_GUIDE=true
VITE_FLAG_DISCOVERY_GUIDE_USERS=
VITE_EXPERIMENT_DISCOVERY_ENABLED=true
```

`example-user-*`는 설명용 ID이며 실제 적용 시 테스트 사용자의 ID로 바꿉니다.
Supabase 세션이 없는 브라우저의 ID는 개발자 도구에서 `localStorage.getItem('herehear.visitor.v1')`로 확인할 수 있습니다.

1. **비공개**: 해당 `VITE_FLAG_*`를 `false`로 설정합니다.
2. **내부 사용자 검증**: `true`와 `VITE_FLAG_*_USERS` 목록으로 테스트 사용자에게만 공개합니다.
3. **대상 확대**: 검증한 사용자 ID를 목록에 추가합니다.
4. **전체 공개**: `true`를 유지하고 사용자 목록을 비웁니다.
5. **문제 발생 시 중단**: `false`로 변경해 재배포합니다.

Vite 환경 변수는 **빌드 시점**에 반영됩니다. 로컬 `.env` 변경 후 개발 서버를 재시작하고,
Vercel에서는 Preview/Production 각각의 환경 변수를 설정한 후 새로 배포해야 합니다.
환경 변수 자체를 즉시 원격 변경하는 서비스는 아닙니다. 추가로 지도 안내에는 아래 런타임 Canary 설정을 적용했습니다.
기본 설정은 세 기능 전체 공개, A/B 활성화, 지도 안내 Canary 100%입니다.

## Canary 롤아웃과 헬스체크 기반 자동 롤백

지도 안내(`discoveryGuide`)에 고정 방문자 버킷을 적용하고 1% → 10% → 50% → 100%로 노출 대상을 확대합니다.
앞 단계의 사용자는 다음 단계에도 포함되며, 환경 변수 OFF와 대상 사용자 제한은 Canary보다 우선합니다.
[런타임 설정](../public/release-config.json)의 `percentage`를 앱이 5초마다 확인하고, 잘못된 설정·HTTP 오류·3초 타임아웃이면 안내를 숨깁니다.
등록·저장 기능이나 A/B 할당은 별도로 유지합니다. 캐시와 SPA rewrite가 JSON 설정 응답을 가리지 않도록 Vercel/Nginx도 설정했습니다.

[자동 제어 코드](../scripts/lib/canary-controller.js)는 명시적인 0% 기준 설정에서 시작해 각 단계에 설정을 적용하고 HTTP 헬스체크를 2회 수행합니다.
정상일 때만 다음 비율로 진행하며, 실패하거나 요청이 예외를 반환하면 최초 0% 설정을 복원한 후 복구 헬스체크를 다시 수행합니다.
설정 복원 또는 복구 검사에 실패하면 `rollback_failed`로 기록해 성공과 구분합니다.

| 검증 시나리오 | 결과 |
| --- | --- |
| 정상 응답 | 1% → 10% → 50% → 100% 전 단계 완료 |
| 50% 단계 HTTP 503 주입 | 1%·10% 통과 → 50% 실패 → 자동 0% 복원 → HTTP 200 복구 확인 |
| 시작부터 비정상 | 변경 전 중단, 배포 설정 쓰기 없음 |
| 요청 타임아웃 / 설정 복원 실패 / 복구 검사 실패 | 자동 복구 시도와 실패 상태 구분 테스트 통과 |
| 브라우저 런타임 전환 | 새로고침 없이 100% → 0% 안내 숨김 → 100% 안내 복원 확인 |

1만 합성 방문자 기준 노출 수는 1% 108명, 10% 1,023명, 50% 5,042명, 100% 10,000명이었습니다.
비율은 해시 버킷 기준이며 표본 수가 각 목표 비율과 정확히 일치할 필요는 없습니다.
[전체 HTTP 검증 로그](evidence/week11-canary-log.json) · [재현 스크립트](../scripts/verify-canary.js) · [상세 절차](canary-rollout.md)

검증은 **CI/로컬의 격리 HTTP 환경과 합성 사용자** 대상으로 수행합니다. 실제 앱의 헬스체크 핸들러를 사용하고,
50%부터 503을 반환하는 장애는 검증 서버에만 주입합니다. 실제 Vercel 운영 트래픽 분할·장애 주입·이전 배포 승격을 수행한 것은 아닙니다.
이번 자동 롤백은 기능 설정을 0%로 복원하는 방식입니다. 운영의 Vercel 정적 설정 변경에는 새 배포가 필요하고,
상시 자동 제어에는 별도 쓰기 가능한 설정 저장소와 제어 실행기가 필요합니다.
생존 검사 2회를 사용한 빠른 시나리오 검증이며, 실사용 오류율·성능 기준의 장시간 관찰까지 구현한 것은 아닙니다.

## A/B 실험과 사용자 할당

지도 안내의 등록 버튼 문구를 `discovery-cta-v1` 실험으로 구성했습니다.

| Variant | 문구 | 동작 |
| --- | --- | --- |
| A | 음악 남기기 | `/register`로 이동 |
| B | 이 장소에 첫 음악 남기기 | `/register`로 이동 |

실험 ID와 방문자 ID를 해시해 0~99 버킷을 계산합니다. 0~49는 A, 50~99는 B입니다.
방문자 ID는 최초 생성 후 localStorage에 보관하므로 같은 브라우저에서는 페이지 이동·새로고침 후에도 할당이 같습니다.
Supabase 로그인 전후에도 실험 기준 ID는 바꾸지 않습니다. 기능 타기팅용 ID와 실험 할당 ID의 용도가 다릅니다.
브라우저 데이터 삭제·다른 기기·시크릿 창에서는 새로 할당되며, 저장소 사용이 차단되면 현재 페이지 세션에서만 ID를 유지합니다.

`VITE_EXPERIMENT_DISCOVERY_ENABLED=false`이면 A의 기본 문구를 사용하고 실험 이벤트는 기록하지 않습니다.
안내 또는 음악 등록 플래그가 OFF이면 CTA를 숨기고 노출 이벤트도 기록하지 않습니다.

## 이벤트 추적과 실험 로그

`exposure`는 CTA가 렌더링된 뒤 기록하고, `cta_click`은 CTA를 클릭했을 때 기록합니다.
노출은 보관 중인 로그에서 실험·방문자별 중복을 제거해 React StrictMode나 지도 재방문으로 중복 집계되지 않게 합니다.
클릭은 매번 기록하며, 이벤트에 실험 ID·variant·가명 방문자 ID·이벤트 종류·시각을 포함합니다.
GPS 위치, 음악 메시지, 실제 이름, Supabase 키는 기록하지 않습니다.

이벤트는 `herehear.experiment-events.v1` 키로 브라우저 localStorage에 최근 200건까지 보관합니다.
오래된 노출이 로그에서 제거되면 재방문 시 다시 기록될 수 있습니다. 로그 손상·저장소 차단 시에도 앱 이동은 계속 동작합니다.
중앙 서버 전송이나 전체 사용자 통계 집계는 포함하지 않은 로컬 추적 구현입니다.

개발자 도구에서 다음 명령으로 해당 브라우저의 로그를 확인할 수 있습니다.

```js
JSON.parse(localStorage.getItem('herehear.experiment-events.v1') || '[]')
```

[제출 로그](evidence/week11-experiment-log.json)는 실제 사용자 행동이 아닌 **합성 사용자 검증 결과**입니다.
1,000명의 고정 ID에서 A 488명, B 512명으로 할당되었고 반복 판정이 일치했습니다.
각 variant의 노출·클릭 이벤트, 노출 중복 제거, 포함/제외 사용자별 세 플래그 판정을 기록했습니다.
이 수치로 실제 클릭률이나 A/B 승자를 주장하지 않습니다.

## 검증 결과

| 항목 | 로컬 확인 결과 |
| --- | --- |
| Lint / Build | 통과 |
| 단위 테스트 | 38개 통과, 기존 TODO 10개 · 플래그/실험 12개와 Canary 2개 포함 |
| Canary 제어기 테스트 | 5개 통과 · 시작 중단, 타임아웃, 복원/복구 실패 구분 |
| 기능 E2E | 3개 통과: A/B 두 variant, 런타임 100→0→100 전환, 1% 타기팅·잘못된 설정 차단 |
| 기능 OFF E2E | 1개 통과: 세 플래그 OFF의 링크 숨김·직접 접근 차단 |
| 합성 실험 로그 | 1,000개 고정 ID의 반복 할당 일치, A 488 / B 512, 타기팅·노출 중복 제거 통과 |

기능 E2E 기본 환경에서는 OFF 전용 테스트 1개를 건너뜁니다.
OFF 환경에서는 기본 A/B·Canary 전용 테스트 3개를 건너뛰고 OFF 전용 검사를 실행합니다.
skip/TODO는 성공 개수에 포함하지 않았습니다. 실제 운영 사용자 실험이나 통계적 유의성 검증은 수행하지 않았습니다.

## 검증 방법

```bash
npm run lint
npm test
npm run build
node scripts/verify-experiment.js
node --test tests/canary-controller.test.js
node scripts/verify-canary.js
npm run test:e2e -- tests/e2e/features.spec.js --reporter=list
```

전체 기능 OFF의 실제 브라우저 검증은 다음과 같이 실행합니다.

```powershell
$env:VITE_FLAG_MUSIC_REGISTRATION = 'false'
$env:VITE_FLAG_SAVED_FOOTPRINTS = 'false'
$env:VITE_FLAG_DISCOVERY_GUIDE = 'false'
npm run test:e2e -- tests/e2e/features.spec.js --reporter=list
Remove-Item Env:VITE_FLAG_MUSIC_REGISTRATION
Remove-Item Env:VITE_FLAG_SAVED_FOOTPRINTS
Remove-Item Env:VITE_FLAG_DISCOVERY_GUIDE
```

[CI](../.github/workflows/reusable-test.yml)는 기존 테스트 Matrix에서 플래그·할당 단위 테스트를 실행하고,
Ubuntu/Node 24에서 기본 경험과 세 기능 OFF 브라우저 검사를 각각 실행하도록 구성했습니다.
단위 테스트는 기본값·대상 사용자·OFF 우선순위·할당 일관성·로그 한도·손상된 저장소를 검증합니다.
브라우저 검사는 A/B 문구·새로고침·노출/클릭 이벤트 및 OFF 상태의 링크·직접 접근 차단을 확인합니다.

GitHub 제출 시 이 문서 상단의 플래그 코드·실험 로그·환경 변수 설정 링크를 사용합니다.
