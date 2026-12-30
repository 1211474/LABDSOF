package pt.isep.careplatform;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.EmergencyContact;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.integration.NotificationDeliveryException;
import pt.isep.careplatform.integration.NotificationDeliveryGateway;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.EmergencyContactRepository;
import pt.isep.careplatform.repository.NotificationDeliveryRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.UserRepository;
import pt.isep.careplatform.service.NotificationOutboxProcessor;
import pt.isep.careplatform.service.SupportRequestExpiryScheduler;
import pt.isep.careplatform.service.SupportRequestExpiryService;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(SupportRequestApiIntegrationTest.MutableClockConfig.class)
class SupportRequestCancelExpireIntegrationTest {

    private static final Instant BASE_TIME = Instant.parse("2026-11-30T10:00:00Z");
    private static final Instant NEEDED_AT = Instant.parse("2026-12-01T10:00:00Z");
    private static final String RUI_PHONE = "+351910000002";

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
    private NotificationDeliveryRepository deliveryRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private NotificationOutboxProcessor processor;

    @Autowired
    private SupportRequestExpiryService expiryService;

    @Autowired
    private SupportRequestApiIntegrationTest.MutableClock clock;

    @MockBean
    private NotificationDeliveryGateway gateway;

    private UUID ruiContactId;
    private UUID offlineContactId;
    private UUID brunoContactId;

    @BeforeEach
    void setUp() {
        outboxRepository.deleteAll();
        supportRequestRepository.deleteAll();
        deliveryRepository.deleteAll();
        emergencyContactRepository.deleteAll();
        caregiverRepository.deleteAll();
        userRepository.deleteAll();

        clock.setInstant(BASE_TIME);
        reset(gateway);

        User ana = userRepository.save(new User("ana@example.com", passwordEncoder.encode("password"), UserRole.CAREGIVER));
        Caregiver anaCaregiver = caregiverRepository.save(
                new Caregiver(ana, "Ana Silva", "+351910000001", "Boavista"));
        ruiContactId = emergencyContactRepository.save(
                new EmergencyContact(anaCaregiver, "Rui", RUI_PHONE, "Irmão", "rui@example.com")).getId();
        offlineContactId = emergencyContactRepository.save(
                new EmergencyContact(anaCaregiver, "Vizinha", "+351910000009", "Vizinha")).getId();

        userRepository.save(new User("rui@example.com", passwordEncoder.encode("password"), UserRole.SUPPORT_MEMBER));
        userRepository.save(new User("marta@example.com", passwordEncoder.encode("password"), UserRole.SUPPORT_MEMBER));

        User bruno = userRepository.save(new User("bruno@example.com", passwordEncoder.encode("password"), UserRole.CAREGIVER));
        Caregiver brunoCaregiver = caregiverRepository.save(
                new Caregiver(bruno, "Bruno Silva", "+351910000003", "Campanhã"));
        brunoContactId = emergencyContactRepository.save(
                new EmergencyContact(brunoCaregiver, "Rita", "+351910000004", "Prima")).getId();
    }

    @Test
    void cancelsOpenRequestSuppressesUndeliveredNotificationAndIsIdempotent() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String id = createSupportRequest(anaToken, offlineContactId, NEEDED_AT);

        mockMvc.perform(patch("/api/v1/support-requests/" + id + "/cancel")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.notification.status").value("CANCELLED"));

        assertThat(dbStatus(id)).isEqualTo(SupportRequestStatus.CANCELLED);
        NotificationOutbox initial = initialOutbox(id);
        assertThat(initial.getStatus()).isEqualTo(OutboxStatus.CANCELLED);

        List<NotificationOutbox> cancellationRows = cancellationOutboxes(id);
        assertThat(cancellationRows).hasSize(1);
        NotificationOutbox cancellation = cancellationRows.get(0);
        assertThat(cancellation.getStatus()).isEqualTo(OutboxStatus.PENDING);
        assertThat(cancellation.getDestination()).isEqualTo("+351910000009");
        assertThat(cancellation.getMessage()).contains("cancelado");
        assertThat(cancellation.getMessage()).doesNotContain("Ana Silva", "+351910000001");

        processor.processDue();
        processor.processDue();

        verify(gateway, times(1)).deliver(eq(cancellation.getDeliveryKey()), eq(cancellation.getDestination()), any());
        assertThat(dbStatus(id)).isEqualTo(SupportRequestStatus.CANCELLED);
        assertThat(outboxRepository.findById(cancellation.getId()).orElseThrow().getStatus())
                .isEqualTo(OutboxStatus.SENT);

        mockMvc.perform(patch("/api/v1/support-requests/" + id + "/cancel")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        assertThat(cancellationOutboxes(id)).hasSize(1);
        assertThat(outboxRepository.count()).isEqualTo(2);

        mockMvc.perform(get("/api/v1/support-requests").header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("CANCELLED"));
    }

    @Test
    void cancelsAcceptedRequestNotifiesAssignedVolunteerAndKeepsStatusTerminal() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String ruiToken = tokenFor("rui@example.com");
        String id = createSupportRequest(anaToken, ruiContactId, NEEDED_AT);

        processor.processDue();
        assertThat(dbStatus(id)).isEqualTo(SupportRequestStatus.NOTIFIED);

        answer(ruiToken, id, "ACCEPTED").andExpect(status().isOk());
        assertThat(dbStatus(id)).isEqualTo(SupportRequestStatus.ACCEPTED);

        mockMvc.perform(get("/api/v1/support-requests/assigned").header("Authorization", "Bearer " + ruiToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));

        mockMvc.perform(patch("/api/v1/support-requests/" + id + "/cancel")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.notification.status").value("SENT"));

        List<NotificationOutbox> cancellations = cancellationOutboxes(id);
        assertThat(cancellations).hasSize(1);
        NotificationOutbox cancellation = cancellations.get(0);
        assertThat(cancellation.getDestination()).isEqualTo(RUI_PHONE);
        assertThat(cancellation.getMessage()).contains("não é necessário comparecer");

        mockMvc.perform(get("/api/v1/support-requests/assigned").header("Authorization", "Bearer " + ruiToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        processor.processDue();

        verify(gateway, times(1)).deliver(eq(cancellation.getDeliveryKey()), any(), any());
        assertThat(dbStatus(id)).isEqualTo(SupportRequestStatus.CANCELLED);

        answer(ruiToken, id, "ACCEPTED").andExpect(status().isConflict());
        answer(ruiToken, id, "DECLINED").andExpect(status().isConflict());
        assertThat(dbStatus(id)).isEqualTo(SupportRequestStatus.CANCELLED);
    }

    @Test
    void cancelsNotifiedAndNotificationFailedRequests() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String notifiedId = createSupportRequest(anaToken, ruiContactId, NEEDED_AT);
        processor.processDue();
        assertThat(dbStatus(notifiedId)).isEqualTo(SupportRequestStatus.NOTIFIED);

        mockMvc.perform(patch("/api/v1/support-requests/" + notifiedId + "/cancel")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
        assertThat(dbStatus(notifiedId)).isEqualTo(SupportRequestStatus.CANCELLED);

        doThrow(new NotificationDeliveryException("provider down"))
                .when(gateway).deliver(any(), any(), any());
        String failedId = createSupportRequest(anaToken, offlineContactId, NEEDED_AT);
        for (int attempt = 0; attempt < 3; attempt++) {
            clock.setInstant(initialOutbox(failedId).getNextAttemptAt());
            processor.processDue();
        }
        assertThat(dbStatus(failedId)).isEqualTo(SupportRequestStatus.NOTIFICATION_FAILED);

        clock.setInstant(BASE_TIME);
        reset(gateway);
        mockMvc.perform(patch("/api/v1/support-requests/" + failedId + "/cancel")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
        assertThat(dbStatus(failedId)).isEqualTo(SupportRequestStatus.CANCELLED);

        processor.processDue();
        verify(gateway, times(1)).deliver(any(), eq("+351910000009"), any());
        assertThat(dbStatus(failedId)).isEqualTo(SupportRequestStatus.CANCELLED);
    }

    @Test
    void enforcesCancelAuthenticationRoleAndOwnership() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String ruiToken = tokenFor("rui@example.com");
        String brunoToken = tokenFor("bruno@example.com");
        String id = createSupportRequest(anaToken, ruiContactId, NEEDED_AT);

        mockMvc.perform(patch("/api/v1/support-requests/" + id + "/cancel"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/support-requests/" + id + "/cancel")
                        .header("Authorization", "Bearer " + ruiToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/support-requests/" + id + "/cancel")
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch("/api/v1/support-requests/" + UUID.randomUUID() + "/cancel")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isNotFound());

        assertThat(dbStatus(id)).isEqualTo(SupportRequestStatus.CREATED);
        assertThat(cancellationOutboxes(id)).isEmpty();
    }

    @Test
    void rejectsCancellingDeclinedRequestWithConflict() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String ruiToken = tokenFor("rui@example.com");
        String id = createSupportRequest(anaToken, ruiContactId, NEEDED_AT);

        answer(ruiToken, id, "DECLINED").andExpect(status().isOk());

        mockMvc.perform(patch("/api/v1/support-requests/" + id + "/cancel")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isConflict());

        assertThat(dbStatus(id)).isEqualTo(SupportRequestStatus.DECLINED);
        assertThat(cancellationOutboxes(id)).isEmpty();
    }

    @Test
    void scheduledJobExpiresPastOpenRequestsAndRemovesThemFromInboxes() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String ruiToken = tokenFor("rui@example.com");

        String accepted = createSupportRequest(anaToken, ruiContactId, NEEDED_AT);
        answer(ruiToken, accepted, "ACCEPTED").andExpect(status().isOk());

        String openForRui = createSupportRequest(anaToken, ruiContactId, NEEDED_AT);
        String openOffline = createSupportRequest(anaToken, offlineContactId, NEEDED_AT);

        assertThat(expiryService.expireDueRequests()).isZero();

        clock.setInstant(NEEDED_AT.plusSeconds(1));

        // Even before the job runs, a past-due unanswered request is no longer actionable in the inbox.
        mockMvc.perform(get("/api/v1/support-requests/assigned").header("Authorization", "Bearer " + ruiToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(accepted));

        String futureRequest = createSupportRequest(
                anaToken, ruiContactId, Instant.parse("2026-12-02T10:00:00Z"));

        new SupportRequestExpiryScheduler(expiryService).poll();
        assertThat(expiryService.expireDueRequests()).isZero();

        assertThat(dbStatus(openForRui)).isEqualTo(SupportRequestStatus.EXPIRED);
        assertThat(dbStatus(openOffline)).isEqualTo(SupportRequestStatus.EXPIRED);
        assertThat(dbStatus(accepted)).isEqualTo(SupportRequestStatus.ACCEPTED);
        assertThat(dbStatus(futureRequest)).isEqualTo(SupportRequestStatus.CREATED);

        mockMvc.perform(get("/api/v1/support-requests/" + openForRui)
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EXPIRED"));

        mockMvc.perform(get("/api/v1/support-requests/assigned").header("Authorization", "Bearer " + ruiToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));

        answer(ruiToken, openForRui, "ACCEPTED").andExpect(status().isConflict());
        answer(ruiToken, openForRui, "DECLINED").andExpect(status().isConflict());
        assertThat(dbStatus(openForRui)).isEqualTo(SupportRequestStatus.EXPIRED);

        mockMvc.perform(patch("/api/v1/support-requests/" + openForRui + "/cancel")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isConflict());
        assertThat(cancellationOutboxes(openForRui)).isEmpty();
    }

    @Test
    void expirySuppressesUndeliveredInitialNotificationsAndLeavesAcceptedAlone() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String ruiToken = tokenFor("rui@example.com");

        String pendingOpen = createSupportRequest(anaToken, ruiContactId, NEEDED_AT);
        String accepted = createSupportRequest(anaToken, ruiContactId, NEEDED_AT);
        answer(ruiToken, accepted, "ACCEPTED").andExpect(status().isOk());

        clock.setInstant(NEEDED_AT);
        assertThat(expiryService.expireDueRequests()).isEqualTo(1);

        assertThat(dbStatus(pendingOpen)).isEqualTo(SupportRequestStatus.EXPIRED);
        assertThat(dbStatus(accepted)).isEqualTo(SupportRequestStatus.ACCEPTED);
        assertThat(initialOutbox(pendingOpen).getStatus()).isEqualTo(OutboxStatus.CANCELLED);
        UUID pendingDeliveryKey = initialOutbox(pendingOpen).getDeliveryKey();
        UUID acceptedDeliveryKey = initialOutbox(accepted).getDeliveryKey();

        processor.processDue();
        verify(gateway, never()).deliver(eq(pendingDeliveryKey), any(), any());
        verify(gateway, times(1)).deliver(eq(acceptedDeliveryKey), any(), any());
        assertThat(dbStatus(pendingOpen)).isEqualTo(SupportRequestStatus.EXPIRED);
        assertThat(dbStatus(accepted)).isEqualTo(SupportRequestStatus.ACCEPTED);
    }

    private SupportRequestStatus dbStatus(String id) {
        return supportRequestRepository.findById(UUID.fromString(id)).orElseThrow().getStatus();
    }

    private NotificationOutbox initialOutbox(String id) {
        return outboxRepository.findBySupportRequest_IdAndKind(
                UUID.fromString(id), NotificationKind.REQUEST_CREATED).orElseThrow();
    }

    private List<NotificationOutbox> cancellationOutboxes(String id) {
        return outboxRepository.findAll().stream()
                .filter(outbox -> outbox.getSupportRequest().getId().toString().equals(id))
                .filter(outbox -> outbox.getKind() == NotificationKind.REQUEST_CANCELLED)
                .toList();
    }

    private ResultActions answer(String token, String id, String answer) throws Exception {
        return mockMvc.perform(patch("/api/v1/support-requests/" + id + "/status")
                .header("Authorization", "Bearer " + token)
                .contentType(APPLICATION_JSON)
                .content("{\"status\":\"" + answer + "\"}"));
    }

    private String createSupportRequest(String token, UUID contactId, Instant neededAt) throws Exception {
        String body = mockMvc.perform(post("/api/v1/support-requests")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "recipientContactId": "%s",
                                  "taskCategory": "PHARMACY_PICKUP",
                                  "coarseLocation": "Boavista",
                                  "neededAt": "%s"
                                }
                                """.formatted(contactId, neededAt.toString())))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(body).get("id").asText();
    }

    private String tokenFor(String email) throws Exception {
        String body = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(body).get("token").asText();
    }
}
