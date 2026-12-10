import { defineConfig, devices } from '@playwright/test';

// 위치 권한·좌표를 흉내 내려면 context 옵션(geolocation, permissions)을 사용한다.
const OFFLINE_PORT = 5173;
const MOCKED_BACKEND_PORT = 5174;
// 같은 출처 경로를 Supabase 주소로 쓰고 테스트가 page.route 로 응답한다. (CORS 없음, 실제 서버 호출 없음)
export const MOCK_SUPABASE_PATH = '/__supabase';

const flagEnv = {
  VITE_FLAG_MUSIC_REGISTRATION: process.env.VITE_FLAG_MUSIC_REGISTRATION ?? 'true',
  VITE_FLAG_SAVED_FOOTPRINTS: process.env.VITE_FLAG_SAVED_FOOTPRINTS ?? 'true',
  VITE_FLAG_DISCOVERY_GUIDE: process.env.VITE_FLAG_DISCOVERY_GUIDE ?? 'true',
  VITE_FLAG_MUSIC_REGISTRATION_USERS: '',
  VITE_FLAG_SAVED_FOOTPRINTS_USERS: '',
  VITE_FLAG_DISCOVERY_GUIDE_USERS: '',
  VITE_EXPERIMENT_DISCOVERY_ENABLED: 'true',
};

const devServer = (port, env) => ({
  command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
  url: `http://127.0.0.1:${port}`,
  // Always start an isolated server; never reuse a developer's server with real credentials.
  reuseExistingServer: false,
  env: { ...flagEnv, ...env },
});

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: 'test-results',
  use: {
    ...devices['Pixel 7'], // 모바일 화면 기준
    browserName: 'chromium',
    // 실패한 테스트만 마지막 화면 스크린샷과 trace 를 남긴다. CI 가 test-results/ 를 아티팩트로 올린다.
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'offline',
      testIgnore: ['**/discovery.spec.js', '**/personas.spec.js', '**/*.demo.spec.js'],
      use: { baseURL: `http://127.0.0.1:${OFFLINE_PORT}` },
    },
    {
      name: 'mocked-backend',
      testMatch: ['**/discovery.spec.js', '**/personas.spec.js', '**/*.demo.spec.js'],
      use: { baseURL: `http://127.0.0.1:${MOCKED_BACKEND_PORT}` },
    },
  ],
  webServer: [
    devServer(OFFLINE_PORT, { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }),
    devServer(MOCKED_BACKEND_PORT, {
      VITE_SUPABASE_URL: `http://127.0.0.1:${MOCKED_BACKEND_PORT}${MOCK_SUPABASE_PATH}`,
      VITE_SUPABASE_ANON_KEY: 'e2e-public-anon-key',
    }),
  ],
});
