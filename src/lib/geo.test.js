import { describe, expect, test } from 'vitest';
import { distanceMeters } from './geo';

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
