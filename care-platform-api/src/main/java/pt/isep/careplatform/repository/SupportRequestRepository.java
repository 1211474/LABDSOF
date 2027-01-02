package pt.isep.careplatform.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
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

    @Query("select request.requestBatch.id from SupportRequest request where request.id = :id")
    Optional<UUID> findBatchIdById(UUID id);

    @Query("""
            select request.id from SupportRequest request
            where request.requestBatch.id = :requestBatchId
            order by request.id
            """)
    List<UUID> findIdsByRequestBatchId(UUID requestBatchId);

    @EntityGraph(attributePaths = "recipientContact")
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<SupportRequest> findWithLockByRequestBatch_IdOrderById(UUID requestBatchId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<SupportRequest> findByStatusInAndNeededAtLessThanEqual(
            Collection<SupportRequestStatus> statuses, Instant neededAt);

    List<SupportRequest> findByCaregiver_IdOrderByCreatedAtDesc(UUID caregiverId);

    long countByCaregiver_IdAndAudienceAndStatusAndNeededAtAfter(
            UUID caregiverId, SupportRequestAudience audience, SupportRequestStatus status, Instant now);
}
