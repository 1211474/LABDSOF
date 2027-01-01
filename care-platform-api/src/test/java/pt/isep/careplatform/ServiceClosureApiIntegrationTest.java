package pt.isep.careplatform;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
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
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import pt.isep.careplatform.dto.ServiceStatusUpdateRequest;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.integration.NotificationDeliveryException;
import pt.isep.careplatform.integration.NotificationDeliveryGateway;
import pt.isep.careplatform.repository.CareRecipientRepository;
import pt.isep.careplatform.repository.CaregiverReliedServiceRepository;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.EmergencyContactRepository;
import pt.isep.careplatform.repository.NotificationDeliveryRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.OrganisationRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;
import pt.isep.careplatform.repository.UserRepository;
import pt.isep.careplatform.service.NotificationOutboxProcessor;
import pt.isep.careplatform.service.ProviderServiceStatusService;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(SupportRequestApiIntegrationTest.MutableClockConfig.class)
class ServiceClosureApiIntegrationTest {

    private static final Instant BASE_TIME = Instant.parse("2026-11-30T10:00:00Z");
    private static final String ANA_PHONE = "+351910000001";
    private static final String BRUNO_PHONE = "+351910000003";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private OrganisationRepository organisationRepository;

    @Autowired
    private SupportServiceRepository supportServiceRepository;

    @Autowired
    private CaregiverRepository caregiverRepository;

    @Autowired
    private CaregiverReliedServiceRepository reliedServiceRepository;

    @Autowired
    private EmergencyContactRepository emergencyContactRepository;

    @Autowired
    private CareRecipientRepository careRecipientRepository;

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
    private ProviderServiceStatusService providerServiceStatusService;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private SupportRequestApiIntegrationTest.MutableClock clock;

    @MockBean
    private NotificationDeliveryGateway gateway;

    private UUID serviceId;
    private UUID anaCaregiverId;
    private UUID brunoCaregiverId;

    @BeforeEach
    void setUp() {
        cleanUp();
        clock.setInstant(BASE_TIME);
        reset(gateway);

        User anaUser = userRepository.save(
                new User("ana@example.com", passwordEncoder.encode("password"), UserRole.CAREGIVER));
        anaCaregiverId = caregiverRepository.save(
                new Caregiver(anaUser, "Ana Silva", ANA_PHONE, "Boavista")).getId();

        User brunoUser = userRepository.save(
                new User("bruno@example.com", passwordEncoder.encode("password"), UserRole.CAREGIVER));
        brunoCaregiverId = caregiverRepository.save(
                new Caregiver(brunoUser, "Bruno Silva", BRUNO_PHONE, "Campanhã")).getId();

        userRepository.save(new User("carla@example.com", passwordEncoder.encode("password"), UserRole.CAREGIVER));
        userRepository.save(new User("rui@example.com", passwordEncoder.encode("password"), UserRole.SUPPORT_MEMBER));

        Organisation pharmacy = organisationRepository.save(new Organisation("Test Pharmacy", true));
        userRepository.save(new User(
                "provider@example.com", passwordEncoder.encode("password"), UserRole.PROVIDER, pharmacy));
        SupportService service = supportServiceRepository.save(new SupportService(
                pharmacy,
                "Farmácia Central",
                ServiceType.PHARMACY,
                "Boavista",
                "09:00 - 18:00",
                ServiceStatus.OPEN,
                "+351220000000"
        ));
        serviceId = service.getId();
    }

    @AfterEach
    void tearDown() {
        cleanUp();
    }

    @Test
    void managesReliedServicesAndEnforcesAuthenticationRoleAndOwnership() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String brunoToken = tokenFor("bruno@example.com");
        String providerToken = tokenFor("provider@example.com");
        String ruiToken = tokenFor("rui@example.com");
        String carlaToken = tokenFor("carla@example.com");

        mockMvc.perform(get("/api/v1/caregivers/me/relied-services"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/v1/caregivers/me/relied-services/" + serviceId))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/v1/caregivers/me/relied-services/" + serviceId))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/caregivers/me/closure-notifications"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/caregivers/me/relied-services")
                        .header("Authorization", "Bearer " + providerToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/v1/caregivers/me/relied-services/" + serviceId)
                        .header("Authorization", "Bearer " + ruiToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/caregivers/me/relied-services")
                        .header("Authorization", "Bearer " + carlaToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/v1/caregivers/me/relied-services/" + serviceId)
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.serviceId").value(serviceId.toString()))
                .andExpect(jsonPath("$.name").value("Farmácia Central"))
                .andExpect(jsonPath("$.type").value("PHARMACY"))
                .andExpect(jsonPath("$.coarseLocation").value("Boavista"))
                .andExpect(jsonPath("$.currentStatus").value("OPEN"))
                .andExpect(jsonPath("$.contactPhone").value("+351220000000"))
                .andExpect(jsonPath("$.reliedSince").value(BASE_TIME.toString()));
        mockMvc.perform(put("/api/v1/caregivers/me/relied-services/" + serviceId)
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk());
        assertThat(reliedServiceRepository.count()).isEqualTo(1);

        mockMvc.perform(get("/api/v1/caregivers/me/relied-services")
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mockMvc.perform(put("/api/v1/caregivers/me/relied-services/" + serviceId)
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/caregivers/me/relied-services")
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
        mockMvc.perform(get("/api/v1/caregivers/me/relied-services")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Farmácia Central"));

        mockMvc.perform(put("/api/v1/caregivers/me/relied-services/" + UUID.randomUUID())
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/v1/caregivers/me/relied-services/" + UUID.randomUUID())
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/v1/caregivers/me/relied-services/" + serviceId)
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/v1/caregivers/me/relied-services")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        assertThat(reliedServiceRepository.count()).isEqualTo(1);

        mockMvc.perform(delete("/api/v1/caregivers/me/relied-services/" + serviceId)
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isNoContent());
        assertThat(reliedServiceRepository.count()).isEqualTo(1);

        mockMvc.perform(put("/api/v1/caregivers/me/relied-services/" + serviceId)
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk());
        assertThat(reliedServiceRepository.count()).isEqualTo(2);
    }

    @Test
    void closingServiceEnqueuesClosureNotificationsOnlyForRelyingCaregiversAndNotifiesOncePerEpisode()
            throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String brunoToken = tokenFor("bruno@example.com");
        String providerToken = tokenFor("provider@example.com");
        rely(anaToken, serviceId);
        rely(brunoToken, serviceId);

        updateStatus(providerToken, ServiceStatus.CLOSED);

        List<NotificationOutbox> firstEpisode = closureOutboxes();
        assertThat(firstEpisode).hasSize(2);
        assertThat(firstEpisode).allSatisfy(row -> {
            assertThat(row.getKind()).isEqualTo(NotificationKind.SERVICE_CLOSURE);
            assertThat(row.getSupportRequest()).isNull();
            assertThat(row.getService().getId()).isEqualTo(serviceId);
            assertThat(row.getStatus()).isEqualTo(OutboxStatus.PENDING);
            assertThat(row.getCreatedAt()).isEqualTo(BASE_TIME);
            assertThat(row.getMessage())
                    .contains("Farmácia Central", "Boavista", "encerrou.")
                    .doesNotContain("Ana Silva", "Bruno Silva", ANA_PHONE, BRUNO_PHONE, "@example.com");
        });
        assertThat(firstEpisode).extracting(NotificationOutbox::getCaregiver)
                .extracting(Caregiver::getId)
                .containsExactlyInAnyOrder(anaCaregiverId, brunoCaregiverId);
        assertThat(firstEpisode).extracting(NotificationOutbox::getDestination)
                .containsExactlyInAnyOrder(ANA_PHONE, BRUNO_PHONE);
        Set<UUID> firstKeys = new HashSet<>(firstEpisode.stream()
                .map(NotificationOutbox::getDeliveryKey).toList());
        assertThat(firstKeys).hasSize(2);

        // Repeating the same closed state is not a new closure.
        updateStatus(providerToken, ServiceStatus.CLOSED);
        assertThat(closureOutboxes()).hasSize(2);

        // Reopening does not notify, but closing again is a new episode with new delivery keys.
        updateStatus(providerToken, ServiceStatus.OPEN);
        assertThat(closureOutboxes()).hasSize(2);

        updateStatus(providerToken, ServiceStatus.TEMPORARILY_CLOSED);
        List<NotificationOutbox> allEpisodes = closureOutboxes();
        assertThat(allEpisodes).hasSize(4);
        List<NotificationOutbox> secondEpisode = allEpisodes.stream()
                .filter(row -> !firstKeys.contains(row.getDeliveryKey()))
                .toList();
        assertThat(secondEpisode).hasSize(2);
        assertThat(secondEpisode).allSatisfy(row ->
                assertThat(row.getMessage()).contains("encerrou temporariamente"));
    }

    @Test
    void deliversClosureNotificationOnceAndRetriesFailuresWithBoundLimit() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String providerToken = tokenFor("provider@example.com");
        rely(anaToken, serviceId);
        updateStatus(providerToken, ServiceStatus.CLOSED);

        NotificationOutbox pending = closureOutboxes().get(0);

        processor.processDue();
        processor.processDue();

        verify(gateway, times(1)).deliver(eq(pending.getDeliveryKey()), eq(ANA_PHONE), eq(pending.getMessage()));
        NotificationOutbox sent = outboxRepository.findById(pending.getId()).orElseThrow();
        assertThat(sent.getStatus()).isEqualTo(OutboxStatus.SENT);
        assertThat(sent.getAttempts()).isEqualTo(1);
        assertThat(sent.getDeliveredAt()).isEqualTo(BASE_TIME);

        String inboxBody = mockMvc.perform(get("/api/v1/caregivers/me/closure-notifications")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].serviceId").value(serviceId.toString()))
                .andExpect(jsonPath("$[0].serviceName").value("Farmácia Central"))
                .andExpect(jsonPath("$[0].serviceType").value("PHARMACY"))
                .andExpect(jsonPath("$[0].coarseLocation").value("Boavista"))
                .andExpect(jsonPath("$[0].notification.status").value("SENT"))
                .andExpect(jsonPath("$[0].notification.attempts").value(1))
                .andExpect(jsonPath("$[0].createdAt").value(BASE_TIME.toString()))
                .andReturn().getResponse().getContentAsString();
        Set<String> topLevelFields = new HashSet<>();
        objectMapper.readTree(inboxBody).get(0).fieldNames().forEachRemaining(topLevelFields::add);
        assertThat(topLevelFields).containsExactlyInAnyOrder(
                "id", "serviceId", "serviceName", "serviceType", "coarseLocation", "message",
                "notification", "createdAt");
        Set<String> notificationFields = new HashSet<>();
        objectMapper.readTree(inboxBody).get(0).get("notification").fieldNames()
                .forEachRemaining(notificationFields::add);
        assertThat(notificationFields).containsExactlyInAnyOrder("status", "attempts", "lastError", "deliveredAt");
        assertThat(inboxBody).doesNotContain(ANA_PHONE, "ana@example.com");

        // A later closure episode fails delivery and stops after the bounded attempts.
        clock.setInstant(BASE_TIME.plusSeconds(60));
        reset(gateway);
        doThrow(new NotificationDeliveryException("provider down"))
                .when(gateway).deliver(any(), any(), any());
        updateStatus(providerToken, ServiceStatus.OPEN);
        updateStatus(providerToken, ServiceStatus.CLOSED);

        NotificationOutbox failed = closureOutboxes().stream()
                .filter(row -> row.getStatus() == OutboxStatus.PENDING)
                .findFirst().orElseThrow();
        for (int attempt = 0; attempt < 3; attempt++) {
            NotificationOutbox due = outboxRepository.findById(failed.getId()).orElseThrow();
            clock.setInstant(due.getNextAttemptAt());
            processor.processDue();
        }

        NotificationOutbox permanentlyFailed = outboxRepository.findById(failed.getId()).orElseThrow();
        assertThat(permanentlyFailed.getStatus()).isEqualTo(OutboxStatus.PERMANENTLY_FAILED);
        assertThat(permanentlyFailed.getAttempts()).isEqualTo(3);
        assertThat(permanentlyFailed.getLastError()).isEqualTo("provider down");
        verify(gateway, times(3)).deliver(eq(failed.getDeliveryKey()), eq(ANA_PHONE), any());

        clock.setInstant(permanentlyFailed.getNextAttemptAt());
        processor.processDue();
        verify(gateway, times(3)).deliver(any(), any(), any());

        mockMvc.perform(get("/api/v1/caregivers/me/closure-notifications")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].notification.status").value("PERMANENTLY_FAILED"))
                .andExpect(jsonPath("$[0].notification.attempts").value(3));

        mockMvc.perform(get("/api/v1/caregivers/me/closure-notifications")
                        .header("Authorization", "Bearer " + tokenFor("bruno@example.com")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void unfollowingCancelsPendingAlertAndHidesItButKeepsDeliveredHistory() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        String brunoToken = tokenFor("bruno@example.com");
        String providerToken = tokenFor("provider@example.com");
        rely(anaToken, serviceId);
        rely(brunoToken, serviceId);
        updateStatus(providerToken, ServiceStatus.CLOSED);

        mockMvc.perform(delete("/api/v1/caregivers/me/relied-services/" + serviceId)
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isNoContent());

        NotificationOutbox anaRow = outboxRepository.findAll().stream()
                .filter(row -> row.getCaregiver().getId().equals(anaCaregiverId))
                .findFirst().orElseThrow();
        NotificationOutbox brunoRow = outboxRepository.findAll().stream()
                .filter(row -> row.getCaregiver().getId().equals(brunoCaregiverId))
                .findFirst().orElseThrow();
        assertThat(anaRow.getStatus()).isEqualTo(OutboxStatus.CANCELLED);
        assertThat(brunoRow.getStatus()).isEqualTo(OutboxStatus.PENDING);

        mockMvc.perform(get("/api/v1/caregivers/me/closure-notifications")
                        .header("Authorization", "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/v1/caregivers/me/closure-notifications")
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));

        processor.processDue();

        verify(gateway, times(1)).deliver(eq(brunoRow.getDeliveryKey()), eq(BRUNO_PHONE), any());
        verify(gateway, never()).deliver(eq(anaRow.getDeliveryKey()), any(), any());
        assertThat(outboxRepository.findById(anaRow.getId()).orElseThrow().getStatus())
                .isEqualTo(OutboxStatus.CANCELLED);
        assertThat(outboxRepository.findById(brunoRow.getId()).orElseThrow().getStatus())
                .isEqualTo(OutboxStatus.SENT);

        // Unfollowing after the alert was delivered keeps it in the caregiver's history.
        mockMvc.perform(delete("/api/v1/caregivers/me/relied-services/" + serviceId)
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/v1/caregivers/me/closure-notifications")
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].notification.status").value("SENT"));
    }

    @Test
    void closureOutboxRowAndServiceStatusRollBackTogether() throws Exception {
        String anaToken = tokenFor("ana@example.com");
        rely(anaToken, serviceId);

        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            providerServiceStatusService.updateStatus(
                    serviceId,
                    "provider@example.com",
                    new ServiceStatusUpdateRequest(
                            ServiceStatus.CLOSED, null, null, null, BASE_TIME.plusSeconds(3600), null));
            status.setRollbackOnly();
        });

        assertThat(outboxRepository.count()).isZero();
        assertThat(supportServiceRepository.findById(serviceId).orElseThrow().getCurrentStatus())
                .isEqualTo(ServiceStatus.OPEN);
    }

    private void rely(String token, UUID targetServiceId) throws Exception {
        mockMvc.perform(put("/api/v1/caregivers/me/relied-services/" + targetServiceId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    private void updateStatus(String providerToken, ServiceStatus status) throws Exception {
        mockMvc.perform(patch("/api/v1/services/" + serviceId + "/provider-status")
                        .header("Authorization", "Bearer " + providerToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"status":"%s","validUntil":"%s"}
                                """.formatted(status, BASE_TIME.plusSeconds(3600))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStatus").value(status.name()));
    }

    private List<NotificationOutbox> closureOutboxes() {
        return outboxRepository.findAll().stream()
                .filter(row -> row.getKind() == NotificationKind.SERVICE_CLOSURE)
                .toList();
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

    private void cleanUp() {
        outboxRepository.deleteAll();
        deliveryRepository.deleteAll();
        supportRequestRepository.deleteAll();
        reliedServiceRepository.deleteAll();
        emergencyContactRepository.deleteAll();
        careRecipientRepository.deleteAll();
        caregiverRepository.deleteAll();
        userRepository.deleteAll();
        supportServiceRepository.deleteAll();
        organisationRepository.deleteAll();
    }
}
