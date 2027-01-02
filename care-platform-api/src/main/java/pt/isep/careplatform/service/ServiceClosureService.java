package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.ClosureNotificationResponse;
import pt.isep.careplatform.dto.ReliedServiceResponse;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.CaregiverReliedService;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.repository.CaregiverReliedServiceRepository;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * US32 — caregivers mark services they rely on, and closing one of those services enqueues a
 * notification in the transactional outbox for each of them.
 */
@Service
public class ServiceClosureService {

    private static final int MAX_MESSAGE_LENGTH = 500;

    private final CaregiverRepository caregiverRepository;
    private final SupportServiceRepository supportServiceRepository;
    private final CaregiverReliedServiceRepository reliedServiceRepository;
    private final NotificationOutboxRepository outboxRepository;
    private final ServiceResponseMapper responseMapper;
    private final Clock clock;

    public ServiceClosureService(
            CaregiverRepository caregiverRepository,
            SupportServiceRepository supportServiceRepository,
            CaregiverReliedServiceRepository reliedServiceRepository,
            NotificationOutboxRepository outboxRepository,
            ServiceResponseMapper responseMapper,
            Clock clock
    ) {
        this.caregiverRepository = caregiverRepository;
        this.supportServiceRepository = supportServiceRepository;
        this.reliedServiceRepository = reliedServiceRepository;
        this.outboxRepository = outboxRepository;
        this.responseMapper = responseMapper;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<ReliedServiceResponse> listRelied(String email) {
        Caregiver caregiver = caregiverFor(email);
        return reliedServiceRepository.findByCaregiver_IdOrderByCreatedAtDesc(caregiver.getId()).stream()
                .map(link -> ReliedServiceResponse.from(link, responseMapper.toResponse(link.getService())))
                .toList();
    }

    /** Idempotent: relying on the same service again keeps the original link. */
    @Transactional
    public ReliedServiceResponse rely(String email, UUID serviceId) {
        Caregiver caregiver = caregiverFor(email);
        SupportService service = supportServiceRepository.findById(serviceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Serviço não encontrado"));
        CaregiverReliedService link = reliedServiceRepository
                .findByCaregiver_IdAndService_Id(caregiver.getId(), serviceId)
                .orElseGet(() -> reliedServiceRepository.save(
                        new CaregiverReliedService(caregiver, service, clock.instant())));
        return ReliedServiceResponse.from(link, responseMapper.toResponse(service));
    }

    /**
     * Idempotent. Alerts about this service that were still waiting to be sent are cancelled, so a
     * caregiver who stopped relying on the service is not notified after all.
     */
    @Transactional
    public void unrely(String email, UUID serviceId) {
        Caregiver caregiver = caregiverFor(email);
        if (!supportServiceRepository.existsById(serviceId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Serviço não encontrado");
        }
        reliedServiceRepository.findByCaregiver_IdAndService_Id(caregiver.getId(), serviceId)
                .ifPresent(link -> {
                    for (NotificationOutbox pending : outboxRepository
                            .findByService_IdAndCaregiver_IdAndKindAndStatus(
                                    serviceId, caregiver.getId(), NotificationKind.SERVICE_CLOSURE,
                                    OutboxStatus.PENDING)) {
                        pending.markCancelled();
                    }
                    reliedServiceRepository.delete(link);
                });
    }

    @Transactional(readOnly = true)
    public List<ClosureNotificationResponse> listClosureNotifications(String email) {
        Caregiver caregiver = caregiverFor(email);
        return outboxRepository.findForCaregiverInbox(
                        caregiver.getId(), NotificationKind.SERVICE_CLOSURE, OutboxStatus.CANCELLED)
                .stream()
                .map(ClosureNotificationResponse::from)
                .toList();
    }

    /**
     * Called inside the provider status-update transaction (US32). A closure is a transition from a
     * not-closed state to {@code CLOSED} or {@code TEMPORARILY_CLOSED}; repeating the closed state
     * must not notify anyone again, while closing after a reopening is a new closure.
     */
    public void notifyRelyingCaregiversIfClosed(SupportService service, ServiceStatus previousStatus) {
        if (!isClosed(service.getCurrentStatus()) || isClosed(previousStatus)) {
            return;
        }

        Instant now = clock.instant();
        String message = closureMessage(service);
        for (CaregiverReliedService link : reliedServiceRepository.findByService_Id(service.getId())) {
            Caregiver caregiver = link.getCaregiver();
            long previousClosures = outboxRepository.countByService_IdAndCaregiver_IdAndKind(
                    service.getId(), caregiver.getId(), NotificationKind.SERVICE_CLOSURE);
            UUID deliveryKey = UUID.nameUUIDFromBytes(
                    ("service-closure:" + service.getId() + ":" + caregiver.getId() + ":" + previousClosures)
                            .getBytes(StandardCharsets.UTF_8));
            if (outboxRepository.existsByDeliveryKey(deliveryKey)) {
                continue;
            }
            outboxRepository.save(NotificationOutbox.serviceClosure(
                    service,
                    caregiver,
                    deliveryKey,
                    caregiver.getPhoneNumber(),
                    message,
                    now
            ));
        }
    }

    private static boolean isClosed(ServiceStatus status) {
        return status == ServiceStatus.CLOSED || status == ServiceStatus.TEMPORARILY_CLOSED;
    }

    private static String closureMessage(SupportService service) {
        String state = service.getCurrentStatus() == ServiceStatus.TEMPORARILY_CLOSED
                ? "encerrou temporariamente"
                : "encerrou";
        String message = "O serviço %s em %s %s. Planeie uma alternativa e confirme os detalhes na plataforma."
                .formatted(service.getName(), service.getCoarseLocation(), state);
        return message.length() > MAX_MESSAGE_LENGTH ? message.substring(0, MAX_MESSAGE_LENGTH) : message;
    }

    private Caregiver caregiverFor(String email) {
        return caregiverRepository.findByUser_EmailIgnoreCase(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Perfil de cuidador não encontrado"));
    }
}
