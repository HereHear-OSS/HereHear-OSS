# 자동 배포 및 모니터링 제출 자료

## 구성

- 프런트엔드: React/Vite → Vercel Git 연동 배포
- 서버리스: `api/health.js` → Vercel Node.js Function
- PR: 작업 브랜치 push → Preview 생성 → 검토 → main 병합 → Production 배포
- 모니터링: GitHub Actions → 운영 페이지, `/saved`, `/api/health` 검사
- Docker: Node 빌드 단계 → Nginx 실행 단계 → 컨테이너 검사 → GHCR 발행

Vercel이 실제 운영 플랫폼이다. Docker는 별도 컨테이너 배포를 위한 전략과 이미지 발행 파이프라인이며,
GHCR 발행만으로 클라우드 컨테이너 배포가 완료된 것은 아니다.
과제의 클라우드 자동 배포 요건은 Vercel 서버리스 함수의 Git 연동 배포로 구현한다.

## 배포 설정

Vercel 프로젝트 `herehear-oss`에 GitHub 저장소를 연결한다.
운영 브랜치는 `main`, 빌드 명령은 `npm run build`, 출력은 `dist`이다.
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`는 Production 및 Preview 환경에 등록한다.
`vercel.json`은 프런트엔드 직접 URL 접근을 지원하고 `/api`와 `/assets`는 별도 처리한다.
Supabase 익명 로그인 활성화와 SQL 초기화는 Supabase 프로젝트에서 별도로 수행한다.

## 헬스체크 및 장애 대응

`GET /api/health`는 `status: ok`, `service: herehear`, 요청 시점의 timestamp를 반환한다.
캐시는 사용하지 않는다. HEAD는 본문 없이 200, 지원하지 않는 메서드는 405를 반환한다.
DB 쿼리, 사용자 로그인, 음원 재생 성공까지 의미하지 않는 liveness 검사이다.

`.github/workflows/health-check.yml`:

- PR에서 함수의 GET/HEAD/잘못된 메서드 테스트를 실행한다.
- main의 관련 코드 변경, 수동 실행, 15분 간격 스케줄로 운영 URL을 검사한다.
- HTTP 오류, 잘못된 JSON, 다른 서비스 응답, 앱 HTML 누락 시 실패한다.
- 결과는 Actions 로그와 Summary에 기록한다. GitHub 알림 설정에서 Actions 실패 알림을 수신한다.
- 실제 스케줄은 GitHub 실행 대기 상황에 따라 지연될 수 있다. 스케줄은 기본 브랜치에 병합된 뒤 동작한다.

기본 운영 URL은 `https://herehear-oss.vercel.app`이며 변경 시 GitHub Repository Variable
`SERVICE_URL`로 재정의한다. Preview 보호를 해제하거나 인증 우회를 위해 비밀 키를 노출하지 않는다.
장애 시 Actions 실패 단계 → Vercel 배포/Runtime Logs → 환경 변수 → Supabase 상태 순서로 확인한다.
필요하면 Vercel에서 직전 정상 배포로 롤백하고 원인 수정 후 재배포한다.

## Docker 기반 파이프라인 전략

1. main에서 앱 또는 Docker 관련 파일이 바뀌면 `publish-docker.yml`을 실행한다.
2. `npm ci`와 `npm run build`로 정적 산출물을 만들고 Nginx 이미지에 복사한다.
3. Supabase 공개 URL/anon key는 GitHub Variables에서 빌드 인자로 전달한다.
   Vite 변수는 빌드 시 브라우저 번들에 포함되므로 관리자용 키를 절대 사용하지 않는다.
4. 임시 컨테이너에서 `/`와 `/saved` 응답을 검사한 후 GHCR에 push한다.
5. 이미지 태그는 커밋 SHA와 `latest`를 사용한다. 운영에 컨테이너를 도입할 때는 SHA/다이제스트로 고정한다.
6. 컨테이너 플랫폼 도입 시 이미지 발행 성공 → 스테이징 배포 → 헬스체크 → 운영 승격 순서로 연결한다.
   실패하면 이전 SHA 이미지로 롤백한다. 클라우드 인증은 OIDC 등 단기 자격 증명을 사용한다.

현재 Nginx 컨테이너는 정적 프런트엔드만 제공하며 Vercel 전용 서버리스 함수를 실행하지 않는다.
컨테이너 환경에서는 `/`의 앱 HTML을 생존 검사로 사용하고, 필요 시 별도 API 런타임을 추가한다.

## 제출 링크

- 운영 사이트: https://herehear-oss.vercel.app
- 서버리스 헬스체크: https://herehear-oss.vercel.app/api/health
- PR 및 Preview 배포 결과: https://github.com/HereHear-OSS/HereHear-OSS/pull/38
- Preview 사이트: https://herehear-oss-git-docs-vercel-preview-guide-here-hear-oss.vercel.app
- Preview 함수: https://herehear-oss-git-docs-vercel-preview-guide-here-hear-oss.vercel.app/api/health
- 헬스체크 워크플로우/실행 기록: https://github.com/HereHear-OSS/HereHear-OSS/actions/workflows/health-check.yml
- Docker 발행 기록: https://github.com/HereHear-OSS/HereHear-OSS/actions/workflows/publish-docker.yml
- Docker 이미지: https://github.com/orgs/HereHear-OSS/packages

링크 존재와 실행 성공은 구분한다. 운영 함수 및 주기 검사 완료 여부는 실제 배포/Actions 결과로 확인한다.

2026-12-10 확인: Preview 함수에서 정상 JSON을 확인했고 `/saved` 직접 접근도 성공했다.
Preview 앱에는 익명 세션 오류가 표시되어 Supabase 설정 또는 실제 인증 오류 확인이 남아 있다.
운영 사이트는 HTTP 200 응답을 확인했다. 새 함수의 운영 반영과 주기 실행은 PR 승인·병합 후 확인한다.
수동 실행에서는 `service_url`에 Preview 주소를 입력해 병합 전에도 같은 검사를 실행할 수 있다.

외부 모니터링 실행 [Health Check #238](https://github.com/HereHear-OSS/HereHear-OSS/actions/runs/48358487547)은
Preview 인증 보호로 실패했다. 비로그인 요청은 Vercel SSO로 HTTP 302 리다이렉트됨을 확인했다.
이는 모니터링 성공 증빙이 아니며, 로그인된 브라우저에서 확인한 함수 응답과 구분한다.
보호 설정은 유지한다. PR 병합 후 공개 운영 URL을 대상으로 성공 실행 기록을 추가해야 한다.

## 로컬 검증

```bash
node --test tests/health.test.js
npm run lint
npm test
npm run build
```

Vite 개발 서버는 Vercel 함수를 실행하지 않는다. 함수 통합 확인은 Vercel Preview에서 수행한다.
