import {ReactNode } from 'react';
import { Box, BoxProps, createPolymorphicComponent,PaperProps } from '@mantine/core';

type SurfaceProps = { children: ReactNode } & BoxProps & PaperProps;

const Surface = createPolymorphicComponent<'div', SurfaceProps>(
  ({ ref, children, ...others }: SurfaceProps & { ref?: React.RefObject<HTMLDivElement | null> }) => (
    <Box component="div" {...others} ref={ref}>
      {children}
    </Box>
  ),
);

Surface.displayName = 'Surface';

export default Surface;
