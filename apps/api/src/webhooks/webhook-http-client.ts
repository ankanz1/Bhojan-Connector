import type { ConnectionOptions } from 'node:tls';
import { Agent, buildConnector, request } from 'undici';

import { validateWebhookDestination } from './webhook-url-security.js';

export interface WebhookHttpResponse {
  statusCode: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

export async function sendWebhookHttpRequest(
  input: string,
  payload: unknown,
  deliveryId: string,
  timeoutMs: number,
): Promise<WebhookHttpResponse> {
  const destination = await validateWebhookDestination(input);
  const url = destination.url;

  const pinnedLookup: NonNullable<ConnectionOptions['lookup']> = (
    _hostname,
    options,
    callback,
  ) => {
    const addresses = destination.addresses.filter(
      (entry) => !options.family || entry.family === options.family,
    );

    if (addresses.length === 0) {
      callback(
        Object.assign(new Error('No validated IP address available'), {
          code: 'ENOTFOUND',
        }),
        '',
        0,
      );
      return;
    }

    if (options.all) {
      callback(null, addresses);
      return;
    }

    const selected = addresses[0]!;

    callback(null, selected.address, selected.family);
  };

  const connector = buildConnector({
    lookup: pinnedLookup,
    rejectUnauthorized: true,
    timeout: Math.min(timeoutMs, 10_000),
    allowH2: false,
    maxCachedSessions: 0,
  });

  const agent = new Agent({
    connect: connector,
    connections: 1,
    pipelining: 1,
    maxOrigins: 1,
    maxResponseSize: 10_000,
    headersTimeout: timeoutMs,
    bodyTimeout: timeoutMs,
  });

  try {
    const response = await request(url, {
      dispatcher: agent,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'Bhojan-Connector/1.0',
        'x-bhojan-delivery-id': deliveryId,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const body = (await response.body.text()).slice(0, 10_000);

    return {
      statusCode: response.statusCode,
      headers: response.headers,
      body,
    };
  } finally {
    await agent.destroy();
  }
}
