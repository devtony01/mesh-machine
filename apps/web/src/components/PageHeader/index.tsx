import {
  Breadcrumbs,
  BreadcrumbsProps,
  Flex,
  Paper,
  PaperProps,
  rem,
  Stack,
  Text,
  Title,
  useMantineTheme,
} from '@mantine/core';
import { useColorScheme } from '@mantine/hooks';
import type { ReactNode } from 'react';

import Surface from '../Surface';

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  breadcrumbItems?: ReactNode;
} & PaperProps;

const PageHeader = ({ title, subtitle, breadcrumbItems, ...others }: PageHeaderProps) => {
  const theme = useMantineTheme();
  const colorScheme = useColorScheme();

  const breadcrumbsProps: Omit<BreadcrumbsProps, 'children'> = {
    style: {
      a: {
        padding: rem(6),
        borderRadius: theme.radius.sm,
        fontWeight: 500,
        color: colorScheme === 'dark' ? theme.white : theme.black,
        '&:hover': {
          transition: 'all ease 150ms',
          backgroundColor: colorScheme === 'dark' ? theme.colors.dark[5] : theme.colors.gray[2],
          textDecoration: 'none',
        },
      },
    },
  };

  return (
    <>
      <Surface component={Paper} style={{ backgroundColor: 'transparent' }} {...others}>
        <Flex direction={{ base: 'column', sm: 'row' }} justify="space-between" gap="sm">
          <Stack gap={4}>
            <Title order={2}>{title}</Title>
            {subtitle && (
              <Text c="dimmed" size="sm">
                {subtitle}
              </Text>
            )}
          </Stack>
          {breadcrumbItems && <Breadcrumbs {...breadcrumbsProps}>{breadcrumbItems}</Breadcrumbs>}
        </Flex>
      </Surface>
    </>
  );
};

export default PageHeader;
