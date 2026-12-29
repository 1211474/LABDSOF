package pt.isep.careplatform;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.ResultActions;
import pt.isep.careplatform.entity.AccessibilityTag;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.repository.OrganisationRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;
import pt.isep.careplatform.repository.CareRecipientRepository;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.EmergencyContactRepository;
import pt.isep.careplatform.repository.NotificationDeliveryRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.UserRepository;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ServiceApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SupportServiceRepository supportServiceRepository;

    @Autowired
    private OrganisationRepository organisationRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CaregiverRepository caregiverRepository;

    @Autowired
    private CareRecipientRepository careRecipientRepository;

    @Autowired
    private EmergencyContactRepository emergencyContactRepository;

    @Autowired
    private NotificationOutboxRepository notificationOutboxRepository;

    @Autowired
    private SupportRequestRepository supportRequestRepository;

    @Autowired
    private NotificationDeliveryRepository notificationDeliveryRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private UUID unverifiedOrganisationId;

    @BeforeEach
    void setUp() {
        notificationOutboxRepository.deleteAll();
        supportRequestRepository.deleteAll();
        notificationDeliveryRepository.deleteAll();
        emergencyContactRepository.deleteAll();
        careRecipientRepository.deleteAll();
        caregiverRepository.deleteAll();
        userRepository.deleteAll();
        supportServiceRepository.deleteAll();
        organisationRepository.deleteAll();

        userRepository.save(new User("ana@example.com", passwordEncoder.encode("password"), UserRole.CAREGIVER));
        userRepository.save(new User("bruno@example.com", passwordEncoder.encode("password"), UserRole.CAREGIVER));
        userRepository.save(new User("admin@example.com", passwordEncoder.encode("password"), UserRole.PLATFORM_ADMIN));
        Organisation pharmacy = organisationRepository.save(new Organisation("Test Pharmacy", true));
        Organisation dayCentre = organisationRepository.save(new Organisation("Test Day Centre", true));
        Organisation pendingOrganisation = organisationRepository.save(new Organisation("Pending Organisation", false));
        userRepository.save(new User(
                "provider@example.com",
                passwordEncoder.encode("password"),
                UserRole.PROVIDER,
                pharmacy
        ));
        unverifiedOrganisationId = pendingOrganisation.getId();

        supportServiceRepository.save(new SupportService(
                pharmacy,
                "Test Pharmacy",
                ServiceType.PHARMACY,
                "Boavista",
                "09:00 - 18:00",
                ServiceStatus.OPEN,
                "+351220000000"
        ));
        supportServiceRepository.save(new SupportService(
                dayCentre,
                "Test Day Centre",
                ServiceType.DAY_CENTRE,
                "Campanhã",
                "09:00 - 17:00",
                ServiceStatus.TEMPORARILY_CLOSED,
                "+351220000001"
        ));
    }

    @Test
    void returnsAllServicesWithSourceAndFreshness() throws Exception {
        mockMvc.perform(get("/api/v1/services"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].verified").value(true))
                .andExpect(jsonPath("$[0].source").value("Test Day Centre"))
                .andExpect(jsonPath("$[0].lastUpdated").isNotEmpty())
                .andExpect(jsonPath("$[0].contactPhone").isNotEmpty());
    }

    @Test
    void returnsServiceDetailsWithSourceAndLastUpdate() throws Exception {
        String serviceId = supportServiceRepository.findAll().stream()
                .filter(service -> service.getName().equals("Test Pharmacy"))
                .findFirst()
                .orElseThrow()
                .getId()
                .toString();

        mockMvc.perform(get("/api/v1/services/" + serviceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(serviceId))
                .andExpect(jsonPath("$.name").value("Test Pharmacy"))
                .andExpect(jsonPath("$.source").value("Test Pharmacy"))
                .andExpect(jsonPath("$.verified").value(true))
                .andExpect(jsonPath("$.contactPhone").value("+351220000000"))
                .andExpect(jsonPath("$.lastUpdated").isNotEmpty());
    }

    @Test
    void returnsNotFoundForUnknownServiceId() throws Exception {
        mockMvc.perform(get("/api/v1/services/00000000-0000-0000-0000-000000000000"))
                .andExpect(status().isNotFound());
    }

    @Test
    void filtersServicesByTypeAndLocation() throws Exception {
        mockMvc.perform(get("/api/v1/services")
                        .param("type", "PHARMACY")
                        .param("coarseLocation", "Boavista"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Test Pharmacy"))
                .andExpect(jsonPath("$[0].currentStatus").value("OPEN"));
    }

    @Test
    void returnsOnlyServicesMatchingEverySelectedAccessibilityTag() throws Exception {
        declareTags("Test Pharmacy", AccessibilityTag.WHEELCHAIR_ACCESSIBLE);
        declareTags("Test Day Centre",
                AccessibilityTag.WHEELCHAIR_ACCESSIBLE, AccessibilityTag.COGNITIVE_ASSISTANCE);

        mockMvc.perform(get("/api/v1/services").param("accessibilityTags", "wheelchair_accessible"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
        mockMvc.perform(get("/api/v1/services")
                        .param("accessibilityTags", "wheelchair_accessible", "cognitive_assistance"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Test Day Centre"))
                .andExpect(jsonPath("$[0].accessibilityTags[0]").value("cognitive_assistance"))
                .andExpect(jsonPath("$[0].accessibilityTags[1]").value("wheelchair_accessible"));
        mockMvc.perform(get("/api/v1/services")
                        .param("type", "PHARMACY")
                        .param("coarseLocation", "Boavista")
                        .param("accessibilityTags", "cognitive_assistance"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void servicesWithoutDeclaredTagsAppearOnlyWhenNoAccessibilityFilterIsApplied() throws Exception {
        mockMvc.perform(get("/api/v1/services").param("accessibilityTags", "wheelchair_accessible"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/v1/services").param("accessibilityTags", ""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].accessibilityTags").isEmpty());
    }

    @Test
    void filtersByExplicitStatusAndNeverGuessesUnknownOnes() throws Exception {
        Organisation organisation = organisationRepository.findById(unverifiedOrganisationId).orElseThrow();
        for (ServiceStatus serviceStatus : new ServiceStatus[]{ServiceStatus.CLOSED, ServiceStatus.UNKNOWN}) {
            supportServiceRepository.save(new SupportService(
                    organisation, "Test " + serviceStatus, ServiceType.PHARMACY, "Boavista",
                    "09:00 - 17:00", serviceStatus, "+351220000003"));
        }

        mockMvc.perform(get("/api/v1/services").param("status", "OPEN"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Test Pharmacy"));
        mockMvc.perform(get("/api/v1/services").param("status", "CLOSED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].currentStatus").value("CLOSED"))
                .andExpect(jsonPath("$[1].currentStatus").value("TEMPORARILY_CLOSED"));
        mockMvc.perform(get("/api/v1/services").param("status", "CLOSED").param("type", "PHARMACY"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Test CLOSED"));
        mockMvc.perform(get("/api/v1/services"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4));
    }

    @Test
    void flagsExpiredInformationUntilTheProviderUpdatesIt() throws Exception {
        String id = supportServiceRepository.findAll().stream()
                .filter(service -> service.getName().equals("Test Pharmacy"))
                .findFirst().orElseThrow().getId().toString();
        jdbcTemplate.update("update support_services set last_updated = ? where name = 'Test Pharmacy'",
                Timestamp.from(Instant.now().minus(31, ChronoUnit.DAYS)));

        mockMvc.perform(get("/api/v1/services"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Test Day Centre"))
                .andExpect(jsonPath("$[0].expired").value(false))
                .andExpect(jsonPath("$[1].name").value("Test Pharmacy"))
                .andExpect(jsonPath("$[1].expired").value(true))
                .andExpect(jsonPath("$[1].source").isNotEmpty())
                .andExpect(jsonPath("$[1].lastUpdated").isNotEmpty())
                .andExpect(jsonPath("$[1].contactPhone").isNotEmpty());
        mockMvc.perform(get("/api/v1/services/" + id))
                .andExpect(jsonPath("$.validUntil").isNotEmpty())
                .andExpect(jsonPath("$.expired").value(true));

        updateTags(tokenFor("provider@example.com"), id, "")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expired").value(false));
        mockMvc.perform(get("/api/v1/services/" + id))
                .andExpect(jsonPath("$.expired").value(false));
    }

    @Test
    void providerValidityPeriodIsSavedWithTheUpdateAndExpiresByItself() throws Exception {
        SupportService service = serviceNamed("Test Pharmacy");
        // Longer than the default period, so the default cannot explain the result.
        Instant validUntil = inDays(60);

        publish(service, "{\"status\":\"CLOSED\",\"validUntil\":\"" + validUntil + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStatus").value("CLOSED"))
                .andExpect(jsonPath("$.validUntil").value(validUntil.toString()))
                .andExpect(jsonPath("$.expired").value(false));
        mockMvc.perform(get("/api/v1/services/" + service.getId()))
                .andExpect(jsonPath("$.validUntil").value(validUntil.toString()));

        jdbcTemplate.update("update support_services set valid_until = ? where id = ?",
                Timestamp.from(Instant.now().minusSeconds(1)), service.getId());
        mockMvc.perform(get("/api/v1/services/" + service.getId()))
                .andExpect(jsonPath("$.currentStatus").value("CLOSED"))
                .andExpect(jsonPath("$.expired").value(true));
    }

    @Test
    void rejectsMissingPastAndInvalidValidityPeriodsWithoutSavingAnything() throws Exception {
        SupportService service = serviceNamed("Test Pharmacy");
        Map<String, String> rejected = Map.of(
                "", "Indique até quando esta informação é válida.",
                ",\"validUntil\":null", "Indique até quando esta informação é válida.",
                ",\"validUntil\":\"2020-01-01T00:00:00Z\"", "A data de validade tem de ser no futuro.",
                ",\"validUntil\":\"+1000000000-12-31T23:59:59Z\"", "A data de validade é demasiado distante.",
                ",\"validUntil\":\"amanhã\"", "A data de validade não é válida.");

        for (var entry : rejected.entrySet()) {
            publish(service, "{\"status\":\"CLOSED\",\"officialNotice\":\"Rejected\"" + entry.getKey() + "}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detail").value(entry.getValue()));
        }

        SupportService unchanged = serviceNamed("Test Pharmacy");
        assertEquals(ServiceStatus.OPEN, unchanged.getCurrentStatus());
        assertNull(unchanged.getOfficialNotice());
        assertNull(unchanged.getValidUntil());
        assertEquals(service.getLastUpdated(), unchanged.getLastUpdated());
    }

    @Test
    void otherUnreadableBodiesKeepTheDefaultErrorHandling() throws Exception {
        publish(serviceNamed("Test Pharmacy"), "{\"status\":\"INVALID\"}")
                .andExpect(status().isBadRequest())
                .andExpect(content().string(""));
    }

    @Test
    void rejectsAnotherOrganisationServiceWhateverTheValidityPeriod() throws Exception {
        SupportService other = serviceNamed("Test Day Centre");

        publish(other, "{\"status\":\"CLOSED\",\"validUntil\":\"" + inDays(7) + "\"}")
                .andExpect(status().isForbidden());
        publish(other, "{\"status\":\"CLOSED\",\"validUntil\":\"2020-01-01T00:00:00Z\"}")
                .andExpect(status().isForbidden());
        publish(other, "{\"status\":\"CLOSED\"}").andExpect(status().isForbidden());

        SupportService unchanged = serviceNamed("Test Day Centre");
        assertEquals(ServiceStatus.TEMPORARILY_CLOSED, unchanged.getCurrentStatus());
        assertNull(unchanged.getValidUntil());
    }

    @Test
    void rejectsStatusFiltersOtherThanOpenOrClosed() throws Exception {
        mockMvc.perform(get("/api/v1/services").param("status", "UNKNOWN"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsUnsupportedAccessibilityFilters() throws Exception {
        mockMvc.perform(get("/api/v1/services").param("accessibilityTags", "diabetes"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void providerDeclaresAccessibilityTagsForTheirService() throws Exception {
        String id = supportServiceRepository.findAll().stream()
                .filter(service -> service.getName().equals("Test Pharmacy"))
                .findFirst().orElseThrow().getId().toString();
        String token = tokenFor("provider@example.com");

        updateTags(token, id, ",\"accessibilityTags\":[\"hearing_assistance\"]")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessibilityTags[0]").value("hearing_assistance"));
        mockMvc.perform(get("/api/v1/services").param("accessibilityTags", "hearing_assistance"))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(id));

        // Omitting the field keeps the tags, an unknown tag is rejected, an empty list clears them.
        updateTags(token, id, "").andExpect(jsonPath("$.accessibilityTags[0]").value("hearing_assistance"));
        updateTags(token, id, ",\"accessibilityTags\":[\"diabetes\"]").andExpect(status().isBadRequest());
        updateTags(token, id, ",\"accessibilityTags\":[]").andExpect(jsonPath("$.accessibilityTags").isEmpty());
        mockMvc.perform(get("/api/v1/services").param("accessibilityTags", "hearing_assistance"))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void searchThenDetailFlowPreservesTrustAndContactData() throws Exception {
        String searchResponse = mockMvc.perform(get("/api/v1/services")
                        .param("type", "PHARMACY")
                        .param("coarseLocation", "Boavista"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].verified").value(true))
                .andExpect(jsonPath("$[0].source").isNotEmpty())
                .andExpect(jsonPath("$[0].lastUpdated").isNotEmpty())
                .andReturn()
                .getResponse()
                .getContentAsString();

        String serviceId = supportServiceRepository.findAll().stream()
                .filter(service -> service.getName().equals("Test Pharmacy"))
                .findFirst()
                .orElseThrow()
                .getId()
                .toString();
        assertTrue(searchResponse.contains(serviceId));

        mockMvc.perform(get("/api/v1/services/" + serviceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Test Pharmacy"))
                .andExpect(jsonPath("$.coarseLocation").value("Boavista"))
                .andExpect(jsonPath("$.verified").value(true))
                .andExpect(jsonPath("$.source").isNotEmpty())
                .andExpect(jsonPath("$.lastUpdated").isNotEmpty())
                .andExpect(jsonPath("$.contactPhone").value("+351220000000"));
    }

    @Test
    void logsInAndReturnsTheUserRoleAndJwt() throws Exception {
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"email":"ana@example.com","password":"password"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.role").value("CAREGIVER"))
                .andExpect(jsonPath("$.permissions").isArray())
                .andExpect(jsonPath("$.permissions").value(org.hamcrest.Matchers.hasItems(
                        "SEARCH_SERVICES", "ASK_NAVIGATOR", "MANAGE_SUPPORT_REQUESTS"
                )));
    }

    @Test
    void rejectsInvalidCredentials() throws Exception {
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"email":"ana@example.com","password":"wrong-password"}
                                """))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsUnauthenticatedCurrentUserRequests() throws Exception {
        mockMvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsUnsupportedUnauthenticatedServiceMutations() throws Exception {
        mockMvc.perform(post("/api/v1/services"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void platformAdminCanVerifyAndRevokeAnOrganisationIdempotently() throws Exception {
        String token = tokenFor("admin@example.com");
        String endpoint = "/api/v1/admin/organisations/" + unverifiedOrganisationId + "/verification";

        String firstVerification = mockMvc.perform(put(endpoint)
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"verified":true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(unverifiedOrganisationId.toString()))
                .andExpect(jsonPath("$.name").value("Pending Organisation"))
                .andExpect(jsonPath("$.verified").value(true))
                .andExpect(jsonPath("$.verifiedAt").isNotEmpty())
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"verifiedAt\":\"([^\"]+)\".*", "$1");

        mockMvc.perform(put(endpoint)
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"verified":true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verifiedAt").value(firstVerification));

        mockMvc.perform(put(endpoint)
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"verified":false}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(false))
                .andExpect(jsonPath("$.verifiedAt").doesNotExist());
    }

    @Test
    void onlyPlatformAdminsCanChangeOrganisationVerification() throws Exception {
        String endpoint = "/api/v1/admin/organisations/" + unverifiedOrganisationId + "/verification";
        String request = """
                {"verified":true}
                """;

        mockMvc.perform(get("/api/v1/admin/organisations"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/admin/organisations")
                        .header("Authorization", "Bearer " + tokenFor("provider@example.com")))
                .andExpect(status().isForbidden());

        mockMvc.perform(put(endpoint)
                        .contentType(APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(put(endpoint)
                        .header("Authorization", "Bearer " + caregiverToken())
                        .contentType(APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isForbidden());

        mockMvc.perform(put(endpoint)
                        .header("Authorization", "Bearer " + tokenFor("provider@example.com"))
                        .contentType(APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/v1/admin/organisations/00000000-0000-0000-0000-000000000000/verification")
                        .header("Authorization", "Bearer " + tokenFor("admin@example.com"))
                        .contentType(APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isNotFound());
    }

    @Test
    void platformAdminCanAssignProviderToOrganisation() throws Exception {
        String adminToken = tokenFor("admin@example.com");
        String providerId = userRepository.findByEmailIgnoreCase("provider@example.com")
                .orElseThrow()
                .getId()
                .toString();
        SupportService dayCentreService = supportServiceRepository.findAll().stream()
                .filter(item -> item.getName().equals("Test Day Centre"))
                .findFirst()
                .orElseThrow();
        String organisationId = dayCentreService.getOrganisation().getId().toString();

        mockMvc.perform(get("/api/v1/admin/providers")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].email").value("provider@example.com"));

        mockMvc.perform(put("/api/v1/admin/providers/" + providerId + "/organisation")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"organisationId":"%s"}
                                """.formatted(organisationId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.organisationId").value(organisationId))
                .andExpect(jsonPath("$.organisationName").value("Test Day Centre"))
                .andExpect(jsonPath("$.organisationVerified").value(true));

        mockMvc.perform(get("/api/v1/services/provider/me")
                        .header("Authorization", "Bearer " + tokenFor("provider@example.com")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Test Day Centre"));
    }

    @Test
    void onlyPlatformAdminsCanAssignProvidersToOrganisations() throws Exception {
        String providerId = userRepository.findByEmailIgnoreCase("provider@example.com")
                .orElseThrow()
                .getId()
                .toString();
        String caregiverId = userRepository.findByEmailIgnoreCase("ana@example.com")
                .orElseThrow()
                .getId()
                .toString();
        String request = """
                {"organisationId":"%s"}
                """.formatted(unverifiedOrganisationId);
        String endpoint = "/api/v1/admin/providers/" + providerId + "/organisation";

        mockMvc.perform(get("/api/v1/admin/providers"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/providers")
                        .header("Authorization", "Bearer " + tokenFor("provider@example.com")))
                .andExpect(status().isForbidden());
        mockMvc.perform(put(endpoint)
                        .header("Authorization", "Bearer " + caregiverToken())
                        .contentType(APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/v1/admin/providers/" + caregiverId + "/organisation")
                        .header("Authorization", "Bearer " + tokenFor("admin@example.com"))
                        .contentType(APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put(endpoint)
                        .header("Authorization", "Bearer " + tokenFor("admin@example.com"))
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"organisationId":"00000000-0000-0000-0000-000000000000"}
                                """))
                .andExpect(status().isNotFound());
    }

    @Test
    void organisationDetailsArePublicOnlyAfterPlatformAdminVerification() throws Exception {
        Organisation organisation = organisationRepository.findById(unverifiedOrganisationId).orElseThrow();
        organisation.updatePublicDetails(
                "contact@pending.example",
                "+351 220 000 002",
                "https://pending.example",
                "Boavista"
        );
        organisationRepository.save(organisation);
        SupportService service = supportServiceRepository.save(new SupportService(
                organisation,
                "Pending Service",
                ServiceType.PHARMACY,
                "Boavista",
                "09:00 - 17:00",
                ServiceStatus.OPEN,
                "+351220000002"
        ));
        String serviceId = service.getId().toString();
        String adminToken = tokenFor("admin@example.com");

        mockMvc.perform(get("/api/v1/services/" + serviceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(false))
                .andExpect(jsonPath("$.organisationEmail").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.organisationPhone").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.organisationWebsite").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.organisationCoarseLocation").value(org.hamcrest.Matchers.nullValue()));

        String adminOrganisations = mockMvc.perform(get("/api/v1/admin/organisations")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
        assertTrue(adminOrganisations.contains("contact@pending.example"));

        mockMvc.perform(put("/api/v1/admin/organisations/" + unverifiedOrganisationId + "/verification")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"verified":true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));

        mockMvc.perform(get("/api/v1/services/" + serviceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true))
                .andExpect(jsonPath("$.organisationEmail").value("contact@pending.example"))
                .andExpect(jsonPath("$.organisationPhone").value("+351 220 000 002"))
                .andExpect(jsonPath("$.organisationWebsite").value("https://pending.example"))
                .andExpect(jsonPath("$.organisationCoarseLocation").value("Boavista"));

        mockMvc.perform(put("/api/v1/admin/organisations/" + unverifiedOrganisationId + "/verification")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"verified":false}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(false));

        mockMvc.perform(get("/api/v1/services/" + serviceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(false))
                .andExpect(jsonPath("$.organisationEmail").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.organisationPhone").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.organisationWebsite").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.organisationCoarseLocation").value(org.hamcrest.Matchers.nullValue()));
    }

    @Test
    void platformAdminCanUpdatePublicOrganisationDetails() throws Exception {
        String serviceId = supportServiceRepository.findAll().stream()
                .filter(service -> service.getName().equals("Test Pharmacy"))
                .findFirst()
                .orElseThrow()
                .getId()
                .toString();
        String organisationId = supportServiceRepository.findAll().stream()
                .filter(service -> service.getName().equals("Test Pharmacy"))
                .findFirst()
                .orElseThrow()
                .getOrganisation()
                .getId()
                .toString();
        String adminToken = tokenFor("admin@example.com");

        mockMvc.perform(patch("/api/v1/admin/organisations/" + organisationId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "officialEmail": "contact@test-pharmacy.example",
                                  "officialPhone": "+351 220 000 000",
                                  "website": "https://test-pharmacy.example",
                                  "coarseLocation": "Boavista"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.officialEmail").value("contact@test-pharmacy.example"))
                .andExpect(jsonPath("$.officialPhone").value("+351 220 000 000"))
                .andExpect(jsonPath("$.website").value("https://test-pharmacy.example"))
                .andExpect(jsonPath("$.coarseLocation").value("Boavista"));

        mockMvc.perform(get("/api/v1/services/" + serviceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.organisationEmail").value("contact@test-pharmacy.example"))
                .andExpect(jsonPath("$.organisationPhone").value("+351 220 000 000"))
                .andExpect(jsonPath("$.organisationWebsite").value("https://test-pharmacy.example"))
                .andExpect(jsonPath("$.organisationCoarseLocation").value("Boavista"));

        mockMvc.perform(patch("/api/v1/admin/organisations/" + organisationId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"officialEmail":""}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.officialEmail").doesNotExist())
                .andExpect(jsonPath("$.website").value("https://test-pharmacy.example"));

        mockMvc.perform(get("/api/v1/services/" + serviceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.organisationPhone").value("+351 220 000 000"))
                .andExpect(jsonPath("$.organisationWebsite").value("https://test-pharmacy.example"))
                .andExpect(jsonPath("$.organisationCoarseLocation").value("Boavista"));
    }

    @Test
    void rejectsInvalidOrganisationContactDetails() throws Exception {
        String organisationId = supportServiceRepository.findAll().stream()
                .filter(service -> service.getName().equals("Test Pharmacy"))
                .findFirst()
                .orElseThrow()
                .getOrganisation()
                .getId()
                .toString();
        String adminToken = tokenFor("admin@example.com");

        mockMvc.perform(patch("/api/v1/admin/organisations/" + organisationId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"officialEmail":"not-an-email"}
                                """))
                .andExpect(status().isBadRequest());

        mockMvc.perform(patch("/api/v1/admin/organisations/" + organisationId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"website":"javascript:alert(1)"}
                                """))
                .andExpect(status().isBadRequest());

        mockMvc.perform(patch("/api/v1/admin/organisations/" + organisationId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"officialPhone":"javascript:alert(1)"}
                                """))
                .andExpect(status().isBadRequest());

        mockMvc.perform(patch("/api/v1/admin/organisations/" + organisationId)
                        .header("Authorization", "Bearer " + tokenFor("provider@example.com"))
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"officialEmail":"contact@test-pharmacy.example"}
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void requiresAnExplicitVerificationValue() throws Exception {
        mockMvc.perform(put("/api/v1/admin/organisations/" + unverifiedOrganisationId + "/verification")
                        .header("Authorization", "Bearer " + tokenFor("admin@example.com"))
                        .contentType(APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void verifiedProviderCanPublishAndUpdateOfficialServiceStatus() throws Exception {
        String token = tokenFor("provider@example.com");
        SupportService service = supportServiceRepository.findAll().stream()
                .filter(item -> item.getName().equals("Test Pharmacy"))
                .findFirst()
                .orElseThrow();

        mockMvc.perform(get("/api/v1/services/provider/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Test Pharmacy"));

        mockMvc.perform(patch("/api/v1/services/" + service.getId() + "/provider-status")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "status":"TEMPORARILY_CLOSED",
                                  "operatingHours":"10:00 - 16:00",
                                  "officialNotice":"Closed for renovation",
                                  "validUntil":"%s"
                                }
                                """.formatted(inDays(7))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStatus").value("TEMPORARILY_CLOSED"))
                .andExpect(jsonPath("$.operatingHours").value("10:00 - 16:00"))
                .andExpect(jsonPath("$.officialNotice").value("Closed for renovation"))
                .andExpect(jsonPath("$.verified").value(true));

        mockMvc.perform(get("/api/v1/services/" + service.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStatus").value("TEMPORARILY_CLOSED"))
                .andExpect(jsonPath("$.verified").value(true))
                .andExpect(jsonPath("$.officialNotice").value("Closed for renovation"));
    }

    @Test
    void providerCannotUpdateAnotherOrganisationService() throws Exception {
        String token = tokenFor("provider@example.com");
        SupportService otherService = supportServiceRepository.findAll().stream()
                .filter(item -> item.getName().equals("Test Day Centre"))
                .findFirst()
                .orElseThrow();

        mockMvc.perform(patch("/api/v1/services/" + otherService.getId() + "/provider-status")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"status":"CLOSED","operatingHours":"09:00 - 17:00","officialNotice":"Closed"}
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void providerStatusUpdateRequiresProviderAuthenticationAndVerifiedOrganisation() throws Exception {
        SupportService service = supportServiceRepository.findAll().stream()
                .filter(item -> item.getName().equals("Test Pharmacy"))
                .findFirst()
                .orElseThrow();

        mockMvc.perform(patch("/api/v1/services/" + service.getId() + "/provider-status")
                        .contentType(APPLICATION_JSON)
                        .content("{\"status\":\"CLOSED\"}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(patch("/api/v1/services/" + service.getId() + "/provider-status")
                        .header("Authorization", "Bearer " + caregiverToken())
                        .contentType(APPLICATION_JSON)
                        .content("{\"status\":\"CLOSED\"}"))
                .andExpect(status().isForbidden());

        Organisation pending = organisationRepository.findById(unverifiedOrganisationId).orElseThrow();
        SupportService pendingService = supportServiceRepository.save(new SupportService(
                pending,
                "Pending Service",
                ServiceType.OTHER,
                "Boavista",
                "09:00 - 17:00",
                ServiceStatus.UNKNOWN,
                "+351220000999"
        ));
        userRepository.save(new User(
                "pending-provider@example.com",
                passwordEncoder.encode("password"),
                UserRole.PROVIDER,
                pending
        ));

        mockMvc.perform(patch("/api/v1/services/" + pendingService.getId() + "/provider-status")
                        .header("Authorization", "Bearer " + tokenFor("pending-provider@example.com"))
                        .contentType(APPLICATION_JSON)
                        .content("{\"status\":\"OPEN\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void createsReadsUpdatesAndRemovesCareProfileAndRecipient() throws Exception {
        String token = caregiverToken();
        String caregiverId = mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Ana Lopes",
                                  "phoneNumber": "+351 912 345 678",
                                  "coarseLocation": "Boavista"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.displayName").value("Ana Lopes"))
                .andExpect(jsonPath("$.coarseLocation").value("Boavista"))
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        String recipientId = mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/recipients")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Rita",
                                  "coarseAccessibilityTags": ["wheelchair_accessible"]
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.displayName").value("Rita"))
                .andExpect(jsonPath("$.coarseAccessibilityTags[0]").value("wheelchair_accessible"))
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        mockMvc.perform(patch("/api/v1/caregivers/" + caregiverId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Ana Silva",
                                  "phoneNumber": "+351 912 000 111",
                                  "coarseLocation": "Campanhã"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Ana Silva"));

        mockMvc.perform(patch("/api/v1/caregivers/" + caregiverId + "/recipients/" + recipientId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Rita Silva",
                                  "coarseAccessibilityTags": ["visual_assistance"]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Rita Silva"));

        mockMvc.perform(get("/api/v1/caregivers/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recipients[0].displayName").value("Rita Silva"));

        mockMvc.perform(delete("/api/v1/caregivers/" + caregiverId + "/recipients/" + recipientId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
    }

    @Test
    void rejectsUnsupportedRecipientTags() throws Exception {
        String token = caregiverToken();
        String caregiverId = mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Ana Lopes",
                                  "phoneNumber": "+351 912 345 678",
                                  "coarseLocation": "Boavista"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/recipients")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Rita",
                                  "coarseAccessibilityTags": ["diagnosis"]
                                }
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createsReadsUpdatesAndRemovesEmergencyContact() throws Exception {
        String token = caregiverToken();
        String caregiverId = mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Ana Lopes",
                                  "phoneNumber": "+351 912 345 678",
                                  "coarseLocation": "Boavista"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        String contactId = mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/emergency-contacts")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Rita Lopes",
                                  "phoneNumber": "+351 913 000 111",
                                  "relationship": "Filha"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.displayName").value("Rita Lopes"))
                .andExpect(jsonPath("$.phoneNumber").value("+351 913 000 111"))
                .andExpect(jsonPath("$.relationship").value("Filha"))
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        mockMvc.perform(patch("/api/v1/caregivers/" + caregiverId + "/emergency-contacts/" + contactId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Rita Silva",
                                  "phoneNumber": "+351 913 000 222",
                                  "relationship": "Vizinha"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Rita Silva"))
                .andExpect(jsonPath("$.relationship").value("Vizinha"));

        mockMvc.perform(get("/api/v1/caregivers/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.emergencyContacts[0].displayName").value("Rita Silva"));

        mockMvc.perform(delete("/api/v1/caregivers/" + caregiverId + "/emergency-contacts/" + contactId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/caregivers/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.emergencyContacts.length()").value(0));
    }

    @Test
    void rejectsUnauthenticatedEmergencyContactMutations() throws Exception {
        String token = caregiverToken();
        String caregiverId = mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Ana Lopes",
                                  "phoneNumber": "+351 912 345 678",
                                  "coarseLocation": "Boavista"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/emergency-contacts")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Rita Lopes",
                                  "phoneNumber": "+351 913 000 111"
                                }
                                """))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void preventsOtherCaregiversFromAccessingOrMutatingEmergencyContacts() throws Exception {
        String anaToken = caregiverToken();
        String anaCaregiverId = mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + anaToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Ana Lopes",
                                  "phoneNumber": "+351 912 345 678",
                                  "coarseLocation": "Boavista"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        String contactId = mockMvc.perform(post("/api/v1/caregivers/" + anaCaregiverId + "/emergency-contacts")
                        .header("Authorization", "Bearer " + anaToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Rita Lopes",
                                  "phoneNumber": "+351 913 000 111"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        String brunoToken = tokenFor("bruno@example.com");
        mockMvc.perform(post("/api/v1/caregivers/" + anaCaregiverId + "/emergency-contacts")
                        .header("Authorization", "Bearer " + brunoToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Carlos",
                                  "phoneNumber": "+351 913 000 999"
                                }
                                """))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/caregivers/" + anaCaregiverId + "/emergency-contacts/" + contactId)
                        .header("Authorization", "Bearer " + brunoToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Carlos",
                                  "phoneNumber": "+351 913 000 999"
                                }
                                """))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/caregivers/" + anaCaregiverId + "/emergency-contacts/" + contactId)
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void filtersServicesByTypeOrLocationAlone() throws Exception {
        mockMvc.perform(get("/api/v1/services")
                        .param("type", "PHARMACY"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Test Pharmacy"));

        mockMvc.perform(get("/api/v1/services")
                        .param("coarseLocation", "Boavista"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Test Pharmacy"));
    }

    @Test
    void returnsCurrentUserForAuthenticatedRequest() throws Exception {
        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + caregiverToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("ana@example.com"))
                .andExpect(jsonPath("$.role").value("CAREGIVER"));
    }

    @Test
    void rejectsMalformedBearerToken() throws Exception {
        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer not-a-jwt"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsDuplicateCaregiverProfile() throws Exception {
        String token = caregiverToken();
        createCaregiverProfile(token, "Ana Lopes");

        mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Ana Lopes",
                                  "phoneNumber": "+351 912 345 678",
                                  "coarseLocation": "Boavista"
                                }
                                """))
                .andExpect(status().isConflict());
    }

    @Test
    void rejectsCaregiverProfileCreationForNonCaregiver() throws Exception {
        mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + tokenFor("provider@example.com"))
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Not A Caregiver",
                                  "phoneNumber": "+351 912 345 678",
                                  "coarseLocation": "Boavista"
                                }
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void providerWithoutOrganisationCannotListOrUpdateServices() throws Exception {
        User orphanProvider = userRepository.save(new User(
                "orphan-provider@example.com",
                passwordEncoder.encode("password"),
                UserRole.PROVIDER
        ));
        String orphanToken = tokenFor(orphanProvider.getEmail());
        SupportService service = supportServiceRepository.findAll().stream()
                .filter(item -> item.getName().equals("Test Pharmacy"))
                .findFirst()
                .orElseThrow();

        mockMvc.perform(get("/api/v1/services/provider/me")
                        .header("Authorization", "Bearer " + orphanToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/services/" + service.getId() + "/provider-status")
                        .header("Authorization", "Bearer " + orphanToken)
                        .contentType(APPLICATION_JSON)
                        .content("{\"status\":\"OPEN\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/services/provider/me")
                        .header("Authorization", "Bearer " + caregiverToken()))
                .andExpect(status().isForbidden());
    }

    @Test
    void providerStatusUpdateKeepsExistingFieldsWhenTheyAreNull() throws Exception {
        String token = tokenFor("provider@example.com");
        SupportService service = supportServiceRepository.findAll().stream()
                .filter(item -> item.getName().equals("Test Pharmacy"))
                .findFirst()
                .orElseThrow();

        mockMvc.perform(patch("/api/v1/services/" + service.getId() + "/provider-status")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("{\"status\":\"TEMPORARILY_CLOSED\",\"officialNotice\":\"Original notice\",\"validUntil\":\""
                                + inDays(7) + "\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/v1/services/" + service.getId() + "/provider-status")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("{\"status\":\"CLOSED\",\"validUntil\":\"" + inDays(7) + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStatus").value("CLOSED"))
                .andExpect(jsonPath("$.operatingHours").value("09:00 - 18:00"))
                .andExpect(jsonPath("$.officialNotice").value("Original notice"));
    }

    @Test
    void preventsCrossCaregiverRecipientAndContactAccessUsingOwnProfile() throws Exception {
        String anaToken = caregiverToken();
        String anaCaregiverId = createCaregiverProfile(anaToken, "Ana Lopes");
        String anaRecipientId = createRecipient(anaToken, anaCaregiverId, "Rita", "wheelchair_accessible");
        String anaContactId = createEmergencyContact(anaToken, anaCaregiverId, "Rita Lopes");

        String brunoToken = tokenFor("bruno@example.com");
        String brunoCaregiverId = createCaregiverProfile(brunoToken, "Bruno Lopes");

        mockMvc.perform(patch("/api/v1/caregivers/" + brunoCaregiverId + "/recipients/" + anaRecipientId)
                        .header("Authorization", "Bearer " + brunoToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName":"Rita","coarseAccessibilityTags":["visual_assistance"]}
                                """))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/caregivers/" + brunoCaregiverId + "/emergency-contacts/" + anaContactId)
                        .header("Authorization", "Bearer " + brunoToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName":"Carlos","phoneNumber":"+351 913 000 999"}
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void rejectsBlankAccessibilityTagAndAcceptsLegacyWheelchairAlias() throws Exception {
        String token = caregiverToken();
        String caregiverId = createCaregiverProfile(token, "Ana Lopes");

        mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/recipients")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName":"Rita","coarseAccessibilityTags":["   "] }
                                """))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/recipients")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName":"Rita","coarseAccessibilityTags":["requires_wheelchair_access"] }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.coarseAccessibilityTags[0]").value("wheelchair_accessible"));
    }

    private String createCaregiverProfile(String token, String displayName) throws Exception {
        return mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "%s",
                                  "phoneNumber": "+351 912 345 678",
                                  "coarseLocation": "Boavista"
                                }
                                """.formatted(displayName)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");
    }

    private String createRecipient(String token, String caregiverId, String displayName, String tag) throws Exception {
        return mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/recipients")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName":"%s","coarseAccessibilityTags":["%s"]}
                                """.formatted(displayName, tag)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");
    }

    private String createEmergencyContact(String token, String caregiverId, String displayName) throws Exception {
        return mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/emergency-contacts")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName":"%s","phoneNumber":"+351 913 000 111"}
                                """.formatted(displayName)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");
    }

    private void declareTags(String serviceName, AccessibilityTag... tags) {
        SupportService service = supportServiceRepository.findAll().stream()
                .filter(item -> item.getName().equals(serviceName))
                .findFirst().orElseThrow();
        ReflectionTestUtils.setField(service, "accessibilityTags", new HashSet<>(Set.of(tags)));
        supportServiceRepository.save(service);
    }

    private ResultActions updateTags(String token, String serviceId, String extraJson) throws Exception {
        return mockMvc.perform(patch("/api/v1/services/" + serviceId + "/provider-status")
                .header("Authorization", "Bearer " + token)
                .contentType(APPLICATION_JSON)
                .content("{\"status\":\"OPEN\",\"validUntil\":\"" + inDays(7) + "\"" + extraJson + "}"));
    }

    private ResultActions publish(SupportService service, String json) throws Exception {
        return mockMvc.perform(patch("/api/v1/services/" + service.getId() + "/provider-status")
                .header("Authorization", "Bearer " + tokenFor("provider@example.com"))
                .contentType(APPLICATION_JSON)
                .content(json));
    }

    private SupportService serviceNamed(String name) {
        return supportServiceRepository.findAll().stream()
                .filter(service -> service.getName().equals(name))
                .findFirst().orElseThrow();
    }

    private static Instant inDays(int days) {
        return Instant.now().plus(days, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
    }

    private String caregiverToken() throws Exception {
        return tokenFor("ana@example.com");
    }

    private String tokenFor(String email) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"token\":\"([^\"]+)\".*", "$1");
    }
}
