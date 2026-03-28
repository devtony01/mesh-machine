import { NextPage } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Button, Card, Group, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { useForm } from 'react-hook-form';

import { projectApi } from 'resources/project';

import { PageHeader } from 'components';

import { RoutePath } from 'routes';

import { CreateProjectParams } from 'types';

const Home: NextPage = () => {
  const router = useRouter();
  const { data: projects } = projectApi.useList({ page: 1, perPage: 6, sort: { createdOn: 'desc' } });
  const { mutate: createProject, isPending } = projectApi.useCreate();
  const { register, handleSubmit, reset } = useForm<CreateProjectParams>();

  const onSubmit = (data: CreateProjectParams) => {
    createProject(data, {
      onSuccess: (createdProject) => {
        reset();
        router.push(`${RoutePath.Studio}?projectId=${createdProject._id}`);
      },
    });
  };

  const handleOpenStudio = () => {
    if (isPending) return;
    createProject(
      { name: 'Untitled Project' },
      {
        onSuccess: (createdProject) => {
          reset();
          router.push(`${RoutePath.Studio}?projectId=${createdProject._id}`);
        },
      },
    );
  };

  return (
    <>
      <Head>
        <title>AutoRig Projects</title>
      </Head>

      <Stack gap="xl">
        <PageHeader
          title="AutoRig Projects"
          subtitle="Create new projects, launch jobs, and manage your latest rigs."
        />
        <Card withBorder radius="lg" p="xl">
          <Stack gap="sm" component="form" onSubmit={handleSubmit(onSubmit)}>
            <Title order={2}>Create a new AutoRig project</Title>
            <Text c="dimmed">
              Start a new rigging job, upload your assets, and preview the resulting GLB in the studio.
            </Text>
            <Group align="end" wrap="wrap">
              <TextInput
                label="Project name"
                placeholder="Spiderman rig"
                {...register('name')}
                w={320}
                required
              />
              <Button type="submit" loading={isPending}>
                Create project
              </Button>
              <Button variant="light" onClick={handleOpenStudio} loading={isPending}>
                Open studio
              </Button>
            </Group>
          </Stack>
        </Card>

        <Stack gap="md">
          <Group justify="space-between" align="center">
            <Title order={3}>Recent projects</Title>
          </Group>
          <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="lg">
            {projects?.results?.map((project) => (
              <Card key={project._id} withBorder radius="lg" p="lg">
                <Stack gap="xs">
                  <Text fw={600}>{project.name}</Text>
                  {project.description && (
                    <Text size="sm" c="dimmed">
                      {project.description}
                    </Text>
                  )}
                  <Group>
                    <Button size="xs" component={Link} href={`${RoutePath.Studio}?projectId=${project._id}`}>
                      Open studio
                    </Button>
                  </Group>
                </Stack>
              </Card>
            ))}
            {!projects?.results?.length && (
              <Card withBorder radius="lg" p="lg">
                <Text size="sm" c="dimmed">
                  No projects yet. Create your first project to get started.
                </Text>
              </Card>
            )}
          </SimpleGrid>
        </Stack>
      </Stack>
    </>
  );
};

export default Home;
