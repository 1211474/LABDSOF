package pt.isep.careplatform;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportTaskCategory;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.entity.VolunteerProfile;
import pt.isep.careplatform.entity.VolunteerSupportType;
import pt.isep.careplatform.entity.VolunteerVettingStatus;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.UserRepository;
import pt.isep.careplatform.repository.VolunteerProfileRepository;

import java.time.Instant;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** US48: volunteers see the open requests available for them. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(SupportRequestApiIntegrationTest.MutableClockConfig.class)
class VolunteerInboxIntegrationTest {

    private static final Instant BASE_TIME = Instant.parse("2026-11-30T10:00:00Z");
    private static final Instant EARLY = Instant.parse("2026-12-01T09:00:00Z");
    private static final Instant SOON = Instant.parse("2026-12-01T12:00:00Z");
    private static final Instant LATER = Instant.parse("2026-12-02T10:00:00Z");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CaregiverRepository caregiverRepository;

    @Autowired
    private SupportRequestRepository supportRequestRepository;

    @Autowired
    private VolunteerProfileRepository volunteerProfileRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private SupportRequestApiIntegrationTest.MutableClock clock;

    private Caregiver ana;
    private Caregiver bruno;

    @BeforeEach
    void setUp() {
        supportRequestRepository.deleteAll();
        volunteerProfileRepository.deleteAll();
        caregiverRepository.deleteAll();
        userRepository.deleteAll();
        clock.setInstant(BASE_TIME);

        ana = caregiver("ana@example.com", "Ana Silva");
        bruno = caregiver("bruno@example.com", "Bruno Silva");

        user("ines@example.com", UserRole.VOLUNTEER);
        user("pending@example.com", UserRole.VOLUNTEER);
        user("approved-off@example.com", UserRole.VOLUNTEER);
        user("rejected@example.com", UserRole.VOLUNTEER);
        user("no-profile@example.com", UserRole.VOLUNTEER);
        user("rui@example.com", UserRole.SUPPORT_MEMBER);
        user("paula@example.com", UserRole.PROVIDER);
        user("admin@example.com", UserRole.PLATFORM_ADMIN);
    }

    @AfterEach
    void deleteAll() {
        supportRequestRepository.deleteAll();
        volunteerProfileRepository.deleteAll();
        caregiverRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void showsMatchingRequestsWithoutCaregiverIdentityOrAddress() throws Exception {
        volunteer("ines@example.com", District.PORTO, Set.of(
                VolunteerSupportType.SHOPPING, VolunteerSupportType.TRANSPORT),
                true, VolunteerVettingStatus.APPROVED);

        String later = saveRequest(ana, District.PORTO, SupportTaskCategory.SHOPPING, LATER, "Saco pesado").getId().toString();
        String soon = saveRequest(bruno, District.PORTO, SupportTaskCategory.TRANSPORT, SOON, null).getId().toString();
        saveRequest(ana, District.LISBOA, SupportTaskCategory.SHOPPING, EARLY, "Outro distrito");
        saveRequest(ana, District.PORTO, SupportTaskCategory.COMPANIONSHIP, EARLY, "Outro tipo");
        saveRequest(ana, District.PORTO, SupportTaskCategory.SHOPPING, Instant.parse("2026-11-30T10:00:00Z"), "Passado");
        supportRequestRepository.save(new SupportRequest(
                ana, null, SupportTaskCategory.SHOPPING, "Porto", SOON, BASE_TIME));

        String body = mockMvc.perform(get("/api/v1/volunteers/me/inbox")
                        .header("Authorization", "Bearer " + tokenFor("ines@example.com")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.newRequests").value(2))
                .andExpect(jsonPath("$.requests.length()").value(2))
                .andExpect(jsonPath("$.requests[0].id").value(soon))
                .andExpect(jsonPath("$.requests[0].supportType").value("TRANSPORT"))
                .andExpect(jsonPath("$.requests[0].district").value("PORTO"))
                .andExpect(jsonPath("$.requests[0].districtLabel").value("Porto"))
                .andExpect(jsonPath("$.requests[0].neededAt").value(SOON.toString()))
                .andExpect(jsonPath("$.requests[1].id").value(later))
                .andExpect(jsonPath("$.requests[1].supportType").value("SHOPPING"))
                .andExpect(jsonPath("$.requests[1].neededAt").value(LATER.toString()))
                .andReturn().getResponse().getContentAsString();

        // Only the coarse fields needed to decide are exposed.
        JsonNode item = objectMapper.readTree(body).get("requests").get(0);
        assertThat(fieldNames(item)).containsExactlyInAnyOrder(
                "id", "supportType", "district", "districtLabel", "neededAt", "createdAt");
        JsonNode items = objectMapper.readTree(body).get("requests");
        for (JsonNode request : items) {
            assertThat(fieldNames(request)).doesNotContain(
                    "caregiver", "caregiverName", "caregiverEmail", "address", "coarseLocation",
                    "recipientContactId", "note", "phoneNumber");
        }
        assertThat(body)
                .doesNotContain("Ana Silva")
                .doesNotContain("Bruno Silva")
                .doesNotContain("Boavista")
                .doesNotContain("Saco pesado")
                .doesNotContain("ana@example.com")
                .doesNotContain("bruno@example.com");
    }

    @Test
    void requiresApprovedVettingAndNotificationsOn() throws Exception {
        saveRequest(ana, District.PORTO, SupportTaskCategory.SHOPPING, SOON, null);

        volunteer("pending@example.com", District.PORTO, Set.of(VolunteerSupportType.SHOPPING),
                true, VolunteerVettingStatus.PENDING);
        volunteer("approved-off@example.com", District.PORTO, Set.of(VolunteerSupportType.SHOPPING),
                false, VolunteerVettingStatus.APPROVED);
        volunteer("rejected@example.com", District.PORTO, Set.of(VolunteerSupportType.SHOPPING),
                true, VolunteerVettingStatus.REJECTED);

        for (String email : List.of("pending@example.com", "approved-off@example.com",
                "rejected@example.com", "no-profile@example.com")) {
            mockMvc.perform(get("/api/v1/volunteers/me/inbox")
                            .header("Authorization", "Bearer " + tokenFor(email)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.newRequests").value(0))
                    .andExpect(jsonPath("$.requests.length()").value(0));
        }

        VolunteerProfile profile = volunteer("ines@example.com", District.PORTO,
                Set.of(VolunteerSupportType.SHOPPING), true, VolunteerVettingStatus.APPROVED);
        mockMvc.perform(get("/api/v1/volunteers/me/inbox")
                        .header("Authorization", "Bearer " + tokenFor("ines@example.com")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.newRequests").value(1));

        mockMvc.perform(patch("/api/v1/volunteers/" + profile.getId())
                        .header("Authorization", "Bearer " + tokenFor("ines@example.com"))
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"district":"PORTO","supportTypes":["SHOPPING"],"notificationsEnabled":false}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligibleForRequests").value(false));
        mockMvc.perform(get("/api/v1/volunteers/me/inbox")
                        .header("Authorization", "Bearer " + tokenFor("ines@example.com")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.newRequests").value(0))
                .andExpect(jsonPath("$.requests.length()").value(0));
    }

    @Test
    void requestDisappearsOnceAcceptedCancelledExpiredOrPastDue() throws Exception {
        String token = tokenFor("ines@example.com");
        volunteer("ines@example.com", District.PORTO, Set.of(VolunteerSupportType.SHOPPING),
                true, VolunteerVettingStatus.APPROVED);

        SupportRequest accepted = saveRequest(ana, District.PORTO, SupportTaskCategory.SHOPPING, SOON, null);
        mockMvc.perform(get("/api/v1/volunteers/me/inbox").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.newRequests").value(1));
        accepted.markAccepted();
        supportRequestRepository.save(accepted);
        mockMvc.perform(get("/api/v1/volunteers/me/inbox").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.newRequests").value(0))
                .andExpect(jsonPath("$.requests.length()").value(0));

        SupportRequest cancelled = saveRequest(ana, District.PORTO, SupportTaskCategory.SHOPPING, SOON, null);
        mockMvc.perform(patch("/api/v1/support-requests/" + cancelled.getId() + "/cancel")
                        .header("Authorization", "Bearer " + tokenFor("ana@example.com")))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/volunteers/me/inbox").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.newRequests").value(0));

        SupportRequest expired = saveRequest(ana, District.PORTO, SupportTaskCategory.SHOPPING, SOON, null);
        expired.expire();
        supportRequestRepository.save(expired);
        mockMvc.perform(get("/api/v1/volunteers/me/inbox").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.newRequests").value(0));

        saveRequest(ana, District.PORTO, SupportTaskCategory.SHOPPING, SOON, null);
        mockMvc.perform(get("/api/v1/volunteers/me/inbox").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.newRequests").value(1));
        clock.setInstant(SOON);
        mockMvc.perform(get("/api/v1/volunteers/me/inbox").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.newRequests").value(0))
                .andExpect(jsonPath("$.requests.length()").value(0));
    }

    @Test
    void onlyAuthenticatedVolunteersCanReadTheInbox() throws Exception {
        mockMvc.perform(get("/api/v1/volunteers/me/inbox"))
                .andExpect(status().isUnauthorized());
        for (String email : List.of("ana@example.com", "rui@example.com", "paula@example.com",
                "admin@example.com")) {
            mockMvc.perform(get("/api/v1/volunteers/me/inbox")
                            .header("Authorization", "Bearer " + tokenFor(email)))
                    .andExpect(status().isForbidden());
        }
    }

    private Set<String> fieldNames(JsonNode node) {
        Set<String> names = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(names::add);
        return names;
    }

    private Caregiver caregiver(String email, String name) {
        return caregiverRepository.save(
                new Caregiver(user(email, UserRole.CAREGIVER), name, "+351910000001", "Boavista"));
    }

    private User user(String email, UserRole role) {
        return userRepository.save(new User(email, passwordEncoder.encode("password"), role));
    }

    private VolunteerProfile volunteer(
            String email,
            District district,
            Set<VolunteerSupportType> supportTypes,
            boolean notificationsEnabled,
            VolunteerVettingStatus status
    ) {
        User user = userRepository.findByEmailIgnoreCase(email).orElseThrow();
        VolunteerProfile profile = new VolunteerProfile(
                user, district, supportTypes, notificationsEnabled, BASE_TIME);
        profile.setVettingStatus(status, BASE_TIME);
        return volunteerProfileRepository.save(profile);
    }

    private SupportRequest saveRequest(
            Caregiver caregiver,
            District district,
            SupportTaskCategory category,
            Instant neededAt,
            String note
    ) {
        return supportRequestRepository.save(SupportRequest.forVolunteers(
                caregiver, category, district, neededAt, note, BASE_TIME));
    }

    private String tokenFor(String email) throws Exception {
        String body = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("token").asText();
    }
}
