import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./webhook-url-security.js', () => ({
  validateWebhookDestination: vi.fn(),
}));

import { validateWebhookDestination } from './webhook-url-security.js';
import { sendWebhookHttpRequest } from './webhook-http-client.js';

const mockedValidate = vi.mocked(validateWebhookDestination);

const certDir = process.env['BHOJAN_WEBHOOK_TEST_CERT_DIR'];

if (!certDir) {
  throw new Error(
    'BHOJAN_WEBHOOK_TEST_CERT_DIR is required. Run scripts/test-webhooks.sh.',
  );
}

let server: Server;
let baseUrl: string;
let requestCount = 0;
let receivedBody = '';
let receivedHeaders: Record<string, string | string[] | undefined> = {};
let serverDelay = 0;
let responseStatus = 200;
let responseBody = '{"received":true}';

function configureValidation(hostname = 'webhook.test') {
  mockedValidate.mockResolvedValue({
    url: new URL(`${baseUrl.replace('webhook.test', hostname)}/hook`),
    addresses: [{ address: '127.0.0.1', family: 4 }],
  });
}

beforeAll(async () => {
  server = createServer(
    {
      key: readFileSync(`${certDir}/server.key`),
      cert: readFileSync(`${certDir}/server.crt`),
    },
    (req, res) => {
      requestCount++;
      receivedHeaders = req.headers;
      receivedBody = '';

      req.setEncoding('utf8');
      req.on('data', (chunk: string) => {
        receivedBody += chunk;
      });

      req.on('end', () => {
        const sendResponse = () => {
          res.writeHead(responseStatus, {
            'content-type': 'application/json',
          });
          res.end(responseBody);
        };

        if (serverDelay > 0) {
          setTimeout(sendResponse, serverDelay);
        } else {
          sendResponse();
        }
      });
    },
  );

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const address = server.address() as AddressInfo;
  baseUrl = `https://webhook.test:${address.port}`;
});

afterAll(async () => {
  if (server?.listening) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

beforeEach(() => {
  requestCount = 0;
  receivedBody = '';
  receivedHeaders = {};
  serverDelay = 0;
  responseStatus = 200;
  responseBody = '{"received":true}';
  vi.clearAllMocks();
  configureValidation();
});

describe('sendWebhookHttpRequest - local HTTPS integration', () => {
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

    expect(mockedValidate).toHaveBeenCalledWith('https://localhost/hook');
    expect(requestCount).toBe(0);
  });

  it('sends a successful HTTPS POST with the expected payload and headers', async () => {
    const payload = { event: 'ORDER_CREATED', orderId: 'order-123' };

    const result = await sendWebhookHttpRequest(
      `${baseUrl}/hook`,
      payload,
      'delivery-123',
      5000,
    );

    expect(result.statusCode).toBe(200);
    expect(result.body).toBe('{"received":true}');
    expect(JSON.parse(receivedBody)).toEqual(payload);
    expect(receivedHeaders['content-type']).toBe('application/json');
    expect(receivedHeaders['user-agent']).toBe('Bhojan-Connector/1.0');
    expect(receivedHeaders['x-bhojan-delivery-id']).toBe('delivery-123');
  });

  it('connects using the validated IP without resolving the hostname again', async () => {
    const result = await sendWebhookHttpRequest(
      `${baseUrl}/hook`,
      { event: 'ORDER_CREATED' },
      'delivery-dns',
      5000,
    );

    expect(result.statusCode).toBe(200);
    expect(requestCount).toBe(1);
    expect(mockedValidate).toHaveBeenCalledTimes(1);
    expect(server.address()).toMatchObject({ address: '127.0.0.1' });
  });

  it('rejects a TLS certificate whose hostname does not match the URL', async () => {
    configureValidation('wrong.test');

    await expect(
      sendWebhookHttpRequest(
        'https://wrong.test/hook',
        { event: 'ORDER_CREATED' },
        'delivery-tls-mismatch',
        5000,
      ),
    ).rejects.toThrow();

    expect(requestCount).toBe(0);
  });

  it('returns a redirect response without following it', async () => {
    responseStatus = 302;
    responseBody = 'Redirect';

    const result = await sendWebhookHttpRequest(
      `${baseUrl}/hook`,
      { event: 'ORDER_CREATED' },
      'delivery-redirect',
      5000,
    );

    expect(result.statusCode).toBe(302);
    expect(requestCount).toBe(1);
  });

  it('rejects a response larger than 10 KB', async () => {
    responseBody = 'x'.repeat(11_000);

    await expect(
      sendWebhookHttpRequest(
        `${baseUrl}/hook`,
        { event: 'ORDER_CREATED' },
        'delivery-large',
        5000,
      ),
    ).rejects.toThrow();
  });

  it('aborts a request that exceeds its timeout', async () => {
    serverDelay = 300;

    await expect(
      sendWebhookHttpRequest(
        `${baseUrl}/hook`,
        { event: 'ORDER_CREATED' },
        'delivery-timeout',
        100,
      ),
    ).rejects.toThrow();
  });
});
