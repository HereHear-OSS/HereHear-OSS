import { ERROR_CODES } from '../constants/errors';

// SQL 함수가 raise exception 으로 던지는 코드 (supabase/migrations/0001_init.sql)
const SERVER_CODES = new Set([ERROR_CODES.DUPLICATE_SONG, ERROR_CODES.OUT_OF_RADIUS, ERROR_CODES.INVALID_MESSAGE]);
const PG_CHECK_VIOLATION = '23514';
// Chrome / Firefox / Safari 의 fetch 네트워크 실패 메시지
const NETWORK_FAILURE = /Failed to fetch|NetworkError|^Load failed$/;

/**
 * 서비스 계층 오류를 화면에 보여줄 ERROR_CODES 로 변환한다.
 * 모르는 서버 메시지는 내부 정보를 노출하지 않도록 UNKNOWN 으로 숨긴다.
 */
export function toErrorCode(error) {
  if (!error || typeof error !== 'object') return ERROR_CODES.UNKNOWN;
  if (Object.hasOwn(ERROR_CODES, error.code)) return error.code;

  const message = String(error.message ?? '').trim();
  if (SERVER_CODES.has(message)) return message;
  if (error.code === PG_CHECK_VIOLATION) return ERROR_CODES.INVALID_MESSAGE;
  if (NETWORK_FAILURE.test(message)) return ERROR_CODES.NETWORK;
  return ERROR_CODES.UNKNOWN;
}
