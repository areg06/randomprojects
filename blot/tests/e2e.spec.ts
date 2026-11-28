import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const browserErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  browserErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
});

test.afterEach(async ({ page }) => {
  expect(browserErrors.get(page), 'The app should not emit browser errors').toEqual([]);
});

test('a beginner finishes lesson one with keyboard and pointer, then keeps progress after reloading', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Սովորիր բլոտ');
  await page.getByRole('button', { name: 'Սկսել առաջին դասը', exact: true }).click();
  await expect(page).toHaveURL(/#lesson\/l01$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Չորս հոգի, երկու թիմ');
  await page.getByRole('button', { name: 'Անցնենք փորձին' }).click();

  const firstHand = page.locator('.exercise-hand button');
  await firstHand.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(firstHand.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(firstHand.nth(0)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Ճիշտ մտածեցիր։', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Շարունակել', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByText('Վարժություն 2 / 2', { exact: true })).toBeVisible();
  await page.locator('.exercise-hand').getByRole('button', { name: 'Սիրտ, Տաս', exact: true }).click();
  await page.getByRole('button', { name: 'Շարունակել', exact: true }).click();

  const questions = page.locator('.quiz-question');
  await questions.nth(0).getByRole('radio').nth(1).check();
  await questions.nth(1).getByRole('radio').nth(0).check();
  await questions.nth(2).getByRole('radio').nth(2).check();
  await page.getByRole('button', { name: 'Ստուգել պատասխանները' }).click();
  await expect(page.getByText('3 / 3 ճիշտ պատասխան', { exact: true })).toBeVisible();
  await expect(page.getByText('Դասն ավարտված է։ Հաջորդ քայլն արդեն սպասում է քեզ։', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('first-lesson-completed.png'), fullPage: true });

  await page.reload();
  await expect(page.locator('.lesson-meta')).toContainText('Ավարտված է');
  await page.goto('/#progress');
  await expect(page.locator('.progress-stats .panel').nth(0).locator('b')).toHaveText('1 / 24');
  await expect(page.locator('.progress-first-score')).toContainText('3 ճիշտ պատասխան՝ 3-ից');
  await expect(page.locator('.progress-stats .panel').nth(3).locator('b')).toHaveText('100%');
});

test('settings persist, the glossary filters, and a solved challenge survives reload', async ({ page }) => {
  await page.goto('/');
  await page.locator('.profile-button').click();
  const settings = page.getByRole('dialog', { name: 'Քո խաղը, քո տեմպը։' });
  await expect(settings).toBeVisible();
  await settings.getByLabel('Օգնության մակարդակ').selectOption('intermediate');
  await settings.getByLabel('Նոր խաղի միավորային սահման').selectOption('101');
  await settings.getByLabel('Նվազեցնել շարժումները').check();
  await settings.getByRole('button', { name: 'Պատրաստ է' }).click();
  await expect(settings).not.toBeVisible();
  await page.reload();
  await page.locator('.profile-button').click();
  await expect(settings.getByLabel('Օգնության մակարդակ')).toHaveValue('intermediate');
  await expect(settings.getByLabel('Նոր խաղի միավորային սահման')).toHaveValue('101');
  await expect(settings.getByLabel('Նվազեցնել շարժումները')).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(settings).not.toBeVisible();

  await page.getByRole('link', { name: 'Կանոններ և բառարան', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Փնտրել բլոտի բառարանում' });
  await search.fill('ռեկոնտրա');
  const terms = page.locator('.rules-glossary dt');
  await expect(terms).toContainText(['Բոյ', 'Ռեկոնտրա · սուր']);
  await search.fill('այսբառըբառարանումչկա');
  await expect(page.locator('.rules-no-results')).toBeVisible();
  await search.clear();
  await expect(terms).toHaveCount(24);

  await page.getByRole('link', { name: /Մարտահրավերներ/ }).click();
  await page.locator('.puzzle-card').first().click();
  await page.locator('.active-puzzle .exercise-hand').getByRole('button', { name: 'Սիրտ, Տուզ', exact: true }).click();
  await expect(page.locator('.large-progress-pill')).toHaveText('1 / 12 լուծված');
  await page.reload();
  await expect(page.locator('.puzzle-card').first()).toHaveClass(/solved/);
  await expect(page.locator('.large-progress-pill')).toHaveText('1 / 12 լուծված');
  await page.goto('/#progress');
  await expect(page.locator('.progress-stats .panel').nth(1).locator('b')).toHaveText('1 / 12');
});

test('all routes load without errors and mobile layouts stay inside a 390px viewport', async ({ page }, testInfo) => {
  for (const route of ['learn', 'lesson/l01', 'table', 'challenges', 'progress', 'rules', 'missing']) {
    await page.goto(`/#${route}`);
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('main')).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), route).toBe(true);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ['learn', 'lesson/l01', 'table', 'challenges', 'progress', 'rules']) {
    await page.goto(`/#${route}`);
    await expect(page.locator('main h1')).toBeVisible();
    const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: window.innerWidth }));
    expect(dimensions.scroll, `mobile overflow at ${route}`).toBeLessThanOrEqual(dimensions.viewport + 1);
    if (route === 'learn' || route === 'table') {
      await page.screenshot({ path: testInfo.outputPath(`mobile-${route}.png`), fullPage: true });
    }
  }
  await page.getByRole('button', { name: 'Բացել մենյուն', exact: true }).click();
  await page.getByRole('link', { name: 'Ուսուցման ուղի', exact: true }).click();
  await expect(page).toHaveURL(/#learn$/);
  await expect(page.locator('.sidebar')).not.toHaveClass(/is-open/);
});

test('a complete quick match plays through the visible table and records one result', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  // Speed up only the UI's bot-thinking delays. Decisions still pass through
  // buttons and the real engine; this test never reads opponents' hands.
  await page.addInitScript(() => {
    const originalTimeout = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) =>
      originalTimeout(handler, timeout === 850 || timeout === 480 ? 5 : timeout, ...args)) as typeof window.setTimeout;
    Date.now = () => 1_764_436_800_000;
  });
  await page.goto('/');
  await page.locator('.profile-button').click();
  const settings = page.getByRole('dialog', { name: 'Քո խաղը, քո տեմպը։' });
  await settings.getByLabel('Նոր խաղի միավորային սահման').selectOption('101');
  await settings.getByLabel('Օգնության մակարդակ').selectOption('beginner');
  await settings.getByRole('button', { name: 'Պատրաստ է' }).click();
  await page.getByRole('link', { name: 'Խաղասեղան', exact: true }).click();
  await expect(page.getByText('Մինչև 101 միավոր', { exact: true })).toBeVisible();
  await expect(page.locator('.opponent-cards .playing-card-back')).toHaveCount(24);

  let playedCards = 0;
  let collectedTricks = 0;
  let advancedHands = 0;
  let started = false;
  let finished = false;
  const matchEnd = page.locator('.round-results .eyebrow').filter({ hasText: 'ԽԱՂԻ ԱՎԱՐՏ' });
  for (let step = 0; step < 2600; step++) {
    if (await matchEnd.isVisible()) { finished = true; break; }
    const collect = page.getByRole('button', { name: 'Հավաքել թղթերը', exact: true });
    const nextHand = page.getByRole('button', { name: 'Հաջորդ բաժանումը', exact: true });
    const accept = page.getByRole('button', { name: 'Ընդունել', exact: true });
    const initialBid = page.getByRole('button', { name: 'Ասել 8', exact: true });
    const pass = page.locator('.auction-panel').getByRole('button', { name: 'Պաս', exact: true });
    const playable = page.locator('.player-hand button:not([disabled]):not(.card-muted)');
    if (await collect.isVisible()) {
      await collect.click(); collectedTricks++;
    } else if (await nextHand.isVisible()) {
      await nextHand.click(); advancedHands++;
    } else if (await accept.isVisible()) {
      await accept.click();
    } else if (!started && await initialBid.isVisible()) {
      await initialBid.click(); started = true;
    } else if (await pass.isVisible()) {
      await pass.click();
    } else if (await playable.count()) {
      await playable.first().click();
      await page.getByRole('button', { name: 'Խաղալ թուղթը', exact: true }).click();
      playedCards++;
    } else {
      await page.waitForTimeout(10);
    }
    await expect(page.getByRole('alert')).toHaveCount(0);
  }
  expect(finished, 'The 101-point match should finish without a stuck auction, trick or bot turn').toBe(true);
  expect(playedCards).toBeGreaterThanOrEqual(8);
  expect(collectedTricks).toBeGreaterThanOrEqual(8);
  await expect(page.locator('.round-results h2')).toHaveText(/Ձեր թիմը հաղթեց։|Հաղթեցին մրցակիցները։/);
  await page.getByRole('button', { name: 'Վերլուծել բաժանումը', exact: true }).click();
  await expect(page.locator('.revealed-hand')).toHaveCount(4);
  await page.screenshot({ path: testInfo.outputPath('quick-match-completed.png'), fullPage: true });
  await testInfo.attach('match-walkthrough', { body: JSON.stringify({ playedCards, collectedTricks, advancedHands }), contentType: 'application/json' });

  await page.reload();
  await expect(matchEnd).toBeVisible();
  await page.getByRole('link', { name: 'Իմ առաջընթացը', exact: true }).click();
  await expect(page.locator('.progress-stats .panel').nth(2).locator('b')).toHaveText('1');
  await page.reload();
  await expect(page.locator('.progress-stats .panel').nth(2).locator('b')).toHaveText('1');
});
