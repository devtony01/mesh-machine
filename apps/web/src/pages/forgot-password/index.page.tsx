import { NextPage } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Anchor, Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { accountApi } from 'resources/account';

import { PageHeader } from 'components';

import { handleApiError } from 'utils';

import { RoutePath } from 'routes';

import { forgotPasswordSchema } from 'schemas';
import { ForgotPasswordParams } from 'types';

const ForgotPassword: NextPage = () => {
  const router = useRouter();

  const {
    mutate: forgotPassword,
    isPending: isForgotPasswordPending,
    isSuccess: isForgotPasswordSuccess,
  } = accountApi.useForgotPassword();

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<ForgotPasswordParams>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const email = watch('email');

  const onSubmit = (data: ForgotPasswordParams) =>
    forgotPassword(data, {
      onError: (e) => handleApiError(e, setError),
    });

  if (isForgotPasswordSuccess && email) {
    return (
      <>
        <Head>
          <title>Forgot password</title>
        </Head>
        <Stack w={328}>
          <PageHeader title="Reset link sent" subtitle="Check your email to continue." />

          <Text>
            A link to reset your password has just been sent to{' '}
            <Text fw={600} span>
              {email}
            </Text>
            . Please check your email inbox and follow the directions to reset your password.
          </Text>

          <Button onClick={() => router.push(RoutePath.SignIn)}>Back to Sign In</Button>
        </Stack>
      </>
    );
  }

  return (
    <>
      <Head>
        <title>Forgot password</title>
      </Head>

      <Stack w={400} fz={18} gap={24}>
        <PageHeader title="Forgot password" subtitle="We’ll email you a reset link." />

        <Text m={0}>Please enter your email and we&apos;ll send a link to reset your password.</Text>

        <form onSubmit={handleSubmit(onSubmit)}>
          <Stack gap={34}>
            <TextInput
              {...register('email')}
              type="email"
              label="Email address"
              placeholder="Enter your email address"
              error={errors.email?.message}
            />

            <Button type="submit" loading={isForgotPasswordPending}>
              Send reset link
            </Button>
          </Stack>
        </form>

        <Group justify="center">
          Have an account?
          <Anchor component={Link} href={RoutePath.SignIn}>
            Sign in
          </Anchor>
        </Group>
      </Stack>
    </>
  );
};

export default ForgotPassword;
