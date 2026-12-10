import { createContext, useContext, useMemo, useState } from 'react';
import { resolveFeatures } from '../../lib/featureFlags.js';
import { assignDiscoveryVariant } from '../../lib/experiments.js';
import { getVisitorId } from '../../lib/experimentEvents.js';
import { useReleaseConfig } from '../../hooks/useReleaseConfig.js';
import { isCanaryEnabled } from '../../lib/canary.js';

const FeatureContext = createContext(null);

export function FeatureProvider({ userId, children }) {
  const [visitorId] = useState(() => getVisitorId());
  const releaseConfig = useReleaseConfig();
  const value = useMemo(() => {
    const flags = resolveFeatures(userId || visitorId, import.meta.env);
    flags.discoveryGuide = flags.discoveryGuide && isCanaryEnabled(visitorId, releaseConfig);
    return {
      visitorId,
      // Flag targeting uses Supabase ID; canary and A/B cohorts use the stable visitor ID.
      flags,
      variant: assignDiscoveryVariant(visitorId, import.meta.env),
    };
  }, [userId, visitorId, releaseConfig]);
  return <FeatureContext.Provider value={value}>{children}</FeatureContext.Provider>;
}

export function useFeatures() {
  const value = useContext(FeatureContext);
  if (!value) throw new Error('FeatureProvider is required');
  return value;
}
