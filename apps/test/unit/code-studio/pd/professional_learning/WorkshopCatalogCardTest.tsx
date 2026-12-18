import {fireEvent, render, screen} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import WorkshopCatalogCard from '@cdo/apps/code-studio/pd/professional_learning/WorkshopCatalogCard';
import {CatalogWorkshop} from '@cdo/apps/code-studio/pd/professional_learning/workshopCatalogTypes';
import {SessionInfo} from '@cdo/apps/code-studio/pd/workshops/types';
import {navigateToHref} from '@cdo/apps/utils';

jest.mock('@cdo/apps/utils', () => ({
  ...jest.requireActual('@cdo/apps/utils'),
  navigateToHref: jest.fn(),
}));

const SESSION_1: SessionInfo = {
  id: 1,
  start: '2025-04-22T13:00:00Z',
  end: '2025-04-22T21:00:00Z',
  is_local: false,
  session_format: 'in_person',
};

const SESSION_2: SessionInfo = {
  id: 2,
  start: '2025-05-01T08:00:00Z',
  end: '2025-05-01T11:00:00Z',
  is_local: false,
  session_format: 'in_person',
};

const WORKSHOP: CatalogWorkshop = {
  id: 7,
  course: 'Build Your Own Workshop',
  subject: 'AI',
  name: 'CS in Math and Science',
  capacity: 10,
  num_enrollments: 2,
  grade_levels: null,
  sessions: [SESSION_1],
  format: 'In-person',
  location_name: 'Test University',
  fee: '$400',
  has_prereq: true,
  national: false,
};

const renderCard = (overrides: Partial<CatalogWorkshop> = {}) =>
  render(<WorkshopCatalogCard workshop={{...WORKSHOP, ...overrides}} />);

describe('WorkshopCatalogCard', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('shows the seats left and goes to the workshop page on Learn more', () => {
    renderCard();

    screen.getByText('8');
    screen.getByLabelText('8 seats remaining');
    fireEvent.click(screen.getByRole('button', {name: 'Learn more'}));
    expect(navigateToHref).toHaveBeenCalledWith(
      '/professional-learning/workshops/7'
    );
  });

  it('says a full workshop is full and disables Learn more', () => {
    renderCard({capacity: 5, num_enrollments: 5});

    screen.getByText('Full');
    expect(screen.getByRole('button', {name: 'Learn more'})).toBeDisabled();
  });

  it('shows the course and subject when the workshop has no name', () => {
    renderCard({name: null});

    screen.getByRole('heading', {name: 'Build Your Own Workshop: AI'});
  });

  it('shows the grade band only when the workshop lists grades', () => {
    const {unmount} = renderCard({grade_levels: []});
    expect(screen.queryByText('For teachers of grades:')).toBeNull();
    unmount();

    renderCard({grade_levels: ['1', '2', '3']});
    screen.getByText('For teachers of grades:');
    screen.getByText('K');
    screen.getByText('12');
  });

  it('spells out the listed grades, which the band shows only by color', () => {
    renderCard({grade_levels: ['K', '1', '2', '5', '9', '10']});

    screen.getByText('K through 2, 5, 9 through 10');
  });

  it('shows the first session and how many more follow it', () => {
    renderCard({sessions: [SESSION_1, SESSION_2]});

    screen.getByText('04/22/25 (1:00PM-9:00PM) +1');
  });

  describe('in a browser on Pacific time', () => {
    beforeEach(() => {
      const {resolvedOptions} = Intl.DateTimeFormat.prototype;
      jest
        .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
        .mockImplementation(function (this: Intl.DateTimeFormat) {
          return {
            ...resolvedOptions.call(this),
            timeZone: 'America/Los_Angeles',
          };
        });
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('shows session times in the browser time zone', () => {
      renderCard();

      screen.getByText('04/22/25 (6:00AM-2:00PM)');
    });

    it('shows the browser-local date when the session crosses midnight UTC', () => {
      renderCard({
        sessions: [
          {
            ...SESSION_1,
            start: '2025-04-23T02:00:00Z',
            end: '2025-04-23T04:00:00Z',
          },
        ],
      });

      screen.getByText('04/22/25 (7:00PM-9:00PM)');
    });

    it('shows a session with no time zone as entered', () => {
      renderCard({sessions: [{...SESSION_1, is_local: true}]});

      screen.getByText('04/22/25 (1:00PM-9:00PM)');
    });
  });

  it('shows the format, fee and prerequisites but not the location', () => {
    renderCard({format: 'Virtual'});

    screen.getByText('Virtual workshop');
    screen.getByText('$400');
    screen.getByText('Has prerequisites');
    expect(screen.queryByText('Test University')).toBeNull();
  });

  it('shows a workshop without a fee as free', () => {
    renderCard({fee: null, has_prereq: false});

    screen.getByText('Free');
    screen.getByText('No prerequisites');
  });
});
