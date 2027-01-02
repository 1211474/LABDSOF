package pt.isep.careplatform.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestAudience;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.SupportTaskCategory;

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

    /** US49: the volunteer requests a volunteer accepted. */
    @EntityGraph(attributePaths = "caregiver")
    List<SupportRequest>
            findByRespondedBy_EmailIgnoreCaseAndAudienceAndStatusInAndNeededAtAfterOrderByNeededAtAscIdAsc(
                    String email,
                    SupportRequestAudience audience,
                    Collection<SupportRequestStatus> statuses,
                    Instant neededAfter);

    /** US48: open volunteer requests matching a volunteer's district and support types. */
    @Query("""
            SELECT r FROM SupportRequest r
            WHERE r.audience = :audience
              AND r.status = :status
              AND r.neededAt > :now
              AND r.district = :district
              AND r.taskCategory IN :categories
            ORDER BY r.neededAt ASC, r.createdAt ASC, r.id ASC
            """)
    List<SupportRequest> findAvailableForVolunteers(
            @Param("audience") SupportRequestAudience audience,
            @Param("status") SupportRequestStatus status,
            @Param("now") Instant now,
            @Param("district") District district,
            @Param("categories") Collection<SupportTaskCategory> categories
    );
}
