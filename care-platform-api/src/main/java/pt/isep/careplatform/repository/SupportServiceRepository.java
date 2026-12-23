package pt.isep.careplatform.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SupportServiceRepository extends JpaRepository<SupportService, UUID> {

    /** Locks the row so that concurrent updates run one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select service from SupportService service where service.id = :id")
    Optional<SupportService> findByIdForUpdate(UUID id);

    List<SupportService> findByTypeOrderByNameAsc(ServiceType type);

    List<SupportService> findByOrganisationIdOrderByNameAsc(UUID organisationId);

    List<SupportService> findByCoarseLocationIgnoreCaseOrderByNameAsc(String coarseLocation);

    List<SupportService> findByTypeAndCoarseLocationIgnoreCaseOrderByNameAsc(ServiceType type, String coarseLocation);

    Optional<SupportService> findByOrganisationIdAndExternalId(UUID organisationId, String externalId);
}
