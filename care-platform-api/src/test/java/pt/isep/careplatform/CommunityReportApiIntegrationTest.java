package pt.isep.careplatform;

import org.junit.jupiter.api.AfterEach;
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
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.CommunityReportRepository;
import pt.isep.careplatform.repository.OrganisationRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CommunityReportApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private CommunityReportRepository reportRepository;

    @Autowired
    private SupportServiceRepository serviceRepository;

    @Autowired
    private OrganisationRepository organisationRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private Organisation organisation;
    private SupportService service;

    @BeforeEach
    void setUp() {
        organisation = organisationRepository.save(new Organisation("Reported Pharmacy", true));
        service = serviceRepository.save(new SupportService(
                organisation, "Reported Pharmacy", ServiceType.PHARMACY, "US28 zone",
                "09:00 - 18:00", ServiceStatus.OPEN, "+351220000000"));
        for (String name : new String[]{"one", "two"}) {
            saveUser(name, UserRole.CAREGIVER);
        }
    }

    @AfterEach
    void tearDown() {
        reportRepository.deleteAll();
        serviceRepository.delete(service);
        organisationRepository.delete(organisation);
        userRepository.findAll().stream()
                .filter(user -> user.getEmail().startsWith("us28-"))
                .forEach(userRepository::delete);
    }

    @Test
    void warnsEveryoneWithoutChangingTheOfficialInformationOrNamingAnyone() throws Exception {
        Instant lastUpdated = serviceRepository.findById(service.getId()).orElseThrow().getLastUpdated();

        report("one", "CLOSED").andExpect(status().isOk())
                .andExpect(jsonPath("$.communityReports[0].count").value(1));
        report("two", "CLOSED").andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/services").param("coarseLocation", "US28 zone").param("status", "OPEN"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].currentStatus").value("OPEN"))
                .andExpect(jsonPath("$[0].communityReports.length()").value(1))
                .andExpect(jsonPath("$[0].communityReports[0].category").value("CLOSED"))
                .andExpect(jsonPath("$[0].communityReports[0].count").value(2))
                .andExpect(jsonPath("$[0].communityReports[0].lastReportedAt").isNotEmpty())
                .andExpect(content().string(not(containsString("us28-"))))
                .andExpect(content().string(not(containsString("reporterId"))));
        assertEquals(lastUpdated, serviceRepository.findById(service.getId()).orElseThrow().getLastUpdated());
    }

    @Test
    void aNewReportReplacesThePreviousOneOfTheSamePerson() throws Exception {
        report("one", "CLOSED").andExpect(status().isOk());
        report("two", "CLOSED").andExpect(status().isOk());

        report("one", "NO_ANSWER").andExpect(status().isOk())
                .andExpect(jsonPath("$.communityReports.length()").value(2))
                .andExpect(jsonPath("$.communityReports[0].category").value("NO_ANSWER"))
                .andExpect(jsonPath("$.communityReports[0].count").value(1))
                .andExpect(jsonPath("$.communityReports[1].category").value("CLOSED"))
                .andExpect(jsonPath("$.communityReports[1].count").value(1));
        assertEquals(2, reportRepository.count());
    }

    @Test
    void reportsStopBeingShownAfterADayAndCanBeRenewed() throws Exception {
        report("one", "CLOSED").andExpect(status().isOk());
        jdbcTemplate.update("update community_reports set reported_at = ?",
                Timestamp.from(Instant.now().minus(25, ChronoUnit.HOURS)));

        mockMvc.perform(get("/api/v1/services/" + service.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.communityReports").isEmpty());
        report("one", "CLOSED").andExpect(status().isOk())
                .andExpect(jsonPath("$.communityReports[0].count").value(1));
    }

    @Test
    void onlyCaregiversCanReport() throws Exception {
        mockMvc.perform(post(url(service.getId())).contentType(APPLICATION_JSON).content("{\"category\":\"CLOSED\"}"))
                .andExpect(status().isUnauthorized());
        for (UserRole role : UserRole.values()) {
            if (role != UserRole.CAREGIVER) {
                saveUser(role.name().toLowerCase(), role);
                report(role.name().toLowerCase(), "CLOSED").andExpect(status().isForbidden());
            }
        }
        assertEquals(0, reportRepository.count());
    }

    @Test
    void rejectsUnknownServicesAndCategories() throws Exception {
        submit("one", UUID.randomUUID(), "{\"category\":\"CLOSED\"}").andExpect(status().isNotFound());
        for (String body : new String[]{"{}", "{\"category\":null}", "{\"category\":\"BURNED_DOWN\"}",
                "{\"category\":\"CLOSED\",\"comment\":\"free text\"}"}) {
            submit("one", service.getId(), body).andExpect(status().isBadRequest());
        }
        assertEquals(0, reportRepository.count());
    }

    private ResultActions report(String name, String category) throws Exception {
        return submit(name, service.getId(), "{\"category\":\"" + category + "\"}");
    }

    private ResultActions submit(String name, UUID serviceId, String body) throws Exception {
        return mockMvc.perform(post(url(serviceId))
                .header("Authorization", "Bearer " + tokenFor(name))
                .contentType(APPLICATION_JSON)
                .content(body));
    }

    private void saveUser(String name, UserRole role) {
        userRepository.save(new User("us28-" + name + "@example.com", passwordEncoder.encode("password"), role));
    }

    private String tokenFor(String name) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("{\"email\":\"us28-" + name + "@example.com\",\"password\":\"password\"}"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString()
                .replaceAll(".*\"token\":\"([^\"]+)\".*", "$1");
    }

    private static String url(UUID serviceId) {
        return "/api/v1/services/" + serviceId + "/community-reports";
    }
}
