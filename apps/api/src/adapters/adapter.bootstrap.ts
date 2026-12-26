import { Injectable, OnModuleInit } from '@nestjs/common';
import { AdapterRegistry } from './registry/adapter.registry.js';
import { MockDeliveryAdapter } from './delivery/mock-delivery.adapter.js';
import { MockPosAdapter } from './pos/mock-pos.adapter.js';

@Injectable()
export class AdapterBootstrap implements OnModuleInit {
  constructor(
    private readonly registry: AdapterRegistry,
    private readonly delivery: MockDeliveryAdapter,
    private readonly pos: MockPosAdapter,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.delivery);
    this.registry.register(this.pos);
  }
}
