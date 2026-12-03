import {type Locator, type Page} from '@playwright/test';

import {LegacyBlocklyLab} from './legacy-blockly-lab';

/** App Lab, as a lesson level or a standalone project (/projects/applab/new). */
export class ApplabLab extends LegacyBlocklyLab {
  /**
   * Left column: the phone frame, Run/Reset inside it, and the completion
   * button below it. CSS: a layout div with no role or name.
   */
  readonly visualizationColumn: Locator;

  /** Finish button; a lesson level shows it only after the first Run. */
  readonly finishButton: Locator;

  constructor(page: Page) {
    super(page);
    this.visualizationColumn = page.locator('#visualizationColumn');
    this.finishButton = page.getByRole('button', {name: 'Finish', exact: true});
  }

  /** Create a new project and wait for the lab to be interactive. */
  async gotoNewProject(): Promise<void> {
    await this.page.goto('/projects/applab/new', {
      waitUntil: 'domcontentloaded',
    });
    await this.waitForReady();
  }

  /**
   * An element the running app created, by the id its code gave it. CSS: the
   * id is the only handle the app's own code defines.
   */
  appElement(id: string): Locator {
    return this.page.locator(`#divApplab #${id}`);
  }
}
