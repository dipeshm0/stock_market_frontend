import { test, expect, type Page } from '@playwright/test'
import { openDestination, openSettings } from './settings'

test.use({ actionTimeout: 15000 })

async function signIn(page: Page, role: string) {
  await page.goto('/')
  await page.getByPlaceholder('you@institute.edu').fill(role + '@tickroom.test')
  await page.getByPlaceholder('Enter password').fill(process.env.TICKROOM_E2E_KEY!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.locator('.summary')).toBeVisible()
}

test('settings is a keyboard-accessible accordion and remembers the active destination', async ({
  page,
}) => {
  await signIn(page, 'admin')
  await expect(page.getByTitle('Training menu')).toHaveCount(0)
  const gear = page.getByTitle('Workspace settings')
  const drawer = await openSettings(page)
  const button = (name: string) => drawer.getByRole('button', { name, exact: true })
  await expect(drawer.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(drawer.locator('[aria-expanded]')).toHaveText([
    'Workspace',
    'Market Management',
    'Examinations',
    'Analytics & Reports',
    'Data Management',
    'System',
  ])
  await expect(drawer).toHaveCSS('width', '316px')
  await expect(button('Workspace')).toBeFocused()
  await expect(button('Classrooms')).toBeVisible()
  await page.keyboard.press('Space')
  await expect(drawer.locator('[aria-expanded="true"]')).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(button('Market Management')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(button('Stocks')).toBeVisible()
  await button('Examinations').click()
  await expect(button('Market Management')).toHaveAttribute('aria-expanded', 'false')
  await expect(button('Stocks')).toBeHidden()
  await expect(button('Create Examination')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(gear).toBeFocused()

  await openSettings(page)
  await page.mouse.click(500, 200)
  await expect(drawer).toHaveCount(0)
  await expect(gear).toBeFocused()

  const pageDialog = await openDestination(page, 'Market Management', 'Stocks')
  await expect(pageDialog.locator('input[name="symbol"]')).toBeVisible()
  await expect(pageDialog.locator('nav')).toHaveCount(0)
  const close = pageDialog.getByLabel('Close', { exact: true })
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(pageDialog.getByRole('button', { name: 'Save' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(gear).toBeFocused()
  await page.reload()
  await openSettings(page)
  await expect(button('Market Management')).toHaveAttribute('aria-expanded', 'true')
  await expect(button('Stocks')).toHaveAttribute('aria-current', 'page')
  await expect(drawer.locator('[aria-current]')).toHaveCount(1)
  await page.screenshot({ path: 'test-results/settings.png', animations: 'disabled' })
  await button('Close settings').click()
  await expect(drawer).toHaveCount(0)
  await expect(gear).toBeFocused()

  await page.locator('button.profile').click()
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page.locator('.workspace')).toHaveCount(0)
  await signIn(page, 'admin')
  await openSettings(page)
  await expect(drawer.locator('[aria-current]')).toHaveCount(0)
  await expect(button('Workspace')).toHaveAttribute('aria-expanded', 'true')
})

test('admin pages open separately at normal width and classroom subviews remain reachable', async ({
  page,
}) => {
  await signIn(page, 'admin')
  const classrooms = await openDestination(page, 'Workspace', 'Classrooms')
  for (const name of ['Create classroom', 'Edit', 'Students']) {
    await classrooms.getByRole('button', { name, exact: true }).first().click()
    await expect(
      classrooms.getByText(name === 'Students' ? 'Enrol student' : /(?:New|Edit) classroom/)
    ).toBeVisible()
    await classrooms.getByRole('button', { name: 'Back to Classrooms' }).click()
  }
  await classrooms.getByLabel('Close', { exact: true }).click()
  const destinations = [
    ['Workspace', 'Accounts', 'Add account'],
    ['Workspace', 'Institute Settings', 'Accent colour'],
    ['Market Management', 'International Settings', 'Market preset'],
    ['Market Management', 'Market Presets', 'Market preset'],
    ['Market Management', 'Trading Rules', 'Save trading rules'],
    ['Examinations', 'Examination Management', 'Create Examination'],
    ['Examinations', 'Create Examination', 'Save draft'],
    ['Examinations', 'Live Examination', 'Page 1'],
    ['Examinations', 'Examination Results', 'Page 1'],
    ['Analytics & Reports', 'Behaviour Analytics', 'Discipline trend'],
    ['Analytics & Reports', 'Student Mistakes', 'Export CSV'],
    ['System', 'Audit Logs', 'Previous'],
  ]
  for (const [group, label, content] of destinations) {
    const modal = await openDestination(page, group, label)
    await expect(modal).toContainText(content)
    await expect(modal.locator('nav')).toHaveCount(0)
    expect((await modal.boundingBox())!.width).toBeGreaterThan(600)
    await modal.getByLabel('Close', { exact: true }).click()
  }
})

test('teacher mobile drawer fits narrow screens and scrolls without exposing admin actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 310 })
  await signIn(page, 'teacher')
  const drawer = await openSettings(page)
  await expect(drawer.locator('[aria-expanded]')).toHaveText([
    'Workspace',
    'Market Management',
    'Examinations',
    'Analytics & Reports',
  ])
  await expect(drawer.locator('.settings-children button')).toHaveText([
    'Classrooms',
    'Trading Rules',
    'Examination Management',
    'Create Examination',
    'Live Examination',
    'Examination Results',
    'Behaviour Analytics',
    'Student Mistakes',
  ])
  await drawer.getByRole('button', { name: 'Analytics & Reports' }).click()
  const last = drawer.getByRole('button', { name: 'Student Mistakes' })
  await last.scrollIntoViewIfNeeded()
  await expect(last).toBeInViewport()
  const nav = drawer.getByRole('navigation')
  expect(
    await nav.evaluate(
      (node) => node.scrollWidth <= node.clientWidth && node.scrollHeight > node.clientHeight
    )
  ).toBe(true)
  expect((await drawer.boundingBox())!.width).toBeLessThan(320)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(last).toBeInViewport()
  await page.screenshot({ path: 'test-results/settings-mobile.png', animations: 'disabled' })
  await last.click()
  await expect(page.getByRole('dialog', { name: 'Student Mistakes' })).toBeVisible()
  await expect(drawer).toHaveCount(0)
})

test('students only see their own exams, results and analytics', async ({ page }) => {
  await signIn(page, 'student')
  const drawer = await openSettings(page)
  await expect(drawer.locator('[aria-expanded]')).toHaveText(['Examinations', 'Analytics & Reports'])
  await expect(drawer.locator('.settings-children button')).toHaveText([
    'My Examinations',
    'Examination Results',
    'Trading Insights',
    'My Mistakes',
  ])
  await drawer.getByRole('button', { name: 'Close settings' }).click()
  for (const label of ['My Examinations', 'Examination Results', 'Trading Insights', 'My Mistakes']) {
    const exams = label.includes('Examination')
    const modal = await openDestination(page, exams ? 'Examinations' : 'Analytics & Reports', label)
    await expect(modal).toContainText(exams ? 'Page 1' : 'Export CSV')
    await expect(modal.getByRole('button', { name: 'Create Examination' })).toHaveCount(0)
    await modal.getByLabel('Close', { exact: true }).click()
  }
})
