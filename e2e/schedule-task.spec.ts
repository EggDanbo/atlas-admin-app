import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

const CARD = '[class*="index-module__card___"]'
const FAB = '[class*="index-module__fab___"]'

async function login(page: Page) {
  await page.goto('pages/login/index', { waitUntil: 'networkidle' })
  await page.getByText('登 录', { exact: false }).first().click()
  await page.waitForURL(/pages\/index\/index/, { timeout: 20_000 })
}

/** Taro 的 showModal 在 H5 上渲染成一层 DOM 弹窗，按文案点确认 */
async function confirmModal(page: Page, text: string) {
  const dialog = page.locator('.taro-modal, .nut-dialog, [class*="modal"]').filter({ hasText: text }).last()
  await dialog.getByText(text, { exact: true }).last().click()
}

test.describe('日程与任务', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
  })

  test('日程：新建落在选中日期，删除后消失', async ({ page }) => {
    await page.goto('pages/schedule/index', { waitUntil: 'networkidle' })
    await expect(page.locator(CARD).first()).toBeVisible()

    // 切到「明天」再建，验证保存后会自动跟到那天
    await page.getByText('明天', { exact: true }).first().click()
    await page.waitForTimeout(400)

    await page.locator(FAB).click()
    await expect(page.getByText('新建日程')).toBeVisible()
    await page.getByPlaceholder('如：部门周例会').fill('E2E 客户拜访')
    await page.getByText('出差', { exact: true }).last().click()
    await page.getByText('保存', { exact: true }).last().click()

    await expect(page.getByText('已创建')).toBeVisible({ timeout: 10_000 })
    const card = page.locator(CARD).filter({ hasText: 'E2E 客户拜访' })
    await expect(card).toBeVisible()

    await card.getByText('删除', { exact: true }).click()
    await page.getByText('删除', { exact: true }).last().click()
    await expect(page.getByText('已删除')).toBeVisible({ timeout: 10_000 })
    await expect(card).toHaveCount(0)
  })

  test('任务：新建落在待开始，点卡片能推进状态', async ({ page }) => {
    await page.goto('pages/task/index', { waitUntil: 'networkidle' })
    await expect(page.locator(CARD).first()).toBeVisible()

    await page.locator(FAB).click()
    await expect(page.getByText('新建任务')).toBeVisible()
    await page.getByPlaceholder('如：完成 Q4 经营分析报告').fill('E2E 归档任务')
    await page.getByText('保存', { exact: true }).last().click()
    await expect(page.getByText('已创建')).toBeVisible({ timeout: 10_000 })

    // 新建的落在「待开始」，筛到该状态应能看到
    await page.getByText(/^待开始/).first().click()
    await page.waitForTimeout(500)
    const card = page.locator(CARD).filter({ hasText: 'E2E 归档任务' })
    await expect(card).toBeVisible()

    // 点卡片 → 推进到「进行中」→ 当前筛选下消失
    await card.click()
    await page.getByText('推进到「进行中」').click()
    await expect(page.getByText('已移动到「进行中」')).toBeVisible({ timeout: 10_000 })
    await expect(card).toHaveCount(0)
  })
})
