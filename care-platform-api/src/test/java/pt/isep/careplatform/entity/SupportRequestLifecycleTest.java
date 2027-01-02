package pt.isep.careplatform.entity;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SupportRequestLifecycleTest {

    private static final Instant NEEDED_AT = Instant.parse("2026-12-01T10:00:00Z");
    private static final Instant CREATED_AT = Instant.parse("2026-11-30T10:00:00Z");

    private final User caregiverUser = new User("ana@example.com", "hash", UserRole.CAREGIVER);
    private final Caregiver caregiver = new Caregiver(caregiverUser, "Ana", "+351910000001", "Boavista");
    private final EmergencyContact contact = new EmergencyContact(caregiver, "João", "+351910000002", "Irmão");
    private final User member = new User("rui@example.com", "hash", UserRole.SUPPORT_MEMBER);

    private SupportRequest requestIn(SupportRequestStatus status) {
        SupportRequest request = new SupportRequest(
                caregiver, contact, SupportTaskCategory.PHARMACY_PICKUP, "Boavista", NEEDED_AT, CREATED_AT);
        if (status == SupportRequestStatus.CREATED) {
            return request;
        }
        if (status == SupportRequestStatus.OPEN) {
            return volunteerRequest(null);
        }
        if (status == SupportRequestStatus.CANCELLED) {
            request.cancel();
            return request;
        }
        if (status == SupportRequestStatus.EXPIRED) {
            request.expire();
            return request;
        }
        if (status == SupportRequestStatus.ACCEPTED || status == SupportRequestStatus.DECLINED) {
            request.answer(status, member, CREATED_AT.plusSeconds(60));
            return request;
        }
        if (status == SupportRequestStatus.NOTIFIED) {
            request.markNotified();
            return request;
        }
        if (status == SupportRequestStatus.NOTIFICATION_FAILED) {
            request.markNotificationFailed();
            return request;
        }
        throw new IllegalArgumentException("Unexpected status " + status);
    }

    private SupportRequest volunteerRequest(String note) {
        return SupportRequest.forVolunteers(
                caregiver, SupportTaskCategory.SHOPPING, District.EVORA, NEEDED_AT, note, CREATED_AT);
    }

    @Test
    void volunteerRequestsStartOpenWithoutContactAndContactRequestsKeepTheirAudience() {
        SupportRequest volunteer = volunteerRequest("Compras pequenas");
        assertThat(volunteer.getStatus()).isEqualTo(SupportRequestStatus.OPEN);
        assertThat(volunteer.getAudience()).isEqualTo(SupportRequestAudience.VOLUNTEERS);
        assertThat(volunteer.getRecipientContact()).isNull();
        assertThat(volunteer.getDistrict()).isEqualTo(District.EVORA);
        assertThat(volunteer.getCoarseLocation()).isEqualTo("Évora");
        assertThat(volunteer.getNote()).isEqualTo("Compras pequenas");

        SupportRequest toContact = requestIn(SupportRequestStatus.CREATED);
        assertThat(toContact.getAudience()).isEqualTo(SupportRequestAudience.CONTACT);
        assertThat(toContact.getDistrict()).isNull();
        assertThat(toContact.getNote()).isNull();
    }

    @Test
    void everyVolunteerSupportTypeHasATaskCategory() {
        for (VolunteerSupportType type : VolunteerSupportType.values()) {
            assertThatCode(() -> SupportTaskCategory.valueOf(type.name())).doesNotThrowAnyException();
        }
    }

    @ParameterizedTest
    @EnumSource(SupportRequestStatus.class)
    void openAndCancellablePredicatesMatchLifecycle(SupportRequestStatus status) {
        SupportRequest request = requestIn(status);
        assertThat(request.getStatus()).isEqualTo(status);

        boolean expectedOpen = status == SupportRequestStatus.CREATED
                || status == SupportRequestStatus.OPEN
                || status == SupportRequestStatus.NOTIFIED
                || status == SupportRequestStatus.NOTIFICATION_FAILED;
        boolean expectedAnswered = status == SupportRequestStatus.ACCEPTED || status == SupportRequestStatus.DECLINED;

        assertThat(request.isOpen()).isEqualTo(expectedOpen);
        assertThat(request.isAnswered()).isEqualTo(expectedAnswered);
        assertThat(request.isCancellable()).isEqualTo(expectedOpen || status == SupportRequestStatus.ACCEPTED);
    }

    @ParameterizedTest
    @EnumSource(value = SupportRequestStatus.class, names = {"CREATED", "OPEN", "NOTIFIED", "NOTIFICATION_FAILED", "ACCEPTED"})
    void cancelMovesOpenAndAcceptedToCancelled(SupportRequestStatus status) {
        SupportRequest request = requestIn(status);
        assertThatCode(request::cancel).doesNotThrowAnyException();
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.CANCELLED);
        assertThat(request.isOpen()).isFalse();
        assertThat(request.isCancellable()).isFalse();
    }

    @Test
    void cancelIsIdempotentAndRejectsDeclinedOrExpired() {
        SupportRequest cancelled = requestIn(SupportRequestStatus.CANCELLED);
        cancelled.cancel();
        assertThat(cancelled.getStatus()).isEqualTo(SupportRequestStatus.CANCELLED);

        for (SupportRequestStatus status : new SupportRequestStatus[]{
                SupportRequestStatus.DECLINED, SupportRequestStatus.EXPIRED}) {
            SupportRequest terminal = requestIn(status);
            assertThatThrownBy(terminal::cancel).isInstanceOf(IllegalStateException.class);
            assertThat(terminal.getStatus()).isEqualTo(status);
        }
    }

    @ParameterizedTest
    @EnumSource(SupportRequestStatus.class)
    void expireOnlyAffectsOpenRequests(SupportRequestStatus status) {
        SupportRequest request = requestIn(status);
        request.expire();

        boolean expectedExpired = status == SupportRequestStatus.CREATED
                || status == SupportRequestStatus.OPEN
                || status == SupportRequestStatus.NOTIFIED
                || status == SupportRequestStatus.NOTIFICATION_FAILED;
        assertThat(request.getStatus()).isEqualTo(
                expectedExpired ? SupportRequestStatus.EXPIRED : status);
    }

    @ParameterizedTest
    @EnumSource(SupportRequestStatus.class)
    void notificationResultsOnlyChangeOpenRequests(SupportRequestStatus status) {
        SupportRequest notified = requestIn(status);
        notified.markNotified();
        assertThat(notified.getStatus()).isEqualTo(
                notified.isOpen() ? SupportRequestStatus.NOTIFIED : status);

        SupportRequest failed = requestIn(status);
        failed.markNotificationFailed();
        assertThat(failed.getStatus()).isEqualTo(
                failed.isOpen() ? SupportRequestStatus.NOTIFICATION_FAILED : status);
    }

    @Test
    void answerRecordsMemberTimestampAndDirectMarkers() {
        SupportRequest request = new SupportRequest(
                caregiver, contact, SupportTaskCategory.TRANSPORT, "Cedofeita", NEEDED_AT, CREATED_AT);
        assertThat(request.getCaregiver()).isEqualTo(caregiver);
        assertThat(request.getRecipientContact()).isEqualTo(contact);
        assertThat(request.getTaskCategory()).isEqualTo(SupportTaskCategory.TRANSPORT);
        assertThat(request.getCoarseLocation()).isEqualTo("Cedofeita");
        assertThat(request.getNeededAt()).isEqualTo(NEEDED_AT);
        assertThat(request.getCreatedAt()).isEqualTo(CREATED_AT);
        assertThat(request.getRespondedBy()).isNull();
        assertThat(request.getRespondedAt()).isNull();

        Instant answeredAt = CREATED_AT.plusSeconds(120);
        request.answer(SupportRequestStatus.ACCEPTED, member, answeredAt);
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.ACCEPTED);
        assertThat(request.getRespondedBy()).isEqualTo(member);
        assertThat(request.getRespondedAt()).isEqualTo(answeredAt);

        request.markDeclined();
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.DECLINED);
        request.markAccepted();
        assertThat(request.getStatus()).isEqualTo(SupportRequestStatus.ACCEPTED);
    }

    @Test
    void outboxDefaultsToRequestCreatedAndSupportsCancellationKind() {
        SupportRequest request = requestIn(SupportRequestStatus.CREATED);
        UUID deliveryKey = UUID.randomUUID();

        NotificationOutbox initial = new NotificationOutbox(
                request, deliveryKey, "+351910000002", "Pedido", CREATED_AT);
        assertThat(initial.getKind()).isEqualTo(NotificationKind.REQUEST_CREATED);
        assertThat(initial.getStatus()).isEqualTo(OutboxStatus.PENDING);

        NotificationOutbox cancellation = new NotificationOutbox(
                request, UUID.randomUUID(), "+351910000002", "Cancelado", CREATED_AT,
                NotificationKind.REQUEST_CANCELLED);
        assertThat(cancellation.getKind()).isEqualTo(NotificationKind.REQUEST_CANCELLED);

        cancellation.markCancelled();
        assertThat(cancellation.getStatus()).isEqualTo(OutboxStatus.CANCELLED);

        NotificationOutbox sent = new NotificationOutbox(
                request, UUID.randomUUID(), "+351910000002", "Pedido", CREATED_AT);
        sent.markSent(CREATED_AT);
        sent.markCancelled();
        assertThat(sent.getStatus()).isEqualTo(OutboxStatus.SENT);
    }
}
