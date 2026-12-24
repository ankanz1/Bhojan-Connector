#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/92a3b24911ea7de71c38922905f680bc4554b073b1db64cc72256f87f9de4b23/contract';
import endContract from '../../snapshots/92a3b24911ea7de71c38922905f680bc4554b073b1db64cc72256f87f9de4b23/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/f62c9c50732517fd98ec0f3ba7b9395e6732cfb35dc999d90205335bfbfa18b5/contract';
import startContract from '../../snapshots/f62c9c50732517fd98ec0f3ba7b9395e6732cfb35dc999d90205335bfbfa18b5/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'WebhookDelivery',
        constraint: 'WebhookDelivery_status_check_68362cef',
      }),
      this.addColumn({
        schema: 'public',
        table: 'WebhookDelivery',
        column: col('processingStartedAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'WebhookDelivery',
        constraint: 'WebhookDelivery_status_check_0948f73e',
        expression: sql`"status" IN ('PENDING', 'PROCESSING', 'DELIVERED', 'FAILED', 'EXHAUSTED')`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
