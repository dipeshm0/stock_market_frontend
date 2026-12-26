import { expect, type Page } from '@playwright/test'

export async function openSettings(page: Page) {
  await page.getByTitle('Workspace settings').click()
  const drawer = page.getByRole('dialog', { name: 'Settings', exact: true })
  await expect(drawer).toBeVisible()
  return drawer
}

export async function openDestination(page: Page, group: string, name: string) {
  const drawer = await openSettings(page)
  const parent = drawer.getByRole('button', { name: group, exact: true })
  await expect(parent).toBeVisible()
  if ((await parent.getAttribute('aria-expanded')) === 'false') await parent.click()
  await drawer.getByRole('button', { name, exact: true }).click()
  const content = page.getByRole('dialog', { name, exact: true })
  await expect(content).toBeVisible()
  await expect(drawer).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(1)
  return content
}
