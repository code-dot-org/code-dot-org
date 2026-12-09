import {expect, test} from '../fixtures';
import {
  UNIFIED_WORKSHOP_CATALOG_DCDO_KEY,
  WorkshopCatalogPage,
} from '../pages/workshop-catalog-page';
import {analyze, WCAG_AA_TAGS} from '../shared/axe';
import {
  expectSampleWorkshopsSeeded,
  serveEmptyWorkshopCatalog,
} from '../shared/workshop-catalog';

// Seeded by dashboard/lib/devtools/sample_workshops.rb in every test database,
// with dates relative to the day of seeding.
const SAMPLE_ZIP = '98101';
const SAMPLE_PARTNER = 'Sample Regional Partner';
const NO_PARTNER_ZIP = '99999';
const SAMPLE = {
  nationalFoundations: '[sample] National: AI Foundations (virtual)',
  nationalKickoff: '[sample] National: CS Principles Kickoff (virtual)',
  nationalByLocalPartner:
    '[sample] National run by the local partner (virtual)',
  regionalIntro: '[sample] Intro to AI for Middle School',
  regionalVirtual: '[sample] Teaching Python (virtual)',
  regionalFull: '[sample] Full regional workshop',
  hidden: '[sample] Hidden national (should not appear)',
  past: '[sample] Past national (should not appear)',
};

// rule id -> failing node count.
const EXPECTED_VIOLATIONS: Record<string, number> = {};

test.describe('Workshop catalog with one list of workshops', () => {
  let catalog: WorkshopCatalogPage;

  test.beforeEach(async ({page, dcdo}) => {
    await page.goto('/');
    await dcdo.mock(UNIFIED_WORKSHOP_CATALOG_DCDO_KEY, true);
    catalog = new WorkshopCatalogPage(page);
  });

  test.describe('with the sample workshops', () => {
    test.beforeEach(async ({request}) => {
      await expectSampleWorkshopsSeeded(request, SAMPLE_ZIP, [
        SAMPLE.nationalFoundations,
        SAMPLE.nationalKickoff,
        SAMPLE.nationalByLocalPartner,
        SAMPLE.regionalIntro,
        SAMPLE.regionalVirtual,
        SAMPLE.regionalFull,
      ]);
    });

    test('Without a zip, only national workshops are listed', async () => {
      await catalog.gotoCatalog();

      await expect(catalog.heading).toBeVisible();
      await expect(catalog.card(SAMPLE.nationalFoundations).card).toBeVisible();
      await expect(catalog.card(SAMPLE.nationalKickoff).card).toBeVisible();
      await expect(
        catalog.card(SAMPLE.nationalByLocalPartner).card,
      ).toBeVisible();
      await expect(catalog.partnerText('Enter a zip code first')).toBeVisible();
      await expect(catalog.partnerInfoButton).toBeHidden();

      await expect(catalog.card(SAMPLE.regionalIntro).card).toHaveCount(0);
      await expect(catalog.card(SAMPLE.hidden).card).toHaveCount(0);
      await expect(catalog.card(SAMPLE.past).card).toHaveCount(0);
    });

    test('A zip with a regional partner lists regional and national workshops together', async ({
      page,
    }) => {
      await catalog.gotoCatalog();
      await catalog.submitZip(SAMPLE_ZIP);

      await expect(catalog.partnerText(SAMPLE_PARTNER)).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`[?&]zip=${SAMPLE_ZIP}\\b`));
      await expect(catalog.card(SAMPLE.regionalIntro).card).toBeVisible();
      await expect(catalog.card(SAMPLE.regionalVirtual).card).toBeVisible();
      await expect(catalog.card(SAMPLE.regionalFull).card).toBeVisible();
      await expect(catalog.card(SAMPLE.nationalFoundations).card).toBeVisible();
      // Matched by both the regional and the national query.
      await expect(
        catalog.card(SAMPLE.nationalByLocalPartner).card,
      ).toHaveCount(1);
      await expect(catalog.card(SAMPLE.hidden).card).toHaveCount(0);
      await expect(catalog.card(SAMPLE.past).card).toHaveCount(0);
      await expect(catalog.contactPartnerLink).toHaveAttribute(
        'href',
        `/professional-learning/contact-regional-partner?zip=${SAMPLE_ZIP}`,
      );

      expect(
        await analyze(page, {
          include: catalog.mainContentSelector,
          tags: WCAG_AA_TAGS,
        }),
      ).toEqual(EXPECTED_VIOLATIONS);
    });

    test('A zip in the url loads its regional partner, whose info opens in a dialog', async () => {
      await catalog.gotoCatalog({zip: SAMPLE_ZIP});

      await expect(catalog.zipInput).toHaveValue(SAMPLE_ZIP);
      await expect(catalog.partnerText(SAMPLE_PARTNER)).toBeVisible();
      await expect(catalog.card(SAMPLE.regionalIntro).card).toBeVisible();

      await catalog.openPartnerInfo();
      await expect(catalog.partnerInfoDialog).toContainText(SAMPLE_PARTNER);
      await catalog.closePartnerInfo();
      await expect(catalog.partnerInfoDialog).toBeHidden();
    });

    test('An invalid zip is flagged and the list stays as it was', async () => {
      await catalog.gotoCatalog();
      await expect(catalog.card(SAMPLE.nationalFoundations).card).toBeVisible();

      await catalog.submitZip('123');

      await expect(catalog.zipInput).toHaveAttribute('aria-invalid', 'true');
      await expect(catalog.zipInput).toHaveAccessibleDescription(
        /Invalid ZIP code/,
      );
      await expect(catalog.partnerText('Enter a zip code first')).toBeVisible();
      await expect(catalog.card(SAMPLE.nationalFoundations).card).toBeVisible();
    });

    test('A full workshop cannot be opened; an open one goes to its page', async ({
      page,
    }) => {
      await catalog.gotoCatalog({zip: SAMPLE_ZIP});

      const full = catalog.card(SAMPLE.regionalFull);
      await expect(full.seatTag('Full')).toBeVisible();
      await expect(full.learnMoreButton).toBeDisabled();

      const open = catalog.card(SAMPLE.regionalIntro);
      await expect(open.seatTag(/^\d+ seats remaining$/)).toBeVisible();
      await open.openWorkshopPage();
      await expect(page).toHaveURL(/\/professional-learning\/workshops\/\d+$/);
    });
  });

  test.describe('with no workshops to list', () => {
    test.beforeEach(async ({page}) => {
      await serveEmptyWorkshopCatalog(page);
    });

    test('Without a zip, the empty state asks for one', async () => {
      await catalog.gotoCatalog();

      await expect(catalog.noWorkshopsHeading).toBeVisible();
      await expect(
        catalog.emptyStateMessage(
          'There are no upcoming national workshops. Enter your school ZIP code above to see if there are upcoming regional workshops.',
        ),
      ).toBeVisible();
      await expect(catalog.cards).toHaveCount(0);
    });

    test('With a zip, the empty state says to check back', async () => {
      await catalog.gotoCatalog({zip: NO_PARTNER_ZIP});

      await expect(catalog.noWorkshopsHeading).toBeVisible();
      await expect(
        catalog.emptyStateMessage(
          'There are no upcoming regional or national workshops. Workshops are always being added, check back again soon.',
        ),
      ).toBeVisible();
      await expect(
        catalog.partnerText('No regional partner found'),
      ).toBeVisible();
      await expect(catalog.cards).toHaveCount(0);
    });
  });
});
