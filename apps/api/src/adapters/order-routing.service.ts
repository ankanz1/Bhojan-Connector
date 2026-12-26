import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { AdapterRegistry } from './registry/adapter.registry.js';
import type {
  AdapterContext,
  DeliveryPlatformAdapter,
  PosAdapter,
} from './contracts/adapter.types.js';

@Injectable()
export class OrderRoutingService {
  constructor(private readonly registry: AdapterRegistry) {}

  async routeIncomingOrder(
    deliveryAdapterId: string,
    posAdapterId: string,
    payload: unknown,
    deliveryContext: AdapterContext,
    posContext: AdapterContext,
  ) {
    const deliveryAdapter = this.registry.get(
      deliveryAdapterId,
    );

    const posAdapter = this.registry.get(posAdapterId);

    if (deliveryAdapter.category !== 'DELIVERY') {
      throw new ConflictException('Source adapter must be a delivery adapter');
    }

    if (posAdapter.category !== 'POS') {
      throw new ConflictException('Destination adapter must be a POS adapter');
    }

    const source = deliveryAdapter as DeliveryPlatformAdapter;
    const destination = posAdapter as PosAdapter;

    if (!source.capabilities.receiveOrders) {
      throw new ConflictException('Delivery adapter cannot receive orders');
    }

    if (!destination.capabilities.receiveOrders) {
      throw new ConflictException('POS adapter cannot receive orders');
    }

    const order = await source.normalizeIncomingOrder(
      payload,
      deliveryContext,
    );

    const idempotencyKey = [
      deliveryContext.restaurantId,
      deliveryContext.integrationId,
      order.externalOrderId,
    ].join(':');

    const posResult = await destination.createOrder(
      order,
      posContext,
      idempotencyKey,
    );

    if (!posResult.externalOrderId) {
      throw new NotFoundException('POS did not return an order ID');
    }

    return {
      success: true,
      source: source.id,
      destination: destination.id,
      externalOrderId: order.externalOrderId,
      posOrderId: posResult.externalOrderId,
      status: order.status,
      routedAt: new Date().toISOString(),
    };
  }
}
