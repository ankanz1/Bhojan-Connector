import { Injectable } from '@nestjs/common';
import type {
  AdapterContext,
  AdapterHealth,
  DeliveryPlatformAdapter,
} from '../contracts/adapter.types.js';
import type { NormalizedOrder } from '../contracts/order.types.js';
import { normalizeOrderStatus } from '../mappers/order-status.mapper.js';

@Injectable()
export class MockDeliveryAdapter implements DeliveryPlatformAdapter {
  readonly id = 'MOCK_DELIVERY';
  readonly name = 'Mock Delivery Platform';
  readonly category = 'DELIVERY' as const;

  readonly capabilities = {
    receiveOrders: true,
    acknowledgeOrders: true,
    updateOrderStatus: true,
    cancelOrders: true,
    syncMenu: false,
    syncInventory: false,
    receiveWebhooks: true,
    pollOrders: false,
    supportsIdempotency: true,
    supportedStatuses: [
      'PLACED',
      'CONFIRMED',
      'PREPARING',
      'READY',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'CANCELLED',
    ],
  };

  async testConnection(_context: AdapterContext): Promise<AdapterHealth> {
    return {
      connected: true,
      checkedAt: new Date().toISOString(),
      message: 'Mock delivery adapter is ready',
    };
  }

  async normalizeIncomingOrder(
    payload: unknown,
    _context: AdapterContext,
  ): Promise<NormalizedOrder> {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('Invalid delivery order payload');
    }

    const data = payload as Record<string, unknown>;

    if (
      typeof data['externalOrderId'] !== 'string' ||
      !data['externalOrderId'].trim()
    ) {
      throw new Error('externalOrderId is required');
    }

    if (typeof data['status'] !== 'string') {
      throw new Error('Order status is required');
    }

    const status = normalizeOrderStatus(data['status']);

    if (!status) {
      throw new Error(`Unsupported delivery order status: ${data['status']}`);
    }

    if (
      !data['customer'] ||
      typeof data['customer'] !== 'object' ||
      !Array.isArray(data['items']) ||
      !data['pricing'] ||
      typeof data['pricing'] !== 'object'
    ) {
      throw new Error('Customer, items and pricing are required');
    }

    const order: NormalizedOrder = {
      externalOrderId: data['externalOrderId'],
      platformStatus: data['status'],
      status,
      customer: data['customer'] as NormalizedOrder['customer'],
      items: data['items'] as NormalizedOrder['items'],
      pricing: data['pricing'] as NormalizedOrder['pricing'],
      placedAt:
        typeof data['placedAt'] === 'string'
          ? data['placedAt']
          : new Date().toISOString(),
    };

    if (data['payment']) {
      order.payment = data['payment'] as NormalizedOrder['payment'];
    }

    if (data['delivery']) {
      order.delivery = data['delivery'] as NormalizedOrder['delivery'];
    }

    if (
      data['platformMetadata'] &&
      typeof data['platformMetadata'] === 'object'
    ) {
      order.platformMetadata = data['platformMetadata'] as Record<
        string,
        unknown
      >;
    }

    return order;
  }
}
