import { useState } from 'react';
import { useRouter } from 'next/router';
import { Stack, Tooltip, UnstyledButton } from '@mantine/core';
import {
  IconCreditCard,
  IconCube,
  IconHome2,
  IconLogout,
  IconSwitchHorizontal,
  IconUserCircle,
} from '@tabler/icons-react';

import { RoutePath } from 'routes';

import classes from './Navbar.module.css';

interface NavbarLinkProps {
  icon: typeof IconHome2;
  label: string;
  active?: boolean;
  href?: RoutePath;
  onClick?: () => void;
}

const NavbarLink = ({ icon: Icon, label, active, href, onClick }: NavbarLinkProps) => {
  const router = useRouter();

  const handleClick = () => {
    onClick?.();
    if (href) router.push(href);
  };

  return (
    <Tooltip label={label} position="right" transitionProps={{ duration: 0 }}>
      <UnstyledButton
        onClick={handleClick}
        className={classes.link}
        data-active={active || undefined}
        aria-label={label}
      >
        <Icon size={20} stroke={1.5} />
      </UnstyledButton>
    </Tooltip>
  );
};

const Navbar = () => {
  const [active, setActive] = useState(1);

  const links = [
    { label: 'Dashboard', icon: IconHome2, href: RoutePath.Dashboard },
    { label: 'Studio', icon: IconCube, href: RoutePath.Studio },
    { label: 'Pricing', icon: IconCreditCard, href: RoutePath.Pricing },
    { label: 'Profile', icon: IconUserCircle, href: RoutePath.Profile },
  ].map((link, index) => (
    <NavbarLink
      {...link}
      key={link.label}
      active={index === active}
      onClick={() => setActive(index)}
    />
  ));

  return (
    <nav className={classes.navbar}>
      <div className={classes.navbarMain}>
        <Stack justify="center" gap={0}>
          {links}
        </Stack>
      </div>

      <Stack justify="center" gap={0}>
        <NavbarLink icon={IconSwitchHorizontal} label="Change account" />
        <NavbarLink icon={IconLogout} label="Logout" />
      </Stack>
    </nav>
  );
};

export default Navbar;
