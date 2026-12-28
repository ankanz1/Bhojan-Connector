import { randomUUID } from 'node:crypto';
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import * as dbModule from './db.js';
import { sql } from '@prisma/orm-family-sql/builder/runtime';
import { cleanDatabase } from './db.js';

// Extract types from Prisma 8 contract
export type User = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  email: string;
  passwordHash: string;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  isActive: boolean;
  lastLoginAt?: Date | null;
  refreshTokens: RefreshToken[];
  restaurantMembers: RestaurantMember[];
};

export type RefreshToken = {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  token: string;
  revokedAt?: Date | null;
  userId: string;
  user: User;
};

export type Restaurant = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  name: string;
  slug: string;
  description?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  timezone: string;
  currency: string;
  isActive: boolean;
  settings?: any | null;
  members: RestaurantMember[];
  integrations: Integration[];
  orders: ExternalOrder[];
  webhooks: WebhookEndpoint[];
  menuMappings: MenuMapping[];
};

export type RestaurantMember = {
  id: string;
  createdAt: Date;
  joinedAt: Date;
  leftAt?: Date | null;
  role: 'OWNER' | 'ADMIN' | 'MANAGER' | 'STAFF';
  permissions?: any | null;
  userId: string;
  restaurantId: string;
  user: User;
  restaurant: Restaurant;
};

export type Integration = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  name: string;
  platform: 'ZOMATO' | 'SWIGGY' | 'UBEREATS' | 'DOORDASH' | 'GRUBHUB' | 'TALABAT' | 'DELIVEROO' | 'CUSTOM';
  platformId: string;
  restaurantId: string;
  status: 'PENDING' | 'ACTIVE' | 'SYNCING' | 'ERROR' | 'DISABLED' | 'REVOKED';
  config?: any | null;
  errorMessage?: string | null;
  lastSyncAt?: Date | null;
  credentials?: IntegrationCredential | null;
  orders: ExternalOrder[];
  webhooks: WebhookEndpoint[];
  restaurant: Restaurant;
};

export type IntegrationCredential = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  integrationId: string;
  authTag: string;
  keyVersion: number;
  encryptedData: string;
  iv: string;
  integration: Integration;
};

export type ExternalOrder = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  integrationId: string;
  restaurantId: string;
  externalOrderId: string;
  internalOrderId?: string | null;
  source: 'ZOMATO' | 'SWIGGY' | 'UBEREATS' | 'DOORDASH' | 'GRUBHUB' | 'TALABAT' | 'DELIVEROO' | 'CUSTOM' | 'MANUAL';
  status: 'RECEIVED' | 'ACKNOWLEDGED' | 'PREPARING' | 'READY_FOR_PICKUP' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED' | 'FAILED';
  customer: any;
  items: any;
  pricing: any;
  delivery?: any | null;
  payment?: any | null;
  platformMetadata?: any | null;
  receivedAt: Date;
  acknowledgedAt?: Date | null;
  completedAt?: Date | null;
  cancelledAt?: Date | null;
  cancelReason?: string | null;
  integration: Integration;
  restaurant: Restaurant;
  events: OrderEvent[];
};

export type OrderEvent = {
  id: string;
  createdAt: Date;
  orderId: string;
  type: 'ORDER_RECEIVED' | 'ORDER_ACKNOWLEDGED' | 'STATUS_CHANGED' | 'ITEM_UPDATED' | 'PAYMENT_RECEIVED' | 'DELIVERY_ASSIGNED' | 'DELIVERY_STARTED' | 'DELIVERY_COMPLETED' | 'ORDER_CANCELLED' | 'ORDER_REFUNDED' | 'ERROR';
  payload: any;
  previousStatus?: 'RECEIVED' | 'ACKNOWLEDGED' | 'PREPARING' | 'READY_FOR_PICKUP' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED' | 'FAILED' | null;
  newStatus?: 'RECEIVED' | 'ACKNOWLEDGED' | 'PREPARING' | 'READY_FOR_PICKUP' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED' | 'FAILED' | null;
  order: ExternalOrder;
};

export type WebhookEndpoint = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  restaurantId: string;
  integrationId?: string | null;
  url: string;
  secret: string;
  events: ('ORDER_CREATED' | 'ORDER_UPDATED' | 'ORDER_CANCELLED' | 'ORDER_REFUNDED' | 'PAYMENT_RECEIVED' | 'DELIVERY_STATUS_CHANGED' | 'MENU_UPDATED' | 'RESTAURANT_UPDATED' | '*')[]; // includes * wildcard
  isActive: boolean;
  retryCount: number;
  maxRetries: number;
  timeoutMs: number;
  restaurant: Restaurant;
  integration?: Integration | null;
  deliveries: WebhookDelivery[];
};

export type WebhookDelivery = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  endpointId: string;
  eventType: 'ORDER_CREATED' | 'ORDER_UPDATED' | 'ORDER_CANCELLED' | 'ORDER_REFUNDED' | 'PAYMENT_RECEIVED' | 'DELIVERY_STATUS_CHANGED' | 'MENU_UPDATED' | 'RESTAURANT_UPDATED';
  attempt: number;
  payload: any;
  status: 'PENDING' | 'PROCESSING' | 'DELIVERED' | 'FAILED' | 'EXHAUSTED';
  responseStatus?: number | null;
  responseBody?: string | null;
  errorMessage?: string | null;
  nextRetryAt?: Date | null;
  processingStartedAt?: Date | null;
  processingToken?: string | null;
  deliveredAt?: Date | null;
  endpoint: WebhookEndpoint;
};

export type MenuMapping = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  restaurantId: string;
  integrationId: string;
  externalItemId: string;
  externalItemName: string;
  internalItemId?: string | null;
  internalItemName?: string | null;
  modifiers?: any | null;
  isActive: boolean;
  lastSyncedAt?: Date | null;
  integration: Integration;
  restaurant: Restaurant;
};

// Type definitions for Prisma-like model operations
type PrismaMethods<T> = {
  findUnique: (options: { where: any; select?: any; include?: any }) => Promise<T | null>;
  findFirst: (options: { where: any; select?: any; include?: any }) => Promise<T | null>;
  findMany: (options?: {
    where?: any;
    select?: any;
    include?: any;
    orderBy?: any;
    take?: number;
    skip?: number;
    cursor?: any;
  }) => Promise<T[]>;
  create: (options: { data: any; select?: any; include?: any }) => Promise<T>;
  createMany?: (options: { data: any[]; skipDuplicates?: boolean }) => Promise<{ count: number }>;
  update: (options: { where: any; data: any; select?: any; include?: any }) => Promise<T>;
  upsert: (options: { where: any; create: any; update: any; select?: any; include?: any }) => Promise<T>;
  delete: (options: { where: any; select?: any; include?: any }) => Promise<T>;
  deleteMany: (options: { where: any }) => Promise<{ count: number }>;
  count: (options?: { where?: any }) => Promise<number>;
  groupBy: (options: {
    by: string[];
    where?: any;
    _count?: any;
    _sum?: any;
    _avg?: any;
    _min?: any;
    _max?: any;
    orderBy?: any;
    take?: number;
    skip?: number;
  }) => Promise<any[]>;
  aggregate: (options: {
    where?: any;
    _sum?: any;
    _avg?: any;
    _min?: any;
    _max?: any;
    _count?: any;
    orderBy?: any;
  }) => Promise<any>;
};

const MODEL_NAMES = {
  user: 'User',
  restaurant: 'Restaurant',
  restaurantMember: 'RestaurantMember',
  integration: 'Integration',
  integrationCredential: 'IntegrationCredential',
  externalOrder: 'ExternalOrder',
  orderEvent: 'OrderEvent',
  webhookEndpoint: 'WebhookEndpoint',
  webhookDelivery: 'WebhookDelivery',
  menuMapping: 'MenuMapping',
  refreshToken: 'RefreshToken',
} as const;

type ModelTypeMap = {
  user: User;
  restaurant: Restaurant;
  restaurantMember: RestaurantMember;
  integration: Integration;
  integrationCredential: IntegrationCredential;
  externalOrder: ExternalOrder;
  orderEvent: OrderEvent;
  webhookEndpoint: WebhookEndpoint;
  webhookDelivery: WebhookDelivery;
  menuMapping: MenuMapping;
  refreshToken: RefreshToken;
};

export type PrismaTransactionClient = {
  [K in keyof ModelTypeMap]: PrismaMethods<ModelTypeMap[K]>;
} & {
  orm: any;
  sql: any;
  raw: any;
  query: (plan: any) => Promise<any>;
  execute: (plan: any) => Promise<any>;
};

// Tables that have both createdAt and updatedAt columns (from contract.prisma)
const TABLES_WITH_TIMESTAMPS = new Set([
  'user',
  'restaurant',
  'integration',
  'integrationcredential',
  'externalorder',
  'webhookendpoint',
  'webhookdelivery',
  'menumapping',
]);

// Tables that have only createdAt (not updatedAt)
const TABLES_WITH_CREATED_AT_ONLY = new Set([
  'refreshtoken',
  'restaurantmember',
  'orderevent',
]);

// Helper to convert Prisma orderBy object to Prisma 8 ORM selector function
function convertOrderBy(orderBy: any): any {
  if (!orderBy || typeof orderBy !== 'object') return undefined;

  // Handle array of orderBy objects: [{ field: 'asc' }, { field: 'desc' }]
  if (Array.isArray(orderBy)) {
    return orderBy.map(convertOrderBy);
  }

  // Handle single object: { field: 'asc' } or { field: { direction: 'asc', nulls: 'first' } }
  const entries = Object.entries(orderBy);
  if (entries.length === 0) return undefined;

  const [field, direction] = entries[0];
  if (typeof direction === 'string') {
    // Simple { field: 'asc' } format
    return (accessor: any) => {
      const order = direction === 'desc' ? 'desc' : 'asc';
      return accessor[field][order]();
    };
  }
  // Complex format { field: { direction: 'asc', nulls: 'first' } }
  if (typeof direction === 'object' && direction !== null) {
    const dir = (direction as any).direction === 'desc' ? 'desc' : 'asc';
    return (accessor: any) => {
      return accessor[field][dir]();
    };
  }
  return undefined;
}

// Helper to convert Prisma where clause to Prisma 8 ORM where format
function convertWhere(where: any): any {
  if (!where) return undefined;

  // Handle composite unique key where: { userId_restaurantId: { userId: '...', restaurantId: '...' } }
  // This is a Prisma-specific format for @@unique([userId, restaurantId])
  // Prisma 8 ORM expects the fields directly in the where object
  const result: any = {};

  for (const [key, value] of Object.entries(where)) {
    if (key.includes('_') && value && typeof value === 'object' && !Array.isArray(value)) {
      // This might be a composite key reference, flatten it
      Object.assign(result, value);
    } else {
      result[key] = value;
    }
  }

  return result;
}

// Create model proxy that provides Prisma-like API
function createModelProxy<T>(db: any, modelName: string): PrismaMethods<T> {
  return new Proxy({} as PrismaMethods<T>, {
    get(_target, prop: string) {
      // Models are under db.orm.public namespace in Prisma 8
      const model = db.orm.public?.[modelName];

      if (!model) {
        return undefined;
      }

      if (prop === 'findUnique') {
        return async (options: { where: any; select?: any; include?: any }) => {
          const whereClause = convertWhere(options.where);
          let query = model.where(whereClause);
          if (options.include) {
            query = applyIncludeToQuery(query, options.include);
          }
          return query.first();
        };
      }

      if (prop === 'findFirst') {
        return async (options: { where: any; select?: any; include?: any }) => {
          const whereClause = convertWhere(options.where);
          let query = model.where(whereClause);
          if (options.include) {
            query = applyIncludeToQuery(query, options.include);
          }
          return query.first();
        };
      }

      if (prop === 'findMany') {
        return async (options?: {
          where?: any;
          select?: any;
          include?: any;
          orderBy?: any;
          take?: number;
          skip?: number;
          cursor?: any;
        }) => {
          let query = model;
          if (options?.where) {
            query = query.where(convertWhere(options.where));
          }
          if (options?.orderBy) {
            const orderByFn = convertOrderBy(options.orderBy);
            if (orderByFn) {
              query = query.orderBy(orderByFn);
            }
          }
          if (options?.take) {
            query = query.limit(options.take);
          }
          if (options?.skip) {
            query = query.offset(options.skip);
          }
          if (options?.cursor) {
            // Cursor support - convert to where clause
            query = query.where(convertWhere(options.cursor));
          }
          if (options?.include) {
            query = applyIncludeToQuery(query, options.include);
          }

          // Collection is thenable - await calls toArray()
          return query.all();
        };
      }

      if (prop === 'create') {
        return async (options: { data: any; select?: any; include?: any }) => {
          const now = new Date();
          const tableName = modelName.toLowerCase();
          const data = { ...options.data };

          // Handle timestamps table-aware
          if (TABLES_WITH_TIMESTAMPS.has(tableName)) {
            data.createdAt = data.createdAt ?? now;
            data.updatedAt = data.updatedAt ?? now;
          } else if (TABLES_WITH_CREATED_AT_ONLY.has(tableName)) {
            if (tableName === 'restaurantmember') {
              data.joinedAt = data.joinedAt ?? now;
            } else {
              data.createdAt = data.createdAt ?? now;
            }
          }

          const result = await model.create(data);
          return refetchWithInclude(model, result, options.include);
        };
      }

      if (prop === 'update') {
        return async (options: { where: any; data: any; select?: any; include?: any }) => {
          // Prisma 8 ORM expects data directly
          // Add updatedAt timestamp only for tables that have it
          const data = { ...options.data };
          const tableName = modelName.toLowerCase();
          if (TABLES_WITH_TIMESTAMPS.has(tableName)) {
            data.updatedAt = new Date();
          }

          const whereClause = convertWhere(options.where);
          // Prisma 8 ORM: where().update(data) returns the updated row directly
          const result = await model.where(whereClause).update(data);
          return refetchWithInclude(model, result, options.include);
        };
      }

      if (prop === 'upsert') {
        return async (options: { where: any; create: any; update: any; select?: any; include?: any }) => {
          const whereClause = convertWhere(options.where);
          const existing = await model.where(whereClause).first();
          const now = new Date();
          const tableName = modelName.toLowerCase();

          let result;
          if (existing) {
            const updateData = { ...options.update };
            if (TABLES_WITH_TIMESTAMPS.has(tableName)) {
              updateData.updatedAt = now;
            }
            result = await model.where(whereClause).update(updateData);
          } else {
            const createData = { ...options.create };
            if (TABLES_WITH_TIMESTAMPS.has(tableName)) {
              createData.createdAt = createData.createdAt ?? now;
              createData.updatedAt = createData.updatedAt ?? now;
            } else if (TABLES_WITH_CREATED_AT_ONLY.has(tableName)) {
              if (tableName === 'restaurantmember') {
                createData.joinedAt = createData.joinedAt ?? now;
              } else {
                createData.createdAt = createData.createdAt ?? now;
              }
            }
            result = await model.create(createData);
          }
          return refetchWithInclude(model, result, options.include);
        };
      }

      if (prop === 'delete') {
        return async (options: { where: any; select?: any; include?: any }) => {
          // Prisma 8 ORM: use whereUnique for single delete by unique field
          const whereClause = convertWhere(options.where);
          const whereKeys = Object.keys(whereClause);
          if (whereKeys.length === 0) {
            throw new Error('Delete requires a where clause');
          }
          // Assume first key is the unique identifier (typically 'id')
          const uniqueField = whereKeys[0];
          const uniqueValue = whereClause[uniqueField];

          const result = await model.whereUnique({ [uniqueField]: uniqueValue }).delete();
          return result;
        };
      }

      if (prop === 'deleteMany') {
        return async (options: { where?: any }) => {
          // Prisma 8 ORM: use where().deleteAndCount() for bulk delete with count
          let query = model;
          if (options.where) {
            query = query.where(convertWhere(options.where));
          }
          const result = await query.deleteAndCount();
          return { count: result };
        };
      }

      if (prop === 'count') {
        return async (options?: { where?: any }) => {
          if (options?.where) {
            const whereClause = convertWhere(options.where);
            const results = await model.where(whereClause).all();
            return results.length;
          }
          const results = await model.all();
          return results.length;
        };
      }

      if (prop === 'groupBy') {
        return async (options: {
          by: string[];
          where?: any;
          _count?: any;
          _sum?: any;
          _avg?: any;
          _min?: any;
          _max?: any;
          orderBy?: any;
          take?: number;
          skip?: number;
        }) => {
          // Simplified groupBy implementation - just fetch matching records and group in JS
          let query = model;
          if (options.where) {
            query = query.where(convertWhere(options.where));
          }
          const results = await query.all();

          // Group by the specified field(s)
          const grouped: Record<string, any> = {};
          for (const item of results) {
            const key = options.by.map((b) => String(item[b])).join('|');
            if (!grouped[key]) {
              grouped[key] = { values: [] };
              for (const field of options.by) {
                grouped[key][field] = item[field];
              }
            }
            grouped[key].values.push(item);
          }

          // Add aggregates
          const result = [];
          for (const [key, group] of Object.entries(grouped)) {
            const entry: any = { ...group };
            if (options._count) {
              entry._count = { id: group.values.length };
            }
            if (options._sum) {
              entry._sum = {
                totalAmount: group.values.reduce((sum: number, v: any) => sum + (v.totalAmount || 0), 0),
              };
            }
            result.push(entry);
          }

          // Apply take/skip and sort
          if (options.skip) {
            result.sort((a, b) => a.placedAt - b.placedAt);
          }
          if (options.take) {
            return result.slice(0, options.take);
          }
          return result;
        };
      }

      if (prop === 'aggregate') {
        return async (options: {
          where?: any;
          _sum?: any;
          _avg?: any;
          _min?: any;
          _max?: any;
          _count?: any;
          orderBy?: any;
        }) => {
          let query = model;
          if (options.where) {
            query = query.where(convertWhere(options.where));
          }
          const results = await query.all();

          const agg: any = {};

          if (options._sum) {
            agg._sum = { totalAmount: 0 };
            for (const r of results) {
              agg._sum.totalAmount += r.totalAmount || 0;
            }
          }

          if (options._count) {
            agg._count = { id: results.length };
          }

          if (options._min) {
            agg._min = { totalAmount: Math.min(...results.map((r: any) => r.totalAmount || 0)) };
          }

          if (options._max) {
            agg._max = { totalAmount: Math.max(...results.map((r: any) => r.totalAmount || 0)) };
          }

          return agg;
        };
      }

      return undefined;
    },
  });
}

// Translate a Prisma-style include object into Prisma 8 ORM .include() calls.
function applyIncludeToQuery(query: any, include: any): any {
  if (!include) return query;

  let includedQuery = query;

  for (const [relationName, relationOptions] of Object.entries(include)) {
    if (relationOptions === false || relationOptions == null) continue;

    if (relationOptions === true) {
      includedQuery = includedQuery.include(relationName);
      continue;
    }

    const options = relationOptions as {
      where?: any;
      select?: Record<string, any>;
      include?: any;
      orderBy?: any;
      take?: number;
      skip?: number;
    };

    includedQuery = includedQuery.include(relationName, (branch: any) => {
      let relationQuery = branch;

      if (options.where) {
        relationQuery = relationQuery.where(convertWhere(options.where));
      }

      if (options.select) {
        const fields = Object.entries(options.select)
          .filter(([, selected]) => selected)
          .map(([field]) => field);
        if (fields.length > 0) {
          relationQuery = relationQuery.select(...fields);
        }
      }

      if (options.orderBy) {
        const orderBy = convertOrderBy(options.orderBy);
        if (orderBy) {
          relationQuery = relationQuery.orderBy(orderBy);
        }
      }

      if (typeof options.take === 'number') {
        relationQuery = relationQuery.limit(options.take);
      }

      if (typeof options.skip === 'number') {
        relationQuery = relationQuery.offset(options.skip);
      }

      if (options.include) {
        relationQuery = applyIncludeToQuery(relationQuery, options.include);
      }

      return relationQuery;
    });
  }

  return includedQuery;
}

// Re-read a created/updated row with its requested relations included.
async function refetchWithInclude<T>(model: any, result: T, include: any): Promise<T> {
  if (!include || !result) return result;
  const row: any = Array.isArray(result) ? result[0] : result;
  if (!row?.id) return result;

  const refetched = await applyIncludeToQuery(model.where({ id: row.id }), include).first();
  return refetched ?? result;
}

function createTransactionClient(tx: any): PrismaTransactionClient {
  const modelProxies: Record<string, unknown> = {};

  for (const [property, modelName] of Object.entries(MODEL_NAMES)) {
    modelProxies[property] = createModelProxy(tx, modelName);
  }

  return new Proxy(tx as any, {
    get(target, prop, receiver) {
      if (typeof prop === 'string' && prop in modelProxies) {
        return modelProxies[prop];
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  }) as PrismaTransactionClient;
}

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  // Model proxies - initialize as empty objects, will be replaced with Proxy objects
  user!: PrismaMethods<User>;
  restaurant!: PrismaMethods<Restaurant>;
  restaurantMember!: PrismaMethods<RestaurantMember>;
  integration!: PrismaMethods<Integration>;
  integrationCredential!: PrismaMethods<IntegrationCredential>;
  externalOrder!: PrismaMethods<ExternalOrder>;
  orderEvent!: PrismaMethods<OrderEvent>;
  webhookEndpoint!: PrismaMethods<WebhookEndpoint>;
  webhookDelivery!: PrismaMethods<WebhookDelivery>;
  menuMapping!: PrismaMethods<MenuMapping>;
  refreshToken!: PrismaMethods<RefreshToken>;

  constructor() {
    // Initialize model proxies via prototype getters
    const db = dbModule.db;

    Object.defineProperty(this, 'user', {
      value: createModelProxy<User>(db, 'User'),
      writable: false,
      configurable: true,
    });
    Object.defineProperty(this, 'restaurant', {
      value: createModelProxy<Restaurant>(db, 'Restaurant'),
      writable: false,
      configurable: true,
    });
    Object.defineProperty(this, 'restaurantMember', {
      value: createModelProxy<RestaurantMember>(db, 'RestaurantMember'),
      writable: false,
      configurable: true,
    });
    Object.defineProperty(this, 'integration', {
      value: createModelProxy<Integration>(db, 'Integration'),
      writable: false,
      configurable: true,
    });
    Object.defineProperty(this, 'integrationCredential', {
      value: createModelProxy<IntegrationCredential>(db, 'IntegrationCredential'),
      writable: false,
      configurable: true,
    });
    Object.defineProperty(this, 'externalOrder', {
      value: createModelProxy<ExternalOrder>(db, 'ExternalOrder'),
      writable: false,
      configurable: true,
    });
    Object.defineProperty(this, 'orderEvent', {
      value: createModelProxy<OrderEvent>(db, 'OrderEvent'),
      writable: false,
      configurable: true,
    });
    Object.defineProperty(this, 'webhookEndpoint', {
      value: createModelProxy<WebhookEndpoint>(db, 'WebhookEndpoint'),
      writable: false,
      configurable: true,
    });
    Object.defineProperty(this, 'webhookDelivery', {
      value: createModelProxy<WebhookDelivery>(db, 'WebhookDelivery'),
      writable: false,
      configurable: true,
    });
    Object.defineProperty(this, 'menuMapping', {
      value: createModelProxy<MenuMapping>(db, 'MenuMapping'),
      writable: false,
      configurable: true,
    });
    Object.defineProperty(this, 'refreshToken', {
      value: createModelProxy<RefreshToken>(db, 'RefreshToken'),
      writable: false,
      configurable: true,
    });
  }

  async onModuleInit() {
    // Use raw SQL to verify database connection
    await dbModule.queryRawSingle('SELECT 1');
  }

  /**
   * Execute an interactive transaction using Prisma 8's db.transaction().
   * All model calls on the transaction client run on the same database
   * transaction and roll back together if the callback throws.
   */
  async $transaction<T>(callback: (tx: PrismaTransactionClient) => Promise<T>): Promise<T> {
    return dbModule.db.transaction(async (tx) => {
      return callback(createTransactionClient(tx));
    });
  }

  // Expose raw query method for testing
  async $queryRaw(sqlString: string, params?: unknown[]): Promise<unknown[]> {
    return dbModule.queryRaw(sqlString, params);
  }

  async onModuleDestroy() {
    await dbModule.db.close();
  }

  async claimWebhookDelivery(
    deliveryId: string,
    leaseMs = 60_000,
    manualRetry = false,
  ): Promise<string | null> {
    const token = randomUUID();
    const now = new Date();
    const staleBefore = new Date(now.getTime() - leaseMs);

    return dbModule.db.transaction(async (tx) => {
      const delivery = await tx.orm.public.WebhookDelivery
        .where({ id: deliveryId })
        .forUpdate({ skipLocked: true })
        .first();

      if (!delivery || delivery.status === 'DELIVERED') {
        return null;
      }

      const isPending = delivery.status === 'PENDING';

      const isRetryDue =
        delivery.status === 'FAILED' &&
        (!delivery.nextRetryAt || delivery.nextRetryAt <= now);

      const isManualExhaustedRetry =
        delivery.status === 'EXHAUSTED' && manualRetry;

      const isStaleProcessing =
        delivery.status === 'PROCESSING' &&
        (!delivery.processingStartedAt ||
          delivery.processingStartedAt < staleBefore);

      if (
        !isPending &&
        !isRetryDue &&
        !isManualExhaustedRetry &&
        !isStaleProcessing
      ) {
        return null;
      }

      await tx.orm.public.WebhookDelivery
        .where({ id: deliveryId })
        .update({
          status: 'PROCESSING',
          processingStartedAt: now,
          processingToken: token,
          attempt: delivery.attempt + 1,
          nextRetryAt: null,
        });

      return token;
    });
  }

  async createRestaurantWithOwner(
    restaurantData: {
      name: string;
      slug: string;
      address?: string;
      phone?: string;
      email?: string;
      timezone: string;
    },
    userId: string,
  ) {
    return dbModule.db.transaction(async (tx) => {
      const now = new Date();
      const restaurant = await tx.orm.public.Restaurant.create({
        ...restaurantData,
        createdAt: now,
        updatedAt: now,
      });

      await tx.orm.public.RestaurantMember.create({
        restaurantId: restaurant.id,
        userId,
        role: 'OWNER',
      });

      return restaurant;
    });
  }

  async cleanDatabase() {
    await cleanDatabase();
  }
}