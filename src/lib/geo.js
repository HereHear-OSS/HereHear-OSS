import { POLICY } from '../constants/policy';

/**
 * 두 좌표 사이의 거리(미터). Haversine 공식.
 * @param {{lat:number,lng:number}} a
 * @param {{lat:number,lng:number}} b
 * @returns {number}
 */
export function distanceMeters(a, b) {
  const R = 6371008.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** 반경(기본 2,000m) 이하를 포함하는지 */
export function isWithinRadius(a, b, radiusM = POLICY.RADIUS_M) {
  return distanceMeters(a, b) <= radiusM;
}
