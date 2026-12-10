import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    // e2e(Playwright)와 node:test 파일은 vitest가 건드리지 않도록 src 단위 테스트만 지정
    include: ['src/**/*.test.{js,jsx}'],
    // 순수 함수도 DOM 컴포넌트와 같은 환경에서 실행한다. (localStorage·Audio 등 브라우저 API 대체)
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    restoreMocks: true,
    // Node 25+의 내장 localStorage가 jsdom 구현을 가리지 않도록 테스트 워커에서만 끈다.
    poolOptions: { forks: { execArgv: ['--no-experimental-webstorage'] } },
    coverage: {
      provider: 'v8',
      // 테스트가 없는 파일도 0%로 집계되도록 애플리케이션 소스 전체를 대상으로 한다.
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/**/*.test.{js,jsx}', 'src/test/**', 'src/main.jsx'],
      reporter: ['text', 'json-summary', 'html'],
      reportsDirectory: 'coverage',
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
});
