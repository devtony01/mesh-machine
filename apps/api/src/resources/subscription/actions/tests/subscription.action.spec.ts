import app from 'app';
import request from 'supertest';
import { createAuthAgent, createTestUser } from 'tests/helpers';

import { userService } from 'resources/user';

import { paddleService } from 'services';

describe('subscription actions', () => {
  beforeEach(async () => {
    await userService.deleteMany({});
  });

  it('lists paddle products', async () => {
    const now = new Date().toISOString();
    const product = {
      id: 'prod_1',
      name: 'Pro',
      type: null,
      description: 'Pro plan',
      taxCategory: 'saas',
      imageUrl: null,
      customData: null,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      importMeta: null,
      prices: [
        {
          id: 'price_1',
          productId: 'prod_1',
          description: 'Monthly',
          name: 'Monthly',
          type: 'recurring',
          billingCycle: { interval: 'month', frequency: 1 },
          trialPeriod: null,
          taxMode: 'tax_included',
          unitPrice: { amount: '1000', currencyCode: 'USD' },
          unitPriceOverrides: [],
          quantity: {},
          status: 'active',
          createdAt: now,
          updatedAt: now,
          customData: null,
          importMeta: null,
          product: null,
        },
      ],
    };

    jest.spyOn(paddleService.products, 'list').mockReturnValue({
      next: async () => [product],
    } as any);

    await request(app.callback())
      .get('/subscriptions/products')
      .expect(200)
      .expect((res) => {
        expect(res.body?.[0]?.id).toBe('prod_1');
      });
  });

  it('returns current subscription when present', async () => {
    const now = new Date().toISOString();
    const user = await createTestUser({
      paddleId: 'cust_1',
      subscription: {
        id: 'stored_1',
        status: 'active',
        customerId: 'cust_1',
        currencyCode: 'USD',
        startedAt: Date.now().toString(),
        nextBilledAt: Date.now().toString(),
        addressId: '',
        businessId: null,
        createdAt: '',
        updatedAt: '',
        firstBilledAt: null,
        pausedAt: null,
        canceledAt: null,
        discount: null,
        collectionMode: 'automatic',
        billingDetails: null,
        currentBillingPeriod: null,
        billingCycle: {
          interval: '',
          frequency: 0
        },
        scheduledChange: null,
        managementUrls: null,
        items: [],
        importMeta: null,
        recurringTransactionDetails: null
      },
    });

    const product = {
      id: 'prod_1',
      name: 'Pro',
      type: null,
      description: 'Pro plan',
      taxCategory: 'saas',
      imageUrl: null,
      customData: null,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      importMeta: null,
      prices: [],
    };

    const subscription = {
      id: 'sub_1',
      status: 'active',
      customerId: 'cust_1',
      addressId: 'addr_1',
      businessId: null,
      currencyCode: 'USD',
      createdAt: now,
      updatedAt: now,
      startedAt: now,
      firstBilledAt: null,
      nextBilledAt: now,
      pausedAt: null,
      canceledAt: null,
      discount: null,
      collectionMode: 'automatic',
      billingDetails: null,
      currentBillingPeriod: null,
      billingCycle: { interval: 'month', frequency: 1 },
      scheduledChange: null,
      managementUrls: { updatePaymentMethod: 'https://example.com/update', cancel: 'https://example.com/cancel' },
      items: [
        {
          status: 'active',
          quantity: 1,
          recurring: true,
          createdAt: now,
          updatedAt: now,
          previouslyBilledAt: null,
          nextBilledAt: now,
          trialDates: null,
          price: {
            id: 'price_1',
            productId: 'prod_1',
            description: 'Monthly',
            name: 'Monthly',
            type: 'recurring',
            billingCycle: { interval: 'month', frequency: 1 },
            trialPeriod: null,
            taxMode: 'tax_included',
            unitPrice: { amount: '1000', currencyCode: 'USD' },
            unitPriceOverrides: [],
            quantity: {},
            status: 'active',
            createdAt: now,
            updatedAt: now,
            customData: null,
            importMeta: null,
            product: null,
          },
          product: {
            id: 'prod_1',
            name: 'Pro',
            type: null,
            description: 'Pro plan',
            taxCategory: 'saas',
            imageUrl: null,
            customData: null,
            status: 'active',
            createdAt: now,
            updatedAt: now,
            importMeta: null,
            prices: [],
          },
        },
      ],
      customData: null,
      importMeta: null,
      nextTransaction: null,
      recurringTransactionDetails: null,
    };

    jest.spyOn(paddleService.products, 'get').mockResolvedValue(product as any);
    jest.spyOn(paddleService.subscriptions, 'get').mockResolvedValue(subscription as any);

    const agent = request.agent(app.callback());
    await agent
      .post('/account/sign-in')
      .send({ email: user.email, password: 'Password123!' })
      .expect(200);

    await agent
      .get('/subscriptions/current')
      .expect(200)
      .expect((res) => {
        expect(res.body?.subscriptionId).toBe('sub_1');
      });
  });

  it('cancels current subscription', async () => {
    const { agent } = await createAuthAgent({
       subscription: {
        id: 'stored_1',
        status: 'active',
        customerId: 'cust_1',
        currencyCode: 'USD',
        startedAt: Date.now().toString(),
        nextBilledAt: Date.now().toString(),
        addressId: '',
        businessId: null,
        createdAt: '',
        updatedAt: '',
        firstBilledAt: null,
        pausedAt: null,
        canceledAt: null,
        discount: null,
        collectionMode: 'automatic',
        billingDetails: null,
        currentBillingPeriod: null,
        billingCycle: {
          interval: '',
          frequency: 0
        },
        scheduledChange: null,
        managementUrls: null,
        items: [],
        importMeta: null,
        recurringTransactionDetails: null
      },
    });

    jest.spyOn(paddleService.subscriptions, 'cancel').mockResolvedValue({} as any);

    await agent
      .post('/subscriptions/cancel')
      .expect(204);
  });
});
