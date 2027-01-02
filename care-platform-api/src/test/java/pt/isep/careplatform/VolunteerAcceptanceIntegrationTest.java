package pt.isep.careplatform;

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
import org.springframework.test.web.servlet.ResultActions;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.SupportTaskCategory;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.entity.VolunteerProfile;
import pt.isep.careplatform.entity.VolunteerSupportType;
import pt.isep.careplatform.entity.VolunteerVettingStatus;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.UserRepository;
import pt.isep.careplatform.repository.VolunteerProfileRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** US49: a volunteer accepts a request, and only then do both sides see each other's contact. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:volunteer-acceptance;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(SupportRequestApiIntegrationTest.MutableClockConfig.class)
class VolunteerAcceptanceIntegrationTest {

    private static final Instant BASE_TIME = Instant.parse("2026-11-30T10:00:00Z");
    private static final Instant SOON = Instant.parse("2026-12-01T12:00:00Z");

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
    private NotificationOutboxRepository outboxRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private SupportRequestApiIntegrationTest.MutableClock clock;

    private Caregiver ana;

    @BeforeEach
    void setUp() {
        deleteAll();
        clock.setInstant(BASE_TIME);
        ana = caregiverRepository.save(new Caregiver(
                user("ana@example.com", UserRole.CAREGIVER), "Ana Silva", "+351910000001", "Boavista"));
        volunteer("ines@example.com", "Inês Costa", "+351920000001");
        volunteer("tiago@example.com", "Tiago Reis", "+351920000002");
    }

    @AfterEach
    void deleteAll() {
        outboxRepository.deleteAll();
        supportRequestRepository.deleteAll();
        volunteerProfileRepository.deleteAll();
        caregiverRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void acceptingSharesContactsBetweenTheTwoAndRemovesTheRequestFromOtherInboxes() throws Exception {
        UUID id = openRequest();
        mockMvc.perform(get("/api/v1/support-requests/" + id).header("Authorization", bearer("ana@example.com")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.volunteer").doesNotExist());

        accept("ines@example.com", id)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"))
                .andExpect(jsonPath("$.supportType").value("SHOPPING"))
                .andExpect(jsonPath("$.caregiver.displayName").value("Ana Silva"))
                .andExpect(jsonPath("$.caregiver.phoneNumber").value("+351910000001"))
                .andExpect(jsonPath("$.note").value("Saco pesado"));

        mockMvc.perform(get("/api/v1/support-requests").header("Authorization", bearer("ana@example.com")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("ACCEPTED"))
                .andExpect(jsonPath("$[0].volunteer.displayName").value("Inês Costa"))
                .andExpect(jsonPath("$[0].volunteer.phoneNumber").value("+351920000001"));
        accepted("ines@example.com").andExpect(jsonPath("$.length()").value(1));
        accepted("tiago@example.com").andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/v1/volunteers/me/inbox").header("Authorization", bearer("tiago@example.com")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.newRequests").value(0));
    }

    @Test
    void acceptingSuppressesPendingBroadcastNotificationsInTheSameTransaction() throws Exception {
        UUID id = openRequest();
        SupportRequest request = supportRequestRepository.findById(id).orElseThrow();
        outboxRepository.saveAll(List.of(
                new NotificationOutbox(request, UUID.randomUUID(), "ines@example.com", "Novo pedido.",
                        BASE_TIME, NotificationKind.VOLUNTEER_REQUEST),
                new NotificationOutbox(request, UUID.randomUUID(), "tiago@example.com", "Novo pedido.",
                        BASE_TIME, NotificationKind.VOLUNTEER_REQUEST)
        ));

        accept("ines@example.com", id).andExpect(status().isOk());

        assertThat(outboxRepository.findAll())
                .hasSize(2)
                .extracting(NotificationOutbox::getStatus)
                .containsOnly(OutboxStatus.CANCELLED);
    }

    @Test
    void onlyTheFirstVolunteerGetsTheRequestAndRepeatingIsHarmless() throws Exception {
        UUID id = openRequest();
        accept("ines@example.com", id).andExpect(status().isOk());
        accept("ines@example.com", id).andExpect(status().isOk());
        accept("tiago@example.com", id)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.caregiver").doesNotExist());
        assertThat(respondent(id)).isEqualTo("ines@example.com");
    }

    @Test
    void simultaneousAcceptancesHaveExactlyOneWinner() throws Exception {
        UUID id = openRequest();
        String ines = bearer("ines@example.com");
        String tiago = bearer("tiago@example.com");
        try (var executor = Executors.newFixedThreadPool(2)) {
            List<Callable<Integer>> calls = List.of(() -> acceptStatus(ines, id), () -> acceptStatus(tiago, id));
            List<Integer> statuses = new java.util.ArrayList<>();
            for (Future<Integer> result : executor.invokeAll(calls)) {
                statuses.add(result.get());
            }
            assertThat(statuses).containsExactlyInAnyOrder(200, 409);
        }
    }

    @Test
    void volunteersWhoCannotSeeTheRequestCannotAcceptIt() throws Exception {
        UUID id = openRequest();
        change("ines@example.com", profile -> profile.update(
                District.LISBOA, Set.of(VolunteerSupportType.SHOPPING), true, BASE_TIME));
        accept("ines@example.com", id).andExpect(status().isNotFound());
        change("ines@example.com", profile -> profile.update(
                District.PORTO, Set.of(VolunteerSupportType.TRANSPORT), true, BASE_TIME));
        accept("ines@example.com", id).andExpect(status().isNotFound());
        change("ines@example.com", profile -> profile.update(
                District.PORTO, Set.of(VolunteerSupportType.SHOPPING), false, BASE_TIME));
        accept("ines@example.com", id).andExpect(status().isForbidden());
        change("tiago@example.com", profile -> profile.setVettingStatus(VolunteerVettingStatus.PENDING, BASE_TIME));
        accept("tiago@example.com", id).andExpect(status().isForbidden());
        user("no-profile@example.com", UserRole.VOLUNTEER);
        accept("no-profile@example.com", id).andExpect(status().isForbidden());

        assertThat(supportRequestRepository.findById(id).orElseThrow().getStatus())
                .isEqualTo(SupportRequestStatus.OPEN);
    }

    @Test
    void unknownAndContactRequestsAreNotFound() throws Exception {
        accept("ines@example.com", UUID.randomUUID()).andExpect(status().isNotFound());
        UUID contactRequest = supportRequestRepository.save(new SupportRequest(
                ana, null, SupportTaskCategory.SHOPPING, "Porto", SOON, BASE_TIME)).getId();
        accept("ines@example.com", contactRequest).andExpect(status().isNotFound());
    }

    @Test
    void cancelledAndPastRequestsCannotBeAccepted() throws Exception {
        UUID cancelled = openRequest();
        cancel(cancelled);
        accept("ines@example.com", cancelled).andExpect(status().isConflict());
        assertThat(outboxRepository.count()).isZero();

        UUID past = openRequest();
        clock.setInstant(SOON);
        accept("ines@example.com", past).andExpect(status().isConflict());
    }

    @Test
    void aVolunteerNeedsANameAndPhoneToAccept() throws Exception {
        user("rita@example.com", UserRole.VOLUNTEER);
        String token = bearer("rita@example.com");
        mockMvc.perform(post("/api/v1/volunteers").header("Authorization", token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"district":"PORTO","supportTypes":["SHOPPING"],"notificationsEnabled":true}
                                """))
                .andExpect(status().isCreated());
        change("rita@example.com", profile -> profile.setVettingStatus(VolunteerVettingStatus.APPROVED, BASE_TIME));
        UUID id = openRequest();
        accept("rita@example.com", id).andExpect(status().isUnprocessableEntity());

        String profileId = volunteerProfileRepository.findByUser_EmailIgnoreCase("rita@example.com")
                .orElseThrow().getId().toString();
        for (String invalid : List.of("\"displayName\":\"  \"", "\"phoneNumber\":\"abc\"")) {
            updateProfile(token, profileId, invalid).andExpect(status().isBadRequest());
        }
        updateProfile(token, profileId, "\"displayName\":\" Rita Sá \",\"phoneNumber\":\"+351 920 000 003\"")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Rita Sá"))
                .andExpect(jsonPath("$.phoneNumber").value("+351 920 000 003"));
        // Leaving them out keeps them.
        updateProfile(token, profileId, "\"notificationsEnabled\":true")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Rita Sá"));
        accept("rita@example.com", id).andExpect(status().isOk());
    }

    @Test
    void cancellingAnAcceptedRequestTellsTheVolunteerAndHidesTheContacts() throws Exception {
        UUID id = openRequest();
        accept("ines@example.com", id).andExpect(status().isOk());
        cancel(id).andExpect(jsonPath("$.volunteer").doesNotExist());
        cancel(id);

        assertThat(outboxRepository.findAll()).singleElement().satisfies(row -> {
            assertThat(row.getKind()).isEqualTo(NotificationKind.REQUEST_CANCELLED);
            assertThat(row.getDestination()).isEqualTo("+351920000001");
            assertThat(row.getMessage()).contains("não é necessário comparecer").doesNotContain("Ana");
        });
        accepted("ines@example.com")
                .andExpect(jsonPath("$[0].status").value("CANCELLED"))
                .andExpect(jsonPath("$[0].caregiver").doesNotExist())
                .andExpect(jsonPath("$[0].note").doesNotExist());
    }

    @Test
    void acceptedRequestsLeaveTheVolunteersListADayAfterTheAgreedTime() throws Exception {
        UUID id = openRequest();
        accept("ines@example.com", id).andExpect(status().isOk());
        clock.setInstant(SOON.plus(Duration.ofHours(23)));
        accepted("ines@example.com").andExpect(jsonPath("$.length()").value(1));
        clock.setInstant(SOON.plus(Duration.ofHours(24)));
        accepted("ines@example.com").andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void onlyVolunteersMayUseTheEndpoints() throws Exception {
        UUID id = openRequest();
        user("rui@example.com", UserRole.SUPPORT_MEMBER);
        for (String email : List.of("ana@example.com", "rui@example.com")) {
            accept(email, id).andExpect(status().isForbidden());
            mockMvc.perform(get("/api/v1/volunteers/me/accepted-requests").header("Authorization", bearer(email)))
                    .andExpect(status().isForbidden());
        }
        mockMvc.perform(patch("/api/v1/volunteers/me/inbox/" + id + "/accept")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/volunteers/me/accepted-requests")).andExpect(status().isUnauthorized());
    }

    private UUID openRequest() {
        return supportRequestRepository.save(SupportRequest.forVolunteers(
                ana, SupportTaskCategory.SHOPPING, District.PORTO, SOON, "Saco pesado", BASE_TIME)).getId();
    }

    private ResultActions accept(String email, UUID id) throws Exception {
        return mockMvc.perform(patch("/api/v1/volunteers/me/inbox/" + id + "/accept")
                .header("Authorization", bearer(email)));
    }

    private int acceptStatus(String bearer, UUID id) throws Exception {
        return mockMvc.perform(patch("/api/v1/volunteers/me/inbox/" + id + "/accept").header("Authorization", bearer))
                .andReturn().getResponse().getStatus();
    }

    private ResultActions accepted(String email) throws Exception {
        return mockMvc.perform(get("/api/v1/volunteers/me/accepted-requests").header("Authorization", bearer(email)))
                .andExpect(status().isOk());
    }

    private ResultActions cancel(UUID id) throws Exception {
        return mockMvc.perform(patch("/api/v1/support-requests/" + id + "/cancel")
                        .header("Authorization", bearer("ana@example.com")))
                .andExpect(status().isOk());
    }

    private ResultActions updateProfile(String bearer, String id, String fields) throws Exception {
        String notifications = fields.contains("notificationsEnabled") ? "" : "\"notificationsEnabled\":true,";
        return mockMvc.perform(patch("/api/v1/volunteers/" + id).header("Authorization", bearer)
                .contentType(APPLICATION_JSON)
                .content("{\"district\":\"PORTO\",\"supportTypes\":[\"SHOPPING\"]," + notifications + fields + "}"));
    }

    private String respondent(UUID id) {
        UUID userId = supportRequestRepository.findById(id).orElseThrow().getRespondedBy().getId();
        return userRepository.findById(userId).orElseThrow().getEmail();
    }

    private void change(String email, Consumer<VolunteerProfile> change) {
        VolunteerProfile profile = volunteerProfileRepository.findByUser_EmailIgnoreCase(email).orElseThrow();
        change.accept(profile);
        volunteerProfileRepository.save(profile);
    }

    private User user(String email, UserRole role) {
        return userRepository.save(new User(email, passwordEncoder.encode("password"), role));
    }

    private void volunteer(String email, String name, String phone) {
        VolunteerProfile profile = new VolunteerProfile(user(email, UserRole.VOLUNTEER), District.PORTO,
                Set.of(VolunteerSupportType.SHOPPING), true, BASE_TIME);
        profile.updateContactDetails(name, phone);
        profile.setVettingStatus(VolunteerVettingStatus.APPROVED, BASE_TIME);
        volunteerProfileRepository.save(profile);
    }

    private String bearer(String email) throws Exception {
        return "Bearer " + tokenFor(email);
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
