import { NextPage } from 'next';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Button, Stack, Text } from '@mantine/core';

import { PageHeader } from 'components';

import { RoutePath } from 'routes';

const NotFound: NextPage = () => {
  const { replace } = useRouter();

  return (
    <>
      <Head>
        <title>Page not found</title>
      </Head>

      <Stack h="100vh" w={328} justify="center" m="auto">
        <PageHeader title="Page not found" subtitle="The link might be broken or removed." />

        <Text mx={0} mt={20} mb={24} c="gray.6">
          The page you are looking for may have been removed, or the link you followed may be broken.
        </Text>

        <Button onClick={() => replace(RoutePath.Home)}>Go to homepage</Button>
      </Stack>
    </>
  );
};

export default NotFound;
