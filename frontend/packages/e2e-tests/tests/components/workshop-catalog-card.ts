import type {Locator} from '@playwright/test';

/** One workshop card on the workshop catalog page. */
export class WorkshopCatalogCardComponent {
  /** The card's <article>, named by the workshop's title. */
  readonly card: Locator;

  readonly learnMoreButton: Locator;

  constructor(card: Locator) {
    this.card = card;
    this.learnMoreButton = card.getByRole('button', {name: 'Learn more'});
  }

  /** The seat tag, by its spoken label: "Full" or "<n> seats remaining". */
  seatTag(label: string | RegExp): Locator {
    return this.card.getByLabel(label);
  }

  async openWorkshopPage(): Promise<void> {
    await this.learnMoreButton.click();
  }
}
