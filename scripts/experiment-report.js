import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { DISCOVERY_EXPERIMENT } from '../src/lib/experiments.js';
import { buildReport, reportToMarkdown } from '../src/lib/experimentMetrics.js';

// 이벤트 로그(JSON 배열 또는 { events: [...] })로 A/B 리포트를 만든다.
// 브라우저에서 내보낸 localStorage 로그, 시뮬레이션 로그 모두 같은 형식이다.
// 사용: node scripts/experiment-report.js <events.json> [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--out prefix]
// GITHUB_STEP_SUMMARY 가 있으면 Actions Job Summary 에도 마크다운을 붙인다.
const [file = 'docs/evidence/week13/ab-events.json', ...rest] = process.argv.slice(2);
const option = (name) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : undefined; };
const from = option('from');
const to = option('to');
const out = option('out');

const raw = JSON.parse(readFileSync(file, 'utf8'));
const events = (Array.isArray(raw) ? raw : raw.events ?? [])
  .filter((event) => (!from || event.timestamp.slice(0, 10) >= from) && (!to || event.timestamp.slice(0, 10) <= to));
const report = buildReport(events, option('experiment') ?? DISCOVERY_EXPERIMENT);
report.source = Array.isArray(raw) ? 'event log' : raw.source;
const markdown = `${reportToMarkdown(report)}\n> 데이터 출처: ${report.source ?? 'unknown'}\n`;

if (out) {
  writeFileSync(`${out}.json`, JSON.stringify(report, null, 2) + '\n');
  writeFileSync(`${out}.md`, markdown);
}
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
console.log(markdown);
