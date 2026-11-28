import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { emptyProgress } from '../src/store';
import { createGame } from '../src/game/engine';

const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('../public/video/blot-guide.json', import.meta.url)), 'utf8')) as { duration: number; chapters: { title: string; start: number }[] };
const progressKey = 'blot-school-progress-v1';
const gameKey = 'blot-school-match-v1';
const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  test.setTimeout(35_000);
  const errors: string[] = []; pageErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
});
test.afterEach(({ page }) => expect(pageErrors.get(page), 'The video page should not emit JavaScript errors').toEqual([]));

async function loadedVideo(page: Page) {
  const video = page.locator('.video-frame video');
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate(element => element.readyState), { timeout: 15000 }).toBeGreaterThanOrEqual(1);
  return video;
}

test('the Armenian video has working media, chapter seeking, speed and transcript controls', async ({ page }) => {
  await page.goto('/#video');
  const video = await loadedVideo(page);
  expect(await video.evaluate(element => element.duration)).toBeCloseTo(manifest.duration, 0);
  expect(await video.evaluate(element => element.paused)).toBe(true);
  await expect(page.locator('.video-chapter-sidebar li')).toHaveCount(16);
  await expect(page.locator('.video-voice-disclosure')).toContainText('սինթետիկ հայերեն ձայնով');
  const target = manifest.chapters[5].start;
  await page.locator('.video-chapter-sidebar li').nth(5).getByRole('button').click();
  await expect.poll(() => video.evaluate(element => element.currentTime)).toBeGreaterThanOrEqual(target - 0.1);
  await video.evaluate(element => element.pause());
  await expect(page.locator('.video-current-section h2')).toHaveText(manifest.chapters[5].title);
  await page.getByRole('button', { name: '1.25×', exact: true }).click();
  expect(await video.evaluate(element => element.playbackRate)).toBe(1.25);
  await page.getByRole('button', { name: '0.75×', exact: true }).click();
  expect(await video.evaluate(element => element.playbackRate)).toBe(0.75);
  await page.locator('.video-transcript summary').click();
  await expect(page.locator('.video-transcript section')).toHaveCount(16);
  await expect(page.locator('track')).toHaveAttribute('srclang', 'hy');
  await video.evaluate(element => { element.textTracks[0].mode = 'hidden'; });
  await expect.poll(() => video.evaluate(element => element.textTracks[0].cues?.length ?? 0)).toBeGreaterThan(16);
  await expect(page.locator('.video-downloads a').first()).toHaveAttribute('href', /\/video\/blot-guide\.mp4$/);
  await expect(page.locator('.video-downloads a').last()).toHaveAttribute('href', /\/video\/blot-guide\.hy\.vtt$/);
});

test('video pause, resume, completion and backup preserve existing lessons and the practice game', async ({ page }) => {
  const progress = emptyProgress();
  progress.lessons.l01 = { completed: true, checkpoint: 3, firstScore: 3, exercises: ['l01-practice-1', 'l01-practice-2'] };
  progress.video = { version: 1, time: 65, completed: false };
  const practiceJson = JSON.stringify(createGame(4321, 301));
  await page.addInitScript(({ progress, practiceJson, progressKey, gameKey }) => {
    if (localStorage.getItem('video-test-seeded')) return;
    localStorage.setItem(progressKey, JSON.stringify(progress)); localStorage.setItem(gameKey, practiceJson);
    localStorage.setItem('video-test-seeded', 'true');
  }, { progress, practiceJson, progressKey, gameKey });
  await page.goto('/#video');
  let video = await loadedVideo(page);
  await expect.poll(() => video.evaluate(element => Math.abs(element.currentTime - 65))).toBeLessThan(0.5);
  expect(await video.evaluate(element => element.paused)).toBe(true);
  const target = manifest.chapters[3].start;
  await page.locator('.video-chapter-sidebar li').nth(3).getByRole('button').click();
  await expect.poll(() => video.evaluate(element => element.currentTime)).toBeGreaterThanOrEqual(target - 0.1);
  await video.evaluate(element => element.pause());
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).video.time, progressKey)).toBeGreaterThanOrEqual(target - 0.1);
  const pausedAt = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).video.time, progressKey);
  await page.reload(); video = await loadedVideo(page);
  await expect.poll(() => video.evaluate(element => element.currentTime)).toBeGreaterThanOrEqual(pausedAt - 0.5);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).video.completed, progressKey)).toBe(false);
  await page.locator('.video-chapter-sidebar li').last().getByRole('button').click();
  await video.evaluate(element => { element.currentTime = element.duration - 0.2; });
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).video.completed, progressKey), { timeout: 10000 }).toBe(true);
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey);
  expect(saved.lessons).toEqual(progress.lessons); expect(saved.matches).toBe(0);
  expect(await page.evaluate(key => localStorage.getItem(key), gameKey)).toBe(practiceJson);
  await page.locator('.profile-button').click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Արտահանել պատճենը', exact: true }).click();
  const download = await downloadPromise;
  const backup = JSON.parse(readFileSync((await download.path())!, 'utf8'));
  expect(backup.progress.video.completed).toBe(true);
  expect(backup.progress.lessons).toEqual(progress.lessons);
  expect(backup.game.seed).toBe(4321);
});

test('video manifest failure retries and the real player fits 320px and 390px phones', async ({ page }, testInfo) => {
  let fail = true;
  await page.route('**/video/blot-guide.json', route => fail ? route.fulfill({ status: 503, body: 'Unavailable' }) : route.continue());
  await page.goto('/#video');
  await expect(page.locator('.video-load-error')).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Փորձել նորից', exact: true }).click();
  const video = await loadedVideo(page);
  await expect(page.locator('.video-chapter-sidebar li')).toHaveCount(16);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}px video layout`).toBe(true);
    const bounds = await video.boundingBox();
    expect(bounds!.width).toBeLessThanOrEqual(width);
    expect(bounds!.height).toBeGreaterThan(120);
  }
  await page.screenshot({ path: testInfo.outputPath('armenian-video-mobile.png'), fullPage: true });
});
