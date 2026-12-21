/**
 * Prisma 8 type exports for Bhojan Connector
 *
 * These types are derived from the Prisma contract schema.
 * Import these types instead of redefining them in each service.
 */

// Base models with relation fields included
// These types include all fields including relations that can be loaded via `include`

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

export type Restaurant = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  name: string;
  slug: string;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: any; // JSONB field
  currency: string;
  timezone: string;
  isActive: boolean;
  settings?: any; // JSONB field
  integrations: Integration[];
  members: RestaurantMember[];
  menuMappings: MenuMapping[];
  orders: ExternalOrder[];
  webhooks: WebhookEndpoint[];
};

export type RestaurantMember = {
  id: string;
  joinedAt: Date;
  leftAt?: Date | null;
  role: 'OWNER' | 'ADMIN' | 'MANAGER' | 'STAFF';
  permissions?: any; // JSONB field
  userId: string;
  restaurantId: string;
  restaurant: Restaurant;
  user: User;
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
  config?: any; // JSONB field
  errorMessage?: string | null;
  lastSyncAt?: Date | null;
  credentials: IntegrationCredential | null;
  orders: ExternalOrder[];
  restaurant: Restaurant;
  webhooks: WebhookEndpoint[];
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
  externalOrderId: string;
  internalOrderId?: string | null;
  restaurantId: string;
  integrationId: string;
  source: 'ZOMATO' | 'SWIGGY' | 'UBEREATS' | 'DOORDASH' | 'GRUBHUB' | 'TALABAT' | 'DELIVEROO' | 'CUSTOM' | 'MANUAL';
  status: 'RECEIVED' | 'ACKNOWLEDGED' | 'PREPARING' | 'READY_FOR_PICKUP' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED' | 'FAILED';
  receivedAt: Date;
  acknowledgedAt?: Date | null;
  completedAt?: Date | null;
  cancelledAt?: Date | null;
  cancelReason?: string | null;
  customer: any; // JSONB field - customer details
  items: any[]; // JSONB field - order items
  pricing: any; // JSONB field - pricing details
  delivery?: any | null; // JSONB field - delivery info
  payment?: any | null; // JSONB field - payment info
  platformMetadata?: any | null; // JSONB field - platform-specific data
  events: OrderEvent[];
  integration: Integration;
  restaurant: Restaurant;
};

export type OrderEvent = {
  id: string;
  createdAt: Date;
  orderId: string;
  type: 'ORDER_RECEIVED' | 'ORDER_ACKNOWLEDGED' | 'STATUS_CHANGED' | 'ITEM_UPDATED' | 'PAYMENT_RECEIVED' | 'DELIVERY_ASSIGNED' | 'DELIVERY_STARTED' | 'DELIVERY_COMPLETED' | 'ORDER_CANCELLED' | 'ORDER_REFUNDED' | 'ERROR';
  newStatus?: 'RECEIVED' | 'ACKNOWLEDGED' | 'PREPARING' | 'READY_FOR_PICKUP' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED' | 'FAILED' | null;
  previousStatus?: 'RECEIVED' | 'ACKNOWLEDGED' | 'PREPARING' | 'READY_FOR_PICKUP' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED' | 'FAILED' | null;
  payload: any; // JSONB field - event-specific data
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
  isActive: boolean;
  retryCount: number;
  maxRetries: number;
  timeoutMs: number;
  events: ('ORDER_CREATED' | 'ORDER_UPDATED' | 'ORDER_CANCELLED' | 'ORDER_REFUNDED' | 'PAYMENT_RECEIVED' | 'DELIVERY_STATUS_CHANGED' | 'MENU_UPDATED' | 'RESTAURANT_UPDATED' | '*')[]; // Array of event types (includes * wildcard)
  deliveries: WebhookDelivery[];
  integration: Integration | null;
  restaurant: Restaurant;
};

export type WebhookDelivery = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  endpointId: string;
  eventType: 'ORDER_CREATED' | 'ORDER_UPDATED' | 'ORDER_CANCELLED' | 'ORDER_REFUNDED' | 'PAYMENT_RECEIVED' | 'DELIVERY_STATUS_CHANGED' | 'MENU_UPDATED' | 'RESTAURANT_UPDATED';
  attempt: number;
  payload: any; // JSONB field
  status: 'PENDING' | 'DELIVERED' | 'FAILED' | 'EXHAUSTED';
  responseStatus?: number | null;
  responseBody?: string | null;
  errorMessage?: string | null;
  nextRetryAt?: Date | null;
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
  isActive: boolean;
  lastSyncedAt?: Date | null;
  modifiers?: any | null; // JSONB field
  integration: Integration;
  restaurant: Restaurant;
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

// Prisma-like input types for creating/updating records
// These types are used for input data validation and creation
export type Prisma = {
  user: {
    create: (args: { data: Omit<User, 'refreshTokens' | 'restaurantMembers'> }) => Promise<User>;
    findUnique: (args: { where: { id: string }; include?: { refreshTokens?: boolean; restaurantMembers?: boolean } }) => Promise<User | null>;
    update: (args: { where: { id: string }; data: { email?: string; firstName?: string; lastName?: string; phone?: string; avatarUrl?: string; isActive?: boolean; lastLoginAt?: Date } }) => Promise<User>;
    delete: (args: { where: { id: string } }) => Promise<User>;
    findMany: (args?: { where?: any; include?: any; take?: number; skip?: number }) => Promise<User[]>;
    count: (args?: { where?: any }) => Promise<number>;
  };
  restaurant: {
    create: (args: { data: { name: string; slug: string; description?: string; email?: string; phone?: string; address?: string; currency: string; timezone: string; isActive?: boolean; settings?: any } }) => Promise<Restaurant>;
    findUnique: (args: { where: { id: string }; include?: any }) => Promise<Restaurant | null>;
    update: (args: { where: { id: string }; data: { name?: string; slug?: string; description?: string; email?: string; phone?: string; address?: string; currency?: string; timezone?: string; isActive?: boolean; settings?: any } }) => Promise<Restaurant>;
    delete: (args: { where: { id: string } }) => Promise<Restaurant>;
    findMany: (args?: { where?: any; include?: any; take?: number; skip?: number }) => Promise<Restaurant[]>;
    count: (args?: { where?: any }) => Promise<number>;
  };
  // ... other model types would follow the same pattern
};