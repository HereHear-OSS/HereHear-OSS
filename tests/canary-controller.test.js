import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runCanary } from '../scripts/lib/canary-controller.js';

const baseline = { schemaVersion: 1, releaseId: 'test-release', feature: 'discoveryGuide', percentage: 0 };

test('unhealthy baseline aborts before any release changes', async () => {
  let writes = 0;
  const result = await runCanary({ readConfig: async () => baseline,
    writeConfig: async () => { writes++; }, checkHealth: async () => ({ ok: false, status: 503 }) });
  assert.equal(result.outcome, 'aborted');
  assert.equal(writes, 0);
});

test('a thrown health request causes automatic rollback', async () => {
  let state = baseline;
  const result = await runCanary({ readConfig: async () => state,
    writeConfig: async (value) => { state = value; }, checkHealth: async () => {
      if (state.percentage >= 10) throw new Error('request timeout');
      return { ok: true };
    } });
  assert.equal(result.outcome, 'rolled_back');
  assert.deepEqual(state, baseline);
});

test('failed rollback storage is not reported as success', async () => {
  let state = baseline;
  const result = await runCanary({ readConfig: async () => state,
    writeConfig: async (value) => { if (value.percentage === 0) throw new Error('store unavailable'); state = value; },
    checkHealth: async () => ({ ok: state.percentage === 0 }) });
  assert.equal(result.outcome, 'rollback_failed');
});

test('recovery health failure is not reported as successful rollback', async () => {
  let state = baseline;
  let failed = false;
  const result = await runCanary({ readConfig: async () => state,
    writeConfig: async (value) => { state = value; }, checkHealth: async () => {
      if (state.percentage > 0) failed = true;
      return { ok: !failed };
    } });
  assert.equal(result.outcome, 'rollback_failed');
  assert.equal(state.percentage, 0);
});

test('invalid baseline is rejected without deploying', async () => {
  await assert.rejects(runCanary({ readConfig: async () => ({ ...baseline, percentage: 100 }) }), /0%/);
});
