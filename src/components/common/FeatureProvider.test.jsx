import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { FeatureProvider, useFeatures } from './FeatureProvider';
import { VISITOR_KEY } from '../../lib/experimentEvents';
import { isCanaryEnabled } from '../../lib/canary';
import { assignDiscoveryVariant } from '../../lib/experiments';

const config = (percentage) => ({ schemaVersion: 1, releaseId: 'discovery-guide-v1', feature: 'discoveryGuide', percentage });
const visitor = 'provider-visitor';

function Probe() {
  const { flags, variant, visitorId } = useFeatures();
  return <output>{JSON.stringify({ ...flags, variant, visitorId })}</output>;
}
const read = () => JSON.parse(screen.getByRole('status').textContent);

beforeEach(() => {
  window.localStorage.setItem(VISITOR_KEY, visitor);
});

describe('FeatureProvider', () => {
  test('Canary 설정을 읽기 전에는 안내를 숨기고, 100% 설정이면 보여준다', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(config(100)) })));
    render(<FeatureProvider userId="user-1"><Probe /></FeatureProvider>);
    expect(read()).toMatchObject({ musicRegistration: true, savedFootprints: true, discoveryGuide: false, visitorId: visitor });
    await waitFor(() => expect(read().discoveryGuide).toBe(true));
    expect(read().variant).toBe(assignDiscoveryVariant(visitor, { VITE_EXPERIMENT_DISCOVERY_ENABLED: 'true' }));
  });

  test('0% 설정이면 같은 방문자에게도 안내를 숨긴다', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(config(0)) })));
    render(<FeatureProvider><Probe /></FeatureProvider>);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(isCanaryEnabled(visitor, config(0))).toBe(false);
    expect(read().discoveryGuide).toBe(false);
  });

  test('Provider 밖에서 쓰면 명확한 오류를 낸다', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useFeatures())).toThrow('FeatureProvider is required');
  });
});
