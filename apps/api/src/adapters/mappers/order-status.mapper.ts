import type { CanonicalOrderStatus } from '../contracts/order.types.js';

const COMMON_STATUS_MAP: Record<string, CanonicalOrderStatus> = {
  RECEIVED: 'RECEIVED',
  PLACED: 'RECEIVED',
  NEW: 'RECEIVED',

  ACKNOWLEDGED: 'ACKNOWLEDGED',
  CONFIRMED: 'ACKNOWLEDGED',
  ACCEPTED: 'ACKNOWLEDGED',

  PREPARING: 'PREPARING',
  IN_PREPARATION: 'PREPARING',

  READY: 'READY_FOR_PICKUP',
  READY_FOR_PICKUP: 'READY_FOR_PICKUP',

  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  PICKED_UP: 'OUT_FOR_DELIVERY',

  DELIVERED: 'DELIVERED',
  COMPLETED: 'COMPLETED',

  CANCELLED: 'CANCELLED',
  CANCELED: 'CANCELLED',

  REFUNDED: 'REFUNDED',
  FAILED: 'FAILED',
};

export function normalizeOrderStatus(
  providerStatus: string,
): CanonicalOrderStatus | null {
  const normalized = providerStatus.trim().toUpperCase();
  return COMMON_STATUS_MAP[normalized] ?? null;
}

export function mapOrderStatusToProvider(
  canonicalStatus: CanonicalOrderStatus,
  supportedStatuses: string[],
): string | null {
  const normalizedSupported = supportedStatuses.map((status) =>
    status.trim().toUpperCase(),
  );

  if (normalizedSupported.includes(canonicalStatus)) {
    return canonicalStatus;
  }

  return null;
}
