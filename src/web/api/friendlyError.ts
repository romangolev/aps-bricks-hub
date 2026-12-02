import type { ApiErrorCode } from '../../shared/types.js';
import { translateNow } from '../i18n/i18n.js';
import { ApiError } from './client.js';

export interface FriendlyError {
  message: string;
  detail?: string;
  code?: ApiErrorCode;
}

export function friendlyError(
  error: unknown,
  fallback = translateNow('error.generic'),
): FriendlyError {
  const detail =
    error instanceof Error && error.message ? error.message : undefined;
  if (error instanceof ApiError) {
    const code = error.code;
    if (error.status === 401) {
      return {
        message: translateNow('error.sessionExpired'),
        detail,
        code,
      };
    }
    if (error.status === 403) {
      return {
        message: translateNow('error.forbidden'),
        detail,
        code,
      };
    }
    if (error.status === 404) {
      return {
        message: translateNow('error.notFound'),
        detail,
        code,
      };
    }
    if (error.status === 429) {
      return {
        message: translateNow('error.tooManyRequests'),
        detail,
        code,
      };
    }
    if (error.status >= 500) {
      return {
        message: translateNow('error.serviceProblem'),
        detail,
        code,
      };
    }
    return { message: fallback, detail, code };
  }
  if (error instanceof TypeError) {
    return {
      message: translateNow('error.network'),
      detail,
    };
  }
  return { message: fallback, detail };
}
