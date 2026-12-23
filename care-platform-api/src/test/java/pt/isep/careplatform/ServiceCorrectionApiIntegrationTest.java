package pt.isep.careplatform;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import pt.isep.careplatform.entity.AccessibilityTag;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.OrganisationRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Correcting and removing published service information (US24). */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:correction;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ServiceCorrectionApiIntegrationTest {

    private static final String PROVIDER = "provider@example.com";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private SupportServiceRepository services;
    @Autowired
    private OrganisationRepository organisations;
    @Autowired
    private UserRepository users;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    private Organisation pharmacy;
    private UUID serviceId;
    private UUID otherServiceId;

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("DELETE FROM service_audit_entries");
        users.deleteAll();
        services.deleteAll();
        organisations.deleteAll();

        pharmacy = organisations.save(new Organisation("Test Pharmacy", true));
        Organisation dayCentre = organisations.save(new Organisation("Test Day Centre", true));
        user(PROVIDER, UserRole.PROVIDER, pharmacy);
        user("ana@example.com", UserRole.CAREGIVER, null);
        user("admin@example.com", UserRole.PLATFORM_ADMIN, null);
        serviceId = service(pharmacy);
        otherServiceId = service(dayCentre);
    }

    @Test
    void correctionsArePublicAndKeepSourceAndLastUpdate() throws Exception {
        patchAs(PROVIDER, serviceId, """
                {"status":"CLOSED","operatingHours":"10:00 - 16:00","contactPhone":"+351 220 000 009","validUntil":"%s"}
                """.formatted(Instant.now().plus(7, ChronoUnit.DAYS)))
                .andExpect(status().isOk());

        publicService(serviceId)
                .andExpect(jsonPath("$.currentStatus").value("CLOSED"))
                .andExpect(jsonPath("$.operatingHours").value("10:00 - 16:00"))
                .andExpect(jsonPath("$.contactPhone").value("+351 220 000 009"))
                .andExpect(jsonPath("$.source").value("Test Pharmacy"))
                .andExpect(jsonPath("$.lastUpdated").isNotEmpty());
        assertEquals(List.of("CONTACT_PHONE:UPDATE", "OPERATING_HOURS:UPDATE", "STATUS:UPDATE", "VALID_UNTIL:UPDATE"),
                audit());
    }

    @Test
    void aServiceCannotLoseItsTelephone() throws Exception {
        for (String phone : List.of("", "   ", "ligue-me")) {
            patchAs(PROVIDER, serviceId, """
                    {"status":"OPEN","contactPhone":"%s","validUntil":"2999-01-01T00:00:00Z"}
                    """.formatted(phone)).andExpect(status().isBadRequest());
        }
        removeAs(PROVIDER, serviceId, "CONTACT_PHONE").andExpect(status().isBadRequest());

        publicService(serviceId).andExpect(jsonPath("$.contactPhone").value("+351220000000"));
        assertEquals(List.of(), audit());
    }

    @Test
    void removedFieldsAreNoLongerPublicAndCannotBeFoundAsValid() throws Exception {
        removeAs(PROVIDER, serviceId, "STATUS", "OPERATING_HOURS", "OFFICIAL_NOTICE", "ACCESSIBILITY_TAGS")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStatus").value("UNKNOWN"));

        publicService(serviceId)
                .andExpect(jsonPath("$.currentStatus").value("UNKNOWN"))
                .andExpect(jsonPath("$.operatingHours").isEmpty())
                .andExpect(jsonPath("$.officialNotice").isEmpty())
                .andExpect(jsonPath("$.accessibilityTags").isEmpty())
                .andExpect(jsonPath("$.source").value("Test Pharmacy"))
                .andExpect(jsonPath("$.lastUpdated").isNotEmpty())
                .andExpect(jsonPath("$.contactPhone").value("+351220000000"));
        mockMvc.perform(get("/api/v1/services").param("status", "OPEN"))
                .andExpect(jsonPath("$[?(@.id == '" + serviceId + "')]").isEmpty());
        mockMvc.perform(get("/api/v1/services").param("accessibilityTags", "hearing_assistance"))
                .andExpect(jsonPath("$[?(@.id == '" + serviceId + "')]").isEmpty());
        assertEquals(List.of("ACCESSIBILITY_TAGS:REMOVE", "OFFICIAL_NOTICE:REMOVE", "OPERATING_HOURS:REMOVE",
                "STATUS:REMOVE"), audit());
    }

    @Test
    void removingOneFieldKeepsTheOthersAndDoesNotRenewThem() throws Exception {
        Instant lastUpdated = Instant.now().minus(40, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        jdbcTemplate.update("update support_services set last_updated = ? where id = ?",
                Timestamp.from(lastUpdated), serviceId);

        removeAs(PROVIDER, serviceId, "OFFICIAL_NOTICE").andExpect(status().isOk());

        publicService(serviceId)
                .andExpect(jsonPath("$.officialNotice").isEmpty())
                .andExpect(jsonPath("$.currentStatus").value("OPEN"))
                .andExpect(jsonPath("$.operatingHours").value("09:00 - 18:00"))
                .andExpect(jsonPath("$.validUntil").value(lastUpdated.plus(Duration.ofDays(30)).toString()))
                .andExpect(jsonPath("$.expired").value(true));
        assertEquals(List.of("OFFICIAL_NOTICE:REMOVE"), audit());
    }

    @Test
    void removingTheSameFieldAgainChangesNothing() throws Exception {
        removeAs(PROVIDER, serviceId, "OPERATING_HOURS").andExpect(status().isOk());
        Instant lastUpdated = services.findById(serviceId).orElseThrow().getLastUpdated();

        removeAs(PROVIDER, serviceId, "OPERATING_HOURS").andExpect(status().isOk());

        assertEquals(lastUpdated, services.findById(serviceId).orElseThrow().getLastUpdated());
        assertEquals(List.of("OPERATING_HOURS:REMOVE"), audit());
    }

    @Test
    void blankTextInACorrectionIsARemoval() throws Exception {
        patchAs(PROVIDER, serviceId,
                "{\"status\":\"OPEN\",\"operatingHours\":\" \",\"officialNotice\":\"\",\"validUntil\":\"2999-01-01T00:00:00Z\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.operatingHours").isEmpty())
                .andExpect(jsonPath("$.officialNotice").isEmpty());
        assertEquals(List.of("OFFICIAL_NOTICE:REMOVE", "OPERATING_HOURS:REMOVE", "VALID_UNTIL:UPDATE"), audit());
    }

    @Test
    void rejectsARemovalWithoutValidFields() throws Exception {
        removeAs(PROVIDER, serviceId).andExpect(status().isBadRequest());
        removeAs(PROVIDER, serviceId, "").andExpect(status().isBadRequest());
        removeAs(PROVIDER, serviceId, "NAME").andExpect(status().isBadRequest());
        removeAs(PROVIDER, UUID.randomUUID(), "STATUS").andExpect(status().isNotFound());
        assertUntouched(serviceId);
    }

    @Test
    void onlyAVerifiedProviderOfTheOrganisationCanCorrectOrRemove() throws Exception {
        String correction = "{\"status\":\"CLOSED\",\"contactPhone\":\"+351220000009\",\"validUntil\":\"2999-01-01T00:00:00Z\"}";
        patchAs(PROVIDER, otherServiceId, correction).andExpect(status().isForbidden());
        removeAs(PROVIDER, otherServiceId, "STATUS").andExpect(status().isForbidden());
        removeAs(PROVIDER, otherServiceId).andExpect(status().isForbidden());
        for (String email : List.of("ana@example.com", "admin@example.com")) {
            patchAs(email, serviceId, correction).andExpect(status().isForbidden());
            removeAs(email, serviceId, "STATUS").andExpect(status().isForbidden());
        }
        mockMvc.perform(delete("/api/v1/services/" + serviceId + "/provider-information").param("fields", "STATUS"))
                .andExpect(status().isUnauthorized());

        pharmacy.setVerified(false);
        organisations.save(pharmacy);
        patchAs(PROVIDER, serviceId, correction).andExpect(status().isForbidden());
        removeAs(PROVIDER, serviceId, "STATUS").andExpect(status().isForbidden());

        assertUntouched(serviceId);
        assertUntouched(otherServiceId);
    }

    private void assertUntouched(UUID id) {
        SupportService stored = services.findById(id).orElseThrow();
        assertEquals(ServiceStatus.OPEN, stored.getCurrentStatus());
        assertEquals("09:00 - 18:00", stored.getOperatingHours());
        assertEquals("+351220000000", stored.getContactPhone());
        assertEquals(List.of(), audit());
    }

    private List<String> audit() {
        return jdbcTemplate.queryForList(
                "SELECT CONCAT(field, ':', action) FROM service_audit_entries ORDER BY CAST(field AS VARCHAR)", String.class);
    }

    private UUID service(Organisation organisation) {
        SupportService service = new SupportService(organisation, organisation.getName(), ServiceType.PHARMACY,
                "Boavista", "09:00 - 18:00", ServiceStatus.OPEN, "+351220000000");
        service.updateStatus(ServiceStatus.OPEN, "09:00 - 18:00", "Aviso", null);
        service.updateAccessibilityTags(Set.of(AccessibilityTag.HEARING_ASSISTANCE));
        return services.save(service).getId();
    }

    private void user(String email, UserRole role, Organisation organisation) {
        users.save(new User(email, passwordEncoder.encode("password"), role, organisation));
    }

    private ResultActions publicService(UUID id) throws Exception {
        return mockMvc.perform(get("/api/v1/services/" + id)).andExpect(status().isOk());
    }

    private ResultActions patchAs(String email, UUID id, String body) throws Exception {
        return as(email, patch("/api/v1/services/" + id + "/provider-status")
                .contentType(APPLICATION_JSON).content(body));
    }

    private ResultActions removeAs(String email, UUID id, String... fields) throws Exception {
        MockHttpServletRequestBuilder request = delete("/api/v1/services/" + id + "/provider-information");
        return as(email, fields.length == 0 ? request : request.param("fields", fields));
    }

    private ResultActions as(String email, MockHttpServletRequestBuilder request) throws Exception {
        String token = mockMvc.perform(post("/api/v1/auth/login").contentType(APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"password\":\"password\"}".formatted(email)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()
                .replaceAll(".*\"token\":\"([^\"]+)\".*", "$1");
        return mockMvc.perform(request.header("Authorization", "Bearer " + token));
    }
}
