# [10주차] 프런트엔드 자동 배포 및 클라우드 서버리스 모니터링

| 과제 조건 | 제출 증빙 |
| --- | --- |
| GitHub Pages 또는 Vercel/Netlify 프런트엔드 자동 배포 | [Vercel 운영 사이트](https://herehear-oss.vercel.app), [배포 반영 PR #38](https://github.com/HereHear-OSS/HereHear-OSS/pull/38) |
| PR 프리뷰 환경 구성 | [PR #38의 Vercel 배포 기록](https://github.com/HereHear-OSS/HereHear-OSS/pull/38), [Preview 사이트](https://herehear-oss-git-docs-vercel-preview-guide-here-hear-oss.vercel.app) |
| Docker 기반 배포 파이프라인 전략 설계 | [Dockerfile](../Dockerfile), [이미지 빌드·검사·발행 워크플로](../.github/workflows/publish-docker.yml), 아래 Docker 전략 |
| 클라우드 1개 플랫폼의 서버리스 또는 컨테이너 배포 자동화 | Vercel Git 연동으로 [서버리스 함수](../api/health.js) 자동 배포, [운영 함수 URL](https://herehear-oss.vercel.app/api/health) |
| 헬스체크·모니터링 설정 | [헬스체크 워크플로](../.github/workflows/health-check.yml), [운영 검사 성공 실행 #240](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48455471924) |

## 프런트엔드 자동 배포와 PR 프리뷰

React·Vite 프로젝트의 GitHub 저장소를 Vercel의 `herehear-oss` 프로젝트에 연결했습니다.
작업 브랜치의 변경으로 Preview 배포를 만들고, PR을 `main`에 병합하면 운영 환경에 자동 배포합니다.
이 Git 연동 배포는 기존 `ci.yml`의 특정 브랜치용 CLI Preview 배포와 별개입니다.
Git 연동 배포가 기존 Actions의 모든 테스트 완료를 기다리도록 구성한 것은 아닙니다.

| 설정 | 값 |
| --- | --- |
| 플랫폼 / 프로젝트 | Vercel / `herehear-oss` |
| 운영 브랜치 | `main` |
| 프레임워크 | Vite |
| 빌드 명령 / 출력 디렉터리 | `npm run build` / `dist` |
| 프런트엔드 연결 변수 | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| 운영 URL | https://herehear-oss.vercel.app |

환경 변수는 Vercel의 Production과 Preview 환경에서 관리하며 실제 값과 로컬 `.env` 파일을 제출 문서에 포함하지 않습니다.
Vite 변수는 브라우저 코드에 포함되므로 Supabase 관리자용 `service_role` 키를 사용하지 않습니다.

[PR #38](https://github.com/HereHear-OSS/HereHear-OSS/pull/38)에서 Preview 배포 성공을 확인하고,
병합 커밋 `c3f1a6a`가 운영에 반영된 뒤 운영 페이지와 함수를 검사했습니다.
[라우팅 설정](../vercel.json)은 `/saved` 같은 프런트엔드 경로를 `index.html`로 연결하고 `/api`와 `/assets`는 제외합니다.

## Vercel 서버리스 배포 자동화

외부 클라우드 플랫폼으로 Vercel을 선택하고, 저장소 루트의 `api/health.js`를 Node.js 서버리스 함수로 배포했습니다.
별도의 상시 실행 서버를 직접 운영하지 않고 Git 변경으로 프런트엔드와 함수를 함께 배포하는 방식입니다.
과제의 클라우드 배포 요건은 이 서버리스 방식으로 구현했습니다.

| 요청 | 응답 |
| --- | --- |
| `GET /api/health` | HTTP 200, `status: ok`, `service: herehear`, 요청 시점의 `timestamp` |
| `HEAD /api/health` | HTTP 200, 응답 본문 없음 |
| 지원하지 않는 메서드 | HTTP 405, `Allow: GET, HEAD` |

응답에는 `Cache-Control: no-store`를 설정해 이전 정상 결과가 캐시에 남지 않도록 했습니다.
[운영 함수](https://herehear-oss.vercel.app/api/health)의 정상 JSON 응답과 HTTP 200을 확인했습니다.
[함수 구현](../api/health.js) · [GET/HEAD/메서드 검증 테스트](../tests/health.test.js)

## 헬스체크 및 모니터링

GitHub Actions에서 기본 운영 URL `https://herehear-oss.vercel.app`을 검사합니다.
주소가 바뀌면 Repository Variable `SERVICE_URL`로 변경하고, 수동 실행에서는 `service_url` 입력으로 검사 대상을 지정할 수 있습니다.

| 실행 조건 | 수행 내용 |
| --- | --- |
| 관련 파일 변경 PR | 서버리스 함수의 GET/HEAD/지원하지 않는 메서드 테스트 |
| `main`의 함수 또는 헬스체크 워크플로 변경 | 함수 테스트 후 운영 URL 검사 |
| `workflow_dispatch` | 함수 테스트와 지정 URL 또는 운영 URL 검사 |
| `*/15 * * * *` | 기본 브랜치에서 15분 간격 운영 검사 예약 |

GitHub 스케줄 실행은 대기 상황에 따라 지연될 수 있습니다. 아래 성공 기록은 병합 push로 실행된 검사이며,
실제 스케줄이 정확히 15분마다 실행됐다는 증빙과는 구분합니다.

검사는 다음 조건을 모두 확인하며 실패하면 Actions를 실패 처리합니다.

1. `/api/health`가 HTTP 200을 반환하는지 확인합니다. 인증 리다이렉트도 정상으로 처리하지 않습니다.
2. JSON의 `status`, 서비스 이름과 timestamp 형식을 검사합니다.
3. `/`와 `/saved`가 HTTP 200 및 앱의 `id="root"` HTML을 반환하는지 확인합니다.
4. 성공·실패 결과를 Actions 로그와 Job Summary에 기록합니다.

장애 발생 시 Actions 실패 단계와 Vercel Runtime Logs를 확인하고, 배포 설정·환경 변수·Supabase 상태를 점검합니다.
필요하면 Vercel에서 이전 정상 배포로 롤백한 뒤 수정 사항을 재배포합니다.
이메일 등 알림 수신 여부는 각 사용자의 GitHub Actions 알림 설정에 따르며 별도의 외부 알림 채널은 구성하지 않았습니다.

## Docker 기반 배포 파이프라인 전략

기존 9주차의 Docker 파이프라인을 기반으로 다음 배포 전략을 정리했습니다.
[Dockerfile](../Dockerfile) · [Nginx 설정](../nginx.conf) · [발행 워크플로](../.github/workflows/publish-docker.yml)

1. **빌드**: main에 앱 또는 Docker 관련 변경이 반영되면 Node 빌드 단계에서 `npm ci`와 `npm run build`를 실행합니다.
2. **이미지 생성**: 정적 산출물만 Nginx 실행 이미지에 복사합니다. `.dockerignore`로 `.env` 등 불필요한 파일을 제외합니다.
3. **실행 검사**: 임시 컨테이너를 시작해 `/`의 앱 HTML과 `/saved`의 SPA 응답을 확인합니다.
4. **발행**: 검사를 통과한 이미지를 `ghcr.io/herehear-oss/herehear-oss`에 `latest`와 커밋 SHA 태그로 발행합니다.
5. **컨테이너 배포 확장 전략**: 클라우드 컨테이너 플랫폼 도입 시 발행 성공 → SHA/다이제스트로 스테이징 배포 → 헬스체크 → 운영 승격 순서로 연결합니다.
6. **롤백 전략**: 직전 정상 SHA 이미지를 재배포합니다. 클라우드 접근에는 OIDC 등 단기 자격 증명을 사용하는 방향으로 설계합니다.

[기존 Docker 빌드·검사·발행 성공 기록](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/47342533812)은
9주차 구현 증빙이며, 10주차에 클라우드 컨테이너 배포까지 수행했다는 의미는 아닙니다.
현재 Nginx 이미지는 정적 프런트엔드만 제공하고 Vercel 함수를 실행하지 않습니다.
컨테이너 배포는 확장 전략이고, 이번 실제 클라우드 배포는 Vercel 서버리스입니다.

## 검증 결과와 제출 범위

| 검증 항목 | 확인 결과 | 증빙 |
| --- | --- | --- |
| 운영 프런트엔드 | `/`, `/saved` HTTP 200 및 앱 HTML 확인 | [운영 사이트](https://herehear-oss.vercel.app) |
| 운영 서버리스 | `/api/health` HTTP 200 및 정상 JSON 확인 | [운영 함수](https://herehear-oss.vercel.app/api/health) |
| 병합 후 자동 헬스체크 | 전체 성공, Summary에 `Healthy` 기록 | [실행 #240](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48455471924) |
| 함수 테스트 | 성공 · GET/HEAD/지원하지 않는 메서드 검사 | [endpoint-tests job](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48455471924/job/148842291337) |
| 운영 모니터링 job | 성공 · 프런트엔드, `/saved`, 함수 검사 | [monitor job](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48455471924/job/148842353550) |
| 로컬 구현 검증 | 함수 테스트 3개, 기존 단위 테스트 24개 통과 · 기존 TODO 10개, 린트·빌드 통과 | [관련 PR #38](https://github.com/HereHear-OSS/HereHear-OSS/pull/38) |

Preview는 Vercel 로그인 보호가 적용되어 비로그인 외부 검사에 HTTP 302를 반환했습니다.
[Preview 검사 실패 기록 #238](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48358487547)을 운영 검사 성공 기록과 구분하며,
보호 설정은 해제하지 않았습니다. Preview 제출 링크는 접근 권한이 필요할 수 있으므로 공개 운영 URL도 함께 제출합니다.

헬스체크는 웹페이지와 함수의 생존 여부를 검사합니다. Supabase DB 연결, 익명 로그인, 위치 권한, 음악 등록·재생의 전체 기능 성공을 보장하지 않습니다.
이전 Preview 확인에서 익명 로그인 오류가 관찰되었으며, 해당 기능의 해결 여부는 별도 검증 대상입니다.
상세 운영 절차는 [배포 문서](deployment.md)를 참고하세요.
