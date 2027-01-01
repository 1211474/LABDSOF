import { expect } from '@playwright/test'

export async function login(page) {
  await page.goto('/#/login')
  await page.getByLabel('Email', { exact: true }).fill('ana@example.com')
  await page.getByLabel('Palavra-passe').fill('password')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Do que precisa agora?' })).toBeVisible()
}

export async function expectNoHorizontalScroll(page) {
  const overflow = await page.evaluate(() => (
    document.documentElement.scrollWidth - document.documentElement.clientWidth
  ))
  expect(overflow).toBeLessThanOrEqual(0)
}
