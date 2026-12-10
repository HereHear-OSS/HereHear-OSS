# 12주차 TDD Red → Green → Refactor 실행 로그

각 단계 커밋 직전에 `npx vitest run <테스트 파일>`을 실행한 출력이다(ANSI 색상 제거). 커밋 해시는 [제출 문서](../week12-submission.md)의 사이클 표를 참고한다.

## 사이클 1: Haversine 거리 계산 (src/lib/geo.test.js)

**Red (실패 확인)**

```text
   × distanceMeters > 같은 좌표의 거리는 0m 3ms
   × distanceMeters > 적도에서 위도 1도는 약 111,195m 0ms
   × distanceMeters > 서울시청–부산역은 약 325km 0ms
   × distanceMeters > 날짜 변경선을 넘는 두 점은 짧은 쪽 거리로 계산한다 0ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
      Tests  4 failed | 2 passed (6)
```

**Green (최소 구현 후)**

```text
 ✓ src/lib/geo.test.js (6 tests) 1ms
      Tests  6 passed (6)
```

**Refactor (정리 후)**

```text
 ✓ src/lib/geo.test.js (6 tests) 1ms
      Tests  6 passed (6)
```

> Red의 "약 325km" 기대값은 잘못된 값이었다(실제 약 329.4km). Green 커밋에서 독립 평면 근사값과 0.5% 이내 비교로 고쳤다. Red에서 통과한 2개는 `Infinity` 비교로 우연히 통과한 것이며, 구현 후 의미 있는 검증이 된다.

## 사이클 2: 반경 2km 판정 (src/lib/geo.test.js)

**Red (실패 확인)**

```text
   × isWithinRadius > 현재 위치 없음이면 예외 없이 반경 밖으로 처리한다 3ms
   × isWithinRadius > 대상 좌표 없음이면 예외 없이 반경 밖으로 처리한다 0ms
   × isWithinRadius > 위도가 숫자가 아님이면 예외 없이 반경 밖으로 처리한다 1ms
   × isWithinRadius > 위도 범위 초과이면 예외 없이 반경 밖으로 처리한다 0ms
   × isWithinRadius > 경도 범위 초과이면 예외 없이 반경 밖으로 처리한다 0ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 5 ⎯⎯⎯⎯⎯⎯⎯
      Tests  5 failed | 11 passed (16)
```

**Green (최소 구현 후)**

```text
 ✓ src/lib/geo.test.js (16 tests) 2ms
      Tests  16 passed (16)
```

**Refactor (정리 후)**

```text
 ✓ src/lib/geo.test.js (21 tests) 2ms
      Tests  21 passed (21)
```

> Red에서 통과한 11개는 사이클 1 결과(거리 계산)와 NaN 좌표 등 이미 반경 밖으로 처리되던 경우다.

## 사이클 3: 오류 코드 변환 (src/lib/appError.test.js)

**Red (실패 확인)**

```text
   × toErrorCode > 서버가 던진 DUPLICATE_SONG 를 그대로 전달한다 3ms
   × toErrorCode > 서버가 던진 OUT_OF_RADIUS 를 그대로 전달한다 0ms
   × toErrorCode > 서버가 던진 INVALID_MESSAGE 를 그대로 전달한다 0ms
   × toErrorCode > 메시지 앞뒤 공백은 무시한다 0ms
   × toErrorCode > 메시지 길이 check 제약 위반(23514)은 INVALID_MESSAGE 0ms
   × toErrorCode > Chrome 네트워크 실패는 NETWORK 0ms
   × toErrorCode > Firefox 네트워크 실패는 NETWORK 0ms
   × toErrorCode > Safari 네트워크 실패는 NETWORK 0ms
   × toErrorCode > supabase-js 래핑 네트워크 실패는 NETWORK 0ms
   × toErrorCode > 이미 앱 오류 코드를 가진 오류는 그 코드를 유지한다 0ms
⎯⎯⎯⎯⎯⎯ Failed Tests 10 ⎯⎯⎯⎯⎯⎯⎯
      Tests  10 failed | 5 passed (15)
```

**Green (최소 구현 후)**

```text
 ✓ src/lib/appError.test.js (15 tests) 1ms
      Tests  15 passed (15)
```

**Refactor (정리 후)**

```text
 ✓ src/lib/appError.test.js (15 tests) 1ms
      Tests  15 passed (15)
```

> 통과한 5개는 UNKNOWN을 기대하는 케이스로, 항상 UNKNOWN을 반환하는 빈 함수에서 당연히 통과한다.

## 사이클 4: 등록 결과 처리 (src/pages/RegisterPage.test.jsx)

**Red (실패 확인)**

```text
   × RegisterPage 등록 결과 > 등록에 성공하면 정리된 메시지로 저장하고 지도 화면으로 이동한다 1047ms
   × RegisterPage 등록 결과 > 반경 안에 같은 곡이 있으면 중복 안내를 보여주고 화면에 머문다 19ms
   × RegisterPage 등록 결과 > 네트워크가 끊기면 네트워크 안내를 보여준다 9ms
   × RegisterPage 등록 결과 > 실패 후 다시 등록에 성공하면 이전 오류가 남지 않는다 1013ms
   × RegisterPage 등록 결과 > 등록 요청 중에는 버튼을 잠가 중복 제출을 막는다 1019ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 5 ⎯⎯⎯⎯⎯⎯⎯
      Tests  5 failed | 2 passed (7)
```

**Green (최소 구현 후)**

```text
 ✓ src/pages/RegisterPage.test.jsx (7 tests) 72ms
      Tests  7 passed (7)
```

**Refactor (정리 후)**

```text
 ✓ src/pages/RegisterPage.test.jsx (7 tests) 84ms
      Tests  7 passed (7)
```

> 통과한 2개(오래된 위치 차단, 기능 꺼짐 안내)는 기존 동작의 회귀 테스트다.

## 사이클 5: 재생 종료·오류 처리 (src/hooks/useAudioPlayer.test.js)

**Red (실패 확인)**

```text
   × useAudioPlayer > 곡이 끝나면 재생 상태를 해제한다 3ms
   × useAudioPlayer > 재생 도중 오디오 오류가 나면 AUDIO_FAILED 로 바꾼다 1ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
      Tests  2 failed | 6 passed (8)
```

**Green (최소 구현 후)**

```text
 ✓ src/hooks/useAudioPlayer.test.js (8 tests) 10ms
      Tests  8 passed (8)
```

**Refactor (정리 후)**

```text
 ✓ src/hooks/useAudioPlayer.test.js (8 tests) 10ms
      Tests  8 passed (8)
```

> 통과한 6개는 기존 동작(재생·반경 이탈 정지·언마운트 정지 등)이다. "이전 곡 이벤트 무시" 테스트는 Green 후 가드를 지우면 실패함을 확인했다.

## 레거시 특성화 테스트 (리팩토링 전/후)

**리팩토링 전 (소스 변경 없음, 테스트만 추가)**

```text
 ✓ src/hooks/useGeolocation.test.js (8 tests) 13ms
 ✓ src/hooks/useReleaseConfig.test.js (7 tests) 15ms
 ✓ src/hooks/useFootprints.test.js (5 tests) 221ms
      Tests  20 passed (20)
 useAudioPlayer.js |       0 |        0 |       0 |       0 | 1-58              
 useFootprints.js  |     100 |      100 |     100 |     100 |                   
 useGeolocation.js |     100 |      100 |     100 |     100 |
```

**리팩토링 후**

```text
 ✓ src/hooks/useGeolocation.test.js (8 tests) 11ms
 ✓ src/hooks/useReleaseConfig.test.js (7 tests) 13ms
 ✓ src/hooks/useFootprints.test.js (5 tests) 218ms
      Tests  20 passed (20)
```

> 리팩토링 첫 시도(`AbortSignal.timeout/any`)에서는 `useReleaseConfig` 특성화 테스트 7개 중 "3초 안에 응답이 없으면 요청을 중단하고 null 이다" 1개가 실패했다. 이 회귀를 보고 기존의 요청별 `AbortController` + `setTimeout` 방식을 유지했다.
