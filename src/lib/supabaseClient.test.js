import { afterEach, describe, expect, test, vi } from 'vitest';

// 모듈 로드 시점의 환경 변수로 클라이언트를 만들므로 매 테스트마다 새로 import 한다.
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn((url, key) => ({ url, key })) }));

async function load(url, key) {
  vi.resetModules();
  vi.stubEnv('VITE_SUPABASE_URL', url);
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', key);
  return import('./supabaseClient');
}

afterEach(() => { vi.unstubAllEnvs(); });

describe('supabaseClient', () => {
  test('URL 과 anon key 가 있으면 클라이언트를 만든다', async () => {
    const module = await load('https://example.supabase.co', 'anon');
    expect(module.isSupabaseConfigured).toBe(true);
    expect(module.requireSupabase()).toEqual({ url: 'https://example.supabase.co', key: 'anon' });
  });

  test.each([['', 'anon'], ['https://example.supabase.co', '']])('설정이 비어 있으면(%s, %s) 사용할 때 안내 오류를 던진다', async (url, key) => {
    const module = await load(url, key);
    expect(module.isSupabaseConfigured).toBe(false);
    expect(module.supabase).toBeNull();
    expect(() => module.requireSupabase()).toThrow('.env.example');
  });
});
