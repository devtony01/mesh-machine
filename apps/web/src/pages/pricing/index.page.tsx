import { FC } from 'react';
import { Group, SegmentedControl, SimpleGrid, Stack } from '@mantine/core';
import { useToggle } from '@mantine/hooks';

import { subscriptionApi } from 'resources/subscription';

import { PageHeader, ProductCard } from 'components';

const Pricing: FC = () => {
  const { data: products } = subscriptionApi.useListProducts();
  const [billingInterval, toggleInterval] = useToggle(['month', 'year'] as const);

  return (
    <Stack gap="xl">
      <PageHeader
        title="Plans & credits"
        subtitle="Choose a plan to add more AutoRig credits and keep your studio running."
      />
      <Group justify="space-between" align="center">
        <SegmentedControl
          value={billingInterval}
          onChange={(value) => toggleInterval(value as 'month' | 'year')}
          data={[
            { label: 'Monthly', value: 'month' },
            { label: 'Yearly', value: 'year' },
          ]}
        />
      </Group>
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
        {products?.map((product) => (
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

export default Pricing;
