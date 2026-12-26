import type { NormalizedOrder } from './order.types.js';
import type { AdapterCapabilities } from './capabilities.types.js';

export type AdapterCategory = 'DELIVERY' | 'POS';

export interface AdapterContext {
  restaurantId: string;
  integrationId: string;
  platformId: string;
  credentials: Record<string, unknown>;
  config?: Record<string, unknown>;
}

export interface AdapterHealth {
  connected: boolean;
  checkedAt: string;
  message?: string;
}

export interface OrderStatusUpdate {
  externalOrderId: string;
  status: string;
  reason?: string;
}

export interface PlatformAdapter {
  readonly id: string;
  readonly name: string;
  readonly category: AdapterCategory;
  readonly capabilities: AdapterCapabilities;

  testConnection(context: AdapterContext): Promise<AdapterHealth>;
}

export interface DeliveryPlatformAdapter extends PlatformAdapter {
  readonly category: 'DELIVERY';

  normalizeIncomingOrder(
    payload: unknown,
    context: AdapterContext,
  ): Promise<NormalizedOrder>;

  acknowledgeOrder?(
    externalOrderId: string,
    context: AdapterContext,
  ): Promise<void>;

  updateOrderStatus?(
    update: OrderStatusUpdate,
    context: AdapterContext,
  ): Promise<void>;
}

export interface PosAdapter extends PlatformAdapter {
  readonly category: 'POS';

  createOrder(
    order: NormalizedOrder,
    context: AdapterContext,
    idempotencyKey: string,
  ): Promise<{ externalOrderId: string }>;

  updateOrderStatus?(
    update: OrderStatusUpdate,
    context: AdapterContext,
  ): Promise<void>;
}
