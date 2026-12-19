package pt.isep.careplatform.service;

import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.ServiceResponse;
import pt.isep.careplatform.entity.AccessibilityTag;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.repository.SupportServiceRepository;

import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class ServiceCatalogService {

    private final SupportServiceRepository repository;
    private final ServiceResponseMapper responseMapper;

    public ServiceCatalogService(SupportServiceRepository repository, ServiceResponseMapper responseMapper) {
        this.repository = repository;
        this.responseMapper = responseMapper;
    }

    /** A service must declare every requested accessibility tag to match. */
    public List<ServiceResponse> search(
            ServiceType type,
            String coarseLocation,
            Set<String> accessibilityTags,
            StatusFilter status
    ) {
        Set<AccessibilityTag> requiredTags = accessibilityTags == null
                ? Set.of()
                : AccessibilityTags.parse(accessibilityTags);
        boolean hasLocation = coarseLocation != null && !coarseLocation.isBlank();

        List<SupportService> services;
        if (type != null && hasLocation) {
            services = repository.findByTypeAndCoarseLocationIgnoreCaseOrderByNameAsc(type, coarseLocation.trim());
        } else if (type != null) {
            services = repository.findByTypeOrderByNameAsc(type);
        } else if (hasLocation) {
            services = repository.findByCoarseLocationIgnoreCaseOrderByNameAsc(coarseLocation.trim());
        } else {
            services = repository.findAll(Sort.by(Sort.Direction.ASC, "name"));
        }

        return services.stream()
                .filter(service -> service.getAccessibilityTags().containsAll(requiredTags))
                .filter(service -> status == null || status.matches(service.getCurrentStatus()))
                .map(responseMapper::toResponse)
                .toList();
    }

    public ServiceResponse getById(UUID id) {
        SupportService service = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Serviço não encontrado"));
        return responseMapper.toResponse(service);
    }
}
