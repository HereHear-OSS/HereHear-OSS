# 페르소나 생성·피드백 프롬프트 (13주차)

LLM(Claude)에 아래 두 프롬프트를 순서대로 사용했습니다. 결과물은 [personas.json](personas.json)과 [persona-feedback.json](persona-feedback.json)입니다.
생성된 사람·발언은 모두 가상이며, 실제 사용자 조사 결과로 인용하지 않습니다.

## 1. 페르소나 생성

```text
당신은 UX 리서처입니다. 아래 서비스의 잠재 사용자 페르소나 10명을 만들어 주세요.

서비스: HereHear — 현재 GPS 위치에 음악과 메시지를 남기고, 반경 2km 안의 다른 여행자가 발견해 듣는 모바일 웹.
핵심 흐름: 지도에서 발자국 발견 → 반경 안 재생 → 지도 안내의 CTA 버튼 → 곡 선택·메시지 입력 → 현재 위치에 등록.
현재 A/B 실험: CTA 문구 A "음악 남기기" vs B "이 장소에 첫 음악 남기기".

조건:
- 연령, 여행 방식, 기기·네트워크 환경, 언어, 개인정보 태도, 접근성 요구가 서로 겹치지 않을 것
- 각 페르소나마다 목표(goal)와 이 서비스에서 실제로 해 볼 시나리오(정상 흐름, 위치 거부, 반경 밖, 중복 곡, 네트워크 끊김, 입력 실수, 빈 지도 등)를 하나씩 배정
- 각 페르소나가 A/B 문구를 보았을 때 CTA를 누를 확률과 누른 뒤 등록을 끝낼 확률을 0~1 사이로 추정하고 근거를 한 줄로 적을 것
- JSON 으로 출력
```

## 2. 시나리오 실행 결과 기반 피드백

각 페르소나의 시나리오를 [Playwright 러너](../../../tests/e2e/personas.spec.js)로 실제 앱에서 실행한 뒤,
그 결과 JSON([scenario-results.json](scenario-results.json))을 페르소나별로 넣어 다음을 요청했습니다.

```text
당신은 {persona.name}({persona.age}, {persona.role})입니다. 배경: {persona.context}. 목표: {persona.goal}.
방금 HereHear 를 사용했고, 실제로 일어난 일은 다음과 같습니다(자동 테스트가 기록한 화면 관찰과 이벤트):
{scenarioResult}

이 사람의 입장에서 다음을 JSON 으로 답하세요. 기록에 없는 화면이나 기능을 지어내지 마세요.
- satisfaction: 1~5
- taskSuccess: 목표를 이뤘는지 true/false
- quote: 한두 문장의 솔직한 소감 (페르소나 말투)
- painPoints: 겪은 문제 (최대 3개)
- ctaReaction: 본 CTA 문구에 대한 반응, 다른 문구였다면 달랐을지
- wouldReturn: 다시 쓸 의향 (yes/maybe/no)
- suggestion: 가장 원하는 개선 1개
```
