import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useReleaseConfig } from './useReleaseConfig';

// 레거시 특성화 테스트: 리팩토링 전 동작을 그대로 고정한다.
const config = (percentage) => ({ schemaVersion: 1, releaseId: 'discovery-guide-v1', feature: 'discoveryGuide', percentage });
const ok = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
let fetchMock;

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.useRealTimers(); });

const flush = () => act(() => vi.advanceTimersByTimeAsync(0));

describe('useReleaseConfig (legacy)', () => {
  test('캐시 없이 설정을 읽어 유효하면 반환한다', async () => {
    fetchMock.mockReturnValue(ok(config(10)));
    const { result } = renderHook(() => useReleaseConfig());
    expect(result.current).toBeNull();
    await flush();
    expect(result.current).toEqual(config(10));
    expect(fetchMock).toHaveBeenCalledWith('/release-config.json', expect.objectContaining({ cache: 'no-store' }));
  });

  test.each([
    ['스키마가 잘못된 설정', () => ok({ percentage: 101 })],
    ['HTTP 오류', () => Promise.resolve({ ok: false })],
    ['네트워크 오류', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('%s은 null 로 닫힌다(fail closed)', async (_label, response) => {
    fetchMock.mockImplementation(response);
    const { result } = renderHook(() => useReleaseConfig());
    await flush();
    expect(result.current).toBeNull();
  });

  test('5초마다 다시 읽어 런타임 변경과 롤백을 반영한다', async () => {
    fetchMock.mockReturnValueOnce(ok(config(100))).mockReturnValueOnce(ok(config(0))).mockReturnValue(ok({}));
    const { result } = renderHook(() => useReleaseConfig());
    await flush();
    expect(result.current.percentage).toBe(100);
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(result.current.percentage).toBe(0);
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(result.current).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  test('3초 안에 응답이 없으면 요청을 중단하고 null 이다', async () => {
    fetchMock.mockReturnValueOnce(ok(config(100))).mockImplementation((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    const { result } = renderHook(() => useReleaseConfig());
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(result.current.percentage).toBe(100);
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(fetchMock.mock.calls[1][1].signal.aborted).toBe(true);
    expect(result.current).toBeNull();
  });

  test('화면을 떠나면 진행 중 요청을 취소하고 더 이상 읽지 않는다', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    const { unmount } = renderHook(() => useReleaseConfig());
    unmount();
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
