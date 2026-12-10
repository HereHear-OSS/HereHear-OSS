import { beforeEach, describe, expect, test, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useAnonymousSession } from './useAnonymousSession';
import { ensureAnonymousSession } from '../services/authService';

const backend = vi.hoisted(() => ({ configured: true }));
vi.mock('../lib/supabaseClient', () => ({ get isSupabaseConfigured() { return backend.configured; } }));
vi.mock('../services/authService', () => ({ ensureAnonymousSession: vi.fn() }));

beforeEach(() => { backend.configured = true; });

describe('useAnonymousSession', () => {
  test('Supabase 설정이 없으면 로그인하지 않고 바로 화면을 연다', () => {
    backend.configured = false;
    const { result } = renderHook(() => useAnonymousSession());
    expect(result.current).toEqual({ user: null, loading: false, error: null });
    expect(ensureAnonymousSession).not.toHaveBeenCalled();
  });

  test('익명 세션 사용자를 반환한다', async () => {
    ensureAnonymousSession.mockResolvedValue({ id: 'anon' });
    const { result } = renderHook(() => useAnonymousSession());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toEqual({ id: 'anon' });
  });

  test('로그인 실패를 error 로 노출한다', async () => {
    const error = new Error('disabled');
    ensureAnonymousSession.mockRejectedValue(error);
    const { result } = renderHook(() => useAnonymousSession());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(error);
  });
});
