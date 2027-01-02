import { expect, test } from '@playwright/test'
import { expectNoHorizontalScroll, login } from './helpers.js'

test.skip(!!process.env.E2E_BASE_URL, 'These tests mock the API; against a real stack only full-stack.spec.js runs.')

const PHONES = [{ width: 360, height: 640 }, { width: 390, height: 844 }]
const TABLET = { width: 768, height: 1024 }
// Height left for the page on a small phone once the on-screen keyboard is open.
const KEYBOARD_OPEN_HEIGHT = 360

const profile = {
  id: 'caregiver-1',
  displayName: 'Ana',
  phoneNumber: '+351910000001',
  coarseLocation: 'Boavista',
  recipients: [],
  emergencyContacts: [{
    id: 'contact-1',
    displayName: 'Maria da Conceição Albuquerque e Vasconcelos',
    phoneNumber: '+351910000002',
    relationship: 'Irmã',
    email: null
  }]
}

const FORMS = [
  { name: 'login', hash: '#/login', submit: 'Entrar', fields: 2 },
  { name: 'care profile', hash: '#/rede', submit: 'Atualizar perfil', fields: 3 },
  { name: 'care recipient', hash: '#/rede', submit: 'Adicionar pessoa', fields: 1 },
  { name: 'emergency contact', hash: '#/rede', submit: 'Adicionar contacto', fields: 4 },
  { name: 'support request', hash: '#/rede', submit: 'Enviar pedido de apoio', fields: 3 },
  { name: 'assisted setup', hash: '#/configuracao-acompanhada', submit: 'Guardar perfil e continuar', fields: 3 },
  { name: 'shared profile', hash: '#/rede', submit: 'Guardar perfil', fields: 3, shared: true },
  { name: 'shared profile contact', hash: '#/rede', submit: 'Guardar contacto', fields: 4, shared: true }
]

async function openForm(page, { name, hash, submit, fields, shared }) {
  await page.route('**/api/v1/**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/api/v1/auth/login') {
      return route.fulfill({ json: { token: 'token', role: 'CAREGIVER', permissions: [] } })
    }
    if (pathname === '/api/v1/caregivers/shared-with-me') {
      return route.fulfill({ json: shared ? [{ id: 'shared-1', displayName: 'Rita' }] : [] })
    }
    if (pathname === '/api/v1/caregivers/shared-1') {
      return route.fulfill({ json: { ...profile, id: 'shared-1', displayName: 'Rita' } })
    }
    return route.fulfill({ json: pathname === '/api/v1/caregivers/me' ? profile : [] })
  })
  if (name === 'login') {
    await page.goto(`/${hash}`)
  } else {
    await login(page)
    await page.evaluate((next) => { window.location.hash = next }, hash)
  }
  if (shared) {
    await page.getByRole('button', { name: /Rita/ }).click()
    // Editing also shows the cancel button, the widest case for the pinned bar.
    await page.getByRole('button', { name: `Editar ${profile.emergencyContacts[0].displayName}` }).click()
  }
  const form = page.locator('form:visible').filter({ has: page.getByRole('button', { name: submit, exact: true }) })
  await expect(form).toHaveCount(1)
  const inputs = form.locator('input:not([type=checkbox]), select')
  await expect(inputs).toHaveCount(fields)
  return { form, inputs, button: form.getByRole('button', { name: submit, exact: true }) }
}

// On a phone, each field spans the form, one per row, with its label above it.
async function expectStackedFields(form, inputs) {
  const formBox = await form.boundingBox()
  let previousBottom = -Infinity
  for (const input of await inputs.all()) {
    const box = await input.boundingBox()
    expect(Math.abs(box.x - formBox.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(box.width - formBox.width)).toBeLessThanOrEqual(1)
    expect(box.y).toBeGreaterThanOrEqual(previousBottom)
    previousBottom = box.y + box.height

    const label = await input.evaluate((element) => {
      const { bottom } = element.labels[0].querySelector('span').getBoundingClientRect()
      return { bottom, fieldTop: element.getBoundingClientRect().top }
    })
    expect(label.bottom).toBeLessThanOrEqual(label.fieldTop)
  }
}

async function expectSubmitReachableFromEveryField(inputs, button, visibleHeight) {
  for (const input of await inputs.all()) {
    if (await input.isDisabled()) continue
    await input.focus()
    const field = await input.boundingBox()
    const submit = await button.boundingBox()
    expect(submit.y).toBeGreaterThanOrEqual(0)
    expect(submit.y + submit.height).toBeLessThanOrEqual(visibleHeight)
    expect(field.y).toBeGreaterThanOrEqual(0)
    expect(field.y + field.height).toBeLessThanOrEqual(submit.y)
  }
}

for (const formInfo of FORMS) {
  test.describe(`${formInfo.name} form`, () => {
    for (const viewport of [...PHONES, { width: 767, height: 1024 }]) {
      test(`stacks full-width fields with labels above at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize(viewport)
        const { form, inputs } = await openForm(page, formInfo)
        await expectStackedFields(form, inputs)
        await expectNoHorizontalScroll(page)
      })
    }

    for (const viewport of PHONES) {
      test(`keeps the submit button above the keyboard at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize(viewport)
        const { inputs, button } = await openForm(page, formInfo)
        // Android: the keyboard shrinks the page (interactive-widget=resizes-content).
        await page.setViewportSize({ ...viewport, height: KEYBOARD_OPEN_HEIGHT })
        await expectSubmitReachableFromEveryField(inputs, button, KEYBOARD_OPEN_HEIGHT)
      })
    }

    test('fits at 768px without a pinned submit button', async ({ page }) => {
      await page.setViewportSize(TABLET)
      const { button } = await openForm(page, formInfo)
      await expectNoHorizontalScroll(page)
      expect(await button.evaluate((element) => getComputedStyle(element.parentElement).position)).not.toBe('sticky')
    })
  })
}

test('keeps the submit button above a keyboard that only covers the page (iOS)', async ({ page }) => {
  // iOS keeps the page height and shrinks only the visual viewport. Chromium cannot do that, so it is simulated.
  await page.addInitScript(() => {
    const viewport = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { value: viewport })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  const { inputs, button } = await openForm(page, FORMS.find(({ name }) => name === 'support request'))
  await page.evaluate(() => {
    window.visualViewport.height = 500
    window.visualViewport.dispatchEvent(new Event('resize'))
  })
  await inputs.first().evaluate((element) => window.scrollBy(0, element.getBoundingClientRect().top - 100))
  const submit = await button.boundingBox()
  expect(submit.y).toBeGreaterThan(0)
  expect(submit.y + submit.height).toBeLessThanOrEqual(500)
})

test.describe('quick-access dashboard', () => {
  for (const [width, columns] of [[320, 1], [360, 2], [390, 2], [767, 2], [768, 3]]) {
    test(`shows the search shortcuts in ${columns} column(s) at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await openForm(page, FORMS[1])
      await page.evaluate(() => { window.location.hash = '#/inicio' })
      const buttons = page.getByRole('region', { name: 'Do que precisa agora?' }).getByRole('button')
      await expect(buttons.first()).toBeVisible()
      const boxes = await Promise.all((await buttons.all()).map((button) => button.boundingBox()))
      expect(new Set(boxes.map(({ x }) => Math.round(x))).size).toBe(columns)
      await expectNoHorizontalScroll(page)
    })
  }

  test('fits at 360px with large text', async ({ page }) => {
    await page.setViewportSize(PHONES[0])
    await openForm(page, FORMS[1])
    await page.evaluate(() => { document.documentElement.classList.add('large-text') })
    await expectNoHorizontalScroll(page)
    await page.evaluate(() => { window.location.hash = '#/inicio' })
    await expect(page.getByRole('heading', { name: 'Do que precisa agora?' })).toBeVisible()
    await expectNoHorizontalScroll(page)
  })
})
