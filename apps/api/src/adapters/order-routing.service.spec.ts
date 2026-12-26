import { describe, it, expect, beforeEach } from 'vitest';
import { AdapterRegistry } from './registry/adapter.registry.js';
import { MockDeliveryAdapter } from './delivery/mock-delivery.adapter.js';
import { MockPosAdapter } from './pos/mock-pos.adapter.js';
import { OrderRoutingService } from './order-routing.service.js';
import type { AdapterContext } from './contracts/adapter.types.js';

describe('OrderRoutingService', () => {
  let registry: AdapterRegistry;
  let delivery: MockDeliveryAdapter;
  let pos: MockPosAdapter;
  let service: OrderRoutingService;

  const deliveryContext: AdapterContext = {
    restaurantId: 'restaurant-test-001',
    integrationId: 'delivery-integration-001',
    platformId: 'zomato-test-001',
    credentials: {},
  };

  const posContext: AdapterContext = {
    restaurantId: 'restaurant-test-001',
    integrationId: 'pos-integration-001',
    platformId: 'bhojan-pos-test-001',
    credentials: {},
  };

  const payload = {
    externalOrderId: 'ZOMATO-ORDER-1001',
    status: 'PLACED',
    customer: { name: 'Test Customer', phone: '9999999999' },
    items: [
      {
        externalItemId: 'ITEM-1',
        name: 'Paneer Biryani',
        quantity: 2,
        unitPrice: 20000,
        totalPrice: 40000,
      },
    ],
    pricing: {
      currency: 'INR',
      subtotal: 40000,
      taxAmount: 2000,
      discountAmount: 0,
      deliveryFee: 3000,
      totalAmount: 45000,
    },
    placedAt: '2026-12-25T12:00:00.000Z',
  };

  beforeEach(() => {
    registry = new AdapterRegistry();
    delivery = new MockDeliveryAdapter();
    pos = new MockPosAdapter();

    registry.register(delivery);
    registry.register(pos);

    service = new OrderRoutingService(registry);
  });

  it('routes a delivery order to the POS', async () => {
    const result = await service.routeIncomingOrder(
      delivery.id,
      pos.id,
      payload,
      deliveryContext,
      posContext,
    );

    expect(result.success).toBe(true);
    expect(result.externalOrderId).toBe('ZOMATO-ORDER-1001');
    expect(result.posOrderId).toBe('MOCK-POS-ZOMATO-ORDER-1001');
    expect(result.status).toBe('RECEIVED');
  });

  it('returns the same POS order for duplicate delivery', async () => {
    const first = await service.routeIncomingOrder(
      delivery.id, pos.id, payload, deliveryContext, posContext,
    );

    const second = await service.routeIncomingOrder(
      delivery.id, pos.id, payload, deliveryContext, posContext,
    );

    expect(first.posOrderId).toBe(second.posOrderId);
  });

  it('rejects an unknown delivery status', async () => {
    const invalidPayload = { ...payload, status: 'UNKNOWN_STATUS' };

    await expect(
      service.routeIncomingOrder(
        delivery.id, pos.id, invalidPayload, deliveryContext, posContext,
      ),
    ).rejects.toThrow('Unsupported delivery order status');
  });

  it('rejects a missing external order ID', async () => {
    const invalidPayload = { ...payload, externalOrderId: '' };

    await expect(
      service.routeIncomingOrder(
        delivery.id, pos.id, invalidPayload, deliveryContext, posContext,
      ),
    ).rejects.toThrow('externalOrderId is required');
  });

  it('rejects an adapter from the wrong category', async () => {
    await expect(
      service.routeIncomingOrder(
        pos.id, delivery.id, payload, deliveryContext, posContext,
      ),
    ).rejects.toThrow('Source adapter must be a delivery adapter');
  });

  it('rejects a POS that cannot receive orders', async () => {
    const incapablePos = {
      ...pos,
      id: 'INCAPABLE_POS',
      capabilities: { ...pos.capabilities, receiveOrders: false },
    };

    registry.register(incapablePos);

    await expect(
      service.routeIncomingOrder(
        delivery.id, incapablePos.id, payload, deliveryContext, posContext,
      ),
    ).rejects.toThrow('POS adapter cannot receive orders');
  });
});
