import { createTheme, DEFAULT_THEME } from '@mantine/core';

import * as components from './components';

const theme = createTheme({
  fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
  fontFamilyMonospace: 'Monaco, Courier, monospace',
  headings: {
    fontFamily: `Inter, ${DEFAULT_THEME.fontFamily}`,
    fontWeight: '600',
  },
  primaryColor: 'dark',
  defaultRadius: 'md',
  components,
});

export default theme;
