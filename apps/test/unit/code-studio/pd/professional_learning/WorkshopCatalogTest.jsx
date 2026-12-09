import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import WorkshopCatalog from '@cdo/apps/code-studio/pd/professional_learning/WorkshopCatalog';
import {
  resetWindowLocation,
  setWindowLocation,
  updateQueryParam,
} from '@cdo/apps/code-studio/utils';

const ENDPOINT = '/professional-learning/workshop_catalog_data';
const REGIONAL_PARTNER = 'Reggie Partner';

const SESSION = {
  id: 1,
  start: '2025-04-22T13:00:00Z',
  end: '2025-04-22T21:00:00Z',
  is_local: false,
};

const buildWorkshop = (id, name, national) => ({
  id,
  course: 'Build Your Own Workshop',
  subject: null,
  name,
  capacity: 5,
  num_enrollments: 2,
  grade_levels: ['6', '7', '8'],
  sessions: [SESSION],
  format: 'In-Person',
  location_name: 'Seattle Public School',
  fee: null,
  has_prereq: false,
  national,
});

const NATIONAL_WORKSHOP = buildWorkshop(1, 'National Virtual Workshop', true);
const REGIONAL_WORKSHOP = buildWorkshop(2, 'North Seattle Workshop', false);

const fakeResponse = ({partner = {}, workshops = [], ok = true} = {}) => ({
  ok,
  status: ok ? 200 : 500,
  json: () =>
    Promise.resolve({
      status: 'ok',
      regional_partner: {name: null, additional_info: null, ...partner},
      workshops,
    }),
});

const stubFetch = options =>
  jest.spyOn(window, 'fetch').mockResolvedValue(fakeResponse(options));

const submitZip = zip => {
  fireEvent.change(screen.getByRole('textbox', {name: 'zipSearch'}), {
    target: {value: zip},
  });
  fireEvent.click(screen.getByRole('button', {name: 'submitZip'}));
};

const renderCatalog = (props = {}) =>
  render(<WorkshopCatalog zipFromSchoolInfo="" {...props} />);

describe('WorkshopCatalog', () => {
  let fetchStub;

  afterEach(() => {
    jest.restoreAllMocks();
    updateQueryParam('zip', null, true);
    resetWindowLocation();
  });

  it('loads national workshops without a zip on page load', async () => {
    fetchStub = stubFetch({workshops: [NATIONAL_WORKSHOP]});
    renderCatalog();

    await screen.findByText(NATIONAL_WORKSHOP.name);
    expect(fetchStub).toHaveBeenCalledWith(ENDPOINT, expect.anything());
    screen.getByText('Enter a zip code first');
    expect(screen.queryByRole('button', {name: 'partnerInfo'})).toBeNull();
  });

  it('loads one list of regional and national workshops for a zip in the url', async () => {
    fetchStub = stubFetch({
      partner: {name: REGIONAL_PARTNER},
      workshops: [REGIONAL_WORKSHOP, NATIONAL_WORKSHOP],
    });
    setWindowLocation({search: '?zip=98122'});
    renderCatalog();

    await screen.findByText(REGIONAL_PARTNER);
    expect(fetchStub).toHaveBeenCalledWith(
      `${ENDPOINT}?zip=98122`,
      expect.anything()
    );
    screen.getByText(REGIONAL_WORKSHOP.name);
    screen.getByText(NATIONAL_WORKSHOP.name);
    expect(screen.getByRole('link', {name: 'Contact'})).toHaveAttribute(
      'href',
      '/professional-learning/contact-regional-partner?zip=98122'
    );
  });

  it('loads workshops for the zip from school info', async () => {
    fetchStub = stubFetch({partner: {name: REGIONAL_PARTNER}});
    renderCatalog({zipFromSchoolInfo: '98122'});

    await screen.findByText(REGIONAL_PARTNER);
    expect(fetchStub).toHaveBeenCalledWith(
      `${ENDPOINT}?zip=98122`,
      expect.anything()
    );
  });

  it('reloads with the submitted zip', async () => {
    fetchStub = stubFetch();
    renderCatalog();
    await waitFor(() => expect(fetchStub).toHaveBeenCalledTimes(1));

    submitZip('11111');

    await screen.findByText('No regional partner found');
    expect(fetchStub).toHaveBeenLastCalledWith(
      `${ENDPOINT}?zip=11111`,
      expect.anything()
    );
  });

  it('shows an invalid zip in the field without fetching', async () => {
    fetchStub = stubFetch({workshops: [NATIONAL_WORKSHOP]});
    renderCatalog();
    await screen.findByText(NATIONAL_WORKSHOP.name);

    submitZip('123');

    screen.getByText('Invalid ZIP code');
    expect(screen.getByRole('textbox', {name: 'zipSearch'})).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    expect(fetchStub).toHaveBeenCalledTimes(1);
    screen.getByText(NATIONAL_WORKSHOP.name);
  });

  it('asks for a zip when there are no workshops and no zip', async () => {
    fetchStub = stubFetch();
    renderCatalog();

    await screen.findByText('No workshops found');
    screen.getByText(
      'There are no upcoming national workshops. Enter your school ZIP code above to see if there are upcoming regional workshops.'
    );
  });

  it('says to check back when the regional partner has no workshops', async () => {
    fetchStub = stubFetch({partner: {name: REGIONAL_PARTNER}});
    renderCatalog({zipFromSchoolInfo: '98122'});

    await screen.findByText('No workshops found');
    screen.getByText(
      'There are no upcoming regional or national workshops. Workshops are always being added, check back again soon.'
    );
  });

  it('says to check back when a zip without a regional partner has no workshops', async () => {
    fetchStub = stubFetch();
    renderCatalog({zipFromSchoolInfo: '11111'});

    await screen.findByText('No workshops found');
    screen.getByText('No regional partner found');
    screen.getByText(
      'There are no upcoming regional or national workshops. Workshops are always being added, check back again soon.'
    );
  });

  it('keeps the empty state copy for the loaded zip while the field is edited', async () => {
    fetchStub = stubFetch();
    renderCatalog();
    await screen.findByText('No workshops found');

    fireEvent.change(screen.getByRole('textbox', {name: 'zipSearch'}), {
      target: {value: '11111'},
    });

    screen.getByText(
      'There are no upcoming national workshops. Enter your school ZIP code above to see if there are upcoming regional workshops.'
    );
  });

  it('shows nothing in the list until the first response arrives', async () => {
    fetchStub = jest
      .spyOn(window, 'fetch')
      .mockReturnValue(new Promise(() => {}));
    renderCatalog({zipFromSchoolInfo: '98122'});

    await waitFor(() => expect(fetchStub).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('No workshops found')).toBeNull();
  });

  it('shows the zip submitted while the first load is still running', async () => {
    let resolveFirstLoad;
    fetchStub = jest
      .spyOn(window, 'fetch')
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveFirstLoad = resolve;
        })
      )
      .mockResolvedValueOnce(
        fakeResponse({
          partner: {name: REGIONAL_PARTNER},
          workshops: [REGIONAL_WORKSHOP],
        })
      );
    renderCatalog();
    await waitFor(() => expect(fetchStub).toHaveBeenCalledTimes(1));

    // Submit is disabled while loading; Enter in the field still submits.
    const zipField = screen.getByRole('textbox', {name: 'zipSearch'});
    fireEvent.change(zipField, {target: {value: '98122'}});
    fireEvent.keyDown(zipField, {key: 'Enter'});
    await screen.findByText(REGIONAL_WORKSHOP.name);

    await act(async () => {
      resolveFirstLoad(fakeResponse({workshops: [NATIONAL_WORKSHOP]}));
    });
    screen.getByText(REGIONAL_PARTNER);
    expect(screen.queryByText(NATIONAL_WORKSHOP.name)).toBeNull();
  });

  it('links Contact to the zip the partner was found for, not the edited field', async () => {
    fetchStub = stubFetch({partner: {name: REGIONAL_PARTNER}});
    renderCatalog({zipFromSchoolInfo: '98122'});
    await screen.findByText(REGIONAL_PARTNER);

    fireEvent.change(screen.getByRole('textbox', {name: 'zipSearch'}), {
      target: {value: '11111'},
    });

    expect(screen.getByRole('link', {name: 'Contact'})).toHaveAttribute(
      'href',
      '/professional-learning/contact-regional-partner?zip=98122'
    );
  });

  it('reports a failed load', async () => {
    fetchStub = stubFetch({ok: false});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    renderCatalog();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load workshops. Please try again.'
    );
  });

  it('opens and closes the regional partner info dialog', async () => {
    fetchStub = stubFetch({
      partner: {name: REGIONAL_PARTNER, additional_info: 'Partner details.'},
    });
    renderCatalog({zipFromSchoolInfo: '98122'});

    fireEvent.click(await screen.findByRole('button', {name: 'partnerInfo'}));
    await screen.findByText('Partner details.');

    fireEvent.click(screen.getByRole('button', {name: 'Return to workshops'}));
    await waitFor(() =>
      expect(screen.queryByText('Partner details.')).toBeNull()
    );
  });
});
