import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

const CARD = '[class*="ApplyBillCard-module__card___"]'
const FILTER_TRIGGER = '[data-role="filter-trigger"]'
const FILTER_OPTION = '[data-role="filter-option"]'

async function login(page: Page) {
  await page.goto('pages/login/index', { waitUntil: 'networkidle' })
  await page.getByText('登 录', { exact: false }).first().click()
  await page.waitForURL(/pages\/index\/index/, { timeout: 20_000 })
}

/** 打开第 n 个筛选器（0 = 状态，1 = 单据类型）并选中某项 */
async function pickFilter(page: Page, index: number, label: string) {
  await page.locator(FILTER_TRIGGER).nth(index).click()
  await page.locator(FILTER_OPTION).filter({ hasText: new RegExp(`^${label}$`) }).click()
  await page.waitForTimeout(600)
}

test.describe('审批与单据', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
  })

  test('待我审批：默认只列待审批，可切状态', async ({ page }) => {
    await page.goto('pages/approve/index', { waitUntil: 'networkidle' })
    await expect(page.locator(CARD).first()).toBeVisible()

    // 默认筛「待审批」：每张卡的状态标签都应是待审批
    const statuses = await page.locator(CARD).allTextContents()
    expect(statuses.length).toBeGreaterThan(0)
    expect(statuses.every(text => text.includes('待审批'))).toBe(true)

    await pickFilter(page, 0, '已通过')
    const passed = await page.locator(CARD).allTextContents()
    expect(passed.length).toBeGreaterThan(0)
    expect(passed.every(text => text.includes('已通过'))).toBe(true)
  })

  test('审批详情：同意后写回流程并离开待办', async ({ page }) => {
    await page.goto('pages/approve/index', { waitUntil: 'networkidle' })
    const first = page.locator(CARD).first()
    // 单据标题会重名（好几张「差旅费报销」），用单号做唯一标识
    const no = ((await first.textContent()).match(/WF-\d+-\d+/) || [''])[0]
    await first.click()
    await page.waitForURL(/pages\/approve\/detail/, { timeout: 20_000 })

    await expect(page.getByText('审批流程')).toBeVisible()
    await page.getByText('同意', { exact: true }).click()
    await page.getByPlaceholder('如：情况属实，同意').fill('E2E 同意')
    await page.getByText('确认同意').click()

    await expect(page.getByText('已同意')).toBeVisible({ timeout: 10_000 })
    // 处理完回到列表，这张单不该还在「待审批」里
    await page.waitForURL(/pages\/approve\/index/, { timeout: 20_000 })
    await expect(page.locator(CARD).filter({ hasText: no })).toHaveCount(0)
  })

  test('退回：原因必填，且写进详情', async ({ page }) => {
    await page.goto('pages/approve/index', { waitUntil: 'networkidle' })
    const first = page.locator(CARD).first()
    const no = ((await first.textContent())?.match(/WF-\d+-\d+/) || [''])[0]
    await first.click()
    await page.waitForURL(/pages\/approve\/detail/, { timeout: 20_000 })

    await page.getByText('退回', { exact: true }).click()
    // 补原因与退回是两个弹层，快捷原因只点「退回修改」这个里的
    const backSheet = page.locator('.nut-popup').filter({ hasText: '退回修改' })
    const box = backSheet.getByPlaceholder('请说明需要修改的地方')

    // 不填原因直接退回：拦下，弹层不关
    await backSheet.getByText('确认退回').click()
    await expect(page.getByText('退回请填写原因')).toBeVisible()
    await expect(box).toBeVisible()

    // 点常用原因会填进去，再补齐一句
    await backSheet.getByText('发票缺失', { exact: true }).click()
    await expect(box).toHaveValue(/发票缺失/)
    await box.fill('发票缺失，且金额与附件不符，请补充后重新提交')
    await backSheet.getByText('确认退回').click()
    await expect(page.getByText('已退回')).toBeVisible({ timeout: 10_000 })

    // 回到列表，按「已退回」找回这张单，详情里应能看到原因
    await page.waitForURL(/pages\/approve\/index/, { timeout: 20_000 })
    await pickFilter(page, 0, '已退回')
    await page.locator(CARD).filter({ hasText: no }).first().click()
    await page.waitForURL(/pages\/approve\/detail/, { timeout: 20_000 })

    await expect(page.getByText('退回原因', { exact: true })).toBeVisible()
    await expect(page.getByText(/请补充后重新提交/).first()).toBeVisible()
  })

  test('未填写原因：一键补上，申请人侧不出现该按钮', async ({ page }) => {
    // workflow-8：已退回、且种子数据里没记原因
    await page.goto('pages/approve/detail?id=workflow-8', { waitUntil: 'networkidle' })

    await expect(page.getByText('未填写')).toBeVisible()
    await page.getByText('一键补原因').click()

    // 弹层里已经带好一条可直接用的原因
    const box = page.getByPlaceholder('请说明退回原因，申请人会看到')
    await expect(box).toHaveValue(/重新提交/)

    await page.getByText('保存原因').click()
    await expect(page.getByText('已补充退回原因')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('未填写')).toHaveCount(0)
    await expect(page.getByText('一键补原因')).toHaveCount(0)

    // 申请人视角只能看，不能替审批人补原因
    await page.goto('pages/apply/detail?id=workflow-8', { waitUntil: 'networkidle' })
    await expect(page.getByText('退回原因', { exact: true })).toBeVisible()
    await expect(page.getByText('一键补原因')).toHaveCount(0)
  })

  test('我的申请：按单据类型筛选', async ({ page }) => {
    await page.goto('pages/apply/list', { waitUntil: 'networkidle' })
    await expect(page.locator(CARD).first()).toBeVisible()

    await pickFilter(page, 1, '费用')
    const texts = await page.locator(CARD).allTextContents()
    expect(texts.length).toBeGreaterThan(0)
    expect(texts.every(text => text.includes('费用'))).toBe(true)
  })
})
