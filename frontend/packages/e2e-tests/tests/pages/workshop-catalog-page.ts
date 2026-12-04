import type {Locator, Page} from '@playwright/test';

import {WorkshopCatalogCardComponent} from '../components/workshop-catalog-card';

import {BasePage} from './base-page';

/** DCDO key that switches /professional-learning/workshops to this page. */
export const UNIFIED_WORKSHOP_CATALOG_DCDO_KEY = 'unified-workshop-catalog';

/**
 * Page object for the professional learning workshop catalog
 * (/professional-learning/workshops) with unified-workshop-catalog on: one
 * list of national and regional workshops. Reachable signed out.
 */
export class WorkshopCatalogPage extends BasePage {
  readonly heading: Locator;

  /** The aria-label overrides the visible "School ZIP Code:" label. */
  readonly zipInput: Locator;

  readonly submitZipButton: Locator;

  readonly partnerInfoButton: Locator;

  readonly contactPartnerLink: Locator;

  /** Unnamed: the DSCO Modal does not label its dialog with its title. */
  readonly partnerInfoDialog: Locator;

  readonly returnToWorkshopsButton: Locator;

  readonly cards: Locator;

  readonly noWorkshopsHeading: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', {
      name: 'Explore CodeAI Workshops',
      level: 1,
    });
    this.zipInput = page.getByRole('textbox', {name: 'zipSearch'});
    this.submitZipButton = page.getByRole('button', {name: 'submitZip'});
    this.partnerInfoButton = page.getByRole('button', {name: 'partnerInfo'});
    this.contactPartnerLink = page.getByRole('link', {name: 'Contact'});
    this.partnerInfoDialog = page.getByRole('dialog');
    this.returnToWorkshopsButton = this.partnerInfoDialog.getByRole('button', {
      name: 'Return to workshops',
    });
    this.cards = this.mainContent.getByRole('article');
    this.noWorkshopsHeading = this.mainContent.getByRole('heading', {
      name: 'No workshops found',
    });
  }

  /** Navigate to the catalog, optionally with ?zip=. */
  async gotoCatalog({zip}: {zip?: string} = {}): Promise<void> {
    const query = zip ? `?${new URLSearchParams({zip}).toString()}` : '';
    await this.page.goto(`/professional-learning/workshops${query}`);
  }

  async submitZip(zip: string): Promise<void> {
    await this.zipInput.fill(zip);
    await this.submitZipButton.click();
  }

  async openPartnerInfo(): Promise<void> {
    await this.partnerInfoButton.click();
  }

  async closePartnerInfo(): Promise<void> {
    await this.returnToWorkshopsButton.click();
  }

  /** The text under "Your Regional Partner": a name, or why there is none. */
  partnerText(text: string): Locator {
    return this.page.getByText(text, {exact: true});
  }

  /** The explanation under "No workshops found". */
  emptyStateMessage(text: string): Locator {
    return this.mainContent.getByText(text, {exact: true});
  }

  /** The card for the workshop with this exact title. */
  card(title: string): WorkshopCatalogCardComponent {
    return new WorkshopCatalogCardComponent(
      this.mainContent.getByRole('article', {name: title, exact: true}),
    );
  }
}
