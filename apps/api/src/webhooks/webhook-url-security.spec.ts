import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:dns/promises', () => ({
  lookup: vi.fn(),
}));

import { lookup } from 'node:dns/promises';
import { validateWebhookDestination } from './webhook-url-security.js';

const mockedLookup = vi.mocked(lookup);

describe('validateWebhookDestination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('accepts a public IPv4 address', async () => {
    const result = await validateWebhookDestination('https://8.8.8.8/hook');

    expect(result.addresses).toEqual([
      { address: '8.8.8.8', family: 4 },
    ]);
  });

  it('accepts a public IPv6 address', async () => {
    const result = await validateWebhookDestination(
      'https://[2606:4700:4700::1111]/hook',
    );

    expect(result.addresses[0]?.family).toBe(6);
  });

  it.each([
    'http://example.com/hook',
    'https://localhost/hook',
    'https://service.localhost/hook',
    'https://service.local/hook',
    'https://service.internal/hook',
    'https://127.0.0.1/hook',
    'https://10.0.0.1/hook',
    'https://172.16.0.1/hook',
    'https://192.168.1.1/hook',
    'https://169.254.169.254/hook',
    'https://[::1]/hook',
    'https://[fc00::1]/hook',
    'https://[fe80::1]/hook',
    'https://user:password@example.com/hook',
    'https://example.com:8443/hook',
    'https://example.com/hook#fragment',
  ])('rejects unsafe URL: %s', async (url) => {
    await expect(validateWebhookDestination(url)).rejects.toThrow();
  });

  it('rejects a hostname resolving to a private address', async () => {
    mockedLookup.mockResolvedValueOnce([
      { address: '8.8.8.8', family: 4 },
      { address: '192.168.1.10', family: 4 },
    ] as never);

    await expect(
      validateWebhookDestination('https://example.com/hook'),
    ).rejects.toThrow('non-public IP address');
  });

  it('accepts a hostname resolving only to public addresses', async () => {
    mockedLookup.mockResolvedValueOnce([
      { address: '8.8.8.8', family: 4 },
      { address: '2606:4700:4700::1111', family: 6 },
    ] as never);

    const result = await validateWebhookDestination(
      'https://example.com/hook',
    );

    expect(result.addresses).toHaveLength(2);
  });

  it.each([
    '100.64.0.1',
    '192.0.2.1',
    '198.18.0.1',
    '198.51.100.1',
    '203.0.113.1',
    '240.0.0.1',
    '2001:2::1',
    '2001:db8::1',
    '2002::1',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.1',
  ])('rejects special-use or mapped non-public address: %s', async (address) => {
    const family = address.includes(':') ? 6 : 4;

    mockedLookup.mockResolvedValueOnce([
      { address, family },
    ] as never);

    await expect(
      validateWebhookDestination('https://example.com/hook'),
    ).rejects.toThrow('non-public IP address');
  });

  it('accepts an IPv4-mapped public IPv6 address', async () => {
    mockedLookup.mockResolvedValueOnce([
      { address: '::ffff:8.8.8.8', family: 6 },
    ] as never);

    const result = await validateWebhookDestination(
      'https://example.com/hook',
    );

    expect(result.addresses).toHaveLength(1);
  });

  it('rejects DNS resolution failures', async () => {
    mockedLookup.mockRejectedValueOnce(new Error('DNS failure'));

    await expect(
      validateWebhookDestination('https://example.com/hook'),
    ).rejects.toThrow('could not be resolved');
  });
});

describe('DNS timeout', () => {
  it('rejects when DNS resolution takes longer than five seconds', async () => {
    vi.useFakeTimers();

    mockedLookup.mockImplementationOnce(
      () => new Promise(() => {}) as ReturnType<typeof lookup>,
    );

    const validation = validateWebhookDestination(
      'https://slow-dns.example/hook',
    );

    const assertion = expect(validation).rejects.toThrow(
      'could not be resolved or timed out',
    );

    await vi.advanceTimersByTimeAsync(5000);
    await assertion;

    vi.useRealTimers();
  });
});
