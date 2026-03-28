import { FC } from 'react';
import Link from 'next/link';
import { Badge, Button, Card, Group, Stack, Text } from '@mantine/core';

import { accountApi } from 'resources/account';
import { subscriptionApi } from 'resources/subscription';

import { PaddlePrice } from 'types';

interface PriceCardProps {
  price: PaddlePrice;
}

const convertToDecimal = (amount: number) => Math.floor(amount) / 100;

const formatPrice = (amount: number, currency: string = 'USD') =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(convertToDecimal(amount));

const PriceCard: FC<PriceCardProps> = ({ price }) => {
  const { data: account } = accountApi.useGet();
  const { data: subscription } = subscriptionApi.useGetCurrent();

  if (!price) {
    return (
      <Card withBorder radius="lg" p="lg">
        <Stack gap="sm">
          <Button variant="light" disabled>
            Unavailable
          </Button>
        </Stack>
      </Card>
    );
  }

  const isCurrent = subscription?.items?.some((item) => item.price.id === price.id) ?? false;
  const interval = price.billingCycle?.interval ?? 'month';
  const credits = typeof price.customData?.credits === 'number' ? price.customData?.credits : null;

  return (
    <Card withBorder radius="lg" p="lg">
      <Stack gap="sm">
        <Group justify="space-between" align="center">
          <Text fw={600}>{price.name || price.description}</Text>
          {isCurrent && (
            <Badge variant="light" color="green">
              Current
            </Badge>
          )}
        </Group>
        <Group gap="xs" align="baseline">
          <Text fw={700} size="xl">
            {formatPrice(Number(price.unitPrice.amount), price.unitPrice.currencyCode)}
          </Text>
          <Text size="sm" c="dimmed">
            per {interval}
          </Text>
        </Group>
        {credits !== null && (
          <Text size="sm" c="dimmed">
            {credits} credits included
          </Text>
        )}
        <Button
          component={Link}
          href={isCurrent ? '/pricing' : `/checkout/${price.id}`}
          variant={isCurrent ? 'light' : 'filled'}
          disabled={!account}
          fullWidth
        >
          {isCurrent ? 'Current plan' : 'Get started'}
        </Button>
      </Stack>
    </Card>
  );
};

export default PriceCard;
