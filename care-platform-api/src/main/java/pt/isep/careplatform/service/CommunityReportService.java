package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.ServiceResponse;
import pt.isep.careplatform.entity.CommunityReport;
import pt.isep.careplatform.entity.CommunityReportCategory;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.CommunityReportRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

/** Lets caregivers warn others about a service without touching its official information (US28). */
@Service
public class CommunityReportService {

    private final CommunityReportRepository reportRepository;
    private final SupportServiceRepository serviceRepository;
    private final UserRepository userRepository;
    private final ServiceResponseMapper responseMapper;
    private final Clock clock;

    public CommunityReportService(
            CommunityReportRepository reportRepository,
            SupportServiceRepository serviceRepository,
            UserRepository userRepository,
            ServiceResponseMapper responseMapper,
            Clock clock
    ) {
        this.reportRepository = reportRepository;
        this.serviceRepository = serviceRepository;
        this.userRepository = userRepository;
        this.responseMapper = responseMapper;
        this.clock = clock;
    }

    /** Replaces the caregiver's previous report about the service, if there is one. */
    @Transactional
    public ServiceResponse submit(String email, UUID serviceId, CommunityReportCategory category) {
        User reporter = userRepository.findByEmailIgnoreCase(email)
                .filter(user -> user.getRole() == UserRole.CAREGIVER)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Acesso reservado a cuidadores"));
        // The lock makes simultaneous reports by one person replace each other instead of failing.
        SupportService service = serviceRepository.findByIdForUpdate(serviceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Serviço não encontrado"));

        Instant now = clock.instant();
        reportRepository.findByServiceIdAndReporterId(serviceId, reporter.getId())
                .ifPresentOrElse(
                        report -> report.replaceWith(category, now),
                        () -> reportRepository.save(
                                new CommunityReport(serviceId, reporter.getId(), category, now)));
        return responseMapper.toResponse(service);
    }
}
