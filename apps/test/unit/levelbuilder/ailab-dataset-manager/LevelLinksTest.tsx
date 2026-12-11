import {render, screen, within} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import LevelLinks, {
  type NamingLevel,
} from '@cdo/apps/levelbuilder/ailab-dataset-manager/LevelLinks';

const LAB2: NamingLevel = {
  name: 'Ant Level',
  editPath: '/levels/7/edit',
  isLegacy: false,
};

const LEGACY: NamingLevel = {
  name: 'Old Ant Level',
  editPath: '/levels/8/edit',
  isLegacy: true,
};

describe('LevelLinks', () => {
  it('says when no level names the dataset', () => {
    render(<LevelLinks levels={[]} />);

    expect(screen.getByText('None')).toBeInTheDocument();
  });

  it('links a single level and marks a legacy one', () => {
    render(<LevelLinks levels={[LEGACY]} />);

    expect(
      screen.getByRole('link', {name: 'Old Ant Level (legacy)'})
    ).toHaveAttribute('href', '/levels/8/edit');
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('puts several levels in a list that starts collapsed', () => {
    render(<LevelLinks levels={[LAB2, LEGACY]} />);

    const details = screen.getByRole('group');
    expect(details).not.toHaveAttribute('open');
    expect(within(details).getByText('2 levels')).toBeInTheDocument();
    expect(
      within(details).getByRole('link', {name: 'Ant Level', hidden: true})
    ).toHaveAttribute('href', '/levels/7/edit');
    expect(
      within(details).getByRole('link', {
        name: 'Old Ant Level (legacy)',
        hidden: true,
      })
    ).toBeInTheDocument();
  });
});
