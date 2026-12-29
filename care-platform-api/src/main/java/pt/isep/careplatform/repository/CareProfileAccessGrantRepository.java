package pt.isep.careplatform.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import pt.isep.careplatform.entity.CareProfileAccessGrant;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Emails are stored in lowercase, so callers must pass them in lowercase. */
public interface CareProfileAccessGrantRepository extends JpaRepository<CareProfileAccessGrant, UUID> {

    boolean existsByCaregiver_IdAndEmail(UUID caregiverId, String email);

    List<CareProfileAccessGrant> findByCaregiver_IdOrderByCreatedAtAscIdAsc(UUID caregiverId);

    Optional<CareProfileAccessGrant> findByIdAndCaregiver_Id(UUID id, UUID caregiverId);

    @EntityGraph(attributePaths = "caregiver")
    List<CareProfileAccessGrant> findByEmailOrderByCaregiver_DisplayNameAscIdAsc(String email);
}
