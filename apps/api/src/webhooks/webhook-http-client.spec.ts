import { describe, expect, it, vi } from 'vitest';

vi.mock('./webhook-url-security.js', () => ({
  validateWebhookDestination: vi.fn(),
}));

import { validateWebhookDestination } from './webhook-url-security.js';
import { sendWebhookHttpRequest } from './webhook-http-client.js';

const mockedValidate = vi.mocked(validateWebhookDestination);

describe('sendWebhookHttpRequest', () => {
  it('rejects before making an outbound request when URL validation fails', async () => {
    mockedValidate.mockRejectedValueOnce(
      new Error('Webhook hostname is not allowed'),
    );

    await expect(
      sendWebhookHttpRequest(
        'https://localhost/hook',
        { event: 'ORDER_CREATED' },
        'delivery-1',
        5000,
      ),
    ).rejects.toThrow('Webhook hostname is not allowed');

    expect(mockedValidate).toHaveBeenCalledWith(
      'https://localhost/hook',
    );
  });
});
