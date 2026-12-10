// 13주차 Lean Startup 실험: 이벤트 로그를 variant 별 핵심 지표로 집계하고,
// 미리 정한 판정 규칙(DECISION_RULES)으로 Persevere / Pivot / 계속 관찰을 결정한다.
// 같은 코드가 브라우저 로그, 시뮬레이션, GitHub Actions 주간 리포트에서 모두 쓰인다.

export const VARIANTS = ['A', 'B'];

// 실험 시작 전에 고정한 판정 기준. 결과를 본 뒤에 바꾸지 않는다.
export const DECISION_RULES = {
  primaryMetric: 'registrationRate', // 노출 방문자 중 등록 성공 방문자 비율
  minExposuresPerVariant: 200,
  alpha: 0.05,
  minRelativeUplift: 0.1, // 10% 이상 개선되어야 채택
  pivotThreshold: 0.05, // 더 나은 variant 도 등록 전환율 5% 미만이면 문구가 아닌 가치 제안 문제로 본다
  minDays: 14,
};

const round = (value, digits = 4) => (Number.isFinite(value) ? Number(value.toFixed(digits)) : null);
const day = (timestamp) => String(timestamp).slice(0, 10);

// Abramowitz-Stegun 7.1.26 근사 (오차 < 1.5e-7). 외부 통계 라이브러리 없이 p-value 를 계산한다.
export function normalCdf(z) {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/** 두 비율 차이에 대한 양측 z-검정 (pooled). 표본이 없으면 null. */
export function twoProportionTest(successA, totalA, successB, totalB) {
  if (!totalA || !totalB) return { z: null, pValue: null };
  const pooled = (successA + successB) / (totalA + totalB);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / totalA + 1 / totalB));
  if (se === 0) return { z: 0, pValue: 1 };
  const z = (successB / totalB - successA / totalA) / se;
  return { z: round(z), pValue: round(2 * (1 - normalCdf(Math.abs(z)))) };
}

/**
 * 방문자 단위 퍼널 집계. 노출된 방문자만 분모에 넣고(노출 없는 클릭·등록은 제외),
 * 한 방문자가 여러 번 클릭·등록해도 1명으로 센다.
 */
export function summarizeVariants(events, experiment) {
  const visitors = Object.fromEntries(VARIANTS.map((variant) => [variant, new Map()]));
  for (const event of events) {
    if (event?.experiment !== experiment || !visitors[event.variant] || !event.visitorId) continue;
    const funnel = visitors[event.variant].get(event.visitorId) ?? { exposure: false, cta_click: false, register_success: false };
    if (event.type in funnel) funnel[event.type] = true;
    visitors[event.variant].set(event.visitorId, funnel);
  }
  return Object.fromEntries(VARIANTS.map((variant) => {
    const exposed = [...visitors[variant].values()].filter((funnel) => funnel.exposure);
    const clicked = exposed.filter((funnel) => funnel.cta_click).length;
    const registered = exposed.filter((funnel) => funnel.register_success).length;
    return [variant, {
      exposures: exposed.length,
      clicks: clicked,
      registrations: registered,
      ctr: exposed.length ? round(clicked / exposed.length) : null,
      registrationRate: exposed.length ? round(registered / exposed.length) : null,
      clickToRegister: clicked ? round(registered / clicked) : null,
    }];
  }));
}

/** 날짜별(UTC) 이벤트 수. 주간 리포트와 2주 운영 기간 확인에 사용한다. */
export function dailyBreakdown(events, experiment) {
  const days = new Map();
  for (const event of events) {
    if (event?.experiment !== experiment || !VARIANTS.includes(event.variant)) continue;
    const key = day(event.timestamp);
    const row = days.get(key) ?? { date: key, A: { exposure: 0, cta_click: 0, register_success: 0 }, B: { exposure: 0, cta_click: 0, register_success: 0 } };
    if (event.type in row[event.variant]) row[event.variant][event.type]++;
    days.set(key, row);
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function compareVariants(summary, metric = DECISION_RULES.primaryMetric) {
  const a = summary.A;
  const b = summary.B;
  const successKey = metric === 'ctr' ? 'clicks' : 'registrations';
  const test = twoProportionTest(a[successKey], a.exposures, b[successKey], b.exposures);
  const absolute = a[metric] !== null && b[metric] !== null ? b[metric] - a[metric] : null;
  return {
    metric,
    absoluteUplift: round(absolute),
    relativeUplift: absolute !== null && a[metric] ? round(absolute / a[metric]) : null,
    ...test,
  };
}

/**
 * 미리 정한 규칙으로 결정한다.
 * - continue: 기간·표본이 부족하거나 유의하지 않음 → 실험 유지
 * - pivot: 더 나은 variant 도 전환율이 기준 미만 → 문구 최적화가 아닌 방향 전환 필요
 * - persevere: 유의하고 최소 개선폭 이상 → 이긴 variant 채택 후 현재 방향 유지
 */
export function decide(summary, { days = 0, rules = DECISION_RULES } = {}) {
  const primary = compareVariants(summary, rules.primaryMetric);
  const best = VARIANTS.reduce((winner, variant) =>
    (summary[variant][rules.primaryMetric] ?? -1) > (summary[winner][rules.primaryMetric] ?? -1) ? variant : winner, 'A');
  const reasons = [];
  if (days < rules.minDays) reasons.push(`운영 기간 ${days}일 < ${rules.minDays}일`);
  const small = VARIANTS.filter((variant) => summary[variant].exposures < rules.minExposuresPerVariant);
  if (small.length) reasons.push(`노출 표본 부족: ${small.join(', ')} < ${rules.minExposuresPerVariant}`);
  if (reasons.length) return { decision: 'continue', winner: null, primary, reasons };

  const bestRate = summary[best][rules.primaryMetric];
  if (bestRate < rules.pivotThreshold) {
    return { decision: 'pivot', winner: null, primary, reasons: [`최고 variant ${best}의 ${rules.primaryMetric} ${bestRate} < ${rules.pivotThreshold}`] };
  }
  const significant = primary.pValue !== null && primary.pValue < rules.alpha;
  const winner = primary.absoluteUplift > 0 ? 'B' : 'A';
  const largeEnough = Math.abs(primary.relativeUplift ?? 0) >= rules.minRelativeUplift;
  if (significant && largeEnough) {
    return { decision: 'persevere', winner, primary, reasons: [`p=${primary.pValue} < ${rules.alpha}, 상대 개선 ${primary.relativeUplift}`] };
  }
  return {
    decision: 'continue', winner: null, primary,
    reasons: [significant ? `개선폭 ${primary.relativeUplift} < ${rules.minRelativeUplift}` : `유의하지 않음 (p=${primary.pValue})`],
  };
}

export function buildReport(events, experiment, { now = new Date() } = {}) {
  const daily = dailyBreakdown(events, experiment);
  const summary = summarizeVariants(events, experiment);
  const days = daily.length;
  return {
    experiment,
    generatedAt: now.toISOString(),
    period: { start: daily[0]?.date ?? null, end: daily.at(-1)?.date ?? null, days },
    summary,
    secondary: compareVariants(summary, 'ctr'),
    decision: decide(summary, { days }),
    daily,
  };
}

const pValue = (value) => (value === null ? 'N/A' : value < 0.0001 ? '<0.0001' : String(value));
const pct = (value) => (value === null ? 'N/A' : `${(value * 100).toFixed(1)}%`);

export function reportToMarkdown(report) {
  const { summary, decision, secondary } = report;
  const label = { persevere: 'Persevere (유지)', pivot: 'Pivot (전환)', continue: '계속 관찰' }[decision.decision];
  return [
    `## A/B 실험 리포트: \`${report.experiment}\``,
    '',
    `기간: ${report.period.start ?? '-'} ~ ${report.period.end ?? '-'} (${report.period.days}일)`,
    '',
    '| Variant | 노출 방문자 | CTA 클릭 | 등록 성공 | CTR | 등록 전환율 | 클릭→등록 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...VARIANTS.map((variant) => {
      const row = summary[variant];
      return `| ${variant} | ${row.exposures} | ${row.clicks} | ${row.registrations} | ${pct(row.ctr)} | ${pct(row.registrationRate)} | ${pct(row.clickToRegister)} |`;
    }),
    '',
    `- 핵심 지표(등록 전환율) B−A: ${pct(decision.primary.absoluteUplift)}p, 상대 ${pct(decision.primary.relativeUplift)}, p=${pValue(decision.primary.pValue)}`,
    `- 보조 지표(CTR) B−A: ${pct(secondary.absoluteUplift)}p, 상대 ${pct(secondary.relativeUplift)}, p=${pValue(secondary.pValue)}`,
    `- **판정: ${label}**${decision.winner ? ` · 채택 variant ${decision.winner}` : ''} — ${decision.reasons.join('; ')}`,
    '',
  ].join('\n');
}
