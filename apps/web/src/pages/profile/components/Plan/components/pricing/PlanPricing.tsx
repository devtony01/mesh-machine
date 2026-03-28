import { FC } from 'react';
import { SegmentedControl, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useToggle } from '@mantine/hooks';

import { subscriptionApi } from 'resources/subscription';

import ProductCard from 'components/ProductCard';

const PlanPricing: FC = () => {
  const { data: products } = subscriptionApi.useListProducts();
  const [billingInterval, toggleInterval] = useToggle(['month', 'year'] as const);

  if (!products?.length) {
    return (
      <Stack gap={8}>
        <Title order={3}>Available plans</Title>
        <Text size="sm" c="dimmed">
          Pricing will appear once products are available.
        </Text>
      </Stack>
    );
  }

  return (
    <Stack gap={16}>
      <Stack gap={4}>
        <Title order={3}>Available plans</Title>
        <Text size="sm" c="dimmed">
          Choose a plan to add more AutoRig credits.
        </Text>
      </Stack>

      <SegmentedControl
        value={billingInterval}
        onChange={(value) => toggleInterval(value as 'month' | 'year')}
        data={[
          { label: 'Monthly', value: 'month' },
          { label: 'Yearly', value: 'year' },
        ]}
      />

      <SimpleGrid cols={{ base: 1, md: 2, lg: 3 }} spacing="lg">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            billingInterval={billingInterval}
          />
        ))}
      </SimpleGrid>
    </Stack>
  );
};

export default PlanPricing;
