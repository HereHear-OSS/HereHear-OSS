# [9주차] GitHub Packages 및 의존성 보안 자동화

## npm 패키지 배포

Vite 빌드 결과인 `dist/`를 `@herehear-oss/herehear` 패키지로 GitHub Packages에 배포했습니다. 버전 태그가 올라오면 Actions가 태그와 `package.json` 버전의 일치를 확인한 뒤 의존성 설치, 테스트, 빌드, 배포를 실행합니다.

| 버전 | Git 태그 | 확인 결과 |
| --- | --- | --- |
| `1.0.0` | `v1.0.0` | [npm publish 성공 기록](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/47341834095) |
| `1.0.1` | `v1.0.1` | [npm publish 성공 기록](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/47342033143) |

두 실행의 `npm publish` 로그에서 각 버전을 확인했습니다. [npm 배포 워크플로](../.github/workflows/publish-npm.yml)

## Docker 이미지 배포와 로컬 실행

`main`에 빌드 관련 변경이 푸시되면 Node로 프런트엔드를 빌드하고 Nginx로 제공하는 이미지를 만듭니다. CI에서 컨테이너를 띄워 `/`와 `/saved` 응답을 검사한 뒤 `ghcr.io/herehear-oss/herehear-oss`에 `latest`와 커밋 SHA 태그를 푸시합니다. [Dockerfile](../Dockerfile) · [Docker 워크플로](../.github/workflows/publish-docker.yml) · [성공 실행](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/47342533812)

Windows Docker Desktop에서 같은 Dockerfile로 이미지를 빌드해 컨테이너를 실행했습니다. 로컬 포트 8080의 두 경로에서 모두 `<title>HereHear</title>` 응답을 확인했습니다. GHCR 이미지의 로컬 다운로드는 인증 요구로 완료하지 못했습니다.

```powershell
docker build -t herehear:week9-local .
docker run --rm -p 127.0.0.1:8080:80 herehear:week9-local
```

## Dependabot 정책

- npm과 GitHub Actions 의존성을 매주 월요일 오전 9시(한국 시간)에 검사합니다.
- npm 개발 의존성 버전 업데이트를 patch와 minor 그룹으로 나눕니다.
- 같은 레포에서 열린 Dependabot의 npm 개발 의존성 patch 그룹 PR은 기존 CI가 성공하면 자동 squash merge를 시도합니다. 병합 직전 PR의 커밋이 CI에서 통과한 커밋과 일치하는지 확인합니다.
- [개발 의존성 minor 그룹 PR #32](https://github.com/HereHear-OSS/HereHear-OSS/pull/32)이 자동 생성된 것을 확인했습니다. 제출 시점까지 patch 그룹 PR의 실제 자동 병합은 검증 전입니다.

[Dependabot 설정](../.github/dependabot.yml) · [자동 병합 워크플로](../.github/workflows/dependabot-auto-merge.yml)

## npm 보안 스캔

매주 월요일 오전 9시 30분(한국 시간), npm 설정 변경 시, 또는 Actions에서 수동 실행 시 `npm audit --json`을 실행합니다. 심각도별 수치는 실행 요약에 남기고, 원본 JSON은 `npm-audit` 아티팩트로 저장합니다.

첫 실행에서 **9건**을 확인했습니다. 중간 4건, 높음 2건, 심각 3건입니다. 실행 성공은 스캔과 리포트 저장이 완료됐다는 의미입니다. [보안 스캔 워크플로](../.github/workflows/npm-audit.yml) · [실행 요약](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/47344193147) · [JSON 리포트](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/47344193147/artifacts/15844998389)
