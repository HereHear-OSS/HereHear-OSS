import { useEffect, useState } from 'react';
import { validReleaseConfig } from '../lib/canary.js';

export const RELEASE_CONFIG_URL = '/release-config.json';
export const RELEASE_CONFIG_TIMEOUT_MS = 3000;
export const RELEASE_CONFIG_POLL_MS = 5000;

/**
 * 런타임 Canary 설정을 한 번 읽는다. 응답 실패·시간 초과·잘못된 설정은 모두 null(fail closed)이다.
 * @param {AbortController} controller 요청 취소용. 시간 초과 시에도 이 컨트롤러로 중단한다.
 */
export async function loadReleaseConfig(controller) {
  const deadline = setTimeout(() => controller.abort(), RELEASE_CONFIG_TIMEOUT_MS);
  try {
    const response = await fetch(RELEASE_CONFIG_URL, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) return null;
    const value = await response.json();
    return validReleaseConfig(value) ? value : null;
  } catch {
    // Fail closed for this release; existing registration and saved pages remain available.
    return null;
  } finally {
    clearTimeout(deadline);
  }
}

export function useReleaseConfig() {
  const [config, setConfig] = useState(null);
  useEffect(() => {
    let disposed = false;
    let next;
    let controller;
    async function refresh() {
      controller = new AbortController(); // 요청마다 새로 만든다: 시간 초과로 중단돼도 다음 폴링은 계속된다.
      const value = await loadReleaseConfig(controller);
      if (disposed) return;
      setConfig(value);
      next = setTimeout(refresh, RELEASE_CONFIG_POLL_MS);
    }
    refresh();
    return () => { disposed = true; clearTimeout(next); controller?.abort(); };
  }, []);
  return config;
}
