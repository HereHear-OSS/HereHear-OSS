import { describe, expect, test } from 'vitest';
import { toErrorCode } from './appError';
import { ERROR_CODES } from '../constants/errors';

// 12주차 TDD 사이클 3: Supabase RPC/네트워크 오류 → 화면용 ERROR_CODES
// SQL 함수는 raise exception 'DUPLICATE_SONG' 처럼 코드를 message 로 던진다. (supabase/migrations/0001_init.sql)
const postgrest = (message, code = 'P0001') => ({ message, code, details: null, hint: null });

describe('toErrorCode', () => {
  test.each(['DUPLICATE_SONG', 'OUT_OF_RADIUS', 'INVALID_MESSAGE'])('서버가 던진 %s 를 그대로 전달한다', (code) => {
    expect(toErrorCode(postgrest(code))).toBe(ERROR_CODES[code]);
  });

  test('메시지 앞뒤 공백은 무시한다', () => {
    expect(toErrorCode(postgrest(' DUPLICATE_SONG\n'))).toBe(ERROR_CODES.DUPLICATE_SONG);
  });

  test('메시지 길이 check 제약 위반(23514)은 INVALID_MESSAGE', () => {
    expect(toErrorCode(postgrest('new row violates check constraint', '23514'))).toBe(ERROR_CODES.INVALID_MESSAGE);
  });

  test.each([
    ['Chrome', new TypeError('Failed to fetch')],
    ['Firefox', new TypeError('NetworkError when attempting to fetch resource.')],
    ['Safari', new TypeError('Load failed')],
    ['supabase-js 래핑', postgrest('TypeError: Failed to fetch', '')],
  ])('%s 네트워크 실패는 NETWORK', (_browser, error) => {
    expect(toErrorCode(error)).toBe(ERROR_CODES.NETWORK);
  });

  test('이미 앱 오류 코드를 가진 오류는 그 코드를 유지한다', () => {
    expect(toErrorCode({ code: ERROR_CODES.LOCATION_STALE })).toBe(ERROR_CODES.LOCATION_STALE);
  });

  test.each([
    ['알 수 없는 서버 예외', postgrest('NOT_IMPLEMENTED')],
    ['일반 Error', new Error('boom')],
    ['null', null],
    ['undefined', undefined],
    ['문자열', 'DUPLICATE_SONG?'],
  ])('%s 는 UNKNOWN 으로 숨긴다', (_label, error) => {
    expect(toErrorCode(error)).toBe(ERROR_CODES.UNKNOWN);
  });
});
