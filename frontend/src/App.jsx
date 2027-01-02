import { useEffect, useRef, useState } from 'react'
import {
  addCareRecipient,
  addEmergencyContact,
  answerSupportRequest,
  assignProviderOrganisation,
  askNavigator,
  cancelSupportRequest,
  createCaregiverProfile,
  createSupportRequest,
  createSupportRequestBatch,
  createVolunteerSupportRequest,
  fetchAccessGrants,
  createVolunteerProfile,
  fetchCaregiverProfile,
  fetchAdminOrganisations,
  fetchAdminProviders,
  fetchAssignedSupportRequests,
  fetchClosureNotifications,
  fetchCurrentUser,
  fetchReliedServices,
  fetchServiceAudit,
  fetchServiceDetails,
  fetchSupportRequest,
  fetchServices,
  fetchProviderServices,
  fetchSharedProfile,
  fetchSharedProfiles,
  fetchSupportRequests,
  grantProfileAccess,
  login,
  relyOnService,
  unrelyOnService,
  removeCareRecipient,
  removeEmergencyContact,
  revokeProfileAccess,
  acceptVolunteerRequest,
  fetchAcceptedVolunteerRequests,
  fetchVolunteerInbox,
  fetchVolunteerProfile,
  removeProviderServiceInformation,
  setOrganisationVerification,
  submitCommunityReport,
  updateCareRecipient,
  updateCaregiverProfile,
  updateEmergencyContact,
  updateOrganisationDetails,
  updateProviderServiceStatus,
  updateVolunteerProfile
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
  VOLUNTEER: 'Voluntário',
  PLATFORM_ADMIN: 'Administrador da plataforma'
}

const PORTUGAL_DISTRICTS = [
  ['AVEIRO', 'Aveiro'],
  ['BEJA', 'Beja'],
  ['BRAGA', 'Braga'],
  ['BRAGANCA', 'Bragança'],
  ['CASTELO_BRANCO', 'Castelo Branco'],
  ['COIMBRA', 'Coimbra'],
  ['EVORA', 'Évora'],
  ['FARO', 'Faro'],
  ['GUARDA', 'Guarda'],
  ['LEIRIA', 'Leiria'],
  ['LISBOA', 'Lisboa'],
  ['PORTALEGRE', 'Portalegre'],
  ['PORTO', 'Porto'],
  ['SANTAREM', 'Santarém'],
  ['SETUBAL', 'Setúbal'],
  ['VIANA_DO_CASTELO', 'Viana do Castelo'],
  ['VILA_REAL', 'Vila Real'],
  ['VISEU', 'Viseu'],
  ['ACORES', 'Região Autónoma dos Açores'],
  ['MADEIRA', 'Região Autónoma da Madeira']
]

const VOLUNTEER_SUPPORT_TYPES = [
  ['COMPANIONSHIP', 'Companhia'],
  ['TRANSPORT', 'Transporte'],
  ['SHOPPING', 'Compras'],
  ['PHARMACY_PICKUP', 'Recolha na farmácia'],
  ['MEAL_PREPARATION', 'Preparação de refeições'],
  ['OTHER_NON_MEDICAL', 'Outro apoio não médico']
]

const VOLUNTEER_SUPPORT_TYPE_LABELS = Object.fromEntries(VOLUNTEER_SUPPORT_TYPES)

const VOLUNTEER_VETTING_LABELS = {
  PENDING: 'Validação pendente',
  APPROVED: 'Voluntário validado',
  REJECTED: 'Validação recusada'
}

const ACCESSIBILITY_TAGS = [
  ['wheelchair_accessible', 'Acesso para cadeira de rodas'],
  ['hearing_assistance', 'Apoio auditivo'],
  ['visual_assistance', 'Apoio visual'],
  ['mobility_assistance', 'Apoio à mobilidade'],
  ['cognitive_assistance', 'Apoio cognitivo']
]

const ACCESSIBILITY_TAG_LABELS = Object.fromEntries(ACCESSIBILITY_TAGS)

const COMMUNITY_REPORT_CATEGORIES = [
  ['CLOSED', 'Está fechado'],
  ['DIFFERENT_HOURS', 'O horário é diferente do indicado'],
  ['NO_ANSWER', 'Não atende o telefone'],
  ['NO_CAPACITY', 'Não tem vagas']
]

const COMMUNITY_REPORT_LABELS = Object.fromEntries(COMMUNITY_REPORT_CATEGORIES)

const SUPPORT_TASK_CATEGORIES = [
  ['PHARMACY_PICKUP', 'Recolha na farmácia'],
  ['MEAL_PREPARATION', 'Preparação de refeições'],
  ['COMPANIONSHIP', 'Fazer companhia'],
  ['TRANSPORT', 'Transporte'],
  ['SHOPPING', 'Compras'],
  ['OTHER_NON_MEDICAL', 'Outra tarefa não médica']
]

const SUPPORT_TASK_LABELS = Object.fromEntries(SUPPORT_TASK_CATEGORIES)
const SUPPORT_TASK_CATEGORY_LABELS = SUPPORT_TASK_LABELS

const SUPPORT_REQUEST_STATUS_LABELS = {
  CREATED: 'Pedido criado',
  OPEN: 'Aberto',
  NOTIFIED: 'Contacto notificado',
  NOTIFICATION_FAILED: 'Notificação não enviada',
  ACCEPTED: 'Aceite',
  DECLINED: 'Recusado',
  CANCELLED: 'Cancelado',
  EXPIRED: 'Expirado'
}

const CANCELLABLE_SUPPORT_REQUEST_STATUSES = [
  'CREATED',
  'OPEN',
  'NOTIFIED',
  'NOTIFICATION_FAILED',
  'ACCEPTED'
]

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
  volunteer: '/voluntario',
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
  volunteer: 'Perfil de voluntário',
  provider: 'Os meus serviços',
  admin: 'Administração',
  login: 'Iniciar sessão'
}

const AUDIT_ACTION_LABELS = {
  UPDATE: 'Atualizou',
  REMOVE: 'Removeu',
  CONFIRM: 'Confirmou a informação sem alterações'
}

const AUDIT_FIELD_LABELS = {
  STATUS: 'Estado',
  OPERATING_HOURS: 'Horário',
  OFFICIAL_NOTICE: 'Aviso oficial',
  ACCESSIBILITY_TAGS: 'Acessibilidade',
  VALID_UNTIL: 'Validade',
  CONTACT_PHONE: 'Telefone'
}

const NOTIFICATION_STATUS_LABELS = {
  PENDING: 'Notificação pendente',
  PROCESSING: 'Notificação a ser enviada',
  SENT: 'Notificação enviada',
  PERMANENTLY_FAILED: 'Falha no envio da notificação',
  CANCELLED: 'Notificação cancelada'
}

function formatLocalDateTime(value) {
  const localDate = new Date(value.getTime() - value.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 16)
}

// The input works in minutes, so the earliest selectable value is the next full minute.
function earliestValidity() {
  return formatLocalDateTime(new Date(Date.now() + 60_000))
}

function currentValidity(service) {
  const validUntil = new Date(service.validUntil ?? '')
  return Number.isNaN(validUntil.getTime()) || validUntil <= new Date() ? '' : formatLocalDateTime(validUntil)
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

// What a provider can withdraw. The telephone is not here: every service must stay contactable.
const REMOVABLE_FIELDS = {
  STATUS: {
    label: 'estado',
    isPublished: (service) => service.currentStatus !== 'UNKNOWN',
    clear: (form) => { form.elements.status.value = 'UNKNOWN' }
  },
  OPERATING_HOURS: {
    label: 'horário',
    isPublished: (service) => Boolean(service.operatingHours),
    clear: (form) => { form.elements.operatingHours.value = '' }
  },
  ACCESSIBILITY_TAGS: {
    label: 'acessibilidade',
    isPublished: (service) => Boolean(service.accessibilityTags?.length),
    clear: (form) => form.querySelectorAll('[name="accessibilityTags"]').forEach((input) => { input.checked = false })
  },
  OFFICIAL_NOTICE: {
    label: 'aviso oficial',
    isPublished: (service) => Boolean(service.officialNotice),
    clear: (form) => { form.elements.officialNotice.value = '' }
  }
}

const PHONE_PATTERN = /^[+0-9][0-9 ()-]{6,38}$/

function RemovePublishedField({ field, service, disabled, onRemove }) {
  const { label, isPublished } = REMOVABLE_FIELDS[field]
  if (!service.verified || !isPublished(service)) return null

  return (
    <button
      className="min-h-12 justify-self-start rounded-lg border-2 border-red-700 bg-white px-4 py-2 font-bold text-red-900 hover:bg-red-50 disabled:opacity-60"
      type="button"
      disabled={disabled}
      onClick={(event) => void onRemove(event.currentTarget.form, service, field)}
    >
      Remover {label}
    </button>
  )
}

function OperatingHours({ service }) {
  return service.operatingHours || 'Horário não indicado — confirme por telefone'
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

/** Says whether the status comes from a verified provider. Never describes caregiver reports (US29). */
function SourceBadge({ verified }) {
  return (
    <span
      className={`inline-block rounded-lg border-2 px-3 py-1 text-sm font-bold ${
        verified
          ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
          : 'border-amber-700 bg-amber-50 text-amber-950'
      }`}
    >
      {verified ? 'Estado Oficial' : 'Fonte não verificada'}
    </span>
  )
}

function ProviderInformation({ service, heading: Heading, children }) {
  const title = service.verified ? 'Informação oficial do prestador' : 'Informação de fonte não verificada'

  return (
    <section className="mt-4" aria-label={`${title}: ${service.name}`}>
      <Heading className="text-lg font-bold">{title}</Heading>
      {children}
    </section>
  )
}

/** Warnings from other caregivers (US28), in their own section so they never read as official (US29). */
function CommunityReports({ service, heading: Heading }) {
  if (!service.communityReports?.length) return null

  return (
    <section
      className="mt-4 rounded-xl border-2 border-dashed border-violet-800 bg-violet-50 p-4 text-violet-950"
      aria-label={`Avisos de outros cuidadores: ${service.name}`}
      data-testid="community-reports"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading className="text-lg font-bold">Avisos de outros cuidadores</Heading>
        <span className="rounded-lg border-2 border-violet-800 bg-white px-3 py-1 text-sm font-bold">Não oficial</span>
      </div>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {service.communityReports.map(({ category, count, lastReportedAt }) => (
          <li key={category}>
            {COMMUNITY_REPORT_LABELS[category] ?? category}: {count === 1 ? '1 cuidador' : `${count} cuidadores`},
            último aviso em {formatDate(lastReportedAt)}
          </li>
        ))}
      </ul>
      <p className="mt-2">Estes avisos não foram verificados nem alteram o estado indicado acima. Ligue para confirmar.</p>
    </section>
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
    organisationCoarseLocation: organisation.verified ? organisation.coarseLocation : null,
    // As in the API, a notice is only official while the organisation is verified.
    ...(organisation.verified ? {} : { officialNotice: null })
  }
}

function viewForRole(role) {
  if (role === 'CAREGIVER') return 'dashboard'
  if (role === 'PROVIDER') return 'provider'
  if (role === 'SUPPORT_MEMBER') return 'requests'
  if (role === 'VOLUNTEER') return 'volunteer'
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

const FIELD_CLASS = 'mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg'
const PRIMARY_BUTTON_CLASS = 'min-h-12 rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900 disabled:opacity-60'
const SECONDARY_BUTTON_CLASS = 'min-h-12 rounded-xl border-2 border-slate-600 bg-white px-5 py-2 font-bold hover:bg-slate-100 disabled:opacity-60'
// One column below 768px. Flex, not grid: a sticky grid item could not leave its own row.
const FORM_COLUMNS_CLASS = 'flex flex-col gap-4 md:grid md:grid-cols-2'
// Below 768px, keeps the submit button of a long form on screen, above the on-screen keyboard (see useKeyboardInset).
// It must be a direct child of the form, and the form must be in a section with p-5.
const SUBMIT_BAR_CLASS = 'submit-bar flex flex-wrap gap-3 max-md:sticky max-md:bottom-[var(--keyboard-inset,0px)] max-md:z-10 max-md:-mx-5 max-md:border-t-2 max-md:px-5 max-md:py-3 max-md:[&>button]:flex-1 max-md:[&>button]:px-3'
const REMOVE_BUTTON_CLASS = 'min-h-12 rounded-xl border-2 border-red-700 bg-white px-5 py-2 font-bold text-red-900 disabled:opacity-60'

// Android shrinks the page when the keyboard opens (interactive-widget in index.html). iOS only covers it,
// so the covered height is published for the elements pinned to the bottom.
function useKeyboardInset() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return undefined
    const root = document.documentElement
    const update = () => {
      // Zooming in also shrinks the visual viewport, without any keyboard.
      const covered = viewport.scale > 1 ? 0 : root.clientHeight - viewport.height - viewport.offsetTop
      root.style.setProperty('--keyboard-inset', `${Math.max(0, Math.round(covered))}px`)
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      root.style.removeProperty('--keyboard-inset')
    }
  }, [])
}

function Feedback({ value }) {
  if (!value) return null
  return value.error
    ? <p className="mt-3 font-semibold text-red-950" role="alert">{value.error}</p>
    : <p className="mt-3 font-semibold text-emerald-950" role="status">{value.success}</p>
}

/** Lets a caregiver warn others about a service (US28). Fixed reasons only, so no personal details are sent. */
function CommunityReportForm({ service, onReported }) {
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    const category = new FormData(event.currentTarget).get('category')
    if (!category) {
      setFeedback({ error: 'Escolha o que se passa com este serviço.' })
      return
    }
    setSaving(true)
    setFeedback(null)

    try {
      onReported(await submitCommunityReport(service.id, category))
      setFeedback({ success: 'Obrigado. O seu aviso já está visível para outros cuidadores.' })
    } catch (requestError) {
      setFeedback({ error: requestError.message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="mt-6 rounded-xl border-2 border-slate-300 p-4" onSubmit={handleSubmit}>
      <fieldset>
        <legend className="text-lg font-bold">Avisar outros cuidadores</legend>
        <p className="mt-1">
          O que se passa com este serviço? O seu nome não é mostrado. Um novo aviso substitui o seu aviso anterior.
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {COMMUNITY_REPORT_CATEGORIES.map(([value, label]) => (
            <label key={value} className="flex min-h-12 items-center gap-3 rounded-xl border-2 border-slate-300 px-4 py-2 font-semibold">
              <input className="h-5 w-5" type="radio" name="category" value={value} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <button className={`mt-4 ${PRIMARY_BUTTON_CLASS}`} type="submit" disabled={saving}>
        {saving ? 'A enviar...' : 'Enviar aviso'}
      </button>
      <Feedback value={feedback} />
    </form>
  )
}

/** Where a caregiver chooses which family members can open their profile. */
function FamilyAccess({ caregiverId, ownEmail }) {
  const [grants, setGrants] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [saving, setSaving] = useState(false)

  async function load() {
    setLoadError(false)
    try {
      setGrants(await fetchAccessGrants(caregiverId))
    } catch {
      setLoadError(true)
    }
  }

  useEffect(() => {
    void load()
  }, [caregiverId])

  async function handleGrant(event) {
    event.preventDefault()
    const form = event.currentTarget
    const email = form.elements.email.value.trim().toLowerCase()
    if (email === ownEmail.trim().toLowerCase()) {
      setFeedback({ error: 'Este é o seu email. Indique o email da pessoa que o vai ajudar.' })
      return
    }

    setSaving(true)
    setFeedback(null)
    try {
      const grant = await grantProfileAccess(caregiverId, email)
      setGrants((current) => [...(current ?? []), grant])
      form.reset()
      setFeedback({ success: `${grant.email} já pode ver e alterar o seu perfil, ao entrar com essa conta.` })
    } catch (requestError) {
      setFeedback({
        error: requestError.status === 409
          ? 'Esta pessoa já tem acesso ao seu perfil.'
          : requestError.status === 400
            ? 'Confirme o email. Tem de ser um email válido e diferente do seu.'
            : 'Não foi possível dar acesso. Tente novamente.'
      })
    } finally {
      setSaving(false)
    }
  }

  async function handleRevoke(grant) {
    if (!window.confirm(`Retirar o acesso de ${grant.email}? Esta pessoa deixa de ver o seu perfil.`)) return
    setSaving(true)
    setFeedback(null)
    try {
      await revokeProfileAccess(caregiverId, grant.id)
    } catch (requestError) {
      // Already revoked, for example in another window.
      if (requestError.status !== 404) {
        setFeedback({ error: 'Não foi possível retirar o acesso. Tente novamente.' })
        return
      }
    } finally {
      setSaving(false)
    }
    setGrants((current) => current.filter((item) => item.id !== grant.id))
    setFeedback({ success: `${grant.email} já não tem acesso ao seu perfil.` })
  }

  return (
    <section className="mb-8 rounded-2xl border-2 border-sky-800 bg-sky-50 p-5" aria-labelledby="family-access-title">
      <h2 id="family-access-title" className="text-2xl font-bold">Acesso de familiares</h2>
      <p className="mt-2 text-slate-800">
        Pode deixar um familiar ajudar com o seu perfil. Essa pessoa vai poder ver e alterar o seu nome, telefone e zona,
        as pessoas acompanhadas e os contactos de emergência.
      </p>
      <p className="mt-2 text-slate-800">
        Não vai poder ver nem criar pedidos de apoio, nem dar acesso a outras pessoas. Pode retirar o acesso quando quiser.
      </p>

      <form className="mt-4" onSubmit={handleGrant}>
        <label className="block">
          <span className="block font-semibold">Email do familiar</span>
          <input
            className={FIELD_CLASS}
            name="email"
            type="email"
            maxLength={320}
            autoComplete="off"
            aria-describedby="family-access-hint"
            required
          />
        </label>
        <p id="family-access-hint" className="mt-1 text-sm text-slate-700">
          Use o email da conta de cuidador que essa pessoa tem no CareBnB. Confirme-o bem antes de continuar.
        </p>
        <label className="mt-3 flex min-h-12 items-center gap-3 rounded-xl border-2 border-slate-400 bg-white px-4 py-2">
          <input className="h-6 w-6 shrink-0" type="checkbox" name="consent" required />
          <span>Autorizo esta pessoa a ver e alterar o meu perfil.</span>
        </label>
        <button className={`mt-4 ${PRIMARY_BUTTON_CLASS}`} type="submit" disabled={saving}>Dar acesso</button>
      </form>
      <Feedback value={feedback} />

      <h3 className="mt-6 text-xl font-bold">Quem tem acesso</h3>
      {loadError ? (
        <div className="mt-2">
          <p className="font-semibold text-red-950" role="alert">Não foi possível carregar quem tem acesso.</p>
          <button className={`mt-3 ${SECONDARY_BUTTON_CLASS}`} type="button" onClick={() => void load()}>
            Tentar novamente
          </button>
        </div>
      ) : grants === null ? (
        <p className="mt-2" role="status">A carregar acessos...</p>
      ) : grants.length === 0 ? (
        <p className="mt-2">Só você tem acesso ao seu perfil.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {grants.map((grant) => (
            <li key={grant.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-sky-200 bg-white p-3">
              <div className="min-w-0">
                <p className="break-all font-bold">{grant.email}</p>
                <p className="text-sm text-slate-700">Desde {formatDate(grant.createdAt)}</p>
              </div>
              <button
                className={REMOVE_BUTTON_CLASS}
                type="button"
                disabled={saving}
                aria-label={`Retirar acesso de ${grant.email}`}
                onClick={() => void handleRevoke(grant)}
              >
                Retirar acesso
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function auditValue(field, value) {
  if (!value) return 'Sem informação'
  if (field === 'STATUS') return STATUS_LABELS[value] ?? value
  if (field === 'VALID_UNTIL') return formatDate(value)
  if (field === 'ACCESSIBILITY_TAGS') {
    return value.split(',').map((tag) => ACCESSIBILITY_TAG_LABELS[tag] ?? tag).join(', ')
  }
  return value
}

function ServiceAuditHistory() {
  const [services, setServices] = useState(null)
  const [servicesError, setServicesError] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')
  const [reloads, setReloads] = useState(0)

  useEffect(() => {
    let active = true
    fetchServices()
      .then((data) => {
        if (active) setServices(data)
      })
      .catch((requestError) => {
        if (active) setServicesError(requestError.message)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    setEntries(null)
    setError('')
    if (!serviceId) return

    // A slow response for a previous service must not replace the selected one's history.
    let active = true
    fetchServiceAudit(serviceId)
      .then((history) => {
        if (active) setEntries(history)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
    return () => {
      active = false
    }
  }, [serviceId, reloads])

  return (
    <section
      className="mb-8 rounded-2xl border-2 border-violet-800 bg-violet-50 p-5"
      aria-labelledby="service-audit-title"
    >
      <h2 id="service-audit-title" className="text-2xl font-bold">Histórico de alterações</h2>
      <p className="mt-2 text-slate-800">
        Consulte quem alterou a informação de um serviço, o que mudou e quando. Os registos não podem ser editados nem apagados.
      </p>

      {servicesError ? (
        <p className="mt-4 font-semibold text-red-950" role="alert">{servicesError}</p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="grid gap-1">
            Serviço a consultar
            <select
              className="min-h-12 w-full rounded-lg border-2 border-slate-500 bg-white px-3"
              value={serviceId}
              onChange={(event) => setServiceId(event.target.value)}
              disabled={services === null}
            >
              <option value="">{services === null ? 'A carregar serviços...' : 'Selecione um serviço'}</option>
              {(services ?? []).map((service) => (
                <option key={service.id} value={service.id}>{service.name} · {service.source}</option>
              ))}
            </select>
          </label>
          {serviceId ? (
            <button
              className="min-h-12 self-end rounded-xl border-2 border-violet-900 bg-white px-5 py-3 font-bold text-violet-950 hover:bg-violet-100"
              type="button"
              onClick={() => setReloads((current) => current + 1)}
            >
              Atualizar histórico
            </button>
          ) : null}
        </div>
      )}

      {!serviceId ? null : error ? (
        <p className="mt-4 font-semibold text-red-950" role="alert">{error}</p>
      ) : entries === null ? (
        <p className="mt-4" role="status">A carregar histórico...</p>
      ) : entries.length === 0 ? (
        <p className="mt-4" role="status">Ainda não há alterações registadas para este serviço.</p>
      ) : (
        <ol className="mt-4 space-y-3" aria-label="Alterações registadas, da mais recente para a mais antiga">
          {entries.map((entry) => (
            <li key={entry.id} className="break-words rounded-xl border-2 border-slate-300 bg-white p-4">
              <p className="font-bold">
                {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
                {entry.field ? `: ${AUDIT_FIELD_LABELS[entry.field] ?? entry.field}` : ''}
              </p>
              {entry.oldValue || entry.newValue ? (
                <p className="mt-1">
                  <span className="font-semibold">Antes:</span> {auditValue(entry.field, entry.oldValue)}
                  {' → '}
                  <span className="font-semibold">Depois:</span> {auditValue(entry.field, entry.newValue)}
                </p>
              ) : null}
              <p className="mt-1 text-sm text-slate-700">
                {[
                  ROLE_LABELS[entry.actorRole] ?? entry.actorRole,
                  entry.actorOrganisation,
                  `ref. ${entry.actorId.slice(-8)}`
                ].filter(Boolean).join(' · ')}
              </p>
              <p className="text-sm text-slate-700">
                <time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time>
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** Profiles other caregivers shared with this user. Keeps its state apart from the user's own profile. */
function SharedProfiles({ active, openId, onOpenChange }) {
  const [profiles, setProfiles] = useState([])
  const [error, setError] = useState('')
  const heading = useRef(null)
  const returnFocus = useRef(false)

  useEffect(() => {
    if (!active || openId) return
    let current = true
    fetchSharedProfiles()
      .then((shared) => {
        if (!current) return
        setProfiles(Array.isArray(shared) ? shared : [])
      })
      .catch(() => {
        if (current) setError('Não foi possível carregar os perfis partilhados consigo.')
      })
    return () => {
      current = false
    }
  }, [active, openId])

  useEffect(() => () => onOpenChange(null), [])

  useEffect(() => {
    if (openId || !returnFocus.current) return
    returnFocus.current = false
    heading.current?.focus()
  }, [openId])

  function close(message = '') {
    returnFocus.current = true
    if (message) setProfiles((current) => current.filter((profile) => profile.id !== openId))
    setError(message)
    onOpenChange(null)
  }

  if (openId) return <SharedProfile key={openId} caregiverId={openId} onClose={close} />
  if (!profiles.length && !error) return null

  return (
    <section className="mb-8 rounded-2xl border-2 border-sky-800 bg-sky-50 p-5" aria-labelledby="shared-profiles-title">
      <h2 id="shared-profiles-title" className="text-2xl font-bold" ref={heading} tabIndex={-1}>
        Perfis partilhados consigo
      </h2>
      {error ? <p className="mt-3 font-semibold text-red-950" role="alert">{error}</p> : null}
      {profiles.length ? (
        <>
          <p className="mt-2 text-slate-800">Estas pessoas deram-lhe acesso para as ajudar com o perfil.</p>
          <ul className="mt-3 space-y-2">
            {profiles.map((profile) => (
              <li key={profile.id}>
                <button
                  className={`w-full break-words text-left ${SECONDARY_BUTTON_CLASS}`}
                  type="button"
                  onClick={() => {
                    setError('')
                    onOpenChange(profile.id)
                  }}
                >
                  Abrir o perfil de {profile.displayName}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  )
}

const ACCESS_LOST = 'Já não tem acesso a este perfil. Fale com a pessoa se isto for um engano.'

function SharedProfile({ caregiverId, onClose }) {
  const [profile, setProfile] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [recipient, setRecipient] = useState(null)
  const [contact, setContact] = useState(null)
  const [recipientFormVersion, setRecipientFormVersion] = useState(0)
  const [contactFormVersion, setContactFormVersion] = useState(0)
  const [feedback, setFeedback] = useState({})
  const [saving, setSaving] = useState(false)
  const mounted = useRef(true)
  const heading = useRef(null)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    let current = true
    setLoadError(false)
    fetchSharedProfile(caregiverId)
      .then((loaded) => {
        if (current) setProfile(loaded)
      })
      .catch((requestError) => {
        if (!current) return
        if (requestError.status === 403) onClose(ACCESS_LOST)
        else setLoadError(true)
      })
    return () => {
      current = false
    }
  }, [caregiverId, attempts])

  useEffect(() => {
    if (profile?.id) heading.current?.focus()
  }, [profile?.id])

  async function save(area, action, success, failure = 'Não foi possível guardar. Tente novamente.') {
    setSaving(true)
    setFeedback({})
    try {
      await action()
      if (mounted.current) setFeedback({ [area]: { success } })
    } catch (requestError) {
      // The panel may have been closed while the request was running.
      if (!mounted.current) return
      if (requestError.status === 403) {
        onClose(ACCESS_LOST)
        return
      }
      setFeedback({
        [area]: { error: requestError.status === 400 ? 'Confirme os dados, por exemplo o número de telefone.' : failure }
      })
    } finally {
      if (mounted.current) setSaving(false)
    }
  }

  // New keys give each form a clean start after saving, editing or cancelling.
  function editRecipient(next) {
    setRecipient(next)
    setRecipientFormVersion((current) => current + 1)
  }

  function editContact(next) {
    setContact(next)
    setContactFormVersion((current) => current + 1)
  }

  function replaceIn(list, item) {
    setProfile((current) => ({
      ...current,
      [list]: current[list].some((existing) => existing.id === item.id)
        ? current[list].map((existing) => existing.id === item.id ? item : existing)
        : [...current[list], item]
    }))
  }

  function removeFrom(list, id) {
    setProfile((current) => ({ ...current, [list]: current[list].filter((item) => item.id !== id) }))
  }

  function handleProfileSave(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void save('profile', async () => {
      const updated = await updateCaregiverProfile(caregiverId, {
        displayName: form.get('displayName').trim(),
        phoneNumber: form.get('phoneNumber').trim(),
        coarseLocation: form.get('coarseLocation').trim()
      })
      setProfile(updated)
    }, 'Perfil guardado.')
  }

  function handleRecipientSave(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const request = { displayName: form.get('displayName').trim(), coarseAccessibilityTags: form.getAll('tags') }
    void save('recipients', async () => {
      replaceIn('recipients', recipient
        ? await updateCareRecipient(caregiverId, recipient.id, request)
        : await addCareRecipient(caregiverId, request))
      editRecipient(null)
    }, recipient ? 'Pessoa acompanhada atualizada.' : 'Pessoa acompanhada adicionada.')
  }

  function handleContactSave(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const request = {
      displayName: form.get('displayName').trim(),
      phoneNumber: form.get('phoneNumber').trim(),
      relationship: form.get('relationship').trim(),
      email: form.get('email').trim()
    }
    void save('contacts', async () => {
      replaceIn('emergencyContacts', contact
        ? await updateEmergencyContact(caregiverId, contact.id, request)
        : await addEmergencyContact(caregiverId, request))
      editContact(null)
    }, contact ? 'Contacto de emergência atualizado.' : 'Contacto de emergência adicionado.')
  }

  function handleRecipientRemove(item) {
    if (!window.confirm(`Remover ${item.displayName} do perfil de ${profile.displayName}?`)) return
    void save('recipients', async () => {
      await removeCareRecipient(caregiverId, item.id)
      removeFrom('recipients', item.id)
      if (recipient?.id === item.id) editRecipient(null)
    }, 'Pessoa acompanhada removida.', 'Não foi possível remover a pessoa acompanhada.')
  }

  function handleContactRemove(item) {
    if (!window.confirm(`Remover ${item.displayName} dos contactos de ${profile.displayName}?`)) return
    void save('contacts', async () => {
      await removeEmergencyContact(caregiverId, item.id)
      removeFrom('emergencyContacts', item.id)
      if (contact?.id === item.id) editContact(null)
    }, 'Contacto de emergência removido.', 'Não foi possível remover o contacto de emergência.')
  }

  const backButton = (
    <button className={SECONDARY_BUTTON_CLASS} type="button" onClick={() => onClose()}>
      Voltar à minha rede
    </button>
  )

  if (!profile) {
    return (
      <section className="mb-8 rounded-2xl border-2 border-sky-800 bg-sky-50 p-5" aria-label="Perfil partilhado">
        {loadError ? (
          <p className="mb-4 font-semibold text-red-950" role="alert">Não foi possível abrir este perfil.</p>
        ) : (
          <p className="mb-4" role="status">A abrir o perfil...</p>
        )}
        <div className="flex flex-wrap gap-3">
          {loadError ? (
            <button className={SECONDARY_BUTTON_CLASS} type="button" onClick={() => setAttempts((current) => current + 1)}>
              Tentar novamente
            </button>
          ) : null}
          {backButton}
        </div>
      </section>
    )
  }

  return (
    <section className="mb-8 rounded-2xl border-4 border-sky-800 bg-sky-50 p-5" aria-labelledby="shared-profile-title">
      <h2 id="shared-profile-title" className="break-words text-2xl font-bold" ref={heading} tabIndex={-1}>
        Está a ver o perfil de {profile.displayName}
      </h2>
      <p className="mt-2 mb-4 text-slate-800">
        O que alterar aqui muda o perfil desta pessoa, não o seu. Não introduza diagnósticos, notas médicas ou documentos.
      </p>
      {backButton}

      <form className="mt-6 border-t-2 border-sky-200 pt-5" onSubmit={handleProfileSave} aria-labelledby="shared-details-title">
        <h3 id="shared-details-title" className="text-xl font-bold">Dados do perfil</h3>
        <div className={`mt-3 ${FORM_COLUMNS_CLASS}`}>
          <label>
            <span className="block font-semibold">Nome de apresentação</span>
            <input className={FIELD_CLASS} name="displayName" defaultValue={profile.displayName} maxLength={120} required />
          </label>
          <label>
            <span className="block font-semibold">Telefone de contacto</span>
            <input className={FIELD_CLASS} name="phoneNumber" type="tel" defaultValue={profile.phoneNumber} maxLength={40} required />
          </label>
          <label>
            <span className="block font-semibold">Zona aproximada</span>
            <input className={FIELD_CLASS} name="coarseLocation" defaultValue={profile.coarseLocation} maxLength={120} required />
            <span className="mt-1 block text-sm text-slate-700">Indique apenas bairro ou paróquia, não a morada.</span>
          </label>
        </div>
        <div className={`mt-4 ${SUBMIT_BAR_CLASS} border-sky-200 bg-sky-50`}>
          <button className={PRIMARY_BUTTON_CLASS} type="submit" disabled={saving}>Guardar perfil</button>
        </div>
        <Feedback value={feedback.profile} />
      </form>

      <div className="mt-6 border-t-2 border-sky-200 pt-5">
        <h3 className="text-xl font-bold">Pessoas acompanhadas</h3>
        {profile.recipients.length ? (
          <ul className="mt-3 space-y-2">
            {profile.recipients.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-sky-200 bg-white p-3">
                <div className="min-w-0">
                  <p className="break-words font-bold">{item.displayName}</p>
                  <p className="text-sm text-slate-700">
                    {item.coarseAccessibilityTags.length
                      ? item.coarseAccessibilityTags.map((tag) => ACCESSIBILITY_TAG_LABELS[tag] ?? tag).join(', ')
                      : 'Sem tags de acessibilidade'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className={SECONDARY_BUTTON_CLASS} type="button" aria-label={`Editar ${item.displayName}`} onClick={() => editRecipient(item)}>
                    Editar
                  </button>
                  <button className={REMOVE_BUTTON_CLASS} type="button" disabled={saving} aria-label={`Remover ${item.displayName}`} onClick={() => handleRecipientRemove(item)}>
                    Remover
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2">Ainda não há pessoas acompanhadas neste perfil.</p>}
        <form key={`recipient-${recipientFormVersion}`} className="mt-4" onSubmit={handleRecipientSave} aria-labelledby="shared-recipient-title">
          <h4 id="shared-recipient-title" className="text-lg font-bold">
            {recipient ? `Editar ${recipient.displayName}` : 'Adicionar pessoa acompanhada'}
          </h4>
          <label className="mt-2 block">
            <span className="block font-semibold">Nome da pessoa</span>
            <input className={FIELD_CLASS} name="displayName" defaultValue={recipient?.displayName ?? ''} maxLength={120} required />
          </label>
          <fieldset className="mt-3">
            <legend className="font-semibold">Necessidades de acessibilidade</legend>
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              {ACCESSIBILITY_TAGS.map(([tag, label]) => (
                <label key={tag} className="flex min-h-12 items-center gap-3 rounded-xl border-2 border-slate-400 bg-white px-4 py-2">
                  <input
                    className="h-5 w-5 shrink-0"
                    type="checkbox"
                    name="tags"
                    value={tag}
                    defaultChecked={recipient?.coarseAccessibilityTags.includes(tag) ?? false}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className={`mt-4 ${SUBMIT_BAR_CLASS} border-sky-200 bg-sky-50`}>
            <button className={PRIMARY_BUTTON_CLASS} type="submit" disabled={saving}>
              {recipient ? 'Guardar pessoa' : 'Adicionar pessoa'}
            </button>
            {recipient ? (
              <button className={SECONDARY_BUTTON_CLASS} type="button" onClick={() => editRecipient(null)}>Cancelar</button>
            ) : null}
          </div>
        </form>
        <Feedback value={feedback.recipients} />
      </div>

      <div className="mt-6 border-t-2 border-sky-200 pt-5">
        <h3 className="text-xl font-bold">Contactos de emergência</h3>
        {profile.emergencyContacts.length ? (
          <ul className="mt-3 space-y-2">
            {profile.emergencyContacts.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-sky-200 bg-white p-3">
                <div className="min-w-0">
                  <p className="break-words font-bold">{item.displayName}</p>
                  <p className="break-words text-sm text-slate-700">
                    {item.phoneNumber}{item.relationship ? ` · ${item.relationship}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    className="inline-flex min-h-12 items-center rounded-xl border-2 border-emerald-700 bg-white px-5 py-2 font-bold text-emerald-900"
                    href={`tel:${item.phoneNumber}`}
                    aria-label={`Ligar para ${item.displayName}`}
                  >
                    Ligar
                  </a>
                  <button className={SECONDARY_BUTTON_CLASS} type="button" aria-label={`Editar ${item.displayName}`} onClick={() => editContact(item)}>
                    Editar
                  </button>
                  <button className={REMOVE_BUTTON_CLASS} type="button" disabled={saving} aria-label={`Remover ${item.displayName}`} onClick={() => handleContactRemove(item)}>
                    Remover
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2">Ainda não há contactos de emergência neste perfil.</p>}
        <form key={`contact-${contactFormVersion}`} className="mt-4" onSubmit={handleContactSave} aria-labelledby="shared-contact-title">
          <h4 id="shared-contact-title" className="text-lg font-bold">
            {contact ? `Editar ${contact.displayName}` : 'Adicionar contacto de emergência'}
          </h4>
          <div className={`mt-2 ${FORM_COLUMNS_CLASS}`}>
            <label>
              <span className="block font-semibold">Nome do contacto</span>
              <input className={FIELD_CLASS} name="displayName" defaultValue={contact?.displayName ?? ''} maxLength={120} required />
            </label>
            <label>
              <span className="block font-semibold">Telefone do contacto</span>
              <input className={FIELD_CLASS} name="phoneNumber" type="tel" defaultValue={contact?.phoneNumber ?? ''} maxLength={40} required />
            </label>
            <label className="md:col-span-2">
              <span className="block font-semibold">Relação (opcional)</span>
              <input className={FIELD_CLASS} name="relationship" defaultValue={contact?.relationship ?? ''} placeholder="Ex.: Filha, vizinho" maxLength={60} />
            </label>
            <label className="md:col-span-2">
              <span className="block font-semibold">Email (opcional)</span>
              <input className={FIELD_CLASS} name="email" type="email" defaultValue={contact?.email ?? ''} maxLength={320} aria-describedby="shared-contact-email-hint" />
            </label>
            <p id="shared-contact-email-hint" className="text-sm text-slate-700 md:col-span-2">
              Use o email da conta desta pessoa no CareBnB para que ela possa aceitar ou recusar os pedidos.
            </p>
          </div>
          <div className={`mt-4 ${SUBMIT_BAR_CLASS} border-sky-200 bg-sky-50`}>
            <button className={PRIMARY_BUTTON_CLASS} type="submit" disabled={saving}>
              {contact ? 'Guardar contacto' : 'Adicionar contacto'}
            </button>
            {contact ? (
              <button className={SECONDARY_BUTTON_CLASS} type="button" onClick={() => editContact(null)}>Cancelar</button>
            ) : null}
          </div>
        </form>
        <Feedback value={feedback.contacts} />
      </div>
    </section>
  )
}

function VolunteerProfilePanel({ onSaved }) {
  const [profile, setProfile] = useState(null)
  const [displayName, setDisplayName] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [district, setDistrict] = useState('PORTO')
  const [supportTypes, setSupportTypes] = useState([])
  const [notificationsEnabled, setNotificationsEnabled] = useState(true)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const data = await fetchVolunteerProfile()
        if (!active) return
        setProfile(data)
        setDisplayName(data.displayName ?? '')
        setPhoneNumber(data.phoneNumber ?? '')
        setDistrict(data.district)
        setSupportTypes(data.supportTypes ?? [])
        setNotificationsEnabled(Boolean(data.notificationsEnabled))
      } catch (loadError) {
        if (!active) return
        if (loadError.status === 404) {
          setProfile(null)
        } else if (loadError.status === 403) {
          setError('Não tem permissão para aceder a este perfil de voluntário.')
        } else {
          setError('Não foi possível carregar o perfil de voluntário.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  function toggleSupportType(type) {
    setSupportTypes((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type]
    )
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (supportTypes.length === 0) {
      setError('Selecione pelo menos um tipo de apoio.')
      setMessage('')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const payload = {
        // Left out while empty: they are only needed to accept requests (US49).
        displayName: displayName.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
        district,
        supportTypes,
        notificationsEnabled
      }
      const saved = profile
        ? await updateVolunteerProfile(profile.id, payload)
        : await createVolunteerProfile(payload)
      setProfile(saved)
      setDisplayName(saved.displayName ?? '')
      setPhoneNumber(saved.phoneNumber ?? '')
      setDistrict(saved.district)
      setSupportTypes(saved.supportTypes ?? [])
      setNotificationsEnabled(Boolean(saved.notificationsEnabled))
      setMessage(
        saved.notificationsEnabled
          ? 'Perfil de voluntário guardado com notificações ativas.'
          : 'Perfil de voluntário guardado. As notificações estão desativadas e não receberá novos pedidos.'
      )
      onSaved?.(saved)
    } catch (saveError) {
      if (saveError.status === 403) {
        setError('Não tem permissão para editar este perfil de voluntário.')
      } else if (saveError.status === 400) {
        setError('Verifique o nome, o telefone, o distrito e os tipos de apoio selecionados.')
      } else {
        setError('Não foi possível guardar o perfil de voluntário.')
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <p className="mt-4" role="status">A carregar perfil de voluntário...</p>
  }

  return (
    <section className="mb-8 rounded-2xl border-2 border-emerald-800 bg-emerald-50 p-5" aria-labelledby="volunteer-profile-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="volunteer-profile-title" className="text-2xl font-bold">Preferências de voluntariado</h2>
        {profile ? (
          <span
            className="rounded-lg border-2 border-slate-700 bg-white px-3 py-1 text-sm font-bold text-slate-950"
            data-testid="volunteer-vetting-status"
          >
            {VOLUNTEER_VETTING_LABELS[profile.vettingStatus] ?? profile.vettingStatus}
          </span>
        ) : null}
      </div>

      {profile?.vettingStatus === 'PENDING' ? (
        <p className="mt-3 rounded-xl border border-amber-700 bg-amber-50 p-3 text-sm text-amber-950">
          O seu perfil está pendente de validação pela equipa (ADR-014). Pode atualizar as suas preferências, mas só receberá pedidos após aprovação e com as notificações ligadas.
        </p>
      ) : null}

      {message ? <p className="mt-4 font-semibold text-emerald-950" role="status">{message}</p> : null}
      {error ? <p className="mt-4 font-semibold text-red-950" role="alert">{error}</p> : null}

      <form className="mt-5 space-y-5" onSubmit={handleSubmit}>
        <div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="block font-bold">Nome</span>
              <input
                aria-describedby="volunteer-contact-hint"
                autoComplete="name"
                className="mt-2 min-h-12 w-full rounded-xl border-2 border-slate-700 bg-white px-3 text-base"
                maxLength={120}
                onChange={(event) => setDisplayName(event.target.value)}
                required={Boolean(profile?.displayName)}
                value={displayName}
              />
            </label>
            <label>
              <span className="block font-bold">Telefone</span>
              <input
                aria-describedby="volunteer-contact-hint"
                autoComplete="tel"
                className="mt-2 min-h-12 w-full rounded-xl border-2 border-slate-700 bg-white px-3 text-base"
                maxLength={40}
                onChange={(event) => setPhoneNumber(event.target.value)}
                required={Boolean(profile?.phoneNumber)}
                type="tel"
                value={phoneNumber}
              />
            </label>
          </div>
          <p className="mt-2 text-sm text-slate-700" id="volunteer-contact-hint">
            Necessários para aceitar pedidos. Só são mostrados aos cuidadores cujos pedidos aceitar.
          </p>
        </div>

        <div>
          <label className="block font-bold" htmlFor="volunteer-district">Distrito ou região autónoma</label>
          <select
            className="mt-2 min-h-12 w-full rounded-xl border-2 border-slate-700 bg-white px-3 text-base"
            id="volunteer-district"
            onChange={(event) => setDistrict(event.target.value)}
            value={district}
          >
            {PORTUGAL_DISTRICTS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>

        <fieldset>
          <legend className="font-bold">Tipos de apoio que pode prestar</legend>
          <p className="mt-1 text-sm text-slate-700">Selecione apenas categorias práticas e não médicas.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {VOLUNTEER_SUPPORT_TYPES.map(([value, label]) => (
              <label
                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 border-slate-300 bg-white px-3 py-2"
                key={value}
              >
                <input
                  checked={supportTypes.includes(value)}
                  className="h-5 w-5"
                  onChange={() => toggleSupportType(value)}
                  type="checkbox"
                />
                <span className="font-medium">{label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 border-emerald-800 bg-white px-4 py-3">
          <input
            checked={notificationsEnabled}
            className="h-5 w-5"
            onChange={(event) => setNotificationsEnabled(event.target.checked)}
            type="checkbox"
          />
          <span className="font-bold">Ativar notificações de voluntariado</span>
        </label>

        <button
          className="min-h-12 rounded-xl bg-emerald-900 px-6 py-3 font-bold text-white hover:bg-emerald-950 disabled:opacity-60"
          disabled={saving}
          type="submit"
        >
          {saving ? 'A guardar...' : 'Guardar perfil de voluntário'}
        </button>
      </form>
    </section>
  )
}

function volunteerAcceptErrorMessage(status) {
  if (status === 409 || status === 404) return 'Este pedido já não está disponível. A lista foi atualizada.'
  if (status === 422) return 'Indique o seu nome e telefone no perfil antes de aceitar pedidos.'
  if (status === 401 || status === 403) return 'O seu perfil ou a sua sessão não permite aceitar este pedido.'
  return 'Não foi possível aceitar o pedido. Tente novamente.'
}

function VolunteerInboxPanel({ refreshToken, onChanged }) {
  const [acceptingId, setAcceptingId] = useState(null)
  const [acceptError, setAcceptError] = useState('')
  const [acceptMessage, setAcceptMessage] = useState('')
  const [inbox, setInbox] = useState(null)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      setStatus('loading')
      setError('')
      try {
        const data = await fetchVolunteerInbox()
        if (!active) return
        setInbox({
          newRequests: data.newRequests ?? 0,
          requests: data.requests ?? []
        })
        setStatus('ready')
      } catch (loadError) {
        if (!active) return
        if (loadError.status === 403) {
          setError('Não tem permissão para ver os pedidos de voluntários.')
        } else {
          setError('Não foi possível carregar os pedidos disponíveis.')
        }
        setStatus('error')
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [refreshToken])

  async function handleAccept(request) {
    if (!window.confirm('Aceitar este pedido? O seu nome e telefone serão mostrados ao cuidador, e verá os dele.')) return
    setAcceptingId(request.id)
    setAcceptError('')
    setAcceptMessage('')
    try {
      await acceptVolunteerRequest(request.id)
      setAcceptMessage('Pedido aceite. Ligue ao cuidador para combinar os detalhes.')
      onChanged()
    } catch (requestError) {
      setAcceptError(volunteerAcceptErrorMessage(requestError.status))
      if (requestError.status === 409 || requestError.status === 404) onChanged()
    } finally {
      setAcceptingId(null)
    }
  }

  return (
    <section className="mb-8 rounded-2xl border-2 border-sky-800 bg-sky-50 p-5" aria-labelledby="volunteer-inbox-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="volunteer-inbox-title" className="text-2xl font-bold">Pedidos de apoio disponíveis</h2>
        {status === 'ready' ? (
          <span
            className="rounded-lg border-2 border-sky-800 bg-white px-3 py-1 font-bold text-sky-950"
            data-testid="volunteer-inbox-counter"
          >
            {inbox.newRequests === 1 ? '1 pedido novo' : `${inbox.newRequests} pedidos novos`}
          </span>
        ) : null}
      </div>

      {acceptMessage ? <p className="mt-4 font-semibold text-emerald-950" role="status">{acceptMessage}</p> : null}
      {acceptError ? <p className="mt-4 font-semibold text-red-950" role="alert">{acceptError}</p> : null}
      {status === 'loading' ? (
        <p className="mt-4" role="status">A carregar pedidos disponíveis...</p>
      ) : null}
      {status === 'error' ? (
        <p className="mt-4 font-semibold text-red-950" role="alert">{error}</p>
      ) : null}
      {status === 'ready' && inbox.requests.length === 0 ? (
        <p className="mt-4 text-slate-800">
          De momento não há pedidos disponíveis para o seu distrito e tipos de apoio.
        </p>
      ) : null}
      {status === 'ready' && inbox.requests.length > 0 ? (
        <ul className="mt-4 space-y-3">
          {inbox.requests.map((request) => (
            <li className="rounded-xl border-2 border-sky-200 bg-white p-3" key={request.id}>
              <p className="font-bold">
                Tipo de apoio: {VOLUNTEER_SUPPORT_TYPE_LABELS[request.supportType] ?? request.supportType}
              </p>
              <p className="mt-1">Distrito: {request.districtLabel ?? request.district}</p>
              <p className="mt-1">
                Data e hora: {formatRequestDate(request.neededAt)}
              </p>
              <button
                className="mt-3 min-h-12 rounded-xl bg-sky-800 px-5 py-2 font-bold text-white hover:bg-sky-900 disabled:opacity-60"
                disabled={acceptingId !== null}
                onClick={() => void handleAccept(request)}
                type="button"
              >
                {acceptingId === request.id ? 'A aceitar...' : 'Aceitar pedido'}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

/** The name and phone that a caregiver and the volunteer who accepted see of each other (US49). */
function SharedContact({ label, contact }) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <p className="min-w-0 break-words font-semibold">{label}: {contact.displayName} · {contact.phoneNumber}</p>
      <a
        aria-label={`Ligar a ${contact.displayName}`}
        className="inline-flex min-h-12 items-center rounded-xl bg-emerald-800 px-5 py-2 font-bold text-white hover:bg-emerald-900"
        href={`tel:${contact.phoneNumber.replace(/[^+\d]/g, '')}`}
      >
        Ligar
      </a>
    </div>
  )
}

function AcceptedVolunteerRequests({ refreshToken }) {
  const [requests, setRequests] = useState([])
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    fetchAcceptedVolunteerRequests().then(
      (data) => {
        if (!active) return
        setRequests(data)
        setFailed(false)
      },
      () => {
        if (active) setFailed(true)
      }
    )
    return () => {
      active = false
    }
  }, [refreshToken])

  if (!failed && requests.length === 0) return null

  return (
    <section className="mb-8 rounded-2xl border-2 border-emerald-800 bg-emerald-50 p-5" aria-labelledby="volunteer-accepted-title">
      <h2 id="volunteer-accepted-title" className="text-2xl font-bold">Pedidos que aceitou</h2>
      {failed ? (
        <p className="mt-4 font-semibold text-red-950" role="alert">Não foi possível carregar os pedidos que aceitou.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {requests.map((request) => (
            <li className="rounded-xl border-2 border-emerald-200 bg-white p-3" key={request.id}>
              <p className="font-bold">{VOLUNTEER_SUPPORT_TYPE_LABELS[request.supportType] ?? request.supportType}</p>
              <p className="mt-1">{request.districtLabel} · {formatRequestDate(request.neededAt)}</p>
              {request.status === 'CANCELLED' ? (
                <p className="mt-2 font-semibold text-red-950">O cuidador cancelou este pedido. Não precisa de comparecer.</p>
              ) : null}
              {request.note ? <p className="mt-1 break-words">Nota: {request.note}</p> : null}
              {request.caregiver ? <SharedContact label="Cuidador" contact={request.caregiver} /> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function VolunteerArea() {
  const [refreshToken, setRefreshToken] = useState(0)
  const refresh = () => setRefreshToken((current) => current + 1)
  return (
    <>
      <VolunteerProfilePanel onSaved={refresh} />
      <VolunteerInboxPanel refreshToken={refreshToken} onChanged={refresh} />
      <AcceptedVolunteerRequests refreshToken={refreshToken} />
    </>
  )
}

function volunteerRequestErrorMessage(status) {
  if (status === 409) {
    return 'Atingiu o limite de 3 pedidos abertos a voluntários. Cancele um em «Os meus pedidos de apoio» ou aguarde que expire antes de criar outro.'
  }
  if (status === 400) return 'Confirme o distrito, o tipo de apoio, a data e hora (no futuro) e a nota.'
  if (status === 401 || status === 403) {
    return 'A sua sessão não permite criar este pedido. Inicie sessão novamente como cuidador.'
  }
  return 'Não foi possível criar o pedido a voluntários. Tente novamente.'
}

function VolunteerSupportRequestForm({ onCreated }) {
  const [district, setDistrict] = useState('')
  const [supportType, setSupportType] = useState('')
  const [neededAt, setNeededAt] = useState('')
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    setSending(true)
    setError('')
    setCreated(null)
    try {
      const request = await createVolunteerSupportRequest({
        district,
        supportType,
        neededAt: new Date(neededAt).toISOString(),
        note: note.trim() || null
      })
      onCreated(request)
      setNeededAt('')
      setNote('')
      setCreated(request.volunteerNotificationsQueued ?? 0)
    } catch (requestError) {
      setError(volunteerRequestErrorMessage(requestError.status))
    } finally {
      setSending(false)
    }
  }

  const fieldClass = 'mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg'

  return (
    <form
      className="mt-6 border-t-2 border-emerald-200 pt-5"
      onSubmit={handleSubmit}
      aria-labelledby="volunteer-request-title"
    >
      <h3 id="volunteer-request-title" className="text-xl font-bold">Pedir apoio a voluntários</h3>
      <p className="mt-2 text-slate-800">
        Para quando a sua rede habitual não pode ajudar. O pedido fica aberto no distrito escolhido,
        sem garantia de que haja um voluntário disponível. Se alguém aceitar, verá o seu nome, telefone e
        nota, e você verá o nome e o telefone dessa pessoa.
      </p>
      <p className="mt-3 rounded-xl border-2 border-red-800 bg-red-50 p-3 text-lg font-bold text-red-950">
        Em caso de emergência ligue 112
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label>
          <span className="block font-semibold">Distrito</span>
          <select className={fieldClass} value={district} onChange={(event) => setDistrict(event.target.value)} required>
            <option value="" disabled>Selecione um distrito</option>
            {PORTUGAL_DISTRICTS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="block font-semibold">Tipo de apoio</span>
          <select className={fieldClass} value={supportType} onChange={(event) => setSupportType(event.target.value)} required>
            <option value="" disabled>Selecione um tipo de apoio</option>
            {VOLUNTEER_SUPPORT_TYPES.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="block font-semibold">Data e hora</span>
          <input
            className={fieldClass}
            type="datetime-local"
            value={neededAt}
            onChange={(event) => setNeededAt(event.target.value)}
            min={formatLocalDateTime(new Date())}
            required
          />
        </label>
        <div>
          <label className="block font-semibold" htmlFor="volunteer-request-note">Nota curta (opcional)</label>
          <textarea
            className={fieldClass}
            id="volunteer-request-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={200}
            rows={3}
            aria-describedby="volunteer-request-note-hint"
          />
          <p id="volunteer-request-note-hint" className="mt-1 text-sm text-slate-700">
            Até 200 caracteres. Não inclua dados de saúde nem dados pessoais (nomes, moradas ou telefones).
          </p>
        </div>
      </div>
      <button
        className="mt-4 min-h-12 rounded-xl bg-emerald-800 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
        type="submit"
        disabled={sending}
      >
        {sending ? 'A criar pedido...' : 'Criar pedido a voluntários'}
      </button>
      {error ? <p className="mt-3 font-semibold text-red-950" role="alert">{error}</p> : null}
      {created !== null ? (
        <p className="mt-3 font-semibold text-emerald-950" role="status">
          {created === 0 ? (
            <>
              Não há voluntários elegíveis para este pedido neste momento. Procure alternativas no{' '}
              <a className="underline" href="#/servicos">diretório de serviços</a>.
            </>
          ) : (
            <>
              Pedido registado e aberto. Foi criada uma notificação para cada um dos {created}{' '}
              {created === 1 ? 'voluntário elegível' : 'voluntários elegíveis'}. Pode acompanhá-lo ou cancelá-lo
              em «Os meus pedidos de apoio», no Acesso rápido.
            </>
          )}
        </p>
      ) : null}
    </form>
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
          <form aria-label="Dados básicos do cuidador" className={`mt-4 ${FORM_COLUMNS_CLASS}`} onSubmit={handleBasicProfileSubmit}>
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
            <div className="md:col-span-2">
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
            <label className="flex min-h-12 items-start gap-3 rounded-xl border-2 border-emerald-700 bg-white p-3 md:col-span-2">
              <input
                className="mt-1 h-6 w-6 shrink-0"
                type="checkbox"
                checked={consentGiven}
                onChange={(event) => setConsentGiven(event.target.checked)}
              />
              <span className="font-semibold">O cuidador autoriza guardar estes dados na sua conta</span>
            </label>
            <div className={`${SUBMIT_BAR_CLASS} border-emerald-200 bg-emerald-50 md:col-span-2`}>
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
            <div className={`mt-4 ${FORM_COLUMNS_CLASS}`}>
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
              <p id="assisted-contact-email-hint" className="text-sm text-slate-700 md:col-span-2">
                Use o email da conta de rede de apoio desta pessoa no CareBnB para que ela possa aceitar ou recusar os pedidos.
              </p>
            </div>
            <div className={`mt-4 ${SUBMIT_BAR_CLASS} border-emerald-200 bg-emerald-50`}>
              <button
                className="min-h-12 rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900 disabled:opacity-60"
                type="submit"
                disabled={saving || removingId !== null}
              >
                {saving ? 'A guardar...' : 'Adicionar contacto'}
              </button>
            </div>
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
  useKeyboardInset()
  const [authUser, setAuthUser] = useState(null)
  const [activeView, setActiveView] = useState(() => viewFromHash(window.location.hash))
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef(null)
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
  const [openSharedProfileId, setOpenSharedProfileId] = useState(null)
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
  const [supportContactIds, setSupportContactIds] = useState([])
  const [supportRequestLoading, setSupportRequestLoading] = useState(false)
  const [supportRequestError, setSupportRequestError] = useState('')
  const [supportRequestResult, setSupportRequestResult] = useState(null)
  const [supportRequestBatchResult, setSupportRequestBatchResult] = useState(null)
  const [nextContactRequestId, setNextContactRequestId] = useState(null)
  const [nextContactId, setNextContactId] = useState('')
  const [nextContactLoading, setNextContactLoading] = useState(false)
  const [nextContactError, setNextContactError] = useState('')
  const [nextContactMessage, setNextContactMessage] = useState(null)
  const [supportRequests, setSupportRequests] = useState([])
  const [supportRequestsStatus, setSupportRequestsStatus] = useState('loading')
  const [supportRequestsError, setSupportRequestsError] = useState('')
  const [cancellingSupportRequestId, setCancellingSupportRequestId] = useState(null)
  const [supportRequestCancelError, setSupportRequestCancelError] = useState('')
  const [supportRequestCancelMessage, setSupportRequestCancelMessage] = useState('')
  const [reliedServices, setReliedServices] = useState([])
  const [reliedServicesStatus, setReliedServicesStatus] = useState('loading')
  const [reliedServicesError, setReliedServicesError] = useState('')
  const [followedServiceActionId, setFollowedServiceActionId] = useState(null)
  const [followedServiceMessage, setFollowedServiceMessage] = useState('')
  const [followedServiceError, setFollowedServiceError] = useState('')
  const [closureNotifications, setClosureNotifications] = useState([])
  const [closureNotificationsStatus, setClosureNotificationsStatus] = useState('loading')
  const [closureNotificationsError, setClosureNotificationsError] = useState('')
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
  const [providerSaveError, setProviderSaveError] = useState(null)
  const [providerSavingId, setProviderSavingId] = useState(null)
  const [providerStatusMessage, setProviderStatusMessage] = useState(null)

  const [type, setType] = useState('')
  const [location, setLocation] = useState('')
  const [accessibilityFilter, setAccessibilityFilter] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(
    () => typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 640px)').matches
  )
  const [searchedFilters, setSearchedFilters] = useState({})
  const latestSearch = useRef(0)
  const focusResultsWhenReady = useRef(false)
  const resultsHeading = useRef(null)

  const [question, setQuestion] = useState('')
  const [assistantResult, setAssistantResult] = useState(null)
  const [assistantError, setAssistantError] = useState('')
  const [assistantLoading, setAssistantLoading] = useState(false)
  const assistantForm = useRef(null)
  const assistantResponse = useRef(null)

  useEffect(() => {
    document.documentElement.classList.toggle('large-text', largeText)
    return () => document.documentElement.classList.remove('large-text')
  }, [largeText])

  useEffect(() => {
    const handleHashChange = () => {
      setActiveView(viewFromHash(window.location.hash))
      setMenuOpen(false)
    }
    window.addEventListener('hashchange', handleHashChange)
    if (!window.location.hash) {
      window.location.hash = TOOL_ROUTES.services
    }
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  // With the question bar pinned to the bottom (small screens, set in CSS), a new answer
  // would often start off screen, so bring it into view.
  useEffect(() => {
    if (!assistantResult && !assistantError) return
    const form = assistantForm.current
    if (form && window.getComputedStyle(form).position === 'fixed') {
      assistantResponse.current?.scrollIntoView({ block: 'start' })
    }
  }, [assistantResult, assistantError])

  useEffect(() => {
    document.title = `${TOOL_TITLES[activeView]} | CareBnB`
  }, [activeView])

  useEffect(() => {
    if (authUser?.role !== 'CAREGIVER' || activeView !== 'dashboard') return
    void loadSupportRequests()
    void loadReliedServices()
    void loadClosureNotifications()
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
          void loadReliedServices()
          void loadClosureNotifications()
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
      setProviderSaveError(null)
      setProviderStatusMessage(null)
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

  function isFollowedService(item) {
    return Boolean(item) && typeof item.serviceId === 'string' && typeof item.reliedSince === 'string'
  }

  function isClosureNotification(item) {
    return Boolean(item) && typeof item.id === 'string' && typeof item.message === 'string'
  }

  async function loadReliedServices() {
    setReliedServicesStatus('loading')
    setReliedServicesError('')
    try {
      const list = await fetchReliedServices()
      setReliedServices(Array.isArray(list) ? list.filter(isFollowedService) : [])
      setReliedServicesStatus('ready')
    } catch (requestError) {
      setReliedServices([])
      setReliedServicesStatus('error')
      setReliedServicesError(requestError.message)
    }
  }

  async function loadClosureNotifications() {
    setClosureNotificationsStatus('loading')
    setClosureNotificationsError('')
    try {
      const list = await fetchClosureNotifications()
      setClosureNotifications(Array.isArray(list) ? list.filter(isClosureNotification) : [])
      setClosureNotificationsStatus('ready')
    } catch (requestError) {
      setClosureNotifications([])
      setClosureNotificationsStatus('error')
      setClosureNotificationsError(requestError.message)
    }
  }

  async function handleRelyOnService(serviceId) {
    setFollowedServiceActionId(serviceId)
    setFollowedServiceError('')
    setFollowedServiceMessage('')
    try {
      const followed = await relyOnService(serviceId)
      if (isFollowedService(followed)) {
        setReliedServices((current) => [followed, ...current.filter((item) => item.serviceId !== followed.serviceId)])
        setReliedServicesStatus('ready')
      }
      setFollowedServiceMessage('Vai ser avisado se este serviço fechar. Confirme sempre a disponibilidade por telefone.')
    } catch (requestError) {
      if (requestError.status === 401 || requestError.status === 403) {
        setFollowedServiceError('A sua sessão não permite acompanhar serviços. Inicie sessão novamente como cuidador.')
      } else {
        setFollowedServiceError('Não foi possível acompanhar este serviço. Tente novamente.')
      }
    } finally {
      setFollowedServiceActionId(null)
    }
  }

  async function handleUnrelyOnService(serviceId) {
    setFollowedServiceActionId(serviceId)
    setFollowedServiceError('')
    setFollowedServiceMessage('')
    try {
      await unrelyOnService(serviceId)
      setReliedServices((current) => current.filter((item) => item.serviceId !== serviceId))
      setFollowedServiceMessage('Deixou de acompanhar este serviço. Os alertas pendentes foram cancelados.')
      void loadClosureNotifications()
    } catch (requestError) {
      if (requestError.status === 401 || requestError.status === 403) {
        setFollowedServiceError('A sua sessão não permite alterar os serviços acompanhados.')
      } else {
        setFollowedServiceError('Não foi possível deixar de acompanhar este serviço. Tente novamente.')
      }
    } finally {
      setFollowedServiceActionId(null)
    }
  }

  function openServiceFromAlert(serviceId) {
    navigateToView('services')
    void handleViewDetails(serviceId)
  }

  async function handleCancelSupportRequest(request) {
    const question = request.status === 'ACCEPTED'
      ? 'Cancelar este pedido já aceite? A pessoa voluntária será notificada do cancelamento.'
      : 'Cancelar este pedido de apoio?'
    if (!window.confirm(question)) return

    setCancellingSupportRequestId(request.id)
    setSupportRequestCancelError('')
    setSupportRequestCancelMessage('')
    try {
      const updated = await cancelSupportRequest(request.id)
      setSupportRequests((current) => current.map((item) => item.id === updated.id ? updated : item))
      setSupportRequestCancelMessage(request.audience === 'VOLUNTEERS' && request.status !== 'ACCEPTED'
        ? 'Pedido cancelado.'
        : 'Pedido cancelado. Quem foi contactado será notificado.')
    } catch (requestError) {
      if (requestError.status === 409) {
        await loadSupportRequests()
        setSupportRequestCancelError('Este pedido já não pode ser cancelado porque o seu estado mudou. A lista foi atualizada.')
      } else if (requestError.status === 401 || requestError.status === 403) {
        setSupportRequestCancelError('A sua sessão não permite cancelar este pedido. Inicie sessão novamente como cuidador.')
      } else if (requestError.status === 404) {
        setSupportRequestCancelError('Pedido de apoio não encontrado.')
      } else {
        setSupportRequestCancelError('Não foi possível cancelar o pedido de apoio. Tente novamente.')
      }
    } finally {
      setCancellingSupportRequestId(null)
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
      setSupportContactIds(profile.emergencyContacts?.[0] ? [profile.emergencyContacts[0].id] : [])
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
        void loadReliedServices()
        void loadClosureNotifications()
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
    if (supportContactIds.length === 0) {
      setSupportRequestError('Selecione pelo menos um contacto.')
      return
    }
    setSupportRequestLoading(true)
    setSupportRequestError('')
    setSupportRequestResult(null)
    setSupportRequestBatchResult(null)

    try {
      const requestDetails = {
        taskCategory: supportTaskCategory,
        coarseLocation: supportLocation.trim(),
        neededAt: new Date(supportNeededAt).toISOString()
      }
      const requests = supportContactIds.length > 1
        ? await createSupportRequestBatch({
            recipientContactIds: supportContactIds,
            ...requestDetails
          })
        : [await createSupportRequest({
            recipientContactId: supportContactIds[0],
            ...requestDetails
          })]
      if (requests.length === 1) {
        setSupportRequestResult(requests[0])
      } else {
        setSupportRequestBatchResult(requests)
      }
      setSupportRequests((current) => [
        ...requests,
        ...current.filter((item) => !requests.some((created) => created.id === item.id))
      ])
      setSupportNeededAt('')
    } catch (requestError) {
      setSupportRequestError(requestError.message)
    } finally {
      setSupportRequestLoading(false)
    }
  }

  async function handleNextContactSubmit(event, declinedRequest) {
    event.preventDefault()
    setNextContactLoading(true)
    setNextContactError('')
    setNextContactMessage(null)

    try {
      const request = await createSupportRequest({
        recipientContactId: nextContactId,
        taskCategory: declinedRequest.taskCategory,
        coarseLocation: declinedRequest.coarseLocation,
        neededAt: new Date(declinedRequest.neededAt).toISOString()
      })
      setSupportRequests((current) => [request, ...current.filter((item) => item.id !== request.id)])
      setNextContactMessage({ requestId: declinedRequest.id, text: 'Novo pedido enviado ao contacto escolhido.' })
      setNextContactRequestId(null)
      setNextContactId('')
    } catch (requestError) {
      setNextContactError(requestError.message)
    } finally {
      setNextContactLoading(false)
    }
  }

  async function handleSupportRequestRefresh() {
    setSupportRequestLoading(true)
    setSupportRequestError('')
    try {
      if (supportRequestBatchResult?.length) {
        const requests = await Promise.all(
          supportRequestBatchResult.map((request) => fetchSupportRequest(request.id))
        )
        setSupportRequestBatchResult(requests)
        setSupportRequests((current) => [
          ...requests,
          ...current.filter((item) => !requests.some((request) => request.id === item.id))
        ])
      } else {
        const request = await fetchSupportRequest(supportRequestResult.id)
        setSupportRequestResult(request)
        setSupportRequests((current) => [
          request,
          ...current.filter((item) => item.id !== request.id)
        ])
      }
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
    setSupportContactIds((current) => {
      const selected = current.filter((id) => profile.emergencyContacts?.some((contact) => contact.id === id))
      return selected.length ? selected : (profile.emergencyContacts?.[0] ? [profile.emergencyContacts[0].id] : [])
    })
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
    setSupportContactIds([])
    setSupportRequestError('')
    setSupportRequestResult(null)
    setSupportRequestBatchResult(null)
    setSupportRequests([])
    setSupportRequestsStatus('loading')
    setSupportRequestsError('')
    setReliedServices([])
    setReliedServicesStatus('loading')
    setReliedServicesError('')
    setFollowedServiceActionId(null)
    setFollowedServiceMessage('')
    setFollowedServiceError('')
    setClosureNotifications([])
    setClosureNotificationsStatus('loading')
    setClosureNotificationsError('')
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
        setSupportContactIds([contact.id])
      }
      resetContactForm()
      setContactSuccess(editingContactId ? 'Contacto de emergência atualizado.' : 'Contacto de emergência adicionado.')
    } catch (requestError) {
      setContactError(requestError.message)
    }
  }

  async function handleRemoveContact(contactId) {
    if (!window.confirm('Remover este contacto de emergência? Os pedidos que ainda não lhe foram enviados são cancelados.')) return
    setContactError('')
    setContactSuccess('')
    try {
      await removeEmergencyContact(careProfile.id, contactId)
      setCareProfile((current) => ({
        ...current,
        emergencyContacts: current.emergencyContacts.filter((item) => item.id !== contactId)
      }))
      setSupportContactIds((current) => current.filter((id) => id !== contactId))
      if (editingContactId === contactId) resetContactForm()
      setContactSuccess('Contacto de emergência removido.')
      void loadSupportRequests()
    } catch (requestError) {
      setContactError(requestError.message)
    }
  }

  function handleSearch(event) {
    event.preventDefault()
    if (typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 639px)').matches) {
      setFiltersOpen(false)
    }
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

  function showUpdatedService(updated) {
    // The provider's own list is null for everyone else.
    const replace = (current) => current?.map((item) => item.id === updated.id ? updated : item) ?? current
    setProviderServices(replace)
    setServices(replace)
    setServiceDetail((current) => current?.id === updated.id ? updated : current)
  }

  async function handleProviderFieldRemoval(form, service, field) {
    const { label, clear } = REMOVABLE_FIELDS[field]
    if (!window.confirm(`Remover ${label} de ${service.name}? Os cuidadores deixam de ver esta informação.`)) return
    setProviderStatusMessage(null)
    setProviderSaveError(null)
    setProviderSavingId(service.id)

    try {
      const updated = await removeProviderServiceInformation(service.id, field)
      // Only the removed input is cleared, so other edits that are not saved yet stay as they are.
      clear(form)
      showUpdatedService(updated)
      setProviderStatusMessage({ serviceId: service.id, text: `${updated.name}: informação removida (${label}).` })
    } catch (requestError) {
      setProviderSaveError({ serviceId: service.id, message: requestError.message })
    } finally {
      setProviderSavingId(null)
    }
  }

  async function handleProviderStatusSave(event, service) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setProviderStatusMessage(null)
    setProviderSaveError(null)

    const contactPhone = form.get('contactPhone').trim()
    const phoneChanged = contactPhone !== service.contactPhone
    if (phoneChanged && !PHONE_PATTERN.test(contactPhone)) {
      setProviderSaveError({
        serviceId: service.id,
        message: 'Indique um telefone válido, por exemplo +351 220 000 001.'
      })
      return
    }

    const validUntil = new Date(form.get('validUntil'))
    if (Number.isNaN(validUntil.getTime()) || validUntil <= new Date()) {
      setProviderSaveError({
        serviceId: service.id,
        message: 'Indique uma data e hora futuras até quando esta informação é válida.'
      })
      return
    }

    setProviderSavingId(service.id)

    try {
      const updated = await updateProviderServiceStatus(service.id, {
        status: form.get('status'),
        operatingHours: form.get('operatingHours').trim(),
        officialNotice: form.get('officialNotice').trim(),
        accessibilityTags: form.getAll('accessibilityTags'),
        validUntil: validUntil.toISOString(),
        ...(phoneChanged ? { contactPhone } : {})
      })
      showUpdatedService(updated)
      setProviderStatusMessage({ serviceId: service.id, text: `${updated.name}: estado oficial guardado.` })
    } catch (requestError) {
      setProviderSaveError({ serviceId: service.id, message: requestError.message })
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
          <button
            ref={menuButtonRef}
            type="button"
            className="inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border-2 border-emerald-950 bg-white px-4 py-2 font-bold text-emerald-950 hover:bg-emerald-50 md:hidden"
            aria-controls="main-navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg aria-hidden="true" focusable="false" className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d={menuOpen ? 'M5 5l14 14M19 5 5 19' : 'M3 6h18M3 12h18M3 18h18'} />
            </svg>
            {menuOpen ? 'Fechar menu' : 'Menu'}
          </button>
          <nav
            id="main-navigation"
            aria-label="Áreas da plataforma"
            className={`${menuOpen ? 'flex' : 'hidden'} w-full flex-col gap-2 md:flex md:w-auto md:flex-row md:flex-wrap`}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && menuOpen) {
                setMenuOpen(false)
                menuButtonRef.current?.focus()
              }
            }}
          >
            {[
              { id: 'dashboard', label: 'Acesso rápido', icon: 'dashboard', visible: authUser?.role === 'CAREGIVER' },
              { id: 'services', label: 'Encontrar serviços', icon: 'services', visible: true },
              { id: 'assistant', label: 'Assistente', icon: 'assistant', visible: authUser?.role !== 'PROVIDER' },
              { id: 'network', label: 'A minha rede', icon: 'network', visible: authUser?.role === 'CAREGIVER' },
              { id: 'requests', label: 'Pedidos recebidos', icon: 'network', visible: authUser?.role === 'SUPPORT_MEMBER' },
              { id: 'volunteer', label: 'Perfil de voluntário', icon: 'network', visible: authUser?.role === 'VOLUNTEER' },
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
                onClick={() => {
                  if (menuOpen) menuButtonRef.current?.focus()
                  setMenuOpen(false)
                }}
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
              <form className="mt-4 flex flex-col gap-4 md:grid md:grid-cols-[1fr_1fr_auto]" onSubmit={handleLogin}>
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
                <div className={`${SUBMIT_BAR_CLASS} border-sky-200 bg-sky-50 md:self-end`}>
                  <button
                    className="min-h-12 rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900 disabled:opacity-60"
                    type="submit"
                    disabled={authLoading}
                  >
                    {authLoading ? 'A entrar...' : 'Entrar'}
                  </button>
                </div>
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
          <div className="mt-4 grid gap-3 min-[360px]:grid-cols-2 md:grid-cols-3">
            {QUICK_SERVICE_FILTERS.map(([serviceType, label]) => (
              <button
                key={serviceType}
                className="min-h-16 rounded-xl bg-sky-800 px-1 py-3 text-lg font-bold text-white last:min-[360px]:max-md:col-span-2 hover:bg-sky-900"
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
        <section className="mb-8 rounded-2xl border-2 border-red-800 bg-red-50 p-5" aria-labelledby="dashboard-closure-alerts-title">
          <h2 id="dashboard-closure-alerts-title" className="text-2xl font-bold">Alertas de fecho</h2>
          {closureNotificationsError ? (
            <div className="mt-3" role="alert">
              <p className="font-semibold text-red-950">{closureNotificationsError}</p>
              <button
                className="mt-2 min-h-12 rounded-xl border-2 border-slate-700 bg-white px-5 py-3 font-bold"
                onClick={() => void loadClosureNotifications()}
                type="button"
              >
                Tentar novamente
              </button>
            </div>
          ) : closureNotificationsStatus === 'loading' ? (
            <p className="mt-3" role="status">A carregar os alertas de fecho...</p>
          ) : closureNotifications.length ? (
            <ul className="mt-3 space-y-3">
              {closureNotifications.map((alert) => (
                <li key={alert.id} className="rounded-xl border-2 border-red-200 bg-white p-4">
                  <p className="font-bold">{alert.serviceName}</p>
                  <p className="text-sm text-slate-700">
                    {TYPE_LABELS[alert.serviceType] ?? alert.serviceType}
                    {alert.coarseLocation ? ` · ${alert.coarseLocation}` : ''}
                  </p>
                  <p className="mt-2">{alert.message}</p>
                  <p className="mt-1 text-sm text-slate-700">
                    {formatDate(alert.createdAt)} · {NOTIFICATION_STATUS_LABELS[alert.notification?.status] ?? 'Estado da notificação desconhecido.'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      className="min-h-12 rounded-xl bg-sky-800 px-5 py-2 font-bold text-white hover:bg-sky-900"
                      onClick={() => runSearch({
                        nextType: alert.serviceType,
                        zone: alert.coarseLocation ?? '',
                        tags: [],
                        status: 'OPEN'
                      })}
                      type="button"
                    >
                      Procurar alternativa
                    </button>
                    <button
                      className="min-h-12 rounded-xl border-2 border-slate-700 bg-white px-5 py-2 font-bold"
                      onClick={() => openServiceFromAlert(alert.serviceId)}
                      type="button"
                    >
                      Ver detalhes
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3">Sem alertas de fecho de momento.</p>
          )}
        </section>

        <section className="mb-8 rounded-2xl border-2 border-sky-800 bg-sky-50 p-5" aria-labelledby="dashboard-followed-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="dashboard-followed-title" className="text-2xl font-bold">Serviços que acompanho</h2>
            <button
              className="min-h-12 rounded-xl border-2 border-sky-800 bg-white px-5 py-2 font-bold hover:bg-sky-100"
              onClick={() => void loadReliedServices()}
              type="button"
            >
              Atualizar
            </button>
          </div>
          <p className="mt-1 text-slate-800">
            Recebe um alerta aqui e no seu telemóvel se um destes serviços fechar.
          </p>
          {followedServiceError ? (
            <p className="mt-3 font-semibold text-red-950" role="alert">{followedServiceError}</p>
          ) : null}
          {followedServiceMessage ? (
            <p className="mt-3 font-semibold text-emerald-950" role="status">{followedServiceMessage}</p>
          ) : null}
          {reliedServicesError ? (
            <div className="mt-3" role="alert">
              <p className="font-semibold text-red-950">{reliedServicesError}</p>
              <button
                className="mt-2 min-h-12 rounded-xl border-2 border-slate-700 bg-white px-5 py-3 font-bold"
                onClick={() => void loadReliedServices()}
                type="button"
              >
                Tentar novamente
              </button>
            </div>
          ) : reliedServicesStatus === 'loading' ? (
            <p className="mt-3" role="status">A carregar os serviços que acompanha...</p>
          ) : reliedServices.length ? (
            <ul className="mt-3 space-y-3">
              {reliedServices.map((service) => (
                <li key={service.serviceId} className="rounded-xl border-2 border-sky-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-bold">{service.name}</p>
                      <p className="text-sm text-slate-700">
                        {TYPE_LABELS[service.type] ?? service.type}
                        {service.coarseLocation ? ` · ${service.coarseLocation}` : ''}
                      </p>
                    </div>
                    <StatusBadge service={service} />
                  </div>
                  {service.expired ? (
                    <p className="mt-2 text-sm font-semibold text-amber-950">
                      Informação por confirmar. Ligue antes de contar com este serviço.
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      className="min-h-12 rounded-xl bg-sky-800 px-5 py-2 font-bold text-white hover:bg-sky-900"
                      onClick={() => runSearch({
                        nextType: service.type,
                        zone: service.coarseLocation ?? '',
                        tags: [],
                        status: 'OPEN'
                      })}
                      type="button"
                    >
                      Procurar alternativa
                    </button>
                    <button
                      className="min-h-12 rounded-xl border-2 border-slate-700 bg-white px-5 py-2 font-bold"
                      onClick={() => openServiceFromAlert(service.serviceId)}
                      type="button"
                    >
                      Ver detalhes
                    </button>
                    {service.contactPhone ? (
                      <a
                        className="inline-flex min-h-12 items-center rounded-xl bg-emerald-800 px-5 py-2 font-bold text-white hover:bg-emerald-900"
                        href={`tel:${service.contactPhone}`}
                        aria-label={`Ligar para ${service.name}`}
                      >
                        Ligar
                      </a>
                    ) : null}
                    <button
                      className="min-h-12 rounded-xl border-2 border-red-800 bg-white px-5 py-2 font-bold text-red-900 hover:bg-red-50 disabled:opacity-60"
                      disabled={followedServiceActionId === service.serviceId}
                      onClick={() => void handleUnrelyOnService(service.serviceId)}
                      type="button"
                    >
                      {followedServiceActionId === service.serviceId ? 'A remover...' : 'Deixar de acompanhar'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3">Ainda não acompanha nenhum serviço. Abra um serviço e escolha «Avisar-me se este serviço fechar».</p>
          )}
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
          {supportRequestCancelError ? (
            <p className="mt-3 font-semibold text-red-950" role="alert">{supportRequestCancelError}</p>
          ) : null}
          {supportRequestCancelMessage ? (
            <p className="mt-3 font-semibold text-emerald-950" role="status">{supportRequestCancelMessage}</p>
          ) : null}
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
                      {request.recipientContactId ? (
                        <p className="text-sm text-slate-700">
                          Contacto: {careProfile?.emergencyContacts?.find(
                            (contact) => contact.id === request.recipientContactId
                          )?.displayName ?? 'Contacto'}
                        </p>
                      ) : null}
                    </div>
                    <span className="rounded-lg border-2 border-emerald-700 bg-emerald-100 px-3 py-1 font-bold text-emerald-950">
                      {SUPPORT_REQUEST_STATUS_LABELS[request.status] ?? request.status}
                    </span>
                  </div>
                  {request.audience === 'VOLUNTEERS' ? (
                    <div className="mt-2 text-sm text-slate-700">
                      <p>Pedido a voluntários</p>
                      {request.note ? <p className="break-words">Nota: {request.note}</p> : null}
                      {request.volunteer ? <SharedContact label="Voluntário" contact={request.volunteer} /> : null}
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-700">
                      {NOTIFICATION_STATUS_LABELS[request.notification?.status] ?? 'Estado da notificação desconhecido.'}
                    </p>
                  )}
                  {request.status === 'DECLINED' && request.audience !== 'VOLUNTEERS' ? (
                    <div className="mt-3">
                      {nextContactMessage?.requestId === request.id ? (
                        <p className="font-semibold text-emerald-950" role="status">{nextContactMessage.text}</p>
                      ) : nextContactRequestId === request.id ? (
                        <form
                          className="grid gap-3 rounded-xl border-2 border-sky-200 bg-sky-50 p-4 sm:grid-cols-[1fr_auto]"
                          aria-label={`Escolher outro contacto para ${SUPPORT_TASK_CATEGORY_LABELS[request.taskCategory] ?? request.taskCategory}`}
                          onSubmit={(event) => void handleNextContactSubmit(event, request)}
                        >
                          <label>
                            <span className="block font-semibold">Escolha outro contacto</span>
                            <select
                              className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3"
                              value={nextContactId}
                              onChange={(event) => setNextContactId(event.target.value)}
                              required
                              disabled={nextContactLoading}
                            >
                              <option value="" disabled>Selecione um contacto</option>
                              {(careProfile?.emergencyContacts ?? [])
                                .filter((contact) => contact.id !== request.recipientContactId)
                                .map((contact) => (
                                  <option key={contact.id} value={contact.id}>
                                    {contact.displayName} · {contact.phoneNumber}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <button
                            className="min-h-12 self-end rounded-xl bg-sky-800 px-5 py-3 font-bold text-white hover:bg-sky-900 disabled:opacity-60"
                            type="submit"
                            disabled={nextContactLoading || !nextContactId}
                          >
                            {nextContactLoading ? 'A enviar...' : 'Enviar pedido'}
                          </button>
                          {nextContactError ? (
                            <p className="font-semibold text-red-950 sm:col-span-2" role="alert">{nextContactError}</p>
                          ) : null}
                        </form>
                      ) : (careProfile?.emergencyContacts ?? [])
                        .some((contact) => contact.id !== request.recipientContactId) ? (
                        <button
                          className="min-h-12 rounded-xl border-2 border-sky-800 bg-white px-5 py-2 font-bold text-sky-900 hover:bg-sky-50"
                          type="button"
                          onClick={() => {
                            setNextContactRequestId(request.id)
                            setNextContactId('')
                            setNextContactError('')
                          }}
                        >
                          Pedir a outro contacto
                        </button>
                      ) : (
                        <p className="text-sm text-slate-700">
                          Não há outro contacto disponível. Adicione um contacto ao perfil para voltar a pedir apoio.
                        </p>
                      )}
                    </div>
                  ) : null}
                  {CANCELLABLE_SUPPORT_REQUEST_STATUSES.includes(request.status) ? (
                    <div className="mt-3">
                      <button
                        className="min-h-12 rounded-xl border-2 border-red-800 bg-white px-5 py-2 font-bold text-red-900 hover:bg-red-50 disabled:opacity-60"
                        disabled={cancellingSupportRequestId !== null}
                        onClick={() => void handleCancelSupportRequest(request)}
                        type="button"
                      >
                        {cancellingSupportRequestId === request.id ? 'A cancelar...' : 'Cancelar pedido'}
                      </button>
                    </div>
                  ) : null}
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
          description="Verifique organizações, atualize contactos públicos, associe prestadores e consulte o histórico de alterações."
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
        <ServiceAuditHistory />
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

      <div id="view-volunteer" hidden={activeView !== 'volunteer'}>
      {authUser?.role === 'VOLUNTEER' ? (
        <>
          <ToolHeading
            name="network"
            title="Perfil de voluntário"
            description="Defina o seu distrito, os tipos de apoio que pode prestar e se quer receber notificações."
          />
          <VolunteerArea />
        </>
      ) : (
        <AccessPrompt name="network" title="Perfil de voluntário" />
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
        <SharedProfiles
          active={activeView === 'network'}
          openId={openSharedProfileId}
          onOpenChange={setOpenSharedProfileId}
        />
        {/* Hidden, not removed, while a shared profile is open, so unsaved text here is kept. */}
        <div hidden={openSharedProfileId !== null}>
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

          <form className={`mt-4 ${FORM_COLUMNS_CLASS}`} onSubmit={handleProfileSubmit}>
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
            <div className={`${SUBMIT_BAR_CLASS} border-emerald-200 bg-emerald-50 md:col-span-2`}>
              <button
                className="min-h-12 flex-1 rounded-xl bg-emerald-800 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                type="submit"
                disabled={profileLoading}
              >
                {profileLoading ? 'A guardar...' : careProfile ? 'Atualizar perfil' : 'Criar perfil'}
              </button>
            </div>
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
                <div className="mt-2 grid gap-2 md:grid-cols-2">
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
              <div className={`mt-4 ${SUBMIT_BAR_CLASS} border-emerald-200 bg-emerald-50`}>
                <button
                  className="min-h-12 rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900"
                  type="submit"
                >
                  {editingRecipientId ? 'Guardar alterações' : 'Adicionar pessoa'}
                </button>
                {editingRecipientId ? (
                  <button
                    className="min-h-12 rounded-xl border-2 border-slate-600 px-6 py-3 text-lg font-bold hover:bg-white"
                    type="button"
                    onClick={resetRecipientForm}
                  >
                    Cancelar
                  </button>
                ) : null}
              </div>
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
              <div className={`mt-4 ${FORM_COLUMNS_CLASS}`}>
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
                <label className="md:col-span-2">
                  <span className="block font-semibold">Relação (opcional)</span>
                  <input
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    value={contactRelationship}
                    onChange={(event) => setContactRelationship(event.target.value)}
                    placeholder="Ex.: Filha, vizinho"
                    maxLength={60}
                  />
                </label>
                <label className="md:col-span-2">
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
                <p id="contact-email-hint" className="text-sm text-slate-700 md:col-span-2">
                  Use o email da conta desta pessoa no CareBnB para que ela possa aceitar ou recusar os seus pedidos.
                </p>
              </div>
              <div className={`mt-4 ${SUBMIT_BAR_CLASS} border-emerald-200 bg-emerald-50`}>
                <button
                  className="min-h-12 rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900"
                  type="submit"
                >
                  {editingContactId ? 'Guardar alterações' : 'Adicionar contacto'}
                </button>
                {editingContactId ? (
                  <button
                    className="min-h-12 rounded-xl border-2 border-slate-600 px-6 py-3 text-lg font-bold hover:bg-white"
                    type="button"
                    onClick={resetContactForm}
                  >
                    Cancelar
                  </button>
                ) : null}
              </div>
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
              <div className={`mt-4 ${FORM_COLUMNS_CLASS}`}>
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
                <fieldset className="grid gap-2">
                  <legend className="font-semibold">A quem pedir apoio?</legend>
                  <p className="text-sm text-slate-700">Pode selecionar várias pessoas; cada uma recebe o pedido individualmente.</p>
                  {(careProfile.emergencyContacts ?? []).map((contact) => (
                    <label
                      key={contact.id}
                      className="flex min-h-12 items-center gap-3 rounded-xl border-2 border-slate-500 bg-white px-4 py-2"
                    >
                      <input
                        className="h-5 w-5 shrink-0"
                        type="checkbox"
                        checked={supportContactIds.includes(contact.id)}
                        onChange={(event) => setSupportContactIds((current) => event.target.checked
                          ? [...current, contact.id]
                          : current.filter((id) => id !== contact.id))}
                        disabled={supportRequestLoading}
                      />
                      <span>{contact.displayName} · {contact.phoneNumber}</span>
                    </label>
                  ))}
                </fieldset>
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
              <div className={`mt-4 ${SUBMIT_BAR_CLASS} border-emerald-200 bg-emerald-50`}>
                <button
                  className="min-h-12 rounded-xl bg-emerald-800 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
                  type="submit"
                  disabled={supportRequestLoading || !careProfile.emergencyContacts?.length || !supportContactIds.length}
                >
                  {supportRequestLoading
                    ? 'A enviar pedido...'
                    : supportContactIds.length > 1
                      ? 'Enviar pedido aos contactos escolhidos'
                      : 'Enviar pedido de apoio'}
                </button>
              </div>
              {supportRequestError ? (
                <p className="mt-3 font-semibold text-red-950" role="alert">{supportRequestError}</p>
              ) : null}
              {supportRequestResult || supportRequestBatchResult ? (
                <div className="mt-4 rounded-xl border-2 border-emerald-700 bg-white p-4" role="status">
                  {supportRequestBatchResult ? (
                    <>
                      <p className="font-bold">Pedidos enviados a {supportRequestBatchResult.length} contactos.</p>
                      <ul className="mt-2 space-y-2">
                        {supportRequestBatchResult.map((request) => {
                          const contactName = careProfile.emergencyContacts?.find(
                            (contact) => contact.id === request.recipientContactId
                          )?.displayName ?? 'Contacto'
                          return (
                            <li key={request.id}>
                              <span className="font-semibold">{contactName}:</span>{' '}
                              {SUPPORT_REQUEST_STATUS_LABELS[request.status] ?? request.status} ·{' '}
                              {NOTIFICATION_STATUS_LABELS[request.notification?.status]
                                ?? 'Estado da notificação desconhecido.'}
                            </li>
                          )
                        })}
                      </ul>
                    </>
                  ) : (
                    <>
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
                    </>
                  )}
                  <button
                    className="mt-3 min-h-12 rounded-xl border-2 border-emerald-800 px-5 py-2 font-bold text-emerald-950 hover:bg-emerald-50 disabled:opacity-60"
                    disabled={supportRequestLoading}
                    onClick={() => void handleSupportRequestRefresh()}
                    type="button"
                  >
                    {supportRequestBatchResult ? 'Atualizar estado dos pedidos' : 'Atualizar estado'}
                  </button>
                </div>
              ) : null}
            </form>
          ) : null}
          {careProfile ? (
            <VolunteerSupportRequestForm
              onCreated={(request) => setSupportRequests((current) => [request, ...current])}
            />
          ) : null}
        </section>
        {careProfile ? <FamilyAccess key={careProfile.id} caregiverId={careProfile.id} ownEmail={authUser.email} /> : null}
        </div>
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
      <div
        className="max-md:pb-[calc(4rem+env(safe-area-inset-bottom))]"
        hidden={activeView !== 'assistant'}
      >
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

        <form
          ref={assistantForm}
          className="mt-4 flex flex-col gap-3 sm:flex-row max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:mt-0 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-2 max-md:gap-y-0 max-md:border-t-2 max-md:border-slate-500 max-md:bg-white max-md:px-3 max-md:pt-2 max-md:pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
          data-testid="assistant-input-bar"
          onSubmit={handleAsk}
        >
          <div className="flex-1 max-md:contents">
            <label className="block font-semibold max-md:col-span-2" htmlFor="assistant-question">
              Qual é a sua necessidade?
            </label>
            <input
              id="assistant-question"
              className="mt-1 min-h-12 w-full min-w-0 rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ex.: farmácias perto da Boavista"
              type="text"
              enterKeyHint="search"
            />
          </div>
          <button
            className="min-h-12 self-end rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900 disabled:opacity-60 max-md:max-w-32 max-md:px-3 max-md:py-1 max-md:leading-tight"
            type="submit"
            disabled={assistantLoading}
          >
            {assistantLoading ? 'A procurar...' : 'Procurar ajuda'}
          </button>
        </form>

        <div
          ref={assistantResponse}
          className="break-words max-md:[&_a]:scroll-mb-40"
        >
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
              <p className="mt-3">
                O assistente usa apenas informação de prestadores verificados. Para ver avisos de outros cuidadores,
                procure o serviço em «Encontrar serviços».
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
        </div>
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
              {providerServices.map((service) => (
                <form
                  key={service.id}
                  className="grid grid-cols-1 gap-3 break-words rounded-xl border-2 border-amber-300 bg-white p-4"
                  onSubmit={(event) => void handleProviderStatusSave(event, service)}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="min-w-0 text-lg font-bold">{service.name}</h3>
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
                  <label className="grid grid-cols-1 gap-1">
                    Estado de funcionamento
                    <select name="status" defaultValue={service.currentStatus} className="min-h-12 rounded-lg border-2 border-slate-500 bg-white px-3">
                      <option value="OPEN">Aberto</option>
                      <option value="CLOSED">Fechado</option>
                      <option value="TEMPORARILY_CLOSED">Temporariamente fechado</option>
                      <option value="UNKNOWN">Estado desconhecido</option>
                    </select>
                  </label>
                  <RemovePublishedField field="STATUS" service={service} disabled={providerSavingId !== null} onRemove={handleProviderFieldRemoval} />
                  <label className="grid grid-cols-1 gap-1">
                    Horário
                    <input
                      name="operatingHours"
                      defaultValue={service.operatingHours ?? ''}
                      maxLength="120"
                      className="min-h-12 rounded-lg border-2 border-slate-500 px-3"
                    />
                  </label>
                  <RemovePublishedField field="OPERATING_HOURS" service={service} disabled={providerSavingId !== null} onRemove={handleProviderFieldRemoval} />
                  <label className="grid grid-cols-1 gap-1">
                    Telefone do serviço
                    <input
                      name="contactPhone"
                      type="tel"
                      defaultValue={service.contactPhone}
                      maxLength="39"
                      required
                      className="min-h-12 rounded-lg border-2 border-slate-500 px-3"
                    />
                  </label>
                  <fieldset className="min-w-0">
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
                  <RemovePublishedField field="ACCESSIBILITY_TAGS" service={service} disabled={providerSavingId !== null} onRemove={handleProviderFieldRemoval} />
                  <label className="grid grid-cols-1 gap-1">
                    Aviso oficial
                    <textarea
                      name="officialNotice"
                      defaultValue={service.officialNotice ?? ''}
                      maxLength="500"
                      rows="3"
                      className="rounded-lg border-2 border-slate-500 px-3 py-2"
                    />
                  </label>
                  <RemovePublishedField field="OFFICIAL_NOTICE" service={service} disabled={providerSavingId !== null} onRemove={handleProviderFieldRemoval} />
                  <div className="grid grid-cols-1 gap-1">
                    <label htmlFor={`valid-until-${service.id}`}>Informação válida até</label>
                    <input
                      id={`valid-until-${service.id}`}
                      name="validUntil"
                      type="datetime-local"
                      defaultValue={currentValidity(service)}
                      min={earliestValidity()}
                      max="9999-12-30T23:59"
                      required
                      aria-describedby={`valid-until-help-${service.id}`}
                      className="min-h-12 w-full min-w-0 rounded-lg border-2 border-slate-500 px-3"
                    />
                    <p id={`valid-until-help-${service.id}`} className="text-sm text-slate-700">
                      Depois desta data, os cuidadores são avisados de que a informação pode estar desatualizada.
                    </p>
                  </div>
                  {providerStatusMessage?.serviceId === service.id ? (
                    <p className="font-semibold text-emerald-950" role="status">{providerStatusMessage.text}</p>
                  ) : null}
                  {providerSaveError?.serviceId === service.id ? (
                    <p className="font-semibold text-red-950" role="alert">{providerSaveError.message}</p>
                  ) : null}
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

        <form className="mt-4 grid gap-4 rounded-2xl border-2 border-slate-300 bg-white p-5" onSubmit={handleSearch}>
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

          <div className="rounded-xl border-2 border-slate-300">
            <button
              className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left font-bold text-sky-900 hover:bg-sky-50"
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="service-search-filters"
              onClick={() => setFiltersOpen((open) => !open)}
            >
              Filtros de pesquisa
              <span aria-hidden="true">{filtersOpen ? '−' : '+'}</span>
            </button>
            <div id="service-search-filters" hidden={!filtersOpen}>
              <div className="grid gap-4 border-t-2 border-slate-300 p-4 sm:grid-cols-2">
                <label>
                  <span className="block font-semibold">Tipo de serviço</span>
                  <select
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-slate-500 bg-white px-4 py-3 text-lg"
                    value={type}
                    onChange={(event) => setType(event.target.value)}
                  >
                    {SERVICE_TYPES.map(([value, label]) => (
                      <option key={value || 'ALL'} value={value}>{label}</option>
                    ))}
                  </select>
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

                <fieldset className="sm:col-span-2">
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
              </div>
            </div>
          </div>

          <button
            className="min-h-12 rounded-xl bg-sky-800 px-6 py-3 text-lg font-bold text-white hover:bg-sky-900"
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
                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <StatusBadge service={serviceDetail} />
                  <SourceBadge verified={serviceDetail.verified} />
                </div>
              </div>

              <ExpiredWarning service={serviceDetail} />

              <ProviderInformation service={serviceDetail} heading="h3">
                <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold">Horário</dt>
                    <dd><OperatingHours service={serviceDetail} /></dd>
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
              </ProviderInformation>

              <CommunityReports service={serviceDetail} heading="h3" />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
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

              {authUser?.role === 'CAREGIVER' ? (
                <>
                  <div className="mt-4 rounded-xl border-2 border-sky-800 bg-sky-50 p-4">
                    <p className="font-bold">Quer ser avisado se este serviço fechar?</p>
                    <p className="mt-1 text-slate-800">
                      Acompanhe este serviço para receber um alerta no painel e no seu telemóvel se ele encerrar.
                    </p>
                    {reliedServices.some((item) => item.serviceId === serviceDetail.id) ? (
                      <button
                        className="mt-3 min-h-12 rounded-xl border-2 border-red-800 bg-white px-5 py-2 font-bold text-red-900 hover:bg-red-50 disabled:opacity-60"
                        disabled={followedServiceActionId === serviceDetail.id}
                        onClick={() => void handleUnrelyOnService(serviceDetail.id)}
                        type="button"
                      >
                        {followedServiceActionId === serviceDetail.id ? 'A remover...' : 'Deixar de acompanhar'}
                      </button>
                    ) : (
                      <button
                        className="mt-3 min-h-12 rounded-xl bg-sky-800 px-5 py-2 font-bold text-white hover:bg-sky-900 disabled:opacity-60"
                        disabled={followedServiceActionId === serviceDetail.id}
                        onClick={() => void handleRelyOnService(serviceDetail.id)}
                        type="button"
                      >
                        {followedServiceActionId === serviceDetail.id ? 'A guardar...' : 'Avisar-me se este serviço fechar'}
                      </button>
                    )}
                    {followedServiceMessage ? (
                      <p className="mt-3 font-semibold text-emerald-950" role="status">{followedServiceMessage}</p>
                    ) : null}
                    {followedServiceError ? (
                      <p className="mt-3 font-semibold text-red-950" role="alert">{followedServiceError}</p>
                    ) : null}
                  </div>
                  <CommunityReportForm key={serviceDetail.id} service={serviceDetail} onReported={showUpdatedService} />
                </>
              ) : null}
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

        {!loading && searchedFilters.type ? (
          <ActiveFilter
            label="Tipo de serviço"
            value={TYPE_LABELS[searchedFilters.type] ?? searchedFilters.type}
            clearLabel="Mostrar todos os tipos de serviço"
            onClear={() => refineSearch({ nextType: '' })}
          />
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
                  <div className="flex flex-col items-start gap-2 sm:items-end">
                    <StatusBadge service={service} />
                    <SourceBadge verified={service.verified} />
                  </div>
                </div>

                <ExpiredWarning service={service} />

                <ProviderInformation service={service} heading="h4">
                  <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                    <div>
                      <dt className="font-semibold">Horário</dt>
                      <dd><OperatingHours service={service} /></dd>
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
                </ProviderInformation>

                <CommunityReports service={service} heading="h4" />

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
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
