import Head from 'next/head';
import Link from 'next/link';
import {
  ActionIcon,
  AppShell,
  Box,
  Burger,
  Button,
  Group,
  Menu,
  NavLink,
  Paper,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { shallow } from 'zustand/shallow';
import {
  IconArrowsMaximize,
  IconBell,
  IconCreditCard,
  IconGift,
  IconHelpCircle,
  IconLogout,
  IconRun,
  IconSparkles,
  IconCube,
  IconUserCircle,
} from '@tabler/icons-react';

import { accountApi } from 'resources/account';

import { RoutePath } from 'routes';

import { JobList, ViewerPanel, Workspace } from './components';
import { useUiStore } from './stores';

import classes from './index.module.css';

const workspaceTools = [
  { label: '3D', icon: IconCube, value: 'three-d' as const },
  { label: 'Rig', icon: IconRun, value: 'rig' as const },
  { label: 'Convert', icon: IconArrowsMaximize, value: 'convert' as const },
];

const navItems = [
  { label: 'Workspace', href: RoutePath.Studio },
  { label: 'Community', href: RoutePath.Dashboard },
  { label: 'My Assets', href: RoutePath.Dashboard },
  { label: 'API', href: RoutePath.Profile },
  { label: 'Learn', href: RoutePath.Pricing },
];

const StudioPage = () => {
  const { data: account } = accountApi.useGet();
  const { mutate: signOut } = accountApi.useSignOut();
  const { workspace, navbarOpened, toggleNavbar, closeNavbar, setWorkspace } = useUiStore(
    (state) => ({
      workspace: state.workspace,
      navbarOpened: state.navbarOpened,
      toggleNavbar: state.toggleNavbar,
      closeNavbar: state.closeNavbar,
      setWorkspace: state.setWorkspace,
    }),
    shallow,
  );

  return (
    <>
      <Head>
        <title>Studio</title>
      </Head>

      <AppShell
        className={classes.workspace}
        header={{ height: 56 }}
        navbar={{ width: 260, breakpoint: 'lg', collapsed: { desktop: true, mobile: !navbarOpened } }}
        padding={0}
      >
        <AppShell.Navbar className={classes.mobileNavbar}>
          <Stack className={classes.mobileNavbarInner} gap={8}>
            <Group grow className={classes.mobilePipelineSwitch}>
              {workspaceTools.map((tool) => (
                <UnstyledButton
                  key={tool.value}
                  className={`${classes.mobilePipelineBtn} ${workspace === tool.value ? classes.mobilePipelineBtnActive : ''}`}
                  onClick={() => {
                    setWorkspace(tool.value);
                    closeNavbar();
                  }}
                >
                  {tool.label}
                </UnstyledButton>
              ))}
            </Group>
            {navItems.map((item) => (
              <NavLink
                key={item.label}
                className={classes.mobileNavLink}
                component={Link}
                href={item.href}
                label={item.label}
                onClick={closeNavbar}
              />
            ))}
          </Stack>
        </AppShell.Navbar>

        <AppShell.Header className={classes.header}>
          <Group className={classes.headerLeft} gap={14} wrap="nowrap">
            <Burger opened={navbarOpened} onClick={toggleNavbar} hiddenFrom="lg" size="sm" aria-label="Toggle navigation" />
            <Text className={classes.logo}>Ship Studio</Text>
            <Group className={classes.nav} gap={6} wrap="nowrap">
              {navItems.map((item) => (
                <NavLink key={item.label} className={classes.navItem} component={Link} href={item.href} label={item.label} />
              ))}
            </Group>
          </Group>

          <Group className={classes.headerRight} gap={8} wrap="nowrap">
            <Paper className={classes.credits} withBorder>
              <Group gap={8} wrap="nowrap">
                <IconSparkles size={14} stroke={1.7} />
                <Text className={classes.creditsValue}>0</Text>
                <Button size="compact-xs" className={classes.upgradeButton}>
                  Upgrade
                </Button>
              </Group>
            </Paper>
            <ActionIcon className={classes.iconButton} variant="subtle" aria-label="Gift">
              <IconGift size={18} stroke={1.6} />
            </ActionIcon>
            <ActionIcon className={classes.iconButton} variant="subtle" aria-label="Help">
              <IconHelpCircle size={18} stroke={1.6} />
            </ActionIcon>
            <ActionIcon className={classes.iconButton} variant="subtle" aria-label="Notifications">
              <IconBell size={18} stroke={1.6} />
            </ActionIcon>
            <Menu position="bottom-end" withinPortal zIndex={400}>
              <Menu.Target>
                <ActionIcon className={classes.avatarButton} radius="xl" variant="subtle" aria-label="Profile menu">
                  <Text fw={800} size="xs">
                    {(account?.firstName?.charAt(0) || account?.email?.charAt(0) || 'U').toUpperCase()}
                  </Text>
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item component={Link} href={RoutePath.Profile} leftSection={<IconUserCircle size={16} />}>
                  Profile settings
                </Menu.Item>
                <Menu.Item component={Link} href={RoutePath.Pricing} leftSection={<IconCreditCard size={16} />}>
                  Billing & credits
                </Menu.Item>
                <Menu.Item onClick={() => signOut()} leftSection={<IconLogout size={16} />}>
                  Log out
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </AppShell.Header>

        <AppShell.Main className={classes.main}>
          <Box className={classes.content}>
            <Stack className={classes.toolRail} gap={8} justify="space-between">
              <Stack className={classes.railGroup} gap={4}>
                {workspaceTools.map((tool) => (
                  <UnstyledButton
                    key={tool.value}
                    className={`${classes.railTool} ${workspace === tool.value ? classes.railToolActive : ''}`}
                    onClick={() => setWorkspace(tool.value)}
                  >
                    <tool.icon size={18} stroke={1.7} />
                    <Text size="9px" lh={1}>
                      {tool.label}
                    </Text>
                  </UnstyledButton>
                ))}
              </Stack>
            </Stack>

            <Paper className={classes.leftPanel} withBorder radius="md">
              <Group className={classes.panelHeader} justify="space-between" wrap="nowrap">
                <Text fw={700}>
                  {workspace === 'three-d' ? 'Generate Pipeline' : workspace === 'convert' ? 'Convert Pipeline' : 'Rig Pipeline'}
                </Text>
                <ActionIcon
                  className={classes.primaryIconButton}
                  aria-label="Upload"
                  onClick={() => document.getElementById('studio-dropzone')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                >
                  <IconSparkles size={14} stroke={2} />
                </ActionIcon>
              </Group>
              <Workspace />
            </Paper>

            <Paper className={classes.viewerPanel} withBorder radius="md">
              <ViewerPanel />
            </Paper>

            <JobList />
          </Box>
        </AppShell.Main>
      </AppShell>
    </>
  );
};

export default StudioPage;
