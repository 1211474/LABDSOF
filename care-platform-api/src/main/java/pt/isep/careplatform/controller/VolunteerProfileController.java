package pt.isep.careplatform.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pt.isep.careplatform.dto.AcceptedVolunteerRequestResponse;
import pt.isep.careplatform.dto.VolunteerInboxResponse;
import pt.isep.careplatform.dto.VolunteerProfileRequest;
import pt.isep.careplatform.dto.VolunteerProfileResponse;
import pt.isep.careplatform.service.VolunteerAcceptanceService;
import pt.isep.careplatform.service.VolunteerInboxService;
import pt.isep.careplatform.service.VolunteerProfileService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/volunteers")
@PreAuthorize("hasRole('VOLUNTEER')")
public class VolunteerProfileController {

    private final VolunteerProfileService service;
    private final VolunteerInboxService inboxService;
    private final VolunteerAcceptanceService acceptanceService;

    public VolunteerProfileController(
            VolunteerProfileService service,
            VolunteerInboxService inboxService,
            VolunteerAcceptanceService acceptanceService
    ) {
        this.service = service;
        this.inboxService = inboxService;
        this.acceptanceService = acceptanceService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public VolunteerProfileResponse create(
            Authentication authentication,
            @Valid @RequestBody VolunteerProfileRequest request
    ) {
        return service.create(authentication.getName(), request);
    }

    @GetMapping("/me")
    public VolunteerProfileResponse getMine(Authentication authentication) {
        return service.getMine(authentication.getName());
    }

    @GetMapping("/me/inbox")
    public VolunteerInboxResponse getInbox(Authentication authentication) {
        return inboxService.inbox(authentication.getName());
    }

    @PatchMapping("/me/inbox/{requestId}/accept")
    public AcceptedVolunteerRequestResponse accept(Authentication authentication, @PathVariable UUID requestId) {
        return acceptanceService.accept(authentication.getName(), requestId);
    }

    @GetMapping("/me/accepted-requests")
    public List<AcceptedVolunteerRequestResponse> getAccepted(Authentication authentication) {
        return acceptanceService.accepted(authentication.getName());
    }

    @GetMapping("/{volunteerId}")
    public VolunteerProfileResponse getById(
            Authentication authentication,
            @PathVariable UUID volunteerId
    ) {
        return service.getById(authentication.getName(), volunteerId);
    }

    @PatchMapping("/{volunteerId}")
    public VolunteerProfileResponse update(
            Authentication authentication,
            @PathVariable UUID volunteerId,
            @Valid @RequestBody VolunteerProfileRequest request
    ) {
        return service.update(authentication.getName(), volunteerId, request);
    }
}
