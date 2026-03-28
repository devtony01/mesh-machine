'use client';

import { useEffect, useMemo, useState } from 'react';
import type { NextPage } from 'next';
import { useParams } from 'next/navigation';
import { Alert, Box, Group, Loader, Paper, Stack, Text, Title, useMantineTheme } from '@mantine/core';
import type { Environments } from '@paddle/paddle-js';
import { initializePaddle } from '@paddle/paddle-js';
import { IconAlertCircle, IconLock } from '@tabler/icons-react';

import config from 'config';

import { accountApi } from 'resources/account';
import { subscriptionApi } from 'resources/subscription';

const LIVE_CHECKOUT_BASE_URL = 'https://checkout.paddle.com';
const SANDBOX_CHECKOUT_BASE_URL = 'https://sandbox-checkout-service.paddle.com';

const Checkout: NextPage = () => {
  const params = useParams<{ priceId: string }>();
  const theme = useMantineTheme();

  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutPending, setCheckoutPending] = useState(false);

  const { data: account } = accountApi.useGet();
  const { data: price } = subscriptionApi.useGetPrice(params?.priceId);

  const checkoutEndpoint = useMemo(
    () =>
      config.NEXT_PUBLIC_PADDLE_ENV === 'sandbox'
        ? SANDBOX_CHECKOUT_BASE_URL
        : LIVE_CHECKOUT_BASE_URL,
    [],
  );

  useEffect(() => {
    if (!config.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN || !config.NEXT_PUBLIC_PADDLE_ENV || !params?.priceId) return;

    let isCancelled = false;

    const openCheckout = async () => {
      setCheckoutPending(true);
      setCheckoutError(null);

      try {
        const credits = price?.customData?.credits;

        const paddle = await initializePaddle({
          token: config.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN,
          environment: config.NEXT_PUBLIC_PADDLE_ENV as Environments,
          checkout: {
            settings: {
              variant: 'one-page',
              displayMode: 'inline',
              theme: 'light',
              allowLogout: !account?.email,
              frameTarget: 'paddle-checkout-frame',
              frameInitialHeight: 860,
              frameStyle: 'width: 100%; background-color: transparent; border: none',
              successUrl: `${config.WEB_URL}/checkout/success`,
            },
          },
        });

        if (!paddle) throw new Error('Unable to initialize Paddle checkout.');

        paddle.Checkout.open({
          customer: { email: account?.email || '' },
          items: [{ priceId: params.priceId, quantity: 1 }],
          customData: typeof credits === 'number' ? { credits } : undefined,
        });
      } catch (error) {
        if (!isCancelled) {
          setCheckoutError(
            error instanceof Error ? error.message : 'Unable to open Paddle checkout. Please try again.',
          );
        }
      } finally {
        if (!isCancelled) {
          setCheckoutPending(false);
        }
      }
    };

    openCheckout();

    return () => {
      isCancelled = true;
    };
  }, [account?.email, params?.priceId, price?.customData?.credits]);

  return (
    <Box
      style={{
        height: '100dvh',
        minHeight: 620,
        overflow: 'hidden',
        display: 'grid',
        gridTemplateColumns: '360px 1fr',
        background: `linear-gradient(145deg, ${theme.colors.blue[9]} 0%, ${theme.colors.cyan[8]} 50%, ${theme.colors.teal[8]} 100%)`,
      }}
    >
      <Paper
        radius={0}
        p="lg"
        style={{
          height: '100%',
          overflow: 'hidden',
          borderRight: `1px solid ${theme.colors.gray[3]}`,
          display: 'flex',
          flexDirection: 'column',
          gap: theme.spacing.md,
        }}
      >
        <Stack gap={4}>
          <Text size="xs" fw={700} tt="uppercase" c="dimmed" style={{ letterSpacing: 1 }}>
            Checkout
          </Text>
          <Title order={3}>{price?.name || 'Selected plan'}</Title>
          <Text size="sm" c="dimmed">
            {price?.description || 'Secure one-page checkout powered by Paddle.'}
          </Text>
        </Stack>

        {checkoutPending ? (
          <Group gap="sm">
            <Loader size="sm" />
            <Text size="sm">Initializing checkout...</Text>
          </Group>
        ) : null}

        {checkoutError ? (
          <Alert icon={<IconAlertCircle size={16} />} color="red" title="Checkout error">
            {checkoutError}
          </Alert>
        ) : null}

        <Box style={{ marginTop: 'auto' }}>
          <Group gap={6} wrap="nowrap" align="flex-start">
            <IconLock size={16} />
            <Text size="xs" c="dimmed">
              {checkoutEndpoint}
            </Text>
          </Group>
        </Box>
      </Paper>

      <Box
        style={{
          height: '100%',
          overflow: 'hidden',
          backgroundColor: theme.colors.gray[0],
        }}
      >
        <div
          className="paddle-checkout-frame"
          style={{
            height: '100%',
            minHeight: '100%',
          }}
        />
      </Box>
    </Box>
  );
};

export default Checkout;
