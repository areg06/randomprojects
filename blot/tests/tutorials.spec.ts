import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createGame } from '../src/game/engine';
import { emptyProgress } from '../src/store';

const errors = new WeakMap<Page, string[]>();
const progressKey = 'blot-school-progress-v1';
const gameKey = 'blot-school-match-v1';
test.beforeEach(({ page }) => {
  const messages: string[] = [];
  errors.set(page, messages);
  page.on('pageerror', error => messages.push(error.message));
  page.on('console', message => { if (message.type() === 'error') messages.push(message.text()); });
});
test.afterEach(({ page }) => expect(errors.get(page), 'Tutorial pages should not emit browser errors').toEqual([]));

test('the learning map exposes all lessons, progress and chapter explanations', async ({ page }) => {
  const progress = emptyProgress();
  progress.lessons.l01 = { completed: true, checkpoint: 3, firstScore: 3, exercises: ['l01-practice-1', 'l01-practice-2'] };
  await page.addInitScript(({ key, progress }) => localStorage.setItem(key, JSON.stringify(progress)), { key: progressKey, progress });
  await page.goto('/#learn');
  const nodes = page.locator('.map-lesson-node');
  await expect(nodes).toHaveCount(24);
  await expect(nodes.first()).toHaveClass(/is-done/);
  await expect(nodes.nth(1)).toHaveAttribute('aria-current', 'step');
  await page.locator('.learning-map-stage-button').nth(5).click();
  await expect(page.locator('.learning-map-stage').nth(5).locator('.learning-map-details')).toBeVisible();
  await expect(page.locator('.learning-map-stage').nth(5).locator('.learning-map-lesson-list li')).toHaveCount(4);
  await nodes.last().focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#lesson\/l24$/);
  await expect(page.locator('main h1')).toHaveText('Խաղա և վերլուծիր');
  await expect(page.locator('.lesson-support .common-confusion')).toBeVisible();
  await page.locator('.lesson-vocabulary summary').first().click();
  await expect(page.locator('.lesson-vocabulary details').first()).toHaveAttribute('open', '');
  await expect(page.locator('.lesson-vocabulary details').first().locator('p')).toBeVisible();
});

test('visual guide makes seats, card strength, tricks and legal decisions interactive', async ({ page }) => {
  await page.goto('/#guide');
  await page.getByRole('button', { name: 'Անի', exact: true }).click();
  await expect(page.locator('.vg-seating .vg-feedback')).toContainText('Ճիշտ է՝ Անին։');
  await page.getByRole('button', { name: 'Փոխանցել հերթը', exact: true }).click();
  await expect(page.locator('.vg-seat-1')).toHaveClass(/vg-turn-active/);

  const topics = page.locator('.visual-guide-topics button');
  await topics.nth(1).click();
  await expect(page.locator('.vg-comparison p strong')).toHaveText('A-ն է հաղթում');
  await page.getByRole('button', { name: 'Այս մաստը կոզիր է', exact: true }).click();
  await expect(page.locator('.vg-rank-grid button').first()).toHaveAttribute('aria-label', 'Սիրտ, Վալետ');
  await expect(page.locator('.vg-comparison p strong')).toHaveText('J-ն է հաղթում');
  await expect(page.locator('.vg-rank-grid .vg-rank-points').first()).toContainText('20');
  await page.getByRole('button', { name: 'Բոյ՝ առանց կոզրի', exact: true }).click();
  await expect(page.locator('.vg-rank-grid button').first()).toHaveAttribute('aria-label', 'Սիրտ, Տուզ');
  await expect(page.locator('.vg-rank-grid .vg-rank-points').first()).toContainText('19');

  await topics.nth(2).click();
  await expect(page.locator('.vg-replay-center')).toContainText('0 / 4');
  await page.getByRole('button', { name: 'Բացել առաջին թուղթը', exact: true }).click();
  await expect(page.locator('.vg-replay-0')).toHaveClass(/vg-current-winner/);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Հաջորդ թուղթը', exact: true }).click();
  await expect(page.locator('.vg-replay-3')).toHaveClass(/vg-current-winner/);
  await expect(page.locator('.vg-trick-summary')).toContainText('Դավիթ');
  await page.getByRole('button', { name: 'Հետ՝ մեկ թուղթ', exact: true }).click();
  await expect(page.locator('.vg-replay-0')).toHaveClass(/vg-current-winner/);

  await topics.nth(3).click();
  await page.getByLabel('Քայլի քարտեզի իրավիճակը').selectOption({ label: 'Չես հաղթում, բայց չախում ես' });
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Հաջորդ հարցը', exact: true }).click();
  await expect(page.locator('.vg-path-result')).toContainText('1 թույլատրելի թուղթ');
  await page.locator('.vg-decision-hand').getByRole('button', { name: 'Քյար, Տուզ', exact: true }).click();
  await expect(page.locator('.vg-decision-walk .vg-feedback')).toContainText('Այս թուղթը հիմա չի թույլատրվում։');
  await page.locator('.vg-decision-hand').getByRole('button', { name: 'Սիրտ, Յոթ', exact: true }).click();
  await expect(page.locator('.vg-decision-walk .vg-feedback')).toContainText('Կանոնով թույլատրված է։');
  await expect(page.locator('.vg-decision-walk .vg-feedback')).toContainText('նույնիսկ երբ');

  await topics.nth(4).click();
  await page.locator('.vg-deal-phases button').nth(3).click();
  await page.getByRole('button', { name: 'Վերցվածք 8', exact: true }).click();
  await expect(page.locator('.vg-eight-tricks p')).toContainText('8 × 4 = 32 թուղթ');
  await page.locator('.vg-deal-phases button').last().click();
  await expect(page.locator('.vg-score-final')).toContainText('10 + 11 + 2 = 23');
});

test('a guided hand pauses for each action, resumes, and preserves ordinary learning and practice saves', async ({ page }, testInfo) => {
  const progress = emptyProgress();
  progress.lessons.l01 = { completed: true, checkpoint: 3, firstScore: 3, exercises: ['l01-practice-1', 'l01-practice-2'] };
  const practice = createGame(9731, 301);
  const practiceJson = JSON.stringify(practice);
  await page.addInitScript(({ progressKey, gameKey, progress, practiceJson }) => {
    if (localStorage.getItem('tutorial-test-initialized')) return;
    localStorage.setItem(progressKey, JSON.stringify(progress));
    localStorage.setItem(gameKey, practiceJson);
    localStorage.setItem('tutorial-test-initialized', 'true');
  }, { progressKey, gameKey, progress, practiceJson });
  await page.goto('/#walkthrough');
  await page.getByRole('button', { name: 'Սկսել ուղեկցվող բաժանումը', exact: true }).click();
  await page.getByRole('button', { name: 'Ասել «սիրտ՝ 8»', exact: true }).click();
  await page.getByRole('button', { name: 'Նախորդ քայլը', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ասել «սիրտ՝ 8»', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Ասել «սիրտ՝ 8»', exact: true }).click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Ցույց տալ հաջորդ խոսքը', exact: true }).click();
  await page.getByRole('button', { name: 'Պաս․ ավարտել աճուրդը', exact: true }).click();
  await page.getByRole('button', { name: 'Հայտարարել թերզը', exact: true }).click();
  await page.locator('.guided-selectable:not(.not-legal) button').first().click();
  await expect(page.locator('.guided-choice-preview')).toContainText('Ընտրել ես');
  await expect(page.locator('.guided-played-card')).toHaveCount(0);
  await page.getByRole('button', { name: 'Խաղալ ընտրված թուղթը', exact: true }).click();
  await expect(page.locator('.guided-played-card')).toHaveCount(1);
  await page.waitForTimeout(120);
  await expect(page.locator('.guided-played-card')).toHaveCount(1);
  const savedStep = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).walkthrough.game, progressKey);
  await page.reload();
  await expect(page.locator('.guided-played-card')).toHaveCount(1);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).walkthrough.game, progressKey)).toEqual(savedStep);

  let cardsPlayed = 1;
  for (let step = 0; step < 100 && !await page.locator('#guided-result').isVisible(); step++) {
    const playable = page.locator('.guided-selectable:not(.not-legal) button');
    if (await playable.count()) {
      await playable.first().click();
      await page.getByRole('button', { name: 'Խաղալ ընտրված թուղթը', exact: true }).click();
      cardsPlayed++;
    } else await page.locator('.guided-main-action:visible').click();
    await expect(page.locator('.guided-error')).toHaveCount(0);
  }
  expect(cardsPlayed).toBe(8);
  await expect(page.locator('#guided-result')).toBeVisible();
  await expect(page.locator('.guided-score-steps > div')).toHaveCount(4);
  await page.locator('.guided-score-details summary').click();
  await expect(page.locator('.guided-completed-tricks > div')).toHaveCount(8);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey);
  expect(stored.walkthrough.completed).toBe(true);
  expect(stored.lessons).toEqual(progress.lessons);
  expect(stored.matches).toBe(0);
  expect(await page.evaluate(key => localStorage.getItem(key), gameKey)).toBe(practiceJson);
  await page.screenshot({ path: testInfo.outputPath('guided-hand-completed.png'), fullPage: true });
  await page.reload();
  await expect(page.locator('#guided-result')).toBeVisible();
});

test('the new maps and tutorials fit 320px and 390px phones', async ({ page }, testInfo) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const route of ['learn', 'guide', 'lesson/l01', 'lesson/l06', 'walkthrough']) {
      await page.goto(`/#${route}`);
      await expect(page.locator('main h1')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}px at ${route}`).toBe(true);
      if (route === 'guide') {
        const tabs = page.locator('.visual-guide-topics button');
        for (let i = 0; i < 5; i++) {
          await tabs.nth(i).click();
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}px guide topic ${i + 1}`).toBe(true);
        }
      }
      if (route === 'walkthrough') {
        const start = page.getByRole('button', { name: 'Սկսել ուղեկցվող բաժանումը', exact: true });
        if (await start.isVisible()) await start.click();
        const mobileAction = page.locator('.guided-mobile-actions > .button');
        await expect(mobileAction).toBeVisible();
        await mobileAction.click();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}px active walkthrough`).toBe(true);
      }
    }
  }
  await page.screenshot({ path: testInfo.outputPath('guided-hand-mobile.png'), fullPage: true });
});
