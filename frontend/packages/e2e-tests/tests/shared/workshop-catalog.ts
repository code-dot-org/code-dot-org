import {expect, type APIRequestContext, type Page} from '@playwright/test';

const WORKSHOP_CATALOG_DATA_PATH =
  '/professional-learning/workshop_catalog_data';

/**
 * Fail with a clear message unless workshop_catalog_data lists every title
 * for the zip. The sample workshops are dated relative to the day they were
 * seeded, so a database seeded days ago no longer lists the earliest ones.
 */
export async function expectSampleWorkshopsSeeded(
  request: APIRequestContext,
  zip: string,
  titles: string[],
): Promise<void> {
  const response = await request.get(
    `${WORKSHOP_CATALOG_DATA_PATH}?${new URLSearchParams({zip}).toString()}`,
  );
  expect(response.ok()).toBe(true);
  const {workshops} = (await response.json()) as {
    workshops: {name: string | null}[];
  };
  expect(
    workshops.map(workshop => workshop.name),
    'Sample workshops missing or out of date: from dashboard/, run ' +
      'bin/rake seed:sample_workshops',
  ).toEqual(expect.arrayContaining(titles));
}

/**
 * Answer every workshop_catalog_data request with no workshops and no
 * regional partner. The test databases always hold the seeded national
 * workshops, so real data cannot reach the catalog's empty state. Call before
 * navigating to the catalog.
 */
export async function serveEmptyWorkshopCatalog(page: Page): Promise<void> {
  await page.route(
    url => url.pathname === WORKSHOP_CATALOG_DATA_PATH,
    route =>
      route.fulfill({
        json: {
          regional_partner: {name: null, additional_info: null},
          workshops: [],
        },
      }),
  );
}
