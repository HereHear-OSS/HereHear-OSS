import { existsSync, readFileSync, writeFileSync } from 'node:fs';

// tests/e2e/personas.spec.js 가 남긴 페르소나별 결과를 한 파일로 모은다.
// 사용: npx playwright test tests/e2e/personas.spec.js && node scripts/collect-persona-results.js
const { personas } = JSON.parse(readFileSync('docs/evidence/week13/personas.json', 'utf8'));
const results = personas.map(({ id }) => {
  const file = `test-results/personas/${id}.json`;
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { id, missing: true };
});
const accessibility = results.flatMap((r) => r.accessibility ?? []);
const output = {
  source: 'Playwright 로 실제 앱(모의 Supabase 응답)에서 실행한 페르소나 시나리오 결과',
  generatedAt: new Date().toISOString(),
  summary: {
    personas: results.length,
    scenariosCompleted: results.filter((r) => r.completed).length,
    registered: results.filter((r) => r.registered).length,
    ctaClicked: results.filter((r) => r.events?.some((e) => e.type === 'cta_click')).length,
    accessibilityChecksFailed: accessibility.filter((c) => !c.pass).map((c) => c.check),
  },
  results,
};
writeFileSync('docs/evidence/week13/scenario-results.json', JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify(output.summary, null, 2));
if (results.some((r) => r.missing || !r.completed)) process.exitCode = 1;
