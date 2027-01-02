package pt.isep.careplatform.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.ReliedServiceResponse;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.CaregiverReliedService;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.CaregiverReliedServiceRepository;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ServiceClosureServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-20T10:00:00Z");
    private static final String EMAIL = "ana@example.com";

    private final CaregiverRepository caregiverRepository = mock(CaregiverRepository.class);
    private final SupportServiceRepository supportServiceRepository = mock(SupportServiceRepository.class);
    private final CaregiverReliedServiceRepository reliedServiceRepository =
            mock(CaregiverReliedServiceRepository.class);
    private final NotificationOutboxRepository outboxRepository = mock(NotificationOutboxRepository.class);

    private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    private ServiceClosureService service;
    private Caregiver caregiver;
    private SupportService supportService;
    private UUID caregiverId;
    private UUID serviceId;

    @BeforeEach
    void setUp() {
        User user = new User(EMAIL, "hash", UserRole.CAREGIVER);
        caregiver = new Caregiver(user, "Ana Silva", "+351910000001", "Boavista");
        caregiverId = UUID.randomUUID();
        ReflectionTestUtils.setField(caregiver, "id", caregiverId);

        Organisation organisation = new Organisation("Test Pharmacy", true);
        ReflectionTestUtils.setField(organisation, "id", UUID.randomUUID());
        supportService = new SupportService(organisation, "Farmácia Central", ServiceType.PHARMACY,
                "Boavista", "09:00 - 18:00", ServiceStatus.OPEN, "+351220000000");
        serviceId = UUID.randomUUID();
        ReflectionTestUtils.setField(supportService, "id", serviceId);
        ReflectionTestUtils.setField(supportService, "lastUpdated", NOW.minus(Duration.ofDays(1)));

        when(caregiverRepository.findByUser_EmailIgnoreCase(EMAIL)).thenReturn(Optional.of(caregiver));
        service = new ServiceClosureService(
                caregiverRepository,
                supportServiceRepository,
                reliedServiceRepository,
                outboxRepository,
                new ServiceResponseMapper(clock, Duration.ofDays(30), mock(CommunityReportSummaries.class)),
                clock
        );
    }

    @Test
    void listsTheReliedServicesOfTheAuthenticatedCaregiver() {
        CaregiverReliedService link = new CaregiverReliedService(caregiver, supportService, NOW.minusSeconds(60));
        when(reliedServiceRepository.findByCaregiver_IdOrderByCreatedAtDesc(caregiverId))
                .thenReturn(List.of(link));

        List<ReliedServiceResponse> relied = service.listRelied(EMAIL);

        assertThat(relied).hasSize(1);
        ReliedServiceResponse response = relied.get(0);
        assertThat(response.serviceId()).isEqualTo(serviceId);
        assertThat(response.name()).isEqualTo("Farmácia Central");
        assertThat(response.type()).isEqualTo(ServiceType.PHARMACY);
        assertThat(response.coarseLocation()).isEqualTo("Boavista");
        assertThat(response.currentStatus()).isEqualTo(ServiceStatus.OPEN);
        assertThat(response.contactPhone()).isEqualTo("+351220000000");
        assertThat(response.verified()).isTrue();
        assertThat(response.expired()).isFalse();
        assertThat(response.reliedSince()).isEqualTo(NOW.minusSeconds(60));
    }

    @Test
    void relyIsIdempotentAndRejectsUnknownServicesAndMissingProfiles() {
        when(supportServiceRepository.findById(serviceId)).thenReturn(Optional.of(supportService));
        when(reliedServiceRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(reliedServiceRepository.findByCaregiver_IdAndService_Id(caregiverId, serviceId))
                .thenReturn(Optional.empty())
                .thenAnswer(invocation -> Optional.of(new CaregiverReliedService(
                        caregiver, supportService, NOW)));

        ReliedServiceResponse first = service.rely(EMAIL, serviceId);
        ReliedServiceResponse second = service.rely(EMAIL, serviceId);

        assertEquals(serviceId, first.serviceId());
        assertEquals(serviceId, second.serviceId());
        assertEquals(NOW, first.reliedSince());
        verify(reliedServiceRepository, times(1)).save(any());

        ResponseStatusException missingService = assertThrows(
                ResponseStatusException.class, () -> service.rely(EMAIL, UUID.randomUUID()));
        assertEquals(404, missingService.getStatusCode().value());

        ResponseStatusException missingProfile = assertThrows(
                ResponseStatusException.class, () -> service.rely("someone@example.com", serviceId));
        assertEquals(403, missingProfile.getStatusCode().value());
    }

    @Test
    void unrelyCancelsPendingClosureAlertsAndIsIdempotent() {
        CaregiverReliedService link = new CaregiverReliedService(caregiver, supportService, NOW.minusSeconds(60));
        NotificationOutbox pending = NotificationOutbox.serviceClosure(
                supportService, caregiver, UUID.randomUUID(), caregiver.getPhoneNumber(),
                "O serviço Farmácia Central em Boavista encerrou.", NOW);
        when(supportServiceRepository.existsById(serviceId)).thenReturn(true);
        when(reliedServiceRepository.findByCaregiver_IdAndService_Id(caregiverId, serviceId))
                .thenReturn(Optional.of(link))
                .thenReturn(Optional.empty());
        when(outboxRepository.findByService_IdAndCaregiver_IdAndKindAndStatus(
                serviceId, caregiverId, NotificationKind.SERVICE_CLOSURE, OutboxStatus.PENDING))
                .thenReturn(List.of(pending));

        service.unrely(EMAIL, serviceId);

        assertEquals(OutboxStatus.CANCELLED, pending.getStatus());
        verify(reliedServiceRepository).delete(link);

        service.unrely(EMAIL, serviceId);

        verify(reliedServiceRepository, times(1)).delete(link);
    }

    @Test
    void unrelyRejectsUnknownServiceAndMissingProfile() {
        when(supportServiceRepository.existsById(serviceId)).thenReturn(false);

        ResponseStatusException missingService = assertThrows(
                ResponseStatusException.class, () -> service.unrely(EMAIL, serviceId));
        assertEquals(404, missingService.getStatusCode().value());

        ResponseStatusException missingProfile = assertThrows(
                ResponseStatusException.class, () -> service.unrely("someone@example.com", serviceId));
        assertEquals(403, missingProfile.getStatusCode().value());
    }

    @Test
    void notifyRelyingCaregiversEnqueuesOneDeterministicRowPerCaregiver() {
        User brunoUser = new User("bruno@example.com", "hash", UserRole.CAREGIVER);
        Caregiver bruno = new Caregiver(brunoUser, "Bruno Silva", "+351910000003", "Campanhã");
        UUID brunoId = UUID.randomUUID();
        ReflectionTestUtils.setField(bruno, "id", brunoId);
        CaregiverReliedService anaLink = new CaregiverReliedService(caregiver, supportService, NOW.minusSeconds(60));
        CaregiverReliedService brunoLink = new CaregiverReliedService(bruno, supportService, NOW.minusSeconds(30));
        when(reliedServiceRepository.findByService_Id(serviceId)).thenReturn(List.of(anaLink, brunoLink));
        supportService.updateStatus(ServiceStatus.CLOSED, "09:00 - 18:00", null, NOW.plus(Duration.ofDays(1)));

        service.notifyRelyingCaregiversIfClosed(supportService, ServiceStatus.OPEN);

        ArgumentCaptor<NotificationOutbox> captor = ArgumentCaptor.forClass(NotificationOutbox.class);
        verify(outboxRepository, times(2)).save(captor.capture());
        List<NotificationOutbox> saved = captor.getAllValues();
        NotificationOutbox anaRow = saved.stream()
                .filter(row -> row.getCaregiver() == caregiver).findFirst().orElseThrow();
        NotificationOutbox brunoRow = saved.stream()
                .filter(row -> row.getCaregiver() == bruno).findFirst().orElseThrow();

        assertThat(anaRow.getKind()).isEqualTo(NotificationKind.SERVICE_CLOSURE);
        assertThat(anaRow.getSupportRequest()).isNull();
        assertThat(anaRow.getService()).isSameAs(supportService);
        assertThat(anaRow.getDestination()).isEqualTo("+351910000001");
        assertThat(anaRow.getStatus()).isEqualTo(OutboxStatus.PENDING);
        assertThat(anaRow.getCreatedAt()).isEqualTo(NOW);
        assertThat(anaRow.getMessage())
                .contains("Farmácia Central", "Boavista", "encerrou.")
                .doesNotContain("Ana Silva", "+351910000001");
        UUID expectedKey = UUID.nameUUIDFromBytes(
                ("service-closure:" + serviceId + ":" + caregiverId + ":0").getBytes(StandardCharsets.UTF_8));
        assertThat(anaRow.getDeliveryKey()).isEqualTo(expectedKey);
        assertThat(brunoRow.getDeliveryKey()).isNotEqualTo(anaRow.getDeliveryKey());
    }

    @Test
    void temporarilyClosedMessageSaysTemporarilyAndUnknownCountsAsPreviouslyOpen() {
        CaregiverReliedService link = new CaregiverReliedService(caregiver, supportService, NOW.minusSeconds(60));
        when(reliedServiceRepository.findByService_Id(serviceId)).thenReturn(List.of(link));
        when(outboxRepository.countByService_IdAndCaregiver_IdAndKind(
                serviceId, caregiverId, NotificationKind.SERVICE_CLOSURE)).thenReturn(2L);
        when(outboxRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        supportService.updateStatus(ServiceStatus.TEMPORARILY_CLOSED, "09:00 - 18:00", null,
                NOW.plus(Duration.ofDays(1)));

        service.notifyRelyingCaregiversIfClosed(supportService, ServiceStatus.UNKNOWN);

        ArgumentCaptor<NotificationOutbox> captor = ArgumentCaptor.forClass(NotificationOutbox.class);
        verify(outboxRepository).save(captor.capture());
        NotificationOutbox saved = captor.getValue();
        assertThat(saved.getMessage()).contains("encerrou temporariamente");
        UUID expectedKey = UUID.nameUUIDFromBytes(
                ("service-closure:" + serviceId + ":" + caregiverId + ":2").getBytes(StandardCharsets.UTF_8));
        assertThat(saved.getDeliveryKey()).isEqualTo(expectedKey);
    }

    @Test
    void repeatingAClosedStateOrOpeningDoesNotNotifyAnyone() {
        supportService.updateStatus(ServiceStatus.CLOSED, "09:00 - 18:00", null, NOW.plus(Duration.ofDays(1)));
        service.notifyRelyingCaregiversIfClosed(supportService, ServiceStatus.CLOSED);
        service.notifyRelyingCaregiversIfClosed(supportService, ServiceStatus.TEMPORARILY_CLOSED);

        supportService.updateStatus(ServiceStatus.OPEN, "09:00 - 18:00", null, NOW.plus(Duration.ofDays(1)));
        service.notifyRelyingCaregiversIfClosed(supportService, ServiceStatus.CLOSED);
        service.notifyRelyingCaregiversIfClosed(supportService, ServiceStatus.OPEN);

        verifyNoInteractions(reliedServiceRepository, outboxRepository);
    }

    @Test
    void skipsACaregiverWhenTheDeterministicDeliveryKeyAlreadyExists() {
        CaregiverReliedService link = new CaregiverReliedService(caregiver, supportService, NOW.minusSeconds(60));
        when(reliedServiceRepository.findByService_Id(serviceId)).thenReturn(List.of(link));
        when(outboxRepository.existsByDeliveryKey(any())).thenReturn(true);
        supportService.updateStatus(ServiceStatus.CLOSED, "09:00 - 18:00", null, NOW.plus(Duration.ofDays(1)));

        service.notifyRelyingCaregiversIfClosed(supportService, ServiceStatus.OPEN);

        verify(outboxRepository, never()).save(any());
    }

    @Test
    void truncatesClosureMessagesToTheOutboxColumnLimit() {
        Organisation organisation = new Organisation("Test Pharmacy", true);
        SupportService longNamedService = new SupportService(organisation, "A".repeat(300), ServiceType.PHARMACY,
                "B".repeat(150), "09:00 - 18:00", ServiceStatus.CLOSED, "+351220000000");
        UUID longServiceId = UUID.randomUUID();
        ReflectionTestUtils.setField(longNamedService, "id", longServiceId);
        CaregiverReliedService link = new CaregiverReliedService(caregiver, longNamedService, NOW.minusSeconds(60));
        when(reliedServiceRepository.findByService_Id(longServiceId)).thenReturn(List.of(link));
        when(outboxRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        service.notifyRelyingCaregiversIfClosed(longNamedService, ServiceStatus.OPEN);

        ArgumentCaptor<NotificationOutbox> captor = ArgumentCaptor.forClass(NotificationOutbox.class);
        verify(outboxRepository).save(captor.capture());
        assertThat(captor.getValue().getMessage()).hasSize(500).startsWith("O serviço ");
    }

    @Test
    void listsOnlyClosureAlertsThatWereNotCancelled() {
        NotificationOutbox sent = NotificationOutbox.serviceClosure(
                supportService, caregiver, UUID.randomUUID(), caregiver.getPhoneNumber(),
                "O serviço Farmácia Central em Boavista encerrou.", NOW.minusSeconds(10));
        ReflectionTestUtils.setField(sent, "id", UUID.randomUUID());
        when(outboxRepository.findForCaregiverInbox(
                caregiverId, NotificationKind.SERVICE_CLOSURE, OutboxStatus.CANCELLED))
                .thenReturn(List.of(sent));

        var alerts = service.listClosureNotifications(EMAIL);

        assertThat(alerts).hasSize(1);
        assertThat(alerts.get(0).serviceName()).isEqualTo("Farmácia Central");
        assertThat(alerts.get(0).serviceType()).isEqualTo(ServiceType.PHARMACY);
        assertThat(alerts.get(0).coarseLocation()).isEqualTo("Boavista");
        assertThat(alerts.get(0).message()).contains("encerrou");
        assertThat(alerts.get(0).notification().status()).isEqualTo(OutboxStatus.PENDING);
        assertEquals(0, alerts.get(0).notification().attempts());
        assertThat(alerts.get(0).serviceId()).isEqualTo(serviceId);
    }
}
