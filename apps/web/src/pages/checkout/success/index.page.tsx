import { FC, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Alert,
  Badge,
  Button,
  Center,
  Container,
  Grid,
  Group,
  Loader,
  Paper,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconCheck, IconShieldCheck, IconStars } from '@tabler/icons-react';

import { PageHeader } from 'components';
import { subscriptionApi } from 'resources/subscription';

const statusToLabel: Record<string, { label: string; color: string }> = {
  active: { label: 'Subscription Active', color: 'green' },
  trialing: { label: 'Trialing', color: 'blue' },
  paused: { label: 'Paused', color: 'orange' },
};

const CheckoutSuccess: FC = () => {
  const router = useRouter();
  const { data: subscription, isLoading } = subscriptionApi.useGetCurrent();

  const hasAccess = subscription && ['active', 'trialing'].includes(subscription.status);

  useEffect(() => {
    if (!isLoading && !hasAccess) {
      router.replace('/pricing');
    }
  }, [hasAccess, isLoading, router]);

  if (isLoading || !subscription) {
    return (
      <Center style={{ minHeight: '60vh' }}>
        <Stack align="center">
          <Loader />
          <Text size="sm" c="dimmed">
            Finalizing your subscription status...
          </Text>
        </Stack>
      </Center>
    );
  }

  const statusMeta = statusToLabel[subscription.status] ?? {
    label: subscription.status,
    color: 'gray',
  };

  const priceName = subscription.items?.[0]?.price?.name || subscription.items?.[0]?.price?.description;
  const billingCycle = subscription.billingCycle?.frequency
    ? `${subscription.billingCycle.interval} / ${subscription.billingCycle.frequency}`
    : 'Recurring';

  return (
    <Container size="md" py="lg">
      <Stack spacing="xl">
        <PageHeader
          title="Payment complete"
          subtitle="Your subscription is active and credits have been added."
        />

        <Paper radius="xl" p="lg" withBorder>
          <Stack spacing="md">
            <Center>
              <IconCheck size={48} color="#75d271" />
            </Center>

            <Group position="center">
              <Title order={3} align="center">
                {priceName || 'Your Ship plan is live'}
              </Title>
              <Badge color={statusMeta.color}>{statusMeta.label}</Badge>
            </Group>

            <Text align="center" c="dimmed" size="sm">
              Thank you for subscribing. Paddle has securely processed your payment and credits are ready for
              AutoRig.
            </Text>

            <Grid grow>
              <Grid.Col span={6}>
                <Text size="xs" c="dimmed" weight={600}>
                  Next billing
                </Text>
                <Text>{subscription.nextBilledAt || 'Unavailable'}</Text>
              </Grid.Col>
              <Grid.Col span={6}>
                <Text size="xs" c="dimmed" weight={600}>
                  Billing cycle
                </Text>
                <Text>{billingCycle}</Text>
              </Grid.Col>
            </Grid>

            <Alert icon={<IconShieldCheck size="1rem" />} color="blue" radius="md">
              All Paddle transactions sync automatically with Ship; update payment methods any time via your profile.
            </Alert>

            <Center>
              <Button component={Link} href="/autorig-studio">
                Launch AutoRig
              </Button>
            </Center>

            <Center>
              <Text size="xs" c="dimmed">
                Need help? Contact <Link href="/support">support</Link> and reference your Paddle receipt.
              </Text>
            </Center>
          </Stack>
        </Paper>

        <Paper radius="xl" p="lg" withBorder>
          <Stack spacing="sm">
            <Group position="apart">
              <Text weight={600}>Next steps</Text>
              <Badge leftSection={<IconStars size={14} />} variant="outline">
                You&apos;re on rate
              </Badge>
            </Group>
            <Text size="sm" color="dimmed">
              • Run AutoRig to convert more models and use your credits immediately.
            </Text>
            <Text size="sm" color="dimmed">
              • Invite teammates via workspace settings for collaborative review.
            </Text>
            <Text size="sm" color="dimmed">
              • Monitor usage trends in the <Link href="/dashboard">dashboard</Link>.
            </Text>
          </Stack>
        </Paper>
      </Stack>
    </Container>
  );
};

export default CheckoutSuccess;
