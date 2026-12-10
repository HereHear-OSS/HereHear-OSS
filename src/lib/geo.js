import { POLICY } from '../constants/policy';

/** 평균 지구 반지름(IUGG). 구면 근사라 PostGIS 타원체 거리와 최대 약 0.5% 차이가 날 수 있다. */
export const EARTH_RADIUS_M = 6_371_008.8;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

/**
 * 두 좌표 사이의 대원 거리(미터). Haversine 공식.
 * @param {{lat:number,lng:number}} a
 * @param {{lat:number,lng:number}} b
 * @returns {number}
 */
export function distanceMeters(a, b) {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/** 반경(기본 2,000m) 이하를 포함하는지 */
export function isWithinRadius(a, b, radiusM = POLICY.RADIUS_M) {
  return distanceMeters(a, b) <= radiusM;
}
