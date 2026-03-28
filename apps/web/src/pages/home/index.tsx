import { NextPage } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { Button, Card, Group, Image, SimpleGrid, Stack, Text, ThemeIcon } from '@mantine/core';
import { IconBolt, IconCloudUpload, IconRobot } from '@tabler/icons-react';

import { PageHeader } from 'components';

import { RoutePath } from 'routes';

const Landing: NextPage = () => (
  <>
    <Head>
      <title>AutoRig Studio</title>
    </Head>

    <Stack gap="xl">
      <PageHeader
        title="AutoRig Studio"
        subtitle="Rig meshes faster with automated pipelines, realtime tracking, and reusable assets."
      />

      <Group justify="space-between" align="center" wrap="wrap">
        <Stack gap={12} maw={520}>
          <Text size="lg" fw={600}>
            Ship production-ready rigs without the manual backlog.
          </Text>
          <Text c="dimmed">
            Upload meshes and monitor jobs end-to-end in a single workspace. Built for teams shipping
            animation-ready assets at scale.
          </Text>
          <Group>
            <Button component={Link} href={RoutePath.SignUp}>
              Get started
            </Button>
            <Button component={Link} href={RoutePath.SignIn} variant="default">
              Sign in
            </Button>
          </Group>
        </Stack>
        <Card withBorder radius="lg" p="lg" maw={420}>
          <Stack gap={12}>
            <Image
              src="/images/landing-hero.png"
              alt="AutoRig dashboard preview"
              radius="md"
              fit="cover"
            />
            <Stack gap={6}>
              <Text fw={600}>What you get</Text>
              <Text size="sm" c="dimmed">
                Credits, realtime updates, and artifact exports managed for you.
              </Text>
              <Button component={Link} href={RoutePath.Pricing} variant="light">
                View plans
              </Button>
            </Stack>
          </Stack>
        </Card>
      </Group>

      <SimpleGrid cols={{ base: 1, md: 3 }} spacing="lg">
        {[
          {
            icon: IconCloudUpload,
            title: 'Fast uploads',
            description: 'Send mesh, textures, and motion data with secure uploads.',
          },
          {
            icon: IconRobot,
            title: 'Automated pipeline',
            description: 'Run the AutoRig pipeline and track status in real time.',
          },
          {
            icon: IconBolt,
            title: 'Ready-to-export',
            description: 'Retrieve GLB exports and assets from a single job record.',
          },
        ].map((item) => (
          <Card key={item.title} withBorder radius="lg" p="lg">
            <Stack gap={8}>
              <ThemeIcon size={36} radius="md" variant="light">
                <item.icon size={18} />
              </ThemeIcon>
              <Text fw={600}>{item.title}</Text>
              <Text size="sm" c="dimmed">
                {item.description}
              </Text>
            </Stack>
          </Card>
        ))}
      </SimpleGrid>
    </Stack>
  </>
);

export default Landing;
