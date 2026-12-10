import { expect, test } from '@playwright/test';
import { assignDiscoveryVariant } from '../../src/lib/experiments.js';
import { EVENTS_KEY, VISITOR_KEY } from '../../src/lib/experimentEvents.js';

const disabled = process.env.VITE_FLAG_MUSIC_REGISTRATION === 'false';

test('A/B assignment survives reload and tracks exposure plus CTA click', async ({ page }) => {
  test.skip(disabled, 'Run default experience separately from kill-switch mode');
  for (const expectedVariant of ['A', 'B']) {
    const visitorId = Array.from({ length: 100 }, (_, i) => `browser-synthetic-${i}`)
      .find((id) => assignDiscoveryVariant(id) === expectedVariant);
    await page.addInitScript(({ visitorId, visitorKey }) => {
      localStorage.setItem(visitorKey, visitorId);
    }, { visitorId, visitorKey: VISITOR_KEY });
    await page.goto('/');
    const label = expectedVariant === 'B' ? '이 장소에 첫 음악 남기기' : '음악 남기기';
    await expect(page.getByRole('link', { name: label, exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('link', { name: label, exact: true })).toBeVisible();
    await page.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL('/register');
    const events = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), EVENTS_KEY);
    const ownEvents = events.filter((event) => event.visitorId === visitorId);
    expect(ownEvents.map(({ type }) => type)).toEqual(['exposure', 'cta_click']);
    expect(ownEvents.every(({ variant }) => variant === expectedVariant)).toBe(true);
  }
});

test('kill switches hide entry points and guard direct routes', async ({ page }) => {
  test.skip(!disabled, 'Run with all three VITE_FLAG switches false');
  await page.goto('/');
  await expect(page.getByRole('navigation').getByRole('link', { name: '등록', exact: true })).toHaveCount(0);
  await expect(page.getByRole('navigation').getByRole('link', { name: '저장', exact: true })).toHaveCount(0);
  await expect(page.getByText('지금 있는 장소의 추억을 음악으로 남겨보세요.')).toHaveCount(0);
  await page.goto('/register');
  await expect(page.getByRole('heading', { name: '음악 등록 준비 중' })).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await page.goto('/saved');
  await expect(page.getByRole('heading', { name: '저장 목록 준비 중' })).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), EVENTS_KEY)).toBeNull();
});
