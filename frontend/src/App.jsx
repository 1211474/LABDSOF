import { useEffect, useRef, useState } from 'react'
import {
  addCareRecipient,
  addEmergencyContact,
  answerSupportRequest,
  assignProviderOrganisation,
  askNavigator,
  createCaregiverProfile,
  createSupportRequest,
  fetchCaregiverProfile,
  fetchAdminOrganisations,
  fetchAdminProviders,
  fetchAssignedSupportRequests,
  fetchCurrentUser,
  fetchServiceDetails,
  fetchSupportRequest,
  fetchServices,
  fetchProviderServices,
  fetchSupportRequests,
  login,
  removeCareRecipient,
  removeEmergencyContact,
  setOrganisationVerification,
  updateCareRecipient,
  updateCaregiverProfile,
  updateEmergencyContact,
  updateOrganisationDetails,
  updateProviderServiceStatus
} from './api'

const SERVICE_TYPES = [
  ['', 'Todos os serviços'],
  ['PHARMACY', 'Farmácia'],
  ['DAY_CENTRE', 'Centro de dia'],
  ['ADAPTED_TRANSPORT', 'Transporte adaptado'],
  ['HEALTH_CENTRE', 'Centro de saúde'],
  ['HOME_SUPPORT', 'Apoio ao domicílio'],
  ['OTHER', 'Outro']
]

const TYPE_LABELS = Object.fromEntries(
  SERVICE_TYPES.filter(([value]) => value).map(([value, label]) => [value, label])
)

const STATUS_LABELS = {
  OPEN: 'Aberto',
  CLOSED: 'Fechado',
  TEMPORARILY_CLOSED: 'Temporariamente fechado',
  UNKNOWN: 'Estado desconhecido'
}

const STATUS_FILTERS = [
  ['', 'Qualquer estado'],
  ['OPEN', 'Aberto'],
  ['CLOSED', 'Fechado (inclui temporariamente)']
]

const STATUS_FILTER_LABELS = Object.fromEntries(STATUS_FILTERS)

const STATUS_STYLES = {
  OPEN: 'border-emerald-700 bg-emerald-100 text-emerald-950',
  CLOSED: 'border-red-700 bg-red-100 text-red-950',
  TEMPORARILY_CLOSED: 'border-amber-700 bg-amber-100 text-amber-950',
  UNKNOWN: 'border-slate-600 bg-slate-200 text-slate-950'
}

const ROLE_LABELS = {
  CAREGIVER: 'Cuidador informal',
  PROVIDER: 'Prestador',
  SUPPORT_MEMBER: 'Rede de apoio',
  PLATFORM_ADMIN: 'Administrador da plataforma'
}

const ACCESSIBILITY_TAGS = [
  ['wheelchair_accessible', 'Acesso para cadeira de rodas'],
  ['hearing_assistance', 'Apoio auditivo'],
  ['visual_assistance', 'Apoio visual'],
  ['mobility_assistance', 'Apoio à mobilidade'],
  ['cognitive_assistance', 'Apoio cognitivo']
]

const ACCESSIBILITY_TAG_LABELS = Object.fromEntries(ACCESSIBILITY_TAGS)

const SUPPORT_TASK_CATEGORIES = [
  ['PHARMACY_PICKUP', 'Recolha na farmácia'],
  ['MEAL_PREPARATION', 'Preparação de refeições'],
  ['COMPANIONSHIP', 'Fazer companhia'],
  ['TRANSPORT', 'Transporte'],
  ['OTHER_NON_MEDICAL', 'Outra tarefa não médica']
]

const SUPPORT_TASK_LABELS = Object.fromEntries(SUPPORT_TASK_CATEGORIES)
const SUPPORT_TASK_CATEGORY_LABELS = SUPPORT_TASK_LABELS

const SUPPORT_REQUEST_STATUS_LABELS = {
  CREATED: 'Pedido criado',
  NOTIFIED: 'Contacto notificado',
  NOTIFICATION_FAILED: 'Notificação não enviada',
  ACCEPTED: 'Aceite',
  DECLINED: 'Recusado'
}

const QUICK_SERVICE_FILTERS = [
  ['PHARMACY', 'Farmácias'],
  ['ADAPTED_TRANSPORT', 'Transporte adaptado'],
  ['HOME_SUPPORT', 'Apoio ao domicílio']
]

const TOOL_ROUTES = {
  dashboard: '/inicio',
  services: '/servicos',
  assistant: '/assistente',
  network: '/rede',
  assistedSetup: '/configuracao-acompanhada',
  requests: '/pedidos',
  provider: '/prestador',
  admin: '/administracao',
  login: '/login'
}

const TOOL_TITLES = {
  dashboard: 'Acesso rápido',
  services: 'Encontrar serviços',
  assistant: 'Assistente',
  network: 'A minha rede',
  assistedSetup: 'Configuração acompanhada',
  requests: 'Pedidos recebidos',
  provider: 'Os meus serviços',
  admin: 'Administração',
  login: 'Iniciar sessão'
}

const NOTIFICATION_STATUS_LABELS = {
  PENDING: 'Notificação pendente',
  PROCESSING: 'Notificação a ser enviada',
  SENT: 'Notificação enviada',
  PERMANENTLY_FAILED: 'Falha no envio da notificação'
}

function formatLocalDateTime(value) {
  const localDate = new Date(value.getTime() - value.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 16)
}

function formatRequestDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function formatDate(value) {
  if (!value) {
    return 'Data desconhecida'
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return 'Data desconhecida'
  }

  return new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(date)
}

function statusLabel(service) {
  const label = STATUS_LABELS[service.currentStatus] ?? STATUS_LABELS.UNKNOWN
  return service.expired && service.currentStatus !== 'UNKNOWN' ? `${label} (por confirmar)` : label
}

function StatusBadge({ service }) {
  // Expired information keeps its last status, but without the colour of a current one.
  const style = service.expired ? STATUS_STYLES.UNKNOWN : STATUS_STYLES[service.currentStatus]
  return (
    <span className={`inline-block rounded-full border-2 px-4 py-1 text-sm font-bold ${style ?? STATUS_STYLES.UNKNOWN}`}>
      {statusLabel(service)}
    </span>
  )
}

function ExpiredWarning({ service }) {
  if (!service.expired) return null

  return (
    <div className="mt-4 rounded-xl border-2 border-amber-700 bg-amber-100 p-4 text-amber-950" data-testid="expired-warning">
      <p className="font-bold">Atenção: esta informação pode estar desatualizada.</p>
      <p className="mt-1">
        Última atualização: {formatDate(service.lastUpdated)}. Ligue para confirmar antes de contar com este serviço.
      </p>
    </div>
  )
}

function ServiceContact({ service }) {
  const phone = typeof service.contactPhone === 'string' ? service.contactPhone.trim() : ''

  return (
    <div className="mt-4">
      {phone ? (
        <a
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-800 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-900"
          href={`tel:${phone}`}
          aria-label={`Ligar para ${service.name}`}
        >
          Ligar agora
        </a>
      ) : (
        <p className="font-semibold text-slate-700">Contacto telefónico indisponível.</p>
      )}
      <p className="mt-2 text-sm font-semibold text-amber-950">
        A disponibilidade em tempo real não é garantida. Confirme sempre diretamente por telefone.
      </p>
    </div>
  )
}

function EmergencyContactCalls({ contacts }) {
  return (
    <ul className="mt-3 grid gap-3 sm:grid-cols-2">
      {contacts.map((contact) => (
        <li key={contact.id}>
          <a
            className="flex min-h-16 flex-col justify-center rounded-xl bg-emerald-800 px-5 py-3 text-white hover:bg-emerald-900"
            href={`tel:${contact.phoneNumber}`}
            aria-label={`Ligar para ${contact.displayName}`}
          >
            <span className="text-lg font-bold">Ligar para {contact.displayName}</span>
            <span>
              {contact.phoneNumber}{contact.relationship ? ` · ${contact.relationship}` : ''}
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}

function ActiveFilter({ label, value, clearLabel, onClear }) {
  return (
    <div className="mb-4 rounded-xl border-2 border-sky-800 bg-sky-50 p-4">
      <p>
        <span className="font-semibold">{label}: </span>
        {value}
      </p>
      <button
        className="mt-2 min-h-12 rounded-xl border-2 border-sky-800 bg-white px-5 py-2 font-bold text-sky-900 hover:bg-sky-100"
        onClick={onClear}
        type="button"
      >
        {clearLabel}
      </button>
    </div>
  )
}

function HumanFallback({ contacts }) {
  return (
    <div className="mt-4 rounded-xl border-2 border-emerald-800 bg-emerald-50 p-5 text-slate-900">
      <h3 className="text-xl font-bold">Fale com alguém da sua rede</h3>
      {contacts.length ? (
        <EmergencyContactCalls contacts={contacts} />
      ) : (
        <a
          className="mt-2 inline-flex min-h-12 items-center font-bold underline"
          href={`#${TOOL_ROUTES.network}`}
        >
          Adicionar um contacto de emergência
        </a>
      )}
    </div>
  )
}

function OrganisationPublicDetails({ service }) {
  const hasDetails = service.organisationEmail
    || service.organisationPhone
    || service.organisationWebsite
    || service.organisationCoarseLocation

  if (!hasDetails) return null

  return (
    <dl className="mt-4 grid gap-2 sm:grid-cols-2" data-testid="organisation-public-details">
      {service.organisationCoarseLocation ? (
        <div>
          <dt className="font-semibold">Zona da organização</dt>
          <dd>{service.organisationCoarseLocation}</dd>
        </div>
      ) : null}
      {service.organisationEmail ? (
        <div>
          <dt className="font-semibold">Email da organização</dt>
          <dd>
            <a className="break-all underline" href={`mailto:${service.organisationEmail}`}>
              {service.organisationEmail}
            </a>
          </dd>
        </div>
      ) : null}
      {service.organisationPhone ? (
        <div>
          <dt className="font-semibold">Telefone da organização</dt>
          <dd>
            <a className="underline" href={`tel:${service.organisationPhone}`}>
              {service.organisationPhone}
            </a>
          </dd>
        </div>
      ) : null}
      {service.organisationWebsite ? (
        <div>
          <dt className="font-semibold">Website</dt>
          <dd>
            <a
              className="break-all underline"
              href={service.organisationWebsite}
              rel="noreferrer"
              target="_blank"
            >
              Visitar site da organização
            </a>
          </dd>
        </div>
      ) : null}
    </dl>
  )
}

function publicOrganisationFields(organisation) {
  return {
    organisationEmail: organisation.verified ? organisation.officialEmail : null,
    organisationPhone: organisation.verified ? organisation.officialPhone : null,
    organisationWebsite: organisation.verified ? organisation.website : null,
    organisationCoarseLocation: organisation.verified ? organisation.coarseLocation : null
  }
}

function viewForRole(role) {
  if (role === 'CAREGIVER') return 'dashboard'
  if (role === 'PROVIDER') return 'provider'
  if (role === 'SUPPORT_MEMBER') return 'requests'
  if (role === 'PLATFORM_ADMIN') return 'admin'
  return 'services'
}

function viewFromHash(hash) {
  const route = hash.slice(1)
  return Object.entries(TOOL_ROUTES).find(([, path]) => path === route)?.[0] ?? 'services'
}

function NavigationIcon({ name, className = 'h-5 w-5 shrink-0' }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      focusable="false"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      {name === 'services' ? (
        <>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m16 16 4 4" />
        </>
      ) : name === 'dashboard' ? (
        <path d="m3 11 9-8 9 8M5 9.5V21h14V9.5M10 21v-6h4v6" />
      ) : name === 'network' ? (
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
      ) : name === 'provider' ? (
        <>
          <path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 21v-3h4v3" />
        </>
      ) : name === 'assistant' ? (
        <>
          <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H7l-4 2v-6a7.5 7.5 0 1 1 17-3.5Z" />
          <path d="M9 11h.01M12.5 11h.01M16 11h.01" />
        </>
      ) : name === 'login' ? (
        <>
          <rect x="4" y="10" width="16" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2" />
        </>
      ) : (
        <>
          <path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4" />
          <circle cx="12" cy="12" r="5" />
        </>
      )}
    </svg>
  )
}

function ToolIllustration({ name }) {
  return (
    <svg
      aria-hidden="true"
      className="h-28 w-36 shrink-0 sm:h-32 sm:w-40"
      fill="none"
      focusable="false"
      viewBox="0 0 160 120"
    >
      <rect x="5" y="5" width="150" height="110" rx="28" fill="#ECFDF5" />
      {name === 'services' ? (
        <>
          <rect x="35" y="28" width="62" height="56" rx="9" fill="#fff" stroke="#065F46" strokeWidth="4" />
          <path d="M49 46h34m-34 14h22" stroke="#10B981" strokeLinecap="round" strokeWidth="5" />
          <circle cx="108" cy="75" r="19" fill="#FDE68A" stroke="#78350F" strokeWidth="4" />
          <path d="m122 89 12 12m-27-26h2m-1-1v2" stroke="#78350F" strokeLinecap="round" strokeWidth="4" />
        </>
      ) : name === 'assistant' ? (
        <>
          <path d="M33 30h77a13 13 0 0 1 13 13v30a13 13 0 0 1-13 13H68l-22 15V86h-13a13 13 0 0 1-13-13V43a13 13 0 0 1 13-13Z" fill="#fff" stroke="#075985" strokeWidth="4" />
          <path d="M49 56h2m14 0h2m14 0h2" stroke="#0284C7" strokeLinecap="round" strokeWidth="7" />
          <path d="m126 24 3 8 8 3-8 3-3 8-3-8-8-3 8-3 3-8Z" fill="#FBBF24" />
        </>
      ) : name === 'network' ? (
        <>
          <circle cx="51" cy="48" r="15" fill="#A7F3D0" stroke="#065F46" strokeWidth="4" />
          <circle cx="108" cy="48" r="15" fill="#BFDBFE" stroke="#1E40AF" strokeWidth="4" />
          <path d="M24 91a27 27 0 0 1 54 0m3 0a27 27 0 0 1 54 0" stroke="#065F46" strokeLinecap="round" strokeWidth="5" />
          <path d="M80 60c-7-10-22-2-15 9l15 14 15-14c7-11-8-19-15-9Z" fill="#059669" />
        </>
      ) : name === 'provider' ? (
        <>
          <path d="M34 52h92v48H34V52Z" fill="#fff" stroke="#92400E" strokeWidth="4" />
          <path d="m29 52 10-22h82l10 22" fill="#FDE68A" stroke="#92400E" strokeLinejoin="round" strokeWidth="4" />
          <path d="M38 52c0 10 16 10 16 0 0 10 16 10 16 0 0 10 16 10 16 0 0 10 16 10 16 0 0 10 16 10 16 0" stroke="#92400E" strokeWidth="4" />
          <path d="M70 100V75h20v25" stroke="#92400E" strokeWidth="4" />
        </>
      ) : name === 'admin' ? (
        <>
          <path d="m80 22 42 15v27c0 23-17 39-42 51-25-12-42-28-42-51V37l42-15Z" fill="#fff" stroke="#5B21B6" strokeWidth="5" />
          <path d="m61 62 13 13 26-28" stroke="#7C3AED" strokeLinecap="round" strokeLinejoin="round" strokeWidth="7" />
        </>
      ) : (
        <>
          <rect x="41" y="53" width="78" height="48" rx="9" fill="#fff" stroke="#075985" strokeWidth="5" />
          <path d="M57 53V40a23 23 0 0 1 46 0v13m-23 19v10" stroke="#075985" strokeLinecap="round" strokeWidth="5" />
        </>
      )}
    </svg>
  )
}

function ToolHeading({ name, title, description }) {
  return (
    <section className="mb-6 flex flex-col items-center justify-between gap-4 rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:px-7">
      <div>
        <p className="font-bold uppercase tracking-wider text-emerald-800">CareBnB · Ferramentas de apoio</p>
        <h2 className="mt-1 text-2xl font-black text-slate-950 sm:text-3xl">{title}</h2>
        <p className="mt-2 max-w-2xl text-slate-800">{description}</p>
      </div>
      <ToolIllustration name={name} />
    </section>
  )
}

function AccessPrompt({ name, title }) {
  return (
    <section className="mb-8 flex flex-col items-center gap-4 rounded-2xl border-2 border-sky-800 bg-sky-50 p-6 text-center sm:flex-row sm:text-left">
      <ToolIllustration name={name} />
      <div>
        <h2 className="text-2xl font-bold">{title}</h2>
        <p className="mt-2">Inicie sessão com uma conta autorizada para aceder a esta ferramenta.</p>
        <a
          className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-xl bg-sky-900 px-5 py-3 font-bold text-white hover:bg-sky-950"
          href={`#${TOOL_ROUTES.login}`}
        >
          <NavigationIcon name="login" />
          Iniciar sessão
        </a>
      </div>
    </section>
  )
}

function CareIllustration() {
  return (
    <svg
      aria-hidden="true"
      className="h-40 w-40 shrink-0 sm:h-52 sm:w-52"
      fill="none"
      focusable="false"
      viewBox="0 0 200 200"
    >
      <circle cx="100" cy="100" r="92" fill="#D1FAE5" />
      <path d="M43 96 100 48l57 48v58H43V96Z" fill="#fff" stroke="#064E3B" strokeWidth="6" />
      <path d="M84 154v-39a16 16 0 0 1 32 0v39" fill="#A7F3D0" stroke="#064E3B" strokeWidth="6" />
      <path d="M100 89c-5-8-17-2-12 7l12 12 12-12c5-9-7-15-12-7Z" fill="#047857" />
      <path d="M35 155h130" stroke="#064E3B" strokeLinecap="round" strokeWidth="6" />
      <circle cx="157" cy="48" r="17" fill="#FDE68A" />
      <path d="M153 48h8m-4-4v8" stroke="#78350F" strokeLinecap="round" strokeWidth="3" />
    </svg>
  )
}

function AssignedSupportRequests() {
  const [requests, setRequests] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [savingId, setSavingId] = useState(null)

  async function load() {
    setError('')
    try {
      setRequests(await fetchAssignedSupportRequests())
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function handleAnswer(request, status) {
    const question = status === 'ACCEPTED' ? 'Aceitar este pedido?' : 'Recusar este pedido?'
    if (!window.confirm(`${question} Depois de responder, não pode alterar a resposta.`)) return
    setSavingId(request.id)
    setError('')
    setMessage('')
    try {
      const updated = await answerSupportRequest(request.id, status)
      setRequests((current) => current.map((item) => item.id === updated.id ? updated : item))
      setMessage(`Resposta enviada. ${request.caregiverName} já pode vê-la.`)
    } catch (requestError) {
      if (requestError.status === 409) await load()
      setError(requestError.status === 409 ? 'Este pedido já tinha sido respondido.' : requestError.message)
    } finally {
      setSavingId(null)
    }
  }

  return (
    <section className="mb-8 rounded-2xl border-2 border-emerald-800 bg-emerald-50 p-5" aria-labelledby="assigned-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="assigned-title" className="text-2xl font-bold">Pedidos para si</h2>
        <button
          className="min-h-12 rounded-xl border-2 border-emerald-800 bg-white px-5 py-2 font-bold text-emerald-950"
          onClick={() => void load()}
          type="button"
        >
          Atualizar lista
        </button>
      </div>
      {message ? <p className="mt-4 font-semibold text-emerald-950" role="status">{message}</p> : null}
      {error ? <p className="mt-4 font-semibold text-red-950" role="alert">{error}</p> : null}
      {requests === null ? (
        error ? null : <p className="mt-4" role="status">A carregar pedidos...</p>
      ) : requests.length === 0 ? (
        <p className="mt-4">Não tem pedidos de apoio.</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {requests.map((request) => {
            const answered = ['ACCEPTED', 'DECLINED'].includes(request.status)
            return (
              <li key={request.id} className="rounded-xl border-2 border-emerald-200 bg-white p-4">
                <h3 className="text-xl font-bold">{SUPPORT_TASK_LABELS[request.taskCategory] ?? request.taskCategory}</h3>
                <p className="mt-1">Pedido de {request.caregiverName}</p>
                <p>Onde: {request.coarseLocation}</p>
                <p>Quando: {formatDate(request.neededAt)}</p>
                {answered ? (
                  <p className="mt-3 font-bold">
                    {request.status === 'ACCEPTED' ? 'Aceitou este pedido.' : 'Recusou este pedido.'}
                  </p>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <button
                      className="min-h-14 rounded-xl bg-emerald-800 px-5 py-3 text-lg font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                      disabled={savingId !== null}
                      onClick={() => void handleAnswer(request, 'ACCEPTED')}
                      type="button"
                    >
                      Aceitar
                    </button>
                    <button
                      className="min-h-14 rounded-xl border-2 border-slate-700 bg-white px-5 py-3 text-lg font-bold hover:bg-slate-100 disabled:opacity-60"
                      disabled={savingId !== null}
                      onClick={() => void handleAnswer(request, 'DECLINED')}
                      type="button"
                    >
                      Recusar
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function assistedSetupErrorMessage(requestError) {
  if (requestError?.status === 400) {
    return 'Verifique os dados introduzidos. Use um nome, um telefone válido (ex.: +351 912 345 678) e uma zona aproximada.'
  }
  if (requestError?.status === 401) {
    return 'A sessão terminou. Inicie sessão novamente com a conta do cuidador.'
  }
  if (requestError?.status === 403) {
    return 'Não tem permissão para alterar este perfil. Esta configuração só decorre na sessão do próprio cuidador.'
  }
  return requestError?.message || 'Não foi possível guardar os dados. Tente novamente.'
}

function AssistedProfileSetup({ accountEmail, profile, profileStatus, onProfileChange, onCompleted }) {
  const [step, setStep] = useState(1)
  const [savedProfile, setSavedProfile] = useState(profile)
  const [profileTouched, setProfileTouched] = useState(false)
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '')
  const [phoneNumber, setPhoneNumber] = useState(profile?.phoneNumber ?? '')
  const [coarseLocation, setCoarseLocation] = useState(profile?.coarseLocation ?? '')
  const [consentGiven, setConsentGiven] = useState(false)
  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [contactRelationship, setContactRelationship] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [removingId, setRemovingId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!profile || profileTouched) return
    setSavedProfile(profile)
    setDisplayName(profile.displayName ?? '')
    setPhoneNumber(profile.phoneNumber ?? '')
    setCoarseLocation(profile.coarseLocation ?? '')
  }, [profile, profileTouched])

  function applyProfile(nextProfile) {
    setSavedProfile(nextProfile)
    onProfileChange(nextProfile)
  }

  const contacts = savedProfile?.emergencyContacts ?? []

  async function handleBasicProfileSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (!displayName.trim() || !phoneNumber.trim() || !coarseLocation.trim()) {
      setError('Preencha o nome de apresentação, o telefone de contacto e a zona aproximada.')
      return
    }
    if (!consentGiven) {
      setError('Confirme que o cuidador autoriza guardar estes dados na sua conta.')
      return
    }

    setSaving(true)
    const payload = {
      displayName: displayName.trim(),
      phoneNumber: phoneNumber.trim(),
      coarseLocation: coarseLocation.trim()
    }

    try {
      let saved
      if (savedProfile?.id) {
        saved = await updateCaregiverProfile(savedProfile.id, payload)
      } else {
        try {
          saved = await createCaregiverProfile(payload)
        } catch (createError) {
          if (createError.status !== 409) throw createError
          const existing = await fetchCaregiverProfile()
          saved = await updateCaregiverProfile(existing.id, payload)
        }
      }
      applyProfile({ ...saved, emergencyContacts: saved.emergencyContacts ?? contacts })
      setDisplayName(saved.displayName)
      setPhoneNumber(saved.phoneNumber)
      setCoarseLocation(saved.coarseLocation)
      setMessage('Dados básicos guardados na conta do cuidador.')
      setStep(2)
    } catch (requestError) {
      setError(assistedSetupErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  async function handleAssistedContactSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (!contactName.trim() || !contactPhone.trim()) {
      setError('Indique o nome e o telefone do contacto.')
      return
    }

    setSaving(true)
    try {
      const contact = await addEmergencyContact(savedProfile.id, {
        displayName: contactName.trim(),
        phoneNumber: contactPhone.trim(),
        relationship: contactRelationship.trim(),
        email: contactEmail.trim()
      })
      applyProfile({
        ...savedProfile,
        emergencyContacts: [...contacts, contact]
      })
      setContactName('')
      setContactPhone('')
      setContactRelationship('')
      setContactEmail('')
      setMessage('Contacto de emergência adicionado.')
    } catch (requestError) {
      setError(assistedSetupErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  async function handleAssistedContactRemove(contactId) {
    if (!window.confirm('Remover este contacto de emergência?')) return
    setError('')
    setMessage('')
    setRemovingId(contactId)
    try {
      await removeEmergencyContact(savedProfile.id, contactId)
      applyProfile({
        ...savedProfile,
        emergencyContacts: contacts.filter((contact) => contact.id !== contactId)
      })
      setMessage('Contacto de emergência removido.')
    } catch (requestError) {
      setError(assistedSetupErrorMessage(requestError))
    } finally {
      setRemovingId(null)
    }
  }

  function goToStep(nextStep) {
    setError('')
    setMessage('')
    setStep(nextStep)
  }

  return (
    <>
      <ToolHeading
        name="network"
        title="Configuração acompanhada"
        description="Um familiar pode ajudar o cuidador a preencher o perfil básico e os contactos de emergência, diretamente na conta do cuidador."
      />

      <section className="mb-6 rounded-2xl border-2 border-sky-800 bg-sky-50 p-5" aria-labelledby="assisted-session-title">
        <h2 id="assisted-session-title" className="text-xl font-bold">Esta configuração decorre na sessão do cuidador</h2>
        <p className="mt-2 break-all text-slate-800">
          Conta autenticada: <strong>{accountEmail}</strong>
        </p>
        <p className="mt-2 text-slate-800">
          O familiar ajuda a preencher os campos junto do cuidador, mas não acede a outra conta.
          Não introduza moradas exatas, diagnósticos, notas médicas ou documentos.
        </p>
        {profileStatus === 'loading' ? (
          <p className="mt-2 font-semibold" role="status">A carregar os dados atuais do perfil...</p>
        ) : null}
      </section>

      <ol aria-label="Passos da configuração" className="mb-6 grid gap-3 sm:grid-cols-3">
        {[
          [1, '1. Perfil básico'],
          [2, '2. Contactos de emergência'],
          [3, '3. Rever e concluir']
        ].map(([number, label]) => (
          <li
            key={number}
            aria-current={step === number ? 'step' : undefined}
            className={`rounded-xl border-2 px-4 py-3 font-bold ${
              step === number
                ? 'border-emerald-950 bg-emerald-950 text-white'
                : 'border-slate-400 bg-white text-slate-900'
            }`}
          >
            {label}
          </li>
        ))}
      </ol>

      {message ? <p className="mb-4 font-semibold text-emerald-950" role="status">{message}</p> : null}
      {error ? <p className="mb-4 font-semibold text-red-950" role="alert">{error}</p> : null}

      {step === 1 ? (
        <section className="mb-8 rounded-2xl border-2 border-emerald-800 bg-emerald-50 p-5" aria-labelledby="assisted-step-profile-title">
          <h2 id="assisted-step-profile-title" className="text-2xl font-bold">Dados básicos do cuidador</h2>
          <p className="mt-2 text-slate-800">
            Estes dados ajudam a apresentar a zona de pesquisa e a identificar o cuidador nos pedidos de apoio.
          </p>
          <form aria-label="Dados básicos do cuidador" className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={handleBasicProfileSubmit}>
            <label>
              <span className="block font-semibold">Nome de apresentação</span>
              <input
                className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                value={displayName}
                onChange={(event) => {
                  setProfileTouched(true)
                  setDisplayName(event.target.value)
                }}
                maxLength={120}
                required
              />
            </label>
            <label>
              <span className="block font-semibold">Telefone de contacto</span>
              <input
                className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                value={phoneNumber}
                onChange={(event) => {
                  setProfileTouched(true)
                  setPhoneNumber(event.target.value)
                }}
                placeholder="+351 912 345 678"
                type="tel"
                maxLength={40}
                required
              />
            </label>
            <div className="sm:col-span-2">
              <label>
                <span className="block font-semibold">Zona aproximada</span>
                <input
                  aria-describedby="assisted-location-hint"
                  className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                  value={coarseLocation}
                  onChange={(event) => {
                    setProfileTouched(true)
                    setCoarseLocation(event.target.value)
                  }}
                  placeholder="Ex.: Boavista"
                  maxLength={120}
                  required
                />
              </label>
              <p id="assisted-location-hint" className="mt-1 text-sm text-slate-700">
                Indique apenas bairro ou paróquia, não a morada.
              </p>
            </div>
            <label className="flex min-h-12 items-start gap-3 rounded-xl border-2 border-emerald-700 bg-white p-3 sm:col-span-2">
              <input
                className="mt-1 h-6 w-6 shrink-0"
                type="checkbox"
                checked={consentGiven}
                onChange={(event) => setConsentGiven(event.target.checked)}
              />
              <span className="font-semibold">O cuidador autoriza guardar estes dados na sua conta</span>
            </label>
            <div className="sm:col-span-2">
              <button
                className="min-h-12 rounded-xl bg-emerald-800 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                type="submit"
                disabled={saving}
              >
                {saving ? 'A guardar...' : 'Guardar perfil e continuar'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="mb-8 rounded-2xl border-2 border-emerald-800 bg-emerald-50 p-5" aria-labelledby="assisted-step-contacts-title">
          <h2 id="assisted-step-contacts-title" className="text-2xl font-bold">Contactos de emergência</h2>
          <p className="mt-2 text-slate-800">
            Adicione pelo menos uma pessoa de confiança. Sem um contacto guardado, o cuidador ainda não consegue enviar pedidos de apoio.
          </p>

          {contacts.length ? (
            <ul className="mt-4 space-y-3">
              {contacts.map((contact) => (
                <li key={contact.id} className="rounded-xl border-2 border-emerald-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-bold">{contact.displayName}</p>
                      <p className="text-slate-700">
                        {contact.phoneNumber}{contact.relationship ? ` · ${contact.relationship}` : ''}
                      </p>
                      {contact.email ? (
                        <p className="break-all text-sm text-slate-700">Responde com a conta {contact.email}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        aria-label={`Ligar para ${contact.displayName}`}
                        className="inline-flex min-h-12 items-center rounded-lg border-2 border-emerald-700 px-3 py-2 font-bold text-emerald-900"
                        href={`tel:${contact.phoneNumber}`}
                      >
                        Ligar
                      </a>
                      <button
                        aria-label={`Remover ${contact.displayName}`}
                        className="inline-flex min-h-12 items-center rounded-lg border-2 border-red-700 px-3 py-2 font-bold text-red-900 disabled:opacity-60"
                        type="button"
                        disabled={removingId !== null || saving}
                        onClick={() => void handleAssistedContactRemove(contact.id)}
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 font-semibold">Ainda não há contactos de emergência guardados.</p>
          )}

          <form aria-label="Adicionar contacto de emergência" className="mt-6 border-t-2 border-emerald-200 pt-5" onSubmit={handleAssistedContactSubmit}>
            <h3 className="text-xl font-bold">Adicionar contacto de emergência</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label>
                <span className="block font-semibold">Nome do contacto</span>
                <input
                  className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                  value={contactName}
                  onChange={(event) => setContactName(event.target.value)}
                  maxLength={120}
                  required
                />
              </label>
              <label>
                <span className="block font-semibold">Telefone do contacto</span>
                <input
                  className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                  value={contactPhone}
                  onChange={(event) => setContactPhone(event.target.value)}
                  placeholder="+351 912 345 678"
                  type="tel"
                  maxLength={40}
                  required
                />
              </label>
              <label>
                <span className="block font-semibold">Relação (opcional)</span>
                <input
                  className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                  value={contactRelationship}
                  onChange={(event) => setContactRelationship(event.target.value)}
                  placeholder="Ex.: Filha, vizinho"
                  maxLength={60}
                />
              </label>
              <label>
                <span className="block font-semibold">Email do contacto (opcional)</span>
                <input
                  aria-describedby="assisted-contact-email-hint"
                  className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                  value={contactEmail}
                  onChange={(event) => setContactEmail(event.target.value)}
                  type="email"
                  maxLength={320}
                />
              </label>
              <p id="assisted-contact-email-hint" className="text-sm text-slate-700 sm:col-span-2">
                Use o email da conta de rede de apoio desta pessoa no CareBnB para que ela possa aceitar ou recusar os pedidos.
              </p>
            </div>
            <button
              className="mt-4 min-h-12 rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900 disabled:opacity-60"
              type="submit"
              disabled={saving || removingId !== null}
            >
              {saving ? 'A guardar...' : 'Adicionar contacto'}
            </button>
          </form>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              className="min-h-12 rounded-xl border-2 border-slate-700 bg-white px-5 py-3 font-bold hover:bg-slate-100"
              type="button"
              onClick={() => goToStep(1)}
            >
              Voltar aos dados básicos
            </button>
            <button
              className="min-h-12 rounded-xl bg-emerald-800 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
              type="button"
              disabled={!contacts.length || saving || removingId !== null}
              onClick={() => goToStep(3)}
            >
              Continuar para revisão
            </button>
          </div>
          {!contacts.length ? (
            <p className="mt-2 text-sm font-semibold text-slate-800">Adicione pelo menos um contacto para continuar.</p>
          ) : null}
        </section>
      ) : null}

      {step === 3 && savedProfile ? (
        <section className="mb-8 rounded-2xl border-2 border-emerald-800 bg-emerald-50 p-5" aria-labelledby="assisted-step-review-title">
          <h2 id="assisted-step-review-title" className="text-2xl font-bold">Rever e concluir</h2>
          <p className="mt-2 text-slate-800">
            Os dados e os contactos abaixo já estão guardados na conta do cuidador. Confirme com o cuidador antes de terminar.
          </p>
          <dl className="mt-4 grid gap-3 rounded-xl border-2 border-emerald-200 bg-white p-4 sm:grid-cols-3">
            <div>
              <dt className="font-semibold text-slate-700">Nome de apresentação</dt>
              <dd className="text-lg font-bold">{savedProfile.displayName}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-700">Telefone de contacto</dt>
              <dd className="text-lg font-bold">{savedProfile.phoneNumber}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-700">Zona aproximada</dt>
              <dd className="text-lg font-bold">{savedProfile.coarseLocation}</dd>
            </div>
          </dl>

          <h3 className="mt-5 text-xl font-bold">Contactos de emergência guardados</h3>
          <ul className="mt-2 space-y-2">
            {contacts.map((contact) => (
              <li key={contact.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-emerald-200 bg-white p-3">
                <span>
                  <strong>{contact.displayName}</strong> · {contact.phoneNumber}
                  {contact.relationship ? ` · ${contact.relationship}` : ''}
                </span>
                <a
                  aria-label={`Ligar para ${contact.displayName}`}
                  className="inline-flex min-h-12 items-center rounded-lg border-2 border-emerald-700 px-4 py-2 font-bold text-emerald-900"
                  href={`tel:${contact.phoneNumber}`}
                >
                  Ligar
                </a>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              className="min-h-12 rounded-xl border-2 border-slate-700 bg-white px-5 py-3 font-bold hover:bg-slate-100"
              type="button"
              onClick={() => goToStep(2)}
            >
              Voltar aos contactos
            </button>
            <button
              className="min-h-12 rounded-xl bg-emerald-800 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-900"
              type="button"
              onClick={() => onCompleted(savedProfile)}
            >
              Concluir configuração
            </button>
          </div>
        </section>
      ) : null}
    </>
  )
}

export default function App() {
  const [authUser, setAuthUser] = useState(null)
  const [activeView, setActiveView] = useState(() => viewFromHash(window.location.hash))
  const [largeText, setLargeText] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [careProfile, setCareProfile] = useState(null)
  const [careProfileStatus, setCareProfileStatus] = useState('loading')
  const [profileName, setProfileName] = useState('')
  const [profilePhone, setProfilePhone] = useState('')
  const [profileLocation, setProfileLocation] = useState('')
  const [profileError, setProfileError] = useState('')
  const [profileSuccess, setProfileSuccess] = useState('')
  const [profileLoading, setProfileLoading] = useState(false)
  const [recipientName, setRecipientName] = useState('')
  const [recipientTags, setRecipientTags] = useState([])
  const [editingRecipientId, setEditingRecipientId] = useState(null)
  const [recipientError, setRecipientError] = useState('')
  const [recipientSuccess, setRecipientSuccess] = useState('')
  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [contactRelationship, setContactRelationship] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [editingContactId, setEditingContactId] = useState(null)
  const [contactError, setContactError] = useState('')
  const [contactSuccess, setContactSuccess] = useState('')
  const [supportTaskCategory, setSupportTaskCategory] = useState('')
  const [supportLocation, setSupportLocation] = useState('')
  const [supportNeededAt, setSupportNeededAt] = useState('')
  const [supportContactId, setSupportContactId] = useState('')
  const [supportRequestLoading, setSupportRequestLoading] = useState(false)
  const [supportRequestError, setSupportRequestError] = useState('')
  const [supportRequestResult, setSupportRequestResult] = useState(null)
  const [supportRequests, setSupportRequests] = useState([])
  const [supportRequestsStatus, setSupportRequestsStatus] = useState('loading')
  const [supportRequestsError, setSupportRequestsError] = useState('')
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [serviceDetail, setServiceDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [verificationLoadingId, setVerificationLoadingId] = useState(null)
  const [verificationError, setVerificationError] = useState('')
  const [verificationMessage, setVerificationMessage] = useState('')
  const [adminOrganisations, setAdminOrganisations] = useState(null)
  const [adminOrganisationsError, setAdminOrganisationsError] = useState('')
  const [adminProviders, setAdminProviders] = useState(null)
  const [adminProvidersError, setAdminProvidersError] = useState('')
  const [providerOrganisationDrafts, setProviderOrganisationDrafts] = useState({})
  const [providerAssignmentSavingId, setProviderAssignmentSavingId] = useState(null)
  const [providerAssignmentMessage, setProviderAssignmentMessage] = useState('')
  const [providerAssignmentError, setProviderAssignmentError] = useState('')
  const [organisationDrafts, setOrganisationDrafts] = useState({})
  const [detailsSavingId, setDetailsSavingId] = useState(null)
  const [detailsError, setDetailsError] = useState('')
  const [detailsMessage, setDetailsMessage] = useState('')
  const [providerServices, setProviderServices] = useState(null)
  const [providerServicesError, setProviderServicesError] = useState('')
  const [providerSavingId, setProviderSavingId] = useState(null)
  const [providerStatusMessage, setProviderStatusMessage] = useState('')

  const [type, setType] = useState('')
  const [location, setLocation] = useState('')
  const [accessibilityFilter, setAccessibilityFilter] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [searchedFilters, setSearchedFilters] = useState({})
  const latestSearch = useRef(0)
  const focusResultsWhenReady = useRef(false)
  const resultsHeading = useRef(null)

  const [question, setQuestion] = useState('')
  const [assistantResult, setAssistantResult] = useState(null)
  const [assistantError, setAssistantError] = useState('')
  const [assistantLoading, setAssistantLoading] = useState(false)

  useEffect(() => {
    document.documentElement.classList.toggle('large-text', largeText)
    return () => document.documentElement.classList.remove('large-text')
  }, [largeText])

  useEffect(() => {
    const handleHashChange = () => setActiveView(viewFromHash(window.location.hash))
    window.addEventListener('hashchange', handleHashChange)
    if (!window.location.hash) {
      window.location.hash = TOOL_ROUTES.services
    }
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    document.title = `${TOOL_TITLES[activeView]} | CareBnB`
  }, [activeView])

  useEffect(() => {
    if (authUser?.role !== 'CAREGIVER' || activeView !== 'dashboard') return
    void loadSupportRequests()
  }, [activeView, authUser?.role])

  function navigateToView(view) {
    const hash = `#${TOOL_ROUTES[view] ?? TOOL_ROUTES.services}`
    if (window.location.hash === hash) {
      setActiveView(view)
    } else {
      window.location.hash = hash
    }
  }

  async function loadServices(filters = {}) {
    // A slow earlier search must not overwrite the results of a newer one.
    const searchId = ++latestSearch.current
    setLoading(true)
    setError('')
    setSearchedFilters(filters)

    try {
      const data = await fetchServices(filters)
      if (searchId === latestSearch.current) setServices(data)
    } catch {
      if (searchId === latestSearch.current) {
        setServices([])
        setError('Não foi possível carregar os serviços. Tente novamente.')
      }
    } finally {
      if (searchId === latestSearch.current) setLoading(false)
    }
  }

  useEffect(() => {
    if (!focusResultsWhenReady.current || loading || activeView !== 'services') return
    focusResultsWhenReady.current = false
    resultsHeading.current?.focus()
  }, [activeView, loading])

  useEffect(() => {
    void loadServices()
  }, [])

  useEffect(() => {
    const token = window.localStorage.getItem('carebnb.token')
    if (!token) {
      return
    }

    fetchCurrentUser(token)
      .then((user) => {
        setAuthUser(user)
        if (viewFromHash(window.location.hash) === 'login') {
          navigateToView(viewForRole(user.role))
        }
        if (user.role === 'CAREGIVER') {
          void loadCareProfile()
          void loadSupportRequests()
        }
      })
      .catch(() => {
        window.localStorage.removeItem('carebnb.token')
      })
  }, [])

  useEffect(() => {
    if (authUser?.role !== 'PLATFORM_ADMIN') {
      setAdminOrganisations([])
      setAdminOrganisationsError('')
      return
    }

    let active = true
    setAdminOrganisations(null)
    setAdminOrganisationsError('')
    fetchAdminOrganisations()
      .then((organisations) => {
        if (active) setAdminOrganisations(organisations)
      })
      .catch((requestError) => {
        if (active) {
          setAdminOrganisations([])
          setAdminOrganisationsError(requestError.message)
        }
      })

    return () => {
      active = false
    }
  }, [authUser?.role])

  useEffect(() => {
    if (authUser?.role !== 'PLATFORM_ADMIN') {
      setAdminProviders([])
      setAdminProvidersError('')
      setProviderOrganisationDrafts({})
      return
    }

    let active = true
    setAdminProviders(null)
    setAdminProvidersError('')
    fetchAdminProviders()
      .then((providers) => {
        if (!active) return
        setAdminProviders(providers)
        setProviderOrganisationDrafts(Object.fromEntries(
          providers.map((provider) => [provider.id, provider.organisationId ?? ''])
        ))
      })
      .catch((requestError) => {
        if (active) {
          setAdminProviders([])
          setAdminProvidersError(requestError.message)
        }
      })

    return () => {
      active = false
    }
  }, [authUser?.role])

  useEffect(() => {
    if (authUser?.role !== 'PROVIDER') {
      setProviderServices(null)
      setProviderServicesError('')
      return
    }

    let active = true
    setProviderServices(null)
    setProviderServicesError('')
    fetchProviderServices()
      .then((providerServiceList) => {
        if (active) setProviderServices(providerServiceList)
      })
      .catch((requestError) => {
        if (active) setProviderServicesError(requestError.message)
      })

    return () => {
      active = false
    }
  }, [authUser?.role])

  async function loadSupportRequests() {
    setSupportRequestsStatus('loading')
    setSupportRequestsError('')
    try {
      const requests = await fetchSupportRequests()
      setSupportRequests(requests)
      setSupportRequestsStatus('ready')
    } catch (requestError) {
      setSupportRequests([])
      setSupportRequestsStatus('error')
      setSupportRequestsError(requestError.message)
    }
  }

  async function loadCareProfile() {
    setCareProfileStatus('loading')
    setProfileError('')
    try {
      const profile = await fetchCaregiverProfile()
      setCareProfile(profile)
      setCareProfileStatus('ready')
      setProfileName(profile.displayName)
      setProfilePhone(profile.phoneNumber)
      setProfileLocation(profile.coarseLocation)
      setSupportLocation(profile.coarseLocation)
      setSupportContactId(profile.emergencyContacts?.[0]?.id ?? '')
    } catch (requestError) {
      if (requestError.status === 404) {
        setCareProfileStatus('missing')
      } else {
        setCareProfileStatus('error')
        setProfileError(requestError.message)
      }
    }
  }

  async function handleLogin(event) {
    event.preventDefault()
    setAuthLoading(true)
    setAuthError('')

    try {
      const result = await login(email.trim(), password)
      window.localStorage.setItem('carebnb.token', result.token)
      setAuthUser({ email: email.trim(), role: result.role, permissions: result.permissions ?? [] })
      navigateToView(viewForRole(result.role))
      if (result.role === 'CAREGIVER') {
        void loadCareProfile()
        void loadSupportRequests()
      }
      setPassword('')
    } catch (requestError) {
      setAuthError(requestError.message)
    } finally {
      setAuthLoading(false)
    }
  }

  async function handleSupportRequestSubmit(event) {
    event.preventDefault()
    setSupportRequestLoading(true)
    setSupportRequestError('')
    setSupportRequestResult(null)

    try {
      const request = await createSupportRequest({
        recipientContactId: supportContactId,
        taskCategory: supportTaskCategory,
        coarseLocation: supportLocation.trim(),
        neededAt: new Date(supportNeededAt).toISOString()
      })
      setSupportRequestResult(request)
      setSupportRequests((current) => [request, ...current.filter((item) => item.id !== request.id)])
      setSupportNeededAt('')
    } catch (requestError) {
      setSupportRequestError(requestError.message)
    } finally {
      setSupportRequestLoading(false)
    }
  }

  async function handleSupportRequestRefresh() {
    setSupportRequestLoading(true)
    setSupportRequestError('')
    try {
      setSupportRequestResult(await fetchSupportRequest(supportRequestResult.id))
    } catch (requestError) {
      setSupportRequestError(requestError.message)
    } finally {
      setSupportRequestLoading(false)
    }
  }

  function handleAssistedProfileChange(profile) {
    setCareProfile(profile)
    setCareProfileStatus('ready')
    setProfileName(profile.displayName)
    setProfilePhone(profile.phoneNumber)
    setProfileLocation(profile.coarseLocation)
    setSupportLocation(profile.coarseLocation)
    setSupportContactId((current) =>
      profile.emergencyContacts?.some((contact) => contact.id === current)
        ? current
        : (profile.emergencyContacts?.[0]?.id ?? '')
    )
  }

  function handleAssistedSetupCompleted(profile) {
    handleAssistedProfileChange(profile)
    navigateToView('dashboard')
  }

  function handleLogout() {
    window.localStorage.removeItem('carebnb.token')
    setAuthUser(null)
    navigateToView('login')
    setAdminOrganisations([])
    setOrganisationDrafts({})
    setCareProfile(null)
    setProfileName('')
    setProfilePhone('')
    setProfileLocation('')
    setProfileError('')
    setProfileSuccess('')
    setSupportTaskCategory('')
    setSupportLocation('')
    setSupportNeededAt('')
    setSupportContactId('')
    setSupportRequestError('')
    setSupportRequestResult(null)
    setSupportRequests([])
    setSupportRequestsStatus('loading')
    setSupportRequestsError('')
    // Shortcuts copy the caregiver's zone into the public search, so clear it too.
    setType('')
    setLocation('')
    setAccessibilityFilter([])
    setStatusFilter('')
    void loadServices()
  }

  function toggleRecipientTag(tag) {
    setRecipientTags((current) => current.includes(tag)
      ? current.filter((value) => value !== tag)
      : [...current, tag])
  }

  function startEditingRecipient(recipient) {
    setEditingRecipientId(recipient.id)
    setRecipientName(recipient.displayName)
    setRecipientTags(recipient.coarseAccessibilityTags)
    setRecipientError('')
    setRecipientSuccess('')
  }

  function resetRecipientForm() {
    setEditingRecipientId(null)
    setRecipientName('')
    setRecipientTags([])
  }

  async function handleProfileSubmit(event) {
    event.preventDefault()
    setProfileLoading(true)
    setProfileError('')
    setProfileSuccess('')

    try {
      const profile = careProfile
        ? await updateCaregiverProfile(careProfile.id, {
          displayName: profileName,
          phoneNumber: profilePhone,
          coarseLocation: profileLocation
        })
        : await createCaregiverProfile({
          displayName: profileName,
          phoneNumber: profilePhone,
          coarseLocation: profileLocation
        })
      setCareProfile(profile)
      setProfileName(profile.displayName)
      setProfilePhone(profile.phoneNumber)
      setProfileLocation(profile.coarseLocation)
      setSupportLocation(profile.coarseLocation)
      setProfileSuccess('Perfil guardado com sucesso.')
    } catch (requestError) {
      setProfileError(requestError.message)
    } finally {
      setProfileLoading(false)
    }
  }

  async function handleRecipientSubmit(event) {
    event.preventDefault()
    setRecipientError('')
    setRecipientSuccess('')

    try {
      const request = {
        displayName: recipientName.trim(),
        coarseAccessibilityTags: recipientTags
      }
      const recipient = editingRecipientId
        ? await updateCareRecipient(careProfile.id, editingRecipientId, request)
        : await addCareRecipient(careProfile.id, request)
      setCareProfile((current) => ({
        ...current,
        recipients: editingRecipientId
          ? current.recipients.map((item) => item.id === recipient.id ? recipient : item)
          : [...(current.recipients ?? []), recipient]
      }))
      resetRecipientForm()
      setRecipientSuccess(editingRecipientId ? 'Pessoa acompanhada atualizada.' : 'Pessoa acompanhada adicionada.')
    } catch (requestError) {
      setRecipientError(requestError.message)
    }
  }

  async function handleRemoveRecipient(recipientId) {
    if (!window.confirm('Remover esta pessoa acompanhada do perfil?')) return
    setRecipientError('')
    setRecipientSuccess('')
    try {
      await removeCareRecipient(careProfile.id, recipientId)
      setCareProfile((current) => ({
        ...current,
        recipients: current.recipients.filter((item) => item.id !== recipientId)
      }))
      if (editingRecipientId === recipientId) resetRecipientForm()
      setRecipientSuccess('Pessoa acompanhada removida.')
    } catch (requestError) {
      setRecipientError(requestError.message)
    }
  }

  function startEditingContact(contact) {
    setEditingContactId(contact.id)
    setContactName(contact.displayName)
    setContactPhone(contact.phoneNumber)
    setContactRelationship(contact.relationship ?? '')
    setContactEmail(contact.email ?? '')
    setContactError('')
    setContactSuccess('')
  }

  function resetContactForm() {
    setEditingContactId(null)
    setContactName('')
    setContactPhone('')
    setContactRelationship('')
    setContactEmail('')
  }

  async function handleContactSubmit(event) {
    event.preventDefault()
    setContactError('')
    setContactSuccess('')

    try {
      const request = {
        displayName: contactName.trim(),
        phoneNumber: contactPhone.trim(),
        relationship: contactRelationship.trim(),
        email: contactEmail.trim()
      }
      const contact = editingContactId
        ? await updateEmergencyContact(careProfile.id, editingContactId, request)
        : await addEmergencyContact(careProfile.id, request)
      setCareProfile((current) => ({
        ...current,
        emergencyContacts: editingContactId
          ? current.emergencyContacts.map((item) => item.id === contact.id ? contact : item)
          : [...(current.emergencyContacts ?? []), contact]
      }))
      if (!editingContactId && !careProfile.emergencyContacts?.length) {
        setSupportContactId(contact.id)
      }
      resetContactForm()
      setContactSuccess(editingContactId ? 'Contacto de emergência atualizado.' : 'Contacto de emergência adicionado.')
    } catch (requestError) {
      setContactError(requestError.message)
    }
  }

  async function handleRemoveContact(contactId) {
    if (!window.confirm('Remover este contacto de emergência?')) return
    setContactError('')
    setContactSuccess('')
    try {
      await removeEmergencyContact(careProfile.id, contactId)
      setCareProfile((current) => ({
        ...current,
        emergencyContacts: current.emergencyContacts.filter((item) => item.id !== contactId)
      }))
      if (supportContactId === contactId) {
        setSupportContactId(careProfile.emergencyContacts.find((contact) => contact.id !== contactId)?.id ?? '')
      }
      if (editingContactId === contactId) resetContactForm()
      setContactSuccess('Contacto de emergência removido.')
    } catch (requestError) {
      setContactError(requestError.message)
    }
  }

  function handleSearch(event) {
    event.preventDefault()
    runSearch({ nextType: type })
  }

  function runSearch({ nextType, zone = location, tags = accessibilityFilter, status = statusFilter }) {
    setType(nextType)
    setLocation(zone)
    setAccessibilityFilter(tags)
    setStatusFilter(status)
    handleCloseDetails()
    focusResultsWhenReady.current = true
    navigateToView('services')
    void loadServices({ type: nextType, coarseLocation: zone, accessibilityTags: tags, status })
  }

  // Repeats the search behind the visible results, ignoring form edits not searched yet.
  function refineSearch(changes) {
    runSearch({
      nextType: searchedFilters.type ?? '',
      zone: searchedFilters.coarseLocation ?? '',
      tags: searchedFilters.accessibilityTags ?? [],
      status: searchedFilters.status ?? '',
      ...changes
    })
  }

  async function handleViewDetails(serviceId) {
    setDetailLoading(true)
    setDetailError('')
    setServiceDetail(null)

    try {
      const detail = await fetchServiceDetails(serviceId)
      setServiceDetail(detail)
    } catch (requestError) {
      setDetailError(requestError.message)
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleProviderStatusSave(event, service) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setProviderSavingId(service.id)
    setProviderStatusMessage('')
    setProviderServicesError('')

    try {
      const updated = await updateProviderServiceStatus(service.id, {
        status: form.get('status'),
        operatingHours: form.get('operatingHours').trim(),
        officialNotice: form.get('officialNotice').trim(),
        accessibilityTags: form.getAll('accessibilityTags')
      })
      setProviderServices((current) => current.map((item) => (
        item.id === updated.id ? updated : item
      )))
      setServices((current) => current.map((item) => (
        item.id === updated.id ? updated : item
      )))
      setServiceDetail((current) => current?.id === updated.id ? updated : current)
      setProviderStatusMessage(`${updated.name}: estado oficial guardado.`)
    } catch (requestError) {
      setProviderServicesError(requestError.message)
    } finally {
      setProviderSavingId(null)
    }
  }

  async function handleVerificationChange(organisation) {
    setVerificationLoadingId(organisation.id)
    setVerificationError('')
    setVerificationMessage('')

    try {
      const updatedOrganisation = await setOrganisationVerification(
        organisation.id,
        !organisation.verified
      )
      setAdminOrganisations((current) => current.map((item) => (
        item.id === updatedOrganisation.id ? updatedOrganisation : item
      )))
      setServices((current) => current.map((service) => (
        service.organisationId === updatedOrganisation.id
          ? {
            ...service,
            verified: updatedOrganisation.verified,
            ...publicOrganisationFields(updatedOrganisation)
          }
          : service
      )))
      setServiceDetail((current) => (
        current?.organisationId === updatedOrganisation.id
          ? {
            ...current,
            verified: updatedOrganisation.verified,
            ...publicOrganisationFields(updatedOrganisation)
          }
          : current
      ))
      setVerificationMessage(
        updatedOrganisation.verified
          ? `${updatedOrganisation.name} foi verificada.`
          : `A verificação de ${updatedOrganisation.name} foi removida.`
      )
    } catch (requestError) {
      setVerificationError(requestError.message)
    } finally {
      setVerificationLoadingId(null)
    }
  }

  async function handleProviderAssignmentSubmit(event, provider) {
    event.preventDefault()
    const organisationId = providerOrganisationDrafts[provider.id]
    if (!organisationId) {
      setProviderAssignmentError('Selecione uma organização.')
      return
    }

    setProviderAssignmentSavingId(provider.id)
    setProviderAssignmentMessage('')
    setProviderAssignmentError('')

    try {
      const updatedProvider = await assignProviderOrganisation(provider.id, organisationId)
      setAdminProviders((current) => current.map((item) => (
        item.id === updatedProvider.id ? updatedProvider : item
      )))
      setProviderOrganisationDrafts((current) => ({
        ...current,
        [updatedProvider.id]: updatedProvider.organisationId
      }))
      setProviderAssignmentMessage(
        `${updatedProvider.email} foi associado a ${updatedProvider.organisationName}.`
      )
    } catch (requestError) {
      setProviderAssignmentError(requestError.message)
    } finally {
      setProviderAssignmentSavingId(null)
    }
  }

  function handleOrganisationFieldChange(organisation, field, value) {
    setOrganisationDrafts((current) => ({
      ...current,
      [organisation.id]: {
        ...(current[organisation.id] ?? {
          officialEmail: organisation.officialEmail ?? '',
          officialPhone: organisation.officialPhone ?? '',
          website: organisation.website ?? '',
          coarseLocation: organisation.coarseLocation ?? ''
        }),
        [field]: value
      }
    }))
  }

  async function handleOrganisationDetailsSubmit(event, organisation) {
    event.preventDefault()
    setDetailsSavingId(organisation.id)
    setDetailsError('')
    setDetailsMessage('')

    const details = organisationDrafts[organisation.id] ?? {
      officialEmail: organisation.officialEmail ?? '',
      officialPhone: organisation.officialPhone ?? '',
      website: organisation.website ?? '',
      coarseLocation: organisation.coarseLocation ?? ''
    }

    try {
      const updatedOrganisation = await updateOrganisationDetails(organisation.id, details)
      const updatedDetails = {
        officialEmail: updatedOrganisation.officialEmail ?? '',
        officialPhone: updatedOrganisation.officialPhone ?? '',
        website: updatedOrganisation.website ?? '',
        coarseLocation: updatedOrganisation.coarseLocation ?? ''
      }
      setAdminOrganisations((current) => current.map((item) => (
        item.id === updatedOrganisation.id ? updatedOrganisation : item
      )))
      setOrganisationDrafts((current) => ({ ...current, [organisation.id]: updatedDetails }))
      setServices((current) => current.map((service) => (
        service.organisationId === updatedOrganisation.id
          ? {
            ...service,
            ...publicOrganisationFields(updatedOrganisation)
          }
          : service
      )))
      setServiceDetail((current) => (
        current?.organisationId === updatedOrganisation.id
          ? {
            ...current,
            ...publicOrganisationFields(updatedOrganisation)
          }
          : current
      ))
      setDetailsMessage(`Os dados públicos de ${updatedOrganisation.name} foram guardados.`)
    } catch (requestError) {
      setDetailsError(requestError.message)
    } finally {
      setDetailsSavingId(null)
    }
  }

  function handleCloseDetails() {
    setServiceDetail(null)
    setDetailError('')
  }

  async function handleAsk(event) {
    event.preventDefault()
    const trimmedQuestion = question.trim()

    if (!trimmedQuestion) {
      return
    }

    setAssistantLoading(true)
    setAssistantError('')
    setAssistantResult(null)

    try {
      const result = await askNavigator(trimmedQuestion)
      setAssistantResult(result)
    } catch (requestError) {
      setAssistantError(requestError.message)
    } finally {
      setAssistantLoading(false)
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
      <header className="mb-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-900 text-white">
              <NavigationIcon name="network" />
            </span>
            <div>
              <h1 className="text-3xl font-black leading-tight sm:text-4xl">CareBnB</h1>
              <p className="text-sm font-semibold text-slate-700">Rede de apoio a cuidadores informais</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              aria-pressed={largeText}
              className="min-h-12 rounded-xl border-2 border-slate-700 bg-white px-4 py-2 font-bold text-slate-950 hover:bg-slate-100"
              onClick={() => setLargeText((current) => !current)}
              type="button"
            >
              {largeText ? 'Reduzir texto' : 'Aumentar texto'}
            </button>
            {authUser ? (
              <div className="flex flex-wrap items-center gap-x-3 rounded-xl border-2 border-emerald-700 bg-emerald-50 px-3 py-1">
                <div className="min-w-0">
                  <p className="break-all font-semibold">{authUser.email}</p>
                  <p className="text-sm">{ROLE_LABELS[authUser.role] ?? 'Utilizador'}</p>
                </div>
                <button
                  className="inline-flex min-h-12 items-center font-bold underline"
                  type="button"
                  onClick={handleLogout}
                >
                  Terminar sessão
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {activeView === 'services' ? (
          <section className="relative flex flex-col items-center justify-between gap-5 overflow-hidden rounded-3xl bg-emerald-950 px-6 py-7 text-white shadow-lg sm:flex-row sm:px-10 sm:py-9">
            <div className="relative z-10 max-w-2xl">
              <p className="font-bold uppercase tracking-[0.16em] text-emerald-200">Apoio simples, perto de si</p>
              <h2 className="mt-2 text-3xl font-black leading-tight sm:text-4xl">
                Mais apoio para cuidar, todos os dias.
              </h2>
              <p className="mt-3 max-w-xl text-lg text-emerald-50">
                Encontre serviços locais, organize a sua rede de confiança e saiba sempre como pedir ajuda.
              </p>
              <a
                className="mt-5 inline-flex min-h-12 items-center rounded-xl bg-white px-5 py-3 font-bold text-emerald-950 hover:bg-emerald-100"
                href={`#${TOOL_ROUTES.services}`}
              >
                Explorar serviços
              </a>
            </div>
            <CareIllustration />
          </section>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Áreas da plataforma"
            className={`flex flex-wrap gap-2 ${
              authUser?.role === 'CAREGIVER' ? 'min-[360px]:max-sm:grid min-[360px]:max-sm:w-full min-[360px]:max-sm:grid-cols-2' : ''
            }`}
          >
            {[
              { id: 'dashboard', label: 'Acesso rápido', icon: 'dashboard', visible: authUser?.role === 'CAREGIVER' },
              { id: 'services', label: 'Encontrar serviços', icon: 'services', visible: true },
              { id: 'assistant', label: 'Assistente', icon: 'assistant', visible: authUser?.role !== 'PROVIDER' },
              { id: 'network', label: 'A minha rede', icon: 'network', visible: authUser?.role === 'CAREGIVER' },
              { id: 'requests', label: 'Pedidos recebidos', icon: 'network', visible: authUser?.role === 'SUPPORT_MEMBER' },
              { id: 'provider', label: 'Os meus serviços', icon: 'provider', visible: authUser?.role === 'PROVIDER' },
              { id: 'admin', label: 'Administração', icon: 'admin', visible: authUser?.role === 'PLATFORM_ADMIN' },
              { id: 'login', label: 'Iniciar sessão', icon: 'login', visible: !authUser }
            ].filter((item) => item.visible).map((item) => (
              <a
                key={item.id}
                aria-current={activeView === item.id ? 'page' : undefined}
                className={`inline-flex min-h-12 items-center gap-2 rounded-xl border-2 px-3 py-2 font-bold sm:px-4 ${
                  activeView === item.id
                    ? 'border-emerald-950 bg-emerald-950 text-white'
                    : 'border-slate-300 bg-white text-slate-900 hover:bg-emerald-50'
                }`}
                href={`#${TOOL_ROUTES[item.id]}`}
              >
                <NavigationIcon name={item.icon} />
                {item.label}
              </a>
            ))}
          </nav>
          {activeView !== 'dashboard' ? (
            <p className="text-sm font-semibold text-slate-700">
              Informação de disponibilidade deve ser confirmada diretamente.
            </p>
          ) : null}
        </div>
      </header>

      <div id="view-login" hidden={activeView !== 'login'}>
        {!authUser ? (
          <>
            <ToolHeading
              name="login"
              title="Iniciar sessão"
              description="Entre na sua conta para gerir a sua rede ou as ferramentas da sua organização."
            />
            <section className="mb-6 rounded-2xl border-2 border-sky-800 bg-sky-50 p-5" aria-labelledby="login-title">
              <h2 id="login-title" className="text-2xl font-bold">Aceder à conta</h2>
              <p className="mt-2 text-slate-700">
                As permissões são verificadas pelo servidor quando utiliza cada funcionalidade.
              </p>
              <form className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto]" onSubmit={handleLogin}>
                <label>
                  <span className="block font-semibold">Email</span>
                  <input
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    type="email"
                    autoComplete="email"
                    required
                  />
                </label>
                <label>
                  <span className="block font-semibold">Palavra-passe</span>
                  <input
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    type="password"
                    autoComplete="current-password"
                    required
                  />
                </label>
                <button
                  className="min-h-12 self-end rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900 disabled:opacity-60"
                  type="submit"
                  disabled={authLoading}
                >
                  {authLoading ? 'A entrar...' : 'Entrar'}
                </button>
              </form>
              {authError ? <p className="mt-4 font-semibold text-red-950" role="alert">{authError}</p> : null}
            </section>
          </>
        ) : (
          <section className="mb-6 flex flex-col items-center gap-4 rounded-2xl border-2 border-emerald-800 bg-emerald-50 p-6 text-center sm:flex-row sm:text-left">
            <ToolIllustration name="login" />
            <div>
              <h2 className="text-2xl font-bold">A sessão já está iniciada.</h2>
              <p className="mt-2">Aceda à sua área para continuar.</p>
              <a
                className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-900 px-5 py-3 font-bold text-white"
                href={`#${TOOL_ROUTES[viewForRole(authUser.role)]}`}
              >
                <NavigationIcon name={viewForRole(authUser.role)} />
                Continuar
              </a>
            </div>
          </section>
        )}
      </div>

      <div id="view-dashboard" hidden={activeView !== 'dashboard'}>
      {authUser?.role === 'CAREGIVER' ? (
        <>
        <section className="mb-6 rounded-2xl border-2 border-sky-800 bg-sky-50 p-5" aria-labelledby="dashboard-search-title">
          <h2 id="dashboard-search-title" className="text-2xl font-bold">Do que precisa agora?</h2>
          <p className="mt-1 text-slate-800">
            {careProfile?.coarseLocation
              ? `Um toque pesquisa na sua zona: ${careProfile.coarseLocation}.`
              : 'Um toque pesquisa em todas as zonas.'}
          </p>
          <div className="mt-4 grid gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3">
            {QUICK_SERVICE_FILTERS.map(([serviceType, label]) => (
              <button
                key={serviceType}
                className="min-h-16 rounded-xl bg-sky-800 px-1 py-3 text-lg font-bold text-white last:min-[360px]:max-sm:col-span-2 hover:bg-sky-900"
                onClick={() => runSearch({
                  nextType: serviceType,
                  zone: careProfile?.coarseLocation ?? '',
                  tags: [],
                  status: ''
                })}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        </section>
        <section className="mb-8 rounded-2xl border-2 border-emerald-800 bg-emerald-50 p-5" aria-labelledby="dashboard-contacts-title">
          <h2 id="dashboard-contacts-title" className="text-2xl font-bold">Os meus contactos de emergência</h2>
          {careProfile?.emergencyContacts?.length ? (
            <EmergencyContactCalls contacts={careProfile.emergencyContacts} />
          ) : !careProfile && careProfileStatus === 'loading' ? (
            <p className="mt-3" role="status">A carregar os seus contactos...</p>
          ) : !careProfile && careProfileStatus === 'error' ? (
            <div className="mt-3" role="alert">
              <p className="font-semibold text-red-950">Não foi possível carregar os seus contactos.</p>
              <button
                className="mt-2 min-h-12 rounded-xl border-2 border-slate-700 bg-white px-5 py-3 font-bold"
                onClick={() => void loadCareProfile()}
                type="button"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <p className="mt-3">Ainda não tem contactos de emergência guardados.</p>
          )}
          <a
            className="mt-3 inline-flex min-h-12 items-center font-bold underline"
            href={`#${TOOL_ROUTES.network}`}
          >
            Gerir contactos e pedir apoio
          </a>
        </section>

        <section className="mb-8 rounded-2xl border-2 border-sky-800 bg-sky-50 p-5" aria-labelledby="dashboard-assisted-setup-title">
          <h2 id="dashboard-assisted-setup-title" className="text-2xl font-bold">Configurar perfil com ajuda de um familiar</h2>
          <p className="mt-1 text-slate-800">
            Um familiar pode acompanhá-lo passo a passo para preencher o perfil básico e os contactos de emergência nesta conta.
          </p>
          <a
            className="mt-3 inline-flex min-h-12 items-center rounded-xl bg-sky-800 px-5 py-3 font-bold text-white hover:bg-sky-900"
            href={`#${TOOL_ROUTES.assistedSetup}`}
          >
            Abrir configuração acompanhada
          </a>
        </section>

        <section className="mb-8 rounded-2xl border-2 border-amber-800 bg-amber-50 p-5" aria-labelledby="dashboard-requests-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="dashboard-requests-title" className="text-2xl font-bold">Os meus pedidos de apoio</h2>
            <button
              className="min-h-12 rounded-xl border-2 border-amber-800 bg-white px-5 py-2 font-bold hover:bg-amber-100"
              onClick={() => {
                if (authUser?.role === 'CAREGIVER') void loadSupportRequests()
              }}
              type="button"
            >
              Atualizar estado
            </button>
          </div>
          {supportRequestsStatus === 'loading' ? (
            <p className="mt-3" role="status">A carregar os seus pedidos...</p>
          ) : supportRequestsStatus === 'error' ? (
            <div className="mt-3" role="alert">
              <p className="font-semibold text-red-950">{supportRequestsError || 'Não foi possível carregar os seus pedidos.'}</p>
              <button
                className="mt-2 min-h-12 rounded-xl border-2 border-slate-700 bg-white px-5 py-3 font-bold"
                onClick={() => void loadSupportRequests()}
                type="button"
              >
                Tentar novamente
              </button>
            </div>
          ) : supportRequests.length ? (
            <ul className="mt-3 space-y-3">
              {supportRequests.map((request) => (
                <li key={request.id} className="rounded-xl border-2 border-amber-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-bold">
                        {SUPPORT_TASK_CATEGORY_LABELS[request.taskCategory] ?? request.taskCategory}
                      </p>
                      <p className="text-sm text-slate-700">
                        {request.coarseLocation}
                        {request.neededAt ? ` · ${formatRequestDate(request.neededAt)}` : ''}
                      </p>
                    </div>
                    <span className="rounded-lg border-2 border-emerald-700 bg-emerald-100 px-3 py-1 font-bold text-emerald-950">
                      {SUPPORT_REQUEST_STATUS_LABELS[request.status] ?? request.status}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-700">
                    {NOTIFICATION_STATUS_LABELS[request.notification?.status] ?? 'Estado da notificação desconhecido.'}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3">Ainda não tem pedidos de apoio registados.</p>
          )}
        </section>
        </>
      ) : (
        <AccessPrompt name="network" title="Acesso rápido" />
      )}
      </div>

      <section
        className="mb-6 grid gap-4 rounded-2xl border-2 border-red-800 bg-red-50 p-5 sm:grid-cols-[1fr_auto_auto] sm:items-center"
        aria-labelledby="emergency-title"
      >
        <div>
          <h2 id="emergency-title" className="text-xl font-black text-red-950">Precisa de ajuda urgente?</h2>
          <p className="mt-1 text-slate-900">Em perigo imediato, ligue 112. Para aconselhamento de saúde, contacte o SNS 24.</p>
        </div>
        <a
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-red-800 px-5 py-3 text-lg font-bold text-white hover:bg-red-950"
          href="tel:112"
        >
          Ligar 112
        </a>
        <a
          className="inline-flex min-h-12 items-center justify-center rounded-xl border-2 border-red-800 bg-white px-5 py-3 font-bold text-red-950 hover:bg-red-100"
          href="tel:808242424"
        >
          SNS 24 · 808 24 24 24
        </a>
      </section>

      <div id="view-admin" hidden={activeView !== 'admin'}>
      {authUser?.role === 'PLATFORM_ADMIN' ? (
        <>
        <ToolHeading
          name="admin"
          title="Administração de organizações"
          description="Verifique organizações, atualize contactos públicos e associe prestadores."
        />
        <section
          className="mb-8 rounded-2xl border-2 border-violet-800 bg-violet-50 p-5"
          aria-labelledby="organisation-verification-title"
        >
          <h2 id="organisation-verification-title" className="text-2xl font-bold">
            Verificação de organizações
          </h2>
          <p className="mt-2 text-slate-800">
            Os contactos e a localização só ficam públicos depois de verificar a organização.
            Os dados detalhados permanecem disponíveis aqui para análise e edição administrativa.
            A autorização também é validada pelo servidor.
          </p>

          {adminOrganisationsError ? (
            <p className="mt-4 font-semibold text-red-950" role="alert">
              {adminOrganisationsError}
            </p>
          ) : null}

          {verificationMessage ? (
            <p className="mt-4 font-semibold text-emerald-900" role="status">
              {verificationMessage}
            </p>
          ) : null}
          {verificationError ? (
            <p className="mt-4 font-semibold text-red-950" role="alert">
              {verificationError}
            </p>
          ) : null}
          {detailsMessage ? (
            <p className="mt-4 font-semibold text-emerald-900" role="status">
              {detailsMessage}
            </p>
          ) : null}
          {detailsError ? (
            <p className="mt-4 font-semibold text-red-950" role="alert">
              {detailsError}
            </p>
          ) : null}

          {adminOrganisations === null ? (
            <p className="mt-4 rounded-xl border-2 border-slate-300 bg-white p-4" role="status">
              A carregar organizações...
            </p>
          ) : adminOrganisationsError ? null : adminOrganisations.length === 0 ? (
            <p className="mt-4 rounded-xl border-2 border-slate-300 bg-white p-4">
              Não há organizações registadas.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {adminOrganisations.map((organisation) => (
                <li
                  className="rounded-xl border-2 border-slate-300 bg-white p-4"
                  key={organisation.id}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold">{organisation.name}</h3>
                      <p className="text-sm font-semibold text-slate-700">
                        {organisation.verified ? 'Verificada' : 'Por verificar'}
                      </p>
                    </div>
                    <button
                      className="min-h-12 rounded-xl border-2 border-violet-900 px-5 py-3 font-bold text-violet-950 hover:bg-violet-100 disabled:cursor-wait disabled:opacity-60"
                      type="button"
                      disabled={verificationLoadingId !== null || detailsSavingId !== null}
                      onClick={() => void handleVerificationChange(organisation)}
                    >
                      {verificationLoadingId === organisation.id
                        ? 'A guardar...'
                        : organisation.verified
                          ? 'Revogar verificação'
                          : 'Verificar organização'}
                    </button>
                  </div>
                  <h4 className="mt-4 font-bold">Contactos públicos e localização</h4>
                  <form
                    className="mt-3 grid gap-3 sm:grid-cols-2"
                    onSubmit={(event) => void handleOrganisationDetailsSubmit(event, organisation)}
                  >
                    <label>
                      <span className="block font-semibold">Email oficial</span>
                      <input
                        className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-3 py-2"
                        type="email"
                        maxLength={320}
                        value={(organisationDrafts[organisation.id] ?? organisation).officialEmail ?? ''}
                        onChange={(event) => handleOrganisationFieldChange(
                          organisation, 'officialEmail', event.target.value
                        )}
                        disabled={detailsSavingId !== null || verificationLoadingId !== null}
                      />
                    </label>
                    <label>
                      <span className="block font-semibold">Telefone oficial</span>
                      <input
                        className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-3 py-2"
                        type="tel"
                        maxLength={40}
                        value={(organisationDrafts[organisation.id] ?? organisation).officialPhone ?? ''}
                        onChange={(event) => handleOrganisationFieldChange(
                          organisation, 'officialPhone', event.target.value
                        )}
                        disabled={detailsSavingId !== null || verificationLoadingId !== null}
                      />
                    </label>
                    <label>
                      <span className="block font-semibold">Website (HTTP ou HTTPS)</span>
                      <input
                        className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-3 py-2"
                        type="url"
                        maxLength={2048}
                        value={(organisationDrafts[organisation.id] ?? organisation).website ?? ''}
                        onChange={(event) => handleOrganisationFieldChange(
                          organisation, 'website', event.target.value
                        )}
                        disabled={detailsSavingId !== null || verificationLoadingId !== null}
                      />
                    </label>
                    <label>
                      <span className="block font-semibold">Zona aproximada</span>
                      <input
                        className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-3 py-2"
                        type="text"
                        maxLength={120}
                        value={(organisationDrafts[organisation.id] ?? organisation).coarseLocation ?? ''}
                        onChange={(event) => handleOrganisationFieldChange(
                          organisation, 'coarseLocation', event.target.value
                        )}
                        disabled={detailsSavingId !== null || verificationLoadingId !== null}
                      />
                    </label>
                    <button
                      className="min-h-12 rounded-xl bg-violet-900 px-5 py-3 font-bold text-white hover:bg-violet-950 disabled:cursor-wait disabled:opacity-60 sm:col-span-2"
                      type="submit"
                      disabled={detailsSavingId !== null || verificationLoadingId !== null}
                    >
                      {detailsSavingId === organisation.id ? 'A guardar...' : 'Guardar dados públicos'}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-8 border-t-2 border-violet-200 pt-5">
            <h3 className="text-xl font-bold">Associar prestadores a organizações</h3>
            <p className="mt-2 text-slate-800">
              A associação identifica a organização do prestador; só organizações verificadas podem publicar estado oficial.
            </p>
            {adminProvidersError ? (
              <p className="mt-4 font-semibold text-red-950" role="alert">{adminProvidersError}</p>
            ) : null}
            {providerAssignmentMessage ? (
              <p className="mt-4 font-semibold text-emerald-950" role="status">{providerAssignmentMessage}</p>
            ) : null}
            {providerAssignmentError ? (
              <p className="mt-4 font-semibold text-red-950" role="alert">{providerAssignmentError}</p>
            ) : null}
            {adminProviders === null ? (
              <p className="mt-4 rounded-xl border-2 border-slate-300 bg-white p-4" role="status">
                A carregar prestadores...
              </p>
            ) : adminProvidersError ? null : adminProviders.length === 0 ? (
              <p className="mt-4">Não há contas de prestador registadas.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {adminProviders.map((provider) => (
                  <li key={provider.id} className="rounded-xl border-2 border-slate-300 bg-white p-4">
                    <p className="font-bold">{provider.email}</p>
                    <p className="text-sm text-slate-700">
                      Organização atual: {provider.organisationName ?? 'Sem organização'}
                      {provider.organisationName
                        ? ` · ${provider.organisationVerified ? 'Verificada' : 'Por verificar'}`
                        : ''}
                    </p>
                    <form
                      className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]"
                      onSubmit={(event) => void handleProviderAssignmentSubmit(event, provider)}
                    >
                      <label className="grid gap-1">
                        Organização
                        <select
                          className="min-h-12 rounded-lg border-2 border-slate-500 bg-white px-3"
                          value={providerOrganisationDrafts[provider.id] ?? ''}
                          onChange={(event) => setProviderOrganisationDrafts((current) => ({
                            ...current,
                            [provider.id]: event.target.value
                          }))}
                          required
                          disabled={!adminOrganisations?.length || providerAssignmentSavingId !== null}
                        >
                          <option value="" disabled>Selecione uma organização</option>
                          {(adminOrganisations ?? []).map((organisation) => (
                            <option key={organisation.id} value={organisation.id}>
                              {organisation.name}{organisation.verified ? ' · Verificada' : ' · Por verificar'}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="min-h-12 self-end rounded-xl bg-violet-900 px-5 py-3 font-bold text-white hover:bg-violet-950 disabled:cursor-wait disabled:opacity-60"
                        type="submit"
                        disabled={!adminOrganisations?.length || providerAssignmentSavingId !== null}
                      >
                        {providerAssignmentSavingId === provider.id ? 'A guardar...' : 'Guardar associação'}
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
        </>
      ) : (
        <AccessPrompt name="admin" title="Administração da plataforma" />
      )}
      </div>

      <div id="view-requests" hidden={activeView !== 'requests'}>
      {authUser?.role === 'SUPPORT_MEMBER' ? (
        <>
          <ToolHeading
            name="network"
            title="Pedidos recebidos"
            description="Veja quem precisa de ajuda e responda se pode ou não ajudar."
          />
          <AssignedSupportRequests />
        </>
      ) : (
        <AccessPrompt name="network" title="Pedidos recebidos" />
      )}
      </div>

      <div id="view-assisted-setup" hidden={activeView !== 'assistedSetup'}>
      {authUser?.role === 'CAREGIVER' ? (
        <AssistedProfileSetup
          accountEmail={authUser.email}
          profile={careProfile}
          profileStatus={careProfileStatus}
          onProfileChange={handleAssistedProfileChange}
          onCompleted={handleAssistedSetupCompleted}
        />
      ) : (
        <AccessPrompt name="network" title="Configuração acompanhada" />
      )}
      </div>

      <div id="view-network" hidden={activeView !== 'network'}>
      {authUser?.role === 'CAREGIVER' ? (
        <>
        <ToolHeading
          name="network"
          title="A minha rede de apoio"
          description="Mantenha o seu perfil, os contactos de confiança e os pedidos de apoio num só lugar."
        />
        <section className="mb-8 rounded-2xl border-2 border-emerald-800 bg-emerald-50 p-5" aria-labelledby="profile-title">
          <h2 id="profile-title" className="text-2xl font-bold">Perfil do cuidador</h2>
          <p className="mt-2 text-slate-800">
            Guarde apenas informação operacional. Não introduza diagnósticos, notas médicas ou documentos.
          </p>
          <a
            className="mt-3 inline-flex min-h-12 items-center font-bold underline"
            href={`#${TOOL_ROUTES.assistedSetup}`}
          >
            Configurar com ajuda de um familiar (configuração acompanhada)
          </a>

          <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={handleProfileSubmit}>
            <label>
              <span className="block font-semibold">Nome de apresentação</span>
              <input
                className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                value={profileName}
                onChange={(event) => setProfileName(event.target.value)}
                maxLength={120}
                required
              />
            </label>
            <label>
              <span className="block font-semibold">Telefone de contacto</span>
              <input
                className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                value={profilePhone}
                onChange={(event) => setProfilePhone(event.target.value)}
                placeholder="+351 912 345 678"
                type="tel"
                required
              />
            </label>
            <label>
              <span className="block font-semibold">Zona aproximada</span>
              <input
                className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                value={profileLocation}
                onChange={(event) => setProfileLocation(event.target.value)}
                placeholder="Ex.: Boavista"
                maxLength={120}
                required
              />
              <span className="mt-1 block text-sm text-slate-700">Indique apenas bairro ou paróquia, não a morada.</span>
            </label>
            <button
              className="min-h-12 self-end rounded-xl bg-emerald-800 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-900 disabled:opacity-60 sm:col-span-2"
              type="submit"
              disabled={profileLoading}
            >
              {profileLoading ? 'A guardar...' : careProfile ? 'Atualizar perfil' : 'Criar perfil'}
            </button>
          </form>

          {profileError ? <p className="mt-4 font-semibold text-red-950" role="alert">{profileError}</p> : null}
          {profileSuccess ? <p className="mt-4 font-semibold text-emerald-950" role="status">{profileSuccess}</p> : null}

          {careProfile ? (
            <form className="mt-6 border-t-2 border-emerald-200 pt-5" onSubmit={handleRecipientSubmit}>
              <h3 className="text-xl font-bold">
                {editingRecipientId ? 'Editar pessoa acompanhada' : 'Adicionar pessoa acompanhada'}
              </h3>
              <p className="mt-2 text-slate-800">
                Use um nome curto para a identificar. Guarde apenas necessidades operacionais, sem dados clínicos.
              </p>
              <label className="mt-4 block">
                <span className="block font-semibold">Nome</span>
                <input
                  className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                  value={recipientName}
                  onChange={(event) => setRecipientName(event.target.value)}
                  maxLength={120}
                  required
                />
              </label>
              <fieldset className="mt-4">
                <legend className="font-semibold">Tags de acessibilidade</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {ACCESSIBILITY_TAGS.map(([tag, label]) => (
                    <label key={tag} className="flex min-h-12 items-center gap-3 rounded-xl border-2 border-slate-400 bg-white px-4 py-2">
                      <input
                        className="h-5 w-5"
                        type="checkbox"
                        checked={recipientTags.includes(tag)}
                        onChange={() => toggleRecipientTag(tag)}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <button
                className="mt-4 min-h-12 rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900"
                type="submit"
              >
                {editingRecipientId ? 'Guardar alterações' : 'Adicionar pessoa'}
              </button>
              {editingRecipientId ? (
                <button
                  className="ml-3 min-h-12 rounded-xl border-2 border-slate-600 px-6 py-3 text-lg font-bold hover:bg-white"
                  type="button"
                  onClick={resetRecipientForm}
                >
                  Cancelar
                </button>
              ) : null}
              {recipientError ? <p className="mt-3 font-semibold text-red-950" role="alert">{recipientError}</p> : null}
              {recipientSuccess ? <p className="mt-3 font-semibold text-emerald-950" role="status">{recipientSuccess}</p> : null}
            </form>
          ) : null}

          {careProfile?.recipients?.length ? (
            <div className="mt-5">
              <h3 className="font-bold">Destinatários configurados</h3>
              <ul className="mt-2 space-y-2">
                {careProfile.recipients.map((recipient) => (
                  <li key={recipient.id} className="rounded-xl border-2 border-emerald-200 bg-white p-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-bold">{recipient.displayName}</p>
                        <p className="text-sm text-slate-700">
                          {recipient.coarseAccessibilityTags.length
                            ? recipient.coarseAccessibilityTags.map((tag) => ACCESSIBILITY_TAG_LABELS[tag] ?? tag).join(', ')
                            : 'Sem tags de acessibilidade'}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          className="inline-flex min-h-12 items-center rounded-lg border-2 border-sky-700 px-3 py-2 font-bold text-sky-900"
                          type="button"
                          onClick={() => startEditingRecipient(recipient)}
                        >
                          Editar
                        </button>
                        <button
                          className="inline-flex min-h-12 items-center rounded-lg border-2 border-red-700 px-3 py-2 font-bold text-red-900"
                          type="button"
                          onClick={() => void handleRemoveRecipient(recipient.id)}
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {careProfile ? (
            <form className="mt-6 border-t-2 border-emerald-200 pt-5" onSubmit={handleContactSubmit}>
              <h3 className="text-xl font-bold">
                {editingContactId ? 'Editar contacto de emergência' : 'Adicionar contacto de emergência'}
              </h3>
              <p className="mt-2 text-slate-800">
                Guarde quem deve ser contactado rapidamente se a sua rotina de apoio falhar.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label>
                  <span className="block font-semibold">Nome</span>
                  <input
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    value={contactName}
                    onChange={(event) => setContactName(event.target.value)}
                    maxLength={120}
                    required
                  />
                </label>
                <label>
                  <span className="block font-semibold">Telefone</span>
                  <input
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    value={contactPhone}
                    onChange={(event) => setContactPhone(event.target.value)}
                    placeholder="+351 912 345 678"
                    type="tel"
                    required
                  />
                </label>
                <label className="sm:col-span-2">
                  <span className="block font-semibold">Relação (opcional)</span>
                  <input
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    value={contactRelationship}
                    onChange={(event) => setContactRelationship(event.target.value)}
                    placeholder="Ex.: Filha, vizinho"
                    maxLength={60}
                  />
                </label>
                <label className="sm:col-span-2">
                  <span className="block font-semibold">Email (opcional)</span>
                  <input
                    aria-describedby="contact-email-hint"
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    value={contactEmail}
                    onChange={(event) => setContactEmail(event.target.value)}
                    maxLength={320}
                    type="email"
                  />
                </label>
                <p id="contact-email-hint" className="text-sm text-slate-700 sm:col-span-2">
                  Use o email da conta desta pessoa no CareBnB para que ela possa aceitar ou recusar os seus pedidos.
                </p>
              </div>
              <button
                className="mt-4 min-h-12 rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900"
                type="submit"
              >
                {editingContactId ? 'Guardar alterações' : 'Adicionar contacto'}
              </button>
              {editingContactId ? (
                <button
                  className="ml-3 min-h-12 rounded-xl border-2 border-slate-600 px-6 py-3 text-lg font-bold hover:bg-white"
                  type="button"
                  onClick={resetContactForm}
                >
                  Cancelar
                </button>
              ) : null}
              {contactError ? <p className="mt-3 font-semibold text-red-950" role="alert">{contactError}</p> : null}
              {contactSuccess ? <p className="mt-3 font-semibold text-emerald-950" role="status">{contactSuccess}</p> : null}
            </form>
          ) : null}

          {careProfile?.emergencyContacts?.length ? (
            <div className="mt-5">
              <h3 className="font-bold">Contactos de emergência</h3>
              <ul className="mt-2 space-y-2">
                {careProfile.emergencyContacts.map((contact) => (
                  <li key={contact.id} className="rounded-xl border-2 border-emerald-200 bg-white p-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-bold">{contact.displayName}</p>
                        <p className="text-sm text-slate-700">
                          {contact.phoneNumber}{contact.relationship ? ` · ${contact.relationship}` : ''}
                        </p>
                        {contact.email ? (
                          <p className="break-all text-sm text-slate-700">Responde com a conta {contact.email}</p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <a
                          className="inline-flex min-h-12 items-center rounded-lg border-2 border-emerald-700 px-3 py-2 font-bold text-emerald-900"
                          href={`tel:${contact.phoneNumber}`}
                          aria-label={`Ligar para ${contact.displayName}`}
                        >
                          Ligar
                        </a>
                        <button
                          className="inline-flex min-h-12 items-center rounded-lg border-2 border-sky-700 px-3 py-2 font-bold text-sky-900"
                          type="button"
                          onClick={() => startEditingContact(contact)}
                        >
                          Editar
                        </button>
                        <button
                          className="inline-flex min-h-12 items-center rounded-lg border-2 border-red-700 px-3 py-2 font-bold text-red-900"
                          type="button"
                          onClick={() => void handleRemoveContact(contact.id)}
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {careProfile ? (
            <form
              className="mt-6 border-t-2 border-emerald-200 pt-5"
              onSubmit={handleSupportRequestSubmit}
              aria-labelledby="support-request-title"
            >
              <h3 id="support-request-title" className="text-xl font-bold">Pedir apoio</h3>
              <p className="mt-2 text-slate-800">
                Indique uma tarefa prática, uma zona aproximada e quando precisa de ajuda.
                Não inclua diagnósticos, informação clínica ou uma morada.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label>
                  <span className="block font-semibold">O que é necessário?</span>
                  <select
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    value={supportTaskCategory}
                    onChange={(event) => setSupportTaskCategory(event.target.value)}
                    required
                  >
                    <option value="" disabled>Selecione uma tarefa</option>
                    {SUPPORT_TASK_CATEGORIES.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="block font-semibold">A quem pedir apoio?</span>
                  <select
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    value={supportContactId}
                    onChange={(event) => setSupportContactId(event.target.value)}
                    required
                    disabled={!careProfile.emergencyContacts?.length || supportRequestLoading}
                  >
                    <option value="" disabled>Selecione um contacto</option>
                    {(careProfile.emergencyContacts ?? []).map((contact) => (
                      <option key={contact.id} value={contact.id}>
                        {contact.displayName} · {contact.phoneNumber}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="block font-semibold">Zona aproximada</span>
                  <input
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    value={supportLocation}
                    onChange={(event) => setSupportLocation(event.target.value)}
                    placeholder="Ex.: Boavista"
                    maxLength={120}
                    required
                  />
                  <span className="mt-1 block text-sm text-slate-700">Indique apenas bairro ou paróquia, não a morada.</span>
                </label>
                <label>
                  <span className="block font-semibold">Quando é necessária a ajuda?</span>
                  <input
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    type="datetime-local"
                    value={supportNeededAt}
                    onChange={(event) => setSupportNeededAt(event.target.value)}
                    min={formatLocalDateTime(new Date())}
                    required
                  />
                </label>
              </div>
              {!careProfile.emergencyContacts?.length ? (
                <p className="mt-3 font-semibold text-amber-950">
                  Adicione primeiro um contacto de emergência ao perfil para enviar um pedido.
                </p>
              ) : null}
              <button
                className="mt-4 min-h-12 rounded-xl bg-emerald-800 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
                type="submit"
                disabled={supportRequestLoading || !careProfile.emergencyContacts?.length}
              >
                {supportRequestLoading ? 'A enviar pedido...' : 'Enviar pedido de apoio'}
              </button>
              {supportRequestError ? (
                <p className="mt-3 font-semibold text-red-950" role="alert">{supportRequestError}</p>
              ) : null}
              {supportRequestResult ? (
                <div className="mt-4 rounded-xl border-2 border-emerald-700 bg-white p-4" role="status">
                  <p className="font-bold">
                    Pedido registado. Estado: {supportRequestResult.status === 'ACCEPTED'
                      ? 'Pedido aceite'
                      : supportRequestResult.status === 'DECLINED'
                        ? 'Pedido recusado'
                        : SUPPORT_REQUEST_STATUS_LABELS[supportRequestResult.status] ?? supportRequestResult.status}.
                  </p>
                  <p className="mt-1">
                    {NOTIFICATION_STATUS_LABELS[supportRequestResult.notification?.status]
                      ?? 'Estado da notificação desconhecido.'}
                  </p>
                  <button
                    className="mt-3 min-h-12 rounded-xl border-2 border-emerald-800 px-5 py-2 font-bold text-emerald-950 hover:bg-emerald-50 disabled:opacity-60"
                    disabled={supportRequestLoading}
                    onClick={() => void handleSupportRequestRefresh()}
                    type="button"
                  >
                    Atualizar estado
                  </button>
                </div>
              ) : null}
            </form>
          ) : null}
        </section>
        </>
      ) : (
        <AccessPrompt name="network" title="A minha rede de apoio" />
      )}
      </div>

      <div
        id="view-tools"
        hidden={!['services', 'assistant', 'provider'].includes(activeView)}
      >
      <div hidden={activeView !== 'services'}>
      <ToolHeading
        name="services"
        title="Encontrar serviços locais"
        description="Pesquise por tipo de apoio ou zona e confirme sempre os detalhes diretamente com o serviço."
      />
      <div className="mb-6 rounded-2xl border-2 border-emerald-800 bg-emerald-50 p-5">
        <h2 className="text-xl font-bold text-emerald-950">Atalhos de pesquisa</h2>
        <p className="mt-1 text-slate-800">Escolha uma necessidade frequente para ver opções no diretório.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK_SERVICE_FILTERS.map(([serviceType, label]) => (
            <button
              key={serviceType}
              className="min-h-12 rounded-xl border-2 border-emerald-800 bg-white px-4 py-2 font-bold text-emerald-950 hover:bg-emerald-100"
              onClick={() => runSearch({ nextType: serviceType })}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      </div>
      {authUser?.role !== 'PROVIDER' ? (
      <div hidden={activeView !== 'assistant'}>
      <ToolHeading
        name="assistant"
        title="Assistente de navegação"
        description="Descreva em linguagem simples o tipo de apoio que procura. As respostas usam informação verificada do diretório."
      />
      <section className="mb-8 rounded-2xl border-2 border-slate-300 bg-white p-5" aria-labelledby="assistant-title">
        <h2 id="assistant-title" className="text-2xl font-bold">
          Peça ajuda em linguagem simples
        </h2>
        <p className="mt-2 text-slate-700">
          Exemplo: “farmácias perto da Boavista”. Nesta fase, a pesquisa usa apenas o diretório verificado.
        </p>

        <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={handleAsk}>
          <label className="flex-1">
            <span className="block font-semibold">Qual é a sua necessidade?</span>
            <input
              className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ex.: farmácias perto da Boavista"
              type="text"
            />
          </label>
          <button
            className="min-h-12 self-end rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900 disabled:opacity-60"
            type="submit"
            disabled={assistantLoading}
          >
            {assistantLoading ? 'A procurar...' : 'Procurar ajuda'}
          </button>
        </form>

        {assistantError ? (
          <div className="mt-4 rounded-xl border-2 border-red-700 bg-red-50 p-4 font-semibold text-red-950" role="alert">
            <p>{assistantError}</p>
            <a className="mt-2 inline-flex min-h-12 items-center underline" href={`#${TOOL_ROUTES.services}`}>
              Usar a pesquisa normal de serviços
            </a>
          </div>
        ) : null}

        {assistantResult ? (
          <div className="mt-4 rounded-xl border-2 border-slate-300 bg-slate-50 p-4" aria-live="polite">
            {assistantResult.refusal ? (
              <div className="mt-1 rounded-xl border-2 border-red-700 bg-red-50 p-4" data-testid="assistant-refusal" role="alert">
                <p className="font-bold text-red-950">Não posso ajudar com esse pedido</p>
                <p className="mt-1 text-red-950">{assistantResult.refusal.reason}</p>
                <ul className="mt-2 space-y-1">
                  {assistantResult.refusal.contacts?.map((contact) => (
                    <li key={contact.uri}>
                      <a className="inline-flex min-h-12 items-center font-bold underline" href={contact.uri}>
                        {contact.label} ({contact.phoneNumber})
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="font-semibold">{assistantResult.answer}</p>
            )}
            {!assistantResult.refusal && assistantResult.isFallback ? (
              <p className="mt-2 text-sm font-semibold text-amber-900">
                Modo de contingência: a pergunta foi interpretada por palavras-chave sobre os dados do diretório.
              </p>
            ) : null}
            {!assistantResult.refusal && !assistantResult.isFallback ? (
              <p className="mt-2 text-sm font-semibold text-sky-900">
                Resposta gerada com IA apenas a partir dos registos verificados do diretório.
              </p>
            ) : null}
            {assistantResult.sourceContext ? (
              <p className="mt-2 text-sm text-slate-700" data-testid="assistant-source-context">
                Fonte: {assistantResult.sourceContext.source} ·{' '}
                {assistantResult.sourceContext.recordCount} registo(s) verificado(s) · Consultado em{' '}
                {new Date(assistantResult.sourceContext.retrievedAt).toLocaleString('pt-PT')}
              </p>
            ) : null}
            {assistantResult.services?.length ? (
              <ul className="mt-3 space-y-2">
                {assistantResult.services.map((service) => (
                  <li key={service.id} className="rounded-lg border border-slate-300 bg-white p-3">
                    <span className="font-bold">{service.name}</span>
                    <span className="block text-slate-700">
                      {TYPE_LABELS[service.type] ?? service.type} · {service.coarseLocation} ·{' '}
                      {statusLabel(service)}
                    </span>
                    {service.lastUpdated ? (
                      <span className="block text-sm text-slate-600">
                        Atualizado em {new Date(service.lastUpdated).toLocaleDateString('pt-PT')}
                      </span>
                    ) : null}
                    <ExpiredWarning service={service} />
                    <ServiceContact service={service} />
                  </li>
                ))}
              </ul>
            ) : null}
            {assistantResult.limitations?.length ? (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {assistantResult.limitations.map((limitation) => (
                  <li key={limitation}>{limitation}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </section>
      </div>
      ) : activeView === 'assistant' ? (
        <AccessPrompt name="assistant" title="Assistente de navegação" />
      ) : (
      <div hidden={activeView !== 'provider'}>
      <ToolHeading
        name="provider"
        title="Área de prestador"
        description="Atualize o estado, o horário e os avisos dos serviços associados à sua organização."
      />
        <section className="mb-8 rounded-2xl border-2 border-amber-700 bg-amber-50 p-5" aria-labelledby="provider-access-title">
          <h2 id="provider-access-title" className="text-xl font-bold">Área de prestador</h2>
          {providerServices === null ? (
            <p className="mt-4" role="status">A carregar os seus serviços...</p>
          ) : providerServicesError ? (
            <p className="mt-4 font-semibold text-red-950" role="alert">{providerServicesError}</p>
          ) : providerServices.length === 0 ? (
            <p className="mt-4">Nenhum serviço está associado à sua organização.</p>
          ) : (
            <div className="mt-4 space-y-4">
              {providerStatusMessage ? (
                <p className="font-semibold text-emerald-950" role="status">{providerStatusMessage}</p>
              ) : null}
              {providerServices.map((service) => (
                <form
                  key={service.id}
                  className="grid gap-3 rounded-xl border-2 border-amber-300 bg-white p-4"
                  onSubmit={(event) => void handleProviderStatusSave(event, service)}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-bold">{service.name}</h3>
                    {service.verified ? (
                      <span className="rounded-lg border-2 border-emerald-700 bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-950">
                        Estado Oficial
                      </span>
                    ) : (
                      <span className="rounded-lg border-2 border-amber-700 bg-amber-50 px-3 py-1 text-sm font-bold">
                        Organização por verificar
                      </span>
                    )}
                  </div>
                  <label className="grid gap-1">
                    Estado de funcionamento
                    <select name="status" defaultValue={service.currentStatus} className="min-h-12 rounded-lg border-2 border-slate-500 bg-white px-3">
                      <option value="OPEN">Aberto</option>
                      <option value="CLOSED">Fechado</option>
                      <option value="TEMPORARILY_CLOSED">Temporariamente fechado</option>
                      <option value="UNKNOWN">Estado desconhecido</option>
                    </select>
                  </label>
                  <label className="grid gap-1">
                    Horário
                    <input
                      name="operatingHours"
                      defaultValue={service.operatingHours}
                      maxLength="120"
                      className="min-h-12 rounded-lg border-2 border-slate-500 px-3"
                    />
                  </label>
                  <fieldset>
                    <legend>Acessibilidade do serviço</legend>
                    <div className="mt-1 grid gap-2 sm:grid-cols-2">
                      {ACCESSIBILITY_TAGS.map(([tag, label]) => (
                        <label key={tag} className="flex min-h-12 items-center gap-3 rounded-lg border-2 border-slate-500 px-3 py-2">
                          <input
                            className="h-5 w-5 shrink-0"
                            type="checkbox"
                            name="accessibilityTags"
                            value={tag}
                            defaultChecked={service.accessibilityTags?.includes(tag)}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="grid gap-1">
                    Aviso oficial
                    <textarea
                      name="officialNotice"
                      defaultValue={service.officialNotice ?? ''}
                      maxLength="500"
                      rows="3"
                      className="rounded-lg border-2 border-slate-500 px-3 py-2"
                    />
                  </label>
                  <button
                    className="min-h-12 rounded-xl bg-emerald-800 px-5 py-3 text-lg font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                    type="submit"
                    disabled={providerSavingId === service.id || !service.verified}
                  >
                    {providerSavingId === service.id ? 'A guardar...' : 'Guardar estado oficial'}
                  </button>
                  {!service.verified ? (
                    <p className="text-sm font-semibold text-amber-950">
                      Só organizações verificadas podem publicar Estado Oficial.
                    </p>
                  ) : null}
                </form>
              ))}
            </div>
          )}
        </section>
      </div>
      )}

      <div hidden={activeView !== 'services'}>
      <section className="mb-8" aria-labelledby="search-title">
        <h2 id="search-title" tabIndex="-1" className="text-2xl font-bold">
          Pesquisar serviços de apoio
        </h2>

        <form className="mt-4 grid gap-4 rounded-2xl border-2 border-slate-300 bg-white p-5 sm:grid-cols-3" onSubmit={handleSearch}>
          <label>
            <span className="block font-semibold">Tipo de serviço</span>
            <select
              className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
              value={type}
              onChange={(event) => setType(event.target.value)}
            >
              {SERVICE_TYPES.map(([value, label]) => (
                <option key={value || 'ALL'} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="block font-semibold">Zona</span>
            <input
              className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="Ex.: Boavista"
              type="text"
            />
          </label>

          <div>
            <label>
              <span className="block font-semibold">Estado</span>
              <select
                aria-describedby="status-filter-hint"
                className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                {STATUS_FILTERS.map(([value, label]) => (
                  <option key={value || 'ANY'} value={value}>{label}</option>
                ))}
              </select>
            </label>
            <p id="status-filter-hint" className="mt-1 text-sm text-slate-700">
              É o último estado indicado, não em tempo real. Serviços com estado desconhecido não aparecem ao filtrar.
            </p>
          </div>

          <fieldset className="sm:col-span-3">
            <legend className="font-semibold">Necessidades de acessibilidade (opcional)</legend>
            <p className="mt-1 text-sm text-slate-700">
              Mostra só serviços que indicam tudo o que escolher. Serviços sem essa informação não aparecem.
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {ACCESSIBILITY_TAGS.map(([tag, label]) => (
                <label key={tag} className="flex min-h-12 items-center gap-3 rounded-xl border-2 border-slate-500 bg-white px-4 py-2">
                  <input
                    className="h-5 w-5 shrink-0"
                    type="checkbox"
                    checked={accessibilityFilter.includes(tag)}
                    onChange={(event) => setAccessibilityFilter((current) => event.target.checked
                      ? [...current, tag]
                      : current.filter((value) => value !== tag))}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <button
            className="min-h-12 rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900 sm:col-span-3"
            type="submit"
          >
            Pesquisar
          </button>
        </form>
      </section>

      {detailLoading || detailError || serviceDetail ? (
        <section className="mb-8" aria-labelledby="service-detail-title">
          <button
            className="mb-4 inline-flex min-h-12 items-center font-bold text-sky-900 underline"
            type="button"
            onClick={handleCloseDetails}
          >
            ← Voltar aos resultados
          </button>

          {detailLoading ? (
            <p className="rounded-xl border-2 border-slate-300 bg-white p-5" role="status">
              A carregar detalhes do serviço...
            </p>
          ) : null}

          {detailError ? (
            <p className="rounded-xl border-2 border-red-700 bg-red-50 p-5 font-semibold text-red-950" role="alert">
              {detailError}
            </p>
          ) : null}

          {serviceDetail ? (
            <article className="rounded-2xl border-2 border-slate-300 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id="service-detail-title" className="text-2xl font-bold">{serviceDetail.name}</h2>
                  <p className="text-slate-700">
                    {TYPE_LABELS[serviceDetail.type] ?? serviceDetail.type} · {serviceDetail.coarseLocation}
                  </p>
                </div>
                <StatusBadge service={serviceDetail} />
              </div>

              <ExpiredWarning service={serviceDetail} />

              <dl className="mt-4 grid gap-2 sm:grid-cols-2">
                <div>
                  <dt className="font-semibold">Horário</dt>
                  <dd>{serviceDetail.operatingHours}</dd>
                </div>
                {serviceDetail.accessibilityTags?.length ? (
                  <div>
                    <dt className="font-semibold">Acessibilidade indicada</dt>
                    <dd>{serviceDetail.accessibilityTags.map((tag) => ACCESSIBILITY_TAG_LABELS[tag] ?? tag).join(', ')}</dd>
                  </div>
                ) : null}
                {serviceDetail.officialNotice ? (
                  <div>
                    <dt className="font-semibold">Aviso oficial</dt>
                    <dd>{serviceDetail.officialNotice}</dd>
                  </div>
                ) : null}
                <div>
                  <dt className="font-semibold">Fonte da informação</dt>
                  <dd data-testid="service-detail-source">{serviceDetail.source}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Última atualização</dt>
                  <dd data-testid="service-detail-last-updated">{formatDate(serviceDetail.lastUpdated)}</dd>
                </div>
              </dl>

              <OrganisationPublicDetails service={serviceDetail} />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <span
                  className={`rounded-lg border-2 px-3 py-1 text-sm font-bold ${
                    serviceDetail.verified
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                      : 'border-amber-700 bg-amber-50 text-amber-950'
                  }`}
                >
                  {serviceDetail.verified ? 'Estado Oficial' : 'Fonte comunitária (não verificada)'}
                </span>

                <a
                  className="inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-800 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-900"
                  href={`tel:${serviceDetail.contactPhone}`}
                  aria-label={`Ligar para ${serviceDetail.name}`}
                >
                  Ligar agora
                </a>
              </div>

              <p className="mt-6 rounded-xl border-2 border-amber-700 bg-amber-50 p-4 font-semibold text-amber-950">
                A disponibilidade em tempo real não é garantida. Confirme sempre diretamente por telefone.
              </p>
            </article>
          ) : null}
        </section>
      ) : (

      <section aria-labelledby="results-title" aria-live="polite">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <h2 id="results-title" ref={resultsHeading} tabIndex="-1" className="text-2xl font-bold">
            Serviços encontrados
          </h2>
          {!loading && !error ? (
            <p className="font-semibold text-slate-700">{services.length} resultado(s)</p>
          ) : null}
        </div>

        {loading ? (
          <p className="rounded-xl border-2 border-slate-300 bg-white p-5" role="status">
            A carregar serviços...
          </p>
        ) : null}

        {error ? (
          <p className="rounded-xl border-2 border-red-700 bg-red-50 p-5 font-semibold text-red-950" role="alert">
            {error}
          </p>
        ) : null}

        {!loading && searchedFilters.accessibilityTags?.length ? (
          <ActiveFilter
            label="Filtros de acessibilidade"
            value={searchedFilters.accessibilityTags.map((tag) => ACCESSIBILITY_TAG_LABELS[tag]).join(', ')}
            clearLabel="Limpar filtros de acessibilidade"
            onClear={() => refineSearch({ tags: [] })}
          />
        ) : null}

        {!loading && searchedFilters.status ? (
          <ActiveFilter
            label="Estado indicado"
            value={STATUS_FILTER_LABELS[searchedFilters.status]}
            clearLabel="Mostrar qualquer estado"
            onClear={() => refineSearch({ status: '' })}
          />
        ) : null}

        {!loading && !error && services.length === 0 ? (
          <p className="rounded-xl border-2 border-slate-300 bg-white p-5">
            Não encontrámos serviços com estes filtros. Tente outra zona, outro tipo de serviço ou menos filtros.
          </p>
        ) : null}

        {!loading && !error && services.length === 0 && searchedFilters.coarseLocation?.trim() ? (
          <button
            className="mt-4 min-h-12 rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900"
            onClick={() => refineSearch({ zone: '' })}
            type="button"
          >
            Procurar em todas as zonas
          </button>
        ) : null}

        {!loading && authUser?.role === 'CAREGIVER' && (error || services.length === 0) ? (
          <HumanFallback contacts={careProfile?.emergencyContacts ?? []} />
        ) : null}

        <ul className="space-y-4">
          {services.map((service) => (
            <li key={service.id}>
              <article className="rounded-2xl border-2 border-slate-300 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold">{service.name}</h3>
                    <p className="text-slate-700">
                      {TYPE_LABELS[service.type] ?? service.type} · {service.coarseLocation}
                    </p>
                  </div>
                  <StatusBadge service={service} />
                </div>

                <ExpiredWarning service={service} />

                <dl className="mt-4 grid gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold">Horário</dt>
                    <dd>{service.operatingHours}</dd>
                  </div>
                  {service.accessibilityTags?.length ? (
                    <div>
                      <dt className="font-semibold">Acessibilidade indicada</dt>
                      <dd>{service.accessibilityTags.map((tag) => ACCESSIBILITY_TAG_LABELS[tag] ?? tag).join(', ')}</dd>
                    </div>
                  ) : null}
                  {service.officialNotice ? (
                    <div>
                      <dt className="font-semibold">Aviso oficial</dt>
                      <dd>{service.officialNotice}</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt className="font-semibold">Última atualização</dt>
                    <dd>{formatDate(service.lastUpdated)}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Fonte</dt>
                    <dd>{service.source ?? 'Diretório de serviços da plataforma'}</dd>
                  </div>
                </dl>

                <OrganisationPublicDetails service={service} />

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <span
                    className={`rounded-lg border-2 px-3 py-1 text-sm font-bold ${
                      service.verified
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                        : 'border-amber-700 bg-amber-50 text-amber-950'
                    }`}
                  >
                    {service.verified ? 'Estado Oficial' : 'Fonte comunitária (não verificada)'}
                  </span>

                  <button
                    className="inline-flex min-h-12 items-center justify-center rounded-xl border-2 border-sky-800 px-6 py-3 text-lg font-bold text-sky-900 hover:bg-sky-50"
                    type="button"
                    onClick={() => void handleViewDetails(service.id)}
                  >
                    Ver detalhes
                  </button>
                </div>
                <ServiceContact service={service} />
              </article>
            </li>
          ))}
        </ul>

      </section>
      )}
      </div>
      </div>
    </main>
  )
}
