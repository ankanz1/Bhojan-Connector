#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/11156e3b34b530f806ffad3a3358be87391c0b16ef5581d92bb8c8da3ec66659/contract';
import endContract from '../../snapshots/11156e3b34b530f806ffad3a3358be87391c0b16ef5581d92bb8c8da3ec66659/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/92a3b24911ea7de71c38922905f680bc4554b073b1db64cc72256f87f9de4b23/contract';
import startContract from '../../snapshots/92a3b24911ea7de71c38922905f680bc4554b073b1db64cc72256f87f9de4b23/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'WebhookDelivery',
        column: col('processingToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
