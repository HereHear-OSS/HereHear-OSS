import { expect, it } from 'vitest';
import { CANARY_STEPS, isCanaryEnabled, validReleaseConfig } from './canary.js';

const config = { schemaVersion: 1, releaseId: 'discovery-guide-v1', feature: 'discoveryGuide', percentage: 0 };

it('expands stable nested cohorts from 1 to 100 percent and rolls back to none', () => {
  let previous = new Set();
  for (const percentage of CANARY_STEPS) {
    const next = new Set(Array.from({ length: 10000 }, (_, i) => `visitor-${i}`)
      .filter((id) => isCanaryEnabled(id, { ...config, percentage })));
    for (const id of previous) expect(next.has(id)).toBe(true);
    expect(next.size).toBeGreaterThan(previous.size);
    previous = next;
  }
  expect(previous.size).toBe(10000);
  for (const id of previous) expect(isCanaryEnabled(id, config)).toBe(false);
});

it('fails closed for missing, invalid or out-of-range release configurations', () => {
  for (const value of [null, {}, { ...config, percentage: -1 }, { ...config, percentage: 101 },
    { ...config, percentage: '50' }, { ...config, percentage: 1.5 }, { ...config, feature: 'other' }]) {
    expect(validReleaseConfig(value)).toBe(false);
    expect(isCanaryEnabled('visitor', value)).toBe(false);
  }
  expect(isCanaryEnabled('', { ...config, percentage: 100 })).toBe(false);
});
