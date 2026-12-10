import { expect, test } from '@playwright/test';
import { mockSupabase, serverError } from './support/mockSupabase.js';

// 12주차 E2E 시나리오: 반경 기반 발견 → 중복 등록 안내 → 등록 성공 후 지도 복귀
// Supabase 응답은 mockSupabase 가 대신하고, 반경 판정·오류 변환·화면 이동은 실제 앱 코드가 수행한다.
const CITY_HALL = { latitude: 37.5665, longitude: 126.978, accuracy: 10 };
test.use({ geolocation: CITY_HALL, permissions: ['geolocation'] });

const markers = [
  { id: 'fp-near', song_id: 'song-001', lat: 37.5755, lng: 126.978 }, // 북쪽 약 1.0km
  { id: 'fp-far', song_id: 'song-002', lat: 37.544, lng: 126.978 }, // 남쪽 약 2.5km (모바일 화면 안)
];
// Leaflet CircleMarker 는 SVG path 로 그려진다. 활성=분홍, 비활성=회색 (FootprintMarker.jsx)
const ACTIVE = 'path.leaflet-interactive[stroke="#db2777"]';
const INACTIVE = 'path.leaflet-interactive[stroke="#9ca3af"]';

test('여행자가 반경 안 발자국만 열어보고, 같은 곡 중복 등록 안내 후 다른 곡을 등록한다', async ({ page }) => {
  const calls = await mockSupabase(page, {
    markers,
    createFootprint: [serverError('DUPLICATE_SONG'), { status: 200, json: { id: 'fp-new' } }],
  });

  await test.step('지도: 반경 2km 안/밖 발자국을 구분해 표시한다', async () => {
    await page.goto('/');
    await expect(page.getByText('.env 에 Supabase 설정이 없어요.')).toHaveCount(0);
    await expect(page.locator(ACTIVE)).toHaveCount(1);
    await expect(page.locator(INACTIVE)).toHaveCount(1);
  });

  await test.step('반경 밖 발자국은 접근 제한 안내만 보인다', async () => {
    await page.locator(INACTIVE).click();
    await expect(page.getByRole('alert').filter({ hasText: '반경 2km 안에서만 확인할 수 있어요.' })).toBeVisible();
    await expect(page.getByRole('button', { name: '재생', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '닫기' }).click();
  });

  await test.step('반경 안 발자국은 재생 시트가 열린다', async () => {
    await page.locator(ACTIVE).click();
    await expect(page.getByRole('button', { name: '재생', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '닫기' }).click();
  });

  await test.step('같은 곡을 반경 안에 다시 등록하면 중복 안내를 보고 화면에 머문다', async () => {
    await page.getByRole('navigation').getByRole('link', { name: '등록', exact: true }).click();
    await page.getByRole('combobox').selectOption('song-001');
    await page.getByPlaceholder('이 장소의 기억을 남겨보세요 (1~200자)').fill('  시청 앞에서 들은 노래  ');
    await page.getByRole('button', { name: '현재 위치에 등록', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: '이미 등록된 노래입니다' })).toBeVisible();
    await expect(page).toHaveURL('/register');
    expect(calls.createFootprint[0]).toEqual({
      p_song_id: 'song-001', p_message: '시청 앞에서 들은 노래', p_lat: CITY_HALL.latitude, p_lng: CITY_HALL.longitude,
    });
  });

  await test.step('다른 곡으로 등록에 성공하면 지도 화면으로 돌아온다', async () => {
    await page.getByRole('combobox').selectOption('song-002');
    await page.getByRole('button', { name: '현재 위치에 등록', exact: true }).click();
    await expect(page).toHaveURL('/');
    await expect(page.locator(ACTIVE)).toHaveCount(1);
    expect(calls.createFootprint).toHaveLength(2);
  });
});
