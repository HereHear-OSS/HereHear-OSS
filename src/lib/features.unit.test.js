import { describe, expect, it } from 'vitest';
import { isFeatureEnabled, readSwitch, resolveFeatures } from './featureFlags.js';
import { assignDiscoveryVariant, experimentBucket } from './experiments.js';
import { EVENTS_KEY, MAX_EVENTS, VISITOR_KEY, getVisitorId, readExperimentEvents, trackExperimentEvent } from './experimentEvents.js';

function storage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

describe('feature flags', () => {
  it('preserves defaults and rejects unknown or malformed switches', () => {
    expect(Object.values(resolveFeatures('visitor'))).toEqual([true, true, true]);
    expect(isFeatureEnabled('unknown', 'visitor')).toBe(false);
    expect(readSwitch('FALSE')).toBe(false);
    expect(readSwitch('oops')).toBe(false);
  });
  for (const [name, key] of Object.entries({ musicRegistration: 'MUSIC_REGISTRATION', savedFootprints: 'SAVED_FOOTPRINTS', discoveryGuide: 'DISCOVERY_GUIDE' })) {
    it(`${name} honors the kill switch before targeting`, () => {
      const env = { [`VITE_FLAG_${key}`]: 'false', [`VITE_FLAG_${key}_USERS`]: 'alice' };
      expect(isFeatureEnabled(name, 'alice', env)).toBe(false);
    });
    it(`${name} enables only targeted users when a list exists`, () => {
      const env = { [`VITE_FLAG_${key}_USERS`]: ' alice, bob ' };
      expect(isFeatureEnabled(name, 'alice', env)).toBe(true);
      expect(isFeatureEnabled(name, 'bob', env)).toBe(true);
      expect(isFeatureEnabled(name, 'carol', env)).toBe(false);
      expect(isFeatureEnabled(name, undefined, env)).toBe(false);
    });
  }
});

describe('A/B allocation and tracking', () => {
  it('assigns the same visitor consistently and reaches both variants', () => {
    const variants = new Set();
    for (let index = 0; index < 1000; index++) {
      const id = `synthetic-${index}`;
      const variant = assignDiscoveryVariant(id);
      variants.add(variant);
      expect(assignDiscoveryVariant(id)).toBe(variant);
      expect(experimentBucket(id)).toBeGreaterThanOrEqual(0);
      expect(experimentBucket(id)).toBeLessThan(100);
    }
    expect([...variants].sort()).toEqual(['A', 'B']);
  });
  it('does not enroll visitors when the experiment is disabled', () => {
    expect(assignDiscoveryVariant('alice', { VITE_EXPERIMENT_DISCOVERY_ENABLED: 'false' })).toBeNull();
    expect(assignDiscoveryVariant('')).toBeNull();
  });
  it('restores the persisted visitor after reload', () => {
    const store = storage();
    store.setItem(VISITOR_KEY, 'persisted-visitor');
    expect(getVisitorId(store, () => { throw new Error('must not generate'); })).toBe('persisted-visitor');
  });
  it('deduplicates exposures and records clicks with the allocated variant', () => {
    const store = storage();
    const event = { experiment: 'discovery-cta-v1', variant: 'B', visitorId: 'synthetic', type: 'exposure' };
    expect(trackExperimentEvent(event, store)).toMatchObject(event);
    expect(trackExperimentEvent(event, store)).toBeNull();
    trackExperimentEvent({ ...event, type: 'cta_click' }, store);
    expect(readExperimentEvents(store).map(({ type }) => type)).toEqual(['exposure', 'cta_click']);
    expect(readExperimentEvents(store).every(({ variant }) => variant === 'B')).toBe(true);
  });
  it('bounds the log and tolerates corrupt or unavailable storage', () => {
    const store = storage();
    store.setItem(EVENTS_KEY, '{bad json');
    expect(readExperimentEvents(store)).toEqual([]);
    store.setItem(EVENTS_KEY, '[null, 1]');
    expect(readExperimentEvents(store)).toEqual([]);
    const event = { experiment: 'discovery-cta-v1', variant: 'A', visitorId: 'synthetic', type: 'cta_click' };
    for (let i = 0; i < MAX_EVENTS + 5; i++) trackExperimentEvent(event, store);
    expect(readExperimentEvents(store)).toHaveLength(MAX_EVENTS);
    const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    expect(() => trackExperimentEvent(event, blocked)).not.toThrow();
    expect(trackExperimentEvent({ ...event, variant: 'C' }, store)).toBeNull();
  });
});

describe('visitor ID generation', () => {
  it('stores a newly generated visitor ID in browser storage by default', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    const events = await import('./experimentEvents.js');
    expect(events.browserStorage()).toBe(window.localStorage);
    const id = events.getVisitorId(undefined, () => 'generated-visitor');
    expect(id).toBe('generated-visitor');
    expect(window.localStorage.getItem(VISITOR_KEY)).toBe('generated-visitor');
  });

  it('keeps a stable in-memory ID when storage is blocked', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    const events = await import('./experimentEvents.js');
    const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    const newId = vi.fn(() => 'memory-visitor');
    expect(events.getVisitorId(blocked, newId)).toBe('memory-visitor');
    expect(events.getVisitorId(blocked, newId)).toBe('memory-visitor');
    expect(newId).toHaveBeenCalledOnce();
  });
});
