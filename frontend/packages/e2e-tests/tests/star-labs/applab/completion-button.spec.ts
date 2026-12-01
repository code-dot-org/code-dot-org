import {expect, test} from '../../fixtures';
import {ApplabLab} from '../../pages/applab-lab';
import {
  waitForAnimationsToFinish,
  waitForVisualStability,
} from '../../shared/stability';

test.describe('App Lab completion button', () => {
  /**
   * Net-new coverage (no Cucumber source): the gap between the phone frame
   * and the Finish button below it.
   */
  test(
    'Finish button below the phone frame',
    {tag: ['@visual']},
    async ({page, signInAsNewUser, visualCheck}) => {
      await signInAsNewUser({type: 'student', name: 'Test Student'});

      const lab = new ApplabLab(page);
      await lab.gotoLevel({lesson: 18, level: 9});
      await lab.run();
      // The last element the level's code creates.
      await expect(lab.appElement('radioid')).toBeVisible();
      await expect(lab.finishButton).toBeVisible();

      await waitForVisualStability(page, lab.visualizationColumn);
      // Reset replaces Run under the pointer and starts a hover transition.
      await waitForAnimationsToFinish(lab.visualizationColumn);
      await visualCheck('finish button after run', {
        region: lab.visualizationColumn,
      });
    },
  );
});
