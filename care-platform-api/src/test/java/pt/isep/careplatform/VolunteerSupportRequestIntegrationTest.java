package pt.isep.careplatform;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.VolunteerSupportRequestRequest;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.EmergencyContact;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestAudience;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.entity.VolunteerProfile;
import pt.isep.careplatform.entity.VolunteerSupportType;
import pt.isep.careplatform.entity.VolunteerVettingStatus;
import pt.isep.careplatform.integration.NotificationDeliveryGateway;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.EmergencyContactRepository;
import pt.isep.careplatform.repository.NotificationDeliveryRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.UserRepository;
import pt.isep.careplatform.repository.VolunteerProfileRepository;
import pt.isep.careplatform.service.NotificationOutboxProcessor;
import pt.isep.careplatform.service.SupportRequestExpiryService;
import pt.isep.careplatform.service.SupportRequestService;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.http.MediaType.MULTIPART_FORM_DATA;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** US46: a caregiver asks the volunteers of a district for support. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(SupportRequestApiIntegrationTest.MutableClockConfig.class)
class VolunteerSupportRequestIntegrationTest {

    private static final Instant BASE_TIME = Instant.parse("2026-11-30T10:00:00Z");
    private static final Instant NEEDED_AT = Instant.parse("2026-12-01T10:00:00Z");
    private static final Instant LATER = Instant.parse("2026-12-05T10:00:00Z");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CaregiverRepository caregiverRepository;

    @Autowired
    private EmergencyContactRepository emergencyContactRepository;

    @Autowired
    private SupportRequestRepository supportRequestRepository;

    @Autowired
    private NotificationOutboxRepository outboxRepository;

    @Autowired
    private VolunteerProfileRepository volunteerProfileRepository;

    @Autowired
    private NotificationDeliveryRepository deliveryRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private SupportRequestService supportRequestService;

    @Autowired
    private SupportRequestExpiryService expiryService;

    @Autowired
    private NotificationOutboxProcessor processor;

    @Autowired
    private SupportRequestApiIntegrationTest.MutableClock clock;

    @MockBean
    private NotificationDeliveryGateway gateway;

    private UUID ruiContactId;

    @BeforeEach
    void setUp() {
        deleteAll();
        clock.setInstant(BASE_TIME);
        reset(gateway);

        Caregiver ana = caregiver("ana@example.com", "Ana Silva");
        ruiContactId = emergencyContactRepository.save(
                new EmergencyContact(ana, "Rui", "+351910000002", "Irmão", "rui@example.com")).getId();
        caregiver("bruno@example.com", "Bruno Silva");

        user("rui@example.com", UserRole.SUPPORT_MEMBER);
        user("ines@example.com", UserRole.VOLUNTEER);
        user("paula@example.com", UserRole.PROVIDER);
        user("admin@example.com", UserRole.PLATFORM_ADMIN);
        user("sem-perfil@example.com", UserRole.CAREGIVER);
    }

    @AfterEach
    void deleteAll() {
        outboxRepository.deleteAll();
        supportRequestRepository.deleteAll();
        deliveryRepository.deleteAll();
        emergencyContactRepository.deleteAll();
        caregiverRepository.deleteAll();
        volunteerProfileRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void createsAnOpenVolunteerRequestWithoutAnyNotification() throws Exception {
        String token = tokenFor("ana@example.com");

        String body = create(token, """
                {"district":"EVORA","supportType":"SHOPPING","neededAt":"%s","note":"  Saco pesado  "}
                """.formatted(NEEDED_AT))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.audience").value("VOLUNTEERS"))
                .andExpect(jsonPath("$.district").value("EVORA"))
                .andExpect(jsonPath("$.coarseLocation").value("Évora"))
                .andExpect(jsonPath("$.taskCategory").value("SHOPPING"))
                .andExpect(jsonPath("$.neededAt").value(NEEDED_AT.toString()))
                .andExpect(jsonPath("$.note").value("Saco pesado"))
                .andExpect(jsonPath("$.recipientContactId").value(nullValue()))
                .andExpect(jsonPath("$.notification").value(nullValue()))
                .andExpect(jsonPath("$.volunteerNotificationsQueued").value(0))
                .andReturn().getResponse().getContentAsString();
        String id = objectMapper.readTree(body).get("id").asText();

        mockMvc.perform(get("/api/v1/support-requests/" + id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.notification").value(nullValue()));
        mockMvc.perform(get("/api/v1/support-requests").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id))
                .andExpect(jsonPath("$[0].note").value("Saco pesado"));
        mockMvc.perform(get("/api/v1/support-requests/" + id)
                        .header("Authorization", "Bearer " + tokenFor("bruno@example.com")))
                .andExpect(status().isNotFound());

        processor.processDue();
        assertThat(outboxRepository.count()).isZero();
        verifyNoInteractions(gateway);
    }

    @Test
    void queuesOneIdempotentNotificationForEachEligibleVolunteerInTheSameDistrictAndSupportType()
            throws Exception {
        saveVolunteer("ines@example.com", District.EVORA, Set.of(VolunteerSupportType.SHOPPING),
                true, VolunteerVettingStatus.APPROVED);
        saveVolunteer("rita@example.com", District.EVORA, Set.of(VolunteerSupportType.SHOPPING),
                true, VolunteerVettingStatus.APPROVED);
        saveVolunteer("bruno-volunteer@example.com", District.PORTO, Set.of(VolunteerSupportType.SHOPPING),
                true, VolunteerVettingStatus.APPROVED);
        saveVolunteer("carlos@example.com", District.EVORA, Set.of(VolunteerSupportType.TRANSPORT),
                true, VolunteerVettingStatus.APPROVED);
        saveVolunteer("diana@example.com", District.EVORA, Set.of(VolunteerSupportType.SHOPPING),
                false, VolunteerVettingStatus.APPROVED);
        saveVolunteer("eduardo@example.com", District.EVORA, Set.of(VolunteerSupportType.SHOPPING),
                true, VolunteerVettingStatus.PENDING);

        String body = create(tokenFor("ana@example.com"), """
                {"district":"EVORA","supportType":"SHOPPING","neededAt":"%s","note":"Nota privada"}
                """.formatted(NEEDED_AT))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.volunteerNotificationsQueued").value(2))
                .andReturn().getResponse().getContentAsString();
        UUID requestId = UUID.fromString(objectMapper.readTree(body).get("id").asText());
        List<NotificationOutbox> notifications = outboxRepository.findAll().stream()
                .filter(item -> item.getSupportRequest().getId().equals(requestId))
                .toList();

        assertThat(notifications).hasSize(2)
                .allSatisfy(notification -> {
                    assertThat(notification.getKind()).isEqualTo(NotificationKind.VOLUNTEER_REQUEST);
                    assertThat(notification.getStatus()).isEqualTo(OutboxStatus.PENDING);
                    assertThat(notification.getMessage()).contains("SHOPPING", "Évora")
                            .doesNotContain("Nota privada", "Ana Silva");
                });
        assertThat(notifications).extracting(NotificationOutbox::getDestination)
                .containsExactlyInAnyOrder("ines@example.com", "rita@example.com");
        assertThat(notifications).extracting(NotificationOutbox::getDeliveryKey)
                .doesNotHaveDuplicates();

        processor.processDue();
        processor.processDue();

        assertThat(statusOf(requestId.toString())).isEqualTo(SupportRequestStatus.OPEN);
        verify(gateway, times(2)).deliver(any(), any(), any());
        assertThat(outboxRepository.findAll()).allSatisfy(
                notification -> assertThat(notification.getStatus()).isEqualTo(OutboxStatus.SENT));
    }

    @Test
    void cancellationAndExpirySuppressPendingVolunteerNotifications() throws Exception {
        saveVolunteer("ines@example.com", District.PORTO, Set.of(VolunteerSupportType.TRANSPORT),
                true, VolunteerVettingStatus.APPROVED);
        String token = tokenFor("ana@example.com");
        String cancelledId = createId(token, NEEDED_AT);
        String expiredId = createId(token, NEEDED_AT);

        mockMvc.perform(patch("/api/v1/support-requests/" + cancelledId + "/cancel")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
        clock.setInstant(NEEDED_AT);
        assertThat(expiryService.expireDueRequests()).isEqualTo(1);

        assertThat(outboxRepository.findAll())
                .extracting(NotificationOutbox::getStatus)
                .containsOnly(OutboxStatus.CANCELLED);
        assertThat(statusOf(expiredId)).isEqualTo(SupportRequestStatus.EXPIRED);
        processor.processDue();
        assertThat(deliveryRepository.count()).isZero();
        verifyNoInteractions(gateway);
    }

    @Test
    void acceptsEverySupportTypeAndTreatsABlankNoteAsAbsent() throws Exception {
        String token = tokenFor("ana@example.com");
        for (VolunteerSupportType type : VolunteerSupportType.values()) {
            create(token, """
                    {"district":"PORTO","supportType":"%s","neededAt":"%s","note":"   "}
                    """.formatted(type, NEEDED_AT))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.taskCategory").value(type.name()))
                    .andExpect(jsonPath("$.note").doesNotExist());
            supportRequestRepository.deleteAll();
        }
    }

    @Test
    void acceptsANoteOfExactlyTwoHundredCharactersAfterTrimming() throws Exception {
        create(tokenFor("ana@example.com"), """
                {"district":"PORTO","supportType":"TRANSPORT","neededAt":"%s","note":"  %s  "}
                """.formatted(NEEDED_AT, "a".repeat(200)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.note").value("a".repeat(200)));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"supportType\":\"TRANSPORT\",\"neededAt\":\"2026-12-01T10:00:00Z\"}",
            "{\"district\":\"PORTO\",\"neededAt\":\"2026-12-01T10:00:00Z\"}",
            "{\"district\":\"PORTO\",\"supportType\":\"TRANSPORT\"}",
            "{\"district\":\"ATLANTIDA\",\"supportType\":\"TRANSPORT\",\"neededAt\":\"2026-12-01T10:00:00Z\"}",
            "{\"district\":\"PORTO\",\"supportType\":\"NURSING\",\"neededAt\":\"2026-12-01T10:00:00Z\"}",
            "{\"district\":\"PORTO\",\"supportType\":\"TRANSPORT\",\"neededAt\":\"amanhã\"}",
            "{\"district\":\"PORTO\",\"supportType\":\"TRANSPORT\",\"neededAt\":\"2026-11-29T10:00:00Z\"}",
            "{\"district\":\"PORTO\",\"supportType\":\"TRANSPORT\",\"neededAt\":\"2026-11-30T10:00:00Z\"}",
            "{\"district\":\"PORTO\",\"supportType\":\"TRANSPORT\",\"neededAt\":\"2026-12-01T10:00:00Z\",\"diagnosis\":\"x\"}",
            "{\"district\":\"PORTO\",\"supportType\":\"TRANSPORT\",\"neededAt\":\"2026-12-01T10:00:00Z\",\"document\":\"x\"}"
    })
    void rejectsInvalidMissingPastOrUnexpectedFields(String payload) throws Exception {
        create(tokenFor("ana@example.com"), payload).andExpect(status().isBadRequest());
        assertThat(supportRequestRepository.count()).isZero();
    }

    @Test
    void rejectsAnOverlongNoteAndDocumentUploads() throws Exception {
        String token = tokenFor("ana@example.com");
        create(token, """
                {"district":"PORTO","supportType":"TRANSPORT","neededAt":"%s","note":"%s"}
                """.formatted(NEEDED_AT, "a".repeat(201)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/v1/support-requests/volunteers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MULTIPART_FORM_DATA))
                .andExpect(status().isUnsupportedMediaType());
        assertThat(supportRequestRepository.count()).isZero();
    }

    @Test
    void onlyAnAuthenticatedCaregiverWithAProfileCanCreate() throws Exception {
        String payload = payload(NEEDED_AT);
        mockMvc.perform(post("/api/v1/support-requests/volunteers").contentType(APPLICATION_JSON).content(payload))
                .andExpect(status().isUnauthorized());
        for (String email : List.of("rui@example.com", "ines@example.com", "paula@example.com",
                "admin@example.com", "sem-perfil@example.com")) {
            create(tokenFor(email), payload).andExpect(status().isForbidden());
        }
        assertThat(supportRequestRepository.count()).isZero();
    }

    @Test
    void rejectsAFourthOpenRequestOfTheSameCaregiverOnly() throws Exception {
        String ana = tokenFor("ana@example.com");
        for (int i = 0; i < 3; i++) {
            createId(ana, NEEDED_AT);
        }

        create(ana, payload(NEEDED_AT)).andExpect(status().isConflict());
        assertThat(supportRequestRepository.count()).isEqualTo(3);

        createId(tokenFor("bruno@example.com"), NEEDED_AT);
    }

    @Test
    void contactRequestsDoNotCountTowardsTheLimit() throws Exception {
        String ana = tokenFor("ana@example.com");
        for (int i = 0; i < 3; i++) {
            createContactRequest(ana);
        }
        for (int i = 0; i < 3; i++) {
            createId(ana, NEEDED_AT);
        }
        create(ana, payload(NEEDED_AT)).andExpect(status().isConflict());
        // The limit applies to volunteer requests only.
        createContactRequest(ana);
    }

    @Test
    void cancellingFreesAPlaceAndSendsNoNotification() throws Exception {
        String ana = tokenFor("ana@example.com");
        String first = createId(ana, NEEDED_AT);
        createId(ana, NEEDED_AT);
        createId(ana, NEEDED_AT);

        for (int i = 0; i < 2; i++) {
            mockMvc.perform(patch("/api/v1/support-requests/" + first + "/cancel")
                            .header("Authorization", "Bearer " + ana))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("CANCELLED"))
                    .andExpect(jsonPath("$.notification").value(nullValue()));
        }

        createId(ana, NEEDED_AT);
        create(ana, payload(NEEDED_AT)).andExpect(status().isConflict());
        processor.processDue();
        assertThat(outboxRepository.count()).isZero();
        verifyNoInteractions(gateway);
    }

    @Test
    void onlyTheOwnerCanCancel() throws Exception {
        String id = createId(tokenFor("ana@example.com"), NEEDED_AT);

        mockMvc.perform(patch("/api/v1/support-requests/" + id + "/cancel")
                        .header("Authorization", "Bearer " + tokenFor("bruno@example.com")))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch("/api/v1/support-requests/" + id + "/cancel")
                        .header("Authorization", "Bearer " + tokenFor("ines@example.com")))
                .andExpect(status().isForbidden());
        assertThat(statusOf(id)).isEqualTo(SupportRequestStatus.OPEN);
    }

    @Test
    void pastDueRequestsStopCountingAndAreExpiredByTheJob() throws Exception {
        String ana = tokenFor("ana@example.com");
        String first = createId(ana, NEEDED_AT);
        createId(ana, NEEDED_AT);
        createId(ana, NEEDED_AT);

        clock.setInstant(NEEDED_AT);
        // Still OPEN in the database, but past due, so they no longer count.
        String next = createId(tokenFor("ana@example.com"), LATER);
        assertThat(statusOf(first)).isEqualTo(SupportRequestStatus.OPEN);

        assertThat(expiryService.expireDueRequests()).isEqualTo(3);
        assertThat(statusOf(first)).isEqualTo(SupportRequestStatus.EXPIRED);
        assertThat(statusOf(next)).isEqualTo(SupportRequestStatus.OPEN);

        String token = tokenFor("ana@example.com");
        createId(token, LATER);
        createId(token, LATER);
        create(token, payload(LATER)).andExpect(status().isConflict());
        mockMvc.perform(patch("/api/v1/support-requests/" + first + "/cancel")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isConflict());
        assertThat(outboxRepository.count()).isZero();
    }

    @Test
    void volunteerRequestsAreNeitherListedNorAnswerableByASupportMember() throws Exception {
        String id = createId(tokenFor("ana@example.com"), NEEDED_AT);
        String rui = tokenFor("rui@example.com");

        mockMvc.perform(get("/api/v1/support-requests/assigned").header("Authorization", "Bearer " + rui))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        for (String answer : List.of("ACCEPTED", "DECLINED")) {
            answer(rui, id, answer).andExpect(status().isForbidden());
        }
        assertThat(statusOf(id)).isEqualTo(SupportRequestStatus.OPEN);
    }

    @Test
    void aContactRequestWhoseContactWasRemovedStaysAContactRequestAndCanStillBeCancelled() throws Exception {
        String ana = tokenFor("ana@example.com");
        String id = createContactRequest(ana);
        UUID caregiverId = caregiverRepository.findByUser_EmailIgnoreCase("ana@example.com").orElseThrow().getId();
        mockMvc.perform(delete("/api/v1/caregivers/" + caregiverId + "/emergency-contacts/" + ruiContactId)
                        .header("Authorization", "Bearer " + ana))
                .andExpect(status().is2xxSuccessful());

        SupportRequest stored = supportRequestRepository.findById(UUID.fromString(id)).orElseThrow();
        assertThat(stored.getAudience()).isEqualTo(SupportRequestAudience.CONTACT);
        answer(tokenFor("rui@example.com"), id, "ACCEPTED").andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/support-requests/" + id + "/cancel")
                        .header("Authorization", "Bearer " + ana))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void simultaneousCreationsCannotExceedTheLimit() throws Exception {
        VolunteerSupportRequestRequest request = new VolunteerSupportRequestRequest(
                District.PORTO, VolunteerSupportType.TRANSPORT, NEEDED_AT, null);
        Callable<Boolean> attempt = () -> {
            try {
                supportRequestService.createForVolunteers("ana@example.com", request);
                return true;
            } catch (ResponseStatusException exception) {
                assertThat(exception.getStatusCode().value()).isEqualTo(409);
                return false;
            }
        };

        ExecutorService executor = Executors.newFixedThreadPool(8);
        try {
            int created = 0;
            List<Callable<Boolean>> attempts = new ArrayList<>();
            for (int i = 0; i < 8; i++) {
                attempts.add(attempt);
            }
            for (Future<Boolean> result : executor.invokeAll(attempts)) {
                if (result.get()) {
                    created++;
                }
            }
            assertThat(created).isEqualTo(3);
            assertThat(supportRequestRepository.count()).isEqualTo(3);
        } finally {
            executor.shutdownNow();
        }
    }

    private Caregiver caregiver(String email, String name) {
        return caregiverRepository.save(
                new Caregiver(user(email, UserRole.CAREGIVER), name, "+351910000001", "Boavista"));
    }

    private VolunteerProfile saveVolunteer(
            String email,
            District district,
            Set<VolunteerSupportType> supportTypes,
            boolean notificationsEnabled,
            VolunteerVettingStatus vettingStatus
    ) {
        User volunteerUser = userRepository.findByEmailIgnoreCase(email)
                .orElseGet(() -> user(email, UserRole.VOLUNTEER));
        VolunteerProfile profile = new VolunteerProfile(
                volunteerUser, district, supportTypes, notificationsEnabled, BASE_TIME);
        profile.setVettingStatus(vettingStatus, BASE_TIME);
        return volunteerProfileRepository.save(profile);
    }

    private User user(String email, UserRole role) {
        return userRepository.save(new User(email, passwordEncoder.encode("password"), role));
    }

    private SupportRequestStatus statusOf(String id) {
        return supportRequestRepository.findById(UUID.fromString(id)).orElseThrow().getStatus();
    }

    private static String payload(Instant neededAt) {
        return """
                {"district":"PORTO","supportType":"TRANSPORT","neededAt":"%s"}
                """.formatted(neededAt);
    }

    private ResultActions create(String token, String payload) throws Exception {
        return mockMvc.perform(post("/api/v1/support-requests/volunteers")
                .header("Authorization", "Bearer " + token)
                .contentType(APPLICATION_JSON)
                .content(payload));
    }

    private String createId(String token, Instant neededAt) throws Exception {
        String body = create(token, payload(neededAt))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("id").asText();
    }

    private String createContactRequest(String token) throws Exception {
        String body = mockMvc.perform(post("/api/v1/support-requests")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"recipientContactId":"%s","taskCategory":"SHOPPING","coarseLocation":"Boavista","neededAt":"%s"}
                                """.formatted(ruiContactId, NEEDED_AT)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.audience").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("id").asText();
    }

    private ResultActions answer(String token, String id, String answer) throws Exception {
        return mockMvc.perform(patch("/api/v1/support-requests/" + id + "/status")
                .header("Authorization", "Bearer " + token)
                .contentType(APPLICATION_JSON)
                .content("{\"status\":\"" + answer + "\"}"));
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
