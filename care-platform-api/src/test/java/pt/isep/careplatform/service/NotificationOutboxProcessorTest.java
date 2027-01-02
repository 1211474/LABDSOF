package pt.isep.careplatform.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import pt.isep.careplatform.config.NotificationProperties;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.EmergencyContact;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.SupportTaskCategory;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.integration.NotificationDeliveryException;
import pt.isep.careplatform.integration.NotificationDeliveryGateway;
import pt.isep.careplatform.repository.NotificationOutboxRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationOutboxProcessorTest {

    @Mock
    private NotificationOutboxRepository outboxRepository;

    @Mock
    private NotificationDeliveryGateway gateway;

    private MutableClock clock;
    private NotificationOutboxProcessor processor;
    private NotificationOutbox outbox;
    private SupportRequest request;
    private Caregiver caregiver;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(Instant.parse("2026-11-30T10:00:00Z"));
        NotificationProperties properties = new NotificationProperties(3, 1_000L, 5_000L, false);
        processor = new NotificationOutboxProcessor(outboxRepository, gateway, properties, clock);

        User user = new User("ana@example.com", "hash", UserRole.CAREGIVER);
        caregiver = new Caregiver(user, "Ana", "+351910000001", "Boavista");
        EmergencyContact contact = new EmergencyContact(caregiver, "João", "+351910000002", "Irmão");
        request = new SupportRequest(
                caregiver,
                contact,
                SupportTaskCategory.PHARMACY_PICKUP,
                "Boavista",
                Instant.parse("2026-12-01T10:00:00Z"),
                clock.instant()
        );
        outbox = new NotificationOutbox(
                request,
                UUID.fromString("11111111-1111-1111-1111-111111111111"),
                "+351910000002",
                "Pedido de apoio: PHARMACY_PICKUP em Boavista.",
                clock.instant()
        );
    }

    @Test
    void deliversDueRowAndDoesNotRedeliverIt() {
        when(outboxRepository.findByStatusAndNextAttemptAtLessThanEqual(any(), any()))
                .thenReturn(List.of(outbox));

        processor.processDue();

        assertThat(outbox.getStatus()).isEqualTo(OutboxStatus.SENT);
        assertThat(outbox.getAttempts()).isEqualTo(1);
        assertThat(outbox.getDeliveredAt()).isEqualTo(clock.instant());
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.NOTIFIED);
        verify(gateway).deliver(outbox.getDeliveryKey(), outbox.getDestination(), outbox.getMessage());

        processor.processDue();

        verify(gateway, times(1)).deliver(any(), any(), any());
    }

    @Test
    void retriesFailedDeliveryWithBackoffUntilItSucceeds() {
        doThrow(new NotificationDeliveryException("temporary failure"))
                .doNothing()
                .when(gateway)
                .deliver(any(), any(), any());
        when(outboxRepository.findByStatusAndNextAttemptAtLessThanEqual(any(), any()))
                .thenReturn(List.of(outbox));

        processor.processDue();

        assertThat(outbox.getStatus()).isEqualTo(OutboxStatus.PENDING);
        assertThat(outbox.getAttempts()).isEqualTo(1);
        assertThat(outbox.getNextAttemptAt()).isEqualTo(clock.instant().plusMillis(1_000));
        assertThat(outbox.getLastError()).isEqualTo("temporary failure");
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.CREATED);

        clock.setInstant(outbox.getNextAttemptAt());
        processor.processDue();

        assertThat(outbox.getStatus()).isEqualTo(OutboxStatus.SENT);
        assertThat(outbox.getAttempts()).isEqualTo(2);
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.NOTIFIED);
        verify(gateway, times(2)).deliver(any(), any(), any());
    }

    @Test
    void retriesRowWhosePreviousAttemptWasClaimedButNotCompleted() {
        when(outboxRepository.findByStatusAndNextAttemptAtLessThanEqual(any(), any()))
                .thenReturn(List.of(outbox));
        outbox.startAttempt(clock.instant());

        processor.processDue();

        assertThat(outbox.getStatus()).isEqualTo(OutboxStatus.SENT);
        assertThat(outbox.getAttempts()).isEqualTo(2);
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.NOTIFIED);
        verify(gateway, times(1)).deliver(any(), any(), any());
    }

    @Test
    void stopsAfterBoundedAttemptsAndSurfacesPermanentFailure() {
        doThrow(new NotificationDeliveryException("provider down"))
                .when(gateway)
                .deliver(any(), any(), any());
        when(outboxRepository.findByStatusAndNextAttemptAtLessThanEqual(any(), any()))
                .thenReturn(List.of(outbox));

        for (int attempt = 0; attempt < 3; attempt++) {
            processor.processDue();
            clock.setInstant(outbox.getNextAttemptAt());
        }

        assertThat(outbox.getStatus()).isEqualTo(OutboxStatus.PERMANENTLY_FAILED);
        assertThat(outbox.getAttempts()).isEqualTo(3);
        assertThat(outbox.getLastError()).isEqualTo("provider down");
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.NOTIFICATION_FAILED);

        processor.processDue();
        verify(gateway, times(3)).deliver(any(), any(), any());
    }

    @Test
    void volunteerBroadcastUsesBoundedRetriesWithoutChangingRequestStatus() {
        SupportRequest volunteerRequest = SupportRequest.forVolunteers(
                caregiver,
                SupportTaskCategory.SHOPPING,
                District.PORTO,
                Instant.parse("2026-12-01T10:00:00Z"),
                null,
                clock.instant()
        );
        NotificationOutbox volunteerNotification = new NotificationOutbox(
                volunteerRequest,
                UUID.fromString("66666666-6666-6666-6666-666666666666"),
                "ines@example.com",
                "Novo pedido de apoio a voluntários.",
                clock.instant(),
                NotificationKind.VOLUNTEER_REQUEST
        );
        doThrow(new NotificationDeliveryException("provider down"))
                .when(gateway)
                .deliver(any(), any(), any());
        when(outboxRepository.findByStatusAndNextAttemptAtLessThanEqual(any(), any()))
                .thenReturn(List.of(volunteerNotification));

        for (int attempt = 0; attempt < 3; attempt++) {
            processor.processDue();
            clock.setInstant(volunteerNotification.getNextAttemptAt());
        }

        assertThat(volunteerNotification.getStatus()).isEqualTo(OutboxStatus.PERMANENTLY_FAILED);
        assertThat(volunteerNotification.getAttempts()).isEqualTo(3);
        assertThat(volunteerRequest.getStatus()).isEqualTo(SupportRequestStatus.OPEN);
        verify(gateway, times(3)).deliver(any(), any(), any());
    }

    @Test
    void doesNothingWhenNoRowsAreDue() {
        when(outboxRepository.findByStatusAndNextAttemptAtLessThanEqual(any(), any()))
                .thenReturn(List.of());

        processor.processDue();

        verify(gateway, never()).deliver(any(), any(), any());
    }

    @Test
    void cancellationNotificationDeliveryNeverMarksRequestNotified() {
        NotificationOutbox cancellation = new NotificationOutbox(
                request,
                UUID.fromString("22222222-2222-2222-2222-222222222222"),
                "+351910000002",
                "Pedido de apoio cancelado.",
                clock.instant(),
                NotificationKind.REQUEST_CANCELLED
        );
        when(outboxRepository.findByStatusAndNextAttemptAtLessThanEqual(any(), any()))
                .thenReturn(List.of(cancellation));

        processor.processDue();

        assertThat(cancellation.getStatus()).isEqualTo(OutboxStatus.SENT);
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.CREATED);
        verify(gateway).deliver(cancellation.getDeliveryKey(), cancellation.getDestination(), cancellation.getMessage());
    }

    @Test
    void permanentFailureOfCancellationNotificationNeverMarksRequestFailed() {
        doThrow(new NotificationDeliveryException("provider down"))
                .when(gateway)
                .deliver(any(), any(), any());
        NotificationOutbox cancellation = new NotificationOutbox(
                request,
                UUID.fromString("33333333-3333-3333-3333-333333333333"),
                "+351910000002",
                "Pedido de apoio cancelado.",
                clock.instant(),
                NotificationKind.REQUEST_CANCELLED
        );
        when(outboxRepository.findByStatusAndNextAttemptAtLessThanEqual(any(), any()))
                .thenReturn(List.of(cancellation));

        for (int attempt = 0; attempt < 3; attempt++) {
            processor.processDue();
            clock.setInstant(cancellation.getNextAttemptAt());
        }

        assertThat(cancellation.getStatus()).isEqualTo(OutboxStatus.PERMANENTLY_FAILED);
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.CREATED);
    }

    @Test
    void serviceClosureRowsDeliverWithoutTouchingAnySupportRequest() {
        SupportService service = new SupportService(
                new Organisation("Pharmacy", true), "Farmácia Central", ServiceType.PHARMACY, "Boavista",
                "09:00 - 18:00", ServiceStatus.CLOSED, "+351220000000");
        NotificationOutbox closure = NotificationOutbox.serviceClosure(
                service,
                caregiver,
                UUID.fromString("44444444-4444-4444-4444-444444444444"),
                "+351910000001",
                "O serviço Farmácia Central em Boavista encerrou.",
                clock.instant()
        );
        when(outboxRepository.findByStatusAndNextAttemptAtLessThanEqual(any(), any()))
                .thenReturn(List.of(closure));

        processor.processDue();

        assertThat(closure.getStatus()).isEqualTo(OutboxStatus.SENT);
        assertThat(closure.getAttempts()).isEqualTo(1);
        assertThat(closure.getKind()).isEqualTo(NotificationKind.SERVICE_CLOSURE);
        assertThat(closure.getSupportRequest()).isNull();
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.CREATED);
        verify(gateway).deliver(closure.getDeliveryKey(), closure.getDestination(), closure.getMessage());
    }

    @Test
    void permanentFailureOfServiceClosureRowStopsAfterBoundedAttempts() {
        doThrow(new NotificationDeliveryException("provider down"))
                .when(gateway)
                .deliver(any(), any(), any());
        SupportService service = new SupportService(
                new Organisation("Pharmacy", true), "Farmácia Central", ServiceType.PHARMACY, "Boavista",
                "09:00 - 18:00", ServiceStatus.CLOSED, "+351220000000");
        NotificationOutbox closure = NotificationOutbox.serviceClosure(
                service,
                caregiver,
                UUID.fromString("55555555-5555-5555-5555-555555555555"),
                "+351910000001",
                "O serviço Farmácia Central em Boavista encerrou.",
                clock.instant()
        );
        when(outboxRepository.findByStatusAndNextAttemptAtLessThanEqual(any(), any()))
                .thenReturn(List.of(closure));

        for (int attempt = 0; attempt < 3; attempt++) {
            processor.processDue();
            clock.setInstant(closure.getNextAttemptAt());
        }

        assertThat(closure.getStatus()).isEqualTo(OutboxStatus.PERMANENTLY_FAILED);
        assertThat(closure.getAttempts()).isEqualTo(3);
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.CREATED);
        verify(gateway, times(3)).deliver(any(), any(), any());
    }

    private static final class MutableClock extends Clock {

        private Instant instant;
        private final ZoneId zone = ZoneOffset.UTC;

        private MutableClock(Instant instant) {
            this.instant = instant;
        }

        private void setInstant(Instant instant) {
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
