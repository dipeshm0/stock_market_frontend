import { test, expect } from '@playwright/test'

test('a student can refresh a deep link and sign out across origins', async ({ page, request }) => {
  const origin = new URL(process.env.E2E_FRONTEND_URL || 'http://127.0.0.1:5187').origin
  await page.goto('/dashboard')
  await page.getByPlaceholder('you@institute.edu').fill('student@tickroom.test')
  await page.getByPlaceholder('Enter password').fill(process.env.TICKROOM_E2E_KEY!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.locator('.workspace')).toBeVisible()
  await page.goto('/dashboard')
  await page.reload()
  await expect(page.locator('.workspace')).toBeVisible()
  await expect(page.locator('.summary .status')).toHaveText(/Ready|Live|paused|ended/)
  const session = (await page.context().cookies()).find((cookie) => cookie.name === 'sid')
  expect(session?.httpOnly).toBe(true)
  await page.locator('button.profile').click()
  const logout = page.waitForResponse('**/api/logout')
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  const response = await logout
  expect(response.status()).toBe(200)
  expect((await page.context().cookies()).some((cookie) => cookie.name === 'sid')).toBe(false)
  const oldSession = await request.get(new URL('/api/me', response.url()).href, {
    headers: { Origin: origin, Cookie: 'sid=' + session!.value },
  })
  expect(oldSession.status()).toBe(401)
  // The original client also needs a refresh to redisplay the sign-in form after logout.
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
})
