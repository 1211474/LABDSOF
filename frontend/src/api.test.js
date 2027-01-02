import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  assignProviderOrganisation,
  askNavigator,
  cancelSupportRequest,
  createSupportRequest,
  createVolunteerProfile,
  createVolunteerSupportRequest,
  fetchAdminOrganisations,
  fetchClosureNotifications,
  fetchReliedServices,
  fetchSupportRequests,
  fetchAccessGrants,
  fetchAdminProviders,
  fetchSharedProfile,
  fetchSharedProfiles,
  grantProfileAccess,
  relyOnService,
  removeCareRecipient,
  revokeProfileAccess,
  unrelyOnService,
  fetchServiceAudit,
  acceptVolunteerRequest,
  fetchAcceptedVolunteerRequests,
  fetchVolunteerInbox,
  fetchVolunteerProfile,
  setOrganisationVerification,
  removeProviderServiceInformation,
  submitCommunityReport,
  updateOrganisationDetails,
  updateProviderServiceStatus,
  updateVolunteerProfile
} from './api'

describe('askNavigator', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('aborts a stalled request and reports a timeout', async () => {
    vi.useFakeTimers()
    global.fetch = vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
    }))

    const request = askNavigator('farmácias')
    const assertion = expect(request).rejects.toThrow('O assistente demorou demasiado tempo a responder.')
    await vi.advanceTimersByTimeAsync(8000)
    await assertion
    expect(global.fetch.mock.calls[0][1].signal.aborted).toBe(true)
  })

  it('reports network errors instead of exposing a browser error', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(askNavigator('farmácias'))
      .rejects.toThrow('Não foi possível obter uma resposta do assistente.')
  })

  it('rejects a response without an answer', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) })
    await expect(askNavigator('farmácias'))
      .rejects.toThrow('O assistente devolveu uma resposta inválida.')
  })
})

describe('authenticated API requests', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  describe('createSupportRequest', () => {
    afterEach(() => {
      vi.restoreAllMocks()
      window.localStorage.clear()
    })

    it('submits the minimal support request fields with the caregiver token', async () => {
      window.localStorage.setItem('carebnb.token', 'caregiver-token')
      const request = {
        recipientContactId: 'contact-1',
        taskCategory: 'MEAL_PREPARATION',
        coarseLocation: 'Boavista',
        neededAt: '2026-12-05T10:00:00.000Z'
      }
      const responseBody = {
        id: 'request-1',
        status: 'CREATED',
        notification: { status: 'PENDING', attempts: 0 }
      }
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => responseBody
      })

      await expect(createSupportRequest(request)).resolves.toEqual(responseBody)
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/v1/support-requests',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer caregiver-token'
          },
          body: JSON.stringify(request)
        })
      )
    })

    it('surfaces errors returned by the support request API', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ detail: 'Contacto de apoio não encontrado' })
      })

      await expect(createSupportRequest({})).rejects.toThrow('Contacto de apoio não encontrado')
    })
  })

  describe('createVolunteerSupportRequest', () => {
    afterEach(() => {
      vi.restoreAllMocks()
      window.localStorage.clear()
    })

    const request = {
      district: 'PORTO',
      supportType: 'SHOPPING',
      neededAt: '2026-12-05T10:00:00.000Z',
      note: null
    }

    it('submits the volunteer request with the caregiver token', async () => {
      window.localStorage.setItem('carebnb.token', 'caregiver-token')
      const responseBody = { id: 'request-1', status: 'OPEN', audience: 'VOLUNTEERS' }
      global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => responseBody })

      await expect(createVolunteerSupportRequest(request)).resolves.toEqual(responseBody)
      expect(global.fetch).toHaveBeenCalledWith('/api/v1/support-requests/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer caregiver-token' },
        body: JSON.stringify(request)
      })
    })

    it('keeps the HTTP status of a rejected request', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({}) })

      await expect(createVolunteerSupportRequest(request)).rejects.toMatchObject({ status: 409 })
    })
  })

  describe('fetchSupportRequests', () => {
    afterEach(() => {
      vi.restoreAllMocks()
      window.localStorage.clear()
    })

    it('loads the authenticated caregiver support requests with their latest status', async () => {
      window.localStorage.setItem('carebnb.token', 'caregiver-token')
      const requests = [{
        id: 'request-1',
        status: 'ACCEPTED',
        notification: { status: 'SENT', attempts: 1 }
      }]
      global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => requests })

      await expect(fetchSupportRequests()).resolves.toEqual(requests)
      expect(global.fetch).toHaveBeenCalledWith('/api/v1/support-requests', {
        headers: { Authorization: 'Bearer caregiver-token' }
      })
    })

    it('surfaces authorization errors when requests for another caregiver are requested', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({ detail: 'Pedido de apoio não encontrado' })
      })

      await expect(fetchSupportRequests()).rejects.toMatchObject({
        message: 'Pedido de apoio não encontrado',
        status: 404
      })
    })
  })

  describe('cancelSupportRequest', () => {
    afterEach(() => {
      vi.restoreAllMocks()
      window.localStorage.clear()
    })

    it('sends an authenticated PATCH to the cancel endpoint and returns the updated request', async () => {
      window.localStorage.setItem('carebnb.token', 'caregiver-token')
      const cancelled = { id: 'request-9', status: 'CANCELLED' }
      global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => cancelled })

      await expect(cancelSupportRequest('request-9')).resolves.toEqual(cancelled)
      expect(global.fetch).toHaveBeenCalledWith('/api/v1/support-requests/request-9/cancel', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer caregiver-token' }
      })
    })

    it('exposes the HTTP status and fallback message on conflict', async () => {
      window.localStorage.setItem('carebnb.token', 'caregiver-token')
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({})
      })

      await expect(cancelSupportRequest('request-9')).rejects.toMatchObject({
        message: 'Não foi possível cancelar o pedido de apoio.',
        status: 409
      })
    })
  })

  it('sends an authenticated verification update', async () => {
    window.localStorage.setItem('carebnb.token', 'admin-token')
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'org-1', verified: true })
    })

    await expect(setOrganisationVerification('org-1', true))
      .resolves.toEqual({ id: 'org-1', verified: true })
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/admin/organisations/org-1/verification',
      expect.objectContaining({
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token'
        },
        body: JSON.stringify({ verified: true })
      })
    )
  })

  it('surfaces authorization errors from the API', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ detail: 'Acesso proibido' })
    })

    await expect(setOrganisationVerification('org-1', true))
      .rejects.toThrow('Acesso proibido')
  })
})

describe('fetchAdminOrganisations', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('loads organisation details using the authenticated admin endpoint', async () => {
    window.localStorage.setItem('carebnb.token', 'admin-token')
    const organisations = [{ id: 'org-1', verified: false, officialEmail: 'contact@example.org' }]
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => organisations
    })

    await expect(fetchAdminOrganisations()).resolves.toEqual(organisations)
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/admin/organisations',
      { headers: { Authorization: 'Bearer admin-token' } }
    )
  })
})

describe('family access to a care profile', () => {
  afterEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('calls each endpoint as the signed-in user', async () => {
    window.localStorage.setItem('carebnb.token', 'caregiver-token')
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] })

    await fetchAccessGrants('c1')
    await grantProfileAccess('c1', 'rita@example.com')
    await revokeProfileAccess('c1', 'g1')
    await fetchSharedProfiles()
    await fetchSharedProfile('c1')

    expect(global.fetch.mock.calls.map(([url, options]) => [options.method ?? 'GET', url, options.body])).toEqual([
      ['GET', '/api/v1/caregivers/c1/access-grants', undefined],
      ['POST', '/api/v1/caregivers/c1/access-grants', '{"email":"rita@example.com"}'],
      ['DELETE', '/api/v1/caregivers/c1/access-grants/g1', undefined],
      ['GET', '/api/v1/caregivers/shared-with-me', undefined],
      ['GET', '/api/v1/caregivers/c1', undefined]
    ])
    expect(global.fetch.mock.calls.every(([, options]) => (
      options.headers.Authorization === 'Bearer caregiver-token'
    ))).toBe(true)
  })

  it('reports the status, also on removals, so revoked access can be recognised', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) })

    await expect(fetchSharedProfile('c1')).rejects.toMatchObject({ status: 403 })
    await expect(removeCareRecipient('c1', 'r1')).rejects.toMatchObject({ status: 403 })
  })
})

describe('submitCommunityReport', () => {
  it('sends only the category with the session token', async () => {
    window.localStorage.setItem('carebnb.token', 'caregiver-token')
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: 'service-1' }) })

    await expect(submitCommunityReport('service-1', 'CLOSED')).resolves.toEqual({ id: 'service-1' })
    expect(global.fetch).toHaveBeenCalledWith('/api/v1/services/service-1/community-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer caregiver-token' },
      body: JSON.stringify({ category: 'CLOSED' })
    })
  })

  it.each([[401, /sessão expirou/], [500, /não foi possível enviar/i]])('explains a %i error', async (status, message) => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status })
    await expect(submitCommunityReport('service-1', 'CLOSED')).rejects.toThrow(message)
  })
})

describe('provider service update', () => {
  afterEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('sends the validity period and reports the reason when it is rejected', async () => {
    window.localStorage.setItem('carebnb.token', 'provider-token')
    const update = { status: 'OPEN', validUntil: '2999-01-01T10:00:00.000Z' }
    global.fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'service-1', ...update }) })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ detail: 'A data de validade tem de ser no futuro.' })
      })

    await expect(updateProviderServiceStatus('service-1', update)).resolves.toMatchObject(update)
    expect(global.fetch).toHaveBeenCalledWith('/api/v1/services/service-1/provider-status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer provider-token' },
      body: JSON.stringify(update)
    })
    await expect(updateProviderServiceStatus('service-1', update))
      .rejects.toThrow('A data de validade tem de ser no futuro.')
  })
})

describe('provider information removal', () => {
  afterEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('removes one field and reports a failure', async () => {
    window.localStorage.setItem('carebnb.token', 'provider-token')
    global.fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'service-1', operatingHours: null }) })
      .mockResolvedValueOnce({ ok: false, json: async () => ({}) })

    await expect(removeProviderServiceInformation('service-1', 'OPERATING_HOURS'))
      .resolves.toEqual({ id: 'service-1', operatingHours: null })
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/services/service-1/provider-information?fields=OPERATING_HOURS',
      { method: 'DELETE', headers: { Authorization: 'Bearer provider-token' } }
    )
    await expect(removeProviderServiceInformation('service-1', 'STATUS'))
      .rejects.toThrow('Não foi possível remover a informação.')
  })
})

describe('provider organisation assignment', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('loads providers and assigns one to an organisation using the admin token', async () => {
    window.localStorage.setItem('carebnb.token', 'admin-token')
    const providers = [{ id: 'provider-1', email: 'provider@example.org', organisationId: null }]
    const assignedProvider = {
      id: 'provider-1',
      email: 'provider@example.org',
      organisationId: 'org-1',
      organisationName: 'Community Centre',
      organisationVerified: true
    }
    global.fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => providers })
      .mockResolvedValueOnce({ ok: true, json: async () => assignedProvider })

    await expect(fetchAdminProviders()).resolves.toEqual(providers)
    await expect(assignProviderOrganisation('provider-1', 'org-1')).resolves.toEqual(assignedProvider)
    expect(global.fetch).toHaveBeenNthCalledWith(1, '/api/v1/admin/providers', {
      headers: { Authorization: 'Bearer admin-token' }
    })
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      '/api/v1/admin/providers/provider-1/organisation',
      expect.objectContaining({
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token'
        },
        body: JSON.stringify({ organisationId: 'org-1' })
      })
    )
  })
})

describe('updateOrganisationDetails', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('sends an authenticated public-details update', async () => {
    window.localStorage.setItem('carebnb.token', 'admin-token')
    const details = {
      officialEmail: 'contact@example.org',
      officialPhone: '+351 220 000 000',
      website: 'https://example.org',
      coarseLocation: 'Boavista'
    }
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'org-1', ...details })
    })

    await expect(updateOrganisationDetails('org-1', details))
      .resolves.toEqual({ id: 'org-1', ...details })
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/admin/organisations/org-1',
      expect.objectContaining({
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token'
        },
        body: JSON.stringify(details)
      })
    )
  })

  it('loads, creates and updates the authenticated volunteer profile', async () => {
    window.localStorage.setItem('carebnb.token', 'volunteer-token')
    const profile = {
      id: 'vol-1',
      district: 'PORTO',
      supportTypes: ['COMPANIONSHIP', 'TRANSPORT'],
      notificationsEnabled: true,
      vettingStatus: 'PENDING'
    }
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => profile })

    await expect(fetchVolunteerProfile()).resolves.toEqual(profile)
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/volunteers/me',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer volunteer-token' })
      })
    )

    const payload = { district: 'PORTO', supportTypes: ['COMPANIONSHIP'], notificationsEnabled: false }
    await expect(createVolunteerProfile(payload)).resolves.toEqual(profile)
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/volunteers',
      expect.objectContaining({ method: 'POST', body: JSON.stringify(payload) })
    )

    await expect(updateVolunteerProfile('vol-1', payload)).resolves.toEqual(profile)
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/volunteers/vol-1',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify(payload) })
    )
  })
})

describe('service closure notifications (US32)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('loads followed services and closure alerts with the caregiver token', async () => {
    window.localStorage.setItem('carebnb.token', 'caregiver-token')
    const followed = [{ serviceId: 'service-1', name: 'Farmácia Central', reliedSince: '2026-12-20T10:00:00Z' }]
    const alerts = [{ id: 'alert-1', serviceId: 'service-1', message: 'O serviço encerrou.' }]
    global.fetch = vi.fn((url) => Promise.resolve({
      ok: true,
      json: async () => (url.endsWith('/closure-notifications') ? alerts : followed)
    }))

    await expect(fetchReliedServices()).resolves.toEqual(followed)
    expect(global.fetch).toHaveBeenCalledWith('/api/v1/caregivers/me/relied-services', {
      headers: { Authorization: 'Bearer caregiver-token' }
    })
    await expect(fetchClosureNotifications()).resolves.toEqual(alerts)
    expect(global.fetch).toHaveBeenCalledWith('/api/v1/caregivers/me/closure-notifications', {
      headers: { Authorization: 'Bearer caregiver-token' }
    })
  })

  it('reports fallback messages and statuses when loading fails', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) })

    await expect(fetchReliedServices()).rejects.toMatchObject({
      message: 'Não foi possível carregar os serviços que acompanha.',
      status: 403
    })
    await expect(fetchClosureNotifications()).rejects.toMatchObject({
      message: 'Não foi possível carregar os alertas de fecho.',
      status: 403
    })
  })

  it('follows a service with an authenticated PUT and returns the followed service', async () => {
    window.localStorage.setItem('carebnb.token', 'caregiver-token')
    const followed = { serviceId: 'service-1', name: 'Farmácia Central', reliedSince: '2026-12-20T10:00:00Z' }
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => followed })

    await expect(relyOnService('service-1')).resolves.toEqual(followed)
    expect(global.fetch).toHaveBeenCalledWith('/api/v1/caregivers/me/relied-services/service-1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer caregiver-token' }
    })
  })

  it('unfollows a service with an authenticated DELETE that has no response body', async () => {
    window.localStorage.setItem('carebnb.token', 'caregiver-token')
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 204, json: async () => { throw new Error('no body') } })

    await expect(unrelyOnService('service-1')).resolves.toBeUndefined()
    expect(global.fetch).toHaveBeenCalledWith('/api/v1/caregivers/me/relied-services/service-1', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer caregiver-token' }
    })
  })

  it('surfaces follow and unfollow errors with their HTTP status', async () => {
    window.localStorage.setItem('carebnb.token', 'caregiver-token')
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) })

    await expect(relyOnService('missing')).rejects.toMatchObject({
      message: 'Não foi possível acompanhar este serviço.',
      status: 404
    })
    await expect(unrelyOnService('missing')).rejects.toMatchObject({
      message: 'Não foi possível deixar de acompanhar este serviço.',
      status: 404
    })
  })
})

describe('accepting volunteer requests', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('accepts a request and lists the accepted ones with the token', async () => {
    window.localStorage.setItem('carebnb.token', 'volunteer-token')
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => [] })
    const headers = expect.objectContaining({ Authorization: 'Bearer volunteer-token' })

    await acceptVolunteerRequest('request-1')
    expect(global.fetch).toHaveBeenLastCalledWith(
      '/api/v1/volunteers/me/inbox/request-1/accept', expect.objectContaining({ method: 'PATCH', headers }))
    await fetchAcceptedVolunteerRequests()
    expect(global.fetch).toHaveBeenLastCalledWith(
      '/api/v1/volunteers/me/accepted-requests', expect.objectContaining({ headers }))
  })

  it('keeps the HTTP status when the request was already taken', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({}) })
    await expect(acceptVolunteerRequest('request-1')).rejects.toMatchObject({ status: 409 })
  })
})

describe('fetchVolunteerInbox', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('loads the volunteer inbox with the authenticated token', async () => {
    window.localStorage.setItem('carebnb.token', 'volunteer-token')
    const inbox = {
      newRequests: 1,
      requests: [{
        id: 'request-1',
        supportType: 'SHOPPING',
        district: 'PORTO',
        districtLabel: 'Porto',
        neededAt: '2027-01-01T10:00:00Z'
      }]
    }
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => inbox })

    await expect(fetchVolunteerInbox()).resolves.toEqual(inbox)
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/volunteers/me/inbox',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer volunteer-token' })
      })
    )
  })

  it('keeps the HTTP status of a rejected inbox request', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) })

    await expect(fetchVolunteerInbox()).rejects.toMatchObject({ status: 403 })
  })
})

describe('fetchServiceAudit', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('requests the history of a service with the admin token', async () => {
    window.localStorage.setItem('carebnb.token', 'admin-token')
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ id: 'entry-1' }] })

    await expect(fetchServiceAudit('service-1')).resolves.toEqual([{ id: 'entry-1' }])
    expect(global.fetch).toHaveBeenCalledWith('/api/v1/admin/services/service-1/audit', {
      headers: { Authorization: 'Bearer admin-token' }
    })
  })

  it('reports a rejected request', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) })

    await expect(fetchServiceAudit('service-1'))
      .rejects.toThrow('Não foi possível carregar o histórico de alterações.')
  })
})
