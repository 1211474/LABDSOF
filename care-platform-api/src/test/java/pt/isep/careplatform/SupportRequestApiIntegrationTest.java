package pt.isep.careplatform;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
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
import pt.isep.careplatform.repository.SupportRequestBatchRepository;
import pt.isep.careplatform.repository.UserRepository;
import pt.isep.careplatform.service.NotificationOutboxProcessor;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(SupportRequestApiIntegrationTest.MutableClockConfig.class)
class SupportRequestApiIntegrationTest {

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
    private SupportRequestBatchRepository supportRequestBatchRepository;

    @Autowired
    private NotificationOutboxRepository outboxRepository;

    @Autowired
    private NotificationDeliveryRepository deliveryRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private NotificationOutboxProcessor processor;

    @Autowired
    private MutableClock clock;

    @MockBean
    private NotificationDeliveryGateway gateway;

    private UUID anaContactId;
    private UUID anaSecondContactId;
    private UUID brunoContactId;

    @BeforeEach
    void setUp() {
        outboxRepository.deleteAll();
        supportRequestRepository.deleteAll();
        supportRequestBatchRepository.deleteAll();
        deliveryRepository.deleteAll();
        emergencyContactRepository.deleteAll();
        caregiverRepository.deleteAll();
        userRepository.deleteAll();

        clock.setInstant(Instant.parse("2026-11-30T10:00:00Z"));

        User ana = userRepository.save(new User("ana@example.com", passwordEncoder.encode("password"), UserRole.CAREGIVER));
        Caregiver anaCaregiver = caregiverRepository.save(
                new Caregiver(ana, "Ana Silva", "+351910000001", "Boavista"));
        anaContactId = emergencyContactRepository.save(
                new EmergencyContact(anaCaregiver, "João", "+351910000002", "Irmão", "Rui@Example.com")).getId();

        userRepository.save(new User("rui@example.com", passwordEncoder.encode("password"), UserRole.SUPPORT_MEMBER));
        userRepository.save(new User("marta@example.com", passwordEncoder.encode("password"), UserRole.SUPPORT_MEMBER));
        anaSecondContactId = emergencyContactRepository.save(
                new EmergencyContact(anaCaregiver, "Marta", "+351910000005", "Amiga", "marta@example.com")).getId();

        User bruno = userRepository.save(new User("bruno@example.com", passwordEncoder.encode("password"), UserRole.CAREGIVER));
        Caregiver brunoCaregiver = caregiverRepository.save(
                new Caregiver(bruno, "Bruno Silva", "+351910000003", "Campanhã"));
        brunoContactId = emergencyContactRepository.save(
                new EmergencyContact(brunoCaregiver, "Rita", "+351910000004", "Prima")).getId();
    }

    @Test
    void createsRequestWithOutboxAndExposesDeliveryStatus() throws Exception {
        String token = tokenFor("ana@example.com");

        String id = createSupportRequest(token, anaContactId);

        assertThat(supportRequestRepository.count()).isEqualTo(1);
        assertThat(outboxRepository.count()).isEqualTo(1);
        assertThat(deliveryRepository.count()).isZero();

        mockMvc.perform(get("/api/v1/support-requests/" + id)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.status").value("CREATED"))
                .andExpect(jsonPath("$.notification.status").value("PENDING"))
                .andExpect(jsonPath("$.notification.attempts").value(0));

        NotificationOutbox outbox = outboxRepository.findBySupportRequest_IdAndKind(UUID.fromString(id), NotificationKind.REQUEST_CREATED).orElseThrow();
        processor.processDue();

        mockMvc.perform(get("/api/v1/support-requests/" + id)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("NOTIFIED"))
                .andExpect(jsonPath("$.notification.status").value("SENT"))
                .andExpect(jsonPath("$.notification.attempts").value(1))
                .andExpect(jsonPath("$.notification.deliveredAt").exists());

        verify(gateway).deliver(outbox.getDeliveryKey(), outbox.getDestination(), outbox.getMessage());

        processor.processDue();
        verify(gateway, times(1)).deliver(any(), any(), any());
    }

    @Test
    void surfacesBoundedFailureAndLastErrorThroughTheApi() throws Exception {
        doThrow(new NotificationDeliveryException("provider down"))
                .when(gateway).deliver(any(), any(), any());
        String token = tokenFor("ana@example.com");
        String id = createSupportRequest(token, anaContactId);

        NotificationOutbox outbox = outboxRepository.findBySupportRequest_IdAndKind(UUID.fromString(id), NotificationKind.REQUEST_CREATED).orElseThrow();
        for (int attempt = 0; attempt < 3; attempt++) {
            clock.setInstant(outbox.getNextAttemptAt());
            processor.processDue();
            outbox = outboxRepository.findBySupportRequest_IdAndKind(UUID.fromString(id), NotificationKind.REQUEST_CREATED).orElseThrow();
        }

        mockMvc.perform(get("/api/v1/support-requests/" + id)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("NOTIFICATION_FAILED"))
                .andExpect(jsonPath("$.notification.status").value("PERMANENTLY_FAILED"))
                .andExpect(jsonPath("$.notification.attempts").value(3))
                .andExpect(jsonPath("$.notification.lastError").value("provider down"));

        assertThat(outbox.getStatus()).isEqualTo(OutboxStatus.PERMANENTLY_FAILED);
        assertThat(supportRequestRepository.findById(UUID.fromString(id)).orElseThrow().getStatus())
                .isEqualTo(SupportRequestStatus.NOTIFICATION_FAILED);
        verify(gateway, times(3)).deliver(any(), any(), any());
        assertThat(deliveryRepository.count()).isZero();
    }

    @Test
    void listsOnlyTheAuthenticatedCaregiversRequestsWithTheirCurrentStatus() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String brunoToken = tokenFor("bruno@example.com");
        String anaRequestId = createSupportRequest(anaToken, anaContactId);
        String brunoRequestId = createSupportRequest(brunoToken, brunoContactId);

        NotificationOutbox anaOutbox = outboxRepository.findBySupportRequest_IdAndKind(UUID.fromString(anaRequestId), NotificationKind.REQUEST_CREATED).orElseThrow();
        processor.processDue();

        String body = mockMvc.perform(get("/api/v1/support-requests")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        com.fasterxml.jackson.databind.JsonNode root = objectMapper.readTree(body);
        assertThat(root.size()).isEqualTo(1);
        assertThat(root.get(0).get("id").asText()).isEqualTo(anaRequestId);
        assertThat(root.get(0).get("status").asText()).isEqualTo("NOTIFIED");
        assertThat(root.get(0).get("notification").get("status").asText()).isEqualTo("SENT");
        assertThat(root.get(0).get("notification").get("deliveredAt").isNull()).isFalse();
        verify(gateway).deliver(anaOutbox.getDeliveryKey(), anaOutbox.getDestination(), anaOutbox.getMessage());

        mockMvc.perform(get("/api/v1/support-requests")
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(brunoRequestId));
    }

    @Test
    void listsLatestAcceptedOrDeclinedStatusAfterTheRequestChanges() throws Exception {
        String token = tokenFor("ana@example.com");
        String id = createSupportRequest(token, anaContactId);
        SupportRequest request =
                supportRequestRepository.findById(UUID.fromString(id)).orElseThrow();

        request.markAccepted();
        supportRequestRepository.save(request);

        mockMvc.perform(get("/api/v1/support-requests")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("ACCEPTED"));

        request = supportRequestRepository.findById(UUID.fromString(id)).orElseThrow();
        request.markDeclined();
        supportRequestRepository.save(request);

        mockMvc.perform(get("/api/v1/support-requests")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("DECLINED"));
    }

    @Test
    void removingAContactKeepsItsDeliveredRequestWithoutThePersonalData() throws Exception {
        String token = tokenFor("ana@example.com");
        String id = createSupportRequest(token, anaContactId);
        processor.processDue();

        removeAnaContact(token);

        assertThat(emergencyContactRepository.existsById(anaContactId)).isFalse();
        mockMvc.perform(get("/api/v1/support-requests").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(id))
                .andExpect(jsonPath("$[0].recipientContactId").isEmpty())
                .andExpect(jsonPath("$[0].status").value("NOTIFIED"))
                .andExpect(jsonPath("$[0].notification.status").value("SENT"));
        assertThat(outboxRepository.findBySupportRequest_Id(UUID.fromString(id)).orElseThrow().getDestination())
                .doesNotContain("+351910000002");
    }

    @Test
    void removingAContactCancelsTheNotificationsItHasNotReceived() throws Exception {
        String token = tokenFor("ana@example.com");
        String id = createSupportRequest(token, anaContactId);
        String brunoToken = tokenFor("bruno@example.com");
        String brunoRequest = createSupportRequest(brunoToken, brunoContactId);

        removeAnaContact(token);
        processor.processDue();

        verify(gateway, never()).deliver(any(), eq("+351910000002"), any());
        mockMvc.perform(get("/api/v1/support-requests/" + id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("NOTIFICATION_FAILED"))
                .andExpect(jsonPath("$.notification.status").value("PERMANENTLY_FAILED"))
                .andExpect(jsonPath("$.notification.attempts").value(0));
        mockMvc.perform(get("/api/v1/support-requests/" + brunoRequest).header("Authorization", "Bearer " + brunoToken))
                .andExpect(jsonPath("$.recipientContactId").value(brunoContactId.toString()))
                .andExpect(jsonPath("$.status").value("NOTIFIED"));
    }

    private void removeAnaContact(String token) throws Exception {
        UUID caregiverId = caregiverRepository.findByUser_EmailIgnoreCase("ana@example.com").orElseThrow().getId();
        mockMvc.perform(delete("/api/v1/caregivers/" + caregiverId + "/emergency-contacts/" + anaContactId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
    }

    @Test
    void listingRequestsRequiresAuthentication() throws Exception {
        createSupportRequest(tokenFor("ana@example.com"), anaContactId);

        mockMvc.perform(get("/api/v1/support-requests"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void preventsAccessToAnotherCaregiversRequestAndContact() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String brunoToken = tokenFor("bruno@example.com");
        String id = createSupportRequest(anaToken, anaContactId);

        mockMvc.perform(get("/api/v1/support-requests/" + id)
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/v1/support-requests/" + id))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/support-requests")
                        .header("Authorization", "Bearer " + anaToken)
                        .contentType(APPLICATION_JSON)
                        .content(requestJson(brunoContactId)))
                .andExpect(status().isNotFound());

        assertThat(supportRequestRepository.count()).isEqualTo(1);
    }

    @Test
    void supportRequestResponseExposesOnlyTheMinimumFieldsNeededToAct() throws Exception {
        String token = tokenFor("ana@example.com");
        String id = createSupportRequest(token, anaContactId);

        String body = mockMvc.perform(get("/api/v1/support-requests/" + id)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        com.fasterxml.jackson.databind.JsonNode root = objectMapper.readTree(body);
        java.util.Set<String> topLevelFields = new java.util.HashSet<>();
        root.fieldNames().forEachRemaining(topLevelFields::add);
        assertThat(topLevelFields).containsExactlyInAnyOrder(
                "id", "recipientContactId", "taskCategory", "coarseLocation", "neededAt",
                "status", "notification", "createdAt");

        java.util.Set<String> notificationFields = new java.util.HashSet<>();
        root.get("notification").fieldNames().forEachRemaining(notificationFields::add);
        assertThat(notificationFields).containsExactlyInAnyOrder(
                "status", "attempts", "lastError", "deliveredAt");

        NotificationOutbox outbox = outboxRepository.findBySupportRequest_IdAndKind(UUID.fromString(id), NotificationKind.REQUEST_CREATED).orElseThrow();
        assertThat(outbox.getMessage()).doesNotContain("Ana Silva", "+351910000001");
    }

    @Test
    void rejectsUnexpectedFieldsSuchAsMedicalContextOnSupportRequestPayload() throws Exception {
        String token = tokenFor("ana@example.com");

        mockMvc.perform(post("/api/v1/support-requests")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "recipientContactId": "%s",
                                  "taskCategory": "PHARMACY_PICKUP",
                                  "coarseLocation": "Boavista",
                                  "neededAt": "2026-12-01T10:00:00Z",
                                  "medicalContext": "needs insulin"
                                }
                                """.formatted(anaContactId)))
                .andExpect(status().isBadRequest());

        assertThat(supportRequestRepository.count()).isZero();
    }

    @Test
    void assignedSupportMemberAcceptsAndTheCaregiverSeesIt() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String id = createSupportRequest(anaToken, anaContactId);
        String ruiToken = tokenFor("rui@example.com");

        String assigned = mockMvc.perform(get("/api/v1/support-requests/assigned")
                        .header("Authorization", "Bearer " + ruiToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(id))
                .andExpect(jsonPath("$[0].caregiverName").value("Ana Silva"))
                .andReturn().getResponse().getContentAsString();
        java.util.Set<String> fields = new java.util.HashSet<>();
        objectMapper.readTree(assigned).get(0).fieldNames().forEachRemaining(fields::add);
        assertThat(fields).containsExactlyInAnyOrder("id", "caregiverName", "taskCategory",
                "coarseLocation", "neededAt", "status", "respondedAt");
        assertThat(assigned).doesNotContain("+351", "@");

        answer(ruiToken, id, "ACCEPTED").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"));

        mockMvc.perform(get("/api/v1/support-requests/" + id).header("Authorization", "Bearer " + anaToken))
                .andExpect(jsonPath("$.status").value("ACCEPTED"));
        SupportRequest saved = supportRequestRepository.findById(UUID.fromString(id)).orElseThrow();
        assertThat(saved.getRespondedBy().getId())
                .isEqualTo(userRepository.findByEmailIgnoreCase("rui@example.com").orElseThrow().getId());
        assertThat(saved.getRespondedAt()).isEqualTo(clock.instant());
    }

    @Test
    void createsRequestsAndOutboxRowsForSeveralContactsInOneBatch() throws Exception {
        String caregiverToken = tokenFor("ana@example.com");
        String response = mockMvc.perform(post("/api/v1/support-requests/batch")
                        .header("Authorization", "Bearer " + caregiverToken)
                        .contentType(APPLICATION_JSON)
                        .content(batchRequestJson(anaContactId, anaSecondContactId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.requests.length()").value(2))
                .andExpect(jsonPath("$.requests[0].notification.status").value("PENDING"))
                .andExpect(jsonPath("$.requests[1].notification.status").value("PENDING"))
                .andReturn()
                .getResponse()
                .getContentAsString();

        com.fasterxml.jackson.databind.JsonNode requests = objectMapper.readTree(response).get("requests");
        assertThat(requests.get(0).get("batchId").asText())
                .isEqualTo(requests.get(1).get("batchId").asText());
        assertThat(supportRequestRepository.count()).isEqualTo(2);
        assertThat(outboxRepository.count()).isEqualTo(2);
        assertThat(outboxRepository.findBySupportRequest_Id(UUID.fromString(requests.get(0).get("id").asText()))
                .orElseThrow().getDestination()).isEqualTo("+351910000002");
        assertThat(outboxRepository.findBySupportRequest_Id(UUID.fromString(requests.get(1).get("id").asText()))
                .orElseThrow().getDestination()).isEqualTo("+351910000005");
    }

    @Test
    void rejectsDuplicateOrForeignContactsWithoutCreatingPartialRequests() throws Exception {
        String caregiverToken = tokenFor("ana@example.com");
        mockMvc.perform(post("/api/v1/support-requests/batch")
                        .header("Authorization", "Bearer " + caregiverToken)
                        .contentType(APPLICATION_JSON)
                        .content(batchRequestJson(anaContactId, anaContactId)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/v1/support-requests/batch")
                        .header("Authorization", "Bearer " + caregiverToken)
                        .contentType(APPLICATION_JSON)
                        .content(batchRequestJson(anaContactId, brunoContactId)))
                .andExpect(status().isNotFound());

        assertThat(supportRequestRepository.count()).isZero();
        assertThat(supportRequestBatchRepository.count()).isZero();
        assertThat(outboxRepository.count()).isZero();
    }

    @Test
    void firstAcceptanceCancelsOpenSiblingAndNotifiesItsContact() throws Exception {
        String caregiverToken = tokenFor("ana@example.com");
        String batchBody = mockMvc.perform(post("/api/v1/support-requests/batch")
                        .header("Authorization", "Bearer " + caregiverToken)
                        .contentType(APPLICATION_JSON)
                        .content(batchRequestJson(anaContactId, anaSecondContactId)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        com.fasterxml.jackson.databind.JsonNode requests = objectMapper.readTree(batchBody).get("requests");
        String acceptedId = requests.get(0).get("id").asText();
        String cancelledId = requests.get(1).get("id").asText();
        processor.processDue();

        answer(tokenFor("rui@example.com"), acceptedId, "ACCEPTED")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"));

        assertThat(supportRequestRepository.findById(UUID.fromString(cancelledId)).orElseThrow().getStatus())
                .isEqualTo(SupportRequestStatus.CANCELLED);
        NotificationOutbox cancellation = outboxRepository.findBySupportRequest_IdAndKind(
                UUID.fromString(cancelledId), NotificationKind.REQUEST_CANCELLED).orElseThrow();
        assertThat(cancellation.getDestination()).isEqualTo("+351910000005");
        assertThat(cancellation.getStatus()).isEqualTo(OutboxStatus.PENDING);

        answer(tokenFor("marta@example.com"), cancelledId, "ACCEPTED").andExpect(status().isConflict());
        processor.processDue();
        assertThat(outboxRepository.findBySupportRequest_IdAndKind(
                UUID.fromString(cancelledId), NotificationKind.REQUEST_CANCELLED).orElseThrow().getStatus())
                .isEqualTo(OutboxStatus.SENT);
        verify(gateway).deliver(cancellation.getDeliveryKey(), cancellation.getDestination(), cancellation.getMessage());
    }

    @Test
    void acceptanceCancelsUndeliveredSiblingNotificationWithoutSendingASeparateCancellation() throws Exception {
        String caregiverToken = tokenFor("ana@example.com");
        String batchBody = mockMvc.perform(post("/api/v1/support-requests/batch")
                        .header("Authorization", "Bearer " + caregiverToken)
                        .contentType(APPLICATION_JSON)
                        .content(batchRequestJson(anaContactId, anaSecondContactId)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        com.fasterxml.jackson.databind.JsonNode requests = objectMapper.readTree(batchBody).get("requests");
        String acceptedId = requests.get(0).get("id").asText();
        String cancelledId = requests.get(1).get("id").asText();

        answer(tokenFor("rui@example.com"), acceptedId, "ACCEPTED").andExpect(status().isOk());

        assertThat(outboxRepository.findBySupportRequest_IdAndKind(
                UUID.fromString(cancelledId), NotificationKind.REQUEST_CREATED).orElseThrow().getStatus())
                .isEqualTo(OutboxStatus.CANCELLED);
        assertThat(outboxRepository.existsBySupportRequest_IdAndKind(
                UUID.fromString(cancelledId), NotificationKind.REQUEST_CANCELLED)).isFalse();
    }

    @Test
    void assignedSupportMemberDeclinesAndTheAnswerIsFinal() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String id = createSupportRequest(anaToken, anaContactId);
        String ruiToken = tokenFor("rui@example.com");

        answer(ruiToken, id, "DECLINED").andExpect(status().isOk());
        answer(ruiToken, id, "DECLINED").andExpect(status().isOk());
        answer(ruiToken, id, "ACCEPTED").andExpect(status().isConflict());

        mockMvc.perform(get("/api/v1/support-requests/" + id).header("Authorization", "Bearer " + anaToken))
                .andExpect(jsonPath("$.status").value("DECLINED"));
    }

    @Test
    void rejectsAnswersFromAnyoneButTheAssignedSupportMember() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String id = createSupportRequest(anaToken, anaContactId);
        String withoutEmail = createSupportRequest(tokenFor("bruno@example.com"), brunoContactId);
        String martaToken = tokenFor("marta@example.com");

        mockMvc.perform(get("/api/v1/support-requests/assigned").header("Authorization", "Bearer " + martaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        answer(martaToken, id, "ACCEPTED").andExpect(status().isForbidden());
        answer(martaToken, withoutEmail, "ACCEPTED").andExpect(status().isForbidden());
        answer(anaToken, id, "ACCEPTED").andExpect(status().isForbidden());
        answer("not-a-token", id, "ACCEPTED").andExpect(status().isUnauthorized());
        answer(martaToken, UUID.randomUUID().toString(), "ACCEPTED").andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/support-requests/assigned").header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isForbidden());

        SupportRequest saved = supportRequestRepository.findById(UUID.fromString(id)).orElseThrow();
        assertThat(saved.getStatus()).isEqualTo(SupportRequestStatus.CREATED);
        assertThat(saved.getRespondedAt()).isNull();
    }

    @Test
    void rejectsStatusesThatAreNotAnAnswer() throws Exception {
        String id = createSupportRequest(tokenFor("ana@example.com"), anaContactId);
        answer(tokenFor("rui@example.com"), id, "NOTIFIED").andExpect(status().isBadRequest());
    }

    @Test
    void notificationResultArrivingAfterTheAnswerDoesNotReplaceIt() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String id = createSupportRequest(anaToken, anaContactId);
        answer(tokenFor("rui@example.com"), id, "ACCEPTED").andExpect(status().isOk());

        processor.processDue();

        mockMvc.perform(get("/api/v1/support-requests/" + id).header("Authorization", "Bearer " + anaToken))
                .andExpect(jsonPath("$.status").value("ACCEPTED"))
                .andExpect(jsonPath("$.notification.status").value("SENT"));
    }

    @Test
    void caregiverCanSetAndClearAContactEmail() throws Exception {
        String token = tokenFor("ana@example.com");
        String url = "/api/v1/caregivers/" + caregiverRepository
                .findByUser_EmailIgnoreCase("ana@example.com").orElseThrow().getId()
                + "/emergency-contacts/" + anaContactId;

        mockMvc.perform(patch(url).header("Authorization", "Bearer " + token).contentType(APPLICATION_JSON)
                        .content("{\"displayName\":\"João\",\"phoneNumber\":\"+351910000002\",\"email\":\"marta@example.com\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("marta@example.com"));
        mockMvc.perform(patch(url).header("Authorization", "Bearer " + token).contentType(APPLICATION_JSON)
                        .content("{\"displayName\":\"João\",\"phoneNumber\":\"+351910000002\",\"email\":\"invalid\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(patch(url).header("Authorization", "Bearer " + token).contentType(APPLICATION_JSON)
                        .content("{\"displayName\":\"João\",\"phoneNumber\":\"+351910000002\",\"email\":\"\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(org.hamcrest.Matchers.nullValue()));
    }

    private ResultActions answer(String token, String id, String answer) throws Exception {
        return mockMvc.perform(patch("/api/v1/support-requests/" + id + "/status")
                .header("Authorization", "Bearer " + token)
                .contentType(APPLICATION_JSON)
                .content("{\"status\":\"" + answer + "\"}"));
    }

    private String createSupportRequest(String token, UUID contactId) throws Exception {
        String body = mockMvc.perform(post("/api/v1/support-requests")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content(requestJson(contactId)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(body).get("id").asText();
    }

    private String requestJson(UUID contactId) {
        return """
                {
                  "recipientContactId": "%s",
                  "taskCategory": "PHARMACY_PICKUP",
                  "coarseLocation": "Boavista",
                  "neededAt": "2026-12-01T10:00:00Z"
                }
                """.formatted(contactId);
    }

    private String batchRequestJson(UUID firstContactId, UUID secondContactId) {
        return """
                {
                  "recipientContactIds": ["%s", "%s"],
                  "taskCategory": "PHARMACY_PICKUP",
                  "coarseLocation": "Boavista",
                  "neededAt": "2026-12-01T10:00:00Z"
                }
                """.formatted(firstContactId, secondContactId);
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

    @TestConfiguration
    static class MutableClockConfig {

        @Bean
        @Primary
        MutableClock mutableClock() {
            return new MutableClock(Instant.parse("2026-11-30T10:00:00Z"));
        }
    }

    static final class MutableClock extends Clock {

        private Instant instant;
        private final ZoneId zone = ZoneOffset.UTC;

        private MutableClock(Instant instant) {
            this.instant = instant;
        }

        void setInstant(Instant instant) {
            this.instant = instant;
        }

        @Override
        public ZoneId getZone() {
            return zone;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return instant;
        }
    }
}
