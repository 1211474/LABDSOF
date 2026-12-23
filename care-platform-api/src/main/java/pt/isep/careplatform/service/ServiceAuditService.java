package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.ServiceAuditEntryResponse;
import pt.isep.careplatform.repository.ServiceAuditEntryRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;

import java.util.List;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class ServiceAuditService {

    private final ServiceAuditEntryRepository auditRepository;
    private final SupportServiceRepository supportServiceRepository;

    public ServiceAuditService(
            ServiceAuditEntryRepository auditRepository,
            SupportServiceRepository supportServiceRepository
    ) {
        this.auditRepository = auditRepository;
        this.supportServiceRepository = supportServiceRepository;
    }

    /** Newest first. The history of a service that no longer exists can still be read. */
    public List<ServiceAuditEntryResponse> getHistory(UUID serviceId) {
        List<ServiceAuditEntryResponse> history = auditRepository
                .findByServiceIdOrderByCreatedAtDescFieldAscIdAsc(serviceId).stream()
                .map(ServiceAuditEntryResponse::from)
                .toList();
        if (history.isEmpty() && !supportServiceRepository.existsById(serviceId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Serviço não encontrado");
        }
        return history;
    }
}
