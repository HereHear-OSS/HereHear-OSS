import { beforeEach, describe, expect, test, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useFootprints } from './useFootprints';
import { fetchMarkers } from '../services/footprintService';

// 레거시 특성화 테스트 + TODO(9주) "진입/이탈 시 isActive 갱신" 확인
const backend = vi.hoisted(() => ({ configured: true }));
vi.mock('../lib/supabaseClient', () => ({ get isSupabaseConfigured() { return backend.configured; } }));
vi.mock('../services/footprintService', () => ({ fetchMarkers: vi.fn() }));

const here = { lat: 37.5665, lng: 126.978 };
const near = { id: 'near', songId: 'song-001', lat: 37.5755, lng: 126.978 }; // 북쪽 약 1km
const far = { id: 'far', songId: 'song-002', lat: 37.6, lng: 126.978 }; // 북쪽 약 3.7km

beforeEach(() => { backend.configured = true; });

describe('useFootprints', () => {
  test('Supabase 설정이 없으면 서버를 호출하지 않는다', () => {
    backend.configured = false;
    const { result } = renderHook(() => useFootprints(here));
    expect(result.current.loading).toBe(false);
    expect(result.current.footprints).toEqual([]);
    expect(fetchMarkers).not.toHaveBeenCalled();
  });

  test('반경 2km 안의 발자국만 활성화한다', async () => {
    fetchMarkers.mockResolvedValue([near, far]);
    const { result } = renderHook(() => useFootprints(here));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.footprints.map(({ id, isActive }) => [id, isActive])).toEqual([['near', true], ['far', false]]);
  });

  test('위치가 없으면 모든 발자국이 비활성이다', async () => {
    fetchMarkers.mockResolvedValue([near]);
    const { result } = renderHook(() => useFootprints(null));
    await waitFor(() => expect(result.current.footprints).toHaveLength(1));
    expect(result.current.footprints[0].isActive).toBe(false);
  });

  test('사용자가 이동하면 진입·이탈에 맞게 활성 상태가 바뀐다', async () => {
    fetchMarkers.mockResolvedValue([near, far]);
    const { result, rerender } = renderHook(({ position }) => useFootprints(position), { initialProps: { position: here } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    rerender({ position: { lat: 37.6, lng: 126.978 } });
    expect(result.current.footprints.map(({ isActive }) => isActive)).toEqual([false, true]);
  });

  test('조회 실패는 error 로 노출하고 다시 불러오면 지운다', async () => {
    fetchMarkers.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([near]);
    const { result } = renderHook(() => useFootprints(here));
    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
    await act(() => result.current.reload());
    expect(result.current.error).toBeNull();
    expect(result.current.footprints).toHaveLength(1);
  });
});
