import axios from 'axios';

export interface RateLimitErrorInfo {
  status: number;
  message: string;
  rateLimitRemaining?: string;
  retryAfter?: string;
}

export function isRateLimitOrForbidden(err: unknown): RateLimitErrorInfo | null {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    if (status === 403 || status === 429) {
      const headers = err.response?.headers ?? {};
      const dataMessage =
        typeof err.response?.data === 'object' &&
        err.response?.data !== null &&
        'message' in err.response.data
          ? String((err.response.data as { message: unknown }).message)
          : err.message;
      return {
        status,
        message: dataMessage,
        rateLimitRemaining:
          headers['x-ratelimit-remaining'] !== undefined
            ? String(headers['x-ratelimit-remaining'])
            : undefined,
        retryAfter:
          headers['retry-after'] !== undefined ? String(headers['retry-after']) : undefined,
      };
    }
    return null;
  }

  if (typeof err === 'object' && err !== null && 'status' in err) {
    const status = Number((err as { status: unknown }).status);
    if (status === 403 || status === 429) {
      const message =
        'message' in err ? String((err as { message: unknown }).message) : 'API error';
      return { status, message };
    }
  }

  return null;
}

export function failFastOnRateLimit(context: string, err: unknown): void {
  const info = isRateLimitOrForbidden(err);
  if (!info) return;

  const extra = [
    info.rateLimitRemaining !== undefined
      ? `x-ratelimit-remaining=${info.rateLimitRemaining}`
      : null,
    info.retryAfter !== undefined ? `retry-after=${info.retryAfter}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  console.error(
    `[FAIL-FAST] ${context} retornou HTTP ${info.status}: ${info.message}${extra ? ` (${extra})` : ''}`,
  );
  process.exit(1);
}
