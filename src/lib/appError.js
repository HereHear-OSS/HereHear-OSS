import { ERROR_CODES } from '../constants/errors';

export function toErrorCode(error) {
  if (!error || typeof error !== 'object') return ERROR_CODES.UNKNOWN;
  if (error.code && ERROR_CODES[error.code] === error.code) return error.code;
  const message = String(error.message ?? '').trim();
  if (['DUPLICATE_SONG', 'OUT_OF_RADIUS', 'INVALID_MESSAGE'].includes(message)) return message;
  if (error.code === '23514') return ERROR_CODES.INVALID_MESSAGE;
  if (message.includes('Failed to fetch') || message.includes('NetworkError') || message === 'Load failed') {
    return ERROR_CODES.NETWORK;
  }
  return ERROR_CODES.UNKNOWN;
}
