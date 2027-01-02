import { expect, test } from '@playwright/test'
import { expectNoHorizontalScroll, login } from './helpers.js'

// Writes to the database of the stack it runs against, so use a disposable one.
test.skip(!process.env.E2E_BASE_URL, 'Set E2E_BASE_URL to a running, disposable stack.')

// One after another: they share the demo caregiver account.
test.describe.configure({ mode: 'default' })

for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 768, height: 1024 }]) {
  test(`a caregiver sets up the network and asks for support at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await login(page)
    await page.getByRole('link', { name: 'Gerir contactos e pedir apoio' }).click()

    const contactName = `Contacto ${viewport.width}-${Date.now()}`
    const profileForm = page.locator('form').filter({ has: page.getByRole('button', { name: /^(Criar|Atualizar) perfil$/ }) })
    await profileForm.getByLabel('Nome de apresentação').fill('Ana')
    await profileForm.getByLabel('Telefone de contacto').fill('+351910000001')
    await profileForm.getByLabel('Zona aproximada').fill('Boavista')
    await profileForm.getByRole('button').tap()

    const contactForm = page.locator('form').filter({ has: page.getByRole('button', { name: 'Adicionar contacto', exact: true }) })
    await contactForm.getByLabel('Nome', { exact: true }).fill(contactName)
    await contactForm.getByLabel('Telefone').fill('+351910000002')
    await contactForm.getByRole('button').tap()
    await expect(page.getByRole('link', { name: `Ligar para ${contactName}` }).last()).toBeVisible()

    const requestForm = page.getByRole('form', { name: 'Pedir apoio' })
    await requestForm.getByLabel('O que é necessário?').selectOption({ index: 1 })
    // The form preselects the first contact, which may be from an earlier run.
    for (const checkbox of await requestForm.getByRole('checkbox').all()) await checkbox.uncheck()
    await requestForm.getByRole('checkbox', { name: contactName }).check()
    await requestForm.getByLabel('Zona aproximada').fill(`Zona ${contactName}`)
    await requestForm.getByLabel('Quando é necessária a ajuda?').fill('2099-01-01T10:00')
    await requestForm.getByRole('button', { name: 'Enviar pedido de apoio' }).tap()
    await expect(requestForm.getByRole('status')).toContainText('Pedido registado.')
    await expectNoHorizontalScroll(page)

    await page.goto('/#/inicio')
    await page.getByRole('button', { name: 'Atualizar estado' }).first().click()
    await expect(page.getByRole('region', { name: 'Os meus pedidos de apoio' })).toContainText(`Zona ${contactName}`)
    await expectNoHorizontalScroll(page)
  })
}
