import { useEffect, useState } from 'react';
import { validReleaseConfig } from '../lib/canary.js';

export function useReleaseConfig() {
  const [config, setConfig] = useState(null);
  useEffect(() => {
    let disposed = false;
    let next;
    let controller;
    async function refresh() {
      controller = new AbortController();
      const deadline = setTimeout(() => controller.abort(), 3000);
      try {
        const response = await fetch('/release-config.json', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('Release configuration unavailable');
        const value = await response.json();
        if (!validReleaseConfig(value)) throw new Error('Invalid release configuration');
        if (!disposed) setConfig(value);
      } catch {
        // Fail closed for this release; existing registration and saved pages remain available.
        if (!disposed) setConfig(null);
      } finally {
        clearTimeout(deadline);
        if (!disposed) next = setTimeout(refresh, 5000);
      }
    }
    refresh();
    return () => { disposed = true; clearTimeout(next); controller?.abort(); };
  }, []);
  return config;
}
