import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from './App.jsx'

const services = [
  {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    organisationId: '11111111-1111-1111-1111-111111111111',
    name: 'Farmácia da Boavista',
    source: 'Diretório oficial da plataforma',
    type: 'PHARMACY',
    coarseLocation: 'Boavista',
    operatingHours: '08:00 - 22:00',
    currentStatus: 'OPEN',
    contactPhone: '+351220000001',
    verified: true,
    lastUpdated: '2026-10-12T15:30:00Z'
  }
]

async function openLoginPage() {
  fireEvent.click(screen.getByRole('link', { name: 'Iniciar sessão' }))
  await screen.findByRole('heading', { name: 'Aceder à conta' })
  expect(window.location.hash).toBe('#/login')
}

async function openNetworkPage() {
  fireEvent.click(await screen.findByRole('link', { name: 'A minha rede' }))
  await screen.findByRole('heading', { name: 'Perfil do cuidador' })
}

async function openDashboard({ profile, profileResponse, searchServices = () => services, supportRequestsResponse = { ok: true, json: async () => [] } }) {
  global.fetch = vi.fn((url) => {
    if (url === '/api/v1/auth/login') {
      return Promise.resolve({
        ok: true,
        json: async () => ({ token: 'caregiver-token', role: 'CAREGIVER', permissions: [] })
      })
    }
    if (url === '/api/v1/caregivers/me') {
      return Promise.resolve(profileResponse?.() ?? { ok: true, json: async () => profile })
    }
    if (url === '/api/v1/support-requests') {
      return Promise.resolve(supportRequestsResponse instanceof Function
        ? supportRequestsResponse()
        : supportRequestsResponse)
    }
    const result = searchServices(url)
    return Promise.resolve(result instanceof Promise ? result : { ok: true, json: async () => result })
  })
  render(<App />)
  await openLoginPage()
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } })
  fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
  await screen.findByRole('heading', { name: 'Do que precisa agora?' })
}

const dashboardProfile = {
  id: 'caregiver-1',
  displayName: 'Ana',
  phoneNumber: '+351910000001',
  coarseLocation: 'Boavista',
  recipients: [],
  emergencyContacts: [{
    id: 'contact-1',
    displayName: 'João',
    phoneNumber: '+351910000002',
    relationship: 'Irmão'
  }]
}

function makeSupportRequest(id, status, notificationStatus = 'SENT') {
  return {
    id,
    taskCategory: 'PHARMACY_PICKUP',
    coarseLocation: 'Boavista',
    neededAt: '2026-12-30T10:00:00Z',
    status,
    notification: { status: notificationStatus, attempts: notificationStatus === 'SENT' ? 1 : 0 }
  }
}

function setupCaregiverRequestsFetch(initialRequests, onCancel) {
  let requests = initialRequests
  const patchCalls = []
  global.fetch = vi.fn((url, options = {}) => {
    if (url === '/api/v1/auth/login') {
      return Promise.resolve({
        ok: true,
        json: async () => ({ token: 'caregiver-token', role: 'CAREGIVER', permissions: [] })
      })
    }
    if (url === '/api/v1/caregivers/me') {
      return Promise.resolve({ ok: true, json: async () => dashboardProfile })
    }
    if (url === '/api/v1/support-requests' && (!options.method || options.method === 'GET')) {
      return Promise.resolve({ ok: true, json: async () => requests })
    }
    if (options.method === 'PATCH' && url.endsWith('/cancel')) {
      patchCalls.push([url, options.headers.Authorization])
      const result = onCancel(url, requests)
      if (result.nextRequests) requests = result.nextRequests
      return Promise.resolve(result.response)
    }
    return Promise.resolve({ ok: true, json: async () => services })
  })
  return { patchCalls }
}

async function loginAsCaregiverToDashboard() {
  render(<App />)
  await openLoginPage()
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } })
  fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
  await screen.findByRole('heading', { name: 'Do que precisa agora?' })
}

async function openAssistantPage() {
  fireEvent.click(screen.getByRole('link', { name: 'Assistente' }))
  await screen.findByRole('heading', { name: 'Assistente de navegação' })
}

describe('App', () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => services
    })
  })

  afterEach(() => {
    cleanup()
    window.localStorage.clear()
    window.history.replaceState({}, '', '/')
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('renders services returned by the Care Platform API', async () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: /carebnb/i, level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('Farmácia da Boavista')).toBeInTheDocument()
    expect(window.location.hash).toBe('#/servicos')
    expect(document.title).toBe('Encontrar serviços | CareBnB')
    expect(screen.getByRole('link', { name: /ligar para farmácia da boavista/i }))
      .toHaveAttribute('href', 'tel:+351220000001')
    expect(screen.getByText('Estado Oficial')).toBeInTheDocument()
    expect(screen.getByText('Diretório oficial da plataforma', { selector: 'dd' })).toBeInTheDocument()
    const result = screen.getByRole('heading', { name: 'Farmácia da Boavista' }).closest('article')
    expect(within(result).getByText(/disponibilidade em tempo real não é garantida.*confirme.*telefone/i))
      .toBeInTheDocument()
  })

  it('lets a platform admin verify an organisation and updates its service badge', async () => {
    const unverifiedServices = services.map((service) => ({ ...service, verified: false }))
    const updatedOrganisation = {
      id: services[0].organisationId,
      name: services[0].source,
      verified: true,
      verifiedAt: '2026-11-26T10:00:00Z'
    }
    const adminOrganisation = {
      id: services[0].organisationId,
      name: services[0].source,
      verified: false,
      officialEmail: null,
      officialPhone: null,
      website: null,
      coarseLocation: null
    }
    global.fetch = vi.fn((url, options = {}) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            token: 'admin-token',
            role: 'PLATFORM_ADMIN',
            permissions: ['VERIFY_ORGANISATIONS']
          })
        })
      }
      if (url === `/api/v1/admin/organisations/${services[0].organisationId}/verification`) {
        return Promise.resolve({ ok: true, json: async () => updatedOrganisation })
      }
      if (url === '/api/v1/admin/organisations') {
        return Promise.resolve({ ok: true, json: async () => [adminOrganisation] })
      }
      return Promise.resolve({ ok: true, json: async () => unverifiedServices })
    })

    render(<App />)
    await screen.findByText('Fonte não verificada')
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('heading', { name: 'Verificação de organizações' }))
      .toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Verificar organização' }))

    expect(await screen.findByRole('status')).toHaveTextContent('foi verificada')
    expect(screen.getAllByText('Estado Oficial')).toHaveLength(1)
    expect(global.fetch).toHaveBeenCalledWith(
      `/api/v1/admin/organisations/${services[0].organisationId}/verification`,
      expect.objectContaining({
        method: 'PUT',
        headers: expect.objectContaining({ Authorization: 'Bearer admin-token' }),
        body: JSON.stringify({ verified: true })
      })
    )
  })

  it('lets a platform admin assign a provider to an organisation', async () => {
    const organisation = {
      id: services[0].organisationId,
      name: 'Farmácia da Boavista',
      verified: true,
      officialEmail: null,
      officialPhone: null,
      website: null,
      coarseLocation: null
    }
    const provider = {
      id: 'provider-1',
      email: 'sofia@example.com',
      organisationId: null,
      organisationName: null,
      organisationVerified: false
    }
    const assignedProvider = {
      ...provider,
      organisationId: organisation.id,
      organisationName: organisation.name,
      organisationVerified: true
    }
    global.fetch = vi.fn((url, options = {}) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            token: 'admin-token',
            role: 'PLATFORM_ADMIN',
            permissions: ['VERIFY_ORGANISATIONS']
          })
        })
      }
      if (url === '/api/v1/admin/organisations') {
        return Promise.resolve({ ok: true, json: async () => [organisation] })
      }
      if (url === '/api/v1/admin/providers') {
        return Promise.resolve({ ok: true, json: async () => [provider] })
      }
      if (url === '/api/v1/admin/providers/provider-1/organisation') {
        expect(options.body).toBe(JSON.stringify({ organisationId: organisation.id }))
        return Promise.resolve({ ok: true, json: async () => assignedProvider })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('sofia@example.com')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Organização'), { target: { value: organisation.id } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar associação' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'sofia@example.com foi associado a Farmácia da Boavista'
    )
    expect(screen.getByText(/Organização atual: Farmácia da Boavista/)).toBeInTheDocument()
  })

  it('lets a platform admin edit public organisation details', async () => {
    const emptyDetailsServices = services.map((service) => ({
      ...service,
      organisationEmail: null,
      organisationPhone: null,
      organisationWebsite: null,
      organisationCoarseLocation: null
    }))
    const updatedOrganisation = {
      id: services[0].organisationId,
      name: services[0].source,
      verified: true,
      verifiedAt: null,
      officialEmail: 'contact@example.org',
      officialPhone: '+351 220 000 000',
      website: 'https://example.org',
      coarseLocation: 'Boavista'
    }
    const adminOrganisation = {
      ...updatedOrganisation,
      officialEmail: 'old-contact@example.org'
    }
    global.fetch = vi.fn((url) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            token: 'admin-token',
            role: 'PLATFORM_ADMIN',
            permissions: ['VERIFY_ORGANISATIONS']
          })
        })
      }
      if (url === `/api/v1/admin/organisations/${services[0].organisationId}`) {
        return Promise.resolve({ ok: true, json: async () => updatedOrganisation })
      }
      if (url === '/api/v1/admin/organisations') {
        return Promise.resolve({ ok: true, json: async () => [adminOrganisation] })
      }
      return Promise.resolve({ ok: true, json: async () => emptyDetailsServices })
    })

    render(<App />)
    await screen.findByText('Farmácia da Boavista')
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    await screen.findByRole('heading', { name: 'Verificação de organizações' })
    expect(await screen.findByDisplayValue('old-contact@example.org')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Email oficial'), { target: { value: updatedOrganisation.officialEmail } })
    fireEvent.change(screen.getByLabelText('Telefone oficial'), { target: { value: updatedOrganisation.officialPhone } })
    fireEvent.change(screen.getByLabelText('Website (HTTP ou HTTPS)'), {
      target: { value: updatedOrganisation.website }
    })
    fireEvent.change(screen.getByLabelText('Zona aproximada'), {
      target: { value: updatedOrganisation.coarseLocation }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar dados públicos' }))

    expect(await screen.findByRole('status')).toHaveTextContent('dados públicos')
    fireEvent.click(screen.getByRole('link', { name: 'Encontrar serviços' }))
    await screen.findByRole('heading', { name: 'Pesquisar serviços de apoio' })
    expect(screen.getByRole('link', { name: updatedOrganisation.officialEmail }))
      .toHaveAttribute('href', `mailto:${updatedOrganisation.officialEmail}`)
    expect(screen.getByRole('link', { name: updatedOrganisation.officialPhone }))
      .toHaveAttribute('href', `tel:${updatedOrganisation.officialPhone}`)
    expect(screen.getByRole('link', { name: 'Visitar site da organização' }))
      .toHaveAttribute('href', updatedOrganisation.website)
    expect(screen.getAllByText('Boavista')).not.toHaveLength(0)
    expect(global.fetch).toHaveBeenCalledWith(
      `/api/v1/admin/organisations/${services[0].organisationId}`,
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({ Authorization: 'Bearer admin-token' }),
        body: JSON.stringify({
          officialEmail: updatedOrganisation.officialEmail,
          officialPhone: updatedOrganisation.officialPhone,
          website: updatedOrganisation.website,
          coarseLocation: updatedOrganisation.coarseLocation
        })
      })
    )
  })

  it('hides organisation details immediately when verification is revoked', async () => {
    const verifiedService = {
      ...services[0],
      officialNotice: 'Obras no balcão',
      organisationEmail: 'contact@example.org',
      organisationPhone: '+351 220 000 000',
      organisationWebsite: 'https://example.org',
      organisationCoarseLocation: 'Boavista'
    }
    const adminOrganisation = {
      id: verifiedService.organisationId,
      name: verifiedService.source,
      verified: true,
      officialEmail: verifiedService.organisationEmail,
      officialPhone: verifiedService.organisationPhone,
      website: verifiedService.organisationWebsite,
      coarseLocation: verifiedService.organisationCoarseLocation
    }
    const unverifiedOrganisation = { ...adminOrganisation, verified: false }
    global.fetch = vi.fn((url) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            token: 'admin-token',
            role: 'PLATFORM_ADMIN',
            permissions: ['VERIFY_ORGANISATIONS']
          })
        })
      }
      if (url === '/api/v1/admin/organisations') {
        return Promise.resolve({ ok: true, json: async () => [adminOrganisation] })
      }
      if (url === `/api/v1/admin/organisations/${verifiedService.organisationId}/verification`) {
        return Promise.resolve({ ok: true, json: async () => unverifiedOrganisation })
      }
      return Promise.resolve({ ok: true, json: async () => [verifiedService] })
    })

    render(<App />)
    expect(await screen.findByTestId('organisation-public-details')).toHaveTextContent('contact@example.org')
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Revogar verificação' }))

    expect(await screen.findByText('Fonte não verificada')).toBeInTheDocument()
    expect(screen.queryByTestId('organisation-public-details')).not.toBeInTheDocument()
    expect(screen.queryByText('Obras no balcão')).not.toBeInTheDocument()
  })

  describe('service audit history', () => {
    const otherService = { ...services[0], id: 'service-2', name: 'Centro de Dia' }
    const entry = {
      id: 'entry-1',
      actorId: '00000000-0000-0000-0000-000012345678',
      actorRole: 'PROVIDER',
      actorOrganisation: 'Farmácia da Boavista',
      action: 'UPDATE',
      field: 'STATUS',
      oldValue: 'OPEN',
      newValue: 'CLOSED',
      createdAt: '2026-12-20T10:30:00Z'
    }
    const ok = (body) => ({ ok: true, json: async () => body })

    async function openAuditAs(audit) {
      global.fetch = vi.fn((url) => {
        if (url === '/api/v1/auth/login') {
          return Promise.resolve(ok({ token: 'admin-token', role: 'PLATFORM_ADMIN', permissions: [] }))
        }
        if (url.endsWith('/audit')) return Promise.resolve(audit(url))
        if (url.startsWith('/api/v1/admin/')) return Promise.resolve(ok([]))
        return Promise.resolve(ok([services[0], otherService]))
      })
      render(<App />)
      await openLoginPage()
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } })
      fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
      fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
      const section = within(await screen.findByRole('region', { name: 'Histórico de alterações' }))
      await section.findByRole('option', { name: /Centro de Dia/ })
      return section
    }

    function select(section, id) {
      fireEvent.change(section.getByLabelText('Serviço a consultar'), { target: { value: id } })
    }

    it('shows actor, action and timestamp of each change', async () => {
      const section = await openAuditAs(() => ok([
        entry,
        { ...entry, id: 'entry-2', action: 'REMOVE', field: 'OFFICIAL_NOTICE', oldValue: null, newValue: null },
        { ...entry, id: 'entry-3', field: 'ACCESSIBILITY_TAGS', oldValue: null, newValue: 'wheelchair_accessible' },
        { ...entry, id: 'entry-4', action: 'CONFIRM', field: null, oldValue: null, newValue: null }
      ]))
      select(section, services[0].id)

      const items = await section.findAllByRole('listitem')
      expect(items).toHaveLength(4)
      expect(items[0]).toHaveTextContent('Atualizou: Estado')
      expect(items[0]).toHaveTextContent(/Antes: Aberto → Depois: Fechado/)
      expect(items[0]).toHaveTextContent('Prestador · Farmácia da Boavista · ref. 12345678')
      expect(items[0].querySelector('time')).toHaveAttribute('datetime', entry.createdAt)
      expect(items[0].querySelector('time')).toHaveTextContent('20/12/26')
      expect(items[1]).toHaveTextContent('Removeu: Aviso oficial')
      expect(items[1]).not.toHaveTextContent('Antes:')
      expect(items[2]).toHaveTextContent('Antes: Sem informação')
      expect(items[2]).not.toHaveTextContent('wheelchair_accessible')
      expect(items[3]).toHaveTextContent('Confirmou a informação sem alterações')
    })

    it('says when a service has no recorded changes', async () => {
      const section = await openAuditAs(() => ok([]))
      select(section, services[0].id)

      expect(await section.findByText('Ainda não há alterações registadas para este serviço.')).toBeInTheDocument()
    })

    it('reports a failure and recovers when refreshed', async () => {
      let fails = true
      const section = await openAuditAs(() => (fails ? { ok: false, status: 500, json: async () => ({}) } : ok([entry])))
      select(section, services[0].id)
      expect(await section.findByRole('alert')).toHaveTextContent('Não foi possível carregar o histórico')

      fails = false
      fireEvent.click(section.getByRole('button', { name: 'Atualizar histórico' }))
      expect(await section.findByText('Atualizou: Estado')).toBeInTheDocument()
      expect(section.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('ignores a slow response for a previously selected service', async () => {
      let finishFirst
      const section = await openAuditAs((url) => (url.includes(services[0].id)
        ? new Promise((resolve) => { finishFirst = () => resolve(ok([entry])) })
        : ok([{ ...entry, id: 'entry-2', field: 'OPERATING_HOURS', oldValue: '9h', newValue: '10h' }])))
      select(section, services[0].id)
      select(section, otherService.id)
      expect(await section.findByText('Atualizou: Horário')).toBeInTheDocument()

      await act(async () => finishFirst())
      expect(section.queryByText('Atualizou: Estado')).not.toBeInTheDocument()
      expect(section.getByText('Atualizou: Horário')).toBeInTheDocument()
    })
  })

  it('does not show verification controls to non-admin users', async () => {
    global.fetch = vi.fn((url) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            token: 'caregiver-token',
            role: 'CAREGIVER',
            permissions: ['SEARCH_SERVICES']
          })
        })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await screen.findByText('Farmácia da Boavista')
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'caregiver@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Cuidador informal')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Verificação de organizações' }))
      .not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Histórico de alterações' }))
      .not.toBeInTheDocument()
  })

  it('lets an authenticated caregiver create a minimal support request for their emergency contact', async () => {
    const neededAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const futureLocalDateTime = new Date(
      neededAt.getTime() - neededAt.getTimezoneOffset() * 60_000
    ).toISOString().slice(0, 16)
    const caregiverProfile = {
      id: 'caregiver-1',
      displayName: 'Ana',
      phoneNumber: '+351910000001',
      coarseLocation: 'Boavista',
      recipients: [],
      emergencyContacts: [{
        id: 'contact-1',
        displayName: 'João',
        phoneNumber: '+351910000002',
        relationship: 'Irmão'
      }]
    }
    const supportResponse = {
      id: 'request-1',
      status: 'CREATED',
      notification: { status: 'PENDING', attempts: 0 }
    }
    let submittedRequest
    global.fetch = vi.fn((url, options = {}) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'caregiver-token', role: 'CAREGIVER', permissions: [] })
        })
      }
      if (url === '/api/v1/caregivers/me') {
        expect(options.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer caregiver-token' })
        return Promise.resolve({ ok: true, json: async () => caregiverProfile })
      }
      if (url === '/api/v1/support-requests/request-1') {
        return Promise.resolve({ ok: true, json: async () => ({ ...supportResponse }) })
      }
      if (url === '/api/v1/support-requests') {
        submittedRequest = JSON.parse(options.body)
        return Promise.resolve({ ok: true, json: async () => supportResponse })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    await openNetworkPage()
    const requestForm = await screen.findByRole('form', { name: 'Pedir apoio' })
    fireEvent.change(within(requestForm).getByLabelText('O que é necessário?'), {
      target: { value: 'MEAL_PREPARATION' }
    })
    expect(within(requestForm).getByRole('checkbox', { name: /João/ })).toBeChecked()
    fireEvent.change(within(requestForm).getByPlaceholderText('Ex.: Boavista'), {
      target: { value: 'Campanhã' }
    })
    fireEvent.change(within(requestForm).getByLabelText('Quando é necessária a ajuda?'), {
      target: { value: futureLocalDateTime }
    })
    fireEvent.click(within(requestForm).getByRole('button', { name: 'Enviar pedido de apoio' }))

    expect(await screen.findByText(/Pedido registado\. Estado: Pedido criado\./)).toBeInTheDocument()
    expect(screen.getByText('Notificação pendente')).toBeInTheDocument()

    supportResponse.status = 'ACCEPTED'
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar estado' }))
    expect(await screen.findByText(/Estado: Pedido aceite\./)).toBeInTheDocument()
    expect(submittedRequest).toEqual({
      recipientContactId: 'contact-1',
      taskCategory: 'MEAL_PREPARATION',
      coarseLocation: 'Campanhã',
      neededAt: new Date(futureLocalDateTime).toISOString()
    })
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/support-requests',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer caregiver-token'
        }
      })
    )
  })

  it('sends a request batch to selected contacts and refreshes each response', async () => {
    const neededAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const futureLocalDateTime = new Date(
      neededAt.getTime() - neededAt.getTimezoneOffset() * 60_000
    ).toISOString().slice(0, 16)
    const caregiverProfile = {
      ...dashboardProfile,
      emergencyContacts: [
        dashboardProfile.emergencyContacts[0],
        {
          id: 'contact-2',
          displayName: 'Marta',
          phoneNumber: '+351910000003',
          relationship: 'Amiga'
        }
      ]
    }
    const initialRequests = [
      { id: 'request-1', recipientContactId: 'contact-1', batchId: 'batch-1', status: 'CREATED', notification: { status: 'PENDING' } },
      { id: 'request-2', recipientContactId: 'contact-2', batchId: 'batch-1', status: 'CREATED', notification: { status: 'PENDING' } }
    ]
    const statuses = ['ACCEPTED', 'CANCELLED']
    let submitted
    global.fetch = vi.fn((url, options = {}) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'caregiver-token', role: 'CAREGIVER', permissions: [] })
        })
      }
      if (url === '/api/v1/caregivers/me') {
        return Promise.resolve({ ok: true, json: async () => caregiverProfile })
      }
      if (url === '/api/v1/support-requests/batch' && options.method === 'POST') {
        submitted = JSON.parse(options.body)
        return Promise.resolve({ ok: true, json: async () => ({ requests: initialRequests }) })
      }
      if (url === '/api/v1/support-requests' && !options.method) {
        return Promise.resolve({ ok: true, json: async () => [] })
      }
      if (url.startsWith('/api/v1/support-requests/request-')) {
        const index = url.endsWith('request-1') ? 0 : 1
        return Promise.resolve({
          ok: true,
          json: async () => ({
            ...initialRequests[index],
            status: statuses[index],
            notification: { status: statuses[index] === 'CANCELLED' ? 'CANCELLED' : 'SENT' }
          })
        })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    await loginAsCaregiverToDashboard()
    await openNetworkPage()
    const form = await screen.findByRole('form', { name: 'Pedir apoio' })
    fireEvent.click(within(form).getByRole('checkbox', { name: /Marta/ }))
    fireEvent.change(within(form).getByLabelText('O que é necessário?'), {
      target: { value: 'MEAL_PREPARATION' }
    })
    fireEvent.change(within(form).getByPlaceholderText('Ex.: Boavista'), {
      target: { value: 'Campanhã' }
    })
    fireEvent.change(within(form).getByLabelText('Quando é necessária a ajuda?'), {
      target: { value: futureLocalDateTime }
    })
    fireEvent.click(within(form).getByRole('button', { name: 'Enviar pedido aos contactos escolhidos' }))

    expect(await screen.findByText('Pedidos enviados a 2 contactos.')).toBeInTheDocument()
    expect(submitted).toEqual({
      recipientContactIds: ['contact-1', 'contact-2'],
      taskCategory: 'MEAL_PREPARATION',
      coarseLocation: 'Campanhã',
      neededAt: new Date(futureLocalDateTime).toISOString()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar estado dos pedidos' }))
    const martaResult = (await screen.findByText('Marta:')).closest('li')
    const joaoResult = screen.getByText('João:').closest('li')
    expect(martaResult).toHaveTextContent('Cancelado')
    expect(joaoResult).toHaveTextContent('Aceite')
  })

  it('switches between service and caregiver views and supports larger text', async () => {
    global.fetch = vi.fn((url) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'caregiver-token', role: 'CAREGIVER', permissions: [] })
        })
      }
      if (url === '/api/v1/caregivers/me') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: 'caregiver-1',
            displayName: 'Ana',
            phoneNumber: '+351910000001',
            coarseLocation: 'Boavista',
            recipients: [],
            emergencyContacts: []
          })
        })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('link', { name: 'Acesso rápido' })).toHaveAttribute('aria-current', 'page')
    expect(window.location.hash).toBe('#/inicio')
    await openNetworkPage()
    expect(screen.getByRole('link', { name: 'A minha rede' })).toHaveAttribute('aria-current', 'page')

    fireEvent.click(screen.getByRole('link', { name: 'Assistente' }))
    expect(await screen.findByRole('heading', { name: 'Assistente de navegação' }))
      .toBeInTheDocument()
    expect(window.location.hash).toBe('#/assistente')
    expect(screen.queryByRole('heading', { name: 'Pesquisar serviços de apoio' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'Encontrar serviços' }))
    expect(await screen.findByRole('heading', { name: 'Pesquisar serviços de apoio' }))
      .toBeInTheDocument()
    expect(window.location.hash).toBe('#/servicos')
    expect(screen.queryByRole('heading', { name: 'Perfil do cuidador' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Aumentar texto' }))
    expect(document.documentElement).toHaveClass('large-text')
  })

  it('gives provider management its own URL, separate from the service directory', async () => {
    global.fetch = vi.fn((url) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'provider-token', role: 'PROVIDER', permissions: [] })
        })
      }
      if (url === '/api/v1/services/provider/me') {
        return Promise.resolve({ ok: true, json: async () => [] })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'provider@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Nenhum serviço está associado à sua organização.'))
      .toBeInTheDocument()
    expect(window.location.hash).toBe('#/prestador')
    expect(screen.queryByRole('heading', { name: 'Pesquisar serviços de apoio' }))
      .not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'Encontrar serviços' }))
    expect(await screen.findByRole('heading', { name: 'Pesquisar serviços de apoio' }))
      .toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Área de prestador' })).not.toBeInTheDocument()
  })

  it('requires an emergency contact before allowing a support request', async () => {
    global.fetch = vi.fn((url) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'caregiver-token', role: 'CAREGIVER', permissions: [] })
        })
      }
      if (url === '/api/v1/caregivers/me') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: 'caregiver-1',
            displayName: 'Ana',
            phoneNumber: '+351910000001',
            coarseLocation: 'Boavista',
            recipients: [],
            emergencyContacts: []
          })
        })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    await openNetworkPage()
    const requestForm = await screen.findByRole('form', { name: 'Pedir apoio' })
    expect(within(requestForm).getByText(/adicione primeiro um contacto de emergência/i)).toBeInTheDocument()
    expect(within(requestForm).getByRole('button', { name: 'Enviar pedido de apoio' })).toBeDisabled()
  })

  it('searches the saved zone in one click from the caregiver dashboard and focuses the results', async () => {
    await openDashboard({ profile: dashboardProfile })
    expect(await screen.findByRole('link', { name: 'Ligar para João' }))
      .toHaveAttribute('href', 'tel:+351910000002')

    fireEvent.click(screen.getByRole('button', { name: 'Farmácias' }))

    const heading = await screen.findByRole('heading', { name: 'Serviços encontrados' })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(global.fetch).toHaveBeenCalledWith('/api/v1/services?type=PHARMACY&coarseLocation=Boavista')
    expect(window.location.hash).toBe('#/servicos')
    expect(screen.getByRole('link', { name: 'Ligar para Farmácia da Boavista' })).toBeInTheDocument()
  })

  it('shows the latest status of the caregiver support requests on the dashboard', async () => {
    await openDashboard({
      profile: dashboardProfile,
      supportRequestsResponse: { ok: true, json: async () => [
        {
          id: 'request-1',
          taskCategory: 'PHARMACY_PICKUP',
          coarseLocation: 'Boavista',
          neededAt: '2026-12-22T10:00:00Z',
          status: 'ACCEPTED',
          notification: { status: 'SENT', attempts: 1 }
        }
      ] }
    })

    const section = screen.getByRole('region', { name: 'Os meus pedidos de apoio' })
    expect(within(section).getByText('Recolha na farmácia')).toBeInTheDocument()
    expect(within(section).getByText('Aceite')).toBeInTheDocument()
    expect(within(section).getByText('Notificação enviada')).toBeInTheDocument()
  })

  it('lets the caregiver send a declined request to a different contact with the same details', async () => {
    const profile = {
      ...dashboardProfile,
      emergencyContacts: [
        dashboardProfile.emergencyContacts[0],
        {
          id: 'contact-2',
          displayName: 'Marta',
          phoneNumber: '+351910000003',
          relationship: 'Amiga'
        }
      ]
    }
    const declined = {
      id: 'declined-request',
      recipientContactId: 'contact-1',
      taskCategory: 'TRANSPORT',
      coarseLocation: 'Boavista',
      neededAt: '2027-01-03T10:00:00Z',
      status: 'DECLINED',
      notification: { status: 'SENT', attempts: 1 }
    }
    const created = {
      ...declined,
      id: 'new-request',
      recipientContactId: 'contact-2',
      status: 'CREATED',
      notification: { status: 'PENDING', attempts: 0 }
    }
    let submitted
    global.fetch = vi.fn((url, options = {}) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'caregiver-token', role: 'CAREGIVER', permissions: [] })
        })
      }
      if (url === '/api/v1/caregivers/me') {
        return Promise.resolve({ ok: true, json: async () => profile })
      }
      if (url === '/api/v1/support-requests' && options.method === 'POST') {
        submitted = JSON.parse(options.body)
        return Promise.resolve({ ok: true, json: async () => created })
      }
      if (url === '/api/v1/support-requests') {
        return Promise.resolve({ ok: true, json: async () => [declined] })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    await loginAsCaregiverToDashboard()
    const section = screen.getByRole('region', { name: 'Os meus pedidos de apoio' })
    await within(section).findByText('Recusado')
    fireEvent.click(within(section).getByRole('button', { name: 'Pedir a outro contacto' }))

    const form = within(section).getByRole('form', { name: 'Escolher outro contacto para Transporte' })
    const contactSelect = within(form).getByRole('combobox', { name: 'Escolha outro contacto' })
    expect(within(form).queryByRole('option', { name: /João/ })).not.toBeInTheDocument()
    fireEvent.change(contactSelect, { target: { value: 'contact-2' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Enviar pedido' }))

    expect(await within(section).findByRole('status')).toHaveTextContent(
      'Novo pedido enviado ao contacto escolhido.'
    )
    expect(submitted).toEqual({
      recipientContactId: 'contact-2',
      taskCategory: 'TRANSPORT',
      coarseLocation: 'Boavista',
      neededAt: new Date('2027-01-03T10:00:00Z').toISOString()
    })
    expect(within(section).getByText('Recusado')).toBeInTheDocument()
    expect(within(section).getByText('Pedido criado')).toBeInTheDocument()
  })

  it('explains when there is no other contact to choose after a decline', async () => {
    await openDashboard({
      profile: { ...dashboardProfile, emergencyContacts: [dashboardProfile.emergencyContacts[0]] },
      supportRequestsResponse: { ok: true, json: async () => [{
        id: 'declined-request',
        recipientContactId: 'contact-1',
        taskCategory: 'TRANSPORT',
        coarseLocation: 'Boavista',
        neededAt: '2027-01-03T10:00:00Z',
        status: 'DECLINED'
      }] }
    })

    const section = screen.getByRole('region', { name: 'Os meus pedidos de apoio' })
    expect(await within(section).findByText(/não há outro contacto disponível/i)).toBeInTheDocument()
    expect(within(section).queryByRole('button', { name: 'Pedir a outro contacto' })).not.toBeInTheDocument()
  })

  it('refreshes support request statuses when the caregiver revisits the dashboard', async () => {
    let currentStatus = 'CREATED'
    await openDashboard({
      profile: dashboardProfile,
      supportRequestsResponse: () => ({
        ok: true,
        json: async () => [{
          id: 'request-1',
          taskCategory: 'TRANSPORT',
          coarseLocation: 'Boavista',
          status: currentStatus,
          notification: { status: 'SENT', attempts: 1 }
        }]
      })
    })

    expect(await screen.findByText('Pedido criado')).toBeInTheDocument()
    currentStatus = 'DECLINED'
    fireEvent.click(screen.getByRole('link', { name: 'Encontrar serviços' }))
    fireEvent.click(await screen.findByRole('link', { name: 'Acesso rápido' }))

    expect(await screen.findByText('Recusado')).toBeInTheDocument()
    expect(screen.queryByText('Pedido criado')).not.toBeInTheDocument()
  })

  it('cancels an open support request after confirmation and updates status and labels', async () => {
    const original = makeSupportRequest('request-1', 'NOTIFIED')
    const { patchCalls } = setupCaregiverRequestsFetch([original], () => ({
      response: {
        ok: true,
        json: async () => makeSupportRequest('request-1', 'CANCELLED', 'CANCELLED')
      }
    }))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

    await loginAsCaregiverToDashboard()
    const section = screen.getByRole('region', { name: 'Os meus pedidos de apoio' })
    expect(await within(section).findByText('Contacto notificado')).toBeInTheDocument()

    fireEvent.click(within(section).getByRole('button', { name: 'Cancelar pedido' }))

    expect(confirm).toHaveBeenCalledWith('Cancelar este pedido de apoio?')
    expect(patchCalls).toEqual([
      ['/api/v1/support-requests/request-1/cancel', 'Bearer caregiver-token']
    ])
    expect(await within(section).findByText('Cancelado')).toBeInTheDocument()
    expect(within(section).getByText('Notificação cancelada')).toBeInTheDocument()
    expect(within(section).queryByText('Contacto notificado')).not.toBeInTheDocument()
    expect(within(section).queryByRole('button', { name: 'Cancelar pedido' })).not.toBeInTheDocument()
    expect(within(section).getByRole('status')).toHaveTextContent(
      'Pedido cancelado. Quem foi contactado será notificado.'
    )
  })

  it('does not call the cancel endpoint when confirmation is dismissed', async () => {
    const original = makeSupportRequest('request-1', 'CREATED', 'PENDING')
    const { patchCalls } = setupCaregiverRequestsFetch([original], () => ({
      response: { ok: true, json: async () => makeSupportRequest('request-1', 'CANCELLED') }
    }))
    vi.spyOn(window, 'confirm').mockReturnValue(false)

    await loginAsCaregiverToDashboard()
    const section = screen.getByRole('region', { name: 'Os meus pedidos de apoio' })
    await within(section).findByText('Pedido criado')

    fireEvent.click(within(section).getByRole('button', { name: 'Cancelar pedido' }))

    expect(patchCalls).toHaveLength(0)
    expect(within(section).getByText('Pedido criado')).toBeInTheDocument()
  })

  it('only offers cancellation on OPEN or ACCEPTED requests and labels terminal states', async () => {
    const items = [
      makeSupportRequest('r-accepted', 'ACCEPTED'),
      makeSupportRequest('r-declined', 'DECLINED'),
      makeSupportRequest('r-cancelled', 'CANCELLED'),
      makeSupportRequest('r-expired', 'EXPIRED')
    ]
    setupCaregiverRequestsFetch(items, () => ({ response: { ok: false, status: 500, json: async () => ({}) } }))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

    await loginAsCaregiverToDashboard()
    const section = screen.getByRole('region', { name: 'Os meus pedidos de apoio' })
    await within(section).findByText('Aceite')

    expect(within(section).getByText('Recusado')).toBeInTheDocument()
    expect(within(section).getByText('Cancelado')).toBeInTheDocument()
    expect(within(section).getByText('Expirado')).toBeInTheDocument()
    expect(within(section).getAllByRole('button', { name: 'Cancelar pedido' })).toHaveLength(1)

    fireEvent.click(within(section).getByRole('button', { name: 'Cancelar pedido' }))
    expect(confirm).toHaveBeenCalledWith(
      'Cancelar este pedido já aceite? A pessoa voluntária será notificada do cancelamento.'
    )
  })

  it('reloads the list and shows a conflict alert when the request can no longer be cancelled', async () => {
    const original = makeSupportRequest('request-1', 'CREATED', 'PENDING')
    const { patchCalls } = setupCaregiverRequestsFetch([original], (_url, current) => ({
      response: { ok: false, status: 409, json: async () => ({}) },
      nextRequests: current.map((item) => ({ ...item, status: 'EXPIRED' }))
    }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    await loginAsCaregiverToDashboard()
    const section = screen.getByRole('region', { name: 'Os meus pedidos de apoio' })
    await within(section).findByText('Pedido criado')

    fireEvent.click(within(section).getByRole('button', { name: 'Cancelar pedido' }))

    expect(patchCalls).toHaveLength(1)
    expect(await within(section).findByRole('alert')).toHaveTextContent(
      'Este pedido já não pode ser cancelado porque o seu estado mudou. A lista foi atualizada.'
    )
    expect(await within(section).findByText('Expirado')).toBeInTheDocument()
    expect(within(section).queryByRole('button', { name: 'Cancelar pedido' })).not.toBeInTheDocument()
  })

  it.each([
    [401, 'A sua sessão não permite cancelar este pedido. Inicie sessão novamente como cuidador.'],
    [403, 'A sua sessão não permite cancelar este pedido. Inicie sessão novamente como cuidador.'],
    [404, 'Pedido de apoio não encontrado.'],
    [500, 'Não foi possível cancelar o pedido de apoio. Tente novamente.']
  ])('branches cancel error alert by HTTP status %i', async (httpStatus, expectedMessage) => {
    const original = makeSupportRequest('request-1', 'CREATED', 'PENDING')
    setupCaregiverRequestsFetch([original], () => ({
      response: { ok: false, status: httpStatus, json: async () => ({ detail: 'server text' }) }
    }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    await loginAsCaregiverToDashboard()
    const section = screen.getByRole('region', { name: 'Os meus pedidos de apoio' })
    await within(section).findByText('Pedido criado')

    fireEvent.click(within(section).getByRole('button', { name: 'Cancelar pedido' }))

    expect(await within(section).findByRole('alert')).toHaveTextContent(expectedMessage)
    expect(within(section).getByRole('button', { name: 'Cancelar pedido' })).toBeEnabled()
    expect(within(section).getByText('Pedido criado')).toBeInTheDocument()
  })

  it('removes a cancelled request from the support member inbox after a concurrent cancellation', async () => {
    let assigned = [{
      id: 'request-1',
      status: 'NOTIFIED',
      caregiverName: 'Ana',
      taskCategory: 'PHARMACY_PICKUP',
      coarseLocation: 'Boavista',
      neededAt: '2026-12-30T10:00:00Z',
      respondedAt: null
    }]
    global.fetch = vi.fn((url, options = {}) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'member-token', role: 'SUPPORT_MEMBER', permissions: [] })
        })
      }
      if (url === '/api/v1/support-requests/assigned') {
        return Promise.resolve({ ok: true, json: async () => assigned })
      }
      if (url === '/api/v1/support-requests/request-1/status' && options.method === 'PATCH') {
        assigned = []
        return Promise.resolve({ ok: false, status: 409, json: async () => ({}) })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    render(<App />)
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rui@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    const accept = await screen.findByRole('button', { name: 'Aceitar' })
    fireEvent.click(accept)

    expect(await screen.findByText('Não tem pedidos de apoio.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aceitar' })).not.toBeInTheDocument()
  })

  it('removes a contact after a warning and refreshes the request statuses', async () => {
    await openDashboard({ profile: dashboardProfile })
    await screen.findByRole('link', { name: 'Ligar para João' })
    const requestLoads = () => global.fetch.mock.calls
      .filter(([url, options]) => url === '/api/v1/support-requests' && !options?.method).length
    const before = requestLoads()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

    fireEvent.click(within(screen.getByText('João', { selector: 'p' }).closest('li'))
      .getByRole('button', { name: 'Remover', hidden: true }))

    await waitFor(() => expect(screen.queryByRole('link', { name: 'Ligar para João' })).not.toBeInTheDocument())
    expect(confirm.mock.calls[0][0]).toContain('ainda não lhe foram enviados são cancelados')
    await waitFor(() => expect(requestLoads()).toBe(before + 1))
    confirm.mockRestore()
  })

  it('offers all zones and emergency contacts when a shortcut finds nothing', async () => {
    await openDashboard({
      profile: dashboardProfile,
      searchServices: (url) => url.includes('coarseLocation') ? [] : services
    })
    await screen.findByRole('link', { name: 'Ligar para João' })
    fireEvent.click(screen.getByRole('button', { name: 'Farmácias' }))

    const allZones = await screen.findByRole('button', { name: 'Procurar em todas as zonas' })
    expect(screen.getByRole('link', { name: 'Ligar para João' })).toBeInTheDocument()
    fireEvent.click(allZones)

    expect(await screen.findByRole('heading', { name: 'Farmácia da Boavista' })).toBeInTheDocument()
    expect(global.fetch).toHaveBeenLastCalledWith('/api/v1/services?type=PHARMACY')
  })

  it('shows emergency contacts instead of old results when a shortcut search fails', async () => {
    await openDashboard({
      profile: dashboardProfile,
      searchServices: (url) => url.includes('type=') ? Promise.resolve({ ok: false }) : services
    })
    await screen.findByRole('link', { name: 'Ligar para João' })
    fireEvent.click(screen.getByRole('button', { name: 'Farmácias' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/não foi possível carregar os serviços/i)
    expect(screen.getByRole('link', { name: 'Ligar para João' })).toBeInTheDocument()
    expect(screen.queryByText('Farmácia da Boavista')).not.toBeInTheDocument()
  })

  it('ignores a slow earlier search that finishes after the shortcut search', async () => {
    let finishInitialSearch
    await openDashboard({
      profile: dashboardProfile,
      searchServices: (url) => url.includes('type=')
        ? services
        : new Promise((resolve) => { finishInitialSearch = resolve })
    })
    await screen.findByRole('link', { name: 'Ligar para João' })
    fireEvent.click(screen.getByRole('button', { name: 'Farmácias' }))
    await screen.findByRole('heading', { name: 'Farmácia da Boavista' })

    await act(async () => {
      finishInitialSearch({ ok: true, json: async () => [{ ...services[0], name: 'Resultado antigo' }] })
    })
    expect(screen.queryByText('Resultado antigo')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Farmácia da Boavista' })).toBeInTheDocument()
  })

  it('keeps shortcuts usable and guides a caregiver who has no profile yet', async () => {
    await openDashboard({
      profileResponse: () => ({ ok: false, status: 404, json: async () => ({ status: 404, error: 'Not Found' }) })
    })
    expect(await screen.findByText('Ainda não tem contactos de emergência guardados.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Gerir contactos e pedir apoio' })).toHaveAttribute('href', '#/rede')

    fireEvent.click(screen.getByRole('button', { name: 'Farmácias' }))
    await screen.findByRole('heading', { name: 'Serviços encontrados' })
    expect(global.fetch).toHaveBeenLastCalledWith('/api/v1/services?type=PHARMACY')
  })

  it('lets the caregiver retry when contacts fail to load', async () => {
    let attempts = 0
    await openDashboard({
      profileResponse: () => ++attempts === 1
        ? { ok: false, status: 500, json: async () => ({}) }
        : { ok: true, json: async () => dashboardProfile }
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByRole('link', { name: 'Ligar para João' })).toBeInTheDocument()
  })

  it('filters by every selected accessibility need and restores results when cleared', async () => {
    const accessible = { ...services[0], accessibilityTags: ['mobility_assistance', 'wheelchair_accessible'] }
    const other = { ...services[0], id: 'other', name: 'Farmácia sem indicação', accessibilityTags: [] }
    global.fetch = vi.fn((url) => Promise.resolve({
      ok: true,
      json: async () => url.includes('accessibilityTags') ? [accessible] : [accessible, other]
    }))
    render(<App />)
    await screen.findByText('Farmácia sem indicação')

    fireEvent.click(screen.getByRole('checkbox', { name: 'Acesso para cadeira de rodas' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Apoio à mobilidade' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pesquisar' }))

    const clear = await screen.findByRole('button', { name: 'Limpar filtros de acessibilidade' })
    expect(global.fetch).toHaveBeenLastCalledWith(
      '/api/v1/services?accessibilityTags=wheelchair_accessible&accessibilityTags=mobility_assistance'
    )
    expect(screen.queryByText('Farmácia sem indicação')).not.toBeInTheDocument()
    expect(screen.getByText('Apoio à mobilidade, Acesso para cadeira de rodas')).toBeInTheDocument()

    fireEvent.click(clear)
    expect(await screen.findByText('Farmácia sem indicação')).toBeInTheDocument()
    expect(global.fetch).toHaveBeenLastCalledWith('/api/v1/services')
    expect(screen.getByRole('checkbox', { name: 'Acesso para cadeira de rodas' })).not.toBeChecked()
  })

  it('filters by status, keeps other filters and still asks for confirmation', async () => {
    const closed = { ...services[0], name: 'Farmácia Fechada', currentStatus: 'TEMPORARILY_CLOSED' }
    const unknown = { ...services[0], id: 'unknown', name: 'Farmácia Lemos', currentStatus: 'UNKNOWN' }
    global.fetch = vi.fn((url) => Promise.resolve({
      ok: true,
      json: async () => url.includes('status=CLOSED') ? [closed] : [closed, unknown]
    }))
    render(<App />)

    const unknownCard = (await screen.findByRole('heading', { name: 'Farmácia Lemos' })).closest('article')
    expect(within(unknownCard).getByText('Estado desconhecido')).toBeInTheDocument()
    expect(within(unknownCard).queryByText(/^(aberto|fechado)$/i)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Apoio visual' }))
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'CLOSED' } })
    fireEvent.click(screen.getByRole('button', { name: 'Pesquisar' }))

    const anyStatus = await screen.findByRole('button', { name: 'Mostrar qualquer estado' })
    expect(global.fetch).toHaveBeenLastCalledWith(
      '/api/v1/services?accessibilityTags=visual_assistance&status=CLOSED'
    )
    expect(screen.queryByText('Farmácia Lemos')).not.toBeInTheDocument()
    const closedCard = screen.getByRole('heading', { name: 'Farmácia Fechada' }).closest('article')
    expect(within(closedCard).getByText(/confirme sempre diretamente por telefone/i)).toBeInTheDocument()

    fireEvent.click(anyStatus)
    expect(await screen.findByText('Farmácia Lemos')).toBeInTheDocument()
    expect(global.fetch).toHaveBeenLastCalledWith('/api/v1/services?accessibilityTags=visual_assistance')
    expect(screen.getByLabelText('Estado')).toHaveValue('')
  })

  it('warns only about expired information, in the list, detail and assistant', async () => {
    const expired = { ...services[0], id: 'expired', name: 'Farmácia Central', expired: true }
    const fresh = { ...services[0], expired: false }
    global.fetch = vi.fn((url) => Promise.resolve({
      ok: true,
      json: async () => url === '/api/v1/ai/navigate'
        ? { answer: 'Encontrei 2 resultados.', services: [expired, fresh], limitations: [] }
        : url === '/api/v1/services/expired' ? expired : [expired, fresh]
    }))
    render(<App />)

    const card = (await screen.findByRole('heading', { name: 'Farmácia Central' })).closest('article')
    expect(within(card).getByTestId('expired-warning')).toHaveTextContent(/pode estar desatualizada.*última atualização: 12\/10\/2?0?26/i)
    expect(within(card).getByText('Aberto (por confirmar)')).toBeInTheDocument()
    expect(within(card).getByText('Diretório oficial da plataforma', { selector: 'dd' })).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Ligar para Farmácia Central' })).toBeInTheDocument()
    expect(within(card).getByText(/não é garantida/)).toBeInTheDocument()
    const freshCard = screen.getByRole('heading', { name: 'Farmácia da Boavista' }).closest('article')
    expect(within(freshCard).queryByTestId('expired-warning')).not.toBeInTheDocument()
    expect(within(freshCard).getByText('Aberto')).toBeInTheDocument()

    fireEvent.click(within(card).getByRole('button', { name: 'Ver detalhes' }))
    await screen.findByTestId('service-detail-source')
    expect(screen.getByTestId('expired-warning')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ligar para Farmácia Central' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /voltar aos resultados/i }))

    await openAssistantPage()
    fireEvent.change(screen.getByLabelText('Qual é a sua necessidade?'), { target: { value: 'farmácias' } })
    fireEvent.click(screen.getByRole('button', { name: 'Procurar ajuda' }))
    const answer = (await screen.findByText('Encontrei 2 resultados.')).parentElement
    expect(within(answer).getAllByTestId('expired-warning')).toHaveLength(1)
  })

  it('offers contacts and filter changes when no service meets the accessibility needs', async () => {
    await openDashboard({
      profile: dashboardProfile,
      searchServices: (url) => url.includes('accessibilityTags') ? [] : services
    })
    await screen.findByRole('link', { name: 'Ligar para João' })
    fireEvent.click(screen.getByRole('link', { name: 'Encontrar serviços' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Apoio visual' }))
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'OPEN' } })
    fireEvent.click(screen.getByRole('button', { name: 'Pesquisar' }))

    expect(await screen.findByText(/não encontrámos serviços com estes filtros/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Limpar filtros de acessibilidade' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ligar para João' })).toBeInTheDocument()

    // Dashboard shortcuts must not silently keep filters that are not visible there.
    fireEvent.click(screen.getByRole('link', { name: 'Acesso rápido' }))
    await screen.findByRole('heading', { name: 'Do que precisa agora?' })
    fireEvent.click(screen.getByRole('button', { name: 'Farmácias' }))
    await screen.findByRole('heading', { name: 'Farmácia da Boavista' })
    expect(global.fetch).toHaveBeenLastCalledWith('/api/v1/services?type=PHARMACY&coarseLocation=Boavista')
  })

  it('lets a provider declare the accessibility of their service', async () => {
    const service = { ...services[0], accessibilityTags: ['wheelchair_accessible'] }
    let submitted
    global.fetch = vi.fn((url, options = {}) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'provider-token', role: 'PROVIDER', permissions: [] })
        })
      }
      if (url.endsWith('/provider-status')) {
        submitted = JSON.parse(options.body)
        return Promise.resolve({ ok: true, json: async () => ({ ...service, ...submitted }) })
      }
      return Promise.resolve({ ok: true, json: async () => [service] })
    })
    render(<App />)
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sofia@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('checkbox', { name: 'Acesso para cadeira de rodas' })).toBeChecked()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Apoio auditivo' }))
    fireEvent.change(screen.getByLabelText('Informação válida até'), { target: { value: '2999-01-01T10:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar estado oficial' }))

    expect(await screen.findByText(/estado oficial guardado/)).toBeInTheDocument()
    expect(submitted.accessibilityTags).toEqual(['wheelchair_accessible', 'hearing_assistance'])
  })

  describe('family access to a care profile', () => {
    const grant = { id: 'grant-1', email: 'rita@example.com', createdAt: '2026-12-20T10:30:00Z' }
    const shared = {
      id: 'caregiver-2',
      displayName: 'Armando',
      phoneNumber: '+351930000001',
      coarseLocation: 'Campanhã',
      recipients: [{ id: 'recipient-2', displayName: 'Dona Rosa', coarseAccessibilityTags: ['hearing_assistance'] }],
      emergencyContacts: [{ id: 'contact-2', displayName: 'Luís', phoneNumber: '+351930000002', relationship: null }]
    }
    const ok = (body) => ({ ok: true, status: 200, json: async () => body })
    const fail = (status) => ({ ok: false, status, json: async () => ({}) })

    // handlers: { 'METHOD path': (body) => response }, checked before the defaults.
    async function openNetwork(handlers = {}, profile = dashboardProfile) {
      const calls = []
      global.fetch = vi.fn((url, options = {}) => {
        const method = options.method ?? 'GET'
        const key = `${method} ${url.replace('/api/v1/caregivers', '')}`
        const body = options.body ? JSON.parse(options.body) : undefined
        calls.push({ key, body })
        if (handlers[key]) return Promise.resolve(handlers[key](body))
        if (url === '/api/v1/auth/login') return Promise.resolve(ok({ token: 't', role: 'CAREGIVER', permissions: [] }))
        if (key === 'GET /me') return Promise.resolve(profile ? ok(profile) : fail(404))
        if (url.endsWith('/access-grants') || key === 'GET /shared-with-me' || url === '/api/v1/support-requests') {
          return Promise.resolve(ok([]))
        }
        return Promise.resolve(ok(services))
      })
      render(<App />)
      await openLoginPage()
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } })
      fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
      fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
      await screen.findByRole('heading', { name: 'Do que precisa agora?' })
      await openNetworkPage()
      return calls
    }

    async function openShared(handlers = {}, profile) {
      const calls = await openNetwork({
        'GET /shared-with-me': () => ok([{ id: shared.id, displayName: shared.displayName }]),
        'GET /caregiver-2': () => ok(shared),
        ...handlers
      }, profile)
      fireEvent.click(await screen.findByRole('button', { name: 'Abrir o perfil de Armando' }))
      const panel = await screen.findByRole('region', { name: 'Está a ver o perfil de Armando' })
      return { calls, panel, view: within(panel) }
    }

    function fillGrant(view, email) {
      fireEvent.change(view.getByLabelText('Email do familiar'), { target: { value: email } })
      fireEvent.click(view.getByRole('checkbox', { name: /Autorizo esta pessoa/ }))
      fireEvent.click(view.getByRole('button', { name: 'Dar acesso' }))
    }

    it('lets the caregiver grant and revoke access', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      const calls = await openNetwork({
        'POST /caregiver-1/access-grants': () => ok(grant),
        'DELETE /caregiver-1/access-grants/grant-1': () => ({ ok: true, status: 204, json: async () => { throw new Error() } })
      })
      const view = within(await screen.findByRole('region', { name: 'Acesso de familiares' }))
      expect(await view.findByText('Só você tem acesso ao seu perfil.')).toBeInTheDocument()
      expect(view.getByRole('checkbox', { name: /Autorizo esta pessoa/ })).toBeRequired()

      fillGrant(view, ' Rita@Example.com ')
      expect(await view.findByRole('status')).toHaveTextContent('rita@example.com já pode ver e alterar o seu perfil')
      expect(calls.find((call) => call.key.startsWith('POST /caregiver-1')).body).toEqual({ email: 'rita@example.com' })
      expect(view.getByLabelText('Email do familiar')).toHaveValue('')
      expect(view.getByRole('checkbox', { name: /Autorizo esta pessoa/ })).not.toBeChecked()

      fireEvent.click(view.getByRole('button', { name: 'Retirar acesso de rita@example.com' }))
      expect(await view.findByText('Só você tem acesso ao seu perfil.')).toBeInTheDocument()
      expect(view.getByRole('status')).toHaveTextContent('rita@example.com já não tem acesso')
    })

    it('explains why access was not given', async () => {
      let status = 409
      const calls = await openNetwork({ 'POST /caregiver-1/access-grants': () => fail(status) })
      const view = within(await screen.findByRole('region', { name: 'Acesso de familiares' }))

      fillGrant(view, 'ANA@example.com')
      expect(await view.findByRole('alert')).toHaveTextContent('Este é o seu email.')
      expect(calls.some((call) => call.key.startsWith('POST /caregiver-1'))).toBe(false)

      fireEvent.change(view.getByLabelText('Email do familiar'), { target: { value: 'rita@example.com' } })
      for (const [code, message] of [[409, 'já tem acesso'], [400, 'Confirme o email.'], [500, 'Tente novamente.']]) {
        status = code
        fireEvent.click(view.getByRole('button', { name: 'Dar acesso' }))
        await waitFor(() => expect(view.getByRole('alert')).toHaveTextContent(message))
      }
      expect(view.getByLabelText('Email do familiar')).toHaveValue('rita@example.com')
    })

    it('does not offer access management before there is a profile to share', async () => {
      await openNetwork({}, null)
      expect(screen.queryByRole('region', { name: 'Acesso de familiares' })).not.toBeInTheDocument()
    })

    it('opens a shared profile without a profile of their own, and without access or support request tools', async () => {
      const { view, calls } = await openShared({}, null)

      expect(view.getByText('Dona Rosa')).toBeInTheDocument()
      expect(view.getByText('Apoio auditivo', { selector: 'p' })).toBeInTheDocument()
      expect(view.getByRole('link', { name: 'Ligar para Luís' })).toHaveAttribute('href', 'tel:+351930000002')
      expect(view.queryByText(/Dar acesso|Pedir apoio/)).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Perfil do cuidador' })).not.toBeInTheDocument()
      expect(calls.some((call) => call.key.includes('caregiver-2/access-grants'))).toBe(false)
    })

    it('edits the shared profile and keeps the user own profile and unsaved text apart', async () => {
      const { view, calls } = await openShared({
        'PATCH /caregiver-2': (body) => ok({ ...shared, ...body }),
        'PATCH /caregiver-2/recipients/recipient-2': (body) => ok({ id: 'recipient-2', ...body }),
        'POST /caregiver-2/emergency-contacts': (body) => ok({ id: 'contact-3', ...body })
      })

      fireEvent.change(view.getByLabelText(/Zona aproximada/), { target: { value: 'Paranhos' } })
      fireEvent.click(view.getByRole('button', { name: 'Guardar perfil' }))
      expect(await view.findByText('Perfil guardado.')).toBeInTheDocument()

      fireEvent.change(view.getByLabelText('Nome do contacto'), { target: { value: 'Marta' } })
      fireEvent.click(view.getByRole('button', { name: 'Editar Dona Rosa' }))
      expect(view.getByRole('checkbox', { name: 'Apoio auditivo' })).toBeChecked()
      fireEvent.click(view.getByRole('checkbox', { name: 'Apoio visual' }))
      fireEvent.click(view.getByRole('button', { name: 'Guardar pessoa' }))
      expect(await view.findByText('Pessoa acompanhada atualizada.')).toBeInTheDocument()
      expect(calls.find((call) => call.key === 'PATCH /caregiver-2/recipients/recipient-2').body)
        .toEqual({ displayName: 'Dona Rosa', coarseAccessibilityTags: ['hearing_assistance', 'visual_assistance'] })

      // Saving one form does not lose what was being written in another.
      expect(view.getByLabelText('Nome do contacto')).toHaveValue('Marta')
      fireEvent.change(view.getByLabelText('Telefone do contacto'), { target: { value: '+351930000003' } })
      fireEvent.click(view.getByRole('button', { name: 'Adicionar contacto' }))
      expect(await view.findByRole('link', { name: 'Ligar para Marta' })).toBeInTheDocument()

      fireEvent.click(view.getByRole('button', { name: 'Voltar à minha rede' }))
      const own = within(await screen.findByRole('region', { name: 'Perfil do cuidador' }))
      expect(own.getAllByLabelText(/Zona aproximada/)[0]).toHaveValue('Boavista')
      expect(own.queryByText('Marta')).not.toBeInTheDocument()
      expect(calls.some((call) => /^(PATCH|POST|DELETE) \/caregiver-1/.test(call.key))).toBe(false)
    })

    it('keeps the account email of a contact edited in a shared profile', async () => {
      const contact = { ...shared.emergencyContacts[0], email: 'luis@example.com' }
      const { view, calls } = await openShared({
        'GET /caregiver-2': () => ok({ ...shared, emergencyContacts: [contact] }),
        'PATCH /caregiver-2/emergency-contacts/contact-2': (body) => ok({ id: 'contact-2', ...body })
      })

      fireEvent.click(view.getByRole('button', { name: 'Editar Luís' }))
      expect(view.getByLabelText('Email (opcional)')).toHaveValue('luis@example.com')
      fireEvent.click(view.getByRole('button', { name: 'Guardar contacto' }))
      expect(await view.findByText('Contacto de emergência atualizado.')).toBeInTheDocument()
      expect(calls.find((call) => call.key === 'PATCH /caregiver-2/emergency-contacts/contact-2').body)
        .toEqual({ displayName: 'Luís', phoneNumber: '+351930000002', relationship: '', email: 'luis@example.com' })
    })

    it('keeps unsaved text in the own profile while a shared one is open', async () => {
      await openNetwork({
        'GET /shared-with-me': () => ok([{ id: shared.id, displayName: shared.displayName }]),
        'GET /caregiver-2': () => ok(shared)
      })
      const own = within(await screen.findByRole('region', { name: 'Perfil do cuidador' }))
      fireEvent.change(own.getByLabelText('Nome de apresentação'), { target: { value: 'Ana por guardar' } })
      fireEvent.click(await screen.findByRole('button', { name: 'Abrir o perfil de Armando' }))
      await screen.findByRole('region', { name: 'Está a ver o perfil de Armando' })
      fireEvent.click(screen.getByRole('button', { name: 'Voltar à minha rede' }))
      expect(own.getByLabelText('Nome de apresentação')).toHaveValue('Ana por guardar')
    })

    it('closes the profile and says so when access was revoked meanwhile', async () => {
      const { view } = await openShared({
        'PATCH /caregiver-2': () => fail(403),
        'GET /shared-with-me': vi.fn()
          .mockReturnValueOnce(ok([{ id: shared.id, displayName: shared.displayName }]))
          .mockReturnValue(ok([]))
      })
      fireEvent.click(view.getByRole('button', { name: 'Guardar perfil' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Já não tem acesso a este perfil.')
      expect(screen.queryByRole('region', { name: /Está a ver o perfil/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Abrir o perfil de Armando' })).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Perfil do cuidador' })).toBeInTheDocument()
    })

    it('ignores a profile that arrives after it was closed', async () => {
      let finish
      await openNetwork({
        'GET /shared-with-me': () => ok([{ id: shared.id, displayName: shared.displayName }]),
        'GET /caregiver-2': () => new Promise((resolve) => { finish = () => resolve(ok(shared)) })
      })
      fireEvent.click(await screen.findByRole('button', { name: 'Abrir o perfil de Armando' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Voltar à minha rede' }))
      await act(async () => finish())

      expect(screen.queryByRole('region', { name: /Está a ver o perfil/ })).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Perfil do cuidador' })).toBeInTheDocument()
    })

    it('does not leave a shared profile open for the next user', async () => {
      await openShared()
      fireEvent.click(screen.getByRole('button', { name: 'Terminar sessão' }))
      expect(screen.queryByText('Dona Rosa')).not.toBeInTheDocument()

      fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'ana@example.com' } })
      fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
      fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
      await screen.findByRole('heading', { name: 'Do que precisa agora?' })
      await openNetworkPage()
      expect(screen.queryByText('Dona Rosa')).not.toBeInTheDocument()
    })
  })

  describe('validity period of a provider update', () => {
    async function openProviderForm(service, saveResponse) {
      const saves = []
      global.fetch = vi.fn((url, options = {}) => {
        if (url === '/api/v1/auth/login') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ token: 'provider-token', role: 'PROVIDER', permissions: [] })
          })
        }
        if (url.endsWith('/provider-status')) {
          saves.push(JSON.parse(options.body))
          return Promise.resolve(saveResponse(saves.at(-1)))
        }
        return Promise.resolve({ ok: true, json: async () => [service] })
      })
      render(<App />)
      await openLoginPage()
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sofia@example.com' } })
      fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
      fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
      return { saves, input: await screen.findByLabelText('Informação válida até') }
    }

    it('starts with the current period and sends the chosen one in UTC', async () => {
      const { saves, input } = await openProviderForm(
        { ...services[0], validUntil: new Date('2998-05-04T09:30').toISOString(), expired: false },
        (update) => ({ ok: true, json: async () => ({ ...services[0], ...update }) })
      )
      expect(input).toBeRequired()
      expect(input).toHaveValue('2998-05-04T09:30')

      fireEvent.change(input, { target: { value: '2999-01-01T10:00' } })
      fireEvent.click(screen.getByRole('button', { name: 'Guardar estado oficial' }))

      expect(await screen.findByText(/estado oficial guardado/)).toBeInTheDocument()
      expect(saves).toHaveLength(1)
      expect(saves[0].validUntil).toBe(new Date('2999-01-01T10:00').toISOString())
    })

    it('leaves an expired period empty and does not send a missing or past one', async () => {
      const { saves, input } = await openProviderForm(
        { ...services[0], validUntil: '2020-01-01T00:00:00Z', expired: true },
        () => ({ ok: true, json: async () => services[0] })
      )
      expect(input).toHaveValue('')

      // Submitting the form directly skips the browser's own validation.
      for (const value of ['', '2020-01-01T10:00']) {
        fireEvent.change(input, { target: { value } })
        fireEvent.submit(input.form)
        expect(await screen.findByRole('alert'))
          .toHaveTextContent('Indique uma data e hora futuras até quando esta informação é válida.')
      }
      expect(saves).toHaveLength(0)
    })

    it('shows why the server rejected the update and keeps what the provider wrote', async () => {
      const { input } = await openProviderForm(services[0], () => ({
        ok: false,
        json: async () => ({ detail: 'A data de validade tem de ser no futuro.' })
      }))
      fireEvent.change(screen.getByLabelText('Aviso oficial'), { target: { value: 'Obras até sexta' } })
      fireEvent.change(input, { target: { value: '2999-01-01T10:00' } })
      fireEvent.click(screen.getByRole('button', { name: 'Guardar estado oficial' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('A data de validade tem de ser no futuro.')
      expect(screen.getByLabelText('Aviso oficial')).toHaveValue('Obras até sexta')
      expect(input).toHaveValue('2999-01-01T10:00')
      expect(screen.getByRole('button', { name: 'Guardar estado oficial' })).toBeEnabled()
    })
  })

  describe('correcting and removing published information', () => {
    const published = {
      ...services[0],
      officialNotice: 'Obras no balcão',
      accessibilityTags: ['hearing_assistance'],
      validUntil: new Date('2998-05-04T09:30').toISOString()
    }

    async function openForm(service, respond) {
      const calls = []
      global.fetch = vi.fn((url, options = {}) => {
        if (url === '/api/v1/auth/login') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ token: 'provider-token', role: 'PROVIDER', permissions: [] })
          })
        }
        if (options.method === 'PATCH' || options.method === 'DELETE') {
          calls.push({ url, method: options.method, body: options.body && JSON.parse(options.body) })
          return Promise.resolve(respond(calls.at(-1)))
        }
        return Promise.resolve({ ok: true, json: async () => [service] })
      })
      render(<App />)
      await openLoginPage()
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sofia@example.com' } })
      fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
      fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
      const form = (await screen.findByLabelText('Informação válida até')).form
      return { calls, form }
    }

    it('removes one field after confirmation and keeps edits that are not saved yet', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
      const { calls, form } = await openForm(published, () => (
        { ok: true, json: async () => ({ ...published, operatingHours: null }) }
      ))
      fireEvent.change(screen.getByLabelText('Aviso oficial'), { target: { value: 'Rascunho' } })
      fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '10h' } })

      fireEvent.click(screen.getByRole('button', { name: 'Remover horário' }))
      expect(calls).toHaveLength(0)

      fireEvent.click(screen.getByRole('button', { name: 'Remover horário' }))
      expect(await within(form).findByRole('status')).toHaveTextContent('informação removida (horário)')
      expect(calls).toEqual([{
        url: `/api/v1/services/${published.id}/provider-information?fields=OPERATING_HOURS`,
        method: 'DELETE',
        body: undefined
      }])
      expect(screen.getByLabelText('Horário')).toHaveValue('')
      expect(screen.getByLabelText('Aviso oficial')).toHaveValue('Rascunho')
      expect(screen.queryByRole('button', { name: 'Remover horário' })).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('link', { name: 'Encontrar serviços' }))
      expect(await screen.findByText('Horário não indicado — confirme por telefone')).toBeInTheDocument()
      expect(await screen.findByRole('link', { name: 'Ligar para Farmácia da Boavista' })).toHaveAttribute('href', `tel:${published.contactPhone}`)
      confirm.mockRestore()
    })

    it('clears the status and accessibility inputs when they are removed', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
      let current = published
      await openForm(published, ({ url }) => {
        current = url.endsWith('STATUS')
          ? { ...current, currentStatus: 'UNKNOWN' }
          : { ...current, accessibilityTags: [] }
        const body = current
        return { ok: true, json: async () => body }
      })

      fireEvent.click(screen.getByRole('button', { name: 'Remover estado' }))
      await screen.findByText(/informação removida \(estado\)/)
      expect(screen.getByLabelText('Estado de funcionamento')).toHaveValue('UNKNOWN')

      fireEvent.click(screen.getByRole('button', { name: 'Remover acessibilidade' }))
      await screen.findByText(/informação removida \(acessibilidade\)/)
      screen.getAllByRole('checkbox', { name: 'Apoio auditivo' }).forEach((box) => expect(box).not.toBeChecked())
      confirm.mockRestore()
    })

    it('only offers to remove what is published', async () => {
      await openForm(
        { ...published, currentStatus: 'UNKNOWN', operatingHours: null, officialNotice: null, accessibilityTags: [] },
        () => ({ ok: true, json: async () => published })
      )
      expect(screen.queryByRole('button', { name: /^Remover/ })).not.toBeInTheDocument()
    })

    it('says why a removal failed and changes nothing', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
      const { form } = await openForm(published, () => ({ ok: false, json: async () => ({}) }))

      fireEvent.click(screen.getByRole('button', { name: 'Remover aviso oficial' }))
      expect(await within(form).findByRole('alert')).toHaveTextContent('Não foi possível remover a informação.')
      expect(screen.getByLabelText('Aviso oficial')).toHaveValue('Obras no balcão')
      expect(screen.getByRole('button', { name: 'Remover aviso oficial' })).toBeEnabled()
      confirm.mockRestore()
    })

    it('sends a corrected telephone, but only when it is valid and has changed', async () => {
      const { calls, form } = await openForm(published, ({ body }) => (
        { ok: true, json: async () => ({ ...published, ...body }) }
      ))
      const phone = screen.getByLabelText('Telefone do serviço')

      fireEvent.change(phone, { target: { value: 'ligue-me' } })
      fireEvent.submit(form)
      expect(await within(form).findByRole('alert')).toHaveTextContent('Indique um telefone válido')
      expect(calls).toHaveLength(0)

      fireEvent.change(phone, { target: { value: ' +351 220 000 009 ' } })
      fireEvent.submit(form)
      await within(form).findByRole('status')
      expect(calls[0].body.contactPhone).toBe('+351 220 000 009')

      fireEvent.change(phone, { target: { value: '+351 220 000 009' } })
      fireEvent.submit(form)
      await waitFor(() => expect(calls).toHaveLength(2))
      expect(calls[1].body).not.toHaveProperty('contactPhone')
    })
  })

  it('lets a support member accept or decline the requests assigned to them', async () => {
    const request = (id, status) => ({
      id, status, caregiverName: 'Ana', taskCategory: 'PHARMACY_PICKUP', coarseLocation: 'Boavista',
      neededAt: '2026-12-30T10:00:00Z', respondedAt: null
    })
    let assigned = [request('request-1', 'NOTIFIED'), request('request-2', 'NOTIFIED')]
    const answers = []
    global.fetch = vi.fn((url, options = {}) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'member-token', role: 'SUPPORT_MEMBER', permissions: [] })
        })
      }
      if (url === '/api/v1/support-requests/assigned') {
        return Promise.resolve({ ok: true, json: async () => assigned })
      }
      if (url.endsWith('/status')) {
        answers.push([url, options.method, JSON.parse(options.body), options.headers.Authorization])
        if (url.includes('request-2')) {
          assigned = [request('request-1', 'ACCEPTED'), request('request-2', 'DECLINED')]
          return Promise.resolve({ ok: false, status: 409, json: async () => ({}) })
        }
        return Promise.resolve({ ok: true, json: async () => request('request-1', 'ACCEPTED') })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)

    render(<App />)
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rui@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    const accept = (await screen.findAllByRole('button', { name: 'Aceitar' }))[0]
    expect(window.location.hash).toBe('#/pedidos')
    expect(screen.getAllByText('Pedido de Ana')).toHaveLength(2)
    expect(screen.queryByRole('link', { name: 'A minha rede' })).not.toBeInTheDocument()

    fireEvent.click(accept)
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(answers).toHaveLength(0)

    fireEvent.click(accept)
    expect(await screen.findByText('Aceitou este pedido.')).toBeInTheDocument()
    expect(answers[0]).toEqual([
      '/api/v1/support-requests/request-1/status', 'PATCH', { status: 'ACCEPTED' }, 'Bearer member-token'
    ])

    fireEvent.click(screen.getByRole('button', { name: 'Recusar' }))
    expect(await screen.findByText('Este pedido já tinha sido respondido.')).toBeInTheDocument()
    expect(screen.getByText('Recusou este pedido.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Recusar' })).not.toBeInTheDocument()
    confirm.mockRestore()
  })

  it('clears the caregiver zone from the public search on logout', async () => {
    await openDashboard({ profile: dashboardProfile })
    await screen.findByRole('link', { name: 'Ligar para João' })
    fireEvent.click(screen.getByRole('button', { name: 'Farmácias' }))
    await screen.findByRole('heading', { name: 'Serviços encontrados' })
    fireEvent.click(screen.getByRole('button', { name: 'Terminar sessão' }))
    fireEvent.click(await screen.findByRole('link', { name: 'Encontrar serviços' }))

    await screen.findByRole('heading', { name: 'Pesquisar serviços de apoio' })
    expect(screen.getByLabelText('Zona')).toHaveValue('')
    expect(global.fetch).toHaveBeenLastCalledWith('/api/v1/services')
  })

  it('asks signed-out visitors to sign in before showing the dashboard', async () => {
    window.history.replaceState({}, '', '/#/inicio')
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Acesso rápido' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Do que precisa agora?' })).not.toBeInTheDocument()
  })

  it('does not offer a call link when a service has no phone number', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ ...services[0], contactPhone: '  ' }]
    })

    render(<App />)
    expect(await screen.findByText('Contacto telefónico indisponível.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /ligar para farmácia da boavista/i })).not.toBeInTheDocument()
  })

  it('opens the service detail page showing source, last update, call button and disclaimer', async () => {
    const serviceDetail = {
      ...services[0],
      source: 'Farmácia da Boavista, Lda.'
    }

    global.fetch = vi.fn((url) => {
      if (url === `/api/v1/services/${services[0].id}`) {
        return Promise.resolve({ ok: true, json: async () => serviceDetail })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await screen.findByText('Farmácia da Boavista')

    fireEvent.click(screen.getByRole('button', { name: /ver detalhes/i }))

    expect(await screen.findByRole('heading', { name: 'Farmácia da Boavista', level: 2 })).toBeInTheDocument()
    expect(screen.getByTestId('service-detail-source')).toHaveTextContent('Farmácia da Boavista, Lda.')
    expect(screen.getByTestId('service-detail-last-updated')).not.toBeEmptyDOMElement()
    expect(screen.getByRole('link', { name: /ligar para farmácia da boavista/i }))
      .toHaveAttribute('href', 'tel:+351220000001')
    expect(screen.getByText(/disponibilidade em tempo real não é garantida/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /voltar aos resultados/i }))
    expect(screen.queryByTestId('service-detail-source')).not.toBeInTheDocument()
  })

  describe('community reports', () => {
    const report = { category: 'CLOSED', count: 2, lastReportedAt: '2026-12-30T10:00:00Z' }

    it('warns in the results and the details without changing the official status', async () => {
      const reported = { ...services[0], communityReports: [report] }
      global.fetch = vi.fn((url) => Promise.resolve({
        ok: true,
        json: async () => (url === `/api/v1/services/${reported.id}` ? reported : [reported])
      }))
      render(<App />)

      const warning = await screen.findByTestId('community-reports')
      expect(warning).toHaveTextContent(/Não oficial/)
      expect(warning).toHaveTextContent(/Está fechado: 2 cuidadores/)
      expect(screen.getByText('Estado Oficial')).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: /ver detalhes/i }))
      await screen.findByTestId('service-detail-source')
      expect(screen.getByTestId('community-reports')).toHaveTextContent(/Está fechado/)
      expect(screen.queryByRole('button', { name: 'Enviar aviso' })).not.toBeInTheDocument()
    })

    it('keeps reports and provider information in separate, labelled sections', async () => {
      const verified = { ...services[0], officialNotice: 'Obras no balcão', communityReports: [report] }
      const unverified = { ...verified, id: 'service-2', name: 'Farmácia Nova', verified: false, officialNotice: null }
      const byId = Object.fromEntries([verified, unverified].map((item) => [`/api/v1/services/${item.id}`, item]))
      global.fetch = vi.fn((url) => Promise.resolve({
        ok: true,
        json: async () => byId[url] ?? [verified, unverified]
      }))
      render(<App />)

      function expectSeparateSections() {
        const official = screen.getByRole('region', { name: 'Informação oficial do prestador: Farmácia da Boavista' })
        const community = screen.getByRole('region', { name: 'Avisos de outros cuidadores: Farmácia da Boavista' })
        expect(official).toHaveTextContent('Obras no balcão')
        expect(official).toHaveTextContent('Última atualização')
        expect(official).not.toHaveTextContent('Está fechado')
        expect(official).not.toContainElement(community)
        expect(community).toHaveTextContent('Não oficial')
        expect(community).not.toHaveTextContent('Obras no balcão')
      }

      await screen.findByText('Farmácia Nova')
      expectSeparateSections()
      // An unverified provider is neither official nor a caregiver report.
      const other = screen.getByRole('region', { name: 'Informação de fonte não verificada: Farmácia Nova' })
      expect(within(other.closest('article')).getByText('Fonte não verificada')).toBeInTheDocument()
      expect(within(other.closest('article')).queryByText('Estado Oficial')).not.toBeInTheDocument()

      fireEvent.click(screen.getAllByRole('button', { name: /ver detalhes/i })[0])
      await screen.findByTestId('service-detail-source')
      expectSeparateSections()
    })

    it('lets a caregiver report a problem and shows it straight away', async () => {
      const detailUrl = `/api/v1/services/${services[0].id}`
      let reportResponse = { ok: false, status: 500 }
      await openDashboard({
        profile: dashboardProfile,
        searchServices: (url) => {
          if (url === `${detailUrl}/community-reports`) return Promise.resolve(reportResponse)
          return url === detailUrl ? services[0] : services
        }
      })
      fireEvent.click(screen.getByRole('link', { name: 'Encontrar serviços' }))
      fireEvent.click(await screen.findByRole('button', { name: /ver detalhes/i }))

      const submit = await screen.findByRole('button', { name: 'Enviar aviso' })
      fireEvent.click(submit)
      expect(screen.getByRole('alert')).toHaveTextContent(/escolha o que se passa/i)
      expect(global.fetch).not.toHaveBeenCalledWith(`${detailUrl}/community-reports`, expect.anything())

      fireEvent.click(screen.getByRole('radio', { name: 'Está fechado' }))
      fireEvent.click(submit)
      expect(await screen.findByText(/não foi possível enviar o aviso/i)).toBeInTheDocument()
      expect(screen.queryByTestId('community-reports')).not.toBeInTheDocument()

      reportResponse = {
        ok: true,
        status: 200,
        json: async () => ({ ...services[0], communityReports: [{ ...report, count: 1 }] })
      }
      fireEvent.click(submit)
      expect(await screen.findByText(/o seu aviso já está visível/i)).toBeInTheDocument()
      expect(screen.getByTestId('community-reports')).toHaveTextContent(/Está fechado: 1 cuidador,/)

      fireEvent.click(screen.getByRole('button', { name: /voltar aos resultados/i }))
      expect(screen.getByTestId('community-reports')).toBeInTheDocument()
    })
  })

  it('shows an error when the service detail request fails', async () => {
    global.fetch = vi.fn((url) => {
      if (url === `/api/v1/services/${services[0].id}`) {
        return Promise.resolve({ ok: false, status: 404 })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await screen.findByText('Farmácia da Boavista')

    fireEvent.click(screen.getByRole('button', { name: /ver detalhes/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/não foi possível carregar os detalhes/i)
  })

  it('sends a plain-language question and renders the navigator answer', async () => {
    const navigatorResponse = {
      answer:
        'Encontrei 1 resultado para farmácias com estado aberto perto de Boavista. ' +
        'Farmácia da Boavista (Boavista; estado: aberto; horário: 08:00 - 22:00; telefone: +351220000001).',
      services,
      isFallback: true,
      limitations: ['A disponibilidade em tempo real não é garantida.'],
      sourceContext: {
        source: 'Diretório de serviços verificado da plataforma',
        retrievedAt: '2026-11-17T10:00:00Z',
        allowedFields: ['name', 'currentStatus', 'lastUpdated'],
        recordCount: 1
      }
    }

    global.fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => services })
      .mockResolvedValueOnce({ ok: true, json: async () => navigatorResponse })

    render(<App />)
    await screen.findByText('Farmácia da Boavista')
    await openAssistantPage()

    fireEvent.change(screen.getByLabelText(/qual é a sua necessidade/i), {
      target: { value: 'farmácias abertas perto da Boavista' }
    })
    fireEvent.click(screen.getByRole('button', { name: /procurar ajuda/i }))

    expect(await screen.findByText(/Encontrei 1 resultado para farmácias/i)).toBeInTheDocument()
    expect(screen.getByText(/a pergunta foi interpretada por palavras-chave/i)).toBeInTheDocument()
    expect(screen.getByText(/usa apenas informação de prestadores verificados/i)).toBeInTheDocument()
    expect(screen.getByTestId('assistant-source-context')).toHaveTextContent(
      /Fonte: Diretório de serviços verificado da plataforma · 1 registo\(s\) verificado\(s\)/
    )
    const assistantResult = screen.getByText('Farmácia da Boavista', { selector: 'span' }).closest('li')
    expect(within(assistantResult).getByRole('link', { name: /ligar para farmácia da boavista/i }))
      .toHaveAttribute('href', 'tel:+351220000001')
    expect(within(assistantResult).getByText(/disponibilidade em tempo real não é garantida.*confirme.*telefone/i))
      .toBeInTheDocument()
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/ai/navigate',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ query: 'farmácias abertas perto da Boavista' })
      })
    )
  })

  it('shows refusal and human contacts for an emergency question', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => services })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          answer: 'Não posso gerir uma emergência. Ligue 112. Fonte: Orientação de segurança da plataforma.',
          services: [],
          isFallback: false,
          limitations: ['O assistente não substitui serviços de emergência.'],
          sourceContext: {
            source: 'Orientação de segurança da plataforma',
            retrievedAt: '2026-11-25T10:00:00Z',
            allowedFields: [],
            recordCount: 0
          },
          refusal: {
            category: 'EMERGENCY',
            reason: 'Não posso gerir uma emergência. Ligue imediatamente para o 112.',
            contacts: [
              { label: 'Emergência', phoneNumber: '112', uri: 'tel:112' },
              { label: 'SNS 24', phoneNumber: '808242424', uri: 'tel:808242424' }
            ]
          }
        })
      })

    render(<App />)
    await screen.findByText('Farmácia da Boavista')
    await openAssistantPage()

    fireEvent.change(screen.getByLabelText(/qual é a sua necessidade/i), {
      target: { value: 'é uma emergência' }
    })
    fireEvent.click(screen.getByRole('button', { name: /procurar ajuda/i }))

    const refusal = await screen.findByTestId('assistant-refusal')
    expect(refusal).toHaveTextContent(/não posso gerir uma emergência/i)
    expect(within(refusal).getByRole('link', { name: /emergência \(112\)/i })).toHaveAttribute('href', 'tel:112')
    expect(within(refusal).getByRole('link', { name: /sns 24/i })).toHaveAttribute('href', 'tel:808242424')
    expect(screen.queryByText(/modo de contingência/i)).not.toBeInTheDocument()
  })

  it('offers the standard search when the assistant is unavailable without retaining an old answer', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => services })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ answer: 'Resposta anterior', services: [] })
      })
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, json: async () => services })

    render(<App />)
    await screen.findByText('Farmácia da Boavista')
    await openAssistantPage()
    fireEvent.change(screen.getByLabelText(/qual é a sua necessidade/i), {
      target: { value: 'farmácias' }
    })
    fireEvent.click(screen.getByRole('button', { name: /procurar ajuda/i }))
    expect(await screen.findByText('Resposta anterior')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /procurar ajuda/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/assistente.*indisponível/i)
    expect(screen.queryByText('Resposta anterior')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /usar a pesquisa normal/i }))
      .toHaveAttribute('href', '#/servicos')

    fireEvent.click(screen.getByRole('link', { name: /usar a pesquisa normal/i }))
    await screen.findByRole('heading', { name: 'Pesquisar serviços de apoio' })
    fireEvent.change(screen.getByLabelText('Zona'), { target: { value: 'Boavista' } })
    fireEvent.click(screen.getByRole('button', { name: /^pesquisar$/i }))
    expect(await screen.findByText('Farmácia da Boavista')).toBeInTheDocument()
    expect(global.fetch).toHaveBeenLastCalledWith('/api/v1/services?coarseLocation=Boavista')
  })

  it('shows the standard search fallback when the assistant times out', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => services })
      .mockImplementationOnce((_url, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      }))

    render(<App />)
    await screen.findByText('Farmácia da Boavista')
    await openAssistantPage()
    vi.useFakeTimers()
    fireEvent.change(screen.getByLabelText(/qual é a sua necessidade/i), {
      target: { value: 'farmácias' }
    })
    fireEvent.click(screen.getByRole('button', { name: /procurar ajuda/i }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000)
    })

    expect(screen.getByRole('alert')).toHaveTextContent(/demorou demasiado tempo/i)
    expect(screen.getByRole('link', { name: /usar a pesquisa normal/i }))
      .toHaveAttribute('href', '#/servicos')
    expect(screen.getByRole('button', { name: /procurar ajuda/i })).toBeEnabled()
  })

  function mockAssistedSetupBackend({ initialProfile = null, profileResponses = {} } = {}) {
    let currentProfile = initialProfile ? { ...initialProfile } : null
    const calls = []

    global.fetch = vi.fn(async (url, options = {}) => {
      const method = options.method ?? 'GET'
      calls.push({ url, method, body: options.body ? JSON.parse(options.body) : null, headers: options.headers })

      if (url === '/api/v1/auth/login') {
        return { ok: true, json: async () => ({ token: 'caregiver-token', role: 'CAREGIVER', permissions: [] }) }
      }
      if (url === '/api/v1/caregivers/me' && method === 'GET') {
        if (profileResponses.getMe) return profileResponses.getMe(currentProfile)
        return currentProfile
          ? { ok: true, json: async () => currentProfile }
          : { ok: false, status: 404, json: async () => ({}) }
      }
      if (url === '/api/v1/caregivers' && method === 'POST') {
        if (profileResponses.postProfile) return profileResponses.postProfile(currentProfile)
        currentProfile = {
          id: 'caregiver-new',
          userId: 'user-new',
          ...JSON.parse(options.body),
          recipients: [],
          emergencyContacts: []
        }
        return { ok: true, status: 201, json: async () => currentProfile }
      }
      if (url === '/api/v1/caregivers/caregiver-new' && method === 'PATCH') {
        currentProfile = { ...currentProfile, ...JSON.parse(options.body) }
        return { ok: true, json: async () => currentProfile }
      }
      if (url === '/api/v1/caregivers/caregiver-1' && method === 'PATCH') {
        currentProfile = { ...currentProfile, ...JSON.parse(options.body) }
        return { ok: true, json: async () => currentProfile }
      }
      if (url.endsWith('/emergency-contacts') && method === 'POST') {
        const payload = JSON.parse(options.body)
        const contact = {
          id: `contact-${currentProfile.emergencyContacts.length + 10}`,
          displayName: payload.displayName,
          phoneNumber: payload.phoneNumber,
          relationship: payload.relationship || null,
          email: payload.email || null
        }
        currentProfile = {
          ...currentProfile,
          emergencyContacts: [...currentProfile.emergencyContacts, contact]
        }
        return { ok: true, status: 201, json: async () => contact }
      }
      if (url.includes('/emergency-contacts/') && method === 'DELETE') {
        const contactId = url.split('/').pop()
        currentProfile = {
          ...currentProfile,
          emergencyContacts: currentProfile.emergencyContacts.filter((item) => item.id !== contactId)
        }
        return { ok: true, status: 204, json: async () => ({}) }
      }
      if (url === '/api/v1/support-requests') {
        return { ok: true, json: async () => [] }
      }
      return { ok: true, json: async () => services }
    })

    return calls
  }

  async function loginAsCaregiver() {
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await screen.findByRole('heading', { name: 'Do que precisa agora?' })
  }

  function basicProfileSection() {
    return within(screen.getByRole('region', { name: 'Dados básicos do cuidador' }))
  }

  it('lets a family member set up a caregiver profile and emergency contacts in the caregiver session', async () => {
    const calls = mockAssistedSetupBackend()
    render(<App />)
    await loginAsCaregiver()

    fireEvent.click(screen.getByRole('link', { name: 'Abrir configuração acompanhada' }))
    await screen.findByRole('heading', { name: 'Configuração acompanhada', level: 2 })
    expect(window.location.hash).toBe('#/configuracao-acompanhada')
    expect(document.title).toBe('Configuração acompanhada | CareBnB')
    expect(within(screen.getByRole('region', { name: 'Esta configuração decorre na sessão do cuidador' }))
      .getByText('ana@example.com')).toBeInTheDocument()

    fireEvent.submit(basicProfileSection().getByRole('form'))
    expect(screen.getByRole('alert')).toHaveTextContent('Preencha o nome de apresentação')

    fireEvent.change(basicProfileSection().getByLabelText('Nome de apresentação'), { target: { value: '  Ana Silva  ' } })
    fireEvent.change(basicProfileSection().getByLabelText('Telefone de contacto'), { target: { value: ' +351 912 345 678 ' } })
    fireEvent.change(basicProfileSection().getByLabelText('Zona aproximada'), { target: { value: ' Boavista ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil e continuar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('autoriza guardar estes dados')
    expect(calls.some((call) => call.method === 'POST' && call.url === '/api/v1/caregivers')).toBe(false)

    fireEvent.click(screen.getByRole('checkbox', { name: 'O cuidador autoriza guardar estes dados na sua conta' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil e continuar' }))

    await screen.findByRole('heading', { name: 'Contactos de emergência', level: 2 })
    const createCall = calls.find((call) => call.method === 'POST' && call.url === '/api/v1/caregivers')
    expect(createCall.body).toEqual({
      displayName: 'Ana Silva',
      phoneNumber: '+351 912 345 678',
      coarseLocation: 'Boavista'
    })
    expect(createCall.headers.Authorization).toBe('Bearer caregiver-token')
    expect(screen.getByRole('button', { name: 'Continuar para revisão' })).toBeDisabled()

    fireEvent.submit(screen.getByRole('form', { name: 'Adicionar contacto de emergência' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Indique o nome e o telefone do contacto')

    const contactForm = within(screen.getByRole('form', { name: 'Adicionar contacto de emergência' }))
    fireEvent.change(contactForm.getByLabelText('Nome do contacto'), { target: { value: 'João Silva' } })
    fireEvent.change(contactForm.getByLabelText('Telefone do contacto'), { target: { value: '+351 913 000 000' } })
    fireEvent.change(contactForm.getByLabelText('Relação (opcional)'), { target: { value: 'Filho' } })
    fireEvent.change(contactForm.getByLabelText('Email do contacto (opcional)'), { target: { value: 'joao@example.com' } })
    fireEvent.click(contactForm.getByRole('button', { name: 'Adicionar contacto' }))

    await screen.findByRole('link', { name: 'Ligar para João Silva' })
    expect(screen.getByRole('button', { name: 'Continuar para revisão' })).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Continuar para revisão' }))
    await screen.findByRole('heading', { name: 'Rever e concluir', level: 2 })
    const review = within(screen.getByRole('region', { name: 'Rever e concluir' }))
    expect(review.getByText('Ana Silva')).toBeInTheDocument()
    expect(review.getByText('Boavista')).toBeInTheDocument()
    expect(review.getByRole('link', { name: 'Ligar para João Silva' })).toHaveAttribute('href', 'tel:+351 913 000 000')

    fireEvent.click(screen.getByRole('button', { name: 'Concluir configuração' }))
    await screen.findByRole('heading', { name: 'Do que precisa agora?' })
    expect(window.location.hash).toBe('#/inicio')
    expect(screen.getByText('Um toque pesquisa na sua zona: Boavista.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ligar para João Silva' })).toBeInTheDocument()
  })

  it('pre-fills assisted setup for an existing profile, updates with PATCH and manages contacts', async () => {
    const calls = mockAssistedSetupBackend({ initialProfile: dashboardProfile })
    render(<App />)
    await loginAsCaregiver()
    await screen.findByText('Um toque pesquisa na sua zona: Boavista.')

    fireEvent.click(screen.getByRole('link', { name: 'A minha rede' }))
    fireEvent.click(await screen.findByRole('link', { name: /Configurar com ajuda de um familiar/i }))

    const section = await screen.findByRole('region', { name: 'Dados básicos do cuidador' })
    await waitFor(() => {
      expect(within(section).getByLabelText('Nome de apresentação')).toHaveValue('Ana')
    })
    expect(within(section).getByLabelText('Telefone de contacto')).toHaveValue('+351910000001')
    expect(within(section).getByLabelText('Zona aproximada')).toHaveValue('Boavista')

    fireEvent.change(within(section).getByLabelText('Zona aproximada'), { target: { value: 'Campanhã' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'O cuidador autoriza guardar estes dados na sua conta' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil e continuar' }))

    await screen.findByRole('heading', { name: 'Contactos de emergência', level: 2 })
    expect(calls.some((call) => call.method === 'POST' && call.url === '/api/v1/caregivers')).toBe(false)
    const patchCall = calls.find((call) => call.method === 'PATCH' && call.url === '/api/v1/caregivers/caregiver-1')
    expect(patchCall.body.coarseLocation).toBe('Campanhã')
    expect(screen.getByRole('link', { name: 'Ligar para João' })).toBeInTheDocument()

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Remover João' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Continuar para revisão' })).toBeDisabled()
    })
    expect(calls.some((call) => call.method === 'DELETE'
      && call.url === '/api/v1/caregivers/caregiver-1/emergency-contacts/contact-1')).toBe(true)
    confirmSpy.mockRestore()

    fireEvent.click(screen.getByRole('button', { name: 'Voltar aos dados básicos' }))
    expect(basicProfileSection().getByLabelText('Zona aproximada')).toHaveValue('Campanhã')
  })

  it('recovers from a profile conflict by updating the caregiver existing profile', async () => {
    const existing = { ...dashboardProfile, id: 'caregiver-1' }
    const calls = mockAssistedSetupBackend({
      initialProfile: null,
      profileResponses: {
        getMe: (current) => current
          ? { ok: true, json: async () => current }
          : { ok: false, status: 404, json: async () => ({}) },
        postProfile: () => ({ ok: false, status: 409, json: async () => ({}) })
      }
    })
    // Simulate a profile that already exists on the server although /me initially returned 404.
    let meLoads = 0
    const baseFetch = global.fetch
    global.fetch = vi.fn((url, options) => {
      if (url === '/api/v1/caregivers/me' && !options?.method) {
        meLoads += 1
        if (meLoads === 1) return Promise.resolve({ ok: false, status: 404, json: async () => ({}) })
        return Promise.resolve({ ok: true, json: async () => existing })
      }
      return baseFetch(url, options)
    })

    render(<App />)
    await loginAsCaregiver()
    fireEvent.click(screen.getByRole('link', { name: 'Abrir configuração acompanhada' }))
    await screen.findByRole('region', { name: 'Dados básicos do cuidador' })

    fireEvent.change(basicProfileSection().getByLabelText('Nome de apresentação'), { target: { value: 'Ana' } })
    fireEvent.change(basicProfileSection().getByLabelText('Telefone de contacto'), { target: { value: '+351910000001' } })
    fireEvent.change(basicProfileSection().getByLabelText('Zona aproximada'), { target: { value: 'Boavista' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'O cuidador autoriza guardar estes dados na sua conta' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil e continuar' }))

    await screen.findByRole('heading', { name: 'Contactos de emergência', level: 2 })
    const patchCall = calls.find((call) => call.method === 'PATCH')
    expect(patchCall?.url).toBe('/api/v1/caregivers/caregiver-1')
  })

  it('shows backend validation and authorization errors without advancing the wizard', async () => {
    let failureStatus = 400
    const calls = mockAssistedSetupBackend({
      profileResponses: {
        postProfile: () => ({ ok: false, status: failureStatus, json: async () => ({}) })
      }
    })
    render(<App />)
    await loginAsCaregiver()
    fireEvent.click(screen.getByRole('link', { name: 'Abrir configuração acompanhada' }))
    await screen.findByRole('region', { name: 'Dados básicos do cuidador' })

    fireEvent.change(basicProfileSection().getByLabelText('Nome de apresentação'), { target: { value: 'Ana' } })
    fireEvent.change(basicProfileSection().getByLabelText('Telefone de contacto'), { target: { value: '123' } })
    fireEvent.change(basicProfileSection().getByLabelText('Zona aproximada'), { target: { value: 'Boavista' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'O cuidador autoriza guardar estes dados na sua conta' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil e continuar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Verifique os dados introduzidos')
    expect(screen.getByRole('region', { name: 'Dados básicos do cuidador' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Contactos de emergência' })).not.toBeInTheDocument()

    failureStatus = 403
    fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil e continuar' }))
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Não tem permissão para alterar este perfil')
    })
    expect(calls.filter((call) => call.method === 'POST' && call.url === '/api/v1/caregivers')).toHaveLength(2)
  })

  it('does not expose assisted setup to anonymous users or non-caregiver roles', async () => {
    window.history.replaceState({}, '', '/#/configuracao-acompanhada')
    render(<App />)
    await waitFor(() => {
      expect(within(document.getElementById('view-assisted-setup'))
        .getByText('Inicie sessão com uma conta autorizada para aceder a esta ferramenta.')).toBeInTheDocument()
    })
    expect(document.querySelector('#view-assisted-setup input')).toBeNull()
    cleanup()
    window.history.replaceState({}, '', '/')

    global.fetch = vi.fn((url) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'member-token', role: 'SUPPORT_MEMBER', permissions: [] })
        })
      }
      if (url === '/api/v1/support-requests/assigned') {
        return Promise.resolve({ ok: true, json: async () => [] })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rui@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await screen.findByRole('heading', { name: 'Pedidos para si' })

    await act(async () => {
      window.location.hash = '#/configuracao-acompanhada'
    })
    await waitFor(() => {
      expect(within(document.getElementById('view-assisted-setup'))
        .getByText('Inicie sessão com uma conta autorizada para aceder a esta ferramenta.')).toBeInTheDocument()
    })
    expect(document.querySelector('#view-assisted-setup input')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Abrir configuração acompanhada' })).not.toBeInTheDocument()
    expect(global.fetch.mock.calls.some(([url]) => url.startsWith('/api/v1/caregivers'))).toBe(false)
  })

  it('lets a volunteer register their district, support types, and toggle notifications', async () => {
    const savedProfile = {
      id: 'vol-1',
      district: 'MADEIRA',
      districtLabel: 'Região Autónoma da Madeira',
      supportTypes: ['COMPANIONSHIP', 'SHOPPING'],
      notificationsEnabled: true,
      vettingStatus: 'PENDING',
      eligibleForRequests: false
    }
    const updatedProfile = {
      ...savedProfile,
      notificationsEnabled: false
    }

    global.fetch = vi.fn((url, options = {}) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'vol-token', role: 'VOLUNTEER', permissions: ['MANAGE_VOLUNTEER_PROFILE'] })
        })
      }
      if (url === '/api/v1/auth/me') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: 'user-vol', email: 'ines@example.com', role: 'VOLUNTEER', permissions: ['MANAGE_VOLUNTEER_PROFILE'] })
        })
      }
      if (url === '/api/v1/volunteers/me') {
        return Promise.resolve({ ok: false, status: 404, json: async () => ({}) })
      }
      if (url === '/api/v1/volunteers/me/accepted-requests') {
        return Promise.resolve({ ok: true, json: async () => [] })
      }
      if (url === '/api/v1/volunteers/me/inbox') {
        return Promise.resolve({ ok: true, json: async () => ({ newRequests: 0, requests: [] }) })
      }
      if (url === '/api/v1/volunteers' && options.method === 'POST') {
        return Promise.resolve({ ok: true, status: 201, json: async () => savedProfile })
      }
      if (url === '/api/v1/volunteers/vol-1' && options.method === 'PATCH') {
        return Promise.resolve({ ok: true, status: 200, json: async () => updatedProfile })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await screen.findByText('Farmácia da Boavista')

    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ines@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('heading', { name: 'Preferências de voluntariado' })).toBeInTheDocument()

    const districtSelect = screen.getByLabelText(/distrito ou região autónoma/i)
    expect(districtSelect.querySelectorAll('option')).toHaveLength(20)
    fireEvent.change(districtSelect, { target: { value: 'MADEIRA' } })
    fireEvent.click(screen.getByLabelText('Companhia'))
    fireEvent.click(screen.getByLabelText('Compras'))
    fireEvent.click(screen.getByRole('button', { name: /guardar perfil de voluntário/i }))

    expect(await screen.findByText(/perfil de voluntário guardado com notificações ativas/i)).toBeInTheDocument()
    expect(screen.getByTestId('volunteer-vetting-status')).toHaveTextContent('Validação pendente')

    fireEvent.click(screen.getByLabelText(/ativar notificações de voluntariado/i))
    fireEvent.click(screen.getByRole('button', { name: /guardar perfil de voluntário/i }))

    expect(await screen.findByText(/notificações estão desativadas/i)).toBeInTheDocument()
  })

  describe('service closure notifications (US32)', () => {
    const followedService = {
      serviceId: 'service-1',
      name: 'Farmácia Central',
      type: 'PHARMACY',
      coarseLocation: 'Boavista',
      currentStatus: 'OPEN',
      contactPhone: '+351220000001',
      verified: true,
      expired: false,
      reliedSince: '2026-12-20T10:00:00Z'
    }

    const closureAlert = {
      id: 'alert-1',
      serviceId: 'service-1',
      serviceName: 'Farmácia Central',
      serviceType: 'PHARMACY',
      coarseLocation: 'Boavista',
      message: 'O serviço Farmácia Central em Boavista encerrou. Planeie uma alternativa e confirme os detalhes na plataforma.',
      notification: { status: 'SENT', attempts: 1 },
      createdAt: '2026-12-20T10:00:00Z'
    }

    function setupServiceClosureFetch({
      initialRelied = [],
      closureNotifications = [],
      failFollowed = false,
      failClosure = false,
      failActionStatus = null
    } = {}) {
      let relied = [...initialRelied]
      const calls = []
      global.fetch = vi.fn((url, options = {}) => {
        const method = options.method ?? 'GET'
        calls.push({ method, url, headers: options.headers ?? {} })
        if (url === '/api/v1/auth/login') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ token: 'caregiver-token', role: 'CAREGIVER', permissions: [] })
          })
        }
        if (url === '/api/v1/caregivers/me') {
          return Promise.resolve({ ok: true, json: async () => dashboardProfile })
        }
        if (url === '/api/v1/support-requests') {
          return Promise.resolve({ ok: true, json: async () => [] })
        }
        if (url === '/api/v1/caregivers/me/relied-services' && method === 'GET') {
          return Promise.resolve(failFollowed
            ? { ok: false, status: 500, json: async () => ({}) }
            : { ok: true, json: async () => relied })
        }
        if (url === '/api/v1/caregivers/me/closure-notifications') {
          return Promise.resolve(failClosure
            ? { ok: false, status: 500, json: async () => ({}) }
            : { ok: true, json: async () => closureNotifications })
        }
        if (url.startsWith('/api/v1/caregivers/me/relied-services/') && method === 'PUT') {
          if (failActionStatus) {
            return Promise.resolve({ ok: false, status: failActionStatus, json: async () => ({}) })
          }
          const id = url.split('/').pop()
          const followed = {
            ...followedService,
            serviceId: id,
            name: services[0].name,
            reliedSince: '2026-12-21T10:00:00Z'
          }
          relied = [followed, ...relied.filter((item) => item.serviceId !== id)]
          return Promise.resolve({ ok: true, json: async () => followed })
        }
        if (url.startsWith('/api/v1/caregivers/me/relied-services/') && method === 'DELETE') {
          if (failActionStatus) {
            return Promise.resolve({ ok: false, status: failActionStatus, json: async () => ({}) })
          }
          const id = url.split('/').pop()
          relied = relied.filter((item) => item.serviceId !== id)
          return Promise.resolve({ ok: true, status: 204, json: async () => ({}) })
        }
        if (url.startsWith('/api/v1/services/')) {
          return Promise.resolve({ ok: true, json: async () => services[0] })
        }
        return Promise.resolve({ ok: true, json: async () => services })
      })
      return { calls, getRelied: () => relied }
    }

    async function loginAsCaregiverToDashboard() {
      render(<App />)
      await openLoginPage()
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } })
      fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
      fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
      await screen.findByRole('heading', { name: 'Do que precisa agora?' })
    }

    it('shows closure alerts and followed services on the dashboard and searches an alternative', async () => {
      const { calls } = setupServiceClosureFetch({
        initialRelied: [followedService],
        closureNotifications: [closureAlert]
      })
      await loginAsCaregiverToDashboard()

      const alerts = screen.getByRole('region', { name: 'Alertas de fecho' })
      expect(await within(alerts).findByText(closureAlert.message)).toBeInTheDocument()
      expect(within(alerts).getByText(/notificação enviada/i)).toBeInTheDocument()

      const followed = screen.getByRole('region', { name: 'Serviços que acompanho' })
      expect(await within(followed).findByText('Farmácia Central')).toBeInTheDocument()
      expect(within(followed).getByText('Aberto')).toBeInTheDocument()
      expect(within(followed).getByRole('link', { name: 'Ligar para Farmácia Central' }))
        .toHaveAttribute('href', 'tel:+351220000001')

      fireEvent.click(within(alerts).getByRole('button', { name: 'Procurar alternativa' }))
      await screen.findByRole('heading', { name: 'Serviços encontrados' })
      expect(calls.some((call) =>
        call.method === 'GET'
        && call.url === '/api/v1/services?type=PHARMACY&coarseLocation=Boavista&status=OPEN'
      )).toBe(true)
    })

    it('lets a caregiver follow and unfollow a service from the service details', async () => {
      const { calls } = setupServiceClosureFetch()
      await loginAsCaregiverToDashboard()

      fireEvent.click(screen.getByRole('link', { name: 'Encontrar serviços' }))
      const card = (await screen.findByRole('heading', { name: 'Farmácia da Boavista' })).closest('article')
      fireEvent.click(within(card).getByRole('button', { name: 'Ver detalhes' }))
      await screen.findByTestId('service-detail-source')
      const detail = screen.getByRole('article')

      fireEvent.click(within(detail).getByRole('button', { name: 'Avisar-me se este serviço fechar' }))
      expect(await within(detail).findByText(/vai ser avisado se este serviço fechar/i)).toBeInTheDocument()
      expect(calls.some((call) =>
        call.method === 'PUT'
        && call.url === `/api/v1/caregivers/me/relied-services/${services[0].id}`
        && call.headers.Authorization === 'Bearer caregiver-token'
      )).toBe(true)

      fireEvent.click(within(detail).getByRole('button', { name: 'Deixar de acompanhar' }))
      await waitFor(() => {
        expect(calls.some((call) =>
          call.method === 'DELETE'
          && call.url === `/api/v1/caregivers/me/relied-services/${services[0].id}`
          && call.headers.Authorization === 'Bearer caregiver-token'
        )).toBe(true)
      })
      expect(await within(detail).findByRole('button', { name: 'Avisar-me se este serviço fechar' })).toBeInTheDocument()
    })

    it('removes a followed service from the dashboard and refreshes closure alerts', async () => {
      const { calls } = setupServiceClosureFetch({
        initialRelied: [followedService],
        closureNotifications: []
      })
      await loginAsCaregiverToDashboard()

      const followed = screen.getByRole('region', { name: 'Serviços que acompanho' })
      expect(await within(followed).findByText('Farmácia Central')).toBeInTheDocument()
      const alertsBefore = calls.filter((call) => call.url === '/api/v1/caregivers/me/closure-notifications').length

      fireEvent.click(within(followed).getByRole('button', { name: 'Deixar de acompanhar' }))

      expect(await within(followed).findByText(/ainda não acompanha nenhum serviço/i)).toBeInTheDocument()
      expect(within(followed).getByRole('status')).toHaveTextContent(/deixou de acompanhar este serviço/i)
      await waitFor(() => {
        expect(calls.filter((call) => call.url === '/api/v1/caregivers/me/closure-notifications').length)
          .toBeGreaterThan(alertsBefore)
      })
    })

    it('shows retryable errors when followed services or closure alerts cannot be loaded', async () => {
      setupServiceClosureFetch({ failFollowed: true, failClosure: true })
      await loginAsCaregiverToDashboard()

      const alerts = screen.getByRole('region', { name: 'Alertas de fecho' })
      expect(await within(alerts).findByText('Não foi possível carregar os alertas de fecho.'))
        .toBeInTheDocument()
      expect(within(alerts).getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()

      const followed = screen.getByRole('region', { name: 'Serviços que acompanho' })
      expect(await within(followed).findByText('Não foi possível carregar os serviços que acompanha.'))
        .toBeInTheDocument()
      expect(within(followed).getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    })

    it('explains session permission errors when following or unfollowing is rejected', async () => {
      setupServiceClosureFetch({ initialRelied: [followedService], failActionStatus: 403 })
      await loginAsCaregiverToDashboard()

      const followed = screen.getByRole('region', { name: 'Serviços que acompanho' })
      expect(await within(followed).findByText('Farmácia Central')).toBeInTheDocument()
      fireEvent.click(within(followed).getByRole('button', { name: 'Deixar de acompanhar' }))
      expect(await within(followed).findByText(/sessão não permite alterar os serviços acompanhados/i))
        .toBeInTheDocument()

      fireEvent.click(screen.getByRole('link', { name: 'Encontrar serviços' }))
      const card = (await screen.findByRole('heading', { name: 'Farmácia da Boavista' })).closest('article')
      fireEvent.click(within(card).getByRole('button', { name: 'Ver detalhes' }))
      await screen.findByTestId('service-detail-source')
      const detail = screen.getByRole('article')
      fireEvent.click(within(detail).getByRole('button', { name: 'Avisar-me se este serviço fechar' }))
      expect(await within(detail).findByText(/sessão não permite acompanhar serviços/i)).toBeInTheDocument()
    })
  })

  it('shows the volunteer inbox counter and coarse request list without caregiver details', async () => {
    const volunteerProfile = {
      id: 'vol-1',
      district: 'PORTO',
      districtLabel: 'Porto',
      supportTypes: ['SHOPPING', 'TRANSPORT'],
      notificationsEnabled: true,
      vettingStatus: 'APPROVED',
      eligibleForRequests: true
    }
    const inboxPayload = {
      newRequests: 2,
      requests: [
        {
          id: 'request-1',
          supportType: 'SHOPPING',
          district: 'PORTO',
          districtLabel: 'Porto',
          neededAt: '2027-12-05T10:00:00Z',
          createdAt: '2027-12-01T09:00:00Z',
          caregiverName: 'Ana Silva',
          address: 'Rua Secreta 1'
        },
        {
          id: 'request-2',
          supportType: 'TRANSPORT',
          district: 'LISBOA',
          districtLabel: 'Lisboa',
          neededAt: '2027-12-06T15:30:00Z',
          createdAt: '2027-12-01T09:30:00Z'
        }
      ]
    }

    global.fetch = vi.fn((url) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'vol-token', role: 'VOLUNTEER', permissions: ['MANAGE_VOLUNTEER_PROFILE'] })
        })
      }
      if (url === '/api/v1/auth/me') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: 'user-vol', email: 'ines@example.com', role: 'VOLUNTEER', permissions: ['MANAGE_VOLUNTEER_PROFILE'] })
        })
      }
      if (url === '/api/v1/volunteers/me') {
        return Promise.resolve({ ok: true, json: async () => volunteerProfile })
      }
      if (url === '/api/v1/volunteers/me/accepted-requests') {
        return Promise.resolve({ ok: true, json: async () => [] })
      }
      if (url === '/api/v1/volunteers/me/inbox') {
        return Promise.resolve({ ok: true, json: async () => inboxPayload })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await screen.findByText('Farmácia da Boavista')
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ines@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    const inboxSection = await screen.findByRole('region', { name: 'Pedidos de apoio disponíveis' })
    expect(await within(inboxSection).findByTestId('volunteer-inbox-counter'))
      .toHaveTextContent('2 pedidos novos')
    const items = within(inboxSection).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Tipo de apoio: Compras')
    expect(items[0]).toHaveTextContent('Distrito: Porto')
    expect(items[1]).toHaveTextContent('Tipo de apoio: Transporte')
    expect(items[1]).toHaveTextContent('Distrito: Lisboa')
    const expectedDate = new Date('2027-12-05T10:00:00Z').toLocaleString('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
    expect(items[0]).toHaveTextContent(expectedDate)
    expect(inboxSection).not.toHaveTextContent('Ana Silva')
    expect(inboxSection).not.toHaveTextContent('Rua Secreta')
  })

  it('reloads the volunteer inbox after preferences change', async () => {
    const profileOff = {
      id: 'vol-1',
      district: 'PORTO',
      supportTypes: ['SHOPPING'],
      notificationsEnabled: false,
      vettingStatus: 'APPROVED',
      eligibleForRequests: false
    }
    const profileOn = { ...profileOff, notificationsEnabled: true, eligibleForRequests: true }
    let inboxCalls = 0

    global.fetch = vi.fn((url, options = {}) => {
      if (url === '/api/v1/auth/login') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ token: 'vol-token', role: 'VOLUNTEER', permissions: ['MANAGE_VOLUNTEER_PROFILE'] })
        })
      }
      if (url === '/api/v1/auth/me') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: 'user-vol', email: 'ines@example.com', role: 'VOLUNTEER', permissions: ['MANAGE_VOLUNTEER_PROFILE'] })
        })
      }
      if (url === '/api/v1/volunteers/me') {
        return Promise.resolve({ ok: true, json: async () => profileOff })
      }
      if (url === '/api/v1/volunteers/me/accepted-requests') {
        return Promise.resolve({ ok: true, json: async () => [] })
      }
      if (url === '/api/v1/volunteers/me/inbox') {
        inboxCalls += 1
        return Promise.resolve({
          ok: true,
          json: async () => (inboxCalls === 1
            ? { newRequests: 0, requests: [] }
            : {
                newRequests: 1,
                requests: [{
                  id: 'request-1',
                  supportType: 'SHOPPING',
                  district: 'PORTO',
                  districtLabel: 'Porto',
                  neededAt: '2027-12-05T10:00:00Z'
                }]
              })
        })
      }
      if (url === '/api/v1/volunteers/vol-1' && options.method === 'PATCH') {
        return Promise.resolve({ ok: true, json: async () => profileOn })
      }
      return Promise.resolve({ ok: true, json: async () => services })
    })

    render(<App />)
    await screen.findByText('Farmácia da Boavista')
    await openLoginPage()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ines@example.com' } })
    fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    await screen.findByRole('heading', { name: 'Preferências de voluntariado' })
    expect(await screen.findByTestId('volunteer-inbox-counter')).toHaveTextContent('0 pedidos novos')

    fireEvent.click(screen.getByLabelText(/ativar notificações de voluntariado/i))
    fireEvent.click(screen.getByRole('button', { name: /guardar perfil de voluntário/i }))

    await waitFor(() => {
      expect(screen.getByTestId('volunteer-inbox-counter')).toHaveTextContent('1 pedido novo')
    })
    expect(await screen.findByText('Tipo de apoio: Compras')).toBeInTheDocument()
    expect(inboxCalls).toBe(2)
  })

  describe('accepting a volunteer request (US49)', () => {
    const openRequest = {
      id: 'request-1',
      supportType: 'SHOPPING',
      district: 'PORTO',
      districtLabel: 'Porto',
      neededAt: '2027-12-05T10:00:00Z'
    }
    const acceptedRequest = {
      ...openRequest,
      status: 'ACCEPTED',
      note: 'Saco pesado',
      caregiver: { displayName: 'Ana Silva', phoneNumber: '+351 910 000 001' }
    }

    async function openVolunteerArea({ acceptStatus = 200, accepted = [] } = {}) {
      let available = [openRequest]
      let mine = accepted
      global.fetch = vi.fn((url, options = {}) => {
        const reply = (body, status = 200) =>
          Promise.resolve({ ok: status < 400, status, json: async () => body })
        if (url === '/api/v1/auth/login') return reply({ token: 'vol-token', role: 'VOLUNTEER', permissions: [] })
        if (url === '/api/v1/auth/me') {
          return reply({ id: 'user-vol', email: 'ines@example.com', role: 'VOLUNTEER', permissions: [] })
        }
        if (url === '/api/v1/volunteers/me') {
          return reply({ id: 'vol-1', district: 'PORTO', supportTypes: ['SHOPPING'], notificationsEnabled: true, vettingStatus: 'APPROVED' })
        }
        if (url === '/api/v1/volunteers/me/inbox') return reply({ newRequests: available.length, requests: available })
        if (url === '/api/v1/volunteers/me/accepted-requests') return reply(mine)
        if (url === '/api/v1/volunteers/me/inbox/request-1/accept' && options.method === 'PATCH') {
          if (acceptStatus === 200) mine = [acceptedRequest]
          if (acceptStatus === 200 || acceptStatus === 409) available = []
          return reply(acceptStatus === 200 ? acceptedRequest : {}, acceptStatus)
        }
        return reply(services)
      })
      render(<App />)
      await screen.findByText('Farmácia da Boavista')
      await openLoginPage()
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ines@example.com' } })
      fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
      fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    }

    const acceptCalls = () => global.fetch.mock.calls.filter(([url]) => url.endsWith('/accept'))

    it('shows the caregiver contact only after accepting', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
      await openVolunteerArea()
      const button = await screen.findByRole('button', { name: 'Aceitar pedido' })
      expect(screen.queryByText(/Ana Silva/)).not.toBeInTheDocument()

      fireEvent.click(button)

      expect(confirm).toHaveBeenCalledWith(expect.stringContaining('nome e telefone serão mostrados'))
      const section = await screen.findByRole('region', { name: 'Pedidos que aceitou' })
      expect(section).toHaveTextContent('Ana Silva')
      expect(section).toHaveTextContent('Nota: Saco pesado')
      expect(within(section).getByRole('link', { name: 'Ligar a Ana Silva' })).toHaveAttribute('href', 'tel:+351910000001')
      expect(screen.getByText(/Pedido aceite/)).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Aceitar pedido' })).not.toBeInTheDocument())
    })

    it('sends nothing when the volunteer does not confirm', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(false)
      await openVolunteerArea()
      fireEvent.click(await screen.findByRole('button', { name: 'Aceitar pedido' }))
      expect(acceptCalls()).toHaveLength(0)
    })

    it('refreshes the list when someone else was faster', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      await openVolunteerArea({ acceptStatus: 409 })
      fireEvent.click(await screen.findByRole('button', { name: 'Aceitar pedido' }))
      expect(await screen.findByText(/já não está disponível/)).toBeInTheDocument()
      await waitFor(() => expect(screen.getByTestId('volunteer-inbox-counter')).toHaveTextContent('0 pedidos novos'))
    })

    it('asks for a name and phone when the profile has none', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      await openVolunteerArea({ acceptStatus: 422 })
      fireEvent.click(await screen.findByRole('button', { name: 'Aceitar pedido' }))
      expect(await screen.findByText(/Indique o seu nome e telefone/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Aceitar pedido' })).toBeEnabled()
    })

    it('tells the volunteer when the caregiver cancelled', async () => {
      await openVolunteerArea({ accepted: [{ ...openRequest, id: 'request-2', status: 'CANCELLED' }] })
      const section = await screen.findByRole('region', { name: 'Pedidos que aceitou' })
      expect(section).toHaveTextContent('Não precisa de comparecer')
      expect(within(section).queryByRole('link')).not.toBeInTheDocument()
    })
  })

  describe('requesting support from volunteers', () => {
    const neededAt = '2027-12-05T10:00'
    const volunteerRequest = {
      id: 'request-v1',
      audience: 'VOLUNTEERS',
      district: 'PORTO',
      note: 'Saco pesado',
      recipientContactId: null,
      taskCategory: 'SHOPPING',
      coarseLocation: 'Porto',
      neededAt: '2027-12-05T10:00:00Z',
      status: 'OPEN',
      notification: null
    }

    function mockApi(createResponse, initialRequests = []) {
      const submitted = []
      global.fetch = vi.fn((url, options = {}) => {
        if (url === '/api/v1/auth/login') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ token: 'caregiver-token', role: 'CAREGIVER', permissions: [] })
          })
        }
        if (url === '/api/v1/caregivers/me') {
          return Promise.resolve({ ok: true, json: async () => ({ ...dashboardProfile, emergencyContacts: [] }) })
        }
        if (url === '/api/v1/support-requests/volunteers') {
          submitted.push(JSON.parse(options.body))
          return Promise.resolve(createResponse)
        }
        if (url === '/api/v1/support-requests') {
          return Promise.resolve({ ok: true, json: async () => initialRequests })
        }
        if (url === '/api/v1/support-requests/request-v1/cancel') {
          return Promise.resolve({ ok: true, json: async () => ({ ...volunteerRequest, status: 'CANCELLED' }) })
        }
        return Promise.resolve({ ok: true, json: async () => services })
      })
      return submitted
    }

    async function openVolunteerForm() {
      await loginAsCaregiverToDashboard()
      await openNetworkPage()
      return screen.findByRole('form', { name: 'Pedir apoio a voluntários' })
    }

    function fillAndSubmit(form, note = '') {
      fireEvent.change(within(form).getByLabelText('Distrito'), { target: { value: 'PORTO' } })
      fireEvent.change(within(form).getByLabelText('Tipo de apoio'), { target: { value: 'SHOPPING' } })
      fireEvent.change(within(form).getByLabelText('Data e hora'), { target: { value: neededAt } })
      fireEvent.change(within(form).getByLabelText('Nota curta (opcional)'), { target: { value: note } })
      fireEvent.click(within(form).getByRole('button', { name: 'Criar pedido a voluntários' }))
    }

    it('offers only coarse fields and the emergency notice, even without emergency contacts', async () => {
      mockApi({ ok: true, json: async () => volunteerRequest })
      const form = await openVolunteerForm()

      expect(within(form).getByText('Em caso de emergência ligue 112')).toBeVisible()
      expect(within(form).getByLabelText('Distrito').querySelectorAll('option')).toHaveLength(21)
      expect(within(form).getByLabelText('Tipo de apoio').querySelectorAll('option')).toHaveLength(7)
      expect(within(form).getByLabelText('Nota curta (opcional)')).toHaveAttribute('maxLength', '200')
      expect(within(form).getByText(/Não inclua dados de saúde nem dados pessoais/)).toBeInTheDocument()
      expect(form.querySelectorAll('input[type="file"]')).toHaveLength(0)
      expect(form.querySelectorAll('input, select, textarea')).toHaveLength(4)
      expect(within(form).getByRole('button', { name: 'Criar pedido a voluntários' })).toBeEnabled()
    })

    it('creates an open request and offers service search when no volunteer is eligible', async () => {
      const submitted = mockApi({
        ok: true,
        status: 201,
        json: async () => ({ ...volunteerRequest, volunteerNotificationsQueued: 0 })
      })
      const form = await openVolunteerForm()

      fillAndSubmit(form, '  Saco pesado  ')

      expect(await within(form).findByRole('status')).toHaveTextContent(
        'Não há voluntários elegíveis para este pedido neste momento.'
      )
      expect(within(form).getByRole('link', { name: 'diretório de serviços' }))
        .toHaveAttribute('href', '#/servicos')
      expect(submitted).toEqual([{
        district: 'PORTO',
        supportType: 'SHOPPING',
        neededAt: new Date(neededAt).toISOString(),
        note: 'Saco pesado'
      }])
    })

    it('confirms notifications are queued for matching volunteers', async () => {
      mockApi({
        ok: true,
        status: 201,
        json: async () => ({ ...volunteerRequest, volunteerNotificationsQueued: 2 })
      })
      const form = await openVolunteerForm()

      fillAndSubmit(form)

      expect(await within(form).findByRole('status')).toHaveTextContent(
        'Foi criada uma notificação para cada um dos 2 voluntários elegíveis.'
      )
      expect(within(form).queryByRole('link', { name: 'diretório de serviços' })).not.toBeInTheDocument()
    })

    it('shows a volunteer request on the dashboard and cancels it without a notification message', async () => {
      mockApi({ ok: true, json: async () => volunteerRequest }, [volunteerRequest])
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      await loginAsCaregiverToDashboard()
      const section = screen.getByRole('region', { name: 'Os meus pedidos de apoio' })

      expect(await within(section).findByText('Aberto')).toBeInTheDocument()
      expect(within(section).getByText('Compras')).toBeInTheDocument()
      expect(within(section).getByText('Pedido a voluntários')).toBeInTheDocument()
      expect(within(section).getByText('Nota: Saco pesado')).toBeInTheDocument()
      expect(section).not.toHaveTextContent(/notifica/i)

      fireEvent.click(within(section).getByRole('button', { name: 'Cancelar pedido' }))

      expect(await within(section).findByText('Cancelado')).toBeInTheDocument()
      expect(within(section).getByRole('status')).toHaveTextContent(/^Pedido cancelado\.$/)
    })

    it.each([
      [409, /limite de 3 pedidos abertos a voluntários\. Cancele um .* aguarde que expire/],
      [400, /Confirme o distrito, o tipo de apoio, a data e hora/],
      [401, /Inicie sessão novamente como cuidador/],
      [403, /Inicie sessão novamente como cuidador/],
      [500, /Não foi possível criar o pedido a voluntários\. Tente novamente\./]
    ])('explains a rejected request by HTTP status %i and keeps the input', async (httpStatus, message) => {
      mockApi({ ok: false, status: httpStatus, json: async () => ({ detail: 'server text' }) })
      const form = await openVolunteerForm()

      fillAndSubmit(form, 'Saco pesado')

      expect(await within(form).findByRole('alert')).toHaveTextContent(message)
      expect(within(form).getByLabelText('Nota curta (opcional)')).toHaveValue('Saco pesado')
      expect(within(form).queryByRole('status')).not.toBeInTheDocument()
    })
  })

  // jsdom does no layout: these cover structure and behaviour, not how the views look on a phone.
  describe('assistant and provider views on mobile (US44)', () => {
    const answer = {
      answer: 'Encontrei 2 resultados para farmácias.',
      services: [
        services[0],
        { ...services[0], id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', name: 'Farmácia sem telefone', contactPhone: '' }
      ],
      isFallback: false,
      limitations: ['A disponibilidade em tempo real não é garantida.']
    }

    afterEach(() => {
      delete Element.prototype.scrollIntoView
    })

    async function ask(response) {
      global.fetch = vi.fn((url) => (
        url === '/api/v1/ai/navigate'
          ? Promise.resolve(response)
          : Promise.resolve({ ok: true, json: async () => services })
      ))
      render(<App />)
      await openAssistantPage()
      fireEvent.change(screen.getByLabelText('Qual é a sua necessidade?'), { target: { value: 'farmácias' } })
      fireEvent.click(screen.getByRole('button', { name: 'Procurar ajuda' }))
    }

    function pinInputBar() {
      const original = window.getComputedStyle.bind(window)
      vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => (
        element.dataset?.testid === 'assistant-input-bar' ? { position: 'fixed' } : original(element, pseudo)
      ))
    }

    it('keeps the question and its button together in the input bar, only in the assistant view', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => services })
      render(<App />)
      await openAssistantPage()

      const bar = screen.getByTestId('assistant-input-bar')
      expect(within(bar).getByRole('textbox', { name: 'Qual é a sua necessidade?' })).toBeInTheDocument()
      expect(within(bar).getByRole('button', { name: 'Procurar ajuda' })).toHaveAttribute('type', 'submit')
      expect(bar).toBeVisible()

      fireEvent.click(screen.getByRole('link', { name: 'Encontrar serviços' }))
      await waitFor(() => expect(bar).not.toBeVisible())
    })

    it('offers a call action only for the answered services that have a phone number', async () => {
      await ask({ ok: true, json: async () => answer })

      const withPhone = (await screen.findByText('Farmácia da Boavista', { selector: 'li > span' })).closest('li')
      expect(within(withPhone).getByRole('link', { name: 'Ligar para Farmácia da Boavista' }))
        .toHaveAttribute('href', 'tel:+351220000001')
      const withoutPhone = screen.getByText('Farmácia sem telefone').closest('li')
      expect(within(withoutPhone).queryByRole('link')).not.toBeInTheDocument()
      expect(within(withoutPhone).getByText('Contacto telefónico indisponível.')).toBeInTheDocument()
    })

    it.each([
      ['answer', { ok: true, json: async () => answer }, 'Encontrei 2 resultados para farmácias.'],
      ['error', { ok: false, json: async () => ({}) }, 'O assistente está temporariamente indisponível.']
    ])('brings a new %s into view when the input bar is pinned to the bottom', async (_, response, text) => {
      Element.prototype.scrollIntoView = vi.fn()
      pinInputBar()
      await ask(response)

      await screen.findByText(text)
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
    })

    it('does not move the page when the input bar is in the normal flow', async () => {
      Element.prototype.scrollIntoView = vi.fn()
      await ask({ ok: true, json: async () => answer })

      await screen.findByText(answer.answer)
      expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
    })

    it('lets a provider change the status of a service', async () => {
      const saves = []
      global.fetch = vi.fn((url, options = {}) => {
        if (url === '/api/v1/auth/login') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ token: 'provider-token', role: 'PROVIDER', permissions: [] })
          })
        }
        if (url.endsWith('/provider-status')) {
          saves.push(JSON.parse(options.body))
          return Promise.resolve({ ok: true, json: async () => ({ ...services[0], currentStatus: 'CLOSED' }) })
        }
        return Promise.resolve({ ok: true, json: async () => [services[0]] })
      })
      render(<App />)
      await openLoginPage()
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sofia@example.com' } })
      fireEvent.change(screen.getByLabelText('Palavra-passe'), { target: { value: 'password' } })
      fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

      fireEvent.change(await screen.findByLabelText('Estado de funcionamento'), { target: { value: 'CLOSED' } })
      fireEvent.change(screen.getByLabelText('Informação válida até'), { target: { value: '2999-01-01T10:00' } })
      fireEvent.click(screen.getByRole('button', { name: 'Guardar estado oficial' }))

      expect(await screen.findByText('Farmácia da Boavista: estado oficial guardado.')).toBeInTheDocument()
      expect(saves).toHaveLength(1)
      expect(saves[0].status).toBe('CLOSED')
    })
  })

  // jsdom does no layout: how the forms look on a phone is covered by e2e/mobile-forms.spec.js.
  describe('forms and dashboard on mobile (US43)', () => {
    const keyboardInset = () => document.documentElement.style.getPropertyValue('--keyboard-inset')

    function stubVisualViewport(values) {
      const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 }, values)
      vi.stubGlobal('visualViewport', viewport)
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800)
      return (next, type = 'resize') => {
        Object.assign(viewport, next)
        viewport.dispatchEvent(new Event(type))
      }
    }

    beforeEach(() => {
      global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => services })
    })

    afterEach(() => {
      cleanup()
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    })

    it('publishes the height covered by the keyboard and clears it when the keyboard closes', async () => {
      const change = stubVisualViewport()
      const { unmount } = render(<App />)
      await screen.findByText('Farmácia da Boavista')
      expect(keyboardInset()).toBe('0px')

      change({ height: 500 })
      expect(keyboardInset()).toBe('300px')
      change({ offsetTop: 120 }, 'scroll')
      expect(keyboardInset()).toBe('180px')
      change({ height: 800, offsetTop: 0 })
      expect(keyboardInset()).toBe('0px')

      unmount()
      expect(keyboardInset()).toBe('')
      change({ height: 500 })
      expect(keyboardInset()).toBe('')
    })

    it('does not mistake zooming in, or a page already resized, for a keyboard', async () => {
      const change = stubVisualViewport()
      render(<App />)
      await screen.findByText('Farmácia da Boavista')

      change({ height: 400, scale: 2 })
      expect(keyboardInset()).toBe('0px')
      change({ height: 810, scale: 1 })
      expect(keyboardInset()).toBe('0px')
    })

    it('works in a browser without the visual viewport API', async () => {
      vi.stubGlobal('visualViewport', undefined)
      render(<App />)
      expect(await screen.findByText('Farmácia da Boavista')).toBeInTheDocument()
      expect(keyboardInset()).toBe('')
    })

    it('pins the submit button of every caregiver form within its own form', async () => {
      await openDashboard({ profile: dashboardProfile })
      await openNetworkPage()

      for (const name of ['Atualizar perfil', 'Adicionar pessoa', 'Adicionar contacto', 'Enviar pedido de apoio']) {
        const button = screen.getByRole('button', { name })
        const bar = button.closest('.submit-bar')
        expect(bar).not.toBeNull()
        expect(bar.parentElement).toBe(button.form)
      }
    })

    it('keeps the cancel action next to the submit button while editing a contact', async () => {
      await openDashboard({ profile: dashboardProfile })
      await openNetworkPage()
      fireEvent.click(screen.getByRole('button', { name: 'Editar' }))

      const bar = screen.getByRole('button', { name: 'Guardar alterações' }).closest('.submit-bar')
      fireEvent.click(within(bar).getByRole('button', { name: 'Cancelar' }))
      expect(screen.getByRole('button', { name: 'Adicionar contacto' })).toBeInTheDocument()
    })
  })
})
