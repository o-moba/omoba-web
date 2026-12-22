// Run against the local portal backed by a fresh, isolated Global Account API.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'en-US' });
  const origin = 'http://127.0.0.1:3010';
  await page.goto(origin + '/feedback');
  const submit = page.getByRole('button', { name: 'Send feedback' });
  assert.ok(await submit.isDisabled());
  await page.getByRole('button', { name: 'Bug' }).click();
  await page.locator('#message').fill('Feedback smoke test — 🌿');
  await page.locator('#platform').selectOption('web');
  assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true);
  if (process.env.FEEDBACK_SCREEN) await page.screenshot({path: process.env.FEEDBACK_SCREEN});
  const ids = [];
  await page.route('**/api/feedback', async route => {
    ids.push(route.request().headers()['idempotency-key']);
    const response = await route.fetch();
    assert.equal(response.status(), 200);
    if (ids.length === 1) await route.abort();
    else await route.fulfill({response});
  });
  await submit.click();
  await page.getByRole('alert').waitFor({timeout: 6000});
  assert.equal(await page.locator('#message').inputValue(), 'Feedback smoke test — 🌿');
  await submit.click();
  await page.getByRole('heading', { name: 'Thanks for the feedback!' }).waitFor({timeout: 6000});
  assert.ok(ids[0] && ids[0] === ids[1]);
  assert.equal((await page.request.get(origin + '/api/feedback')).status(), 404);
  assert.equal((await page.request.post(origin + '/api/feedback', {data: {}})).status(), 403);
  console.log('Feedback delivered after a lost response, same key, CSRF and read protection verified.');
} finally {
  await browser.close();
}
