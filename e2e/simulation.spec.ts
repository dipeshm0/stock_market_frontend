import { test, expect } from '@playwright/test'
for (const role of ['teacher', 'student'])
  test('simulation library for ' + role, async ({ page }) => {
    await page.goto('/')
    await page.getByPlaceholder('you@institute.edu').fill(role + '@tickroom.test')
    await page.getByPlaceholder('Enter password').fill(process.env.TICKROOM_E2E_KEY!)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.getByRole('button', { name: 'Market simulation', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Market simulation' })
    await dialog.getByRole('searchbox').fill('Double Top')
    await dialog.getByRole('button', { name: 'Double Top', exact: true }).click()
    await dialog.getByRole('button', { name: 'Failed example' }).click()
    await expect(
      dialog.getByRole('img', { name: 'Synthetic five-second price and volume chart' })
    ).toBeVisible()
    await page.screenshot({ path: 'test-results/' + role + '-library.png' })
    const builder = dialog.getByRole('button', { name: 'Scenario builder' })
    if (role === 'teacher') {
      await builder.click()
      await dialog.getByRole('button', { name: 'Add to sequence' }).click()
      await dialog.getByLabel('Template name').fill('Breakout classroom')
      await dialog.getByRole('button', { name: 'Save template' }).click()
      await expect(dialog.getByRole('status')).toContainText('Template saved')
    } else {
      await expect(builder).toHaveCount(0)
      await dialog.getByRole('button', { name: 'Practice category' }).click()
      await expect(dialog.getByRole('button', { name: /Advance replay/ })).toBeVisible()
    }
    for (const width of [768, 390]) {
      await page.setViewportSize({ width, height: 810 })
      await page.screenshot({ path: 'test-results/' + role + width + '.png' })
      await expect.poll(() => dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(3)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })

test('teacher authors a scored task and student saves a response', async ({ browser }) => {
  const { openDestination } = await import('./settings')
  const signIn = async (role: string) => {
    const p = await browser.newPage()
    p.on('dialog', (d) => d.accept())
    await p.goto('/')
    await p.getByPlaceholder('you@institute.edu').fill(role + '@tickroom.test')
    await p.getByPlaceholder('Enter password').fill(process.env.TICKROOM_E2E_KEY!)
    await p.getByRole('button', { name: 'Sign in' }).click()
    await expect(p.getByTitle('Workspace settings')).toBeVisible()
    return p
  }
  const t = await signIn('teacher'),
    s = await signIn('student')
  await openDestination(t, 'Examinations', 'Create Examination')
  const title = 'Position sizing workshop'
  await t.getByLabel('Examination title').fill(title)
  await t.getByText(/Scenario sequence and identification tasks/).click()
  await t.getByRole('button', { name: 'Add task' }).click()
  await t
    .getByLabel('Prompt', { exact: true })
    .fill('Which quantity risks 20 at a distance of 2 per share before fees?')
  await t.getByLabel('Choices, one per line').fill('10 shares\n20 shares')
  await t.getByLabel('Task weight (%)').fill('100')
  await t.getByLabel('Minimum completed trades').fill('0')
  await t.getByRole('button', { name: 'Save draft' }).click()
  await t.getByText(title, { exact: true }).click()
  await t.getByRole('button', { name: 'Start examination' }).click()
  await expect(t.getByRole('button', { name: 'Pause exam' })).toBeVisible()
  await openDestination(s, 'Examinations', 'My Examinations')
  await s.getByText(title, { exact: true }).click()
  await s.getByRole('button', { name: 'Confirm and begin attempt' }).click()
  await s.getByRole('button', { name: 'Tasks (1)' }).click()
  await s.getByRole('button', { name: '10 shares' }).click()
  await expect(s.getByText(/1 answered/)).toBeVisible()
  await s.getByRole('button', { name: 'Close', exact: true }).click()
  await s.getByRole('button', { name: 'Submit examination' }).click()
  await t.getByRole('button', { name: 'End examination', exact: true }).click()
  await expect(t.getByRole('button', { name: 'Publish results' })).toBeVisible()
  await t.close()
  await s.close()
})
