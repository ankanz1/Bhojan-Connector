import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import type {
  PlatformAdapter,
  AdapterCategory,
} from '../contracts/adapter.types.js';

@Injectable()
export class AdapterRegistry {
  private readonly adapters = new Map<string, PlatformAdapter>();

  register(adapter: PlatformAdapter): void {
    const id = adapter.id.trim().toUpperCase();

    if (!id) {
      throw new Error('Adapter ID cannot be empty');
    }

    if (this.adapters.has(id)) {
      throw new ConflictException(`Adapter already registered: ${id}`);
    }

    this.adapters.set(id, adapter);
  }

  get(id: string): PlatformAdapter {
    const adapter = this.adapters.get(id.trim().toUpperCase());

    if (!adapter) {
      throw new NotFoundException(`Adapter not found: ${id}`);
    }

    return adapter;
  }

  getByCategory(category: AdapterCategory): PlatformAdapter[] {
    return Array.from(this.adapters.values()).filter(
      (adapter) => adapter.category === category,
    );
  }

  list(): PlatformAdapter[] {
    return Array.from(this.adapters.values());
  }

  has(id: string): boolean {
    return this.adapters.has(id.trim().toUpperCase());
  }
}
