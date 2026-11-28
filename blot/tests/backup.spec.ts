import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { emptyProgress } from '../src/store';
import { createGame } from '../src/game/engine';

const progressKey = 'blot-school-progress-v1';
const gameKey = 'blot-school-match-v1';

test('progress and an unfinished game transfer by export/import only after confirmation', async ({ page }) => {
  const progress = emptyProgress();
  progress.lessons.l01 = { completed: true, checkpoint: 3, firstScore: 3, exercises: ['l01-practice-1', 'l01-practice-2'] };
  const game = createGame(1234, 101);
  await page.goto('/');
  await page.evaluate(({ progress, game, progressKey, gameKey }) => { localStorage.setItem(progressKey, JSON.stringify(progress)); localStorage.setItem(gameKey, JSON.stringify(game)); }, { progress, game, progressKey, gameKey });
  await page.reload();
  await page.locator('.profile-button').click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Արտահանել պատճենը', exact: true }).click();
  const download = await downloaded;
  const path = await download.path();
  expect(path).toBeTruthy();
  const buffer = await readFile(path!);
  const backup = JSON.parse(buffer.toString());
  expect(backup.format).toBe('blot-school-backup');
  expect(backup.progress.lessons.l01.completed).toBe(true);
  expect(backup.game.seed).toBe(1234);

  // A fresh browser's empty storage, before selecting an exported backup.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('.profile-button').click();
  await page.locator('.progress-backup input[type=file]').setInputFiles({ name: 'blot-progress.json', mimeType: 'application/json', buffer });
  await expect(page.locator('.backup-review')).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).lessons, progressKey)).toEqual({});
  expect(await page.evaluate(key => localStorage.getItem(key), gameKey)).toBeNull();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Փոխարինել և վերականգնել', exact: true }).click()]);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).lessons.l01.completed, progressKey)).toBe(true);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).seed, gameKey)).toBe(1234);
  await page.goto('/#progress');
  await expect(page.locator('.progress-stats .panel').first().locator('b')).toHaveText('1 / 24');
  await page.goto('/#table');
  await expect(page.getByText('Մինչև 101 միավոր', { exact: true })).toBeVisible();
});

test('a damaged imported backup leaves existing progress intact on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.profile-button').click();
  const before = await page.evaluate(key => localStorage.getItem(key), progressKey);
  await page.locator('.progress-backup input[type=file]').setInputFiles({ name: 'damaged.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"blot-school-backup","version":99}') });
  await expect(page.locator('.backup-error')).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), progressKey)).toBe(before);
  await expect(page.locator('.backup-review')).toHaveCount(0);
  const dimensions = await page.locator('.settings-dialog').evaluate(element => ({ left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right, height: element.getBoundingClientRect().height, viewport: innerHeight }));
  expect(dimensions.left).toBeGreaterThanOrEqual(0);
  expect(dimensions.right).toBeLessThanOrEqual(390);
  expect(dimensions.height).toBeLessThan(dimensions.viewport);
});
