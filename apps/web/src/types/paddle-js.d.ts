declare module '@paddle/paddle-js' {
  export type Environments = 'sandbox' | 'production';

  export interface CheckoutOpenOptions {
    customer?: { email?: string };
    items?: Array<{ priceId: string; quantity?: number }>;
    customData?: Record<string, unknown>;
  }

  export interface Paddle {
    Initialized?: boolean;
    Checkout: {
      open: (options: CheckoutOpenOptions) => void;
    };
  }

  export const initializePaddle: (options: Record<string, unknown>) => Promise<Paddle | undefined>;
}
