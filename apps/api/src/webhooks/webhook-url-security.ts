import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';

export interface ValidatedWebhookDestination {
  url: URL;
  addresses: Array<{
    address: string;
    family: number;
  }>;
}

export async function validateWebhookDestination(
  input: string,
): Promise<ValidatedWebhookDestination> {
  let url: URL;

  try {
    url = new URL(input);
  } catch {
    throw new Error('Invalid webhook URL');
  }

  if (url.protocol !== 'https:') {
    throw new Error('Webhook URLs must use HTTPS');
  }

  if (url.username || url.password) {
    throw new Error('Webhook URLs must not contain credentials');
  }

  if (url.port && url.port !== '443') {
    throw new Error('Webhook URLs must use port 443');
  }

  if (url.hash) {
    throw new Error('Webhook URLs must not contain fragments');
  }

  const hostname = url.hostname
    .replace(/^\[|\]$/g, '')
    .toLowerCase()
    .replace(/\.$/, '');

  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Webhook hostname is not allowed');
  }

  let addresses: Array<{ address: string; family: number }>;

  if (isIP(hostname)) {
    addresses = [{ address: hostname, family: isIP(hostname) }];
  } else {
    let timeout: ReturnType<typeof setTimeout> | undefined;

    try {
      addresses = await Promise.race([
        lookup(hostname, {
          all: true,
          verbatim: true,
        }),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error('DNS resolution timed out')),
            5000,
          );
        }),
      ]);
    } catch {
      throw new Error('Webhook hostname could not be resolved or timed out');
    } finally {
      if (timeout) {
        clearTimeout(timeout);
      }
    }
  }

  if (addresses.length === 0) {
    throw new Error('Webhook hostname has no resolved addresses');
  }

  for (const entry of addresses) {
    let parsedAddress: ipaddr.IPv4 | ipaddr.IPv6;

    try {
      parsedAddress = ipaddr.parse(entry.address);
    } catch {
      throw new Error('Webhook hostname resolved to an invalid IP address');
    }

    // Normalize IPv4-mapped IPv6 addresses before checking their range.
    // For example, ::ffff:127.0.0.1 must be treated as 127.0.0.1.
    let normalizedAddress = parsedAddress;

    if (parsedAddress.kind() === 'ipv6') {
      const ipv6Address = parsedAddress as ipaddr.IPv6;

      if (ipv6Address.isIPv4MappedAddress()) {
        normalizedAddress = ipv6Address.toIPv4Address();
      }
    }

    if (normalizedAddress.range() !== 'unicast') {
      throw new Error('Webhook hostname resolves to a non-public IP address');
    }
  }

  return { url, addresses };
}
