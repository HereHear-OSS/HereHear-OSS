import { expect, test } from '@playwright/test';

// 실패 시 스크린샷 아티팩트 저장을 검증하기 위한 의도적 실패 시나리오.
// E2E_FAILURE_DEMO=1 일 때만 실행된다. (.github/workflows/e2e-failure-artifact.yml)
test('실패 시 스크린샷 저장 확인용: 존재하지 않는 제목을 기대한다', async ({ page }) => {
  test.skip(process.env.E2E_FAILURE_DEMO !== '1', 'Run only from the failure-artifact demo workflow');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '의도적으로 없는 제목' })).toBeVisible({ timeout: 2000 });
});
