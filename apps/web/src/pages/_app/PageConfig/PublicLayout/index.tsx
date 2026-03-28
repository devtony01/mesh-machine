import { FC, ReactElement } from 'react';
import Link from 'next/link';
import { Anchor, AppShell, Button, Group } from '@mantine/core';

import { LogoImage } from 'public/images';

import { RoutePath } from 'routes';

interface PublicLayoutProps {
  children: ReactElement;
}

const PublicLayout: FC<PublicLayoutProps> = ({ children }) => (
  <AppShell>
    <AppShell.Header h={64} p={0} bg="gray.0">
      <Group h={64} px={24} justify="space-between" bg="white" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
        <Anchor component={Link} href={RoutePath.Home}>
          <LogoImage />
        </Anchor>
        <Group gap="sm">
          <Button component={Link} href={RoutePath.Pricing} variant="subtle">
            Pricing
          </Button>
          <Button component={Link} href={RoutePath.SignIn} variant="default">
            Sign in
          </Button>
          <Button component={Link} href={RoutePath.SignUp}>
            Get started
          </Button>
        </Group>
      </Group>
    </AppShell.Header>
    <AppShell.Main p={32} pt={96}>
      {children}
    </AppShell.Main>
  </AppShell>
);

export default PublicLayout;
