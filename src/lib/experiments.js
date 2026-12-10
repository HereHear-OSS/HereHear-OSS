import { readSwitch } from './featureFlags.js';

export const DISCOVERY_EXPERIMENT = 'discovery-cta-v1';

// A versioned experiment salt and stable visitor ID keep allocation stable across reloads.
export function experimentBucket(visitorId, experimentId = DISCOVERY_EXPERIMENT) {
  let hash = 2166136261;
  for (const character of `${experimentId}:${visitorId}`) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0;
  }
  return hash % 100;
}

export function assignDiscoveryVariant(visitorId, env = {}) {
  if (!visitorId || !readSwitch(env.VITE_EXPERIMENT_DISCOVERY_ENABLED)) return null;
  return experimentBucket(visitorId) < 50 ? 'A' : 'B';
}
