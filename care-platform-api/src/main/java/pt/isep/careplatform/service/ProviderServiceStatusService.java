package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.RemovableServiceField;
import pt.isep.careplatform.dto.ServiceResponse;
import pt.isep.careplatform.dto.ServiceStatusUpdateRequest;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.SupportServiceRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional
public class ProviderServiceStatusService {

    private static final Instant MAX_VALIDITY = Instant.parse("9999-12-31T23:59:59.999999Z");

    private final UserRepository userRepository;
    private final SupportServiceRepository supportServiceRepository;
    private final ServiceResponseMapper responseMapper;
    private final ServiceAuditRecorder auditRecorder;
    private final ServiceClosureService serviceClosureService;
    private final Clock clock;

    public ProviderServiceStatusService(
            UserRepository userRepository,
            SupportServiceRepository supportServiceRepository,
            ServiceResponseMapper responseMapper,
            ServiceAuditRecorder auditRecorder,
            ServiceClosureService serviceClosureService,
            Clock clock
    ) {
        this.userRepository = userRepository;
        this.supportServiceRepository = supportServiceRepository;
        this.responseMapper = responseMapper;
        this.auditRecorder = auditRecorder;
        this.serviceClosureService = serviceClosureService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<ServiceResponse> getMyServices(String email) {
        User provider = getProvider(email);
        if (provider.getOrganisation() == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Prestador sem organização associada");
        }

        return supportServiceRepository.findByOrganisationIdOrderByNameAsc(provider.getOrganisation().getId())
                .stream()
                .map(responseMapper::toResponse)
                .toList();
    }

    public ServiceResponse updateStatus(UUID serviceId, String email, ServiceStatusUpdateRequest request) {
        User provider = getPublishingProvider(email);
        SupportService supportService = getOwnedServiceForUpdate(provider, serviceId);

        var before = ServiceAuditRecorder.Snapshot.of(supportService);
        ServiceStatus previousStatus = supportService.getCurrentStatus();
        Instant validUntil = requireFutureValidity(request.validUntil());
        String operatingHours = request.operatingHours() == null
                ? supportService.getOperatingHours()
                : trimToNull(request.operatingHours());
        String officialNotice = request.officialNotice() == null
                ? supportService.getOfficialNotice()
                : trimToNull(request.officialNotice());
        supportService.updateStatus(request.status(), operatingHours, officialNotice, validUntil);
        if (request.accessibilityTags() != null) {
            supportService.updateAccessibilityTags(AccessibilityTags.parse(request.accessibilityTags()));
        }
        if (request.contactPhone() != null) {
            supportService.updateContactPhone(request.contactPhone().trim());
        }
        auditRecorder.record(provider, serviceId, before, ServiceAuditRecorder.Snapshot.of(supportService));
        serviceClosureService.notifyRelyingCaregiversIfClosed(supportService, previousStatus);
        return responseMapper.toResponse(supportService);
    }

    /**
     * Withdraws published information (US24). What remains published keeps the validity period it
     * had: removing a field does not confirm the others.
     */
    public ServiceResponse removeInformation(UUID serviceId, String email, Set<RemovableServiceField> fields) {
        User provider = getPublishingProvider(email);
        SupportService supportService = getOwnedServiceForUpdate(provider, serviceId);
        if (fields == null || fields.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Indique a informação a remover");
        }
        if (fields.stream().noneMatch(field -> isPublished(supportService, field))) {
            return responseMapper.toResponse(supportService);
        }

        // Done before the snapshot: the period is the same as before, so it is not an audited change.
        supportService.keepValidUntil(responseMapper.validUntil(supportService));
        var before = ServiceAuditRecorder.Snapshot.of(supportService);
        supportService.updateStatus(
                fields.contains(RemovableServiceField.STATUS)
                        ? ServiceStatus.UNKNOWN : supportService.getCurrentStatus(),
                fields.contains(RemovableServiceField.OPERATING_HOURS) ? null : supportService.getOperatingHours(),
                fields.contains(RemovableServiceField.OFFICIAL_NOTICE) ? null : supportService.getOfficialNotice(),
                supportService.getValidUntil()
        );
        if (fields.contains(RemovableServiceField.ACCESSIBILITY_TAGS)) {
            supportService.updateAccessibilityTags(Set.of());
        }
        auditRecorder.record(provider, serviceId, before, ServiceAuditRecorder.Snapshot.of(supportService));
        return responseMapper.toResponse(supportService);
    }

    private static boolean isPublished(SupportService service, RemovableServiceField field) {
        return switch (field) {
            case STATUS -> service.getCurrentStatus() != ServiceStatus.UNKNOWN;
            case OPERATING_HOURS -> service.getOperatingHours() != null;
            case OFFICIAL_NOTICE -> service.getOfficialNotice() != null;
            case ACCESSIBILITY_TAGS -> !service.getAccessibilityTags().isEmpty();
        };
    }

    private static String trimToNull(String value) {
        return value.isBlank() ? null : value.trim();
    }

    private User getPublishingProvider(String email) {
        User provider = getProvider(email);
        if (provider.getOrganisation() == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Prestador sem organização associada");
        }
        if (!provider.getOrganisation().isVerified()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "A organização do prestador não está verificada");
        }
        return provider;
    }

    private SupportService getOwnedServiceForUpdate(User provider, UUID serviceId) {
        SupportService supportService = supportServiceRepository.findByIdForUpdate(serviceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Serviço não encontrado"));
        if (!supportService.getOrganisation().getId().equals(provider.getOrganisation().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Não pode atualizar este serviço");
        }
        return supportService;
    }

    private Instant requireFutureValidity(Instant requested) {
        if (requested == null) {
            throw new InvalidValidityPeriodException("Indique até quando esta informação é válida.");
        }
        // PostgreSQL stores microseconds, so compare the value that will actually be saved.
        Instant validUntil = requested.truncatedTo(ChronoUnit.MICROS);
        if (!validUntil.isAfter(clock.instant())) {
            throw new InvalidValidityPeriodException("A data de validade tem de ser no futuro.");
        }
        if (validUntil.isAfter(MAX_VALIDITY)) {
            throw new InvalidValidityPeriodException("A data de validade é demasiado distante.");
        }
        return validUntil;
    }

    private User getProvider(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (user.getRole() != UserRole.PROVIDER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acesso reservado a prestadores");
        }
        return user;
    }
}
