import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useGeolocation } from './useGeolocation';
import { ERROR_CODES } from '../constants/errors';

// 레거시 특성화 테스트: 리팩토링 전 동작을 그대로 고정한다.
const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;
let geolocation;

function installGeolocation() {
  geolocation = { watchPosition: vi.fn(() => 42), clearWatch: vi.fn() };
  Object.defineProperty(navigator, 'geolocation', { value: geolocation, configurable: true });
}
const emitSuccess = (coords, timestamp = 1_700_000_000_000) =>
  act(() => geolocation.watchPosition.mock.calls[0][0]({ coords, timestamp }));
const emitError = (code) =>
  act(() => geolocation.watchPosition.mock.calls[0][1]({ code, PERMISSION_DENIED }));

beforeEach(installGeolocation);
afterEach(() => {
  cleanup(); // 언마운트(clearWatch)가 geolocation 제거보다 먼저 일어나야 한다.
  delete navigator.geolocation;
});

describe('useGeolocation (legacy)', () => {
  test('측정 전에는 pending 이다', () => {
    const { result } = renderHook(() => useGeolocation());
    expect(result.current).toEqual({ position: null, status: 'pending', errorCode: null });
  });

  test('고정밀·캐시 없음·15초 제한으로 위치를 구독한다', () => {
    renderHook(() => useGeolocation());
    expect(geolocation.watchPosition).toHaveBeenCalledWith(
      expect.any(Function), expect.any(Function), { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
    );
  });

  test('측정값을 앱 위치 형식으로 바꾼다', () => {
    const { result } = renderHook(() => useGeolocation());
    emitSuccess({ latitude: 37.1, longitude: 127.2, accuracy: 12, altitude: 5 }, 123);
    expect(result.current).toEqual({
      position: { lat: 37.1, lng: 127.2, accuracy: 12, timestamp: 123 }, status: 'ready', errorCode: null,
    });
  });

  test('권한 거부는 LOCATION_DENIED', () => {
    const { result } = renderHook(() => useGeolocation());
    emitError(PERMISSION_DENIED);
    expect(result.current.status).toBe('error');
    expect(result.current.errorCode).toBe(ERROR_CODES.LOCATION_DENIED);
  });

  test('그 밖의 측정 실패는 LOCATION_UNAVAILABLE 이며 마지막 위치는 유지한다', () => {
    const { result } = renderHook(() => useGeolocation());
    emitSuccess({ latitude: 37.1, longitude: 127.2, accuracy: 12 });
    emitError(POSITION_UNAVAILABLE);
    expect(result.current.errorCode).toBe(ERROR_CODES.LOCATION_UNAVAILABLE);
    expect(result.current.position).not.toBeNull();
  });

  test('오류 뒤 측정에 성공하면 오류를 지운다', () => {
    const { result } = renderHook(() => useGeolocation());
    emitError(POSITION_UNAVAILABLE);
    emitSuccess({ latitude: 37.1, longitude: 127.2, accuracy: 12 });
    expect(result.current.status).toBe('ready');
    expect(result.current.errorCode).toBeNull();
  });

  test('화면을 떠나면 구독을 해제한다', () => {
    const { unmount } = renderHook(() => useGeolocation());
    unmount();
    expect(geolocation.clearWatch).toHaveBeenCalledWith(42);
  });

  test('위치 API가 없는 브라우저는 LOCATION_UNAVAILABLE', () => {
    delete navigator.geolocation;
    const { result } = renderHook(() => useGeolocation());
    expect(result.current).toEqual({ position: null, status: 'error', errorCode: ERROR_CODES.LOCATION_UNAVAILABLE });
  });
});
