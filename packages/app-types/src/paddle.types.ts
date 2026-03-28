import { z } from 'zod';

import { paddleProductSchema, paddleSubscriptionSchema, paddlePriceSchema, paddleListPriceQueryParametersSchema, paddleCustomDataSchema } from 'schemas';

export type PaddleProduct = z.infer<typeof paddleProductSchema>;
export type PaddleSubscription = z.infer<typeof paddleSubscriptionSchema>;
export type PaddlePrice = z.infer<typeof paddlePriceSchema>;
export type PaddleListPriceQueryParameters = z.infer<typeof paddleListPriceQueryParametersSchema>;
export type PaddleCustomData = z.infer<typeof paddleCustomDataSchema>;