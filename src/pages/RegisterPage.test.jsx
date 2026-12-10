import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import RegisterPage from './RegisterPage';
import { createFootprint } from '../services/footprintService';
import { useGeolocation } from '../hooks/useGeolocation';
import { useFeatures } from '../components/common/FeatureProvider';
import { EVENTS_KEY } from '../lib/experimentEvents';

// 12주차 TDD 사이클 4: 등록 결과 처리 (TODO 7주: 성공 처리, TODO 8주: 서버 오류 표시)
vi.mock('../services/footprintService', () => ({ createFootprint: vi.fn() }));
vi.mock('../hooks/useGeolocation', () => ({ useGeolocation: vi.fn() }));
vi.mock('../components/common/FeatureProvider', () => ({ useFeatures: vi.fn() }));

const freshPosition = () => ({ lat: 37.5665, lng: 126.978, accuracy: 10, timestamp: Date.now() });

function renderAtRegister() {
  render(
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/" element={<h1>지도 화면</h1>} />
        <Route path="/register" element={<RegisterPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function submit(message = ' 바다 앞에서 들은 노래 ') {
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'song-001' } });
  fireEvent.change(screen.getByPlaceholderText(/이 장소의 기억/), { target: { value: message } });
  fireEvent.click(screen.getByRole('button', { name: '현재 위치에 등록' }));
}

beforeEach(() => {
  useFeatures.mockReturnValue({ flags: { musicRegistration: true } });
  useGeolocation.mockReturnValue({ position: freshPosition(), status: 'ready', errorCode: null });
});

describe('RegisterPage 등록 결과', () => {
  test('등록에 성공하면 정리된 메시지로 저장하고 지도 화면으로 이동한다', async () => {
    createFootprint.mockResolvedValue({ id: 'fp-1' });
    renderAtRegister();
    submit();
    expect(await screen.findByRole('heading', { name: '지도 화면' })).toBeInTheDocument();
    expect(createFootprint).toHaveBeenCalledWith({
      songId: 'song-001', message: '바다 앞에서 들은 노래', position: expect.objectContaining({ lat: 37.5665 }),
    });
  });

  test('반경 안에 같은 곡이 있으면 중복 안내를 보여주고 화면에 머문다', async () => {
    createFootprint.mockRejectedValue({ message: 'DUPLICATE_SONG', code: 'P0001' });
    renderAtRegister();
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('이미 등록된 노래입니다');
    expect(screen.getByRole('heading', { name: '현재 위치에 음악 남기기' })).toBeInTheDocument();
  });

  test('네트워크가 끊기면 네트워크 안내를 보여준다', async () => {
    createFootprint.mockRejectedValue(new TypeError('Failed to fetch'));
    renderAtRegister();
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('네트워크 연결을 확인하고 다시 시도해 주세요.');
  });

  test('실패 후 다시 등록에 성공하면 이전 오류가 남지 않는다', async () => {
    createFootprint.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce({ id: 'fp-2' });
    renderAtRegister();
    submit();
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: '현재 위치에 등록' }));
    expect(await screen.findByRole('heading', { name: '지도 화면' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('등록 요청 중에는 버튼을 잠가 중복 제출을 막는다', async () => {
    let resolve;
    createFootprint.mockReturnValue(new Promise((r) => { resolve = r; }));
    renderAtRegister();
    submit();
    const button = screen.getByRole('button', { name: '등록 중…' });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(createFootprint).toHaveBeenCalledTimes(1);
    resolve({ id: 'fp-3' });
    await waitFor(() => expect(screen.getByRole('heading', { name: '지도 화면' })).toBeInTheDocument());
  });

  test('위치가 30초보다 오래되면 서버에 보내지 않고 등록 버튼을 막는다', () => {
    useGeolocation.mockReturnValue({
      position: { ...freshPosition(), timestamp: Date.now() - 31_000 }, status: 'ready', errorCode: null,
    });
    renderAtRegister();
    expect(screen.getByRole('button', { name: '현재 위치에 등록' })).toBeDisabled();
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent('위치 정보가 오래됐어요.');
    expect(createFootprint).not.toHaveBeenCalled();
  });

  test('등록 기능이 꺼져 있으면 준비 중 안내만 보여준다', () => {
    useFeatures.mockReturnValue({ flags: { musicRegistration: false } });
    renderAtRegister();
    expect(screen.getByRole('heading', { name: '음악 등록 준비 중' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});

// 13주차: 핵심 지표(등록 전환율)를 위해 등록 성공을 같은 실험 variant 로 기록한다.
describe('RegisterPage 실험 지표', () => {
  const ownEvents = () => JSON.parse(localStorage.getItem(EVENTS_KEY) ?? '[]');
  beforeEach(() => localStorage.clear());

  test('실험 대상이면 등록 성공 시 register_success 를 variant 와 함께 기록한다', async () => {
    useFeatures.mockReturnValue({ flags: { musicRegistration: true }, visitorId: 'visitor-b', variant: 'B' });
    createFootprint.mockResolvedValue({ id: 'fp-1' });
    renderAtRegister();
    submit();
    await screen.findByRole('heading', { name: '지도 화면' });
    expect(ownEvents()).toEqual([expect.objectContaining({
      experiment: 'discovery-cta-v1', variant: 'B', visitorId: 'visitor-b', type: 'register_success',
    })]);
  });

  test('등록이 실패하거나 실험이 꺼져 있으면 기록하지 않는다', async () => {
    useFeatures.mockReturnValue({ flags: { musicRegistration: true }, visitorId: 'visitor-a', variant: 'A' });
    createFootprint.mockRejectedValue({ message: 'DUPLICATE_SONG', code: 'P0001' });
    renderAtRegister();
    submit();
    await screen.findByRole('alert');
    expect(ownEvents()).toEqual([]);
  });

  test('variant 가 없으면(실험 OFF) 성공해도 기록하지 않는다', async () => {
    useFeatures.mockReturnValue({ flags: { musicRegistration: true }, visitorId: 'visitor-x', variant: null });
    createFootprint.mockResolvedValue({ id: 'fp-2' });
    renderAtRegister();
    submit();
    await screen.findByRole('heading', { name: '지도 화면' });
    expect(ownEvents()).toEqual([]);
  });
});
