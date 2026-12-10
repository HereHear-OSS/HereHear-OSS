import { describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ErrorBanner from './common/ErrorBanner';
import LocationStatus from './common/LocationStatus';
import BottomNav from './common/BottomNav';
import DiscoveryGuide from './common/DiscoveryGuide';
import SavedList from './saved/SavedList';
import FootprintSheet from './sheet/FootprintSheet';
import MapView from './map/MapView';
import { useFeatures } from './common/FeatureProvider';
import { readExperimentEvents } from '../lib/experimentEvents';
import { ERROR_CODES, toErrorMessage } from '../constants/errors';
import { DEFAULT_MAP_CENTER } from '../constants/policy';
import { findSong } from '../data/songCatalog';

vi.mock('react-leaflet', () => import('../test/leafletStub'));
vi.mock('./common/FeatureProvider', () => ({ useFeatures: vi.fn() }));

const allOn = { musicRegistration: true, savedFootprints: true, discoveryGuide: true };
const now = Date.now();

describe('ErrorBanner', () => {
  test('코드도 메시지도 없으면 아무것도 그리지 않는다', () => {
    const { container } = render(<ErrorBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  test('코드를 사용자 메시지로 바꾸고 다시 시도 버튼을 연결한다', () => {
    const onRetry = vi.fn();
    render(<ErrorBanner code={ERROR_CODES.NETWORK} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('네트워크 연결을 확인');
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  test('직접 준 메시지가 코드보다 우선하고, 모르는 코드는 일반 오류로 보인다', () => {
    render(<ErrorBanner code="NOPE" message="직접 메시지" />);
    expect(screen.getByRole('alert')).toHaveTextContent('직접 메시지');
    expect(toErrorMessage('NOPE')).toBe('알 수 없는 오류가 발생했어요.');
  });
});

describe('LocationStatus', () => {
  test('측정 중 안내', () => {
    render(<LocationStatus status="pending" />);
    expect(screen.getByText('위치 확인 중…')).toBeInTheDocument();
  });

  test('측정 오류 코드를 보여준다', () => {
    render(<LocationStatus status="error" errorCode={ERROR_CODES.LOCATION_DENIED} />);
    expect(screen.getByRole('alert')).toHaveTextContent('위치 권한이 필요해요.');
  });

  test('부정확한 위치는 정확도 안내를 보여준다', () => {
    render(<LocationStatus status="ready" position={{ lat: 1, lng: 1, accuracy: 150, timestamp: now }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('위치 정확도가 낮아요.');
  });

  test('쓸 수 있는 위치면 아무것도 보여주지 않는다', () => {
    const { container } = render(<LocationStatus status="ready" position={{ lat: 1, lng: 1, accuracy: 5, timestamp: now }} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('BottomNav', () => {
  const links = () => screen.getAllByRole('link').map((link) => link.textContent);

  test('켜진 기능의 메뉴만 보여준다', () => {
    useFeatures.mockReturnValue({ flags: allOn });
    const { unmount } = render(<MemoryRouter><BottomNav /></MemoryRouter>);
    expect(links()).toEqual(['지도', '등록', '저장']);
    unmount();
    useFeatures.mockReturnValue({ flags: { ...allOn, musicRegistration: false, savedFootprints: false } });
    render(<MemoryRouter><BottomNav /></MemoryRouter>);
    expect(links()).toEqual(['지도']);
  });
});

describe('DiscoveryGuide', () => {
  const renderGuide = (features) => {
    useFeatures.mockReturnValue({ visitorId: 'v1', variant: 'B', ...features });
    return render(<MemoryRouter><DiscoveryGuide /></MemoryRouter>);
  };

  test('B 안은 노출과 클릭을 기록한다', () => {
    renderGuide({ flags: allOn });
    fireEvent.click(screen.getByRole('link', { name: '이 장소에 첫 음악 남기기' }));
    expect(readExperimentEvents().map(({ type, variant }) => [type, variant])).toEqual([['exposure', 'B'], ['cta_click', 'B']]);
  });

  test('실험에서 빠진 방문자는 기본 문구를 보고 기록되지 않는다', () => {
    renderGuide({ flags: allOn, variant: null });
    fireEvent.click(screen.getByRole('link', { name: '음악 남기기' }));
    expect(readExperimentEvents()).toEqual([]);
  });

  test('등록 기능이 꺼지면 안내도 숨긴다', () => {
    const { container } = renderGuide({ flags: { ...allOn, musicRegistration: false } });
    expect(container).toBeEmptyDOMElement();
    expect(readExperimentEvents()).toEqual([]);
  });
});

describe('SavedList', () => {
  test('비어 있으면 안내 문구', () => {
    render(<SavedList />);
    expect(screen.getByText('저장한 발자국이 아직 없어요.')).toBeInTheDocument();
  });

  test('반경 안의 항목만 다시 재생할 수 있다', () => {
    const onPlay = vi.fn();
    render(<SavedList items={[{ id: 'in' }, { id: 'out' }]} canPlayId={(id) => id === 'in'} onPlay={onPlay} />);
    const [inside, outside] = screen.getAllByRole('button', { name: '재생' });
    expect(outside).toBeDisabled();
    fireEvent.click(inside);
    expect(onPlay).toHaveBeenCalledWith({ id: 'in' });
  });
});

describe('FootprintSheet', () => {
  const handlers = () => ({ onPlay: vi.fn(), onStop: vi.fn(), onToggleLike: vi.fn(), onToggleFavorite: vi.fn(), onClose: vi.fn() });

  test('선택한 발자국이 없으면 그리지 않는다', () => {
    const { container } = render(<FootprintSheet footprint={null} {...handlers()} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('반경 밖이면 접근 제한만 안내한다', () => {
    render(<FootprintSheet footprint={{ id: 'a', isActive: false }} {...handlers()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('반경 2km 안에서만');
    expect(screen.queryByRole('button', { name: '재생' })).not.toBeInTheDocument();
  });

  test('반경 안에서는 재생·좋아요·즐겨찾기·닫기를 연결한다', () => {
    const h = handlers();
    const { rerender } = render(<FootprintSheet footprint={{ id: 'a', isActive: true }} playing={false} {...h} />);
    for (const name of ['재생', '좋아요', '즐겨찾기', '닫기']) fireEvent.click(screen.getByRole('button', { name }));
    rerender(<FootprintSheet footprint={{ id: 'a', isActive: true }} playing {...h} />);
    fireEvent.click(screen.getByRole('button', { name: '정지' }));
    for (const fn of Object.values(h)) expect(fn).toHaveBeenCalledOnce();
  });
});

describe('MapView', () => {
  const footprints = [
    { id: 'a', lat: 37.57, lng: 126.98, isActive: true },
    { id: 'b', lat: 37.6, lng: 126.98, isActive: false },
  ];

  test('위치가 없으면 기본 중심을 쓰고 현재 위치 마커를 그리지 않는다', () => {
    render(<MapView position={null} footprints={[]} onSelectFootprint={vi.fn()} />);
    expect(screen.getByTestId('map')).toHaveAttribute('data-center', DEFAULT_MAP_CENTER.join(','));
    expect(screen.queryByTestId('circle')).not.toBeInTheDocument();
    expect(screen.getByText(/OpenStreetMap/)).toBeInTheDocument();
  });

  test('현재 위치와 발자국을 활성/선택 상태에 맞게 그리고 선택을 알린다', () => {
    const onSelect = vi.fn();
    render(<MapView position={{ lat: 37.56, lng: 126.97 }} footprints={footprints} selectedId="a" onSelectFootprint={onSelect} />);
    const [me, active, inactive] = screen.getAllByTestId('circle');
    expect(me).toHaveAttribute('data-color', '#2563eb');
    expect(active).toHaveAttribute('data-color', '#db2777');
    expect(active).toHaveAttribute('data-radius', '12');
    expect(inactive).toHaveAttribute('data-color', '#9ca3af');
    expect(inactive).toHaveAttribute('data-radius', '9');
    fireEvent.click(inactive);
    expect(onSelect).toHaveBeenCalledWith(footprints[1]);
  });
});

test('곡 카탈로그에서 ID 로 곡을 찾고 없으면 null', () => {
  expect(findSong('song-001')).toMatchObject({ audioUrl: '/audio/sample-01.mp3' });
  expect(findSong('missing')).toBeNull();
});
