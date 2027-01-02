package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.AssignedSupportRequestResponse;
import pt.isep.careplatform.dto.SupportRequestAnswer;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Lets support members see and answer the requests assigned to them (US21). A request is assigned
 * to the support member whose account email matches the email of the contact it was sent to.
 */
@Service
public class SupportRequestAnswerService {

    private final SupportRequestRepository supportRequestRepository;
    private final UserRepository userRepository;
    private final Clock clock;

    public SupportRequestAnswerService(
            SupportRequestRepository supportRequestRepository,
            UserRepository userRepository,
            Clock clock
    ) {
        this.supportRequestRepository = supportRequestRepository;
        this.userRepository = userRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<AssignedSupportRequestResponse> getAssigned(String email) {
        User member = supportMember(email);
        Instant now = clock.instant();
        return supportRequestRepository
                .findByRecipientContact_EmailIgnoreCaseOrderByCreatedAtDesc(member.getEmail())
                .stream()
                .filter(request -> isVisibleInInbox(request, now))
                .map(AssignedSupportRequestResponse::from)
                .toList();
    }

    private boolean isVisibleInInbox(SupportRequest request, Instant now) {
        if (request.getStatus() == SupportRequestStatus.CANCELLED
                || request.getStatus() == SupportRequestStatus.EXPIRED) {
            return false;
        }
        // Unaccepted requests whose moment has already passed are no longer actionable, even
        // before the expiry job runs (US50).
        return !request.isOpen() || request.getNeededAt().isAfter(now);
    }

    @Transactional
    public AssignedSupportRequestResponse answer(String email, UUID id, SupportRequestAnswer answer) {
        User member = supportMember(email);
        SupportRequest request = supportRequestRepository.findWithLockById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pedido de apoio não encontrado"));
        // No contact: a volunteer request, or one whose contact was removed. Neither is assigned to anyone.
        if (request.getRecipientContact() == null
                || !member.getEmail().equalsIgnoreCase(request.getRecipientContact().getEmail())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Este pedido não lhe foi atribuído");
        }

        if (request.getStatus() == SupportRequestStatus.CANCELLED) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Este pedido foi cancelado pelo cuidador e já não pode ser respondido.");
        }
        if (request.getStatus() == SupportRequestStatus.EXPIRED
                || (request.isOpen() && !request.getNeededAt().isAfter(clock.instant()))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Este pedido expirou e já não pode ser respondido.");
        }

        SupportRequestStatus newStatus = switch (answer) {
            case ACCEPTED -> SupportRequestStatus.ACCEPTED;
            case DECLINED -> SupportRequestStatus.DECLINED;
        };
        if (!request.isAnswered()) {
            request.answer(newStatus, member, clock.instant());
        } else if (request.getStatus() != newStatus) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Este pedido já foi respondido");
        }
        return AssignedSupportRequestResponse.from(request);
    }

    private User supportMember(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .filter(user -> user.getRole() == UserRole.SUPPORT_MEMBER)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.FORBIDDEN, "Acesso reservado à rede de apoio"));
    }
}
