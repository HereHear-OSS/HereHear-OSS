import { createContext, useContext, useMemo, useState } from 'react';
import { resolveFeatures } from '../../lib/featureFlags.js';
import { assignDiscoveryVariant } from '../../lib/experiments.js';
import { getVisitorId } from '../../lib/experimentEvents.js';

const FeatureContext = createContext(null);

export function FeatureProvider({ userId, children }) {
  const [visitorId] = useState(() => getVisitorId());
  const value = useMemo(() => ({
    visitorId,
    // Authenticated Supabase ID when available; otherwise use the browser visitor ID.
    flags: resolveFeatures(userId || visitorId, import.meta.env),
    variant: assignDiscoveryVariant(visitorId, import.meta.env),
  }), [userId, visitorId]);
  return <FeatureContext.Provider value={value}>{children}</FeatureContext.Provider>;
}

export function useFeatures() {
  const value = useContext(FeatureContext);
  if (!value) throw new Error('FeatureProvider is required');
  return value;
}
