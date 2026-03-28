import { Avatar, UnstyledButton, UnstyledButtonProps, useMantineTheme } from '@mantine/core';

import { accountApi } from 'resources/account';

const MenuToggle = ({ ref, ...props }: UnstyledButtonProps & { ref?: React.RefObject<HTMLButtonElement | null> }) => {
  const { primaryColor } = useMantineTheme();

  const { data: account } = accountApi.useGet();

  if (!account) return null;

  return (
    <UnstyledButton ref={ref} aria-label="Menu Toggle" {...props}>
      <Avatar src={account.avatarUrl} color={primaryColor} radius="xl" alt="Avatar">
        {account.firstName.charAt(0)}
        {account.lastName.charAt(0)}
      </Avatar>
    </UnstyledButton>
  );
};

MenuToggle.displayName = 'MenuToggle';

export default MenuToggle;
