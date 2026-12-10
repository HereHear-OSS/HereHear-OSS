import { beforeEach, describe, expect, test, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useAudioPlayer } from './useAudioPlayer';
import { ERROR_CODES } from '../constants/errors';

// 12주차 TDD 사이클 5: 재생 종료/재생 중 오류 처리 (TODO 10주)
class FakeAudio extends EventTarget {
  static instances = [];
  static playResult = () => Promise.resolve();
  constructor(src) {
    super();
    this.src = src;
    this.pause = vi.fn();
    FakeAudio.instances.push(this);
  }
  play() { return FakeAudio.playResult(); }
}

beforeEach(() => {
  FakeAudio.instances = [];
  FakeAudio.playResult = () => Promise.resolve();
  vi.stubGlobal('Audio', FakeAudio);
});

const setup = (canPlay = true) => renderHook(({ canPlay: value }) => useAudioPlayer(value), { initialProps: { canPlay } });

describe('useAudioPlayer', () => {
  test('반경 안에서 재생하면 재생 중인 곡을 기록한다', async () => {
    const { result } = setup();
    await act(() => result.current.play('/audio/a.mp3'));
    expect(FakeAudio.instances[0].src).toBe('/audio/a.mp3');
    expect(result.current.playingUrl).toBe('/audio/a.mp3');
    expect(result.current.errorCode).toBeNull();
  });

  test('재생할 수 없는 상태에서는 오디오를 만들지 않는다', async () => {
    const { result } = setup(false);
    await act(() => result.current.play('/audio/a.mp3'));
    expect(FakeAudio.instances).toHaveLength(0);
    expect(result.current.playingUrl).toBeNull();
  });

  test('곡이 끝나면 재생 상태를 해제한다', async () => {
    const { result } = setup();
    await act(() => result.current.play('/audio/a.mp3'));
    act(() => FakeAudio.instances[0].dispatchEvent(new Event('ended')));
    expect(result.current.playingUrl).toBeNull();
    expect(result.current.errorCode).toBeNull();
  });

  test('재생 도중 오디오 오류가 나면 AUDIO_FAILED 로 바꾼다', async () => {
    const { result } = setup();
    await act(() => result.current.play('/audio/a.mp3'));
    act(() => FakeAudio.instances[0].dispatchEvent(new Event('error')));
    expect(result.current.playingUrl).toBeNull();
    expect(result.current.errorCode).toBe(ERROR_CODES.AUDIO_FAILED);
  });

  test('이전 곡의 종료 이벤트는 새로 재생 중인 곡을 멈추지 않는다', async () => {
    const { result } = setup();
    await act(() => result.current.play('/audio/a.mp3'));
    await act(() => result.current.play('/audio/b.mp3'));
    const [first, second] = FakeAudio.instances;
    expect(first.pause).toHaveBeenCalled();
    act(() => first.dispatchEvent(new Event('ended')));
    expect(result.current.playingUrl).toBe('/audio/b.mp3');
    expect(second.pause).not.toHaveBeenCalled();
  });

  test('브라우저가 재생을 거부하면 AUDIO_FAILED', async () => {
    FakeAudio.playResult = () => Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    const { result } = setup();
    await act(() => result.current.play('/audio/a.mp3'));
    expect(result.current.playingUrl).toBeNull();
    expect(result.current.errorCode).toBe(ERROR_CODES.AUDIO_FAILED);
  });

  test('반경을 벗어나면(canPlay=false) 자동으로 정지한다', async () => {
    const { result, rerender } = setup();
    await act(() => result.current.play('/audio/a.mp3'));
    rerender({ canPlay: false });
    expect(FakeAudio.instances[0].pause).toHaveBeenCalled();
    expect(result.current.playingUrl).toBeNull();
  });

  test('화면을 떠나면 재생을 멈춘다', async () => {
    const { result, unmount } = setup();
    await act(() => result.current.play('/audio/a.mp3'));
    unmount();
    expect(FakeAudio.instances[0].pause).toHaveBeenCalled();
  });
});
