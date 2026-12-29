package pt.isep.careplatform;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.IllegalTransactionStateException;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.OrganisationRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;
import pt.isep.careplatform.repository.UserRepository;
import pt.isep.careplatform.service.ServiceAuditRecorder;

import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:audit;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ServiceAuditApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private SupportServiceRepository supportServiceRepository;
    @Autowired
    private OrganisationRepository organisationRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private ServiceAuditRecorder auditRecorder;

    private SupportService service;
    private SupportService otherService;
    private User provider;

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("DELETE FROM service_audit_entries");
        userRepository.deleteAll();
        supportServiceRepository.deleteAll();
        organisationRepository.deleteAll();

        Organisation pharmacy = organisationRepository.save(new Organisation("Test Pharmacy", true));
        Organisation dayCentre = organisationRepository.save(new Organisation("Test Day Centre", true));
        user("ana@example.com", UserRole.CAREGIVER, null);
        user("admin@example.com", UserRole.PLATFORM_ADMIN, null);
        provider = user("provider@example.com", UserRole.PROVIDER, pharmacy);
        service = supportServiceRepository.save(new SupportService(pharmacy, "Test Pharmacy",
                ServiceType.PHARMACY, "Boavista", "09:00 - 18:00", ServiceStatus.OPEN, "+351220000000"));
        otherService = supportServiceRepository.save(new SupportService(dayCentre, "Test Day Centre",
                ServiceType.DAY_CENTRE, "Campanhã", "09:00 - 17:00", ServiceStatus.OPEN, "+351220000001"));
    }

    @Test
    void platformAdminSeesProviderChangesNewestFirst() throws Exception {
        update(service, "{\"validUntil\":\"2999-01-01T00:00:00Z\",\"status\":\"CLOSED\",\"officialNotice\":\"Private wording\"}").andExpect(status().isOk());
        update(service, "{\"validUntil\":\"2999-01-01T00:00:00Z\",\"status\":\"CLOSED\",\"officialNotice\":\"\"}").andExpect(status().isOk());

        history("admin@example.com", service.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[3].field").value("VALID_UNTIL"))
                .andExpect(jsonPath("$[3].newValue").value("2999-01-01T00:00:00Z"))
                .andExpect(jsonPath("$[0].action").value("REMOVE"))
                .andExpect(jsonPath("$[0].field").value("OFFICIAL_NOTICE"))
                .andExpect(jsonPath("$[1].action").value("UPDATE"))
                .andExpect(jsonPath("$[1].field").value("OFFICIAL_NOTICE"))
                .andExpect(jsonPath("$[2].field").value("STATUS"))
                .andExpect(jsonPath("$[2].oldValue").value("OPEN"))
                .andExpect(jsonPath("$[2].newValue").value("CLOSED"))
                .andExpect(jsonPath("$[2].actorId").value(provider.getId().toString()))
                .andExpect(jsonPath("$[2].actorRole").value("PROVIDER"))
                .andExpect(jsonPath("$[2].actorOrganisation").value("Test Pharmacy"))
                .andExpect(jsonPath("$[2].createdAt").isNotEmpty());
    }

    @Test
    void auditResponseExposesNoCredentialsEmailOrNoticeText() throws Exception {
        update(service, "{\"validUntil\":\"2999-01-01T00:00:00Z\",\"status\":\"CLOSED\",\"officialNotice\":\"Private wording\"}").andExpect(status().isOk());

        history("admin@example.com", service.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].length()").value(9))
                .andExpect(content().string(not(containsString("provider@example.com"))))
                .andExpect(content().string(not(containsString(provider.getPasswordHash()))))
                .andExpect(content().string(not(containsString("Private wording"))));
    }

    @Test
    void onlyPlatformAdminsCanReadTheHistory() throws Exception {
        String path = "/api/v1/admin/services/" + service.getId() + "/audit";

        mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
        history("ana@example.com", service.getId()).andExpect(status().isForbidden());
        history("provider@example.com", service.getId()).andExpect(status().isForbidden());
    }

    @Test
    void rejectedUpdatesLeaveNoAuditEntry() throws Exception {
        update(otherService, "{\"validUntil\":\"2999-01-01T00:00:00Z\",\"status\":\"CLOSED\"}").andExpect(status().isForbidden());
        update(service, "{\"operatingHours\":\"10:00\"}").andExpect(status().isBadRequest());
        update(service, "{\"validUntil\":\"2999-01-01T00:00:00Z\",\"status\":\"CLOSED\",\"accessibilityTags\":[\"diagnosis\"]}")
                .andExpect(status().isBadRequest());

        assertEquals(0, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM service_audit_entries", Integer.class));
        assertEquals(ServiceStatus.OPEN,
                supportServiceRepository.findById(service.getId()).orElseThrow().getCurrentStatus());
    }

    @Test
    void unchangedServiceHasAnEmptyHistoryAndUnknownServiceIsNotFound() throws Exception {
        history("admin@example.com", service.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        history("admin@example.com", UUID.randomUUID()).andExpect(status().isNotFound());
    }

    @Test
    void historyOutlivesTheService() throws Exception {
        update(service, "{\"validUntil\":\"2999-01-01T00:00:00Z\",\"status\":\"CLOSED\"}").andExpect(status().isOk());
        supportServiceRepository.deleteById(service.getId());

        history("admin@example.com", service.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void historyCannotBeWrittenThroughTheApi() throws Exception {
        String token = tokenFor("admin@example.com");
        for (HttpMethod method : List.of(HttpMethod.POST, HttpMethod.PUT, HttpMethod.PATCH, HttpMethod.DELETE)) {
            mockMvc.perform(request(method, "/api/v1/admin/services/" + service.getId() + "/audit")
                            .header("Authorization", "Bearer " + token)
                            .contentType(APPLICATION_JSON)
                            .content("{}"))
                    .andExpect(status().isMethodNotAllowed());
        }
    }

    @Test
    void entriesCannotBeRecordedOutsideTheTransactionOfTheChange() {
        var snapshot = ServiceAuditRecorder.Snapshot.of(
                new SupportService(provider.getOrganisation(), "X", ServiceType.OTHER, "Porto", "9h",
                        ServiceStatus.OPEN, "1"));

        assertThrows(IllegalTransactionStateException.class,
                () -> auditRecorder.record(provider, service.getId(), snapshot, snapshot));
    }

    private User user(String email, UserRole role, Organisation organisation) {
        return userRepository.save(new User(email, passwordEncoder.encode("password"), role, organisation));
    }

    private ResultActions update(SupportService target, String body) throws Exception {
        return mockMvc.perform(patch("/api/v1/services/" + target.getId() + "/provider-status")
                .header("Authorization", "Bearer " + tokenFor("provider@example.com"))
                .contentType(APPLICATION_JSON)
                .content(body));
    }

    private ResultActions history(String email, UUID serviceId) throws Exception {
        return mockMvc.perform(get("/api/v1/admin/services/" + serviceId + "/audit")
                .header("Authorization", "Bearer " + tokenFor(email)));
    }

    private String tokenFor(String email) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"password\":\"password\"}".formatted(email)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()
                .replaceAll(".*\"token\":\"([^\"]+)\".*", "$1");
    }
}
