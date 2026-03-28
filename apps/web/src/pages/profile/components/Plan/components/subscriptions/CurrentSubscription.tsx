import { FC } from 'react';
import { Badge, Group, Paper, Stack, Text, Title } from '@mantine/core';

import { subscriptionApi } from 'resources/subscription';

import { Surface } from 'components';

const formatDate = (timestamp?: number | null) => {
  if (!timestamp) return '—';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(date);
};

const convertToDecimal = (amount: number) => Math.floor(amount) / 100;

const formatPrice = (amount: number, currency: string = 'USD') =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(convertToDecimal(amount));

const toNumber = (value: unknown) => {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const statusColor = (status?: string | null) => {
  const normalized = status?.toLowerCase();
  if (!normalized) return 'gray';
  if (['active', 'trialing'].includes(normalized)) return 'green';
  if (['past_due', 'paused'].includes(normalized)) return 'yellow';
  if (['canceled', 'expired', 'unpaid'].includes(normalized)) return 'red';
  return 'gray';
};

const CurrentSubscription: FC = () => {
  const { data: subscription, isLoading: isSubscriptionLoading } = subscriptionApi.useGetCurrent();

  const productId = subscription?.items?.[0]?.price?.productId || subscription?.items?.[0]?.product?.id;
  const { data: product, isLoading: isProductLoading } = subscriptionApi.useGetProduct(productId);

  if (isSubscriptionLoading || isProductLoading) {
    return (
      <Surface component={Paper} withBorder radius="lg" p="lg" shadow="xs">
        <Stack gap={8}>
          <Title order={3}>Current plan</Title>
          <Text c="dimmed">Loading subscription details…</Text>
        </Stack>
      </Surface>
    );
  }

  if (!subscription) {
    return (
      <Surface component={Paper} withBorder radius="lg" p="lg" shadow="xs">
        <Stack gap={8}>
          <Title order={3}>Current plan</Title>
          <Text c="dimmed">No active subscription yet.</Text>
        </Stack>
      </Surface>
    );
  }

  return (
    <Surface component={Paper} withBorder radius="lg" p="lg" shadow="xs">
      <Stack gap={12}>
        <Group justify="space-between" align="center">
          <div>
            <Title order={3}>{product?.name ?? 'Subscription'}</Title>
            <Text size="sm" c="dimmed">
              ID: {subscription.id}
            </Text>
          </div>
          <Badge color={statusColor(subscription.status)} variant="light">
            {subscription.status}
          </Badge>
        </Group>

        <Stack gap={6}>
          <Group justify="space-between" align="center">
            <Text size="sm" c="dimmed">
              Next billing date
            </Text>
            <Text size="sm" fw={500}>
              {formatDate(toNumber(subscription.nextBilledAt))}
            </Text>
          </Group>
          <Group justify="space-between" align="center">
            <Text size="sm" c="dimmed">
              Next charge
            </Text>
            <Text size="sm" fw={500}>
              {formatPrice(toNumber(subscription.nextTransaction?.details?.totals?.total), subscription.currencyCode)}
            </Text>
          </Group>
        </Stack>
      </Stack>
    </Surface>
  );
};

export default CurrentSubscription;
