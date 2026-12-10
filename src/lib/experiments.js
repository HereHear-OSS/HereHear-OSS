import { readSwitch } from './featureFlags.js';
import { stableBucket } from './cohort.js';

export const DISCOVERY_EXPERIMENT = 'discovery-cta-v1';

// A versioned experiment salt and stable visitor ID keep allocation stable across reloads.
export function experimentBucket(visitorId, experimentId = DISCOVERY_EXPERIMENT) {
  return stableBucket(visitorId, experimentId);
}

export function assignDiscoveryVariant(visitorId, env = {}) {
  if (!visitorId || !readSwitch(env.VITE_EXPERIMENT_DISCOVERY_ENABLED)) return null;
  return experimentBucket(visitorId) < 50 ? 'A' : 'B';
}
