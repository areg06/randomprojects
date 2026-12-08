import { expect, test, type Page } from '@playwright/test';

const bidDialog = (page: Page) => page.locator('dialog.bt-bid-dialog[open]');

async function expectBoardToFit(page: Page) {
  await expect(page.locator('body')).toHaveClass(/club-at-table/);
  await expect(page.locator('.club-header')).toBeHidden();
  await expect(page.locator('.club-side')).toBeHidden();
  await expect(page.locator('.bt-felt')).toBeVisible();
  await expect(page.locator('.bt-hand-card')).toHaveCount(8);
  const bounds = await page.evaluate(() => {
    const { clientWidth, clientHeight, scrollWidth, scrollHeight } = document.documentElement;
    const outside = Array.from(document.querySelectorAll('.bt-active-game, .bt-felt, .bt-hand-card')).filter((item) => {
      const { top, left, right, bottom } = item.getBoundingClientRect();
      return top < -1 || left < -1 || right > clientWidth + 1 || bottom > clientHeight + 1;
    }).map((item) => item.getAttribute('aria-label') || item.className);
    return {
      viewport: { width: clientWidth, height: clientHeight }, outside,
      excessWidth: scrollWidth - clientWidth, excessHeight: scrollHeight - clientHeight,
    };
  });
  expect(bounds).toEqual({ viewport: page.viewportSize(), outside: [], excessWidth: 0, excessHeight: 0 });
}

test('fits a short landscape phone, resumes the same hand and saves its Armenian review', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('/play/');
  await page.locator('[data-click="solo-options"]').click();
  await page.locator('#solo-form [name="target"]').selectOption('0');
  await page.locator('#solo-form button').click();
  const hand = page.locator('.bt-hand-card');
  await expectBoardToFit(page);
  const cards = await hand.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')));
  await page.reload();
  await expect(hand).toHaveCount(8);
  expect(await hand.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))).toEqual(
    cards,
  );
  await expect(bidDialog(page)).toBeVisible();
  await bidDialog(page).locator('[data-bt-bid-close]').click();
  await expect(bidDialog(page)).toHaveCount(0);
  await expectBoardToFit(page);
  await page.locator('[data-bt-menu]').click();
  await expect(page.locator('dialog.bt-board-menu[open]')).toBeVisible();
  await page.locator('[data-bt-menu-close]').click();
  await expect(page.locator('dialog.bt-board-menu[open]')).toHaveCount(0);
  await page.locator('[data-bt-bid-open]').click();
  await bidDialog(page).locator('.bt-bid-panel .bt-primary').click();
  await expect(bidDialog(page)).toHaveCount(0);

  const review = page.locator('.bt-review-overview');
  const bid = bidDialog(page).locator('.bt-bid-others [data-bt-act]:enabled').first();
  const card = page.locator('.bt-hand-card:enabled').first();
  const call = page.locator('[data-bt-confirm-call]');
  for (let decision = 0; decision < 32; decision++) {
    await expect(review.or(call).or(bid).or(card).first()).toBeVisible({ timeout: 15_000 });
    if (await review.isVisible()) break;
    if (await call.isVisible()) await call.click();
    else if (await bid.isVisible()) await bid.click();
    else await card.click();
  }

  await expect(review).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/club-at-table/);
  await expect(page.locator('.club-header')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-bt-filter="bid"]').click();
  await expect(page.locator('.bt-decision-actual')).toBeVisible();
  await page.locator('[data-bt-filter="play"]').click();
  await expect(page.locator('.bt-snapshot').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.locator('[data-bt-exit]').click();
  await page.locator('.only-mobile[data-click="menu"]').click();
  await page.locator('#side-nav [data-go="history"]').click();
  await expect(page.locator('[data-review]')).toHaveCount(1);
  await page.locator('[data-review]').click();
  await expect(review).toBeVisible();
  await page.reload();
  await expect(review).toBeVisible();
});

test('shares one full-screen board and shows bids and speech at the correct seats', async ({ page: host, browser, request }) => {
  await host.setViewportSize({ width: 1440, height: 900 });
  await host.goto('/play/');
  await host.locator('[data-click="friends"]').click();
  await host.locator('#friend-form [name="name"]').fill('Անի');
  await host.locator('#friend-form button').click();
  await expect(host.locator('.room-panel')).toBeVisible();
  await expect(host.locator('.club-header')).toBeVisible();
  await expect(host.locator('.club-side')).toBeVisible();
  const code = await host.locator('.invite-box b').innerText();
  const guestContext = await browser.newContext({
    viewport: { width: 667, height: 375 },
    screen: { width: 667, height: 375 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  });
  try {
    const guest = await guestContext.newPage();
    await guest.goto(new URL('/play/?room=' + code, host.url()).href);
    await guest.locator('#friend-form [name="name"]').fill('Գոռ');
    await guest.locator('#friend-form button').click();
    await expect(guest.locator('.room-panel')).toBeVisible();
    await expect(guest.locator('.club-header')).toBeVisible();
    // This human seat holds the third turn, so synchronization can be checked without racing a bot.
    const joined = await request.post('/api/rooms/' + code + '/join', { data: { name: 'Արամ' } });
    expect(joined.ok()).toBe(true);
    await host.locator('[data-click="room-start"]').click();
    await expectBoardToFit(host);
    await expectBoardToFit(guest);
    await expect(bidDialog(host)).toBeVisible();
    await expect(bidDialog(guest)).toHaveCount(0);
    await expect(guest.locator('[data-bt-bid-open]')).toBeHidden();

    await bidDialog(host).locator('.bt-bid-panel .bt-primary').click();
    await expect(bidDialog(host)).toHaveCount(0);
    await expect(bidDialog(guest)).toBeVisible();
    await bidDialog(guest).locator('[data-bt-bid-close]').click();
    const hostsCall = guest.locator('.bt-seat-right[data-seat="0"] .bt-speech[data-seat="0"]');
    await expect(hostsCall).toBeVisible();
    await expect(hostsCall).toContainText(/\d/);
    await guest.locator('[data-bt-bid-open]').click();
    await bidDialog(guest).locator('.bt-bid-others [data-bt-act]').first().click();
    await expect(bidDialog(guest)).toHaveCount(0);
    const guestsCall = host.locator('.bt-seat-left[data-seat="1"] .bt-speech[data-seat="1"]');
    await expect(guestsCall).toBeVisible();
    await expect(guestsCall).toContainText(/Լավ եմ|Պաս|Ընդուն/i);
    await expect(bidDialog(host)).toHaveCount(0);
    await expectBoardToFit(guest);
  } finally {
    await guestContext.close();
  }
});

test('announces a combination and blot from the hand without opening a bid dialog', async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await page.goto('/play/');
  const kingLabel = await page.evaluate(async () => {
    const engine = await import(new URL('./blot-engine.mjs', location.href).href);
    const game = engine.createGame({ target: 0, rng: () => 1 / 4294967296 });
    for (let pass = 0; pass < 3; pass++) engine.applyAction(game, game.turn, { type: 'pass' });
    engine.applyAction(game, 3, { type: 'bid', suit: 'D', amount: 8 });
    engine.applyAction(game, 0, { type: 'double' });
    engine.applyAction(game, 3, { type: 'pass' });
    localStorage.setItem('blot-club-v1-solo', JSON.stringify({ id: 'saved-declaration-hand', game }));
    return engine.cardLabel({ id: 'DK', suit: 'D', rank: 'K' });
  });
  // Rehydrate a saved position where seat zero has both a tierce and the trump king and queen.
  await page.reload();
  await page.goto('/play/#solo');
  await expectBoardToFit(page);
  await expect(bidDialog(page)).toHaveCount(0);
  await page.locator('[data-bt-announce]').click();
  const speech = page.locator('.bt-seat-self .bt-speech[data-seat="0"]');
  await expect(speech).toContainText('Թերզ');
  await page.getByRole('button', { name: kingLabel, exact: true }).click();
  await expect(page.locator('.bt-call-panel')).toBeVisible();
  await page.locator('[data-bt-call-toggle]').check();
  await page.locator('[data-bt-confirm-call]').click();
  await expect(speech).toContainText('Բլոտ');
  await expect(page.locator('.bt-hand-card')).toHaveCount(7);
  await expect(bidDialog(page)).toHaveCount(0);
});
