const MAX_RETRY_AFTER_MS = 60 * 60 * 1000;
const MAX_BACKOFF_MS = 60 * 60 * 1000;

export type WebhookHttpFailureKind = 'RETRYABLE' | 'PERMANENT';

export function classifyWebhookHttpStatus(
  statusCode: number,
): WebhookHttpFailureKind | 'SUCCESS' {
  if (statusCode >= 200 && statusCode < 300) {
    return 'SUCCESS';
  }

  if (
    statusCode === 408 ||
    statusCode === 429 ||
    (statusCode >= 500 && statusCode <= 599)
  ) {
    return 'RETRYABLE';
  }

  return 'PERMANENT';
}

export function parseRetryAfter(
  value: string | string[] | undefined,
  now = Date.now(),
): number | null {
  if (!value) return null;

  const header = Array.isArray(value) ? value[0] : value;
  if (!header) return null;

  const trimmed = header.trim();

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const milliseconds = Number(trimmed) * 1000;

    if (!Number.isFinite(milliseconds)) return null;

    return Math.min(
      Math.max(0, milliseconds),
      MAX_RETRY_AFTER_MS,
    );
  }

  const timestamp = Date.parse(trimmed);
  if (Number.isNaN(timestamp)) return null;

  return Math.min(
    Math.max(0, timestamp - now),
    MAX_RETRY_AFTER_MS,
  );
}

export class WebhookRetryError extends Error {
  constructor(
    message: string,
    public readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = 'WebhookRetryError';
  }
}

export function getWebhookRetryDelay(
  attempt: number,
  retryAfterMs: number | null = null,
): number {
  if (retryAfterMs !== null) {
    return Math.min(
      Math.max(0, retryAfterMs),
      MAX_RETRY_AFTER_MS,
    );
  }

  const safeAttempt = Math.max(1, Math.floor(attempt));
  const exponentialDelay = 1000 * 2 ** Math.min(safeAttempt - 1, 12);

  return Math.min(exponentialDelay, MAX_BACKOFF_MS);
}
