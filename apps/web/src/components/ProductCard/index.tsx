import { FC } from 'react';
import { Badge, Card, Group, Stack, Text, Title } from '@mantine/core';

import { PriceCard } from 'components';

import { PaddleProduct } from 'types';

interface ProductCardProps {
  product: PaddleProduct;
  billingInterval?: 'month' | 'year';
}

const ProductCard: FC<ProductCardProps> = ({ product, billingInterval = 'month' }) => {
  const prices = product.prices ?? [];
  const filteredPrices = prices.filter((price) => price.billingCycle?.interval === billingInterval);

  if (!product.prices) {
    return (
      <Stack gap={8}>
        <Title order={3}>Available plans</Title>
        <Text size="sm" c="dimmed">
          Pricing will appear once product is conffigured.
        </Text>
      </Stack>
    );
  }
  return (
    <Card withBorder radius="lg" p="lg">
      <Stack gap="sm">
        <Group justify="space-between" align="center">
          <Text fw={700}>{product.name}</Text>
          <Badge variant="light" color="gray">
            {billingInterval}
          </Badge>
        </Group>
        <Text size="sm" c="dimmed">
          {product.description}
        </Text>
        {filteredPrices.length ? (
          filteredPrices.map((price) => (
            <PriceCard
              key={price.id}
              price={price}
            />
          ))
        ) : (
          <Text size="sm" c="dimmed">
            No {billingInterval} plans available for this product.
          </Text>
        )}
      </Stack>
    </Card>
  );
};

export default ProductCard;
