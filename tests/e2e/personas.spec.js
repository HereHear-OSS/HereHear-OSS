import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { mockSupabase, serverError } from './support/mockSupabase.js';
import { assignDiscoveryVariant } from '../../src/lib/experiments.js';
import { EVENTS_KEY, VISITOR_KEY } from '../../src/lib/experimentEvents.js';

// 13주차: LLM 페르소나 10명의 사용자 시나리오를 실제 앱에서 실행하고 관찰 결과를 기록한다.
// 결과 JSON 은 scripts/collect-persona-results.js 가 모아 페르소나 피드백의 입력으로 쓴다.
// 실패한 단계도 기록해야 하므로, 시나리오 자체 기대(expect)는 "앱이 정의된 대로 반응했는가"만 검사한다.
const { personas } = JSON.parse(readFileSync(new URL('../../docs/evidence/week13/personas.json', import.meta.url), 'utf8'));
const OUT_DIR = 'test-results/personas';

const CITY_HALL = { latitude: 37.5665, longitude: 126.978, accuracy: 10 };
const MARKERS = {
  near: [{ id: 'fp-near', song_id: 'song-001', lat: 37.5755, lng: 126.978 }],
  // 북동쪽 약 2.17km: 반경 밖이면서 모바일 화면 안(하단 지도 저작권 표시에 가리지 않는 위치)
  far: [{ id: 'fp-far', song_id: 'song-002', lat: 37.5835, lng: 126.99 }],
  none: [],
};
const MARKER_SELECTOR = { near: 'path.leaflet-interactive[stroke="#db2777"]', far: 'path.leaflet-interactive[stroke="#9ca3af"]' };
const FOOTPRINTS = `${MARKER_SELECTOR.near}, ${MARKER_SELECTOR.far}`;
const CTA_LABEL = { A: '음악 남기기', B: '이 장소에 첫 음악 남기기' };
const GUIDE_TEXT = '지금 있는 장소의 추억을 음악으로 남겨보세요.';
const RESPONSES = { success: { status: 200, json: { id: 'fp-new' } }, DUPLICATE_SONG: serverError('DUPLICATE_SONG'), network: 'abort' };

const visitorFor = (variant) => Array.from({ length: 200 }, (_, i) => `persona-visitor-${i}`)
  .find((id) => assignDiscoveryVariant(id) === variant);

for (const persona of personas) {
  const s = persona.scenario;
  test.describe(`${persona.id} ${persona.name}`, () => {
    // 실패 단계도 기록이 남도록 개별 동작은 테스트 전체 시간 제한보다 먼저 끝나게 한다.
    test.use(s.location === 'denied'
      ? { permissions: [], actionTimeout: 8000 }
      : { geolocation: CITY_HALL, permissions: ['geolocation'], actionTimeout: 8000 });

    test(`${persona.goal}`, async ({ page, context }) => {
      if (s.location === 'denied') await context.clearPermissions();
      const record = { id: persona.id, name: persona.name, variant: s.variant, scenario: s, steps: [], observations: [], accessibility: [], registered: false };
      const step = async (name, fn) => {
        try {
          const result = await test.step(name, fn);
          record.steps.push({ name, ok: true });
          return result;
        } catch (error) {
          record.steps.push({ name, ok: false, error: error.message.split('\n')[0] });
          throw error;
        }
      };
      const observeAlert = async () => {
        const alerts = await page.getByRole('alert').allInnerTexts();
        record.observations.push(...alerts.map((text) => `alert: ${text.trim()}`));
      };
      const calls = await mockSupabase(page, {
        markers: MARKERS[s.markers],
        createFootprint: s.registerAttempts.map((outcome) => RESPONSES[outcome]),
      });
      const visitorId = visitorFor(s.variant);

      try {
        await step('지도 진입과 실험 variant 고정', async () => {
          // 앱 스크립트보다 먼저 방문자 ID 를 넣어, 임의 방문자의 노출 이벤트가 섞이지 않게 한다.
          await page.addInitScript(([key, id]) => localStorage.setItem(key, id), [VISITOR_KEY, visitorId]);
          await page.goto('/');
          await expect(page.getByText(GUIDE_TEXT)).toBeVisible();
          await expect(page.getByRole('link', { name: CTA_LABEL[s.variant], exact: true })).toBeVisible();
          record.observations.push(`guide CTA: "${CTA_LABEL[s.variant]}"`);
        });

        if (s.location === 'denied') {
          await step('위치 권한 거부 안내 확인', async () => {
            await expect(page.getByRole('alert').filter({ hasText: '위치 권한이 필요해요' })).toBeVisible();
            await observeAlert();
          });
        } else {
          await step(`지도 마커 확인 (${s.markers})`, async () => {
            const count = s.markers === 'none' ? 0 : 1;
            await expect(page.locator(FOOTPRINTS)).toHaveCount(count);
            record.observations.push(`visible footprints: ${count}`);
          });
        }

        if (s.openMarker) {
          await step(`${s.openMarker === 'near' ? '반경 안' : '반경 밖'} 발자국 열기`, async () => {
            await page.locator(MARKER_SELECTOR[s.openMarker]).click();
            if (s.openMarker === 'near') {
              await expect(page.getByRole('button', { name: '재생', exact: true })).toBeVisible();
              const detail = await page.locator('.sheet').innerText();
              record.observations.push(`sheet: ${detail.replace(/\s+/g, ' ').trim()}`);
            } else {
              await expect(page.getByRole('alert').filter({ hasText: '반경 2km 안에서만' })).toBeVisible();
              await observeAlert();
            }
            await page.getByRole('button', { name: '닫기' }).click();
          });
        }

        if (s.accessibilityAudit) {
          await step('스크린리더 관점 접근성 점검', async () => {
            const markerNames = await page.locator(FOOTPRINTS).evaluateAll((nodes) =>
              nodes.map((node) => node.getAttribute('aria-label') || node.getAttribute('title') || ''));
            record.accessibility.push({ check: '지도 발자국 마커의 접근 가능한 이름', pass: markerNames.every(Boolean), detail: markerNames });
            const cta = page.getByRole('link', { name: CTA_LABEL[s.variant], exact: true });
            record.accessibility.push({ check: '안내 CTA 가 이름 있는 링크로 노출', pass: await cta.count() === 1 });
          });
        }

        if (s.clickCta) {
          await step('CTA 클릭 → 등록 화면', async () => {
            await page.getByRole('link', { name: CTA_LABEL[s.variant], exact: true }).click();
            await expect(page).toHaveURL('/register');
          });
          if (s.location === 'denied') {
            await step('위치 없이 등록 시도 불가 확인', async () => {
              await expect(page.getByRole('button', { name: '현재 위치에 등록' })).toBeDisabled();
              record.observations.push('register button disabled without location');
            });
          }
          if (s.accessibilityAudit) {
            await step('등록 폼 레이블 점검', async () => {
              const labels = await page.locator('.register-form select, .register-form textarea').evaluateAll((nodes) => nodes.map((el) => ({
                tag: el.tagName.toLowerCase(),
                labelled: Boolean(el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')),
              })));
              for (const { tag, labelled } of labels) record.accessibility.push({ check: `${tag} 레이블 연결`, pass: labelled });
            });
          }
        }

        if (s.registerAttempts.length || s.message === '') {
          const submit = () => page.getByRole('button', { name: '현재 위치에 등록', exact: true }).click();
          await step('곡 선택·메시지 입력·등록', async () => {
            await page.getByRole('combobox').selectOption('song-001');
            await page.getByPlaceholder('이 장소의 기억을 남겨보세요 (1~200자)').fill(s.message ?? '');
            await submit();
          });
          if (s.message === '') {
            await step('빈 메시지 검증 안내 후 다시 입력', async () => {
              await expect(page.getByRole('alert').filter({ hasText: '1~200자' })).toBeVisible();
              await observeAlert();
              await page.getByPlaceholder('이 장소의 기억을 남겨보세요 (1~200자)').fill(s.retryMessage);
              await submit();
            });
          }
          for (const [index, outcome] of s.registerAttempts.entries()) {
            if (outcome === 'success') {
              await step('등록 성공 후 지도 복귀', async () => {
                await expect(page).toHaveURL('/');
                record.registered = true;
              });
            } else {
              const expected = outcome === 'network' ? '네트워크 연결을 확인' : '이미 등록된 노래';
              await step(`등록 실패 안내 (${outcome}) 후 재시도`, async () => {
                await expect(page.getByRole('alert').filter({ hasText: expected })).toBeVisible();
                await observeAlert();
                if (s.retrySong) await page.getByRole('combobox').selectOption(s.retrySong);
                if (index < s.registerAttempts.length - 1) await submit();
              });
            }
          }
        }
      } finally {
        record.createFootprintCalls = calls.createFootprint.length;
        record.events = (await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '[]'), EVENTS_KEY).catch(() => []))
          .map(({ type, variant }) => ({ type, variant }));
        record.stepsPassed = record.steps.filter((item) => item.ok).length;
        record.completed = record.steps.every((item) => item.ok);
        mkdirSync(OUT_DIR, { recursive: true });
        writeFileSync(`${OUT_DIR}/${persona.id}.json`, JSON.stringify(record, null, 2));
      }
    });
  });
}
