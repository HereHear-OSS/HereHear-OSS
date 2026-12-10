import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolveFeatures } from '../src/lib/featureFlags.js';
import { assignDiscoveryVariant } from '../src/lib/experiments.js';
import { readExperimentEvents, trackExperimentEvent } from '../src/lib/experimentEvents.js';

// Reproducible synthetic evidence. This is not production traffic or conversion data.
const values = new Map();
const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
const counts = { A: 0, B: 0 };
const samples = {};
for (let i = 0; i < 1000; i++) {
  const visitorId = `synthetic-${i}`;
  const variant = assignDiscoveryVariant(visitorId);
  assert.equal(assignDiscoveryVariant(visitorId), variant);
  counts[variant]++;
  samples[variant] ??= { visitorId, variant };
}
assert.ok(counts.A > 0 && counts.B > 0);
for (const sample of Object.values(samples)) {
  const event = { ...sample, experiment: 'discovery-cta-v1', type: 'exposure' };
  trackExperimentEvent(event, storage);
  assert.equal(trackExperimentEvent(event, storage), null);
  trackExperimentEvent({ ...event, type: 'cta_click' }, storage);
}
const targetEnv = {
  VITE_FLAG_MUSIC_REGISTRATION_USERS: 'synthetic-target',
  VITE_FLAG_SAVED_FOOTPRINTS_USERS: 'synthetic-target',
  VITE_FLAG_DISCOVERY_GUIDE_USERS: 'synthetic-target',
};
const enabled = resolveFeatures('synthetic-target', targetEnv);
const excluded = resolveFeatures('synthetic-other', targetEnv);
assert.ok(Object.values(enabled).every(Boolean));
assert.ok(Object.values(excluded).every((value) => value === false));
const output = {
  source: 'synthetic verification; not real user data',
  generatedAt: new Date().toISOString(),
  experiment: 'discovery-cta-v1',
  allocation: { visitors: 1000, counts, repeatedAssignmentsConsistent: true },
  targeting: { included: enabled, excluded },
  exposureDeduplication: 'passed',
  events: readExperimentEvents(storage),
};
mkdirSync('docs/evidence', { recursive: true });
writeFileSync('docs/evidence/week11-experiment-log.json', JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify(output, null, 2));
