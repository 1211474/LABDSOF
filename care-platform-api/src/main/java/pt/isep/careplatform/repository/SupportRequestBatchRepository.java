package pt.isep.careplatform.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import pt.isep.careplatform.entity.SupportRequestBatch;

import java.util.Optional;
import java.util.UUID;

public interface SupportRequestBatchRepository extends JpaRepository<SupportRequestBatch, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<SupportRequestBatch> findWithLockById(UUID id);
}
