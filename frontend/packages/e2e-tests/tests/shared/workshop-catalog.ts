import type {Page} from '@playwright/test';

const WORKSHOP_CATALOG_DATA_PATH =
  '/professional-learning/workshop_catalog_data';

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
