import { z } from 'zod';
export const paddleCustomDataSchema = z.record(z.string(), z.any()).optional();

const paddleTimePeriodSchema = z
  .object({
    interval: z.string(),
    frequency: z.number(),
  })
  .strict();

const paddleMoneySchema = z
  .object({
    amount: z.string(),
    currencyCode: z.string(),
  })
  .strict();

export const paddlePriceSchema = z
  .object({
    id: z.string(),
    productId: z.string(),
    description: z.string(),
    type: z.string(),
    name: z.string().nullable().optional(),
    billingCycle: paddleTimePeriodSchema.nullable().optional(),
    trialPeriod: paddleTimePeriodSchema.nullable().optional(),
    taxMode: z.string(),
    unitPrice: paddleMoneySchema,
    unitPriceOverrides: z.array(z.any()).nullable(),
    quantity: z.record(z.string(), z.any()),
    status: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
    customData: paddleCustomDataSchema.nullable().optional(),
    importMeta: z.record(z.string(), z.any()).nullable().optional(),
    product: z.record(z.string(), z.any()).nullable().optional(),
  })
  .strict();

export const paddleProductSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    type: z.string().nullable(),
    description: z.string().nullable(),
    taxCategory: z.string(),
    imageUrl: z.string().nullable(),
    customData: paddleCustomDataSchema.nullable(),
    status: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
    importMeta: z.record(z.string(), z.any()).nullable(),
    prices: z
      .array(
        z
          .object({
            id: z.string(),
            productId: z.string(),
            description: z.string(),
            name: z.string().nullable(),
            type: z.string(),
            billingCycle: paddleTimePeriodSchema.nullable(),
            trialPeriod: paddleTimePeriodSchema.nullable(),
            taxMode: z.string(),
            unitPrice: paddleMoneySchema,
            unitPriceOverrides: z.array(z.any()),
            quantity: z.record(z.string(), z.any()),
            status: z.string(),
            createdAt: z.string(),
            updatedAt: z.string(),
            customData: paddleCustomDataSchema.nullable(),
            importMeta: z.record(z.string(), z.any()).nullable(),
            product: z.record(z.string(), z.any()).nullable(),
          })
          .strict(),
      )
      .nullable(),
  })
  .strict();

const paddleSubscriptionItemSchema = z
  .object({
    status: z.string(),
    quantity: z.number(),
    recurring: z.boolean(),
    createdAt: z.string(),
    updatedAt: z.string(),
    previouslyBilledAt: z.string().nullable(),
    nextBilledAt: z.string().nullable(),
    trialDates: z.record(z.string(), z.any()).nullable(),
    price: z
      .object({
        id: z.string(),
        productId: z.string(),
        description: z.string(),
        name: z.string().nullable(),
        type: z.string(),
        billingCycle: paddleTimePeriodSchema.nullable(),
        trialPeriod: paddleTimePeriodSchema.nullable(),
        taxMode: z.string(),
        unitPrice: paddleMoneySchema,
        unitPriceOverrides: z.array(z.any()),
        quantity: z.record(z.string(), z.any()),
        status: z.string(),
        createdAt: z.string(),
        updatedAt: z.string(),
        customData: paddleCustomDataSchema.nullable(),
        importMeta: z.record(z.string(), z.any()).nullable(),
        product: z.record(z.string(), z.any()).nullable(),
      })
      .strict(),
    product: z
      .object({
        id: z.string(),
        name: z.string(),
        type: z.string().nullable(),
        description: z.string().nullable(),
        taxCategory: z.string(),
        imageUrl: z.string().nullable(),
        customData: paddleCustomDataSchema.nullable(),
        status: z.string(),
        createdAt: z.string(),
        updatedAt: z.string(),
        importMeta: z.record(z.string(), z.any()).nullable(),
        prices: z.array(z.any()).nullable(),
      })
      .strict(),
  })
  .strict();

export const paddleSubscriptionSchema = z
  .object({
    id: z.string(),
    status: z.string(),
    customerId: z.string(),
    addressId: z.string(),
    businessId: z.string().nullable(),
    currencyCode: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
    startedAt: z.string().nullable(),
    firstBilledAt: z.string().nullable(),
    nextBilledAt: z.string().nullable(),
    pausedAt: z.string().nullable(),
    canceledAt: z.string().nullable(),
    discount: z.record(z.string(), z.any()).nullable(),
    collectionMode: z.string(),
    billingDetails: z.record(z.string(), z.any()).nullable(),
    currentBillingPeriod: z.record(z.string(), z.any()).nullable(),
    billingCycle: z.object({ interval: z.string(), frequency: z.number() }).strict(),
    scheduledChange: z.record(z.string(), z.any()).nullable(),
    managementUrls: z
      .object({
        updatePaymentMethod: z.string().nullable(),
        cancel: z.string(),
      })
      .nullable(),
    items: z.array(
      paddleSubscriptionItemSchema
    ),
    customData: paddleCustomDataSchema.nullable(),
    importMeta: z.record(z.string(), z.any()).nullable(),
    nextTransaction: z
      .object({
        details: z
          .object({
            totals: z
              .object({
                total: z.union([z.string(), z.number()]).optional(),
              })
              .optional(),
          })
          .optional(),
      })
      .nullable()
      .optional(),
    recurringTransactionDetails: z.record(z.string(), z.any()).nullable(),
  })
  .strict();

export const paddleWebhookEventSchema = z
  .object({
    eventType: z.string(),
    data: z.object({
      id: z.string()
    }),
  })
  .strict();

export const paddleSubscriptionUpdateSchema = paddleSubscriptionSchema.partial();

export const paddleListPriceQueryParametersSchema = z.object({
  after: z.string().optional(),
  id: z.array(z.string()).optional(),
  type: z.array(z.string()).optional(),
  include: z.array(z.string()).optional(),
  orderBy: z.string().optional(),
  perPage: z.number().optional(),
  productId: z.array(z.string()).optional(),
  status: z.array(z.string()).optional(),
  recurring:z.boolean().optional()
});

