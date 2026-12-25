import { describe, expect, it } from 'vitest';

import {
  classifyWebhookHttpStatus,
  parseRetryAfter,
  getWebhookRetryDelay,
  WebhookRetryError,
} from './webhook-retry-policy.js';

describe('parseRetryAfter', () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);

  it('parses delay seconds', () => {
    expect(parseRetryAfter('120', now)).toBe(120_000);
  });

  it('parses fractional delay seconds', () => {
    expect(parseRetryAfter('1.5', now)).toBe(1500);
  });

  it('parses an HTTP date', () => {
    expect(
      parseRetryAfter('Thu, 01 Jan 2026 12:02:00 GMT', now),
    ).toBe(120_000);
  });

  it('returns zero for a past HTTP date', () => {
    expect(
      parseRetryAfter('Thu, 01 Jan 2026 11:59:00 GMT', now),
    ).toBe(0);
  });

  it('caps delay at one hour', () => {
    expect(parseRetryAfter('7200', now)).toBe(3_600_000);
  });

  it('uses the first value in a header array', () => {
    expect(parseRetryAfter(['30', '60'], now)).toBe(30_000);
  });

  it('returns null for an invalid value', () => {
    expect(parseRetryAfter('not-a-date', now)).toBeNull();
  });

  it('returns null for a missing value', () => {
    expect(parseRetryAfter(undefined, now)).toBeNull();
  });
});

describe('classifyWebhookHttpStatus', () => {
  it.each([200, 201, 202, 204])(
    'classifies HTTP %s as success',
    (status) => {
      expect(classifyWebhookHttpStatus(status)).toBe('SUCCESS');
    },
  );

  it.each([408, 429, 500, 502, 503, 504])(
    'classifies HTTP %s as retryable',
    (status) => {
      expect(classifyWebhookHttpStatus(status)).toBe('RETRYABLE');
    },
  );

  it.each([301, 302, 400, 401, 403, 404, 409, 422])(
    'classifies HTTP %s as permanent',
    (status) => {
      expect(classifyWebhookHttpStatus(status)).toBe('PERMANENT');
    },
  );
});


describe('getWebhookRetryDelay', () => {
  it('uses exponential backoff', () => {
    expect(getWebhookRetryDelay(1)).toBe(1000);
    expect(getWebhookRetryDelay(2)).toBe(2000);
    expect(getWebhookRetryDelay(3)).toBe(4000);
  });

  it('uses Retry-After when supplied', () => {
    expect(getWebhookRetryDelay(2, 30_000)).toBe(30_000);
  });

  it('caps Retry-After at one hour', () => {
    expect(getWebhookRetryDelay(1, 7_200_000)).toBe(3_600_000);
  });

  it('caps exponential backoff', () => {
    expect(getWebhookRetryDelay(100)).toBe(3_600_000);
  });
});

describe('WebhookRetryError', () => {
  it('preserves retry-after metadata', () => {
    const error = new WebhookRetryError('Rate limited', 30_000);

    expect(error.message).toBe('Rate limited');
    expect(error.retryAfterMs).toBe(30_000);
    expect(error.name).toBe('WebhookRetryError');
  });
});
