import { stableBucket } from './cohort.js';

export const CANARY_STEPS = [1, 10, 50, 100];

export function validReleaseConfig(config) {
  return Boolean(config && config.schemaVersion === 1
    && config.feature === 'discoveryGuide'
    && typeof config.releaseId === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(config.releaseId)
    && Number.isInteger(config.percentage) && config.percentage >= 0 && config.percentage <= 100);
}

export function isCanaryEnabled(visitorId, config) {
  return Boolean(visitorId && validReleaseConfig(config)
    && stableBucket(visitorId, `canary:${config.releaseId}`) < config.percentage);
}
