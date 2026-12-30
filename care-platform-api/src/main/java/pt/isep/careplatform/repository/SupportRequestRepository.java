package pt.isep.careplatform.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestAudience;
import pt.isep.careplatform.entity.SupportRequestStatus;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SupportRequestRepository extends JpaRepository<SupportRequest, UUID> {

    Optional<SupportRequest> findByIdAndCaregiver_User_EmailIgnoreCase(UUID id, String email);

    @EntityGraph(attributePaths = "caregiver")
    List<SupportRequest> findByRecipientContact_EmailIgnoreCaseOrderByCreatedAtDesc(String email);

    /** Locked so that the notification worker cannot change the request while it is being answered. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<SupportRequest> findWithLockById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<SupportRequest> findByStatusInAndNeededAtLessThanEqual(
            Collection<SupportRequestStatus> statuses, Instant neededAt);

    List<SupportRequest> findByCaregiver_IdOrderByCreatedAtDesc(UUID caregiverId);

    long countByCaregiver_IdAndAudienceAndStatusAndNeededAtAfter(
            UUID caregiverId, SupportRequestAudience audience, SupportRequestStatus status, Instant now);
}
