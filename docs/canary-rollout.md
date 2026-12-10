# Canary 기능 롤아웃 및 자동 롤백 검증

## 구현 범위

지도 안내 기능의 사용자 코호트를 1% → 10% → 50% → 100%로 확대하고, 헬스체크 실패 시 기준 설정 0%로 자동 복원합니다.
이는 **기능 플래그 Canary**이며 서로 다른 서버 버전으로 HTTP 트래픽을 분산하는 인프라 Canary는 아닙니다.
운영 사용자에게 장애를 발생시키지 않고 로컬/CI 격리 환경에서 성공과 실패 시나리오를 검증합니다.

| 구성 | 파일 |
| --- | --- |
| 앱이 읽는 설정 | [public/release-config.json](../public/release-config.json) |
| 고정 코호트 판정 | [src/lib/canary.js](../src/lib/canary.js) |
| 런타임 갱신 | [src/hooks/useReleaseConfig.js](../src/hooks/useReleaseConfig.js) |
| 단계별 제어·자동 복원 | [scripts/lib/canary-controller.js](../scripts/lib/canary-controller.js) |
| 실제 HTTP 시나리오 | [scripts/verify-canary.js](../scripts/verify-canary.js) |
| CI 실행·증빙 업로드 | [.github/workflows/canary-verify.yml](../.github/workflows/canary-verify.yml) |
| 제출 증빙 | [evidence/week11-canary-log.json](evidence/week11-canary-log.json) |

## 코호트와 우선순위

```json
{
  "schemaVersion": 1,
  "releaseId": "discovery-guide-v1",
  "feature": "discoveryGuide",
  "percentage": 100
}
```

실제 노출 조건은 환경 변수 ON + 대상 사용자 허용 + Canary 버킷 통과입니다.
버킷은 브라우저 방문자 ID와 `canary:releaseId`를 해시한 0~99 값입니다. 같은 releaseId 안에서는
새로고침과 비율 확대 후에도 버킷이 바뀌지 않으며 앞 단계 사용자가 다음 단계에도 포함됩니다.
실험의 A/B 버킷에는 다른 salt를 사용해 두 할당을 분리합니다.

배포 저장소의 기본 설정은 기존 안내를 유지하는 100%입니다. 검증 스크립트는 이 파일을 덮어쓰지 않고
`test-results/canary-*` 아래에 별도 0% 기준 설정을 만들어 검사합니다.

## 상태 전이와 헬스 게이트

1. 올바른 0% 설정인지 확인하고 시작 상태의 헬스체크를 2회 수행합니다.
2. 1% 설정을 적용하고 2회 검사합니다. 모두 정상일 때 10%, 50%, 100% 순서로 반복합니다.
3. HTTP 오류·잘못된 서비스 JSON·리다이렉트·3초 요청 타임아웃은 실패로 판단합니다.
4. 단계 변경이나 검사 실패 시 최초 0% 설정 전체를 복원하고 2회 복구 검사를 수행합니다.
5. 복구 검사까지 통과하면 `rolled_back`, 복원/검사 실패 시 `rollback_failed`로 기록합니다.
6. 기준 상태부터 비정상이면 설정을 변경하지 않고 `aborted`로 종료합니다.

각 이벤트에는 적용 비율, HTTP 상태, 검사 회차, 시각을 기록합니다. 검증 저장소에는 임시 파일 쓰기 후 rename으로 설정을 교체합니다.
이 구현은 격리된 단일 실행기용이며 운영의 여러 제어기 간 동시 업데이트 잠금은 포함하지 않습니다.

## 시나리오 실행

```bash
node --test tests/canary-controller.test.js
node scripts/verify-canary.js
```

두 번째 명령은 루프백 주소의 임시 포트에 실제 HTTP 서버를 실행합니다.
`/api/health`는 앱의 서버리스 핸들러를 사용하고 `/release-config.json`은 현재 설정 파일을 제공합니다.

- **정상 시나리오**: 전 단계 HTTP 200, 100% 도달을 assert합니다.
- **장애 시나리오**: 50% 이상일 때만 검증 서버가 HTTP 503을 반환합니다. 50% 실패 후 100% 단계에 진입하지 않는지,
  0% 설정이 복원되었는지, 이후 정상 HTTP 응답이 돌아왔는지를 assert합니다.
- 각 검사에서 HTTP로 읽은 설정과 저장소 상태가 같은지 확인하고 1만 합성 방문자의 노출 수를 기록합니다.

결과는 `docs/evidence/week11-canary-log.json`에 저장됩니다. GitHub Actions는 정상/장애 두 시나리오가
예상 상태를 반환한 경우에만 성공하고 `week11-canary-evidence` Artifact를 업로드합니다.
의도한 장애의 `rolled_back`은 검증 성공이지만 실제 운영 배포 성공을 의미하지 않습니다.

## 브라우저 적용과 운영 제한

앱은 설정을 캐시 없이 요청합니다. 요청 완료 후 5초마다 다시 읽고 오류가 나면 Canary 안내를 숨깁니다.
따라서 설정 변경부터 UI 반영까지 다음 폴링과 네트워크 응답 시간이 필요합니다.
Vercel은 해당 JSON을 SPA HTML로 rewrite하지 않고 `Cache-Control: no-store`를 설정합니다.
Nginx도 같은 JSON 경로를 별도로 제공하며 파일이 없으면 404로 반환합니다.

브라우저 E2E는 런타임 100→0→100 변경, 1% 대상 방문자의 새로고침 일관성,
잘못된 설정의 fail-closed 동작을 확인합니다. 환경 변수 OFF는 100% 설정보다 우선합니다.

Vercel 배포 파일은 불변이므로 현재 운영 JSON을 바꾸려면 수정한 파일로 새로 배포해야 합니다.
CI에서 변경한 격리 파일이 운영 Vercel에 자동 반영되는 구조는 아닙니다. 상시 운영 자동 제어로 확장하려면
인증된 쓰기 가능한 설정 저장소, 단일 제어기/잠금, 실제 오류율·지연·관찰 시간 기준, 권한 관리가 필요합니다.
이번 검증에는 실사용 장시간 관찰, 배포 버전 롤백, Supabase 장애 복구는 포함하지 않습니다.
