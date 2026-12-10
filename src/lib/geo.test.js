import { describe, expect, test } from 'vitest';
import { EARTH_RADIUS_M, distanceMeters, isValidCoordinate, isWithinRadius } from './geo';

// 6주차 TODO → 12주차 TDD 사이클 1: 두 좌표 사이 거리(Haversine)
const SEOUL_CITY_HALL = { lat: 37.5665, lng: 126.978 };
const BUSAN_STATION = { lat: 35.1151, lng: 129.0422 };

describe('distanceMeters', () => {
  test('같은 좌표의 거리는 0m', () => {
    expect(distanceMeters(SEOUL_CITY_HALL, SEOUL_CITY_HALL)).toBe(0);
  });

  test('적도에서 위도 1도는 약 111,195m', () => {
    expect(distanceMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111_195, -1);
  });

  test('고위도에서는 같은 경도 차이라도 거리가 짧아진다', () => {
    const equator = distanceMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 1 });
    const seoul = distanceMeters({ lat: 37.5, lng: 0 }, { lat: 37.5, lng: 1 });
    expect(seoul).toBeCloseTo(equator * Math.cos((37.5 * Math.PI) / 180), -1);
  });

  test('서울시청–부산역 거리는 독립적인 평면 근사값과 0.5% 이내로 일치한다', () => {
    // 등장방형 근사: 위도 2.4514° ≈ 272.6km, 경도 2.0642° × cos(36.34°) ≈ 184.9km → 약 329.4km
    const meanLat = ((SEOUL_CITY_HALL.lat + BUSAN_STATION.lat) / 2) * (Math.PI / 180);
    const dy = (SEOUL_CITY_HALL.lat - BUSAN_STATION.lat) * 111_195;
    const dx = (SEOUL_CITY_HALL.lng - BUSAN_STATION.lng) * 111_195 * Math.cos(meanLat);
    const approx = Math.hypot(dx, dy);
    expect(Math.abs(distanceMeters(SEOUL_CITY_HALL, BUSAN_STATION) - approx) / approx).toBeLessThan(0.005);
  });

  test('출발지와 도착지를 바꿔도 거리가 같다', () => {
    expect(distanceMeters(BUSAN_STATION, SEOUL_CITY_HALL))
      .toBe(distanceMeters(SEOUL_CITY_HALL, BUSAN_STATION));
  });

  test('날짜 변경선을 넘는 두 점은 짧은 쪽 거리로 계산한다', () => {
    expect(distanceMeters({ lat: 0, lng: 179.9 }, { lat: 0, lng: -179.9 })).toBeCloseTo(22_239, -1);
  });
});

// 12주차 TDD 사이클 2: 반경 판정 (제안서 8장 경계 테스트)
// 북쪽으로 meters 만큼 떨어진 좌표. 위도 방향 이동은 대원 거리와 정확히 같다.
const north = (origin, meters) => ({ lat: origin.lat + (meters / EARTH_RADIUS_M) * (180 / Math.PI), lng: origin.lng });

describe('isWithinRadius', () => {
  test('2km 바로 안쪽(1,999m) 좌표는 반경 안이다', () => {
    expect(isWithinRadius(SEOUL_CITY_HALL, north(SEOUL_CITY_HALL, 1_999))).toBe(true);
  });

  test('2km 바로 바깥쪽(2,001m) 좌표는 반경 밖이다', () => {
    expect(isWithinRadius(SEOUL_CITY_HALL, north(SEOUL_CITY_HALL, 2_001))).toBe(false);
  });

  test('정확히 경계 거리인 좌표는 포함한다', () => {
    const edge = north(SEOUL_CITY_HALL, 2_000);
    expect(isWithinRadius(SEOUL_CITY_HALL, edge, distanceMeters(SEOUL_CITY_HALL, edge))).toBe(true);
  });

  test('반경을 지정하지 않으면 정책 반경 2,000m를 쓴다', () => {
    const point = north(SEOUL_CITY_HALL, 1_500);
    expect(isWithinRadius(SEOUL_CITY_HALL, point)).toBe(true);
    expect(isWithinRadius(SEOUL_CITY_HALL, point, 1_000)).toBe(false);
  });

  test.each([
    ['현재 위치 없음', null, SEOUL_CITY_HALL],
    ['대상 좌표 없음', SEOUL_CITY_HALL, undefined],
    ['위도가 숫자가 아님', { lat: '37.5', lng: 126.9 }, { lat: 37.5, lng: 126.9 }],
    ['NaN 좌표', { lat: Number.NaN, lng: 126.9 }, SEOUL_CITY_HALL],
    ['위도 범위 초과', { lat: 91, lng: 126.978 }, { lat: 91, lng: 126.978 }],
    ['경도 범위 초과', { lat: 37.5, lng: 181 }, { lat: 37.5, lng: 181 }],
  ])('%s이면 예외 없이 반경 밖으로 처리한다', (_label, a, b) => {
    expect(() => isWithinRadius(a, b)).not.toThrow();
    expect(isWithinRadius(a, b)).toBe(false);
  });
});

describe('isValidCoordinate', () => {
  test('경계값 ±90°, ±180°는 유효하다', () => {
    expect(isValidCoordinate({ lat: 90, lng: 180 })).toBe(true);
    expect(isValidCoordinate({ lat: -90, lng: -180 })).toBe(true);
  });

  test.each([null, {}, { lat: Infinity, lng: 0 }, { lat: 0, lng: '1' }])('%o는 유효하지 않다', (point) => {
    expect(isValidCoordinate(point)).toBe(false);
  });
});
