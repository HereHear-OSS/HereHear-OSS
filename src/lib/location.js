import { POLICY } from '../constants/policy';
import { ERROR_CODES } from '../constants/errors';

/**
 * 위치 측정값이 등록/새 재생에 쓸 수 있는지 검사한다.
 * @param {{lat:number,lng:number,accuracy:number,timestamp:number}|null} position
 * @param {number} now Date.now() (테스트에서 주입 가능)
 * @returns {{ok:true}|{ok:false,code:string}}
 */
export function checkPositionUsable(position, now = Date.now()) {
  if (!position) return { ok: false, code: ERROR_CODES.LOCATION_UNAVAILABLE };
  if (now - position.timestamp > POLICY.MAX_LOCATION_AGE_MS) {
    return { ok: false, code: ERROR_CODES.LOCATION_STALE };
  }
  if (position.accuracy > POLICY.MAX_ACCURACY_M) {
    return { ok: false, code: ERROR_CODES.LOCATION_INACCURATE };
  }
  return { ok: true };
}

/** watchPosition 옵션: 고정밀, 캐시된 측정값 사용 안 함, 15초 제한 */
export const GEOLOCATION_OPTIONS = Object.freeze({ enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 });

/** GeolocationPosition → 앱 위치 형식 */
export function toAppPosition({ coords, timestamp }) {
  return { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy, timestamp };
}

/** GeolocationPositionError → ERROR_CODES (권한 거부만 구분, 나머지는 측정 실패) */
export function toLocationErrorCode(error) {
  return error.code === error.PERMISSION_DENIED ? ERROR_CODES.LOCATION_DENIED : ERROR_CODES.LOCATION_UNAVAILABLE;
}
