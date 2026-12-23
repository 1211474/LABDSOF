package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.ServiceResponse;
import pt.isep.careplatform.dto.ServiceStatusUpdateRequest;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.SupportServiceRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class ProviderServiceStatusService {

    private static final Instant MAX_VALIDITY = Instant.parse("9999-12-31T23:59:59.999999Z");

    private final UserRepository userRepository;
    private final SupportServiceRepository supportServiceRepository;
    private final ServiceResponseMapper responseMapper;
    private final ServiceAuditRecorder auditRecorder;
    private final Clock clock;

    public ProviderServiceStatusService(
            UserRepository userRepository,
            SupportServiceRepository supportServiceRepository,
            ServiceResponseMapper responseMapper,
            ServiceAuditRecorder auditRecorder,
            Clock clock
    ) {
        this.userRepository = userRepository;
        this.supportServiceRepository = supportServiceRepository;
        this.responseMapper = responseMapper;
        this.auditRecorder = auditRecorder;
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
        User provider = getProvider(email);
        if (provider.getOrganisation() == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Prestador sem organização associada");
        }
        if (!provider.getOrganisation().isVerified()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "A organização do prestador não está verificada");
        }

        SupportService supportService = supportServiceRepository.findByIdForUpdate(serviceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Serviço não encontrado"));
        if (!supportService.getOrganisation().getId().equals(provider.getOrganisation().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Não pode atualizar este serviço");
        }

        var before = ServiceAuditRecorder.Snapshot.of(supportService);
        Instant validUntil = requireFutureValidity(request.validUntil());
        String operatingHours = request.operatingHours() == null
                ? supportService.getOperatingHours()
                : request.operatingHours().trim();
        String officialNotice = request.officialNotice() == null
                ? supportService.getOfficialNotice()
                : request.officialNotice().trim();
        supportService.updateStatus(request.status(), operatingHours, officialNotice, validUntil);
        if (request.accessibilityTags() != null) {
            supportService.updateAccessibilityTags(AccessibilityTags.parse(request.accessibilityTags()));
        }
        auditRecorder.record(provider, serviceId, before, ServiceAuditRecorder.Snapshot.of(supportService));
        return responseMapper.toResponse(supportService);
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
