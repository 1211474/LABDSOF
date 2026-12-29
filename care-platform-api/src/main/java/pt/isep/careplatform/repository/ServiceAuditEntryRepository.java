package pt.isep.careplatform.repository;

import org.springframework.data.repository.Repository;
import pt.isep.careplatform.entity.ServiceAuditEntry;

import java.util.List;
import java.util.UUID;

/** Deliberately not a JpaRepository: audit entries can only be added and read. */
public interface ServiceAuditEntryRepository extends Repository<ServiceAuditEntry, UUID> {

    ServiceAuditEntry save(ServiceAuditEntry entry);

    List<ServiceAuditEntry> findByServiceIdOrderByCreatedAtDescFieldAscIdAsc(UUID serviceId);
}
