import { FC } from 'react';
import Link from 'next/link';
import { Button, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { modals } from '@mantine/modals';
import { showNotification } from '@mantine/notifications';

import { subscriptionApi } from 'resources/subscription';

import { Surface } from 'components';

import { handleApiError } from 'utils';

import { RoutePath } from 'routes';
import queryClient from 'query-client';

import { ApiError } from 'types';

const PaymentActions: FC = () => {
  const { data: subscription, isLoading: isSubscriptionLoading } = subscriptionApi.useGetCurrent();
  const { mutateAsync: cancelSubscription, isPending } = subscriptionApi.useCancel();

  const handleCancel = () => {
    modals.openConfirmModal({
      title: 'Cancel subscription',
      children: (
        <Text size="sm" c="dimmed">
          Your plan will remain active until the end of the current billing period.
        </Text>
      ),
      labels: { confirm: 'Cancel subscription', cancel: 'Keep plan' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await cancelSubscription();
          await queryClient.invalidateQueries({ queryKey: ['subscription', 'current'] });
          showNotification({
            title: 'Subscription canceled',
            message: 'Your plan will remain active until the current period ends.',
            color: 'green',
          });
        } catch (error) {
          handleApiError(error as ApiError);
        }
      },
    });
  };

  return (
    <Surface component={Paper} withBorder radius="lg" p="lg" shadow="xs">
      <Stack gap={12}>
        <Title order={3}>Payments</Title>
        <Text size="sm" c="dimmed">
          Update your payment method or change plan.
        </Text>
        <Group>
          {subscription?.managementUrls?.updatePaymentMethod && (
            <Button component="a" href={subscription.managementUrls?.updatePaymentMethod} target="_blank" rel="noreferrer">
              Update payment method
            </Button>
          )}
          <Button component={Link} href={RoutePath.Pricing} variant="outline">
            Change plan
          </Button>
          {subscription && (
            <Button color="red" variant="light" onClick={handleCancel} loading={isPending || isSubscriptionLoading}>
              Cancel subscription
            </Button>
          )}
        </Group>
      </Stack>
    </Surface>
  );
};

export default PaymentActions;
