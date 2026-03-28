import { FC } from 'react';
import { Stack, Title } from '@mantine/core';

import PaymentActions from './components/payments/PaymentActions';
import PlanPricing from './components/pricing/PlanPricing';
import CurrentSubscription from './components/subscriptions/CurrentSubscription';

const Plan: FC = () => {
  return (
    <Stack gap={24}>
      <Title order={2}>Plan & billing</Title>
      <CurrentSubscription />
      <PaymentActions />
      <PlanPricing />
    </Stack>
  );
};

export default Plan;
