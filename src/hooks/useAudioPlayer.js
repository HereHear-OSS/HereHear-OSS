import { useCallback, useEffect, useRef, useState } from 'react';
import { ERROR_CODES } from '../constants/errors';

/**
 * HTML audio 재생 훅.
 * @param {boolean} canPlay 반경 안 + 위치 유효 여부. false 가 되면 재생을 중지한다.
 * @returns {{ playingUrl: string|null, errorCode: string|null, play: (url:string)=>Promise<void>, stop: ()=>void }}
 *
 * 곡이 끝나거나 재생 중 오류가 나면 재생 상태를 해제한다. 반경 이탈 시 자동 중지.
 */
export function useAudioPlayer(canPlay) {
  const audioRef = useRef(null);
  const [playingUrl, setPlayingUrl] = useState(null);
  const [errorCode, setErrorCode] = useState(null);

  const stop = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    setPlayingUrl(null);
  }, []);

  const play = useCallback(
    async (url) => {
      if (!canPlay) return;
      stop();
      const audio = new Audio(url);
      audioRef.current = audio;
      // 이미 다른 곡으로 바뀐 오디오의 이벤트는 무시한다.
      const release = (code) => () => {
        if (audioRef.current !== audio) return;
        audioRef.current = null;
        setPlayingUrl(null);
        if (code) setErrorCode(code);
      };
      audio.addEventListener('ended', release(null));
      audio.addEventListener('error', release(ERROR_CODES.AUDIO_FAILED));
      try {
        await audio.play();
        setPlayingUrl(url);
        setErrorCode(null);
      } catch {
        setErrorCode(ERROR_CODES.AUDIO_FAILED);
        setPlayingUrl(null);
      }
    },
    [canPlay, stop],
  );

  // canPlay 가 false 로 바뀌면 재생 중지
  useEffect(() => {
    if (!canPlay) stop();
  }, [canPlay, stop]);

  // 언마운트 시 정리
  useEffect(() => stop, [stop]);

  return { playingUrl, errorCode, play, stop };
}
