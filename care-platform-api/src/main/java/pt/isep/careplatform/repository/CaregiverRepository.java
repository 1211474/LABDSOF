package pt.isep.careplatform.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import pt.isep.careplatform.entity.Caregiver;

import java.util.Optional;
import java.util.UUID;

public interface CaregiverRepository extends JpaRepository<Caregiver, UUID> {

    Optional<Caregiver> findByUser_EmailIgnoreCase(String email);

    /** Locks the profile so that simultaneous changes to who can access it run one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Caregiver> findWithLockById(UUID id);
}
