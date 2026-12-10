import { describe, expect, it } from 'vitest';
import {
  DECISION_RULES, buildReport, compareVariants, dailyBreakdown, decide, normalCdf,
  reportToMarkdown, summarizeVariants, twoProportionTest,
} from './experimentMetrics.js';

const EXP = 'discovery-cta-v1';
const ev = (visitorId, variant, type, timestamp = '2026-11-26T01:00:00.000Z', experiment = EXP) =>
  ({ experiment, variant, visitorId, type, timestamp });

// variant 별로 노출 n명, 클릭 c명, 등록 r명을 만든다. days 일에 걸쳐 고르게 분포시킨다.
function cohort(variant, n, c, r, days = 14) {
  const events = [];
  for (let i = 0; i < n; i++) {
    const ts = new Date(Date.UTC(2026, 10, 26 + (i % days), 1)).toISOString();
    const id = `${variant}-${i}`;
    events.push(ev(id, variant, 'exposure', ts));
    if (i < c) events.push(ev(id, variant, 'cta_click', ts));
    if (i < r) events.push(ev(id, variant, 'register_success', ts));
  }
  return events;
}

describe('statistics', () => {
  it('approximates the standard normal CDF', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1.96)).toBeCloseTo(0.025, 3);
  });
  it('runs a two-sided two-proportion z-test', () => {
    const { z, pValue } = twoProportionTest(50, 500, 80, 500);
    expect(z).toBeGreaterThan(2.7);
    expect(pValue).toBeLessThan(0.01);
    expect(twoProportionTest(0, 0, 1, 10)).toEqual({ z: null, pValue: null });
    expect(twoProportionTest(0, 10, 0, 10)).toEqual({ z: 0, pValue: 1 });
  });
});

describe('summarizeVariants', () => {
  it('counts unique exposed visitors per funnel step and ignores noise', () => {
    const events = [
      ev('v1', 'A', 'exposure'), ev('v1', 'A', 'cta_click'), ev('v1', 'A', 'cta_click'), ev('v1', 'A', 'register_success'),
      ev('v2', 'A', 'exposure'),
      ev('v3', 'B', 'cta_click'), // 노출 없는 클릭은 분모·분자 모두 제외
      ev('v4', 'B', 'exposure'), ev('v4', 'B', 'cta_click'),
      ev('v5', 'C', 'exposure'), ev('v6', 'A', 'exposure', undefined, 'other-exp'), null, { experiment: EXP, variant: 'A' },
    ];
    const summary = summarizeVariants(events, EXP);
    expect(summary.A).toEqual({ exposures: 2, clicks: 1, registrations: 1, ctr: 0.5, registrationRate: 0.5, clickToRegister: 1 });
    expect(summary.B).toEqual({ exposures: 1, clicks: 1, registrations: 0, ctr: 1, registrationRate: 0, clickToRegister: 0 });
  });
  it('returns null rates for empty variants', () => {
    expect(summarizeVariants([], EXP).A).toMatchObject({ exposures: 0, ctr: null, registrationRate: null, clickToRegister: null });
  });
});

describe('dailyBreakdown', () => {
  it('groups events by UTC day in order', () => {
    const rows = dailyBreakdown([
      ev('v1', 'B', 'exposure', '2026-11-27T10:00:00Z'), ev('v1', 'A', 'cta_click', '2026-11-26T10:00:00Z'),
      ev('v2', 'X', 'exposure'), ev('v3', 'A', 'unknown', '2026-11-26T11:00:00Z'),
    ], EXP);
    expect(rows.map((row) => row.date)).toEqual(['2026-11-26', '2026-11-27']);
    expect(rows[0].A.cta_click).toBe(1);
    expect(rows[1].B.exposure).toBe(1);
  });
});

describe('decide (pre-registered rules)', () => {
  it('keeps observing before 14 days or the minimum sample', () => {
    const summary = summarizeVariants([...cohort('A', 300, 60, 30), ...cohort('B', 300, 90, 60)], EXP);
    const result = decide(summary, { days: 7 });
    expect(result.decision).toBe('continue');
    expect(result.reasons[0]).toContain('7일');
    const small = decide(summarizeVariants(cohort('A', 10, 1, 1), EXP), { days: 14 });
    expect(small.reasons.join()).toContain('A, B');
  });
  it('perseveres with B when the uplift is significant and large enough', () => {
    const summary = summarizeVariants([...cohort('A', 400, 80, 40), ...cohort('B', 400, 120, 72)], EXP);
    const result = decide(summary, { days: 14 });
    expect(result).toMatchObject({ decision: 'persevere', winner: 'B' });
  });
  it('perseveres with A when A significantly wins', () => {
    const summary = summarizeVariants([...cohort('A', 400, 120, 72), ...cohort('B', 400, 80, 40)], EXP);
    expect(decide(summary, { days: 14 })).toMatchObject({ decision: 'persevere', winner: 'A' });
  });
  it('pivots when even the better variant converts below the threshold', () => {
    const summary = summarizeVariants([...cohort('A', 400, 40, 8), ...cohort('B', 400, 50, 16)], EXP);
    expect(decide(summary, { days: 14 }).decision).toBe('pivot');
  });
  it('continues when the difference is not significant or too small', () => {
    const flat = summarizeVariants([...cohort('A', 400, 80, 40), ...cohort('B', 400, 82, 42)], EXP);
    expect(decide(flat, { days: 14 }).reasons[0]).toContain('유의하지 않음');
    const rules = { ...DECISION_RULES, minRelativeUplift: 5 };
    const big = summarizeVariants([...cohort('A', 400, 80, 40), ...cohort('B', 400, 120, 72)], EXP);
    expect(decide(big, { days: 14, rules }).reasons[0]).toContain('개선폭');
  });
});

describe('report', () => {
  it('builds JSON and markdown reports with CTR as the secondary metric', () => {
    const report = buildReport([...cohort('A', 400, 80, 40), ...cohort('B', 400, 120, 72)], EXP, { now: new Date('2026-12-10T00:00:00Z') });
    expect(report.period).toEqual({ start: '2026-11-26', end: '2026-12-09', days: 14 });
    expect(compareVariants(report.summary, 'ctr')).toEqual(report.secondary);
    const md = reportToMarkdown(report);
    expect(md).toContain('| B | 400 | 120 | 72 | 30.0% | 18.0% | 60.0% |');
    expect(md).toContain('Persevere (유지)');
    const strong = buildReport([...cohort('A', 400, 80, 40), ...cohort('B', 400, 200, 150)], EXP);
    expect(reportToMarkdown(strong)).toContain('p=<0.0001');
    expect(reportToMarkdown(buildReport([], EXP))).toContain('p=N/A');
  });
});
