// Supabase(Auth + PostgREST RPC)를 브라우저 네트워크 단계에서 대체한다. 실제 프로젝트에는 요청하지 않는다.
const BASE = '**/__supabase';

export async function mockSupabase(page, { markers = [], createFootprint = [] } = {}) {
  const calls = { createFootprint: [] };
  const createResponses = [...createFootprint];

  await page.route(`${BASE}/auth/v1/signup`, (route) => route.fulfill({
    json: {
      access_token: 'e2e-access-token', token_type: 'bearer', expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'e2e-refresh-token',
      user: { id: 'e2e-anonymous-user', aud: 'authenticated', role: 'authenticated', is_anonymous: true },
    },
  }));
  await page.route(`${BASE}/rest/v1/rpc/get_footprint_markers`, (route) => route.fulfill({ json: markers }));
  await page.route(`${BASE}/rest/v1/rpc/create_footprint`, (route) => {
    calls.createFootprint.push(route.request().postDataJSON());
    const next = createResponses.shift() ?? { status: 200, json: { id: 'created' } };
    // 'abort' 는 연결 끊김을 흉내 낸다 (fetch 가 TypeError 로 실패 → 앱의 NETWORK 오류).
    return next === 'abort' ? route.abort('internetdisconnected') : route.fulfill(next);
  });
  // 지도 타일은 외부 서비스이므로 막는다. (테스트가 외부 네트워크 상태에 흔들리지 않게)
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
  return calls;
}

/** PostgREST 가 raise exception 'CODE' 를 돌려주는 형식 */
export const serverError = (message) => ({
  status: 400, json: { code: 'P0001', message, details: null, hint: null },
});
