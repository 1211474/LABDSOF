package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.AcceptedVolunteerRequestResponse;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestAudience;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.VolunteerProfile;
import pt.isep.careplatform.entity.VolunteerSupportType;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.VolunteerProfileRepository;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Lets a volunteer accept a request from their inbox (US49). Only the first volunteer to accept
 * gets it, and only then do they and the caregiver see each other's name and phone.
 */
@Service
public class VolunteerAcceptanceService {

    /** How long after the agreed time the volunteer still sees the request and its contact. */
    private static final Duration VISIBLE_AFTER_NEEDED_AT = Duration.ofHours(24);

    private final VolunteerProfileRepository volunteerProfileRepository;
    private final SupportRequestRepository supportRequestRepository;
    private final NotificationOutboxRepository outboxRepository;
    private final Clock clock;

    public VolunteerAcceptanceService(
            VolunteerProfileRepository volunteerProfileRepository,
            SupportRequestRepository supportRequestRepository,
            NotificationOutboxRepository outboxRepository,
            Clock clock
    ) {
        this.volunteerProfileRepository = volunteerProfileRepository;
        this.supportRequestRepository = supportRequestRepository;
        this.outboxRepository = outboxRepository;
        this.clock = clock;
    }

    /** Repeating it is harmless for the volunteer who already has the request. */
    @Transactional
    public AcceptedVolunteerRequestResponse accept(String email, UUID requestId) {
        VolunteerProfile profile = volunteerProfileRepository.findByUser_EmailIgnoreCase(email)
                .orElseThrow(VolunteerAcceptanceService::notEligible);
        // Locked until commit, so of two simultaneous volunteers the second sees the first's answer.
        SupportRequest request = supportRequestRepository.findWithLockById(requestId)
                .filter(found -> found.getAudience() == SupportRequestAudience.VOLUNTEERS)
                .orElseThrow(VolunteerAcceptanceService::notFound);

        if (request.getStatus() == SupportRequestStatus.ACCEPTED
                && isSameUser(request.getRespondedBy(), profile.getUser())) {
            return AcceptedVolunteerRequestResponse.from(request);
        }
        if (!profile.isEligibleForRequests()) {
            throw notEligible();
        }
        if (!matches(profile, request)) {
            throw notFound();
        }

        Instant now = clock.instant();
        if (request.getStatus() != SupportRequestStatus.OPEN || !request.getNeededAt().isAfter(now)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Este pedido já não está disponível.");
        }
        if (!profile.hasContactDetails()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Indique o seu nome e telefone no perfil antes de aceitar pedidos.");
        }

        request.answer(SupportRequestStatus.ACCEPTED, profile.getUser(), now);
        List<NotificationOutbox> pendingBroadcasts =
                outboxRepository.findWithLockBySupportRequest_IdAndKindAndStatus(
                        requestId, NotificationKind.VOLUNTEER_REQUEST, OutboxStatus.PENDING);
        pendingBroadcasts.forEach(NotificationOutbox::markCancelled);
        return AcceptedVolunteerRequestResponse.from(request);
    }

    /** Includes the ones the caregiver cancelled meanwhile, so the volunteer knows not to go. */
    @Transactional(readOnly = true)
    public List<AcceptedVolunteerRequestResponse> accepted(String email) {
        return supportRequestRepository
                .findByRespondedBy_EmailIgnoreCaseAndAudienceAndStatusInAndNeededAtAfterOrderByNeededAtAscIdAsc(
                        email,
                        SupportRequestAudience.VOLUNTEERS,
                        List.of(SupportRequestStatus.ACCEPTED, SupportRequestStatus.CANCELLED),
                        clock.instant().minus(VISIBLE_AFTER_NEEDED_AT))
                .stream()
                .map(AcceptedVolunteerRequestResponse::from)
                .toList();
    }

    private static boolean isSameUser(User first, User second) {
        return first != null && first.getId().equals(second.getId());
    }

    /** The same rule as the inbox (US48): a volunteer can only accept what they could see there. */
    private static boolean matches(VolunteerProfile profile, SupportRequest request) {
        return profile.getDistrict() == request.getDistrict()
                && profile.getSupportTypes().contains(
                        VolunteerSupportType.valueOf(request.getTaskCategory().name()));
    }

    private static ResponseStatusException notEligible() {
        return new ResponseStatusException(
                HttpStatus.FORBIDDEN, "O seu perfil de voluntário não permite aceitar pedidos.");
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Pedido de apoio não encontrado");
    }
}
