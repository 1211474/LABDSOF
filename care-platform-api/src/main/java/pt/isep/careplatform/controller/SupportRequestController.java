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
import pt.isep.careplatform.dto.AssignedSupportRequestResponse;
import pt.isep.careplatform.dto.SupportRequestBatchRequest;
import pt.isep.careplatform.dto.SupportRequestBatchResponse;
import pt.isep.careplatform.dto.SupportRequestAnswerRequest;
import pt.isep.careplatform.dto.SupportRequestRequest;
import pt.isep.careplatform.dto.SupportRequestResponse;
import pt.isep.careplatform.dto.VolunteerSupportRequestRequest;
import pt.isep.careplatform.service.SupportRequestAnswerService;
import pt.isep.careplatform.service.SupportRequestService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/support-requests")
public class SupportRequestController {

    private final SupportRequestService supportRequestService;
    private final SupportRequestAnswerService answerService;

    public SupportRequestController(
            SupportRequestService supportRequestService,
            SupportRequestAnswerService answerService
    ) {
        this.supportRequestService = supportRequestService;
        this.answerService = answerService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SupportRequestResponse create(
            Authentication authentication,
            @Valid @RequestBody SupportRequestRequest request
    ) {
        return supportRequestService.create(authentication.getName(), request);
    }

    @PostMapping("/batch")
    @PreAuthorize("hasRole('CAREGIVER')")
    @ResponseStatus(HttpStatus.CREATED)
    public SupportRequestBatchResponse createBatch(
            Authentication authentication,
            @Valid @RequestBody SupportRequestBatchRequest request
    ) {
        return supportRequestService.createBatch(authentication.getName(), request);
    }

    @PostMapping("/volunteers")
    @PreAuthorize("hasRole('CAREGIVER')")
    @ResponseStatus(HttpStatus.CREATED)
    public SupportRequestResponse createForVolunteers(
            Authentication authentication,
            @Valid @RequestBody VolunteerSupportRequestRequest request
    ) {
        return supportRequestService.createForVolunteers(authentication.getName(), request);
    }

    @GetMapping
    public List<SupportRequestResponse> list(Authentication authentication) {
        return supportRequestService.listForCaregiver(authentication.getName());
    }

    @GetMapping("/assigned")
    @PreAuthorize("hasRole('SUPPORT_MEMBER')")
    public List<AssignedSupportRequestResponse> getAssigned(Authentication authentication) {
        return answerService.getAssigned(authentication.getName());
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('SUPPORT_MEMBER')")
    public AssignedSupportRequestResponse answer(
            Authentication authentication,
            @PathVariable UUID id,
            @Valid @RequestBody SupportRequestAnswerRequest request
    ) {
        return answerService.answer(authentication.getName(), id, request.status());
    }

    @PatchMapping("/{id}/cancel")
    @PreAuthorize("hasRole('CAREGIVER')")
    public SupportRequestResponse cancel(Authentication authentication, @PathVariable UUID id) {
        return supportRequestService.cancel(authentication.getName(), id);
    }

    @GetMapping("/{id}")
    public SupportRequestResponse get(Authentication authentication, @PathVariable UUID id) {
        return supportRequestService.get(authentication.getName(), id);
    }
}
