const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

function apiUrl(path) {
  return `${API_BASE_URL}${path}`
}

export async function fetchServices({ type, coarseLocation, accessibilityTags = [], status } = {}) {
  const params = new URLSearchParams()
  if (type) params.set('type', type)
  if (coarseLocation) params.set('coarseLocation', coarseLocation)
  accessibilityTags.forEach((tag) => params.append('accessibilityTags', tag))
  if (status) params.set('status', status)

  const query = params.toString()
  const response = await fetch(apiUrl(`/api/v1/services${query ? `?${query}` : ''}`))
  if (!response.ok) throw new Error('Não foi possível carregar os serviços.')
  return response.json()
}

export async function fetchServiceDetails(serviceId) {
  const response = await fetch(apiUrl(`/api/v1/services/${serviceId}`))
  if (!response.ok) throw new Error('Não foi possível carregar os detalhes do serviço.')
  return response.json()
}

/** Returns the service with its updated community reports. */
export async function submitCommunityReport(serviceId, category) {
  const response = await fetch(apiUrl(`/api/v1/services/${serviceId}/community-reports`), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authenticatedHeaders()
    },
    body: JSON.stringify({ category })
  })
  if (response.status === 401) throw new Error('A sua sessão expirou. Inicie sessão novamente para enviar o aviso.')
  if (!response.ok) throw new Error('Não foi possível enviar o aviso. Tente novamente.')
  return response.json()
}

export async function fetchProviderServices() {
  const response = await fetch(apiUrl('/api/v1/services/provider/me'), {
    headers: authenticatedHeaders()
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.detail || 'Não foi possível carregar os seus serviços.')
  return body
}

export async function updateProviderServiceStatus(serviceId, update) {
  const response = await fetch(apiUrl(`/api/v1/services/${serviceId}/provider-status`), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...authenticatedHeaders()
    },
    body: JSON.stringify(update)
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.detail || 'Não foi possível guardar o estado do serviço.')
  return body
}

export async function removeProviderServiceInformation(serviceId, field) {
  const response = await fetch(
    apiUrl(`/api/v1/services/${serviceId}/provider-information?fields=${encodeURIComponent(field)}`),
    { method: 'DELETE', headers: authenticatedHeaders() }
  )
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.detail || 'Não foi possível remover a informação.')
  return body
}

export async function login(email, password) {
  const response = await fetch(apiUrl('/api/v1/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.detail || 'Não foi possível iniciar sessão.')
  return body
}

export async function fetchCurrentUser(token) {
  const response = await fetch(apiUrl('/api/v1/auth/me'), {
    headers: { Authorization: `Bearer ${token}` }
  })
  if (!response.ok) throw new Error('A sessão expirou.')
  return response.json()
}

function authenticatedHeaders() {
  const token = window.localStorage.getItem('carebnb.token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function fetchAdminOrganisations() {
  const response = await fetch(apiUrl('/api/v1/admin/organisations'), {
    headers: authenticatedHeaders()
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(body.detail || 'Não foi possível carregar as organizações.')
  }
  return body
}

export async function fetchAdminProviders() {
  const response = await fetch(apiUrl('/api/v1/admin/providers'), {
    headers: authenticatedHeaders()
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(body.detail || 'Não foi possível carregar os prestadores.')
  }
  return body
}

export async function fetchServiceAudit(serviceId) {
  const response = await fetch(apiUrl(`/api/v1/admin/services/${serviceId}/audit`), {
    headers: authenticatedHeaders()
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(body.detail || 'Não foi possível carregar o histórico de alterações.')
  }
  return body
}

export async function assignProviderOrganisation(providerId, organisationId) {
  const response = await fetch(apiUrl(`/api/v1/admin/providers/${providerId}/organisation`), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authenticatedHeaders()
    },
    body: JSON.stringify({ organisationId })
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(body.detail || 'Não foi possível associar o prestador à organização.')
  }
  return body
}

export async function setOrganisationVerification(organisationId, verified) {
  const response = await fetch(apiUrl(`/api/v1/admin/organisations/${organisationId}/verification`), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authenticatedHeaders()
    },
    body: JSON.stringify({ verified })
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(body.detail || 'Não foi possível atualizar a verificação da organização.')
  }
  return body
}

export async function updateOrganisationDetails(organisationId, details) {
  const response = await fetch(apiUrl(`/api/v1/admin/organisations/${organisationId}`), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...authenticatedHeaders()
    },
    body: JSON.stringify(details)
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(body.detail || 'Não foi possível atualizar os dados da organização.')
  }
  return body
}

async function profileRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authenticatedHeaders(),
      ...options.headers
    }
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(body.detail || 'Não foi possível guardar o perfil.')
    error.status = response.status
    throw error
  }
  return body
}

export function fetchCaregiverProfile() {
  return profileRequest(apiUrl('/api/v1/caregivers/me'))
}

export function fetchVolunteerProfile() {
  return profileRequest(apiUrl('/api/v1/volunteers/me'))
}

export function fetchAcceptedVolunteerRequests() {
  return profileRequest(apiUrl('/api/v1/volunteers/me/accepted-requests'))
}

export function acceptVolunteerRequest(id) {
  return profileRequest(apiUrl(`/api/v1/volunteers/me/inbox/${id}/accept`), { method: 'PATCH' })
}

export async function fetchVolunteerInbox() {
  const response = await fetch(apiUrl('/api/v1/volunteers/me/inbox'), {
    headers: authenticatedHeaders()
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(body.detail || 'Não foi possível carregar os pedidos disponíveis.')
    error.status = response.status
    throw error
  }
  return body
}

export function createVolunteerProfile(profile) {
  return profileRequest(apiUrl('/api/v1/volunteers'), {
    method: 'POST',
    body: JSON.stringify(profile)
  })
}

export function updateVolunteerProfile(volunteerId, profile) {
  return profileRequest(apiUrl(`/api/v1/volunteers/${volunteerId}`), {
    method: 'PATCH',
    body: JSON.stringify(profile)
  })
}

export function createCaregiverProfile(profile) {
  return profileRequest(apiUrl('/api/v1/caregivers'), {
    method: 'POST',
    body: JSON.stringify(profile)
  })
}

export function updateCaregiverProfile(caregiverId, profile) {
  return profileRequest(apiUrl(`/api/v1/caregivers/${caregiverId}`), {
    method: 'PATCH',
    body: JSON.stringify(profile)
  })
}

export function addCareRecipient(caregiverId, recipient) {
  return profileRequest(apiUrl(`/api/v1/caregivers/${caregiverId}/recipients`), {
    method: 'POST',
    body: JSON.stringify(recipient)
  })
}

export function updateCareRecipient(caregiverId, recipientId, recipient) {
  return profileRequest(apiUrl(`/api/v1/caregivers/${caregiverId}/recipients/${recipientId}`), {
    method: 'PATCH',
    body: JSON.stringify(recipient)
  })
}

export async function removeCareRecipient(caregiverId, recipientId) {
  const response = await fetch(apiUrl(`/api/v1/caregivers/${caregiverId}/recipients/${recipientId}`), {
    method: 'DELETE',
    headers: authenticatedHeaders()
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const error = new Error(body.detail || 'Não foi possível remover a pessoa acompanhada.')
    error.status = response.status
    throw error
  }
}

export function addEmergencyContact(caregiverId, contact) {
  return profileRequest(apiUrl(`/api/v1/caregivers/${caregiverId}/emergency-contacts`), {
    method: 'POST',
    body: JSON.stringify(contact)
  })
}

export function updateEmergencyContact(caregiverId, contactId, contact) {
  return profileRequest(apiUrl(`/api/v1/caregivers/${caregiverId}/emergency-contacts/${contactId}`), {
    method: 'PATCH',
    body: JSON.stringify(contact)
  })
}

export async function removeEmergencyContact(caregiverId, contactId) {
  const response = await fetch(apiUrl(`/api/v1/caregivers/${caregiverId}/emergency-contacts/${contactId}`), {
    method: 'DELETE',
    headers: authenticatedHeaders()
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const error = new Error(body.detail || 'Não foi possível remover o contacto de emergência.')
    error.status = response.status
    throw error
  }
}

// Access of family members to a care profile. Callers explain errors by their status.
export function fetchAccessGrants(caregiverId) {
  return profileRequest(apiUrl(`/api/v1/caregivers/${caregiverId}/access-grants`))
}

export function grantProfileAccess(caregiverId, email) {
  return profileRequest(apiUrl(`/api/v1/caregivers/${caregiverId}/access-grants`), {
    method: 'POST',
    body: JSON.stringify({ email })
  })
}

export function revokeProfileAccess(caregiverId, grantId) {
  return profileRequest(apiUrl(`/api/v1/caregivers/${caregiverId}/access-grants/${grantId}`), {
    method: 'DELETE'
  })
}

export function fetchSharedProfiles() {
  return profileRequest(apiUrl('/api/v1/caregivers/shared-with-me'))
}

export function fetchSharedProfile(caregiverId) {
  return profileRequest(apiUrl(`/api/v1/caregivers/${caregiverId}`))
}

export async function createSupportRequest(request) {
  const response = await fetch(apiUrl('/api/v1/support-requests'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authenticatedHeaders()
    },
    body: JSON.stringify(request)
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(body.detail || 'Não foi possível criar o pedido de apoio.')
  }
  return body
}

export async function createSupportRequestBatch(request) {
  const response = await fetch(apiUrl('/api/v1/support-requests/batch'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authenticatedHeaders()
    },
    body: JSON.stringify(request)
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(body.detail || 'Não foi possível enviar os pedidos de apoio.')
  }
  return body.requests
}

// Callers explain errors by their status (409: limit of open volunteer requests).
export function createVolunteerSupportRequest(request) {
  return supportRequestCall('volunteers', 'Não foi possível criar o pedido a voluntários.', {
    method: 'POST',
    body: JSON.stringify(request)
  })
}

async function supportRequestCall(path, fallbackMessage, options = {}) {
  const response = await fetch(apiUrl(`/api/v1/support-requests/${path}`), {
    ...options,
    headers: { 'Content-Type': 'application/json', ...authenticatedHeaders() }
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(body.detail || fallbackMessage)
    error.status = response.status
    throw error
  }
  return body
}

export async function fetchSupportRequests() {
  const response = await fetch(apiUrl('/api/v1/support-requests'), {
    headers: authenticatedHeaders()
  })
  const body = await response.json().catch(() => ([]))
  if (!response.ok) {
    const error = new Error(body.detail || 'Não foi possível carregar os pedidos de apoio.')
    error.status = response.status
    throw error
  }
  return body
}

export function fetchSupportRequest(id) {
  return supportRequestCall(id, 'Não foi possível atualizar o estado do pedido.')
}

export function fetchAssignedSupportRequests() {
  return supportRequestCall('assigned', 'Não foi possível carregar os pedidos.')
}

export function answerSupportRequest(id, status) {
  return supportRequestCall(`${id}/status`, 'Não foi possível guardar a sua resposta.', {
    method: 'PATCH',
    body: JSON.stringify({ status })
  })
}

export function cancelSupportRequest(id) {
  return supportRequestCall(`${id}/cancel`, 'Não foi possível cancelar o pedido de apoio.', {
    method: 'PATCH'
  })
}

async function followedServicesCall(path, fallbackMessage, options = {}) {
  const response = await fetch(apiUrl(`/api/v1/caregivers/me/${path}`), {
    ...options,
    headers: { 'Content-Type': 'application/json', ...authenticatedHeaders() }
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(body.detail || fallbackMessage)
    error.status = response.status
    throw error
  }
  return body
}

export async function fetchReliedServices() {
  const response = await fetch(apiUrl('/api/v1/caregivers/me/relied-services'), {
    headers: authenticatedHeaders()
  })
  const body = await response.json().catch(() => ([]))
  if (!response.ok) {
    const error = new Error(body.detail || 'Não foi possível carregar os serviços que acompanha.')
    error.status = response.status
    throw error
  }
  return body
}

export function relyOnService(serviceId) {
  return followedServicesCall(
    `relied-services/${serviceId}`,
    'Não foi possível acompanhar este serviço.',
    { method: 'PUT' }
  )
}

export async function unrelyOnService(serviceId) {
  const response = await fetch(apiUrl(`/api/v1/caregivers/me/relied-services/${serviceId}`), {
    method: 'DELETE',
    headers: authenticatedHeaders()
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const error = new Error(body.detail || 'Não foi possível deixar de acompanhar este serviço.')
    error.status = response.status
    throw error
  }
}

export async function fetchClosureNotifications() {
  const response = await fetch(apiUrl('/api/v1/caregivers/me/closure-notifications'), {
    headers: authenticatedHeaders()
  })
  const body = await response.json().catch(() => ([]))
  if (!response.ok) {
    const error = new Error(body.detail || 'Não foi possível carregar os alertas de fecho.')
    error.status = response.status
    throw error
  }
  return body
}
export async function askNavigator(query) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)

  try {
    const response = await fetch(apiUrl('/api/v1/ai/navigate'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
      signal: controller.signal
    })
    if (!response.ok) throw new Error('O assistente está temporariamente indisponível.')

    const body = await response.json()
    if (typeof body?.answer !== 'string' || !body.answer.trim()) {
      throw new Error('O assistente devolveu uma resposta inválida.')
    }
    return body
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('O assistente demorou demasiado tempo a responder.')
    }
    if (error instanceof TypeError || error instanceof SyntaxError) {
      throw new Error('Não foi possível obter uma resposta do assistente.')
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}
