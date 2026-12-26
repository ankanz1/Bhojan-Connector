import { Injectable } from '@nestjs/common';
import type {
  AdapterContext,
  AdapterHealth,
  PosAdapter,
} from '../contracts/adapter.types.js';
import type { NormalizedOrder } from '../contracts/order.types.js';

@Injectable()
export class MockPosAdapter implements PosAdapter {
  readonly id = 'MOCK_POS';
  readonly name = 'Mock Bhojan POS';
  readonly category = 'POS' as const;

  readonly capabilities = {
    receiveOrders: true,
    acknowledgeOrders: false,
    updateOrderStatus: true,
    cancelOrders: true,
    syncMenu: true,
    syncInventory: true,
    receiveWebhooks: true,
    pollOrders: false,
    supportsIdempotency: true,
    supportedStatuses: [
      'RECEIVED',
      'ACKNOWLEDGED',
      'PREPARING',
      'READY_FOR_PICKUP',
      'COMPLETED',
      'CANCELLED',
    ],
  };

  private readonly processedOrders = new Map<
    string,
    { externalOrderId: string }
  >();

  async testConnection(_context: AdapterContext): Promise<AdapterHealth> {
    return {
      connected: true,
      checkedAt: new Date().toISOString(),
      message: 'Mock POS adapter is ready',
    };
  }

  async createOrder(
    order: NormalizedOrder,
    _context: AdapterContext,
    idempotencyKey: string,
  ): Promise<{ externalOrderId: string }> {
    const existing = this.processedOrders.get(idempotencyKey);

    if (existing) {
      return existing;
    }

    const result = {
      externalOrderId: `MOCK-POS-${order.externalOrderId}`,
    };

    this.processedOrders.set(idempotencyKey, result);

    return result;
  }
}
