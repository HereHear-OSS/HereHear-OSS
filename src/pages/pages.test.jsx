import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import MapPage from './MapPage';
import SavedPage from './SavedPage';
import { useAnonymousSession } from '../hooks/useAnonymousSession';
import { useGeolocation } from '../hooks/useGeolocation';
import { fetchMarkers } from '../services/footprintService';
import { useFeatures } from '../components/common/FeatureProvider';

vi.mock('react-leaflet', () => import('../test/leafletStub'));
const backend = vi.hoisted(() => ({ configured: true }));
vi.mock('../lib/supabaseClient', () => ({ get isSupabaseConfigured() { return backend.configured; } }));
vi.mock('../services/footprintService', () => ({ fetchMarkers: vi.fn(), createFootprint: vi.fn() }));
vi.mock('../hooks/useAnonymousSession', () => ({ useAnonymousSession: vi.fn() }));
vi.mock('../hooks/useGeolocation', () => ({ useGeolocation: vi.fn() }));
vi.mock('../components/common/FeatureProvider', () => ({
  FeatureProvider: ({ children }) => children,
  useFeatures: vi.fn(),
}));

const allOn = { musicRegistration: true, savedFootprints: true, discoveryGuide: true };
const here = { lat: 37.5665, lng: 126.978, accuracy: 10 };

beforeEach(() => {
  backend.configured = true;
  useFeatures.mockReturnValue({ flags: allOn, visitorId: 'v', variant: 'A' });
  useGeolocation.mockReturnValue({ position: { ...here, timestamp: Date.now() }, status: 'ready', errorCode: null });
  useAnonymousSession.mockReturnValue({ user: { id: 'u' }, loading: false, error: null });
  fetchMarkers.mockResolvedValue([
    { id: 'near', songId: 'song-001', lat: 37.5755, lng: 126.978 }, // 약 1km
    { id: 'far', songId: 'song-002', lat: 37.6, lng: 126.978 }, // 약 3.7km
  ]);
});

describe('MapPage 발견 흐름', () => {
  const markers = async () => {
    render(<MemoryRouter><MapPage /></MemoryRouter>);
    // 현재 위치 마커 + 서버에서 불러온 발자국 2개
    await waitFor(() => expect(screen.getAllByTestId('circle')).toHaveLength(3));
    const [, near, far] = screen.getAllByTestId('circle');
    return { near, far };
  };

  test('반경 안 발자국을 고르면 재생 시트가 열리고 닫을 수 있다', async () => {
    const { near } = await markers();
    expect(near).toHaveAttribute('data-color', '#db2777');
    fireEvent.click(near);
    expect(screen.getByRole('button', { name: '재생' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '재생' }));
    fireEvent.click(screen.getByRole('button', { name: '좋아요' }));
    fireEvent.click(screen.getByRole('button', { name: '즐겨찾기' }));
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('button', { name: '재생' })).not.toBeInTheDocument();
  });

  test('반경 밖 발자국은 접근 제한 안내만 보여준다', async () => {
    const { far } = await markers();
    expect(far).toHaveAttribute('data-color', '#9ca3af');
    fireEvent.click(far);
    expect(screen.getByRole('alert')).toHaveTextContent('반경 2km 안에서만 확인할 수 있어요.');
  });
});

describe('SavedPage', () => {
  test('저장 목록을 보여준다', () => {
    render(<SavedPage />);
    expect(screen.getByRole('heading', { name: '저장한 발자국' })).toBeInTheDocument();
  });

  test('기능이 꺼지면 준비 중 안내', () => {
    useFeatures.mockReturnValue({ flags: { ...allOn, savedFootprints: false } });
    render(<SavedPage />);
    expect(screen.getByRole('heading', { name: '저장 목록 준비 중' })).toBeInTheDocument();
  });
});

describe('App', () => {
  const renderApp = (path = '/') => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);

  test('세션을 준비하는 동안 로딩을 보여준다', () => {
    useAnonymousSession.mockReturnValue({ user: null, loading: true, error: null });
    renderApp();
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument();
    expect(screen.getByRole('navigation')).toBeInTheDocument();
  });

  test('Supabase 설정이 없으면 설정 안내를, 세션 실패면 세션 오류를 보여준다', () => {
    backend.configured = false;
    useAnonymousSession.mockReturnValue({ user: null, loading: false, error: new Error('x') });
    renderApp('/saved');
    const alerts = screen.getAllByRole('alert').map((alert) => alert.textContent);
    expect(alerts).toEqual(expect.arrayContaining([expect.stringContaining('.env 에 Supabase 설정이 없어요.'), expect.stringContaining('익명 세션을 만들지 못했어요.')]));
    expect(screen.getByRole('heading', { name: '저장한 발자국' })).toBeInTheDocument();
  });

  test('메뉴로 등록 화면에 이동한다', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('link', { name: '등록' }));
    expect(await screen.findByRole('heading', { name: '현재 위치에 음악 남기기' })).toBeInTheDocument();
  });
});
