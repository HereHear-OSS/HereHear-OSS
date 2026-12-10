import { CANARY_STEPS, validReleaseConfig } from '../../src/lib/canary.js';

export async function probeHealth(url) {
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(3000) });
    const body = await response.json();
    return { ok: response.status === 200 && body.status === 'ok' && body.service === 'herehear'
      && Number.isFinite(Date.parse(body.timestamp)), status: response.status };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

// The caller supplies a writable release-config store. No Vercel credentials are required.
export async function runCanary({ readConfig, writeConfig, checkHealth, checksPerStage = 2 }) {
  const baseline = await readConfig();
  if (!validReleaseConfig(baseline) || baseline.percentage !== 0) {
    throw new Error('Canary must start from a valid, explicitly disabled (0%) baseline');
  }
  if (!Number.isInteger(checksPerStage) || checksPerStage < 1 || checksPerStage > 10) {
    throw new Error('checksPerStage must be between 1 and 10');
  }
  const events = [];
  const record = (type, details = {}) => events.push({ type, ...details, timestamp: new Date().toISOString() });
  const check = async (percentage) => {
    for (let sample = 1; sample <= checksPerStage; sample++) {
      const health = await checkHealth();
      record('health_check', { percentage, sample, health });
      if (health?.ok !== true) throw new Error(`Health gate failed at ${percentage}%`);
    }
  };
  try {
    await check(0);
  } catch (error) {
    record('aborted', { reason: error.message });
    return { outcome: 'aborted', events };
  }
  try {
    for (const percentage of CANARY_STEPS) {
      await writeConfig({ ...baseline, percentage });
      record('stage_applied', { percentage });
      await check(percentage);
      record('stage_passed', { percentage });
    }
    record('completed', { percentage: 100 });
    return { outcome: 'completed', events };
  } catch (error) {
    record('rollback_started', { reason: error.message, percentage: baseline.percentage });
    try {
      await writeConfig(baseline);
      await check(0);
      record('rollback_verified', { percentage: 0 });
      return { outcome: 'rolled_back', events };
    } catch (rollbackError) {
      record('rollback_failed', { reason: rollbackError.message });
      return { outcome: 'rollback_failed', events };
    }
  }
}
