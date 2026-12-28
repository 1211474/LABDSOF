package pt.isep.careplatform.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface NotificationOutboxRepository extends JpaRepository<NotificationOutbox, UUID> {

    List<NotificationOutbox> findByStatusAndNextAttemptAtLessThanEqual(OutboxStatus status, Instant now);

    Optional<NotificationOutbox> findBySupportRequest_IdAndKind(UUID supportRequestId, NotificationKind kind);

    List<NotificationOutbox> findBySupportRequest_IdAndKindAndStatus(
            UUID supportRequestId, NotificationKind kind, OutboxStatus status);

    boolean existsBySupportRequest_IdAndKind(UUID supportRequestId, NotificationKind kind);
}
