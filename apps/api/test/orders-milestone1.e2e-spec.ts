import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, NotFoundException } from '@nestjs/common';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as dotenv from 'dotenv';
import { PrismaModule } from './../src/prisma/prisma.module.js';
import { OrdersModule } from './../src/orders/orders.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { OrdersService } from './../src/orders/orders.service.js';

const testDir = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(testDir, '../../../.env') });

describe('Orders Milestone 1 (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ordersService: OrdersService;

  let testUser: any;
  let testRestaurant: any;
  let testIntegration: any;

  const makeOrderPayload = (externalOrderId: string) => ({
    externalOrderId,
    integrationId: testIntegration.id,
    customer: { name: 'Test Customer', phone: '+911234567890' },
    items: [
      {
        externalItemId: 'item_1',
        name: 'Item 1',
        quantity: 1,
        unitPrice: 100,
        totalPrice: 100,
      },
    ],
    subtotal: 100,
    taxAmount: 0,
    discountAmount: 0,
    totalAmount: 100,
    currency: 'INR',
    status: 'RECEIVED' as const,
    platformStatus: 'PLACED',
    payment: { status: 'PAID' as const, amount: 100 },
    deliveryType: 'PICKUP' as const,
    placedAt: new Date().toISOString(),
  });

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, OrdersModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    prisma = app.get(PrismaService);
    ordersService = app.get(OrdersService);

    await prisma.cleanDatabase();

    testUser = await prisma.user.create({
      data: {
        email: 'milestone1@test.com',
        passwordHash: 'hash',
      },
    });

    testRestaurant = await prisma.restaurant.create({
      data: {
        name: 'Milestone Restaurant',
        slug: 'milestone-restaurant',
        timezone: 'UTC',
        currency: 'INR',
      },
    });

    await prisma.restaurantMember.create({
      data: {
        userId: testUser.id,
        restaurantId: testRestaurant.id,
        role: 'OWNER',
      },
    });

    testIntegration = await prisma.integration.create({
      data: {
        restaurantId: testRestaurant.id,
        platform: 'ZOMATO',
        platformId: 'zomato_milestone',
        name: 'Zomato Milestone',
        status: 'ACTIVE',
      },
    });
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.cleanDatabase().catch(() => {});
    }
    if (app) {
      await app.close();
    }
  });

  it('creates an order and its initial ORDER_RECEIVED event', async () => {
    const order = await ordersService.create(
      testRestaurant.id,
      testUser.id,
      makeOrderPayload('ext_atomic_1'),
    );

    expect(order.id).toBeDefined();
    expect(order.externalOrderId).toBe('ext_atomic_1');
    expect(order.status).toBe('RECEIVED');
    expect(order.integration).toMatchObject({
      id: testIntegration.id,
      platform: 'ZOMATO',
      name: 'Zomato Milestone',
    });

    const events = await prisma.orderEvent.findMany({
      where: { orderId: order.id },
    });

    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('ORDER_RECEIVED');
    expect(events[0].newStatus).toBe('RECEIVED');
    expect(events[0].payload).toEqual({ source: 'api' });
  });

  it('uses the actual created order ID as the event foreign key', async () => {
    const order = await ordersService.create(
      testRestaurant.id,
      testUser.id,
      makeOrderPayload('ext_fk_1'),
    );

    const event = await prisma.orderEvent.findFirst({
      where: { orderId: order.id },
    });

    expect(event).not.toBeNull();
    expect(event!.orderId).toBe(order.id);

    const linkedOrder = await prisma.externalOrder.findUnique({
      where: { id: event!.orderId },
    });
    expect(linkedOrder).not.toBeNull();
    expect(linkedOrder!.id).toBe(order.id);
  });

  it('rolls back the order when event creation fails in the same transaction', async () => {
    const externalOrderId = 'ext_rollback_1';
    let createdOrderId: string | undefined;

    const originalTransaction = prisma.$transaction.bind(prisma);
    const transactionSpy = vi
      .spyOn(prisma, '$transaction')
      .mockImplementationOnce((async (callback: any) =>
        originalTransaction(async (tx: any) => {
          const failingTx = new Proxy(tx, {
            get(target, prop, receiver) {
              if (prop === 'orderEvent') {
                return new Proxy(target.orderEvent, {
                  get(eventTarget, eventProp, eventReceiver) {
                    if (eventProp === 'create') {
                      return async () => {
                        throw new Error('forced order event creation failure');
                      };
                    }
                    const value = Reflect.get(eventTarget, eventProp, eventReceiver);
                    return typeof value === 'function'
                      ? value.bind(eventTarget)
                      : value;
                  },
                });
              }

              const value = Reflect.get(target, prop, receiver);
              return typeof value === 'function' ? value.bind(target) : value;
            },
          });

          const wrappedTx = new Proxy(failingTx, {
            get(target, prop, receiver) {
              if (prop === 'externalOrder') {
                return new Proxy(target.externalOrder, {
                  get(createTarget, createProp, createReceiver) {
                    if (createProp === 'create') {
                      return async (options: any) => {
                        const created = await createTarget.create(options);
                        createdOrderId = created.id;
                        return created;
                      };
                    }
                    const value = Reflect.get(createTarget, createProp, createReceiver);
                    return typeof value === 'function'
                      ? value.bind(createTarget)
                      : value;
                  },
                });
              }

              const value = Reflect.get(target, prop, receiver);
              return typeof value === 'function' ? value.bind(target) : value;
            },
          });

          return callback(wrappedTx);
        })) as any);

    await expect(
      ordersService.create(
        testRestaurant.id,
        testUser.id,
        makeOrderPayload(externalOrderId),
      ),
    ).rejects.toThrow('forced order event creation failure');

    transactionSpy.mockRestore();

    expect(createdOrderId).toBeDefined();

    const persistedOrder = await prisma.externalOrder.findUnique({
      where: { id: createdOrderId },
    });
    expect(persistedOrder).toBeNull();

    const persistedEvents = await prisma.orderEvent.findMany({
      where: { orderId: createdOrderId },
    });
    expect(persistedEvents).toHaveLength(0);

    // The rollback must leave the external order ID free for a later retry.
    const retriedOrder = await ordersService.create(
      testRestaurant.id,
      testUser.id,
      makeOrderPayload(externalOrderId),
    );
    expect(retriedOrder.externalOrderId).toBe(externalOrderId);
  });

  it('retrieves events for an order and loads relations', async () => {
    const order = await ordersService.create(
      testRestaurant.id,
      testUser.id,
      makeOrderPayload('ext_events_1'),
    );

    const events = await ordersService.getOrderEvents(order.id, testUser.id);
    expect(Array.isArray(events)).toBe(true);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('ORDER_RECEIVED');
    expect(events[0].orderId).toBe(order.id);

    const loadedOrder = await ordersService.findById(order.id, testUser.id);
    expect(loadedOrder.integration).toMatchObject({
      id: testIntegration.id,
      restaurantId: testRestaurant.id,
    });
    expect(loadedOrder.events).toHaveLength(1);
    expect(loadedOrder.events[0].orderId).toBe(order.id);
  });

  it('throws NotFoundException for missing orders', async () => {
    const missingId = '00000000-0000-0000-0000-000000000000';

    await expect(
      ordersService.findById(missingId, testUser.id),
    ).rejects.toThrow(NotFoundException);

    await expect(
      ordersService.getOrderEvents(missingId, testUser.id),
    ).rejects.toThrow(NotFoundException);
  });
});
