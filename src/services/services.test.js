import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createFootprint, fetchFootprintDetail, fetchMarkers } from './footprintService';
import { fetchMyFavorites, toggleFavorite, toggleLike } from './reactionService';
import { ensureAnonymousSession } from './authService';

// 서비스 계층은 Supabase RPC 호출 인자와 응답 변환만 담당한다.
const client = vi.hoisted(() => ({ rpc: vi.fn(), auth: { getSession: vi.fn(), signInAnonymously: vi.fn() } }));
vi.mock('../lib/supabaseClient', () => ({ requireSupabase: () => client }));

const position = { lat: 37.5665, lng: 126.978 };
const serverError = { message: 'DUPLICATE_SONG', code: 'P0001' };

beforeEach(() => {
  client.rpc.mockReset();
  client.auth.getSession.mockReset();
  client.auth.signInAnonymously.mockReset();
});

describe('footprintService', () => {
  test('마커 목록을 화면용 camelCase 로 바꾼다', async () => {
    client.rpc.mockResolvedValue({ data: [{ id: 'a', song_id: 'song-001', lat: 1, lng: 2, message: '숨김' }], error: null });
    await expect(fetchMarkers()).resolves.toEqual([{ id: 'a', songId: 'song-001', lat: 1, lng: 2 }]);
    expect(client.rpc).toHaveBeenCalledWith('get_footprint_markers');
  });

  test('상세 조회는 서버가 반경을 다시 검사하도록 현재 위치를 보낸다', async () => {
    client.rpc.mockResolvedValue({ data: { message: 'hi' }, error: null });
    await expect(fetchFootprintDetail('a', position)).resolves.toEqual({ message: 'hi' });
    expect(client.rpc).toHaveBeenCalledWith('get_footprint_detail', { p_footprint_id: 'a', p_lat: 37.5665, p_lng: 126.978 });
  });

  test('등록은 곡·메시지·현재 위치를 보낸다', async () => {
    client.rpc.mockResolvedValue({ data: { id: 'new' }, error: null });
    await expect(createFootprint({ songId: 'song-001', message: '메모', position })).resolves.toEqual({ id: 'new' });
    expect(client.rpc).toHaveBeenCalledWith('create_footprint', {
      p_song_id: 'song-001', p_message: '메모', p_lat: 37.5665, p_lng: 126.978,
    });
  });

  test.each([
    ['fetchMarkers', () => fetchMarkers()],
    ['fetchFootprintDetail', () => fetchFootprintDetail('a', position)],
    ['createFootprint', () => createFootprint({ songId: 's', message: 'm', position })],
  ])('%s 는 서버 오류를 그대로 던진다', async (_name, call) => {
    client.rpc.mockResolvedValue({ data: null, error: serverError });
    await expect(call()).rejects.toBe(serverError);
  });
});

describe('reactionService', () => {
  test.each([
    ['toggleLike', toggleLike, 'toggle_like', { active: true, count: 3 }],
    ['toggleFavorite', toggleFavorite, 'toggle_favorite', { active: false }],
  ])('%s 는 발자국 ID 로 토글 RPC 를 호출한다', async (_name, call, rpc, data) => {
    client.rpc.mockResolvedValue({ data, error: null });
    await expect(call('fp-1')).resolves.toEqual(data);
    expect(client.rpc).toHaveBeenCalledWith(rpc, { p_footprint_id: 'fp-1' });
  });

  test('내 즐겨찾기 목록을 읽는다', async () => {
    client.rpc.mockResolvedValue({ data: [{ id: 'fp-1' }], error: null });
    await expect(fetchMyFavorites()).resolves.toEqual([{ id: 'fp-1' }]);
    expect(client.rpc).toHaveBeenCalledWith('get_my_favorites');
  });

  test.each([toggleLike, toggleFavorite, fetchMyFavorites])('%o 는 서버 오류를 던진다', async (call) => {
    client.rpc.mockResolvedValue({ data: null, error: serverError });
    await expect(call('fp-1')).rejects.toBe(serverError);
  });
});

describe('authService', () => {
  test('기존 세션이 있으면 새로 로그인하지 않는다', async () => {
    client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    await expect(ensureAnonymousSession()).resolves.toEqual({ id: 'u1' });
    expect(client.auth.signInAnonymously).not.toHaveBeenCalled();
  });

  test('세션이 없으면 익명 로그인한다', async () => {
    client.auth.getSession.mockResolvedValue({ data: { session: null } });
    client.auth.signInAnonymously.mockResolvedValue({ data: { user: { id: 'anon' } }, error: null });
    await expect(ensureAnonymousSession()).resolves.toEqual({ id: 'anon' });
  });

  test('익명 로그인이 꺼져 있으면 오류를 던진다', async () => {
    const error = new Error('Anonymous sign-ins are disabled');
    client.auth.getSession.mockResolvedValue({ data: { session: null } });
    client.auth.signInAnonymously.mockResolvedValue({ data: {}, error });
    await expect(ensureAnonymousSession()).rejects.toBe(error);
  });
});
