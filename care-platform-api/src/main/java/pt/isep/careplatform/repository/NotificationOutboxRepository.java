package pt.isep.careplatform.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface NotificationOutboxRepository extends JpaRepository<NotificationOutbox, UUID> {

    /** Locked until delivery is recorded, so that a contact cannot be removed halfway through it. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<NotificationOutbox> findByStatusAndNextAttemptAtLessThanEqual(OutboxStatus status, Instant now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select outbox from NotificationOutbox outbox
            where outbox.supportRequest.id in :requestIds
              and outbox.kind = :kind
            """)
    List<NotificationOutbox> findWithLockBySupportRequestIdsAndKind(
            Collection<UUID> requestIds, NotificationKind kind);

    Optional<NotificationOutbox> findBySupportRequest_IdAndKind(UUID supportRequestId, NotificationKind kind);

    List<NotificationOutbox> findBySupportRequest_IdAndKindAndStatus(
            UUID supportRequestId, NotificationKind kind, OutboxStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<NotificationOutbox> findWithLockBySupportRequest_IdAndKindAndStatus(
            UUID supportRequestId, NotificationKind kind, OutboxStatus status);

    boolean existsBySupportRequest_IdAndKind(UUID supportRequestId, NotificationKind kind);

    Optional<NotificationOutbox> findBySupportRequest_Id(UUID supportRequestId);

    boolean existsByDeliveryKey(UUID deliveryKey);

    long countByService_IdAndCaregiver_IdAndKind(UUID serviceId, UUID caregiverId, NotificationKind kind);

    List<NotificationOutbox> findByService_IdAndCaregiver_IdAndKindAndStatus(
            UUID serviceId, UUID caregiverId, NotificationKind kind, OutboxStatus status);

    /** Caregiver-visible closure alerts; cancelled rows (caregiver stopped relying before delivery) are hidden. */
    @Query("""
            select outbox from NotificationOutbox outbox
            join fetch outbox.service
            where outbox.caregiver.id = :caregiverId
              and outbox.kind = :kind
              and outbox.status <> :excludedStatus
            order by outbox.createdAt desc
            """)
    List<NotificationOutbox> findForCaregiverInbox(
            UUID caregiverId, NotificationKind kind, OutboxStatus excludedStatus);

    /** Waits for a delivery in progress, and stops the notification worker from starting another. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select outbox from NotificationOutbox outbox
            where outbox.supportRequest.id in (
                select request.id from SupportRequest request where request.recipientContact.id = :contactId)
            """)
    List<NotificationOutbox> findByContactForUpdate(UUID contactId);
}
