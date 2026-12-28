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
    await screen.findByText('Fonte comunitária (não verificada)')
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

    expect(await screen.findByText('Fonte comunitária (não verificada)')).toBeInTheDocument()
    expect(screen.queryByTestId('organisation-public-details')).not.toBeInTheDocument()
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
    fireEvent.change(within(requestForm).getByLabelText('A quem pedir apoio?'), {
      target: { value: 'contact-1' }
    })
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
    fireEvent.click(screen.getByRole('button', { name: 'Guardar estado oficial' }))

    expect(await screen.findByText(/estado oficial guardado/)).toBeInTheDocument()
    expect(submitted.accessibilityTags).toEqual(['wheelchair_accessible', 'hearing_assistance'])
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
})
