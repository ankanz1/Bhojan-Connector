#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/f62c9c50732517fd98ec0f3ba7b9395e6732cfb35dc999d90205335bfbfa18b5/contract';
import endContract from '../../snapshots/f62c9c50732517fd98ec0f3ba7b9395e6732cfb35dc999d90205335bfbfa18b5/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'ExternalOrder',
        columns: [
          col('acknowledgedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('cancelReason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('cancelledAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('completedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('customer', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('delivery', 'json', { codecRef: { codecId: 'pg/json@1' } }),
          col('externalOrderId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('integrationId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('internalOrderId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('items', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('payment', 'json', { codecRef: { codecId: 'pg/json@1' } }),
          col('platformMetadata', 'json', { codecRef: { codecId: 'pg/json@1' } }),
          col('pricing', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('receivedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('restaurantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('source', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('RECEIVED'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ExternalOrder_source_check_e920fe1a',
            sql`"source" IN ('ZOMATO', 'SWIGGY', 'UBEREATS', 'DOORDASH', 'GRUBHUB', 'TALABAT', 'DELIVEROO', 'CUSTOM', 'MANUAL')`,
          ),
          checkExpression(
            'ExternalOrder_status_check_9d662fb4',
            sql`"status" IN ('RECEIVED', 'ACKNOWLEDGED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'FAILED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Integration',
        columns: [
          col('config', 'json', { codecRef: { codecId: 'pg/json@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('errorMessage', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('lastSyncAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('platform', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('platformId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('restaurantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Integration_platform_check_2bfdf088',
            sql`"platform" IN ('ZOMATO', 'SWIGGY', 'UBEREATS', 'DOORDASH', 'GRUBHUB', 'TALABAT', 'DELIVEROO', 'CUSTOM')`,
          ),
          checkExpression(
            'Integration_status_check_e311d588',
            sql`"status" IN ('PENDING', 'ACTIVE', 'SYNCING', 'ERROR', 'DISABLED', 'REVOKED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'IntegrationCredential',
        columns: [
          col('authTag', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('encryptedData', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('integrationId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('iv', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('keyVersion', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'MenuMapping',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('externalItemId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('externalItemName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('integrationId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('internalItemId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('internalItemName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('lastSyncedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('modifiers', 'json', { codecRef: { codecId: 'pg/json@1' } }),
          col('restaurantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'OrderEvent',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('newStatus', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('orderId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('payload', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('previousStatus', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'OrderEvent_newStatus_check_bec413bc',
            sql`"newStatus" IN ('RECEIVED', 'ACKNOWLEDGED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'FAILED')`,
          ),
          checkExpression(
            'OrderEvent_previousStatus_check_6e5727ff',
            sql`"previousStatus" IN ('RECEIVED', 'ACKNOWLEDGED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'FAILED')`,
          ),
          checkExpression(
            'OrderEvent_type_check_467cb48b',
            sql`"type" IN ('ORDER_RECEIVED', 'ORDER_ACKNOWLEDGED', 'STATUS_CHANGED', 'ITEM_UPDATED', 'PAYMENT_RECEIVED', 'DELIVERY_ASSIGNED', 'DELIVERY_STARTED', 'DELIVERY_COMPLETED', 'ORDER_CANCELLED', 'ORDER_REFUNDED', 'ERROR')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'RefreshToken',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('expiresAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('revokedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('token', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Restaurant',
        columns: [
          col('address', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('currency', 'text', {
            notNull: true,
            default: lit('INR'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('email', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('phone', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('settings', 'json', { codecRef: { codecId: 'pg/json@1' } }),
          col('slug', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('timezone', 'text', {
            notNull: true,
            default: lit('UTC'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'RestaurantMember',
        columns: [
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('joinedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('leftAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('permissions', 'json', { codecRef: { codecId: 'pg/json@1' } }),
          col('restaurantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', {
            notNull: true,
            default: lit('STAFF'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'RestaurantMember_role_check_8ecc47aa',
            sql`"role" IN ('OWNER', 'ADMIN', 'MANAGER', 'STAFF')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'User',
        columns: [
          col('avatarUrl', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('firstName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('lastLoginAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('lastName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('passwordHash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('phone', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'WebhookDelivery',
        columns: [
          col('attempt', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deliveredAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('endpointId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('errorMessage', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('eventType', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('nextRetryAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('payload', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('responseBody', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('responseStatus', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'WebhookDelivery_eventType_check_c6239b0b',
            sql`"eventType" IN ('ORDER_CREATED', 'ORDER_UPDATED', 'ORDER_CANCELLED', 'ORDER_REFUNDED', 'PAYMENT_RECEIVED', 'DELIVERY_STATUS_CHANGED', 'MENU_UPDATED', 'RESTAURANT_UPDATED')`,
          ),
          checkExpression(
            'WebhookDelivery_status_check_68362cef',
            sql`"status" IN ('PENDING', 'DELIVERED', 'FAILED', 'EXHAUSTED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'WebhookEndpoint',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('events', 'text[]', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('integrationId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('maxRetries', 'int4', {
            notNull: true,
            default: lit(5),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('restaurantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('retryCount', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('secret', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('timeoutMs', 'int4', {
            notNull: true,
            default: lit(10000),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('url', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'WebhookEndpoint_events_check_ce00385e',
            sql`array_remove("events", NULL) <@ '{"ORDER_CREATED","ORDER_UPDATED","ORDER_CANCELLED","ORDER_REFUNDED","PAYMENT_RECEIVED","DELIVERY_STATUS_CHANGED","MENU_UPDATED","RESTAURANT_UPDATED"}'`,
          ),
          checkExpression(
            'WebhookEndpoint_events_elem_not_null_3fea1ac8',
            sql`array_position("events", NULL) IS NULL`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ExternalOrder',
        constraint: 'ExternalOrder_integrationId_externalOrderId_key',
        columns: ['integrationId', 'externalOrderId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ExternalOrder',
        constraint: 'ExternalOrder_internalOrderId_key',
        columns: ['internalOrderId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Integration',
        constraint: 'Integration_restaurantId_platform_platformId_key',
        columns: ['restaurantId', 'platform', 'platformId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'IntegrationCredential',
        constraint: 'IntegrationCredential_integrationId_key',
        columns: ['integrationId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'MenuMapping',
        constraint: 'MenuMapping_integrationId_externalItemId_key',
        columns: ['integrationId', 'externalItemId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'RefreshToken',
        constraint: 'RefreshToken_token_key',
        columns: ['token'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Restaurant',
        constraint: 'Restaurant_slug_key',
        columns: ['slug'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'RestaurantMember',
        constraint: 'RestaurantMember_restaurantId_userId_key',
        columns: ['restaurantId', 'userId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'User',
        constraint: 'User_email_key',
        columns: ['email'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ExternalOrder',
        index: 'ExternalOrder_integrationId_idx_c1110add',
        columns: ['integrationId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ExternalOrder',
        index: 'ExternalOrder_restaurantId_idx_cf3ee7d0',
        columns: ['restaurantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ExternalOrder',
        index: 'ExternalOrder_restaurantId_receivedAt_idx_e179218a',
        columns: ['restaurantId', 'receivedAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ExternalOrder',
        index: 'ExternalOrder_restaurantId_status_idx_a6df7642',
        columns: ['restaurantId', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ExternalOrder',
        index: 'ExternalOrder_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Integration',
        index: 'Integration_platform_idx_b8f7b2d3',
        columns: ['platform'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Integration',
        index: 'Integration_restaurantId_idx_cf3ee7d0',
        columns: ['restaurantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Integration',
        index: 'Integration_restaurantId_status_idx_a6df7642',
        columns: ['restaurantId', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MenuMapping',
        index: 'MenuMapping_integrationId_idx_c1110add',
        columns: ['integrationId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MenuMapping',
        index: 'MenuMapping_integrationId_isActive_idx_1b01620d',
        columns: ['integrationId', 'isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MenuMapping',
        index: 'MenuMapping_restaurantId_idx_cf3ee7d0',
        columns: ['restaurantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MenuMapping',
        index: 'MenuMapping_restaurantId_isActive_idx_752acec7',
        columns: ['restaurantId', 'isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'OrderEvent',
        index: 'OrderEvent_orderId_createdAt_idx_cf5e070a',
        columns: ['orderId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'OrderEvent',
        index: 'OrderEvent_orderId_idx_d284871b',
        columns: ['orderId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'OrderEvent',
        index: 'OrderEvent_type_idx_b6b604ea',
        columns: ['type'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RefreshToken',
        index: 'RefreshToken_expiresAt_idx_6b6b8c10',
        columns: ['expiresAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RefreshToken',
        index: 'RefreshToken_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Restaurant',
        index: 'Restaurant_isActive_idx_77fe3ba1',
        columns: ['isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RestaurantMember',
        index: 'RestaurantMember_restaurantId_idx_cf3ee7d0',
        columns: ['restaurantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RestaurantMember',
        index: 'RestaurantMember_restaurantId_role_idx_4694aa92',
        columns: ['restaurantId', 'role'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RestaurantMember',
        index: 'RestaurantMember_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'User',
        index: 'User_isActive_idx_77fe3ba1',
        columns: ['isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookDelivery',
        index: 'WebhookDelivery_endpointId_idx_48273c15',
        columns: ['endpointId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookDelivery',
        index: 'WebhookDelivery_endpointId_status_idx_4c49083e',
        columns: ['endpointId', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookDelivery',
        index: 'WebhookDelivery_eventType_idx_e4cf7742',
        columns: ['eventType'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookDelivery',
        index: 'WebhookDelivery_nextRetryAt_idx_6825be6b',
        columns: ['nextRetryAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookEndpoint',
        index: 'WebhookEndpoint_integrationId_idx_c1110add',
        columns: ['integrationId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookEndpoint',
        index: 'WebhookEndpoint_restaurantId_idx_cf3ee7d0',
        columns: ['restaurantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookEndpoint',
        index: 'WebhookEndpoint_restaurantId_isActive_idx_752acec7',
        columns: ['restaurantId', 'isActive'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ExternalOrder',
        foreignKey: {
          name: 'ExternalOrder_integrationId_fkey',
          columns: ['integrationId'],
          references: { schema: 'public', table: 'Integration', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ExternalOrder',
        foreignKey: {
          name: 'ExternalOrder_restaurantId_fkey',
          columns: ['restaurantId'],
          references: { schema: 'public', table: 'Restaurant', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Integration',
        foreignKey: {
          name: 'Integration_restaurantId_fkey',
          columns: ['restaurantId'],
          references: { schema: 'public', table: 'Restaurant', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'IntegrationCredential',
        foreignKey: {
          name: 'IntegrationCredential_integrationId_fkey',
          columns: ['integrationId'],
          references: { schema: 'public', table: 'Integration', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'MenuMapping',
        foreignKey: {
          name: 'MenuMapping_integrationId_fkey',
          columns: ['integrationId'],
          references: { schema: 'public', table: 'Integration', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'MenuMapping',
        foreignKey: {
          name: 'MenuMapping_restaurantId_fkey',
          columns: ['restaurantId'],
          references: { schema: 'public', table: 'Restaurant', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'OrderEvent',
        foreignKey: {
          name: 'OrderEvent_orderId_fkey',
          columns: ['orderId'],
          references: { schema: 'public', table: 'ExternalOrder', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'RefreshToken',
        foreignKey: {
          name: 'RefreshToken_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'RestaurantMember',
        foreignKey: {
          name: 'RestaurantMember_restaurantId_fkey',
          columns: ['restaurantId'],
          references: { schema: 'public', table: 'Restaurant', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'RestaurantMember',
        foreignKey: {
          name: 'RestaurantMember_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'WebhookDelivery',
        foreignKey: {
          name: 'WebhookDelivery_endpointId_fkey',
          columns: ['endpointId'],
          references: { schema: 'public', table: 'WebhookEndpoint', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'WebhookEndpoint',
        foreignKey: {
          name: 'WebhookEndpoint_integrationId_fkey',
          columns: ['integrationId'],
          references: { schema: 'public', table: 'Integration', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'WebhookEndpoint',
        foreignKey: {
          name: 'WebhookEndpoint_restaurantId_fkey',
          columns: ['restaurantId'],
          references: { schema: 'public', table: 'Restaurant', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
