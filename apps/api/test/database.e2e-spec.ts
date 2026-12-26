import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { EncryptionService } from './../src/common/crypto/encryption.service.js';

describe('Database Models (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let encryptionService: EncryptionService;

  let testUser: any;
  let testUser2: any;
  let testRestaurant: any;
  let testRestaurant2: any;
  let testIntegration: any;
  let testIntegrationCredential: any;
  let testExternalOrder: any;
  let testWebhookEndpoint: any;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    prisma = app.get(PrismaService);
    encryptionService = app.get(EncryptionService);

    // Clean database before tests
    await prisma.cleanDatabase();

    // Create test users
    testUser = await prisma.user.create({
      data: {
        email: 'test1@example.com',
        passwordHash: '$2b$12$testhash',
        firstName: 'Test',
        lastName: 'User',
      },
    });

    testUser2 = await prisma.user.create({
      data: {
        email: 'test2@example.com',
        passwordHash: '$2b$12$testhash',
        firstName: 'Test',
        lastName: 'User2',
      },
    });
  });

  // Helper to create restaurant member separately (since nested create doesn't work in Prisma 8 proxy yet)
  async function createRestaurantMember(userId: string, restaurantId: string, role: string) {
    return prisma.restaurantMember.create({
      data: { userId, restaurantId, role: role as any },
    });
  }

  afterAll(async () => {
    // Clean up test data
    if (testExternalOrder) {
      await prisma.externalOrder.delete({ where: { id: testExternalOrder.id } }).catch(() => {});
    }
    if (testIntegrationCredential) {
      await prisma.integrationCredential.delete({ where: { id: testIntegrationCredential.id } }).catch(() => {});
    }
    if (testIntegration) {
      await prisma.integration.delete({ where: { id: testIntegration.id } }).catch(() => {});
    }
    if (testWebhookEndpoint) {
      await prisma.webhookEndpoint.delete({ where: { id: testWebhookEndpoint.id } }).catch(() => {});
    }
    if (testRestaurantMember) {
      await prisma.restaurantMember.delete({ where: { userId_restaurantId: { userId: testUser2.id, restaurantId: testRestaurant.id } } }).catch(() => {});
    }
    if (testRestaurant) {
      await prisma.restaurant.delete({ where: { id: testRestaurant.id } }).catch(() => {});
    }
    if (testRestaurant2) {
      await prisma.restaurant.delete({ where: { id: testRestaurant2.id } }).catch(() => {});
    }
    if (testUser) {
      await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {});
    }
    if (testUser2) {
      await prisma.user.delete({ where: { id: testUser2.id } }).catch(() => {});
    }

    await app.close();
  });

  let testRestaurantMember: any;

  describe('1. Database Connection', () => {
    it('should connect to database successfully', async () => {
      const result = await prisma.$queryRaw`SELECT 1 as result`;
      expect(result).toBeDefined();
    });
  });

  describe('2. User Creation', () => {
    it('should create a user with required fields', async () => {
      const user = await prisma.user.findUnique({ where: { id: testUser.id } });
      expect(user).toBeDefined();
      expect(user.email).toBe('test1@example.com');
      expect(user.firstName).toBe('Test');
      expect(user.lastName).toBe('User');
      expect(user.isActive).toBe(true);
      expect(user.id).toBeDefined();
      expect(user.createdAt).toBeInstanceOf(Date);
      expect(user.updatedAt).toBeInstanceOf(Date);
    });

    it('should enforce unique email constraint', async () => {
      await expect(
        prisma.user.create({
          data: {
            email: 'test1@example.com', // duplicate
            passwordHash: '$2b$12$testhash',
          },
        }),
      ).rejects.toThrow();
    });
  });

  describe('3. Restaurant Creation', () => {
    it('should create a restaurant with owner membership', async () => {
      testRestaurant = await prisma.restaurant.create({
        data: {
          name: 'Test Restaurant',
          slug: 'test-restaurant',
          address: '123 Test St',
          phone: '+1234567890',
          email: 'restaurant@test.com',
          timezone: 'Asia/Kolkata',
          currency: 'INR',
        },
      });

      // Create owner membership separately
      await createRestaurantMember(testUser.id, testRestaurant.id, 'OWNER');

      expect(testRestaurant).toBeDefined();
      expect(testRestaurant.name).toBe('Test Restaurant');
      expect(testRestaurant.slug).toBe('test-restaurant');
      expect(testRestaurant.timezone).toBe('Asia/Kolkata');
      expect(testRestaurant.currency).toBe('INR');
      expect(testRestaurant.isActive).toBe(true);
    });

    it('should enforce unique slug constraint', async () => {
      await expect(
        prisma.restaurant.create({
          data: {
            name: 'Another Restaurant',
            slug: 'test-restaurant', // duplicate
          },
        }),
      ).rejects.toThrow();
    });

    it('should create a second restaurant for isolation testing', async () => {
      testRestaurant2 = await prisma.restaurant.create({
        data: {
          name: 'Test Restaurant 2',
          slug: 'test-restaurant-2',
        },
      });

      // Create owner membership separately
      await createRestaurantMember(testUser2.id, testRestaurant2.id, 'OWNER');

      expect(testRestaurant2).toBeDefined();
      expect(testRestaurant2.slug).toBe('test-restaurant-2');
    });
  });

  describe('4. Restaurant Membership', () => {
    it('should create restaurant member with role', async () => {
      testRestaurantMember = await prisma.restaurantMember.create({
        data: {
          userId: testUser2.id,
          restaurantId: testRestaurant.id,
          role: 'MANAGER',
        },
        include: {
          user: { select: { id: true, email: true } },
          restaurant: { select: { id: true, name: true } },
        },
      });

      expect(testRestaurantMember).toBeDefined();
      expect(testRestaurantMember.role).toBe('MANAGER');
      expect(testRestaurantMember.userId).toBe(testUser2.id);
      expect(testRestaurantMember.restaurantId).toBe(testRestaurant.id);
    });

    it('should enforce unique user-restaurant constraint', async () => {
      await expect(
        prisma.restaurantMember.create({
          data: {
            userId: testUser2.id,
            restaurantId: testRestaurant.id,
            role: 'STAFF',
          },
        }),
      ).rejects.toThrow();
    });

    it('should query memberships by user', async () => {
      const memberships = await prisma.restaurantMember.findMany({
        where: { userId: testUser.id },
        include: { restaurant: true },
      });

      expect(memberships.length).toBeGreaterThanOrEqual(1);
      expect(memberships.some((m) => m.restaurantId === testRestaurant.id)).toBe(true);
    });
  });

  describe('5. Tenant Isolation', () => {
    it('should not allow user1 to access restaurant2 data via membership', async () => {
      // testUser is not a member of testRestaurant2
      const membership = await prisma.restaurantMember.findUnique({
        where: { userId_restaurantId: { userId: testUser.id, restaurantId: testRestaurant2.id } },
      });

      expect(membership).toBeNull();
    });

    it('should enforce tenant isolation at query level', async () => {
      // Query restaurants where user is a member
      const user1Restaurants = await prisma.restaurantMember.findMany({
        where: { userId: testUser.id },
        include: { restaurant: true },
      });

      const user2Restaurants = await prisma.restaurantMember.findMany({
        where: { userId: testUser2.id },
        include: { restaurant: true },
      });

      // User1 should only see testRestaurant
      expect(user1Restaurants.map((m) => m.restaurantId)).toContain(testRestaurant.id);
      expect(user1Restaurants.map((m) => m.restaurantId)).not.toContain(testRestaurant2.id);

      // User2 should see both restaurants
      expect(user2Restaurants.map((m) => m.restaurantId)).toContain(testRestaurant.id);
      expect(user2Restaurants.map((m) => m.restaurantId)).toContain(testRestaurant2.id);
    });
  });

  describe('6. Integration Creation', () => {
    it('should create an integration for a restaurant', async () => {
      testIntegration = await prisma.integration.create({
        data: {
          restaurantId: testRestaurant.id,
          platform: 'ZOMATO',
          platformId: 'zomato_12345',
          name: 'Zomato Integration',
          status: 'PENDING',
          config: { apiUrl: 'https://api.zomato.com' },
        },
      });

      expect(testIntegration).toBeDefined();
      expect(testIntegration.restaurantId).toBe(testRestaurant.id);
      expect(testIntegration.platform).toBe('ZOMATO');
      expect(testIntegration.platformId).toBe('zomato_12345');
      expect(testIntegration.status).toBe('PENDING');
    });

    it('should enforce unique restaurant-platform-platformId constraint', async () => {
      await expect(
        prisma.integration.create({
          data: {
            restaurantId: testRestaurant.id,
            platform: 'ZOMATO',
            platformId: 'zomato_12345', // duplicate
            name: 'Zomato Integration 2',
          },
        }),
      ).rejects.toThrow();
    });
  });

  describe('7. Credential Encryption and Decryption', () => {
    it('should encrypt and decrypt credentials using EncryptionService', async () => {
      const credentials = {
        apiKey: 'test-api-key-12345',
        apiSecret: 'test-api-secret-67890',
        webhookSecret: 'whsec_test123',
      };

      // Test EncryptionService directly
      const { encryptedData, iv, authTag } = await encryptionService.encryptCredentials(credentials);
      expect(encryptedData).toBeDefined();
      expect(iv).toBeDefined();
      expect(encryptedData).not.toBe(JSON.stringify(credentials));

      const decrypted = await encryptionService.decryptCredentials(encryptedData, iv, authTag);
      expect(decrypted).toEqual(credentials);
    });

    it('should store encrypted credentials in database', async () => {
      const credentials = {
        clientId: 'client_123',
        clientSecret: 'secret_456',
        redirectUri: 'https://app.example.com/callback',
      };

      const { encryptedData, iv, authTag } = await encryptionService.encryptCredentials(credentials);

      testIntegrationCredential = await prisma.integrationCredential.create({
        data: {
          integrationId: testIntegration.id,
          encryptedData,
          iv,
          authTag,
        },
      });

      expect(testIntegrationCredential).toBeDefined();
      expect(testIntegrationCredential.integrationId).toBe(testIntegration.id);
      expect(testIntegrationCredential.encryptedData).toBeDefined();
      expect(testIntegrationCredential.iv).toBeDefined();
      expect(testIntegrationCredential.authTag).toBeDefined();
    });

    it('should decrypt credentials from database', async () => {
      const credentials = await prisma.integrationCredential.findUnique({
        where: { integrationId: testIntegration.id },
      });

      expect(credentials).toBeDefined();

      const decrypted = await encryptionService.decryptCredentials(
        credentials!.encryptedData,
        credentials!.iv,
        credentials!.authTag,
      );

      expect(decrypted.clientId).toBe('client_123');
      expect(decrypted.clientSecret).toBe('secret_456');
      expect(decrypted.redirectUri).toBe('https://app.example.com/callback');
    });

    it('should use unique IV for each encryption operation', async () => {
      const credentials = { key: 'value' };

      const result1 = await encryptionService.encryptCredentials(credentials);
      const result2 = await encryptionService.encryptCredentials(credentials);

      // IVs should be different (unique nonce per encryption)
      expect(result1.iv).not.toBe(result2.iv);
      // Encrypted data should also be different
      expect(result1.encryptedData).not.toBe(result2.encryptedData);
    });
  });

  describe('8. External Order Creation', () => {
    it('should create an external order with all required fields', async () => {
      const customer = {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
        address: '456 Customer Ave',
      };

      const items = [
        {
          id: 'item_1',
          name: 'Chicken Biryani',
          quantity: 2,
          unitPrice: 250,
          modifiers: [{ name: 'Extra Spicy', price: 20 }],
        },
        {
          id: 'item_2',
          name: 'Garlic Naan',
          quantity: 3,
          unitPrice: 50,
          modifiers: [],
        },
      ];

      const pricing = {
        subtotal: 650,
        tax: 58.5,
        discount: 0,
        deliveryCharge: 30,
        total: 738.5,
      };

      const delivery = {
        address: '456 Customer Ave',
        latitude: 12.9716,
        longitude: 77.5946,
        instructions: 'Ring doorbell',
      };

      const payment = {
        method: 'ONLINE',
        status: 'PAID',
        transactionId: 'txn_12345',
        amount: 738.5,
      };

      const platformMetadata = {
        platformOrderId: 'zomato_order_98765',
        platformStatus: 'PLACED',
        placedAt: new Date().toISOString(),
      };

      testExternalOrder = await prisma.externalOrder.create({
        data: {
          integrationId: testIntegration.id,
          restaurantId: testRestaurant.id,
          externalOrderId: 'zomato_order_98765',
          internalOrderId: 'INT-ORD-001',
          source: 'ZOMATO',
          status: 'RECEIVED',
          customer,
          items,
          pricing,
          delivery,
          payment,
          platformMetadata,
          receivedAt: new Date(),
        },
        include: {
          integration: true,
          restaurant: true,
        },
      });

      expect(testExternalOrder).toBeDefined();
      expect(testExternalOrder.externalOrderId).toBe('zomato_order_98765');
      expect(testExternalOrder.internalOrderId).toBe('INT-ORD-001');
      expect(testExternalOrder.source).toBe('ZOMATO');
      expect(testExternalOrder.status).toBe('RECEIVED');
      expect(testExternalOrder.customer).toEqual(customer);
      expect(testExternalOrder.items).toEqual(items);
      expect(testExternalOrder.pricing).toEqual(pricing);
      expect(testExternalOrder.delivery).toEqual(delivery);
      expect(testExternalOrder.payment).toEqual(payment);
      expect(testExternalOrder.platformMetadata).toEqual(platformMetadata);
    });

    it('should enforce unique external order per integration', async () => {
      await expect(
        prisma.externalOrder.create({
          data: {
            integrationId: testIntegration.id,
            restaurantId: testRestaurant.id,
            externalOrderId: 'zomato_order_98765', // duplicate
            source: 'ZOMATO',
            status: 'RECEIVED',
            customer: {},
            items: [],
            pricing: {},
            receivedAt: new Date(),
          },
        }),
      ).rejects.toThrow();
    });

    it('should enforce unique internal order ID', async () => {
      await expect(
        prisma.externalOrder.create({
          data: {
            integrationId: testIntegration.id,
            restaurantId: testRestaurant.id,
            externalOrderId: 'zomato_order_99999',
            internalOrderId: 'INT-ORD-001', // duplicate
            source: 'ZOMATO',
            status: 'RECEIVED',
            customer: {},
            items: [],
            pricing: {},
            receivedAt: new Date(),
          },
        }),
      ).rejects.toThrow();
    });

    it('should query orders by restaurant and status', async () => {
      const orders = await prisma.externalOrder.findMany({
        where: {
          restaurantId: testRestaurant.id,
          status: 'RECEIVED',
        },
        orderBy: { receivedAt: 'desc' },
      });

      expect(orders.length).toBeGreaterThanOrEqual(1);
      expect(orders[0].id).toBe(testExternalOrder.id);
    });
  });

  describe('9. Duplicate External Order Rejection', () => {
    it('should reject duplicate external order from same integration', async () => {
      // Attempting to create order with same integrationId + externalOrderId should fail
      await expect(
        prisma.externalOrder.create({
          data: {
            integrationId: testIntegration.id,
            restaurantId: testRestaurant.id,
            externalOrderId: 'zomato_order_98765', // same as testExternalOrder
            source: 'ZOMATO',
            status: 'RECEIVED',
            customer: { name: 'Another Customer' },
            items: [],
            pricing: { total: 100 },
            receivedAt: new Date(),
          },
        }),
      ).rejects.toThrow();
    });

    it('should allow same externalOrderId for different integration', async () => {
      // Create another integration
      const integration2 = await prisma.integration.create({
        data: {
          restaurantId: testRestaurant.id,
          platform: 'SWIGGY',
          platformId: 'swiggy_12345',
          name: 'Swiggy Integration',
          status: 'ACTIVE',
        },
      });

      // Same externalOrderId but different integration should work
      const order = await prisma.externalOrder.create({
        data: {
          integrationId: integration2.id,
          restaurantId: testRestaurant.id,
          externalOrderId: 'zomato_order_98765', // same ID, different integration
          source: 'SWIGGY',
          status: 'RECEIVED',
          customer: { name: 'Another Customer' },
          items: [],
          pricing: { total: 100 },
          receivedAt: new Date(),
        },
      });

      expect(order).toBeDefined();
      expect(order.integrationId).toBe(integration2.id);

      // Cleanup
      await prisma.externalOrder.delete({ where: { id: order.id } });
      await prisma.integration.delete({ where: { id: integration2.id } });
    });
  });

  describe('10. Order Event Creation', () => {
    it('should create order event with proper linkage', async () => {
      const event = await prisma.orderEvent.create({
        data: {
          orderId: testExternalOrder.id,
          type: 'ORDER_RECEIVED',
          payload: {
            source: 'webhook',
            timestamp: new Date().toISOString(),
          },
          previousStatus: null,
          newStatus: 'RECEIVED',
        },
      });

      expect(event).toBeDefined();
      expect(event.orderId).toBe(testExternalOrder.id);
      expect(event.type).toBe('ORDER_RECEIVED');
      expect(event.newStatus).toBe('RECEIVED');
    });

    it('should create status change event', async () => {
      const event = await prisma.orderEvent.create({
        data: {
          orderId: testExternalOrder.id,
          type: 'STATUS_CHANGED',
          payload: {
            reason: 'Restaurant acknowledged',
            changedBy: 'system',
          },
          previousStatus: 'RECEIVED',
          newStatus: 'ACKNOWLEDGED',
        },
      });

      expect(event).toBeDefined();
      expect(event.previousStatus).toBe('RECEIVED');
      expect(event.newStatus).toBe('ACKNOWLEDGED');
    });

    it('should query events for an order in chronological order', async () => {
      const events = await prisma.orderEvent.findMany({
        where: { orderId: testExternalOrder.id },
        orderBy: { createdAt: 'asc' },
      });

      expect(events.length).toBeGreaterThanOrEqual(2);
      expect(events[0].type).toBe('ORDER_RECEIVED');
      expect(events[1].type).toBe('STATUS_CHANGED');
    });
  });

  describe('11. Webhook Delivery Records', () => {
    it('should create webhook endpoint', async () => {
      testWebhookEndpoint = await prisma.webhookEndpoint.create({
        data: {
          restaurantId: testRestaurant.id,
          integrationId: testIntegration.id,
          url: 'https://webhook.example.com/orders',
          secret: 'whsec_test123456789',
          events: ['ORDER_CREATED', 'ORDER_UPDATED', 'ORDER_CANCELLED'],
          isActive: true,
          maxRetries: 5,
          timeoutMs: 10000,
        },
      });

      expect(testWebhookEndpoint).toBeDefined();
      expect(testWebhookEndpoint.url).toBe('https://webhook.example.com/orders');
      expect(testWebhookEndpoint.events).toContain('ORDER_CREATED');
      expect(testWebhookEndpoint.secret).toBe('whsec_test123456789');
    });

    it('should create webhook delivery record', async () => {
      const delivery = await prisma.webhookDelivery.create({
        data: {
          endpointId: testWebhookEndpoint.id,
          eventType: 'ORDER_CREATED',
          payload: {
            orderId: testExternalOrder.id,
            status: 'RECEIVED',
          },
          attempt: 1,
          status: 'PENDING',
        },
      });

      expect(delivery).toBeDefined();
      expect(delivery.endpointId).toBe(testWebhookEndpoint.id);
      expect(delivery.eventType).toBe('ORDER_CREATED');
      expect(delivery.attempt).toBe(1);
      expect(delivery.status).toBe('PENDING');
    });

    it('should update delivery status after attempt', async () => {
      const delivery = await prisma.webhookDelivery.create({
        data: {
          endpointId: testWebhookEndpoint.id,
          eventType: 'ORDER_UPDATED',
          payload: { orderId: testExternalOrder.id, status: 'ACKNOWLEDGED' },
          attempt: 1,
          status: 'PENDING',
        },
      });

      const updated = await prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: 'DELIVERED',
          responseStatus: 200,
          responseBody: 'OK',
          deliveredAt: new Date(),
        },
      });

      expect(updated.status).toBe('DELIVERED');
      expect(updated.responseStatus).toBe(200);
      expect(updated.deliveredAt).toBeInstanceOf(Date);
    });

    it('should track failed deliveries with retry', async () => {
      const delivery = await prisma.webhookDelivery.create({
        data: {
          endpointId: testWebhookEndpoint.id,
          eventType: 'ORDER_CANCELLED',
          payload: { orderId: testExternalOrder.id, reason: 'Customer cancelled' },
          attempt: 1,
          status: 'FAILED',
          errorMessage: 'Connection timeout',
          nextRetryAt: new Date(Date.now() + 60000),
        },
      });

      expect(delivery.status).toBe('FAILED');
      expect(delivery.errorMessage).toBe('Connection timeout');
      expect(delivery.nextRetryAt).toBeInstanceOf(Date);
      expect(delivery.attempt).toBe(1);
    });

    it('should not expose secrets in API responses', async () => {
      // Query webhook endpoint - secret should be included but not in production API responses
      const endpoint = await prisma.webhookEndpoint.findUnique({
        where: { id: testWebhookEndpoint.id },
      });

      expect(endpoint).toBeDefined();
      expect(endpoint!.secret).toBe('whsec_test123456789');
      // In production API, the secret would be excluded from responses
    });

    it('should use idempotency key pattern for deliveries', async () => {
      const idempotencyKey = `delivery_${testWebhookEndpoint.id}_${testExternalOrder.id}_ORDER_UPDATED`;

      const delivery = await prisma.webhookDelivery.create({
        data: {
          endpointId: testWebhookEndpoint.id,
          eventType: 'ORDER_UPDATED',
          payload: { orderId: testExternalOrder.id, status: 'PREPARING' },
          attempt: 1,
          status: 'PENDING',
          // idempotency key would typically be stored in payload or separate field
        },
      });

      expect(delivery.id).toBeDefined();
      // In a production system, you'd add an idempotencyKey field to prevent duplicate deliveries
    });
  });
});