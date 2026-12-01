import {expect, test, type Page} from 'playwright/test';

async function classify(page, label: string): Promise<void> {
  const count = page.locator('#uitest-train-count');
  const button = page.getByRole('button', {name: label, exact: true});
  const nextCount = Number(await count.textContent()) + 1;
  await expect(button).not.toHaveAttribute('aria-disabled', 'true');
  await button.click();
  await expect(count).toHaveText(String(nextCount), {timeout: 10_000});
}

async function dismissGuides(page: Page): Promise<void> {
  const guide = page.locator('#uitest-dismiss-guide');
  for (let attempt = 0; attempt < 10 && (await guide.isVisible()); attempt++) {
    await guide.click({position: {x: 10, y: 10}});
  }
  await expect(guide).toHaveCount(0);
}

test('Oceans trains, classifies, and advances through levels after a network outage', async ({
  context,
  page,
}) => {
  const modelResponses = new Set<string>();
  const modelRequests: string[] = [];
  const failedGameAssets: string[] = [];
  page.on('response', response => {
    const url = new URL(response.url());
    const modelFile = url.pathname.split('/').pop();
    if (
      response.ok() &&
      (modelFile === 'model.json' || modelFile === 'group1-shard1of1.bin')
    ) {
      modelResponses.add(modelFile);
    }
  });
  page.on('request', request => {
    if (/model\.json|group1-shard1of1\.bin/.test(request.url())) {
      modelRequests.push(request.url());
    }
  });
  page.on('requestfailed', request => {
    if (
      ['image', 'media', 'script'].includes(request.resourceType()) &&
      request.url().includes('/frontend-studio/')
    ) {
      failedGameAssets.push(request.url());
    }
  });

  await page.goto(
    '/frontend-studio/courses/oceans/units/1/lessons/1/levels/2?guide=off',
  );
  await expect(
    page.getByRole('navigation', {name: 'Level navigation'}),
  ).toContainText('Level 2 of 8');

  await page.getByRole('button', {name: 'Erase'}).waitFor({state: 'visible'});
  await expect
    .poll(() => modelResponses.size, {
      message: `MobileNet requests observed: ${modelRequests.join(', ')}`,
    })
    .toBe(2);

  await context.setOffline(true);

  await page.getByRole('link', {name: 'Next level'}).click();
  await expect(
    page.getByRole('navigation', {name: 'Level navigation'}),
  ).toContainText('Level 3 of 8');
  await page.getByRole('link', {name: 'Next level'}).click();
  await expect(
    page.getByRole('navigation', {name: 'Level navigation'}),
  ).toContainText('Level 4 of 8');
  await page.getByRole('button', {name: 'Erase'}).waitFor({state: 'visible'});
  await dismissGuides(page);
  await classify(page, 'Yes');
  await classify(page, 'No');
  await page.getByRole('button', {name: 'Continue', exact: true}).click();
  await page.locator('#uitest-run-btn').waitFor({state: 'visible'});
  await dismissGuides(page);
  await page.locator('#uitest-run-btn').click();
  await page.locator('#uitest-continue-btn').waitFor({state: 'visible'});

  expect(failedGameAssets).toEqual([]);
});
