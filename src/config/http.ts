import axios from 'axios';

export interface RateLimitErrorInfo {
  status: number;
  message: string;
  rateLimitRemaining?: string;
  retryAfter?: string;
}

export class FailFastError extends Error {
  public readonly status: number;
  public readonly context: string;
  public readonly apiMessage: string;

  constructor(context: string, status: number, apiMessage: string) {
    super(`[FAIL-FAST] ${context} retornou HTTP ${status}: ${apiMessage}`);
    this.name = 'FailFastError';
    this.status = status;
    this.context = context;
    this.apiMessage = apiMessage;
  }
}

function extractResponseMessage(data: unknown, fallback: string): string {
  if (typeof data === 'object' && data !== null) {
    const obj = data as Record<string, unknown>;
    if (typeof obj.message === 'string') return obj.message;
    if (typeof obj.error === 'string') return obj.error;
    if (typeof obj.error === 'object' && obj.error !== null && 'message' in obj.error) {
      return String((obj.error as { message: unknown }).message);
    }
  }
  return fallback;
}

export function isRateLimitOrForbidden(err: unknown): RateLimitErrorInfo | null {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    if (status === 401 || status === 403 || status === 429) {
      const headers = err.response?.headers ?? {};
      return {
        status,
        message: extractResponseMessage(err.response?.data, err.message),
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
    if (status === 401 || status === 403 || status === 429) {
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

  const formatted = `[FAIL-FAST] ${context} retornou HTTP ${info.status}: ${info.message}${extra ? ` (${extra})` : ''}`;
  console.error(formatted);
  throw new FailFastError(context, info.status, info.message);
}
