import { useEffect, useState } from 'react';
import { ERROR_CODES } from '../constants/errors';
import { GEOLOCATION_OPTIONS, toAppPosition, toLocationErrorCode } from '../lib/location';

/**
 * watchPosition 으로 위치를 계속 갱신한다.
 * @returns {{
 *   position: {lat:number,lng:number,accuracy:number,timestamp:number}|null,
 *   status: 'pending'|'ready'|'error',
 *   errorCode: string|null
 * }}
 *
 * TODO(6주): 오래된 측정값 처리(주기적 재검사), 재측정(retry) 함수 제공
 */
export function useGeolocation() {
  const [state, setState] = useState({ position: null, status: 'pending', errorCode: null });

  useEffect(() => {
    const geolocation = navigator.geolocation;
    if (!geolocation) {
      setState({ position: null, status: 'error', errorCode: ERROR_CODES.LOCATION_UNAVAILABLE });
      return undefined;
    }

    const watchId = geolocation.watchPosition(
      (pos) => setState({ position: toAppPosition(pos), status: 'ready', errorCode: null }),
      // 측정 실패 시에도 마지막 위치는 유지한다. (사용 가능 여부는 checkPositionUsable 이 판단)
      (err) => setState((prev) => ({ ...prev, status: 'error', errorCode: toLocationErrorCode(err) })),
      GEOLOCATION_OPTIONS,
    );
    return () => geolocation.clearWatch(watchId);
  }, []);

  return state;
}
