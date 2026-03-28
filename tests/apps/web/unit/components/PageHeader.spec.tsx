import { render, screen } from '@testing-library/react';

import PageHeader from '../../../../apps/web/src/components/PageHeader';

describe('PageHeader component', () => {
  it('Given title and subtitle, when rendering, then both are visible', () => {
    // Arrange
    render(<PageHeader title="AutoRig Studio" subtitle="Keep shipping" />);

    // Assert
    expect(screen.getByText('AutoRig Studio')).toBeInTheDocument();
    expect(screen.getByText('Keep shipping')).toBeInTheDocument();
  });
});
