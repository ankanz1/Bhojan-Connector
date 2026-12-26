import { Module } from '@nestjs/common';
import { AdapterRegistry } from './registry/adapter.registry.js';
import { MockDeliveryAdapter } from './delivery/mock-delivery.adapter.js';
import { MockPosAdapter } from './pos/mock-pos.adapter.js';
import { AdapterBootstrap } from './adapter.bootstrap.js';
import { OrderRoutingService } from './order-routing.service.js';

@Module({
  providers: [
    AdapterRegistry,
    MockDeliveryAdapter,
    MockPosAdapter,
    AdapterBootstrap,
    OrderRoutingService,
  ],
  exports: [
    AdapterRegistry,
    MockDeliveryAdapter,
    MockPosAdapter,
    OrderRoutingService,
  ],
})
export class AdaptersModule {}
